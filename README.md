# Jerrin Varghese — Portfolio

Website: **https://jerrin-v.github.io/portfolio/** (password protected) · main site: [www.jerrindesign.com](https://www.jerrindesign.com).

## Last 3 successful publishes

<!-- publishes:start -->
| Version | Published (Dubai time) | UTC | Commit | Run |
|---|---|---|---|---|
| 8.1.22 | Tue, 1 Dec 2026, 10:06:18 AM (Dubai) | 2026-12-01 06:06:18 UTC | [08d78e3](https://github.com/jerrin-v/portfolio/commit/08d78e370a4b615393ba1c86fd3a87add4fc17dd) | [#89](https://github.com/jerrin-v/portfolio/actions/runs/46587513399) |
| 8.1.21 | Mon, 30 Nov 2026, 10:30:12 AM (Dubai) | 2026-11-30 06:30:12 UTC | [0860eb5](https://github.com/jerrin-v/portfolio/commit/0860eb516d080c7142794771c52a027413fe6e95) | [#88](https://github.com/jerrin-v/portfolio/actions/runs/46366653096) |
| 8.1.21 | Mon, 30 Nov 2026, 1:30:47 AM (Dubai) | 2026-11-29 21:30:47 UTC | [3772b68](https://github.com/jerrin-v/portfolio/commit/3772b6874259448a8a6167a296793ebc9887a0e2) | [#87](https://github.com/jerrin-v/portfolio/actions/runs/46312458213) |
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
