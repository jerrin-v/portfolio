# Jerrin Varghese — Portfolio

Website: **https://jerrin-v.github.io/portfolio/** (password protected) · main site: [www.jerrindesign.com](https://www.jerrindesign.com).

## Last 3 successful publishes

<!-- publishes:start -->
| Version | Published (Dubai time) | UTC | Commit | Run |
|---|---|---|---|---|
| 8.1.29 | Fri, 4 Dec 2026, 2:02:12 PM (Dubai) | 2026-12-04 10:02:12 UTC | [51ac5bb](https://github.com/jerrin-v/portfolio/commit/51ac5bbb887da3151096cb027719c63fc7290df0) | [#96](https://github.com/jerrin-v/portfolio/actions/runs/47311912219) |
| 8.1.28 | Fri, 4 Dec 2026, 1:51:58 PM (Dubai) | 2026-12-04 09:51:58 UTC | [b0fb9c9](https://github.com/jerrin-v/portfolio/commit/b0fb9c9b419c30084e254f145b6e19c9166e8e0f) | [#95](https://github.com/jerrin-v/portfolio/actions/runs/47310354502) |
| 8.1.27 | Fri, 4 Dec 2026, 1:45:29 PM (Dubai) | 2026-12-04 09:45:29 UTC | [c7cdb39](https://github.com/jerrin-v/portfolio/commit/c7cdb3988c0c8066936426d9a858f6f6343e7474) | [#94](https://github.com/jerrin-v/portfolio/actions/runs/47309336584) |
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
