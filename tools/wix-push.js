// Wix side of a push made with the Apply change workflow. Fill the four values from _change/last-result.json and the
// UploadImageToWixSite result, then run the whole function with ExecuteWixAPI (siteId = the live portfolio site).
// It decodes _deploy/bundle.png (zip sealed with a key derived from its own sha256), checks every file against the
// manifest, writes them (keeps every other file, never touches /v8/), reads each one back, renames the site to
// "Portfolio <version>" and moves the bundle picture to the Wix trash. Files the change deleted (MANIFEST.deletePaths,
// copied from last-result.json deploy.deletePaths) are removed in the same patch and checked to be gone.
async () => {
  const SITE = "7cd5ea35-e6b6-4f3f-bd7e-b617e7c17388";
  const VERSION = "__VERSION__";
  const PNG_URL = "__PNG_URL__";
  const MEDIA_ID = "__MEDIA_ID__";
  const MANIFEST = __MANIFEST__;
  const F = wix.headless.files;
  const u8 = (s64) => { const s = atob(s64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const v8 = await F.list({ siteId: SITE, prefix: "v8/", limit: 200 });
  const v8n = (v8.files || []).length;
  if (v8n < 60) return { error: "v8 backup copy missing", n: v8n };
  const r = await wix.request({ scope: "account", method: "GET", url: PNG_URL, responseType: "base64" });
  const png = u8(r.data);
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
  const DEL = MANIFEST.deletePaths || [];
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
  const body = { businessProfile: { siteDisplayName: "Portfolio " + VERSION }, fields: { paths: ["siteDisplayName"] } };
  await wix.request({ scope: "site", siteId: SITE, method: "POST", url: "https://www.wixapis.com/site-properties/v4/properties/business-profile", body });
  const rb = await wix.request({ scope: "site", siteId: SITE, method: "GET", url: "https://www.wixapis.com/site-properties/v4/properties?fields.paths=siteDisplayName" });
  let trashed = false;
  if (!bad.length && MEDIA_ID) {
    try { await wix.request({ scope: "site", siteId: SITE, method: "POST", url: "https://www.wixapis.com/site-media/v1/bulk/files/delete", body: { fileIds: [MEDIA_ID], permanent: false } }); trashed = true; }
    catch (e) { trashed = String(e && e.message ? e.message : e).slice(0, 200); }
  }
  const rbd = rb && rb.data ? rb.data : {};
  return { written: writes.length, deleted: pr.deleted || DEL, missingDeletes: pr.missingDeletes || [], readBackMismatch: bad, warning: pr.warning || null, v8Before: v8n, v8After: (v8b.files || []).length,
    renamed: (rbd.properties && rbd.properties.siteDisplayName) || rbd.siteDisplayName || null, bundleTrashed: trashed };
}
