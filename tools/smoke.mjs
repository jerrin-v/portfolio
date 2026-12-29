// Quick check of the finished build in a real browser, before anything is published. A problem stops the push.
//   node tools/smoke.mjs <siteDir> [page.html ...]
// Every page, phone and desktop: it opens without a script error, has a title, one h1 and real text, its own CSS and JS files
// are there, and nothing scrolls sideways. Pictures from outside are not loaded, so it stays quick and needs no network.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".txt": "text/plain", ".xml": "application/xml" };
const PART = new Set(["oxds-oxr.html", "x-cashflow-demo.html"]); // not pages of their own
export async function smoke(siteDir, pages) {
  const { chromium } = await import("playwright");
  const list = (pages && pages.length ? pages : fs.readdirSync(siteDir)).filter((f) => f.endsWith(".html") && !PART.has(f) && !/^google[0-9a-f]+\.html$/.test(f)).sort(); // Google’s proof-of-ownership file is not a page
  const server = http.createServer((q, res) => {
    const p = path.join(siteDir, decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
    if (!p.startsWith(siteDir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(), bad = [];
  try {
    for (const width of [390, 1440]) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
      for (const f of list) {
        const page = await ctx.newPage(), say = (t) => bad.push(`${f} at ${width}: ${t}`);
        page.on("pageerror", (e) => say("script error: " + String(e.message).slice(0, 120)));
        page.on("response", (r) => { const u = r.url(); if (r.status() === 404 && u.startsWith(base) && /\.(css|js|woff2)(\?|$)/.test(u)) say("missing file " + u.slice(base.length)); });
        await page.goto(base + f, { waitUntil: "load", timeout: 45000 });
        await page.waitForTimeout(250);
        const r = await page.evaluate(() => ({ title: document.title.trim().length, h1: document.querySelectorAll("h1").length, text: document.body.innerText.trim().length, over: document.documentElement.scrollWidth - innerWidth }));
        if (!r.title) say("no title"); if (r.h1 !== 1) say(r.h1 + " main headings"); if (r.text < 60) say("almost no text"); if (r.over > 1) say("scrolls sideways by " + r.over + "px");
        await page.close();
      }
      await ctx.close();
    }
  } finally { await browser.close(); server.close(); }
  return { pages: list.length, bad };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const r = await smoke(path.resolve(process.argv[2]), process.argv.slice(3));
  console.log(r.pages + " pages checked, " + r.bad.length + " problems"); r.bad.forEach((b) => console.log(" -", b));
  process.exit(r.bad.length ? 1 : 0);
}
