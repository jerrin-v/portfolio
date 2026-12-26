# Jerrin Varghese — Portfolio

Website: **https://jerrin-v.github.io/portfolio/** (password protected) · main site: [www.jerrindesign.com](https://www.jerrindesign.com).

## Two versions, one repository

| Folder | Version | Where it is live |
|---|---|---|
| `v9/` | the main site | [www.jerrindesign.com](https://www.jerrindesign.com) (Wix) and [jerrin-v.github.io/portfolio](https://jerrin-v.github.io/portfolio/) |
| `v8/` | the older design with the same content | the Wix site "Portfolio 8.1.x Backup" and [jerrin-v.github.io/portfolio/v8](https://jerrin-v.github.io/portfolio/v8/) |

The same password opens both GitHub pages. Content changes are made in both versions; the design stays separate.

## Last 3 successful publishes

<!-- publishes:start -->
| Version | Published (Dubai time) | UTC | Commit | Run |
|---|---|---|---|---|
| 9.1.74 + 8.1.48 | Sat, 26 Dec 2026, 12:42:12 PM (Dubai) | 2026-12-26 08:42:12 UTC | [de8cf90](https://github.com/jerrin-v/portfolio/commit/de8cf90134f0c9d37746f2dd221acd749de202b3) | [#63](https://github.com/jerrin-v/portfolio/actions/runs/51923160228) |
| 9.1.74 + 8.1.47 | Sat, 26 Dec 2026, 12:39:13 PM (Dubai) | 2026-12-26 08:39:13 UTC | [9aef11b](https://github.com/jerrin-v/portfolio/commit/9aef11bf3d7f10514ffc83a6fcb20d94aa5c4724) | [#62](https://github.com/jerrin-v/portfolio/actions/runs/51922828755) |
| 9.1.73 + 8.1.47 | Sat, 26 Dec 2026, 11:53:09 AM (Dubai) | 2026-12-26 07:53:09 UTC | [110a94a](https://github.com/jerrin-v/portfolio/commit/110a94a091fcaf869feaf7afe2e0c902a196c1ff) | [#61](https://github.com/jerrin-v/portfolio/actions/runs/51918015921) |
<!-- publishes:end -->

Updated automatically after every successful publish.

## Going back to an earlier version

**The latest 3 versions of each design** are in this repository's history: every publish commit holds the full sealed site
(`v9/site.pack`, `v8/site.pack`) and source. To go back, ask Claude, with the word "push", to *"put <version> back on Wix and GitHub"*.
It is done as a new version (the number moves forward) whose files are checked byte for byte against the old one
before they go live.

**Older versions** are not here any more. The full history up to 9.1.72 / 8.1.46 (every commit, sealed as it was here) and the
versions before 9.1.27, 8.1.37 included, are kept offline by Jerrin. 8.1.37 is also still on both Wix sites as the `/v8/` folder.
Putting one back means bringing those files first; ask Claude.

## Full backup — works without Wix

- `v9/site.pack`, `v8/site.pack` — every file of each version, sealed.
- `v9/media/` — every image the site shows (WebP) plus the 1080p showreel, each file sealed, with random-ID file names. The readable names are sealed too (`v9/media/names.pack`, `v9/media/index.pack`) and come back with `export` / `media-export` (see RESTORE.md). `v9/media/backup/` keeps retired media; the workflow never removes it. `v8/media/` holds only the pictures v9 does not have.
- On the published site the images and the showreel are encrypted as well and open only after the password (decrypted in the browser by `sw.js`).
- Original uploads (full-quality PNG/JPG) stay in the Wix media library; this repo keeps only the WebP versions.
- `v9/source/` — the source files, sealed one file at a time (see `tools/store.mjs`). `v8/source.pack` is the same for v8, in one piece. Contents: the source files (page sources, CSS, build and push tools, content, notes), sealed. The old v7 version is not kept here.
- The workflow downloads new media from Wix once, saves it here (commit "Update sealed media backup") and removes what the site no longer uses.
- The contact form is replaced here by the email link (the form needs Wix).

**If Wix is ever gone, see [RESTORE.md](RESTORE.md)**: publish this site without a password, save an offline version, or rebuild from source.
