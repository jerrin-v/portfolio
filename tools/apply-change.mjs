// Applies one described change to the sealed site and source, inside GitHub Actions, so a push works from any device
// without the private key ever leaving GitHub's encrypted secrets.
//
//   node tools/apply-change.mjs _change/change.json        (needs SITE_PACK_KEY in env; run by .github/workflows/apply-change.yml)
//   node tools/apply-change.mjs --test <change.json> <siteDir> <srcDir>   (local dry run on plain folders, no keys, no packs)
//
// change.json is data only (no code is run from it):
// {
//   "version": "9.1.5", "from": "9.1.4", "message": "one line for the commit",
//   "edits": [ { "pack": "site" | "source", "path": "css/site-core.css", "op": "append" | "replace" | "write" | "delete",
//                "text": "...", "old": "...", "new": "...", "count": 1 } ],
//   "siteVersionLine": true,   // "Version <from>" -> "Version <version>" in every site page (not v8/)
//   "sourceVersion": true,     // VERSION = "<from>" -> "<version>" in v9/concept/live910.py
//   "bust": true,              // refresh the ?v= cache keys with the source's v9/push/bust.py
//   "readme": "one paragraph added at the top of v9/README.md",
//   "check": { "pages": ["index.html"], "widths": [375, 768, 1440],
//              "items": [ { "label": "main buttons", "selector": "main a.pill.pri" } ] }
// }
//   "passwordChange": true     // only when SITE_PASSWORD was changed on purpose: skips the check that it opens the live pages
// Also builds the Wix copy (design system pages locked with SITE_PASSWORD, checked by unlocking them again) and packs
// the files Wix needs into _deploy/bundle.png + _deploy/manifest.json (see tools/wix-push.js).
// Writes _change/last-result.json (changed files with sha1, version, measurements). It never prints or stores the key
// or the password.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { storeExists, sealStore, restoreStore } from "./store.mjs";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, "..");
// The source is kept as a sealed store (one sealed file per source file, see store.mjs) so a push stores only what
// changed. Until the first run after this change it is still the single source.pack, which that run converts.
const SRC_STORE = path.join(ROOT, "source"), SRC_PACK = path.join(ROOT, "source.pack");
// Pages that are password-locked on Wix. Every run locks them again from the built page with SITE_PASSWORD.
const LOCKED = new Set(["ds-alpha.html", "ds-hcds.html", "oxds.html", "oxds-oxr.html"]);
// Text in the sealed files that GitHub secret scanning would mistake for a cloud key (it is random ciphertext):
// Amazon access key ids, and Tencent Cloud ids in both forms (AKID… and IKID…; an IKID match was flagged on 10 Dec 2026).
const SECRETISH = /(?:AKIA|ASIA)[0-9A-Z]{16}|(?:AKID|IKID)[0-9A-Za-z]{32}/;

const sha1 = (b) => crypto.createHash("sha1").update(b).digest("hex");
const walk = (dir, base = dir, out = []) => {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, base, out); else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
};
const snapshot = (dir) => Object.fromEntries(walk(dir).map((r) => [r, sha1(fs.readFileSync(path.join(dir, r)))]));
const lock = (args) => execFileSync("node", [path.join(HERE, "site-lock.mjs"), ...args], { stdio: ["ignore", "pipe", "pipe"] }).toString();

// The design system pages: "salt.iv.ciphertext.gz", AES-GCM with a PBKDF2-SHA256 (100k) key from the password.
async function openLocked(payload, pw) {
  const [salt, iv, ct] = payload.trim().split(".");
  const u8 = (b) => Uint8Array.from(Buffer.from(b, "base64"));
  const base = await crypto.webcrypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.webcrypto.subtle.deriveKey({ name: "PBKDF2", salt: u8(salt), iterations: 100000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const gz = await crypto.webcrypto.subtle.decrypt({ name: "AES-GCM", iv: u8(iv) }, key, u8(ct));
  return await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
// True when the password opens the live Alpha DS page (so a push never locks the pages with a different password by mistake).
async function livePasswordOk(pw) {
  const r = await fetch("https://www.jerrindesign.com/ds-alpha.html", { headers: { "cache-control": "no-cache" } });
  const m = /id="jv-enc"[^>]*>([^<]+)</.exec(await r.text());
  if (!m) throw new Error("could not read the live Alpha DS page");
  try { await openLocked(m[1], pw); return true; } catch { return false; }
}

function count(s, sub) { let n = 0, i = 0; while ((i = s.indexOf(sub, i)) >= 0) { n++; i += sub.length; } return n; }

export function applyEdits(change, siteDir, srcDir) {
  const notes = [];
  if (!/^\d+\.\d+\.\d+$/.test(change.version || "") || !/^\d+\.\d+\.\d+$/.test(change.from || "")) throw new Error("version and from must look like 9.1.5");
  for (const [i, e] of (change.edits || []).entries()) {
    const dir = e.pack === "site" ? siteDir : e.pack === "source" ? srcDir : null;
    if (!dir) throw new Error(`edit ${i}: pack must be "site" or "source"`);
    if (!e.path || e.path.includes("..") || path.isAbsolute(e.path)) throw new Error(`edit ${i}: bad path`);
    const f = path.join(dir, e.path);
    if (e.op === "delete") {
      if (e.path.startsWith("v8/")) throw new Error(`edit ${i}: never delete from v8/`);
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) throw new Error(`edit ${i}: ${e.pack}:${e.path} does not exist`);
      fs.rmSync(f); notes.push(`delete ${e.pack}:${e.path}`); continue;
    }
    if (e.op === "write") { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.text); notes.push(`write ${e.pack}:${e.path}`); continue; }
    if (!fs.existsSync(f)) throw new Error(`edit ${i}: ${e.pack}:${e.path} does not exist`);
    let s = fs.readFileSync(f, "utf8");
    if (e.op === "append") { if (s.endsWith(e.text)) throw new Error(`edit ${i}: ${e.path} already ends with this text`); s += e.text; }
    else if (e.op === "replace") {
      const n = count(s, e.old), want = e.count ?? 1;
      if (n !== want) throw new Error(`edit ${i}: "${String(e.old).slice(0, 60)}" found ${n} times in ${e.path}, expected ${want}`);
      s = s.split(e.old).join(e.new);
    } else throw new Error(`edit ${i}: op must be append, replace, write or delete`);
    fs.writeFileSync(f, s);
    notes.push(`${e.op} ${e.pack}:${e.path}`);
  }
  if (change.siteVersionLine) {
    let n = 0;
    for (const r of walk(siteDir)) {
      if (!r.endsWith(".html") || r.startsWith("v8/")) continue;
      const f = path.join(siteDir, r), s = fs.readFileSync(f, "utf8");
      const t = s.split(`Version ${change.from}`).join(`Version ${change.version}`);
      if (t !== s) { fs.writeFileSync(f, t); n++; }
    }
    if (!n) throw new Error(`no page says "Version ${change.from}"`);
    notes.push(`version line in ${n} pages`);
  }
  if (change.sourceVersion) {
    const f = path.join(srcDir, "v9/concept/live910.py"), s = fs.readFileSync(f, "utf8");
    const a = `VERSION = "${change.from}"`;
    if (count(s, a) !== 1) throw new Error(`live910.py does not have ${a}`);
    fs.writeFileSync(f, s.replace(a, `VERSION = "${change.version}"`));
    notes.push("live910.py VERSION");
  }
  if (change.readme) {
    const f = path.join(srcDir, "v9/README.md"), s = fs.readFileSync(f, "utf8");
    const i = s.indexOf("\n\n");
    if (i < 0) throw new Error("v9/README.md has no first paragraph");
    fs.writeFileSync(f, s.slice(0, i + 2) + change.readme.trim() + "\n\n" + s.slice(i + 2));
    notes.push("v9/README.md");
  }
  if (change.bust) {
    const out = execFileSync("python3", [path.join(srcDir, "v9/push/bust.py"), siteDir]).toString().trim();
    notes.push(out);
  }
  return notes;
}

async function measure(siteDir, check) {
  if (!check || !(check.items || []).length) return null;
  const { chromium } = await import("playwright");
  const http = await import("node:http");
  const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" };
  const server = http.createServer((q, res) => {
    const p = path.join(siteDir, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
    if (!p.startsWith(siteDir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port, browser = await chromium.launch(), rows = [];
  try {
    for (const w of check.widths || [375, 768, 1440]) {
      const page = await browser.newPage({ viewport: { width: w, height: 900 } });
      // pages load images from Wix; block the network so the check is quick and only measures this build
      await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
      for (const p of check.pages || ["index.html"]) {
        await page.goto(`http://127.0.0.1:${port}/${p}`, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(300);
        for (const it of check.items) {
          const found = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => {
            const s = getComputedStyle(e), r = e.getBoundingClientRect();
            return [s.fontSize, s.fontWeight, r.height ? Math.round(r.height) + "px" : "hidden"].join(" ");
          }), it.selector);
          const uniq = [...new Set(found)];
          rows.push({ width: w, page: p, item: it.label, count: found.length, values: uniq });
        }
      }
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  return rows;
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--test") {
    const [, cf, siteDir, srcDir] = args;
    const change = JSON.parse(fs.readFileSync(cf, "utf8"));
    const before = snapshot(siteDir);
    const notes = applyEdits(change, siteDir, srcDir);
    const after = snapshot(siteDir);
    const changed = Object.keys(after).filter((r) => after[r] !== before[r]);
    const deleted = Object.keys(before).filter((r) => !(r in after));
    console.log(JSON.stringify({ notes, deleted, changed: changed.map((r) => [r, after[r].slice(0, 10)]), check: await measure(siteDir, change.check) }, null, 1));
    return;
  }
  const cf = args[0];
  if (!cf) throw new Error("usage: node tools/apply-change.mjs _change/change.json");
  if (!process.env.SITE_PACK_KEY) throw new Error("SITE_PACK_KEY is not set");
  const change = JSON.parse(fs.readFileSync(cf, "utf8"));
  const siteVer = JSON.parse(fs.readFileSync(path.join(ROOT, "site.pack"), "utf8")).ver || "";
  if (siteVer !== change.from) throw new Error(`site.pack is ${siteVer}, but this change is from ${change.from}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "apply-"));
  const siteDir = path.join(tmp, "site"), srcDir = path.join(tmp, "src");
  try {
    lock(["restore", path.join(ROOT, "site.pack"), siteDir]);
    if (storeExists(SRC_STORE)) restoreStore(SRC_STORE, srcDir, process.env.SITE_PACK_KEY);
    else lock(["restore", SRC_PACK, srcDir]);
    const before = snapshot(siteDir);
    const notes = applyEdits(change, siteDir, srcDir);
    const after = snapshot(siteDir);
    const changed = Object.keys(after).filter((r) => after[r] !== before[r]).sort();
    const deleted = Object.keys(before).filter((r) => !(r in after) && !r.startsWith("v8/")).sort();
    const check = await measure(siteDir, change.check);
    // --- the Wix copy: the same files, with the design system pages locked with SITE_PASSWORD ---
    const pw = (process.env.SITE_PASSWORD || "").trim();
    if (!pw) throw new Error("SITE_PASSWORD is not set");
    if (!change.passwordChange && !(await livePasswordOk(pw))) throw new Error("SITE_PASSWORD does not open the live design system pages. If the password was changed on purpose, add \"passwordChange\": true");
    const wixDir = path.join(tmp, "wix");
    fs.cpSync(siteDir, wixDir, { recursive: true });
    const runner = path.join(srcDir, "v9/push/_lock_run.cjs");
    const l901 = fs.readFileSync(path.join(srcDir, "v9/push/lock901.js"), "utf8");
    const fixed = l901.replace('require("/home/claude/p8site/v8/tools/lock-core.js")', "require(" + JSON.stringify(path.join(srcDir, "v8/tools/lock-core.js")) + ")");
    if (fixed === l901) throw new Error("lock901.js no longer has the expected lock-core path");
    fs.writeFileSync(runner, fixed);
    try { execFileSync("node", [runner, siteDir, wixDir], { env: { ...process.env, JV_PW: pw }, stdio: ["ignore", "pipe", "pipe"] }); }
    finally { fs.rmSync(runner, { force: true }); }
    execFileSync("python3", [path.join(srcDir, "v9/push/bust.py"), wixDir]);
    for (const f of LOCKED) {
      const w = fs.readFileSync(path.join(wixDir, f), "utf8");
      const m = /id="jv-enc"[^>]*>([^<]+)</.exec(w);
      if (!m) throw new Error(f + " has no locked payload");
      if ((await openLocked(m[1], pw)) !== fs.readFileSync(path.join(siteDir, f), "utf8")) throw new Error(f + " does not unlock to the built page");
    }
    const upload = [...new Set([...changed.filter((r) => !LOCKED.has(r) && !r.startsWith("v8/") && r in after), ...LOCKED])].sort();
    const listFile = path.join(tmp, "upload.txt");
    fs.writeFileSync(listFile, upload.join("\n") + "\n");
    fs.rmSync(path.join(ROOT, "_deploy"), { recursive: true, force: true });
    execFileSync("python3", [path.join(HERE, "mkbundle.py"), wixDir, listFile, path.join(ROOT, "_deploy")]);
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "_deploy/manifest.json"), "utf8"));
    // seal again until the sealed text has nothing that looks like a cloud access key (GitHub would flag it)
    const reseal = (dir, out, ver, mode) => {
      for (let i = 1; i <= 120; i++) {
        lock(mode === "source" ? ["source", dir, out] : ["pack", dir, out, ver]);
        if (!SECRETISH.test(fs.readFileSync(out, "utf8"))) return i;
      }
      throw new Error("could not reseal " + out + " without a key-like pattern");
    };
    const triesSite = reseal(siteDir, path.join(ROOT, "site.pack"), change.version, "site");
    const pubPem = fs.readFileSync(path.join(HERE, "site.pub.pem"), "utf8");
    const srcStore = sealStore(srcDir, SRC_STORE, { pubPem, privPem: process.env.SITE_PACK_KEY });
    // prove both packs open again and match what was built
    for (const [pack, dir] of [["site.pack", siteDir], ["source", srcDir]]) {
      const back = path.join(tmp, "back-" + pack);
      if (pack === "source") restoreStore(SRC_STORE, back, process.env.SITE_PACK_KEY);
      else lock(["restore", path.join(ROOT, pack), back]);
      const a = snapshot(dir), b = snapshot(back);
      if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(pack + " does not open back to the same files");
    }
    // only now that the store is proven to open back to the same files: retire the old single pack
    fs.rmSync(SRC_PACK, { force: true });
    const result = {
      version: change.version, from: change.from, message: change.message || "",
      appliedUtc: new Date().toISOString(), notes,
      changedSiteFiles: changed.map((r) => ({ path: r, sha1: after[r], lockedOnWix: LOCKED.has(r) })),
      resealTries: { site: triesSite },
      sourceStore: srcStore,
      passwordChange: !!change.passwordChange,
      deletedSiteFiles: deleted,
      deploy: { png: "_deploy/bundle.png", zipSha256: manifest.zipSha256, count: manifest.count, files: manifest.files, deletePaths: deleted },
      check
    };
    fs.writeFileSync(path.join(ROOT, "_change/last-result.json"), JSON.stringify(result, null, 1) + "\n");
    console.log(`applied ${change.version}: ${changed.length} site files changed`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error("apply-change failed:", e.message); process.exit(1); });
