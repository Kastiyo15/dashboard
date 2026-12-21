# MySpace

Personal dashboard (PWA): clock, 7-day weather and one-tap buttons for my apps.
Static files only, hosted on GitHub Pages. Settings and buttons are saved in the browser on each device.

Files: `index.html` (the whole app), `manifest.webmanifest`, `sw.js` (offline), `icons/`.

## Sync
Settings -> Sync with GitHub. Paste a GitHub token with only the `gist` permission. Apps and name sync through a secret gist
called "MySpace dashboard sync". The token stays in each browser and is never written to the gist. Weather location is per device.

Batch 1B uses a versioned three-way merge against each device's last verified shared setup. Independent app and name edits merge; overlapping field edits, deletion/edit conflicts and incompatible app moves pause layout sync until you review them in Settings. On first upgrade, different setups with no known common revision require an explicit whole-setup choice. Open Settings > Sync with GitHub > Recent sync recovery copies to restore one of up to 10 distinct local pre-sync setups. This does not include sign-in records or live summary values. Upgrade all devices before doing cross-device editing; older releases do not understand revision metadata.

## Live tile data
A tile's "Live data" field can point at a summary file: `gist:summary-finance.json` (a file in the sync gist) or a public web address.
Try it with the samples: set Finance to `sample-finance.json`'s full address, e.g. https://YOURNAME.github.io/dashboard/sample-finance.json.
Apps on the same github.io account can publish their own summaries with `myspace-summary.js` (see the comment at the top of that file).

## Look
Hero photo, tile backgrounds and avatar are in `img/` (web-sized WebP). Heading font is Outfit (a clean sans-serif), loaded from Google Fonts
and cached for offline use after the first visit; the system sans-serif is used until it loads. To try another, change the family in the
Google Fonts <link> and the --display variable at the top of the stylesheet.
Each tile can pick a background (None, Gold lines, Cinema, Coast) and an accent colour in its edit dialog.

## Opening apps inside the dashboard
Tapping a tile opens the app in a full-screen viewer over the dashboard (bar at the top: Dashboard, reload, open in browser).
Each tile has an "Open this app" setting: Automatic, Inside the dashboard, or In a new browser tab.
Automatic = inside when the app is on the same address as the dashboard (YOURNAME.github.io), otherwise a new tab,
because GitHub Pages only allows a page to be shown inside another page from the same address.
An app can return to the dashboard with:  parent.postMessage({ type: 'myspace:close' }, location.origin)
Ctrl/Cmd/Shift-click on a tile still opens it in a new tab.

## Phone notch and home bar
The viewer keeps apps clear of the notch and home bar. Browsers still report the phone's full safe-area sizes inside the frame,
so for apps on the same address the dashboard overrides their `env(safe-area-inset-*)` values with 0 while they are inside the viewer.
Opt out per app with `<meta name="myspace-safe-area" content="keep">`. Apps that include myspace-summary.js also get
`<html class="myspace-embedded">` when shown in the viewer, for any other padding tweaks (for example `@media (display-mode: standalone)` rules).

## Backup and move sign-ins

Settings > Backup or manual transfer supports JSON download, file selection or pasted JSON, preview and explicit application. It shows added/removed/edited app counts. Weather location is retained unless you select the restore-location option. A full setup recovery copy is saved before applying a replacement; up to 10 distinct copies can be restored or downloaded. Exports contain app links and location; keep them private.

Settings > Move sign-ins to another device supports only MySpace (`myspace.sync.v1`), Finance Tracker (`monthlyPicture.sync`) and TV & Film (`stubs:cfg`) from their current app formats. Select records explicitly and use a unique 12+ character passphrase. New MS2 codes use PBKDF2-SHA256 (600,000 iterations) and AES-GCM; MS1 codes remain readable for supported records. Unlocking a code only previews the sign-ins; confirm selected replacements. Finance's saved decryption passphrase is deliberately excluded, so it may have to be entered again on the destination. Nothing is uploaded by the transfer process itself. Upgrade MySpace on both devices before using a new MS2 code.

The existing persistent GitHub connection format is unchanged for compatibility with the summary publisher. Same-origin apps can access browser storage; use only trusted apps, limited and expiring tokens and non-sensitive summaries. A secret Gist is not genuinely private. Disconnecting the dashboard does not revoke a GitHub token; revoke unused tokens in GitHub settings. This release does not migrate summaries to authenticated private storage.

## Release notes and regression tests

See [CHANGELOG.md](CHANGELOG.md) for Batch 1A, 1B and 1C changes and deployment checklists. Run the offline regression suites with Node.js:
`node --test tests/*.test.cjs`.
