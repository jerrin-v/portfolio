// Sealed store: the same protection as a .pack, but one sealed file per source file, so a push stores only the
// files that changed. (A .pack is sealed as one piece with a fresh key, so Git has to keep the whole thing again
// every time: that is what made the repository grow by tens of MB per push.)
//
//   <store>/key.json     the store's data key, wrapped with the public key in tools/site.pub.pem
//   <store>/index.bin    sealed list: path -> { id, sha256, size }
//   <store>/ab/<id>.bin  one sealed file each: AES-256-GCM over the gzipped file
//
// A file's id comes from its path and its content (HMAC with the data key). An unchanged file keeps its id and its
// sealed bytes are not touched; a changed file gets a new id and the old sealed file is removed. File names and the
// list are unreadable without the private key, the same as before.
//
//   node tools/store.mjs seal    <plainDir> <storeDir>   update the store (needs $SITE_PACK_KEY once the store exists)
//   node tools/store.mjs restore <storeDir> <outDir>     open the store (needs $SITE_PACK_KEY)
//   node tools/store.mjs check   <storeDir>              count sealed files and bytes without opening anything
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" };
// Random sealed bytes that GitHub secret scanning would mistake for a cloud key (same list as apply-change.mjs).
const SECRETISH = /(?:AKIA|ASIA)[0-9A-Z]{16}|(?:AKID|IKID)[0-9A-Za-z]{32}/;
const MAX_OBJECT = 95 * 1024 * 1024; // GitHub blocks files of 100 MiB and more

const sha256 = (b) => crypto.createHash("sha256").update(b).digest("hex");
function walk(dir, base = dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, base, out); else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
}
function sealBytes(key, plain, aad) {
  for (let i = 0; i < 50; i++) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
    c.setAAD(Buffer.from(aad));
    const out = Buffer.concat([iv, c.update(plain), c.final(), c.getAuthTag()]);
    if (!SECRETISH.test(out.toString("latin1"))) return out;
  }
  throw new Error("could not seal without a key-like pattern");
}
function openBytes(key, buf, aad) {
  const d = crypto.createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAAD(Buffer.from(aad)); d.setAuthTag(buf.subarray(buf.length - 16));
  return Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]);
}
const idOf = (key, rel, sha) => crypto.createHmac("sha256", key).update(sha + "\0" + rel).digest("hex").slice(0, 32);
const objPath = (store, id) => path.join(store, id.slice(0, 2), id + ".bin");

export const storeExists = (store) => fs.existsSync(path.join(store, "key.json"));

function dataKey(store, { pubPem, privPem }) {
  const kf = path.join(store, "key.json");
  if (fs.existsSync(kf)) {
    if (!privPem) throw new Error("this store already exists: updating it needs the private key (SITE_PACK_KEY)");
    return crypto.privateDecrypt({ key: privPem, ...OAEP }, Buffer.from(JSON.parse(fs.readFileSync(kf, "utf8")).k, "base64"));
  }
  if (!pubPem) throw new Error("a new store needs the public key");
  fs.mkdirSync(store, { recursive: true });
  for (let i = 0; i < 50; i++) {
    const key = crypto.randomBytes(32);
    const text = JSON.stringify({ v: 2, k: crypto.publicEncrypt({ key: pubPem, ...OAEP }, key).toString("base64") }) + "\n";
    if (SECRETISH.test(text)) continue;
    fs.writeFileSync(kf, text);
    return key;
  }
  throw new Error("could not write key.json without a key-like pattern");
}
function readIndex(store, key) {
  const f = path.join(store, "index.bin");
  if (!fs.existsSync(f)) return { v: 2, ver: "", files: {} };
  return JSON.parse(zlib.gunzipSync(openBytes(key, fs.readFileSync(f), "index")).toString("utf8"));
}

// Update the store so it holds exactly the files in plainDir. Returns what it did.
export function sealStore(plainDir, store, keys, ver = "") {
  const key = dataKey(store, keys);
  const old = readIndex(store, key).files;
  const files = {};
  let written = 0, kept = 0, bytes = 0;
  for (const rel of walk(plainDir).sort()) {
    const plain = fs.readFileSync(path.join(plainDir, rel));
    const sha = sha256(plain), id = idOf(key, rel, sha), f = objPath(store, id);
    files[rel] = { id, sha, n: plain.length };
    if (old[rel] && old[rel].id === id && fs.existsSync(f)) { kept++; continue; }
    const sealed = sealBytes(key, zlib.gzipSync(plain), id);
    if (sealed.length > MAX_OBJECT) throw new Error(rel + " is too large to store in the repository (" + Math.round(sealed.length / 1048576) + " MB)");
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, sealed);
    written++; bytes += sealed.length;
  }
  const keep = new Set(Object.values(files).map((e) => e.id));
  let removed = 0;
  for (const d of fs.readdirSync(store)) {
    const p = path.join(store, d);
    if (!fs.statSync(p).isDirectory()) continue;
    for (const f of fs.readdirSync(p)) if (f.endsWith(".bin") && !keep.has(f.slice(0, -4))) { fs.rmSync(path.join(p, f)); removed++; }
    if (!fs.readdirSync(p).length) fs.rmdirSync(p);
  }
  const index = sealBytes(key, zlib.gzipSync(Buffer.from(JSON.stringify({ v: 2, ver, files }))), "index");
  fs.writeFileSync(path.join(store, "index.bin"), index);
  return { files: Object.keys(files).length, written, kept, removed, bytesWritten: bytes + index.length };
}

// Open the store into outDir. Every file is checked against the hash in the sealed list.
export function restoreStore(store, outDir, privPem) {
  if (!privPem) throw new Error("opening a store needs the private key (SITE_PACK_KEY)");
  const key = dataKey(store, { privPem });
  const { files } = readIndex(store, key);
  for (const [rel, e] of Object.entries(files)) {
    const plain = zlib.gunzipSync(openBytes(key, fs.readFileSync(objPath(store, e.id)), e.id));
    if (sha256(plain) !== e.sha || plain.length !== e.n) throw new Error(rel + " does not match the sealed list");
    const o = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(o), { recursive: true });
    fs.writeFileSync(o, plain);
  }
  return Object.keys(files).length;
}

export function checkStore(store) {
  let n = 0, bytes = 0;
  for (const d of fs.readdirSync(store)) {
    const p = path.join(store, d);
    if (!fs.statSync(p).isDirectory()) continue;
    for (const f of fs.readdirSync(p)) if (f.endsWith(".bin")) { n++; bytes += fs.statSync(path.join(p, f)).size; }
  }
  return { sealedFiles: n, bytes, hasKey: storeExists(store), hasIndex: fs.existsSync(path.join(store, "index.bin")) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode, a, b] = process.argv.slice(2);
  const priv = process.env.SITE_PACK_KEY || "";
  if (mode === "seal") console.log("sealed", JSON.stringify(sealStore(a, b, { pubPem: fs.readFileSync(path.join(HERE, "site.pub.pem"), "utf8"), privPem: priv })));
  else if (mode === "restore") console.log("restored", restoreStore(a, b, priv), "files to", b);
  else if (mode === "check") console.log(JSON.stringify(checkStore(a)));
  else { console.log("usage: node tools/store.mjs seal <plainDir> <storeDir> | restore <storeDir> <outDir> | check <storeDir>"); process.exit(1); }
}
