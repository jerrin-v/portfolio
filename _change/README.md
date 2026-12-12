# Change requests (push from any device)

A push no longer needs Jerrin's Mac. The private key stays in the `SITE_PACK_KEY` secret and the design system
password in `SITE_PASSWORD`; neither is ever downloaded or printed.

1. Claude writes `_change/change.json` (format at the top of `tools/apply-change.mjs`) and pushes it to `main`.
   Edits can change any site file, add whole new pages (`"op": "write"`), and change the design system pages.
2. **Apply change** (GitHub Actions) opens `site.pack` and `source.pack`, applies the edits, measures the listed items in
   a real browser, checks that `SITE_PASSWORD` opens the live design system pages (skipped with `"passwordChange": true`),
   locks those pages again with it and proves they unlock to the built pages, packs every file Wix needs into
   `_deploy/bundle.png` + `_deploy/manifest.json`, seals both packs again, proves they open back, commits, deletes
   `change.json` and starts **Publish site**.
3. Claude uploads `_deploy/bundle.png` to Wix media from its raw GitHub link (UploadImageToWixSite), fills
   `tools/wix-push.js` with the version, the media URL and id and the manifest, and runs it with ExecuteWixAPI: it checks
   every file's sha256, writes, reads back, renames the site and moves the picture to the Wix trash. Then Claude
   commits the removal of `_deploy/`.

Changing the password: update the `SITE_PASSWORD` secret, then push a change with `"passwordChange": true`
(e.g. from = version, no edits). Both the live site and the GitHub copy then use the new password.

Still needs the Mac: new images that ship as site files (most pictures live in the Wix media library and need nothing),
and anything that needs the old v8 build pipeline.
