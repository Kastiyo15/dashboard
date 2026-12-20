# MySpace

Personal dashboard (PWA): clock, 7-day weather and one-tap buttons for my apps.
Static files only, hosted on GitHub Pages. Settings and buttons are saved in the browser on each device.

Files: `index.html` (the whole app), `manifest.webmanifest`, `sw.js` (offline), `icons/`.

## Sync
Settings -> Sync with GitHub. Paste a GitHub token with only the `gist` permission. Apps and name sync through a secret gist
called "MySpace dashboard sync". The token stays in each browser and is never written to the gist. Weather location is per device.

## Live tile data
A tile's "Live data" field can point at a summary file: `gist:summary-finance.json` (a file in the sync gist) or a public web address.
Try it with the samples: set Finance to `sample-finance.json`'s full address, e.g. https://YOURNAME.github.io/dashboard/sample-finance.json.
Apps on the same github.io account can publish their own summaries with `myspace-summary.js` (see the comment at the top of that file).

## Look
Hero photo, tile backgrounds and avatar are in `img/` (web-sized WebP). Heading font is Playfair Display, loaded from Google Fonts
and cached for offline use after the first visit; a similar serif is used until it loads.
Each tile can pick a background (None, Gold lines, Cinema, Coast) and an accent colour in its edit dialog.
