// Wix side of a push made with the Apply change workflow. Run the function with ExecuteWixAPI and attach two files:
// _deploy/bundle.png and _deploy/manifest.json (copied to file names ending in bundle.png / manifest.json). Set VER to
// "v9" (the live site, www.jerrindesign.com) or "v8" (the site "Portfolio 8.1.x Backup"). DELETE = last-result.json
// deploy.deletePaths. NAME = new Wix site name, or "" to leave it.
// It decodes the bundle (zip sealed with a key derived from its own sha256), checks every file against the manifest,
// writes them (keeps every other file, never touches the /v8/ folder of either site) and reads each one back.
async () => {
  const VER = "__VER__";
  const DELETE = [];
  const NAME = "";
  const SITE = { v9: "7cd5ea35-e6b6-4f3f-bd7e-b617e7c17388", v8: "aa75db9f-d1b5-4bcf-beef-a79f9d0ce9cc" }[VER];
  const F = wix.headless.files;
  const u8 = (s64) => { const s = atob(s64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const att = (e) => attachments.find((a) => a.path.endsWith(e)).content;
  const MANIFEST = JSON.parse(new TextDecoder().decode(u8(att("manifest.json"))));
  const v8 = await F.list({ siteId: SITE, prefix: "v8/", limit: 200 });
  const v8n = (v8.files || []).length;
  if (v8n < 60) return { error: "v8 backup copy missing", n: v8n };
  const png = u8(att("bundle.png"));
  const dv = new DataView(png.buffer);
  let p = 8; let W = 0; let H = 0; let ct = 0; let bd = 0; const idat = [];
  while (p < png.length) {
    const len = dv.getUint32(p);
    const type = String.fromCharCode(png[p + 4], png[p + 5], png[p + 6], png[p + 7]);
    const d = png.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") { const h = new DataView(d.buffer, d.byteOffset); W = h.getUint32(0); H = h.getUint32(4); bd = d[8]; ct = d[9]; }
    else if (type === "IDAT") idat.push(d);
    p += 12 + len;
  }
  if (bd !== 8 || ct !== 0) return { error: "png format changed by Wix", bd, ct };
  const zl = new Uint8Array(idat.reduce((a, b) => a + b.length, 0));
  let o = 0; for (const d of idat) { zl.set(d, o); o += d.length; }
  const raw = new Uint8Array(await new Response(new Blob([zl]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const f = raw[y * (W + 1)];
    const row = raw.subarray(y * (W + 1) + 1, (y + 1) * (W + 1));
    for (let x = 0; x < W; x++) {
      const a = x > 0 ? out[y * W + x - 1] : 0; const b = y > 0 ? out[(y - 1) * W + x] : 0; const c = x > 0 && y > 0 ? out[(y - 1) * W + x - 1] : 0;
      let v = row[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c; const pa = Math.abs(pp - a); const pb = Math.abs(pp - b); const pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * W + x] = v & 255;
    }
  }
  const n = new DataView(out.buffer).getUint32(0);
  const blob = out.subarray(4, 4 + n);
  const keyBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("jv-bundle-v1|" + MANIFEST.zipSha256));
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);
  const zip = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: blob.subarray(0, 12) }, key, blob.subarray(12)));
  if (hex(await crypto.subtle.digest("SHA-256", zip)) !== MANIFEST.zipSha256) return { error: "zip hash" };
  const entries = (await wix.unzip(zip)).filter((e) => !e.path.endsWith("/"));
  if (entries.length !== MANIFEST.count) return { error: "entries", n: entries.length };
  for (const e of entries) {
    if (e.path.startsWith("v8/") || !MANIFEST.files[e.path]) return { error: "unexpected file " + e.path };
    if (hex(await crypto.subtle.digest("SHA-256", e.bytes)) !== MANIFEST.files[e.path]) return { error: "file hash " + e.path };
  }
  const DEL = DELETE;
  for (const d of DEL) { if (d.startsWith("v8/") || d.includes("..") || MANIFEST.files[d]) return { error: "bad delete " + d }; }
  const TEXT = /\.(html|css|js|xml|txt|svg|json)$/;
  const writes = entries.map((e) => (TEXT.test(e.path) ? { path: e.path, content: e.text() } : { path: e.path, content: b64(e.bytes), encoding: "base64" }));
  let pr = null; let lastErr = null;
  for (let t = 0; t < 3 && !pr; t++) {
    try { pr = await F.patch({ siteId: SITE, files: writes, deletePaths: DEL, agent: "claude-code/apply-change" }); }
    catch (e) { lastErr = String(e && e.message ? e.message : e).slice(0, 300); }
  }
  if (!pr) return { error: "patch failed", lastErr };
  const bad = [];
  for (const w of writes) {
    if (w.encoding) continue;
    let t = ""; let off = 0; let part;
    do { part = await F.read({ siteId: SITE, path: w.path, offset: off }); t += part.text; off = part.offset + part.length; } while (part.hasMore);
    if (t !== w.content) bad.push(w.path);
  }
  const still = [];
  for (const d of DEL) { const l = await F.list({ siteId: SITE, prefix: d, limit: 5 }); if ((l.files || []).some((x) => (x.path || x) === d)) still.push(d); }
  if (still.length) bad.push(...still.map((d) => "not deleted " + d));
  const v8b = await F.list({ siteId: SITE, prefix: "v8/", limit: 200 });
  if (NAME) await wix.request({ scope: "site", siteId: SITE, method: "POST", url: "https://www.wixapis.com/site-properties/v4/properties/business-profile", body: { businessProfile: { siteDisplayName: NAME }, fields: { paths: ["siteDisplayName"] } } });
  const rb = await wix.request({ scope: "site", siteId: SITE, method: "GET", url: "https://www.wixapis.com/site-properties/v4/properties?fields.paths=siteDisplayName" });
  const rbd = rb && rb.data ? rb.data : {};
  return { written: writes.length, deleted: DEL, readBackMismatch: bad, warning: pr.warning || null, v8Before: v8n, v8After: (v8b.files || []).length, name: (rbd.properties && rbd.properties.siteDisplayName) || null };
}
