# MySpace changelog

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
