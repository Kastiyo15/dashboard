# MySpace changelog

## Batch 3 — Layout and design (21 December 2026)

Baseline: Batch 2 source; offline cache myspace-v12. Forest-green and gold identity unchanged. No new dependencies.

- **Tile sizes:** each tile can be Auto, Small, Medium or Large. Auto keeps the old behaviour (wide with live data, otherwise medium). Small shows icon and name only; Medium keeps the headline figure and progress bar; Large shows the full live tile. Size is a new optional `size` field on each app, so existing setups load unchanged as Auto, and it syncs, merges (an independent size and colour edit no longer conflict) and exports with the rest of the tile. The local schema stays at version 1 because the field is additive. Upgrade every device before editing sizes: older releases drop the field when they save.
- **Drag-and-drop layout editing:** in Edit layout mode, drag a tile by its handle (mouse, touch or pen; the page scrolls near the screen edges; Escape cancels). The Move earlier and Move later buttons remain for keyboard use, and focus now stays on the control you used.
- **Reset layout:** sets every tile size to Auto and turns off compact display and the collapsed sidebar. Apps, their order and all other settings are kept, and a full setup recovery copy is saved first. Available while editing and in Settings > General; the button needs a second press to confirm.
- **Compact display** and **collapsible sidebar:** stored per device under `myspace.ui.v1` and never included in sync, backups, setup exports or sign-in transfer. At tablet widths (861–1100 px) the sidebar is an icon rail automatically. Collapsed items keep tooltips and screen-reader names.
- **Categorised settings:** General, Weather, Sync and Backup tabs (arrow keys, Home and End move between tabs). Every control and id is unchanged. The sync banner opens the Sync tab and the location button opens Weather.
- **Live tile preview:** the add/edit dialog shows the tile as you type or pick an icon, colour, background or size, using the same renderer as the dashboard.
- **Typography and hierarchy:** a shared type scale (CSS variables), balanced headings, tabular figures on percentages, slightly larger secondary text and footer contrast, and tile titles scaled by tile size.
- **Responsive:** tablet breakpoint, two-per-row small and medium tiles on phones, wide tiles full width, wrapping edit controls.
- Service worker precaches `js/display.js` and the cache is now myspace-v12.

Verification: 86/86 Node regression tests pass (72 prior, one updated for the new cache name, 14 new in `tests/batch-3.test.cjs` covering sizes, reordering, reset, display preferences, sync merge and shell/service-worker consistency). Pointer dragging, layout, CSS and the settings tabs could not be exercised in a real browser here, so they still need the device checks below.

Device checklist: deploy the whole folder, open online once and reload; in Edit layout drag a tile on desktop and on a phone, change sizes and confirm Small/Medium/Large look right with and without live data; try Reset layout and restore the copy from Settings > Backup; toggle compact display and the sidebar (confirm the other device is unaffected); check the tablet rail at about 900 px; walk through all four settings tabs with the keyboard; edit a tile and watch the preview; change a size on one device and confirm it syncs to the other; test offline reload.

## Batch 2 — Maintainability and regression coverage (21 December 2026)

Baseline: myspace-dashboard-batch-1c.zip; offline cache myspace-v11.

- Split the original inline code into four stylesheets and 13 dependency-free JavaScript modules without redesigning the dashboard. Image paths are relative to the new stylesheet locations.
- Centralised setup validation, mutation, persistence and version migration in the store module; successful backup imports and sync updates commit a persisted replacement before updating memory.
- Legacy local configuration migrates in memory, saving schemaVersion 1 on the next edit. Unsupported versions are retained and setup edits/sync blocked. Export, Gist, summary and credential formats are unchanged.
- Shared widget renderers handle live summary content and loading, empty, warning, retry and detail presentation. Weather and settings messages use the shared status helpers.
- Updated the service worker to precache every new stylesheet and script. The existing regression harness now executes the real HTML script sequence rather than the monolithic inline script.
- 72/72 Node regression tests passed (66 prior tests plus six migration, status and shell checks). Verified stylesheet rules and HTML markup match the prior release aside from asset extraction. A real-browser smoke test could not run because the local Chromium executable is unavailable.

Deployment checklist: upload the entire folder together; open online once and reload; check desktop/mobile and installed PWA appearance, add/edit/reorder/delete a test app, settings, weather, live tiles, GitHub sync and setup backups; switch offline and reload. No production deployment has been performed.

## Batch 1C — Backup, import and credential safeguards (21 December 2026)

Baseline: myspace-dashboard-batch-1b.zip; service worker bumped to myspace-v10.

- Added downloadable JSON setup backups, file import, strict version/field validation, a read-only import preview, explicit apply and optional weather-location restore (off by default).
- Before applying a changed setup, save a full local recovery copy; failed recovery/configuration writes stop the import. Retain up to 10 distinct copies, with manual save, review/restore and download controls. Existing sync-specific recovery history remains separate. No dedicated sign-ins or summary figures are included; app URLs and weather location are included, so treat exports as private.
- Replaced arbitrary localStorage enumeration with exact schema-checked records for the supplied Finance Tracker, TV & Film and MySpace versions. All selections default off. Invalid/unsupported legacy entries are ignored and counted; finance's saved decryption passphrase is always omitted, and existing identical sign-ins are not overwritten.
- New MS2 encrypted transfer codes use PBKDF2-SHA256 with 600,000 iterations, random salt and IV, AES-GCM and a matching 12+ character passphrase. MS1 codes are still readable within size bounds, but unapproved records cannot be imported. Both devices must support MS2 before sending a newly generated code.
- Unlocking only previews; explicit selection applies new/replacement records. Re-read credentials before committing and roll back previously written items if a later localStorage write fails. Storage failures can also prevent rollback; report incomplete rollback rather than claim success. Credentials and decrypted previews are cleared when settings closes.
- Hardened publisher connection pairing: explicit token and gist ID must both be supplied, avoiding mixed connections. Existing automatic same-origin publishing remains compatible.
- Added in-app trust-boundary, secret-gist and token-revocation guidance. No migration of stored tokens or Gist summaries in this release: browser storage remains shared across same-origin apps for compatibility, and Gists remain unlisted rather than private.

### Verification and device checklist

Run `node --test tests/*.test.cjs`: 66 passing automated tests (47 previous + 19 new), including actual Node Web Crypto encrypt/decrypt, legacy decode, tamper rejection, stale preview and storage rollback. JavaScript syntax and archive integrity checked. No real GitHub requests or physical-device browser tests performed.

1. Deploy index.html, sw.js and myspace-summary.js together. Reopen MySpace online on both devices.
2. Download a JSON backup. Import it via file or paste, review the preview, cancel, then test with a temporary app layout. Verify the old full setup appears in recovery copies and location stays unchanged unless selected.
3. Create an encrypted transfer code using only a test/appropriate connection. Unlock on the other upgraded device; verify no sign-in changes before explicitly selecting import. Test incorrect passphrase and cancellation. Finance may prompt for its own encryption passphrase again.
4. Confirm existing MySpace, Finance and Film connections, live summaries and sync continue working. Retain previous release and export before any deployment.

Next: Batch 2 — code architecture (no visual overhaul yet).

## Batch 1B — Safer GitHub sync and conflict resolution (21 December 2026)

Baseline: approved myspace-dashboard-batch-1a.zip. The service worker cache is now myspace-v9.

### Implemented

- Replaced timestamp-based last-writer-wins with a three-way comparison against the last verified shared configuration. Independent changes to app fields, new apps, deletions and single-device reordering merge when compatible.
- Overlapping edits to the same field, deletion versus edit, incompatible reorder, unknown history and incompatible capacity prompt for an explicit decision. The conflict banner opens Settings; conflict details compare both versions (URL query/fragment parameters are hidden). For a merge conflict, the selected side wins only overlapping edits. For unknown/divergent history, the choice is the complete setup.
- Added revision and ancestry metadata to the existing myspace.json v1 payload. The local device retains up to 12 verified snapshots; cloud metadata retains up to 32 ancestor identifiers. Summary-file publishers still write their original separate files.
- Added preflight re-read immediately before PATCH, read-back verification after PATCH, durable pending-write recovery, stale-decision revalidation and guards against disconnected sessions, open tile drafts and concurrent local changes. Sync status only reports success after a matching read. Setup is never automatically uploaded on invalid, missing, truncated or unsupported remote data.
- Added up to 10 distinct local pre-sync recovery copies (both device and cloud configurations when applicable). Restore via Settings > Sync with GitHub > Recent sync recovery copies. Recovery preserves the device's weather location, and subsequent sync checks for conflicts. Recovery copies and sync history are excluded from sign-in transfer.
- Offline changes remain persisted. Rate-limit responses pause requests for at least one minute and respect available server retry/reset information within a bounded window.
- Duplicate matching gists stop connection rather than silently picking one. The 60-app limit is enforced for new tiles and reconciled setups.

### Migration and limitations

- Existing configuration, token, gist ID, weather location, summary sources and transfer codes retain their formats. The first matching read seeds a baseline; a pristine device may download the existing GitHub copy.
- **Upgrade every device before relying on conflict-safe sync.** An older MySpace version still uses last-write-wins and can remove revision metadata. If there is no verified common history, different configurations require a whole-setup choice, irrespective of timestamp. The unselected configuration is retained locally in recovery copies if it differs.
- The Gist REST API does not document atomic conditional PATCH. Polling, preflight/read-back checks and revision ancestry reduce and help reconcile write races, but cannot guarantee that no simultaneous requests overwrite each other transiently. The previous setup is preserved in local recovery copies, and GitHub Gist history also remains available. Very old/divergent history may require a user choice.
- Recovery history lives in browser storage, not a separate cloud backup: clearing browser data removes these copies. Export important configurations separately. Dedicated credentials, live finance/film summary values and weather cache are not included in recovery copies; app links and source settings are included.
- This batch does not replace the Gist token or sensitive-data storage strategy. Remaining credential and full backup/import safety work is planned for Batch 1C.

### Verification

From the extracted project, run:

```sh
node --test tests/*.test.cjs
```

47 automated tests: 18 Batch 1A regression tests and 29 Batch 1B tests. Both suites run the real inline script and/or service worker using mocked browser storage, DOM, cache interfaces and network. No actual GitHub token or live Gist was used. JavaScript syntax and the final ZIP were verified; actual iOS/desktop integration testing is still required.

### Device testing checklist

1. On the device that currently has the preferred setup, export the setup in Settings before deploying. Keep that export safely.
2. Deploy index.html and sw.js together. Reopen each dashboard online, ensure the new release is loaded, and select Sync now. No new token is needed for an existing connection.
3. If an initial conflict appears, review the names and app counts before choosing the authoritative setup. The migration cannot reconstruct an unknown previous common baseline.
4. After both devices report synced, create a temporary test tile and let it propagate. Take one device offline, change the tile colour there, then change its description on the other device. After reconnecting and syncing, both changes should remain.
5. Then make incompatible edits to the same temporary tile field on the two devices while one is offline. Sync the online device first, reconnect the other, verify the conflict banner, choose the preferred conflicting edit, and ensure both devices converge.
6. Open Recent sync recovery copies to verify backups appear. If testing restore, use a temporary setup with an external export available; restoration replaces that device's layout and queues conflict-aware sync.
7. Verify weather locations remain device-specific and finance/film live summaries still refresh. Remove temporary test tiles after testing.

Rollback: keep the approved Batch 1A archive as a recovery point, but reverting to its code restores timestamp-based sync and can discard the new ancestry metadata. For a sync-related problem, disconnect the affected device or report the issue before rolling back, and export the desired setup first.

Next release: Batch 1C — backup, recovery and credential handling.

## Batch 1A — Service worker and live-data reliability (21 December 2026)

Baseline: the supplied dashboard-main.zip (archive commit 5b2646cfab923dfa5ac5e4fbeebcdd65f6cc5cc3).

### Fixed

- Service worker v8 removes only older numeric MySpace release caches; sibling app caches are untouched.
- The worker caches only the explicit dashboard shell (including the summary publisher), even on an origin-root deployment. Background revalidation is kept alive and cache-write failures do not discard a successful network response.
- Progress values retain their numeric value, including values over 100% or below 0%; only the visual bar is clamped. Null, boolean, blank, non-decimal and non-finite values are not displayed as zero.
- Summary caches are bound to the configured URL or GitHub gist ID and filename, not just the tile ID. Source changes, removal, disconnecting and account changes cannot display a summary from the old source.
- Out-of-order responses, older publication timestamps, and missing or implausibly future timestamps cannot replace verified newer data. Failed, malformed and missing-summary responses display a status without discarding the last good source-matched snapshot.
- Tiles show last successful check and publication time (when provided). The card remains full live-tile width while its summary is loading or unavailable. Updates replace only the summary content, not the entire app grid.
- Offline weather explicitly identifies cached readings, mismatched or malformed cache entries are rejected, days already past in the forecast's timezone are omitted, and requests are bounded by timeouts.
- GitHub requests have bounded timeouts and in-flight responses are ignored after the connection object changes. Full sync conflict resolution is deliberately deferred to Batch 1B.
- Each mini chart has a unique SVG gradient ID and its coordinate calculation handles extreme finite numbers.

### Compatibility and defaults

- Existing app configuration, location, GitHub connection, and transfer/backup formats remain unchanged.
- Existing summary cache entries without a verified source are disposable and are reloaded when online. An offline device upgrading from v7 may temporarily show “No cached data” on its live tiles until the next successful read. No app settings or sign-ins are deleted.
- A successful check becomes stale after 15 minutes without verification. A published snapshot older than 24 hours is labelled as such, even when a more recent fetch confirms the same data. A feed without a publication timestamp displays “Publication time unknown”; it cannot replace an already timestamped snapshot from the same source.
- Existing data sources and summary publishers require no changes.
- New stylesheet rules only support the new status text; the app branding, hero, app viewer and general dashboard design are unchanged.

### Testing

Run from the extracted project directory:

```sh
node --test tests/batch-1a.test.cjs
```

The regression suite executes the actual inline script against a simulated DOM/browser environment and the actual service worker against simulated cache APIs. It uses fake values and mocked network responses; it does not contact GitHub or weather services.

A real-device browser/PWA test and deployment are still required. Suggested checklist:

1. Export the current setup before deployment (Settings > Backup or manual transfer).
2. Deploy the changed index.html and sw.js together, then reopen and reload MySpace online. The worker cache should update to myspace-v8.
3. Confirm existing app tiles, settings, GitHub connection and weather location remain intact.
4. Verify real live tiles show accurate values with a publish/check timestamp, and test a sample summary whose percentage exceeds 100.
5. Temporarily disconnect the network after a successful read; verify live figures/weather remain with offline labels. Reconnect and confirm normal refresh.
6. Check the finance and film PWAs still open independently and offline if previously cached.
7. On a temporary tile, change to a different or invalid summary source; ensure old-source figures disappear and the status is correct. Avoid altering important live source settings just for testing.

Rollback: redeploy the original archive if needed (the original files have not been modified). Rollback restores the prior service-worker implementation, including its cache-cleanup bug; prefer reporting issues and fixing forward.

Next release: Batch 1B — GitHub sync and conflict resolution.

## INF-3 — MySpace integration upgrade (26 December 2026)
- Pinned Dashboard Core 1.0.0 contract subset, generated classic adapter and deterministic build check.
- Explicit same-origin app registry with manifest preview/approval, exact URL matching and manual tile fallback. Registry and consent are device-local and excluded from existing setup/sync/backup formats.
- Local widget selector and private consent, schema validation, stale/deletion/invalid state handling and no extra persisted local snapshot cache.
- Viewer v1 ready handshake, active-frame/session/origin checks, limited retries, focus return and scoped legacy close/safe-area fallback.
- New v13 complete-release offline shell; no background writes mixing shell versions; existing legacy summary files still uncached.
- Added 8 INF-3 regression tests and updated service-worker tests for the new release policy. 94 tests passed in simulated browser environment; actual browser and live app verification deferred.
- Existing application source repositories and all saved data remain unchanged until this patch is manually deployed; no Stubs/Money Map modifications. No actual widget data appears until INF-4 producers are implemented and explicitly enabled.

## INF-7 — Recovery overview
- Opt-in device-local metadata for registered apps; native per-app backup and sync entry points.
- Existing setup recovery and encrypted sign-in transfers retained.
