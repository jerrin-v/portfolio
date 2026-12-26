# Change requests (push from any device)

A push no longer needs Jerrin's Mac. The private key stays in the `SITE_PACK_KEY` secret and the design system
password in `SITE_PASSWORD`; neither is ever downloaded or printed.

1. Claude writes the change (format at the top of `tools/apply-change.mjs`), seals it with the public key
   (`node tools/change-seal.mjs seal change.json _change/change.sealed`) and pushes only the sealed file to `main`. A plain
   `change.json` is never committed: this repository is public and a change can hold text of the locked pages.
   Edits can change any site file, add whole new pages (`"op": "write"`), and change the design system pages.
2. **Apply change** (GitHub Actions) opens the version's `site.pack` and source, applies the edits, measures the listed items in
   a real browser, opens every page on a phone and a desktop size (`tools/smoke.mjs`; any problem stops the push), checks that `SITE_PASSWORD` opens the live design system pages (skipped with `"passwordChange": true`),
   locks those pages again with it (600,000 rounds, `tools/relock.mjs`) and proves they unlock to the built pages, packs every file Wix needs into
   `_deploy/bundle.png` + `_deploy/manifest.json`, seals both packs again, proves they open back, commits, deletes
   the sealed change and starts **Publish site**.
3. Claude attaches `_deploy/bundle.png` and `_deploy/manifest.json` to `tools/wix-push.js` and runs it with ExecuteWixAPI: it
   checks every file's sha256, writes, and reads back. Then Claude commits the removal of `_deploy/`.

The change is for v9 (the live site) unless it says `"site": "v8"`. Each version has its own number; push one change at a time and
wait for it to finish. A content change goes into both versions.

Changing the password: update the `SITE_PASSWORD` secret, then push a change with `"passwordChange": true`
(e.g. from = version, no edits). Both the live site and the GitHub copy then use the new password.

Still needs the Mac: new images that ship as site files (most pictures live in the Wix media library and need nothing),
and anything that needs the old v8 build pipeline.
