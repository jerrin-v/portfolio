# Jerrin Varghese — Portfolio

Website: **https://jerrin-v.github.io/portfolio/** (password protected) · main site: [www.jerrindesign.com](https://www.jerrindesign.com).

## Last 3 successful publishes

<!-- publishes:start -->
| Version | Published (Dubai time) | UTC | Commit | Run |
|---|---|---|---|---|
| 8.1.36 | Sat, 5 Dec 2026, 10:23:33 AM (Dubai) | 2026-12-05 06:23:33 UTC | [286fa20](https://github.com/jerrin-v/portfolio/commit/286fa2076a67687a7814ba012b1a8bbc2c8027cf) | [#103](https://github.com/jerrin-v/portfolio/actions/runs/47488588948) |
| 8.1.35 | Sat, 5 Dec 2026, 10:07:00 AM (Dubai) | 2026-12-05 06:07:00 UTC | [596c5f8](https://github.com/jerrin-v/portfolio/commit/596c5f8bea8e328e5c387fb378be917492b222fc) | [#102](https://github.com/jerrin-v/portfolio/actions/runs/47487134829) |
| 8.1.34 | Fri, 4 Dec 2026, 8:32:18 PM (Dubai) | 2026-12-04 16:32:18 UTC | [ca8c0f3](https://github.com/jerrin-v/portfolio/commit/ca8c0f3aa9cbebd60eb1a17e34fc25561213c6b3) | [#101](https://github.com/jerrin-v/portfolio/actions/runs/47376725692) |
<!-- publishes:end -->

Updated automatically after every successful publish.

## Full backup — works without Wix

- `site.pack` — every file of the site, sealed.
- `media/` — every image the site shows (WebP) plus the 1080p showreel, each file sealed, with random-ID file names. The readable names are sealed too (`media/names.pack`, `media/index.pack`) and come back with `export` / `media-export` (see RESTORE.md). `media/backup/` keeps retired media; the workflow never removes it.
- On the published site the images and the showreel are encrypted as well and open only after the password (decrypted in the browser by `sw.js`).
- Original uploads (full-quality PNG/JPG) stay in the Wix media library; this repo keeps only the WebP versions.
- `source.pack` — the source files (page sources, CSS, build and push tools, content, notes), sealed. The old v7 version is not kept here.
- The workflow downloads new media from Wix once, saves it here (commit "Update sealed media backup") and removes what the site no longer uses.
- The contact form is replaced here by the email link (the form needs Wix).

**If Wix is ever gone, see [RESTORE.md](RESTORE.md)**: publish this site without a password, save an offline version, or rebuild from source.
