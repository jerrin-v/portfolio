// Seals a change request, so nothing in it (page text, above all from the locked pages) can be read in this public repository.
//   node tools/change-seal.mjs seal <change.json> _change/change.sealed     (needs only the public key, tools/site.pub.pem)
// Opening it needs SITE_PACK_KEY and happens only inside the Apply change workflow (openChange, used by apply-change.mjs).
// Format: one JSON line { v:1, k: data key wrapped with RSA-OAEP-SHA256, d: base64 of iv + AES-256-GCM(gzip(change.json)) + tag }.
// The data key is random, made for this one file, and never stored anywhere.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" };
const SECRETISH = /(?:AKIA|ASIA)[0-9A-Z]{16}|(?:AKID|IKID)[0-9A-Za-z]{32}/;
const AAD = Buffer.from("portfolio-change-v1");

export function sealChange(text, pubPem) {
  JSON.parse(text); // only a valid change is worth sealing
  for (let i = 0; i < 120; i++) {
    const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
    c.setAAD(AAD);
    const d = Buffer.concat([iv, c.update(zlib.gzipSync(Buffer.from(text, "utf8"), { level: 9 })), c.final(), c.getAuthTag()]);
    const out = JSON.stringify({ v: 1, k: crypto.publicEncrypt({ key: pubPem, ...OAEP }, key).toString("base64"), d: d.toString("base64") }) + "\n";
    if (!SECRETISH.test(out)) return out;
  }
  throw new Error("could not seal without a key-like pattern");
}
export function openChange(sealed, privPem) {
  const { v, k, d } = JSON.parse(sealed);
  if (v !== 1) throw new Error("unknown sealed change format");
  const key = crypto.privateDecrypt({ key: privPem, ...OAEP }, Buffer.from(k, "base64")), b = Buffer.from(d, "base64");
  const x = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
  x.setAAD(AAD); x.setAuthTag(b.subarray(b.length - 16));
  return zlib.gunzipSync(Buffer.concat([x.update(b.subarray(12, b.length - 16)), x.final()])).toString("utf8");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [mode, a, b] = process.argv.slice(2);
  if (mode !== "seal" || !a || !b) { console.log("usage: node tools/change-seal.mjs seal <change.json> <out.sealed>"); process.exit(1); }
  fs.writeFileSync(b, sealChange(fs.readFileSync(a, "utf8"), fs.readFileSync(path.join(HERE, "site.pub.pem"), "utf8")));
  console.log("sealed", a, "->", b, fs.statSync(b).size, "bytes");
}
