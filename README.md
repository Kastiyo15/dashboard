# MySpace

Personal dashboard (PWA): clock, 7-day weather and one-tap buttons for my apps.
Static files only, hosted on GitHub Pages. Settings and buttons are saved in the browser on each device.

Files: `index.html` (the whole app), `manifest.webmanifest`, `sw.js` (offline), `icons/`.

## Sync
Settings -> Sync with GitHub. Paste a GitHub token with only the `gist` permission. Apps and name sync through a secret gist
called "MySpace dashboard sync". The token stays in each browser and is never written to the gist. Weather location is per device.
