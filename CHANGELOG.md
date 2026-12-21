# MySpace changelog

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
