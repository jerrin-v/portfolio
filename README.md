# Jerrin Varghese — Portfolio

Website: **https://jerrin-v.github.io/portfolio/** (password protected) · main site: [www.jerrindesign.com](https://www.jerrindesign.com).

## Last 3 successful publishes

<!-- publishes:start -->
| Version | Published (Dubai time) | UTC | Commit | Run |
|---|---|---|---|---|
| 8.1.24 | Wed, 2 Dec 2026, 10:52:40 AM (Dubai) | 2026-12-02 06:52:40 UTC | [2c8c23a](https://github.com/jerrin-v/portfolio/commit/2c8c23a745a796a1b22effad93825021a676cfd2) | [#91](https://github.com/jerrin-v/portfolio/actions/runs/46827962028) |
| 8.1.23 | Tue, 1 Dec 2026, 10:45:27 AM (Dubai) | 2026-12-01 06:45:27 UTC | [ed1b901](https://github.com/jerrin-v/portfolio/commit/ed1b9011b683f7e678ca41d0cb425a2991b41f13) | [#90](https://github.com/jerrin-v/portfolio/actions/runs/46592753820) |
| 8.1.22 | Tue, 1 Dec 2026, 10:06:18 AM (Dubai) | 2026-12-01 06:06:18 UTC | [08d78e3](https://github.com/jerrin-v/portfolio/commit/08d78e370a4b615393ba1c86fd3a87add4fc17dd) | [#89](https://github.com/jerrin-v/portfolio/actions/runs/46587513399) |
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
