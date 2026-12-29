// Locks the design system pages again with a stronger setting: PBKDF2-SHA256 with 600,000 rounds instead of 100,000.
// The number of rounds travels in the payload ("salt.iv.ciphertext.rounds"), so older pages (three parts = 100,000) still open.
// All pages share one salt, so one password entry opens all of them.
import crypto from "node:crypto";
import zlib from "node:zlib";
export const ROUNDS = 600000;
// data page that oxds.html reads after unlocking; opened by itself it goes to oxds.html
export const DATA_PAGE = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>OXDS-2</title><script>location.replace("oxds.html")</script><script type="application/octet-stream" id="jv-enc">@@PAYLOAD@@</script>\n`;
export const payloadOf = (html) => { const m = /id="jv-enc"[^>]*>([^<]+)</.exec(html); return m && m[1].trim(); };
export async function openLocked(payload, pw) {
  const [salt, iv, ct, rounds] = payload.trim().split(".");
  const key = crypto.pbkdf2Sync(pw, Buffer.from(salt, "base64"), +rounds || 100000, 32, "sha256"), b = Buffer.from(ct, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  d.setAuthTag(b.subarray(b.length - 16));
  return zlib.gunzipSync(Buffer.concat([d.update(b.subarray(0, b.length - 16)), d.final()])).toString("utf8");
}
// Pictures that only the locked pages show are locked too. In the built site they are m/lk-<id>.webp; Wix gets only the sealed
// bytes under the same name (iv + AES-256-GCM + tag). Their key comes from SITE_PACK_KEY and is written only inside the locked pages, so it
// stays the same from push to push and an unchanged picture is not sent again. The small script below, also inside the locked page,
// opens each picture when it comes near the screen.
const LOADER = `<script id="lk-pics">(function(){var K=null;function key(){return K||(K=crypto.subtle.importKey('raw',Uint8Array.from(atob('@@PK@@'),function(c){return c.charCodeAt(0)}),'AES-GCM',false,['decrypt']))}
var C={};function pic(n){return C[n]||(C[n]=Promise.all([key(),fetch('m/'+n+'.webp').then(function(r){if(!r.ok)throw new Error(r.status);return r.arrayBuffer()})]).then(function(a){var b=new Uint8Array(a[1]);return crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12)},a[0],b.subarray(12))}).then(function(p){return URL.createObjectURL(new Blob([p],{type:'image/webp'}))}))}
function load(e){var n=e.getAttribute('data-lk');if(!n)return;e.removeAttribute('data-lk');pic(n).then(function(u){e.src=u}).catch(function(){e.setAttribute('data-lk',n)})}
function go(){var a=[].slice.call(document.querySelectorAll('img[data-lk]'));if(!('IntersectionObserver' in window)){a.forEach(load);return}var o=new IntersectionObserver(function(x){x.forEach(function(e){if(e.isIntersecting){o.unobserve(e.target);[].slice.call(e.target.querySelectorAll('img[data-lk]')).forEach(load)}})},{rootMargin:'1200px'});a.forEach(function(e){o.observe(e.closest('.media')||e.parentElement)});addEventListener('beforeprint',function(){a.forEach(load)})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})();</script>`;
const EMPTY = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
export const picsOf = (html) => [...new Set(html.match(/m\/lk-[\w-]+\.webp/g) || [])];
export const pictureKey = (secret) => crypto.createHmac("sha256", secret).update("portfolio-locked-pictures-v1").digest();
export function sealPicture(picKey, name, bytes) {
  const iv = crypto.createHmac("sha256", picKey).update(name + "\0").update(bytes).digest().subarray(0, 12); // same picture, same result
  const c = crypto.createCipheriv("aes-256-gcm", picKey, iv);
  return Buffer.concat([iv, c.update(bytes), c.final(), c.getAuthTag()]);
}
export function forWix(name, plain, picKey) { // the page as it goes inside the lock on Wix
  const pics = picsOf(plain);
  if (!pics.length) return plain;
  let out = plain.replace(/\ssrc="m\/(lk-[\w-]+)\.webp"/g, ` src="${EMPTY}" data-lk="$1"`);
  if (picsOf(out).length) throw new Error(name + ": a locked picture is used in a way the page cannot open: " + picsOf(out)[0]);
  const i = out.lastIndexOf("</body>");
  if (i < 0) throw new Error(name + " has no </body>");
  return out.slice(0, i) + LOADER.replace("@@PK@@", picKey.toString("base64")) + "\n" + out.slice(i);
}
export function makeLocker(pw, rounds = ROUNDS) {
  const salt = crypto.randomBytes(16), key = crypto.pbkdf2Sync(pw, salt, rounds, 32, "sha256");
  // gate: the password page of this version with @@PAYLOAD@@ (and @@VER@@, @@VV@@) in it; plain: the page that goes inside
  const lock = (name, gate, plain, version) => {
    if (gate.split("@@PAYLOAD@@").length !== 2) throw new Error("password page " + name + " has no single payload mark");
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(plain, "utf8"))), c.final(), c.getAuthTag()]);
    const payload = [salt, iv, ct].map((b) => b.toString("base64")).concat(rounds).join(".");
    return gate.split("@@VER@@").join(version).split("@@VV@@").join(version.replace(/\./g, "")).split("@@PAYLOAD@@").join(payload);
  };
  return lock;
}
