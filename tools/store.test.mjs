// Test for tools/store.mjs. The key pair is made in memory for this run only and is never written to disk.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import zlib from "node:zlib"; import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { sealStore, restoreStore, storeExists, checkStore } from "./store.mjs";
const { publicKey: pubPem, privateKey: privPem } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const other = crypto.generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "store-test-"));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const walk = (d, b = d, o = []) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p, b, o) : o.push(path.relative(b, p)); } return o; };
const snap = (d) => Object.fromEntries(walk(d).sort().map((r) => [r, sha(fs.readFileSync(path.join(d, r)))]));
const same = (a, b) => JSON.stringify(snap(a)) === JSON.stringify(snap(b));
let pass = 0, fail = 0; const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log((cond ? "PASS " : "FAIL ") + name + (extra ? "  " + extra : "")); };
const big = Number(process.env.BIG_MB || 40);
// --- a source tree shaped like the real one: many small text files, a few large binary files ---
const src = path.join(tmp, "src");
const put = (rel, data) => { const f = path.join(src, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
for (let i = 0; i < 600; i++) put(`v9/pages/page-${i}.html`, `<!doctype html><title>Page ${i}</title>\n` + "<p>Lorem ipsum dolor sit amet, line.</p>\n".repeat(300 + (i % 50)));
for (let i = 0; i < 8; i++) put(`v9/media/clip-${i}.bin`, crypto.randomBytes(big * 1024 * 1024 / 8));
put("v9/notes/Résumé – final (v2).md", "# notes\n"); put("v9/empty.txt", ""); put("v8/tools/lock-core.js", "module.exports={};\n"); put("a b/c d/e f.txt", "spaces\n");
const store = path.join(tmp, "store"), back = path.join(tmp, "back");
// 1 first seal with the public key only, then open
const s1 = sealStore(src, store, { pubPem });
ok("first seal needs only the public key", s1.written === s1.files && s1.kept === 0, JSON.stringify(s1));
ok("open gives back every file, byte for byte", restoreStore(store, back, privPem) === s1.files && same(src, back));
ok("sealed file names reveal nothing", !walk(store).some((r) => /page|clip|notes|html|md/i.test(r)));
// 2 a small change: only the changed files are stored again
const before = Object.fromEntries(walk(store).map((r) => [r, fs.statSync(path.join(store, r)).mtimeMs + ":" + sha(fs.readFileSync(path.join(store, r)))]));
put("v9/pages/page-3.html", "<!doctype html><title>changed</title>\n"); put("v9/pages/page-77.html", "<!doctype html><title>changed too</title>\n");
fs.rmSync(path.join(src, "v9/pages/page-500.html")); put("v9/pages/new-page.html", "<!doctype html><title>new</title>\n");
const s2 = sealStore(src, store, { pubPem, privPem });
ok("update stores 3 files, removes 3, keeps the rest", s2.written === 3 && s2.removed === 3 && s2.kept === s2.files - 3, JSON.stringify(s2));
const after = Object.fromEntries(walk(store).map((r) => [r, fs.statSync(path.join(store, r)).mtimeMs + ":" + sha(fs.readFileSync(path.join(store, r)))]));
const untouched = Object.keys(before).filter((r) => after[r] === before[r]).length;
ok("unchanged sealed files are not rewritten", untouched === s2.kept + 1, `${untouched} identical (kept files + key.json)`);
fs.rmSync(back, { recursive: true }); ok("open after update matches the new tree", restoreStore(store, back, privPem) === s2.files && same(src, back));
// 3 failure cases
let threw = false; try { sealStore(src, store, { pubPem }); } catch { threw = true; } ok("update without the private key is refused", threw);
threw = false; try { restoreStore(store, path.join(tmp, "x"), other.privateKey); } catch { threw = true; } ok("a different private key cannot open it", threw);
const victim = walk(store).find((r) => r.endsWith(".bin") && r !== "index.bin"); const vb = fs.readFileSync(path.join(store, victim)); vb[20] ^= 1; fs.writeFileSync(path.join(store, victim), vb);
threw = false; try { restoreStore(store, path.join(tmp, "y"), privPem); } catch { threw = true; } ok("a tampered sealed file is detected", threw);
vb[20] ^= 1; fs.writeFileSync(path.join(store, victim), vb);
const s3 = sealStore(src, store, { pubPem, privPem }); ok("sealing again with no change writes only the list", s3.written === 0 && s3.removed === 0, JSON.stringify(s3));
// 4 repository growth: today's single pack against the store, over 5 pushes with a small edit each
const git = (cwd, ...a) => execFileSync("git", a, { cwd, stdio: ["ignore", "pipe", "pipe"] }).toString();
const packLikeToday = (dir, out) => { const files = {}; for (const r of walk(dir).sort()) files[r] = fs.readFileSync(path.join(dir, r)).toString("base64");
  const data = zlib.gzipSync(Buffer.from(JSON.stringify(files))), key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
  fs.writeFileSync(out, JSON.stringify({ v: 1, k: crypto.publicEncrypt({ key: pubPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key).toString("base64"), iv: iv.toString("base64"), ct: Buffer.concat([c.update(data), c.final(), c.getAuthTag()]).toString("base64") })); };
const size = (d) => { git(d, "gc", "-q", "--prune=now"); return Number(execFileSync("du", ["-sk", path.join(d, ".git")]).toString().split("\t")[0]) / 1024; };
const A = path.join(tmp, "repoA"), B = path.join(tmp, "repoB"); const rows = [];
for (const d of [A, B]) { fs.mkdirSync(d); git(d, "init", "-q"); git(d, "config", "user.email", "t@t"); git(d, "config", "user.name", "t"); }
const storeB = path.join(B, "source");
for (let push = 0; push <= 5; push++) {
  if (push) { put(`v9/pages/page-${push}.html`, `<!doctype html><title>edit ${push}</title>\n` + "<p>changed</p>\n".repeat(200)); put("v9/css/site.css", "a{color:red}\n".repeat(1000 + push)); }
  packLikeToday(src, path.join(A, "source.pack")); git(A, "add", "-A"); git(A, "commit", "-qm", "push " + push);
  sealStore(src, storeB, storeExists(storeB) ? { pubPem, privPem } : { pubPem }); git(B, "add", "-A"); git(B, "commit", "-qm", "push " + push);
  rows.push([push, size(A).toFixed(1), size(B).toFixed(1)]);
}
console.log("\nrepository size in MB after each push   [push, single pack (today), store (draft)]"); rows.forEach((r) => console.log("  " + r.join("   ")));
const gA = (rows[5][1] - rows[0][1]) / 5, gB = (rows[5][2] - rows[0][2]) / 5;
console.log(`growth per push: single pack ${gA.toFixed(2)} MB, store ${gB.toFixed(3)} MB`);
ok("store grows far less per push than the single pack", gB < gA / 20);
fs.rmSync(path.join(tmp, "z"), { recursive: true, force: true }); ok("final open from the committed store matches", restoreStore(storeB, path.join(tmp, "z"), privPem) > 0 && same(src, path.join(tmp, "z")));
console.log("check:", JSON.stringify(checkStore(storeB)));
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
