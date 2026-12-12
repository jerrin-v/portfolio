#!/usr/bin/env python3
"""Pack the files a push writes to Wix into one zip, carried as the pixels of a grayscale PNG so it can travel
through the Wix Media Manager (Wix's runner cannot read GitHub directly). Same format as v9/push/mkbundle910.py:
the zip is AES-GCM sealed with a transport key derived from the zip's own sha256 (no key file, nothing to paste).
Everything in it is what Wix serves publicly anyway; the design system pages are already password-locked.

  python3 tools/mkbundle.py <wixDir> <file-list.txt> <outDir>     -> outDir/bundle.png + outDir/manifest.json
"""
import os, io, sys, zipfile, hashlib, zlib, struct, json
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

W, LIST, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
paths = sorted(p.strip() for p in open(LIST, encoding="utf-8") if p.strip())
files = []
for p in paths:
    if p.startswith("v8/") or ".." in p or p.startswith("/"):
        raise SystemExit("refusing path " + p)
    files.append((p, open(os.path.join(W, p), "rb").read()))
buf = io.BytesIO()
with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
    for p, b in files:
        zi = zipfile.ZipInfo(p, date_time=(2026, 1, 1, 0, 0, 0))
        zi.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(zi, b)
zb = buf.getvalue()
zsha = hashlib.sha256(zb).hexdigest()
key = hashlib.sha256(b"jv-bundle-v1|" + zsha.encode()).digest()
iv = os.urandom(12)
ct = iv + AESGCM(key).encrypt(iv, zb, None)
data = struct.pack(">I", len(ct)) + ct
Wd = 2048
H = (len(data) + Wd - 1) // Wd
data += b"\0" * (Wd * H - len(data))
raw = b"".join(b"\0" + data[i * Wd:(i + 1) * Wd] for i in range(H))
def chunk(t, d):
    return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", Wd, H, 8, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, "bundle.png"), "wb").write(png)
man = {"zipSha256": zsha, "count": len(files), "pngSha256": hashlib.sha256(png).hexdigest(),
       "files": {p: hashlib.sha256(b).hexdigest() for p, b in files}}
json.dump(man, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
print(len(files), "files, zip", len(zb), "bytes, png", len(png), "bytes")
