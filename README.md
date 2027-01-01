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
| 9.1.96 + 8.1.65 | Fri, 1 Jan 2027, 8:24:06 PM (Dubai) | 2027-01-01 16:24:06 UTC | [1977e09](https://github.com/jerrin-v/portfolio/commit/1977e09adb91efb2c00d4b16a105e6a00ff08272) | [#102](https://github.com/jerrin-v/portfolio/actions/runs/53165333892) |
| 9.1.95 + 8.1.65 | Fri, 1 Jan 2027, 6:25:11 PM (Dubai) | 2027-01-01 14:25:11 UTC | [47fd376](https://github.com/jerrin-v/portfolio/commit/47fd3762edf543f5dcc719c1e95e78efaad178b9) | [#101](https://github.com/jerrin-v/portfolio/actions/runs/53151342826) |
| 9.1.95 + 8.1.64 | Fri, 1 Jan 2027, 6:04:57 PM (Dubai) | 2027-01-01 14:04:57 UTC | [f31b634](https://github.com/jerrin-v/portfolio/commit/f31b63441eaa1dd4893428c645d203a23292f892) | [#100](https://github.com/jerrin-v/portfolio/actions/runs/53149022917) |
<!-- publishes:end -->

Updated automatically after every successful publish.

## Font change

- **9.1.84 is the last v9 version with the Barlow font.** To see or bring back the Barlow design, use 9.1.84. **It stays in this repository until Jerrin says it can go**, also when it is older than the last 3.
- **From 9.1.85 (30 Dec 2026)** v9 uses Jerrin's own font family, Faculty Glyphic X, on every page. It is based on Faculty Glyphic; the licence is in `fonts/OFL.txt` on the site.
- The design system examples keep their own fonts. v8 did not change and still uses Barlow.

## Going back to an earlier version

**The latest 3 versions of each design, and v9 9.1.84,** are in this repository's history: every publish commit holds the full sealed site
(`v9/site.pack`, `v8/site.pack`) and source. To go back, ask Claude, with the word "push", to *"put <version> back on Wix and GitHub"*.
It is done as a new version (the number moves forward) whose files are checked byte for byte against the old one
before they go live.

**Older versions** are not here any more. The full history up to 9.1.83 / 8.1.55, the versions 9.1.85 to 9.1.92 and
8.1.56, 8.1.57 and 8.1.59 to 8.1.62 (every commit, sealed as it was here) and the versions before 9.1.27, 8.1.37 included, are kept offline by Jerrin. 8.1.37 is also still on both Wix sites as the `/v8/` folder.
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
