// Builds the password-protected GitHub copy of jerrindesign.com.
//
// The repo stores each version only as `v9/site.pack` and `v8/site.pack`: the plain site sealed with the public key in tools/site.pub.pem
// (RSA-OAEP-SHA256 wraps a random AES-256-GCM key). Only the GitHub workflow can open it, with the private key
// in the SITE_PACK_KEY secret. It then locks every page with the SITE_PASSWORD secret and publishes to GitHub Pages.
//
//   node tools/site-lock.mjs pack  <plainDir> <out.pack> [ver]  seal a plain build (needs only the public key)
//   node tools/site-lock.mjs build <v9/site.pack> <outDir> [<v8/site.pack>]   workflow: unseal + lock with $SITE_PASSWORD (needs $SITE_PACK_KEY); v8 goes to <outDir>/v8
//
// Media: on the first build the workflow downloads every Wix image/video the pages use and keeps them in media/
// (each file AES-GCM encrypted with one data key, wrapped by the public key in media/key.json). Later builds reuse
// them and only fetch new ones, so the published copy no longer depends on Wix. Pages point at m/<id>.<ext>.
// Source: source.pack holds the site's source files, sealed the same way as site.pack (not published).
//   node tools/site-lock.mjs source <srcDir> <out.pack>        seal the source backup
//   node tools/site-lock.mjs export <outDir>                   full offline copy: unlocked site with its WebP media (needs $SITE_PACK_KEY)
//   node tools/site-lock.mjs unseal <media/x.bin> <outFile>    open one sealed media file, e.g. media/backup/* (needs $SITE_PACK_KEY)
//   node tools/site-lock.mjs media-export <outDir> [v8]        every backed-up image and video with its readable name (needs $SITE_PACK_KEY)
//   node tools/site-lock.mjs seal-names <names.json> [v8]      seal the Wix id -> Media Manager name list into media/names.pack
// Media files have random-looking names; the readable names are sealed in media/names.pack and media/index.pack.
// On the locked GitHub copy, images and the showreel are encrypted too and are decrypted in the browser after unlock (sw.js).
// SITE_PUBLIC=true (repository variable) publishes without a password. Original uploads stay on Wix (only WebP is kept here).
//
// Page lock: gzip + AES-GCM-256, key from PBKDF2-SHA256 (600,000 rounds), one salt for the whole site so one
// unlock opens every page. "Remember me for 1 day" keeps the key for 24 hours; otherwise for the tab session.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nodeCrypto from "node:crypto";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ITER = 600000;
const PLAIN = new Set(["google16545ae81fbec641.html"]);   // Search Console token, no content
// 9.x pages: the password screen uses the 9.x design-system lock design (tools/gate-v9.css), 8.x pages keep CSS below.
const GATE_V9 = fs.readFileSync(new URL("./gate-v9.css", import.meta.url), "utf8");
// The whole GitHub copy is already behind the site password, so the 9.x design-system popup (concept.js asks for the
// DS password unless "jv-ds-k" is in sessionStorage) must not ask again: every page marks it as already open.
const DS_SKIP = `<script>try{sessionStorage.getItem('jv-ds-k')||sessionStorage.setItem('jv-ds-k','github-copy')}catch(e){}</script>`;
const DATA = new Set(["oxds-oxr.html"]);                  // data file fetched by oxds.html, encrypted but not a page
const te = new TextEncoder();
const b64 = (u) => Buffer.from(u).toString("base64");
const u8 = (s) => new Uint8Array(Buffer.from(s, "base64"));

async function gz(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()); }
async function gunz(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()); }

/* ---------- pack / unpack (whole site, sealed) ---------- */
function walk(dir, base = dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, base, out); else out.push(path.relative(base, p));
  }
  return out;
}
async function pack(dir, outFile, version = "") {
  const files = {};
  for (const rel of walk(dir).sort()) files[rel.split(path.sep).join("/")] = b64(fs.readFileSync(path.join(dir, rel)));
  const data = await gz(te.encode(JSON.stringify(files)));
  const key = nodeCrypto.randomBytes(32), iv = nodeCrypto.randomBytes(12);
  const c = nodeCrypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(data), c.final(), c.getAuthTag()]);
  const pub = fs.readFileSync(path.join(HERE, "site.pub.pem"), "utf8");
  const wrapped = nodeCrypto.publicEncrypt({ key: pub, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key);
  fs.writeFileSync(outFile, JSON.stringify({ v: 1, ver: version, k: b64(wrapped), iv: b64(iv), ct: b64(ct) }));
  console.log("packed", Object.keys(files).length, "files");
}
async function unpack(packFile, privPem) {
  const p = JSON.parse(fs.readFileSync(packFile, "utf8"));
  const key = nodeCrypto.privateDecrypt({ key: privPem, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(p.k, "base64"));
  const raw = Buffer.from(p.ct, "base64"), tag = raw.subarray(raw.length - 16), ct = raw.subarray(0, raw.length - 16);
  const d = nodeCrypto.createDecipheriv("aes-256-gcm", key, Buffer.from(p.iv, "base64")); d.setAuthTag(tag);
  const files = JSON.parse(new TextDecoder().decode(await gunz(Buffer.concat([d.update(ct), d.final()]))));
  return files; // { relPath: base64 }
}

/* ---------- page lock ---------- */
async function keyFor(pw, salt) {
  const base = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
}
async function enc(plain, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await gz(te.encode(plain))));
  return b64(salt) + "." + b64(iv) + "." + b64(ct);
}

const CSS = `.lk{min-height:calc(100svh - var(--hh));display:grid;grid-template-columns:minmax(0,440px);justify-content:center;align-content:center;padding:calc(var(--hh) + 48px) var(--pad) 72px}
.lk-in{width:100%;max-width:440px}
.lk-eb{font-size:14px;color:var(--muted);margin:0 0 12px}
.lk h1{font-size:clamp(32px,5vw,48px);line-height:1.05;letter-spacing:-.03em;font-weight:600;margin:0 0 16px;color:var(--ink)}
.lk-p{font-size:16px;line-height:1.5;color:var(--muted);margin:0 0 32px}
.lk form{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.lk label{font-size:14px;color:var(--muted)}
.lk-row{display:flex;gap:12px;align-items:stretch}
.lk-pw{position:relative;flex:1;min-width:0;display:flex}
.lk .lk-pw input{flex:1;padding-right:44px}
.lk .lk-eye{position:absolute;right:0;top:0;width:44px;height:48px;padding:0;background:transparent;color:var(--muted);display:grid;place-items:center;cursor:pointer}
.lk .lk-eye:hover{color:var(--ink)}
.lk .lk-eye:focus-visible{outline:2px solid var(--ink);outline-offset:-2px}
.lk .lk-pw input{flex:1;min-width:0;height:48px;border:0;border-bottom:1px solid var(--field);border-radius:0;background:transparent;color:var(--ink);font:inherit;font-size:18px;letter-spacing:.12em;padding:0}
.lk .lk-pw input:focus{outline:0;border-bottom-color:var(--ink)}
.lk button{height:48px;padding:0 24px;border:0;border-radius:0;background:var(--ink);color:var(--bg);font:inherit;font-size:16px;font-weight:500;cursor:pointer}
.lk button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.lk button[disabled]{opacity:.6;cursor:progress}
.lk .lk-rm{display:flex;align-items:center;gap:12px;margin-top:8px;font-size:14px;color:var(--ink);cursor:pointer;width:max-content}
.lk-rm input{appearance:none;-webkit-appearance:none;width:20px;height:20px;margin:0;border:1px solid var(--field);border-radius:0;background:transparent;display:grid;place-items:center;cursor:pointer}
.lk-rm input:checked{background:var(--ink);border-color:var(--ink)}
.lk-rm input:checked::after{content:"";width:9px;height:5px;border:solid var(--bg);border-width:0 0 1.5px 1.5px;transform:translateY(-1px) rotate(-45deg)}
.lk-rm input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.lk-err{min-height:20px;font-size:14px;color:#d1343b;margin:4px 0 0}
.lk-err:empty{display:none}
[data-theme="dark"] .lk-err{color:#ff7a7f}
.lk-note{font-size:14px;line-height:1.5;color:var(--muted);margin:32px 0 0;padding-top:16px;border-top:1px solid var(--line)}
.lk-note a{color:var(--ink);text-underline-offset:3px}
.lk-ts{font-size:12px;line-height:1.4;color:var(--muted);margin:12px 0 0;font-variant-numeric:tabular-nums}
html:not(.sg-ok) .lk-in{visibility:hidden}`;

// JVLOCK.open lets oxds.html read its encrypted data file (oxds-oxr.html) with the same key.
const JS = `document.documentElement.classList.remove('no-js');(function(){
var K='jv-site-key',el=document.getElementById('jv-site');if(!el)return;var E=el.textContent.trim().split('.');
function u8(b){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
function b64(u){var s='';for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)}
function dec(k,iv,ct){return crypto.subtle.decrypt({name:'AES-GCM',iv:u8(iv)},k,u8(ct)).then(function(p){return new Response(new Blob([p]).stream().pipeThrough(new DecompressionStream('gzip'))).text()})}
function imp(r){return crypto.subtle.importKey('raw',u8(r),'AES-GCM',true,['decrypt'])}
function stored(){var r=null;try{var l=JSON.parse(localStorage.getItem(K)||'null');if(l&&l.s===E[0]&&l.exp>Date.now())r=l.k;else if(l)localStorage.removeItem(K)}catch(e){}
 if(!r){try{var s=JSON.parse(sessionStorage.getItem(K)||'null');if(s&&s.s===E[0])r=s.k}catch(e){}}return r?imp(r):Promise.resolve(null)}
function forget(){try{localStorage.removeItem(K)}catch(e){}try{sessionStorage.removeItem(K)}catch(e){}}
function keep(k,rem){return crypto.subtle.exportKey('raw',k).then(function(r){var v={k:b64(new Uint8Array(r)),s:E[0]};
 try{sessionStorage.setItem(K,JSON.stringify(v))}catch(e){}if(rem){v.exp=Date.now()+864e5;try{localStorage.setItem(K,JSON.stringify(v))}catch(e){}}})}
var FB=false,MR=/m\\/[0-9a-f]{24}\\.(webp|mp4)/g,SWC=navigator.serviceWorker;
function swOn(){if(!SWC)return Promise.resolve(false);if(SWC.controller){SWC.register('sw.js').catch(function(){});return Promise.resolve(true)}
 return Promise.race([new Promise(function(res){setTimeout(function(){res(!!SWC.controller)},4000)}),
  new Promise(function(res){SWC.addEventListener('controllerchange',function(){res(true)},{once:true})}),
  SWC.register('sw.js').then(function(){return new Promise(function(){})},function(){return false})])}
function blobs(k,h){var u={};(h.match(MR)||[]).forEach(function(x){u[x]=0});var l=Object.keys(u);if(!l.length)return Promise.resolve(h);
 return Promise.all(l.map(function(x){return fetch(x).then(function(r){return r.arrayBuffer()}).then(function(b){b=new Uint8Array(b);return crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12)},k,b.subarray(12))})
 .then(function(p){u[x]=URL.createObjectURL(new Blob([p],{type:/mp4$/.test(x)?'video/mp4':'image/webp'}))}).catch(function(){})}))
 .then(function(){return h.replace(MR,function(x){return u[x]||x})})}
function show(k,h){window.JVLOCK={open:function(t){var m=/id="jv-enc"[^>]*>([^<]+)</.exec(t);if(!m)return Promise.resolve(t);var p=m[1].trim().split('.');return dec(k,p[1],p[2]).then(function(x){return FB?blobs(k,x):x})}};
 document.open();document.write(h);document.close()}
function open(k,h){return swOn().then(function(ok){if(ok)return crypto.subtle.exportKey('raw',k).then(function(r){if(SWC.controller)SWC.controller.postMessage({t:'key',k:b64(new Uint8Array(r)),s:E[0]});show(k,h)});
 FB=true;return blobs(k,h).then(function(x){show(k,x)})})}
var d=document.documentElement,f=document.getElementById('sg-f'),i=document.getElementById('sg-pw'),rm=document.getElementById('sg-rm'),b=f.querySelector('button[type=submit]'),er=document.getElementById('sg-err');
function ready(){d.classList.add('sg-ok')}
var ey=document.querySelector('.lk-eye');if(ey)ey.addEventListener('click',function(){var s=i.type==='password';i.type=s?'text':'password';ey.setAttribute('aria-label',s?'Hide password':'Show password');ey.innerHTML=s?'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>':'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';i.focus()});
if(!window.crypto||!crypto.subtle||!window.DecompressionStream){ready();er.textContent='This browser can\\'t open protected pages. Try a recent version of Chrome, Safari, Edge or Firefox.';b.disabled=true;return}
stored().then(function(k){return k?dec(k,E[1],E[2]).then(function(h){return open(k,h).then(function(){return true})}).catch(function(){forget();return false}):false}).then(function(ok){if(!ok){ready();i.focus()}});
f.addEventListener('submit',function(ev){ev.preventDefault();var v=i.value.trim();if(!v){er.textContent='Enter the password.';i.focus();return}
 b.disabled=true;b.textContent='Unlocking…';er.textContent='';
 crypto.subtle.importKey('raw',new TextEncoder().encode(v),'PBKDF2',false,['deriveKey']).then(function(base){return crypto.subtle.deriveKey({name:'PBKDF2',salt:u8(E[0]),iterations:${ITER},hash:'SHA-256'},base,{name:'AES-GCM',length:256},true,['decrypt'])})
 .then(function(k){return dec(k,E[1],E[2]).then(function(h){b.textContent='Opening…';return keep(k,rm.checked).then(function(){return open(k,h)})})})
 .catch(function(){b.disabled=false;b.textContent='Unlock';er.textContent='That password didn\\'t work. Check it and try again.';i.select()})});
})();`;

// 29 Nov 2026: images and the showreel on the locked GitHub copy are encrypted with the page key. sw.js (a service worker)
// decrypts them in the browser; it asks the open page for the key, which the page keeps after the password is entered.
// SW_KEY goes into every unlocked page so the service worker can still get the key after the page is replaced.
const SW_KEY = String.raw`<script>(function(){if(!('serviceWorker' in navigator))return;navigator.serviceWorker.addEventListener('message',function(e){if(!e.data||e.data.t!=='jv-key'||!e.ports[0])return;var r=null;[window.sessionStorage,window.localStorage].forEach(function(st){if(r)return;try{var v=JSON.parse(st.getItem('jv-site-key')||'null');if(v&&v.s==='SALT')r=v.k}catch(x){}});e.ports[0].postMessage({k:r,s:'SALT'})})})();</script>`;
const SW = String.raw`// Decrypts the portfolio's images and video after the password is entered (key from the open page).
var K=null,KS=null,C=new Map(),RX=/\/m\/[0-9a-f]{24}\.(webp|mp4)$/;
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
function u8(b){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
function setKey(r,s){if(K&&KS===s)return K;KS=s;C.clear();K=crypto.subtle.importKey('raw',u8(r),'AES-GCM',false,['decrypt']);return K}
self.addEventListener('message',function(e){var d=e.data;if(d&&d.t==='key'&&d.k)setKey(d.k,d.s)});
function ask(id){return(id?self.clients.get(id):Promise.resolve(null)).then(function(c){return c?[c]:self.clients.matchAll({type:'window'})}).then(function(cs){return new Promise(function(res){var n=cs.length,done=false;if(!n)return res(null);var t=setTimeout(function(){if(!done){done=true;res(null)}},3000);
 cs.forEach(function(c){var ch=new MessageChannel();ch.port1.onmessage=function(e){if(done)return;if(e.data&&e.data.k){done=true;clearTimeout(t);res(e.data)}else if(--n===0){done=true;clearTimeout(t);res(null)}};c.postMessage({t:'jv-key'},[ch.port2])})})})}
function key(id,again){if(again){K=null;KS=null}if(K)return K;return ask(id).then(function(d){return d?setKey(d.k,d.s):null})}
function dec(url,id,again){return Promise.resolve(key(id,again)).then(function(k){if(!k)throw new Error('no key');return fetch(url,{cache:again?'reload':'default'}).then(function(r){if(!r.ok)throw new Error('http '+r.status);return r.arrayBuffer()}).then(function(b){b=new Uint8Array(b);return crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12)},k,b.subarray(12))})})
 .catch(function(e){if(again)throw e;return dec(url,id,true)})}
function load(url,id,keep){if(keep&&C.has(url))return C.get(url);var p=dec(url,id,false);if(keep){C.set(url,p);p.catch(function(){C.delete(url)});if(C.size>3)C.delete(C.keys().next().value)}return p}
function resp(req,u,id){var mp4=/mp4$/.test(u.pathname),ty=mp4?'video/mp4':'image/webp';
 return load(u.href,id,mp4).then(function(buf){var n=buf.byteLength,rg=req.headers.get('range'),m=rg&&/bytes=(\d*)-(\d*)/.exec(rg);
  if(m&&(m[1]||m[2])){var s,en;if(m[1]){s=+m[1];en=m[2]?Math.min(+m[2],n-1):n-1}else{s=Math.max(0,n-(+m[2]));en=n-1}
   if(s>=n)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}});
   return new Response(buf.slice(s,en+1),{status:206,headers:{'Content-Type':ty,'Content-Range':'bytes '+s+'-'+en+'/'+n,'Content-Length':String(en-s+1),'Accept-Ranges':'bytes'}})}
  return new Response(buf,{status:200,headers:{'Content-Type':ty,'Content-Length':String(n),'Accept-Ranges':'bytes'}})})
 .catch(function(){return new Response('',{status:404})})}
self.addEventListener('fetch',function(e){var u=new URL(e.request.url);if(u.origin!==location.origin||!RX.test(u.pathname))return;e.respondWith(resp(e.request,u,e.clientId||e.resultingClientId))});
`;
const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const GATE_MAIN_V8 = (stamp) => `<main id="main" class="lk"><div class="lk-in"><p class="lk-eb">Portfolio</p><h1>Jerrin Varghese</h1><p class="lk-p">This portfolio is password protected. Enter the password to view it.</p><form id="sg-f" novalidate><input class="lk-un" type="text" name="username" autocomplete="username" value="portfolio" readonly tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none"><label for="sg-pw">Password</label><div class="lk-row"><span class="lk-pw"><input id="sg-pw" type="password" autocomplete="current-password" required aria-describedby="sg-err"><button type="button" class="lk-eye" aria-label="Show password"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span><button type="submit">Unlock</button></div><label class="lk-rm"><input id="sg-rm" type="checkbox"> Remember me for 1 day</label><p class="lk-err" id="sg-err" role="alert" aria-live="assertive"></p></form><p class="lk-note">The public site is <a href="https://www.jerrindesign.com">jerrindesign.com</a>.</p>${stamp ? `<p class="lk-ts">${stamp}</p>` : ""}</div><noscript><p class="lk-err">Turn on JavaScript to open this page.</p></noscript></main>`;
const GATE_MAIN_V9 = () => '<main id="main" class="lk"><div class="lk-in"><p class="lk-eb">Portfolio · Password protected</p><h1>Portfolio</h1>' +
  '<p class="lk-p">This portfolio is password protected. Enter the password to view it.</p>' +
  '<form id="sg-f" novalidate><input class="lk-un" type="text" name="username" autocomplete="username" value="portfolio" readonly tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none"><label for="sg-pw">Password</label><div class="lk-row"><span class="lk-pw"><input id="sg-pw" type="password" autocomplete="current-password" required aria-describedby="sg-err">' +
  '<button type="button" class="lk-eye" aria-label="Show password">' + EYE + '</button></span>' +
  '<a class="lk-x" href="https://www.jerrindesign.com">Cancel</a><button type="submit">Unlock</button></div>' +
  '<label class="lk-rm"><input id="sg-rm" type="checkbox"> Remember me for 1 day</label>' +
  '<p class="lk-err" id="sg-err" role="alert" aria-live="assertive"></p></form>' +
  '<p class="lk-note">The public site is <a href="https://www.jerrindesign.com">jerrindesign.com</a>.</p>' +
  '</div><noscript><p class="lk-err">Turn on JavaScript to open this page.</p></noscript></main>';
const pick = (h, re) => { const m = re.exec(h); return m ? m[0] : ""; };
function gate(blob, plain, stamp = "") {
  // Same layout as the design-system password screen: the page's head (no SEO text), site header, gate, footer.
  const head = plain.slice(plain.indexOf("<head>") + 6, plain.indexOf("</head>"))
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<script id="wix-site-script"[^>]*><\/script>/g, "")
    .replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, "")
    .replace(/<meta (name|property)="(description|og:[^"]*|twitter:[^"]*|robots)"[^>]*>/g, "")
    .replace(/<link rel="canonical"[^>]*>/g, "")
    .replace(/<title>[^<]*<\/title>/, "<title>Jerrin Varghese — Portfolio</title>")
    .replace(/\n\s*\n/g, "\n");
  const v9 = /src="js\/concept\.js/.test(plain);
  const header = pick(plain, /<header\s+class="(?:hdr|cm-hdr)[\s\S]*?<\/header>/).replace(/class="hdr\s+over"/, 'class="hdr"');
  const pageJs = v9 ? pick(plain, /<script[^>]*src="js\/concept\.js[^"]*"[^>]*><\/script>/) : '<script src="js/v8.js" defer></script>';
  const footer = pick(plain, /<footer[\s\S]*?<\/footer>/);
  return `<!doctype html>
<html lang="en" class="no-js" data-theme="light">
<head>${head}<meta name="robots" content="noindex, nofollow">
<style>${v9 ? GATE_V9 : CSS}</style>
</head>
<body>
${v9 ? "" : header}
${v9 ? GATE_MAIN_V9() : GATE_MAIN_V8(stamp)}
${v9 ? (stamp ? `<footer class="lk-ft">${stamp}</footer>` : "") : footer}
<script type="application/octet-stream" id="jv-site">${blob}</script>
<script>${JS}</script>
${pageJs}
</body>
</html>
`;
}

const WIX = /https:\/\/(?:static|video)\.wixstatic\.com\/[^"'\s)<>]+/g;
// Each version has its own folder in the repo: v9/ (the live site) and v8/ (the older design, same content), each with its
// site.pack and media/. useDir() points the media code at one of them.
let NAMES = null, PRIV = "", LAST_MEDIA = null;
let MEDIA_DIR = path.join(HERE, "..", "v9", "media");
function aesSeal(key, buf) { const iv = nodeCrypto.randomBytes(12), c = nodeCrypto.createCipheriv("aes-256-gcm", key, iv); return Buffer.concat([iv, c.update(buf), c.final(), c.getAuthTag()]); }
function aesOpen(key, buf) { const d = nodeCrypto.createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12)); d.setAuthTag(buf.subarray(buf.length - 16)); return Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]); }
function mediaKey(priv) {
  const kf = path.join(MEDIA_DIR, "key.json");
  if (fs.existsSync(kf)) return nodeCrypto.privateDecrypt({ key: priv, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(JSON.parse(fs.readFileSync(kf, "utf8")).k, "base64"));
  const key = nodeCrypto.randomBytes(32), pub = fs.readFileSync(path.join(HERE, "site.pub.pem"), "utf8");
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.writeFileSync(kf, JSON.stringify({ k: b64(nodeCrypto.publicEncrypt({ key: pub, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key)) }));
  return key;
}
const extOf = (u) => { const m = /\.(webp|jpe?g|png|gif|avif|svg|mp4|webm)$/i.exec(u.split("?")[0]); return m ? m[1].toLowerCase().replace("jpeg", "jpg") : "bin"; };
const idOf = (u) => nodeCrypto.createHash("sha1").update(u).digest("hex").slice(0, 20);
// Sealed JSON (same scheme as site.pack): anyone can write it with the public key, only SITE_PACK_KEY reads it.
function sealJSON(file, obj) {
  const key = nodeCrypto.randomBytes(32), iv = nodeCrypto.randomBytes(12), c = nodeCrypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]);
  const pub = fs.readFileSync(path.join(HERE, "site.pub.pem"), "utf8");
  const wrapped = nodeCrypto.publicEncrypt({ key: pub, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key);
  fs.writeFileSync(file, JSON.stringify({ v: 1, k: b64(wrapped), iv: b64(iv), ct: b64(ct) }));
}
function openJSON(file, priv) {
  const p = JSON.parse(fs.readFileSync(file, "utf8"));
  const key = nodeCrypto.privateDecrypt({ key: priv, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(p.k, "base64"));
  const raw = Buffer.from(p.ct, "base64"), d = nodeCrypto.createDecipheriv("aes-256-gcm", key, Buffer.from(p.iv, "base64"));
  d.setAuthTag(raw.subarray(raw.length - 16));
  return JSON.parse(Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString("utf8"));
}
// 29 Nov 2026: media files in the repo and on GitHub Pages have random-looking names (an HMAC of the readable name with the
// media key), so the file names say nothing. The readable names are kept sealed: media/names.pack (Wix file id -> Media
// Manager name, written from helpers/data/github-media-names.json with `seal-names`) and media/index.pack (file id ->
// readable file name, kept up to date by every build). `export` and `media-export` give the files their readable names back.
let NAMES_PACK, INDEX_PACK, BACKUP_DIR;
function useDir(verDir) {
  MEDIA_DIR = path.join(verDir, "media");
  NAMES_PACK = path.join(MEDIA_DIR, "names.pack"); INDEX_PACK = path.join(MEDIA_DIR, "index.pack"); BACKUP_DIR = path.join(MEDIA_DIR, "backup");
  NAMES = null;
}
const ridOf = (mkey, name) => nodeCrypto.createHmac("sha256", mkey).update(name).digest("hex").slice(0, 24);
const isRid = (s) => /^[0-9a-f]{24}$/.test(s);
function loadIndex(priv) { try { return openJSON(INDEX_PACK, priv); } catch { return { files: {}, backup: {} }; } }
function saveIndex(priv, idx) {
  const now = JSON.stringify(idx);
  let old = ""; try { old = JSON.stringify(openJSON(INDEX_PACK, priv)); } catch {}
  if (old !== now) { sealJSON(INDEX_PACK, idx); return true; }
  return false;
}
// Retired media kept in media/backup/ get random names too (their readable names go into the index).
function migrateBackup(mkey, idx) {
  if (!fs.existsSync(BACKUP_DIR)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(BACKUP_DIR)) {
    if (!f.endsWith(".bin")) continue;
    const base = f.slice(0, -4);
    if (isRid(base)) continue;
    const rid = ridOf(mkey, "backup/" + base);
    fs.renameSync(path.join(BACKUP_DIR, f), path.join(BACKUP_DIR, rid + ".bin"));
    idx.backup[rid] = base; n++;
  }
  return n;
}
const kindOf = (b) => b.toString("latin1", 4, 8) === "ftyp" ? "mp4" : b.toString("latin1", 0, 4) === "RIFF" ? "webp" : "bin";
// Media file names follow the Wix Media Manager (Wix file id -> display name), e.g.
// "Eagle Pro - Login page ..." -> eagle-pro-login-page-....webp (kept in the sealed index, used by export).
// A second use of the same Wix file with a different crop/size gets -share / -crop / -2 ... Files without a name keep the hash name.

const slugify = (s) => s.replace(/\.(webp|jpe?g|png|gif|mp4)$/i, "").normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/&/g, " and ").replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90).replace(/-+$/, "");
function namePlan(urls) {
  if (!NAMES) {
    NAMES = {};
    if (PRIV && fs.existsSync(NAMES_PACK)) NAMES = openJSON(NAMES_PACK, PRIV);
    else { try { NAMES = JSON.parse(fs.readFileSync(path.join(MEDIA_DIR, "names.json"), "utf8")); } catch {} }
  }
  const plan = {}, used = new Set();
  for (const c of [...urls].sort()) {
    let m = /video\.wixstatic\.com\/video\/62522e_([0-9a-f]+)\//.exec(c), key = m && m[1];
    if (!key && (m = /\/media\/62522e_([0-9a-f]+(?:f000)?)(?:~mv2)?\.([a-z0-9]+)/i.exec(c))) key = m[1] + "." + m[2].toLowerCase();
    const base = key && NAMES[key] ? slugify(NAMES[key]) : "";
    if (!base) { plan[c] = idOf(c); continue; }
    let n = base;
    if (used.has(n)) n = base + (/\/fill\/w_1200,h_630/.test(c) ? "-share" : /\/crop\//.test(c) ? "-crop" : "");
    for (let k = 2; used.has(n); k++) n = base + "-" + k;
    used.add(n); plan[c] = n;
  }
  return plan;
}
// GitHub copy only: one file per image (drop Wix size variants), Wix contact form removed (the email link stays).
// GitHub Pages serves the site under /<repo>/, so root links ("/jv-icon.svg") become relative and the 404 page's
// <base href="/"> points at the site folder. SITE_BASE overrides it (set it to "/" when a custom domain is used).
const ROOT_BASE = (process.env.SITE_BASE || "").trim() || (process.env.GITHUB_REPOSITORY ? "/" + process.env.GITHUB_REPOSITORY.split("/")[1] + "/" : "/");
let BASE = ROOT_BASE;
function prepPage(html) {
  return html
    .replace(/(\s(?:href|src))="\/(?=[^\/"])/g, '$1="')
    .replace(/<base href="\/">/, `<base href="${BASE}">`)
    .replace(/\s(?:srcset|imagesrcset|sizes|imagesizes)="(?!\d+x\d+")[^"]*"/g, "")
    .replace(/<script[^>]*src="js\/contact\.js"[^>]*><\/script>/g, "")
    .replace(/<div id="contact-form"[\s\S]*?<\/noscript>\s*<\/div>/, "");
}
// GitHub copy keeps one video (the 1080p showreel) and only WebP images.
const canon = (u) => u.replace(/(video\.wixstatic\.com\/video\/[^/]+\/)(?:360p|480p|720p)\//, "$11080p/")
  .replace(/,enc_avif\//, "/"); // the smaller live format uses the same backed-up picture
const isVideo = (u) => /video\.wixstatic\.com\//.test(u);
const isWebp = (b) => b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
let sharpLib = null;
async function toWebp(buf) {
  if (isWebp(buf)) return buf;
  if (!sharpLib) sharpLib = (await import("sharp")).default;
  return sharpLib(buf, { animated: true }).webp({ quality: 90, effort: 5 }).toBuffer();
}
// pageKey set (locked site): each file is published as m/<random id>.<ext>, encrypted with the page key, and the
// browser decrypts it after the password is entered (sw.js). pageKey null (public site / export): plain files with
// their readable names.
// lend: the media of the version built just before (v9). A file with the same address is read from there, so v8/media/ keeps
// only the pictures v9 does not have.
async function syncMedia(pages, priv, outDir, pageKey = null, lend = null) {
  const urls = new Set();
  for (const h of Object.values(pages)) for (const m of h.matchAll(WIX)) urls.add(m[0].replace(/[,.]+$/, ""));
  const key = mediaKey(priv), map = {}, done = {}, idx = loadIndex(priv);
  idx.files = idx.files || {}; idx.backup = idx.backup || {};
  let fetched = 0, kept = 0, shared = 0, failed = [], renamed = migrateBackup(key, idx);
  const plan = namePlan(new Set([...urls].map(canon))), files = {};
  for (const u of urls) {
    const c = canon(u), vid = isVideo(c);
    if (done[c]) { map[u] = done[c]; continue; }
    const name = plan[c], ext = vid ? "mp4" : "webp", rid = ridOf(key, name), store = path.join(MEDIA_DIR, rid + ".bin");
    const rel = "m/" + (pageKey ? rid : name) + "." + ext;
    // backups made before 29 Nov 2026 used the readable name, before 8.0.87 the hash name
    for (const old of [name, idOf(c)]) {
      const p = path.join(MEDIA_DIR, old + ".bin");
      if (!fs.existsSync(store) && fs.existsSync(p)) { fs.renameSync(p, store); renamed++; }
    }
    let buf = null;
    const lent = lend && lend.plan[c] ? path.join(lend.dir, ridOf(lend.key, lend.plan[c]) + ".bin") : "";
    const borrowed = !!lent && fs.existsSync(lent);
    if (borrowed) { buf = aesOpen(lend.key, fs.readFileSync(lent)); shared++; }
    else if (fs.existsSync(store)) { buf = aesOpen(key, fs.readFileSync(store)); kept++; }
    else {
      for (let t = 0; t < 3 && !buf; t++) {
        try { const r = await fetch(c); if (r.ok) buf = Buffer.from(await r.arrayBuffer()); } catch {}
      }
      if (buf && !vid) { try { buf = await toWebp(buf); } catch (e) { console.log("could not convert", c, e.message); buf = null; } }
      if (buf) { fs.writeFileSync(store, aesSeal(key, buf)); fetched++; } else failed.push(c);
    }
    if (buf) {
      if (!borrowed) files[rid] = name + "." + ext;
      fs.mkdirSync(path.join(outDir, "m"), { recursive: true });
      let out = buf;
      if (pageKey) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        out = Buffer.concat([Buffer.from(iv), Buffer.from(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, pageKey, buf))]);
      }
      fs.writeFileSync(path.join(outDir, rel), out); map[u] = done[c] = rel;
    }
  }
  // drop backed-up files the site no longer uses, so the repo holds only current media
  const keep = new Set(Object.keys(files).map((r) => r + ".bin"));
  for (const x of failed) for (const n of [ridOf(key, plan[x]), plan[x], idOf(x)]) keep.add(n + ".bin");
  let removed = 0;
  for (const f of fs.readdirSync(MEDIA_DIR)) if (f.endsWith(".bin") && !keep.has(f)) { fs.rmSync(path.join(MEDIA_DIR, f)); removed++; }
  idx.files = files;
  const changed = saveIndex(priv, idx);
  console.log("media:", Object.keys(done).length + failed.length, "files for", urls.size, "links,", kept, "from backup,", shared, "shared with v9,", fetched, "downloaded,", renamed, "renamed,", removed, "unused removed,", failed.length, "unavailable" + (changed ? ", index updated" : ""));
  if (failed.length) console.log("still on Wix:\n" + failed.join("\n"));
  LAST_MEDIA = { plan, key, dir: MEDIA_DIR };
  return map;
}
// media-export: every backed-up media file (current and retired) with its readable name.
function mediaExport(priv, outDir) {
  const key = mediaKey(priv), idx = loadIndex(priv);
  let n = 0, unnamed = 0;
  const put = (dir, f, name) => {
    const buf = aesOpen(key, fs.readFileSync(path.join(dir, f)));
    if (!name) { unnamed++; name = f.slice(0, -4); }
    if (!/\.\w+$/.test(name)) name += "." + kindOf(buf);
    const o = path.join(outDir, dir === BACKUP_DIR ? "backup" : "", name);
    fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, buf); n++;
  };
  for (const f of fs.readdirSync(MEDIA_DIR)) if (f.endsWith(".bin")) put(MEDIA_DIR, f, (idx.files || {})[f.slice(0, -4)]);
  if (fs.existsSync(BACKUP_DIR)) for (const f of fs.readdirSync(BACKUP_DIR)) if (f.endsWith(".bin")) put(BACKUP_DIR, f, (idx.backup || {})[f.slice(0, -4)]);
  console.log("exported", n, "media files to", outDir + (unnamed ? ` (${unnamed} without a name in the index)` : ""));
}
async function pageKeyFor(pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); return { salt, key: await keyFor(pw, salt) }; }
// sub: folder of the published site this version lives in ("" for v9, "v8/" for v8). shared: one salt and key for all
// versions built in the same run, so the password is asked once for both.
async function build(packFile, outDir, sub = "", shared = null) {
  useDir(path.dirname(path.resolve(packFile)));
  BASE = ROOT_BASE + sub;
  const priv = process.env.SITE_PACK_KEY, pw = (process.env.SITE_PASSWORD || "").trim();
  const pub = /^(1|true|yes)$/i.test((process.env.SITE_PUBLIC || "").trim());
  if (!priv) throw new Error("Secret SITE_PACK_KEY is missing.");
  if (!pw && !pub) throw new Error("Secret SITE_PASSWORD is missing. Add it under Settings → Secrets and variables → Actions.");
  PRIV = priv;
  const files = await unpack(packFile, priv);
  const ver = JSON.parse(fs.readFileSync(packFile, "utf8")).ver || "";
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date());
  const stamp = (ver ? "Version " + ver + " · " : "") + "Published " + when.replace(/ (am|pm)$/i, (m) => m.toUpperCase()) + " (Dubai time)";
  const { salt, key } = shared || await pageKeyFor(pw);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const pages = {};
  for (const [rel, data] of Object.entries(files)) if (rel.endsWith(".html") && !rel.includes("/")) pages[rel] = prepPage(Buffer.from(data, "base64").toString("utf8"));
  const mmap = await syncMedia(pages, priv, outDir, pub ? null : key, sub ? LAST_MEDIA : null);
  const swKey = pub ? "" : SW_KEY.replace("SALT", b64(salt));
  const local = (h) => h.replace(WIX, (u) => { const k = u.replace(/[,.]+$/, ""); return mmap[k] ? mmap[k] + u.slice(k.length) : u; })
    .replace(/<head>/, "<head>" + swKey + DS_SKIP);
  if (!pub) fs.writeFileSync(path.join(outDir, "sw.js"), SW);
  // pictures of the design system pages that ship as site files (m/lk-*.webp) are sealed with the page key too, like the other media
  if (!pub) for (const rel of Object.keys(files)) if (/^m\/lk-[\w-]+\.webp$/.test(rel)) {
    const to = "m/" + nodeCrypto.createHash("sha256").update(rel).digest("hex").slice(0, 24) + ".webp", iv = crypto.getRandomValues(new Uint8Array(12));
    fs.mkdirSync(path.join(outDir, "m"), { recursive: true });
    fs.writeFileSync(path.join(outDir, to), Buffer.concat([Buffer.from(iv), Buffer.from(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, Buffer.from(files[rel], "base64")))]));
    for (const r of Object.keys(pages)) pages[r] = pages[r].split(rel).join(to);
    delete files[rel];
  }
  let locked = 0;
  for (const [rel, data] of Object.entries(files)) {
    const out = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const buf = Buffer.from(data, "base64");
    if (pub && rel.endsWith(".html") && !rel.includes("/")) { fs.writeFileSync(out, local(pages[rel])); continue; }
    if (rel.endsWith(".html") && !rel.includes("/") && !PLAIN.has(rel)) {
      const plain = local(pages[rel]), blob = await enc(plain, key, salt);
      fs.writeFileSync(out, DATA.has(rel)
        ? `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><script type="application/octet-stream" id="jv-enc">${blob}</script>\n`
        : gate(blob, plain, stamp));
      locked++;
    } else fs.writeFileSync(out, buf);
  }
  if (!pub) fs.writeFileSync(path.join(outDir, "robots.txt"), "User-agent: *\nDisallow: /\n");
  if (pub) console.log("SITE_PUBLIC is on: pages published WITHOUT a password");
  fs.writeFileSync(path.join(outDir, ".nojekyll"), "");
  console.log("built", Object.keys(files).length, "files,", locked, "locked");
}

const [mode, x, y, z] = process.argv.slice(2);
const verDir = (v) => path.join(HERE, "..", v === "v8" ? "v8" : "v9");
useDir(verDir("v9"));
if (mode === "pack") await pack(x, y, z);
else if (mode === "source") await pack(x, y, "source");
else if (mode === "build") { // build <v9/site.pack> <outDir> [<v8/site.pack>]  — v8 goes to <outDir>/v8
  const shared = await pageKeyFor((process.env.SITE_PASSWORD || "").trim());
  await build(x, y, "", shared);
  if (z && fs.existsSync(z)) await build(z, path.join(y, "v8"), "v8/", shared);
}
else if (mode === "medianames") { // medianames <plainDir> — list the media the pages use and which are already backed up; needs SITE_PACK_KEY
  if (!process.env.SITE_PACK_KEY) throw new Error("Set SITE_PACK_KEY to the private key first.");
  PRIV = process.env.SITE_PACK_KEY;
  const urls = new Set(), mkey = mediaKey(PRIV);
  for (const f of fs.readdirSync(x)) if (f.endsWith(".html")) for (const m of prepPage(fs.readFileSync(path.join(x, f), "utf8")).matchAll(WIX)) urls.add(canon(m[0].replace(/[,.]+$/, "")));
  const plan = namePlan(urls);
  let have = 0, missing = 0, unnamed = 0;
  for (const [c, n] of Object.entries(plan)) {
    if (n === idOf(c)) unnamed++;
    if ([ridOf(mkey, n), n, idOf(c)].some((b) => fs.existsSync(path.join(MEDIA_DIR, b + ".bin")))) have++;
    else { missing++; console.log("new:", n); }
  }
  console.log(Object.keys(plan).length, "media,", have, "in backup,", missing, "to download,", unnamed, "without a name");
}
else if (mode === "seal-names") { // seal-names <names.json> — seal the Wix id -> Media Manager name list into media/names.pack (public key only)
  const names = JSON.parse(fs.readFileSync(x, "utf8"));
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  useDir(verDir(y));
  sealJSON(NAMES_PACK, names);
  console.log("sealed", Object.keys(names).length, "names to", path.relative(process.cwd(), NAMES_PACK));
}
else if (mode === "media-export") { // media-export <outDir> — every backed-up image and video with its readable name; needs SITE_PACK_KEY
  if (!process.env.SITE_PACK_KEY) throw new Error("Set SITE_PACK_KEY to the private key first.");
  useDir(verDir(y));
  mediaExport(process.env.SITE_PACK_KEY, x);
}
else if (mode === "export") { // export <outDir> — unlocked offline copy with its WebP media; needs SITE_PACK_KEY
  if (!process.env.SITE_PACK_KEY) throw new Error("Set SITE_PACK_KEY to the private key first.");
  process.env.SITE_PUBLIC = "true";
  await build(path.join(verDir("v9"), "site.pack"), x);
  const p8 = path.join(verDir("v8"), "site.pack");
  if (fs.existsSync(p8)) await build(p8, path.join(x, "v8"), "v8/");
  console.log("exported unlocked site to", x, "(v8 in its v8 folder)");
}
else if (mode === "restore") { // restore <any.pack> <outDir> — needs SITE_PACK_KEY in env
  if (!process.env.SITE_PACK_KEY) throw new Error("Set SITE_PACK_KEY to the private key first.");
  const files = await unpack(x, process.env.SITE_PACK_KEY);
  for (const [rel, data] of Object.entries(files)) { const o = path.join(y, rel); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, Buffer.from(data, "base64")); }
  console.log("restored", Object.keys(files).length, "files to", y);
}
else if (mode === "unseal") { // unseal <media/x.bin> <outFile> — open one sealed media file (e.g. media/backup/*); needs SITE_PACK_KEY
  if (!process.env.SITE_PACK_KEY) throw new Error("Set SITE_PACK_KEY to the private key first.");
  useDir(path.dirname(path.dirname(path.resolve(x)).replace(/[\\/]backup$/, "")));
  fs.writeFileSync(y, aesOpen(mediaKey(process.env.SITE_PACK_KEY), fs.readFileSync(x)));
  console.log("unsealed", x, "to", y);
}
else { console.log("usage: node tools/site-lock.mjs pack <plainDir> <out.pack> [ver] | source <srcDir> <out.pack> | build <site.pack> <outDir> | restore <x.pack> <outDir> | unseal <media/x.bin> <outFile> | media-export <outDir> | seal-names <names.json> | medianames <plainDir>"); process.exit(1); }
