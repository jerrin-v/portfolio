# Jerrin Varghese — Portfolio

> **Repository history (12 Dec 2026).** This repository was started fresh at version 9.1.27 to keep it small. The full earlier history, the `backups/8.1.37` and `backups/9.0.22` folders and the `backup/8.1.37` and `backup/9.0.22` branches live in [`jerrin-v/portfolio-archive`](https://github.com/jerrin-v/portfolio-archive). Where this README mentions `backups/…` or a backup branch, look there.

Website: **https://jerrin-v.github.io/portfolio/** (password protected) · main site: [www.jerrindesign.com](https://www.jerrindesign.com).

## Last 3 successful publishes

<!-- publishes:start -->
| Version | Published (Dubai time) | UTC | Commit | Run |
|---|---|---|---|---|
| 9.1.27 | Sat, 12 Dec 2026, 8:03:06 AM (Dubai) | 2026-12-12 04:03:06 UTC | [971f013](https://github.com/jerrin-v/portfolio/commit/971f0138fd48fc8561363d8ea9aed331a50a6305) | [#173](https://github.com/jerrin-v/portfolio/actions/runs/48928431463) |
| 9.1.26 | Fri, 11 Dec 2026, 8:25:32 PM (Dubai) | 2026-12-11 16:25:32 UTC | [b3185c4](https://github.com/jerrin-v/portfolio/commit/b3185c4831b31919999da59eb21ef8531c1e2b29) | [#171](https://github.com/jerrin-v/portfolio/actions/runs/48824311717) |
| 9.1.25 | Fri, 11 Dec 2026, 4:45:19 PM (Dubai) | 2026-12-11 12:45:19 UTC | [4c431e8](https://github.com/jerrin-v/portfolio/commit/4c431e83e0842f9fa7f08abf0b80944001aeefac) | [#170](https://github.com/jerrin-v/portfolio/actions/runs/48785174981) |
<!-- publishes:end -->

Updated automatically after every successful publish.

## Going back to an earlier version

**9.0.22** (live 8–9 Dec 2026, the last 9.0 version before the 9.1 sequence) is kept in full, sealed, in
[`backups/9.0.22/`](backups/9.0.22/README.md) and as the branch `backup/9.0.22` (commit 13a785e). The folder also
holds `wix.pack`, the exact file set that was live on Wix (design-system pages locked). Ask Claude, with the word
"push", to *"put 9.0.22 back on Wix and GitHub from backups/9.0.22"*; [backups/9.0.22/README.md](backups/9.0.22/README.md)
has the steps.

**8.1.37** (live 5–7 Dec 2026, the design before the 9.0.1 redesign) is kept in full, sealed, in
[`backups/8.1.37/`](backups/8.1.37/README.md), as the branch `backup/8.1.37` (commit 9a63fa4), and as the
`/v8/` folder on the Wix site. [backups/8.1.37/README.md](backups/8.1.37/README.md) explains how to put it back on
www.jerrindesign.com (one Wix call) and on GitHub, at any time.

## Full backup — works without Wix

- `site.pack` — every file of the site, sealed.
- `media/` — every image the site shows (WebP) plus the 1080p showreel, each file sealed, with random-ID file names. The readable names are sealed too (`media/names.pack`, `media/index.pack`) and come back with `export` / `media-export` (see RESTORE.md). `media/backup/` keeps retired media; the workflow never removes it.
- On the published site the images and the showreel are encrypted as well and open only after the password (decrypted in the browser by `sw.js`).
- Original uploads (full-quality PNG/JPG) stay in the Wix media library; this repo keeps only the WebP versions.
- `source/` — the source files, sealed one file at a time (see `tools/store.mjs`). Formerly `source.pack`. Contents: the source files (page sources, CSS, build and push tools, content, notes), sealed. The old v7 version is not kept here.
- The workflow downloads new media from Wix once, saves it here (commit "Update sealed media backup") and removes what the site no longer uses.
- The contact form is replaced here by the email link (the form needs Wix).

**If Wix is ever gone, see [RESTORE.md](RESTORE.md)**: publish this site without a password, save an offline version, or rebuild from source.
