// Locks the design system pages of v8 for Wix, in v8's own password page design (the same page 8.1.37 used).
//   await lockV8(siteDir, wixDir, gateDir, password)
// gateDir (sealed, inside v8/source.pack as lock/) holds one password page per locked page with @@PAYLOAD@@ in it.
// Payload: "salt.iv.ciphertext" of the gzipped page, AES-GCM-256, key from PBKDF2-SHA256 (100,000 rounds). All pages
// share one salt, so one password entry opens all of them.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";

export async function lockV8(siteDir, wixDir, gateDir, pw) {
  const salt = crypto.randomBytes(16), key = crypto.pbkdf2Sync(pw, salt, 100000, 32, "sha256");
  const seal = (text) => {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(text, "utf8"))), c.final(), c.getAuthTag()]);
    return [salt, iv, ct].map((b) => b.toString("base64")).join(".");
  };
  for (const f of ["ds-alpha.html", "ds-hcds.html", "oxds.html"]) {
    const g = fs.readFileSync(path.join(gateDir, f), "utf8");
    if (g.split("@@PAYLOAD@@").length !== 2) throw new Error("lock page " + f + " has no single payload mark");
    fs.writeFileSync(path.join(wixDir, f), g.split("@@PAYLOAD@@").join(seal(fs.readFileSync(path.join(siteDir, f), "utf8"))));
  }
  const d = "oxds-oxr.html"; // data file oxds.html reads after unlocking
  fs.writeFileSync(path.join(wixDir, d), `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><script type="application/octet-stream" id="jv-enc">${seal(fs.readFileSync(path.join(siteDir, d), "utf8"))}</script>\n`);
}
