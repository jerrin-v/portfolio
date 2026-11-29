# Jerrin Varghese — Portfolio

Website: **https://jerrin-v.github.io/portfolio/** (password protected) · main site: [www.jerrindesign.com](https://www.jerrindesign.com).

## Last 3 successful publishes

<!-- publishes:start -->
| Version | Published (Dubai time) | UTC | Commit | Run |
|---|---|---|---|---|
| 8.1.19 | Sun, 29 Nov 2026, 10:56:20 PM (Dubai) | 2026-11-29 18:56:20 UTC | [e853550](https://github.com/jerrin-v/portfolio/commit/e8535507e5074065f377186550d56f3e532cf798) | [#84](https://github.com/jerrin-v/portfolio/actions/runs/46297923777) |
| 8.1.18 | Sun, 29 Nov 2026, 10:27:36 PM (Dubai) | 2026-11-29 18:27:36 UTC | [33264fd](https://github.com/jerrin-v/portfolio/commit/33264fd5fdc80fb9cf70d01860bc8485efacb759) | [#83](https://github.com/jerrin-v/portfolio/actions/runs/46295252766) |
| 8.1.17 | Sun, 29 Nov 2026, 10:07:53 PM (Dubai) | 2026-11-29 18:07:53 UTC | [3429b18](https://github.com/jerrin-v/portfolio/commit/3429b18835128fcdb981d10bcaecd42b8feab0ff) | [#82](https://github.com/jerrin-v/portfolio/actions/runs/46293356358) |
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
