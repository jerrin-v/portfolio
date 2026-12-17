# Jerrin Varghese — Portfolio

Website: **https://jerrin-v.github.io/portfolio/** (password protected) · main site: [www.jerrindesign.com](https://www.jerrindesign.com).

## Last 3 successful publishes

<!-- publishes:start -->
| Version | Published (Dubai time) | UTC | Commit | Run |
|---|---|---|---|---|
| 9.1.51 | Thu, 17 Dec 2026, 12:57:30 PM (Dubai) | 2026-12-17 08:57:30 UTC | [7bfa4a9](https://github.com/jerrin-v/portfolio/commit/7bfa4a99ab4428c15be73657e0eabb9db31d6e24) | [#29](https://github.com/jerrin-v/portfolio/actions/runs/50015114861) |
| 9.1.50 | Thu, 17 Dec 2026, 12:23:10 PM (Dubai) | 2026-12-17 08:23:10 UTC | [1a9f4fd](https://github.com/jerrin-v/portfolio/commit/1a9f4fd61a2d92a9a799fcac0df769c20cd41aac) | [#28](https://github.com/jerrin-v/portfolio/actions/runs/50009369045) |
| 9.1.49 | Thu, 17 Dec 2026, 11:59:56 AM (Dubai) | 2026-12-17 07:59:56 UTC | [a6708b0](https://github.com/jerrin-v/portfolio/commit/a6708b0af435d6a9ed2db71f97ff3c74e663d2d6) | [#27](https://github.com/jerrin-v/portfolio/actions/runs/50005429670) |
<!-- publishes:end -->

Updated automatically after every successful publish.

## Going back to an earlier version

**Any version from 9.1.27 on** is in this repository's history: every publish commit holds the full sealed site
(`site.pack`) and source. To go back, ask Claude, with the word "push", to *"put <version> back on Wix and GitHub"*.
It is done as a new version (the number moves forward) whose files are checked byte for byte against the old one
before they go live.

**9.0.22** (live 8–9 Dec 2026) and **8.1.37** (live 5–7 Dec 2026, the design before the 9.0.1 redesign) are no longer
in this repository. Their sealed copies (`backups/9.0.22/`, `backups/8.1.37/` with the Wix revert script, and the
`backup/…` branches) are in the full history kept offline on Jerrin's Mac:
`~/Documents/Backup-Sector/Git-Hub-Files/Master-Backup/12-Dec-2026/Portfolio/Git-full-history/portfolio.git`.
8.1.37 is also still on the Wix site as the `/v8/` folder, and an unlocked copy is in
`~/Documents/Backup-Sector/Git-Hub-Files/Production-(Master)/Portfolio/Archive/8.1.37`.
Putting either back means bringing those files from the Mac first; ask Claude.

## Full backup — works without Wix

- `site.pack` — every file of the site, sealed.
- `media/` — every image the site shows (WebP) plus the 1080p showreel, each file sealed, with random-ID file names. The readable names are sealed too (`media/names.pack`, `media/index.pack`) and come back with `export` / `media-export` (see RESTORE.md). `media/backup/` keeps retired media; the workflow never removes it.
- On the published site the images and the showreel are encrypted as well and open only after the password (decrypted in the browser by `sw.js`).
- Original uploads (full-quality PNG/JPG) stay in the Wix media library; this repo keeps only the WebP versions.
- `source/` — the source files, sealed one file at a time (see `tools/store.mjs`). Formerly `source.pack`. Contents: the source files (page sources, CSS, build and push tools, content, notes), sealed. The old v7 version is not kept here.
- The workflow downloads new media from Wix once, saves it here (commit "Update sealed media backup") and removes what the site no longer uses.
- The contact form is replaced here by the email link (the form needs Wix).

**If Wix is ever gone, see [RESTORE.md](RESTORE.md)**: publish this site without a password, save an offline version, or rebuild from source.
