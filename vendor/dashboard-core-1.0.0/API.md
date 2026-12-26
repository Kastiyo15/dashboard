# Dashboard Core API v1

## Add to an app
Copy dist/dashboard-core-1.0.0 to vendor/dashboard-core-1.0.0. Include CSS via a relative link to vendor/dashboard-core-1.0.0/css/core.css. Set class ms-theme on a wrapper (body is simplest so dialogs/popovers inherit tokens); override --ms-accent, --ms-surface, etc. Import functions from vendor/dashboard-core-1.0.0/js/index.js using type=module (or import individual modules). Add vendor JS/CSS to app offline shell if applicable. Existing strict CSP policies require deliberate compatible build changes; do not weaken them just for core.

### Controls
.ms-button (optional .ms-button--primary), .ms-input, .ms-chip (aria-pressed), .ms-toolbar, .ms-accordion (native details, summary and .ms-accordion-body), .ms-skeleton. Application supplies real accessible labels, state, content and logic. CSS motion follows OS reduced-motion and optional data-ms-motion=off/reduced on .ms-theme. Accordion smoothness uses progressive CSS enhancement; unsupported browsers use native details.

### Menu
Create a trigger button and sibling div.ms-menu[hidden] with button.ms-menu-item[role=menuitem][tabindex=-1] actions. bindMenu(trigger,menu) -> show({last}), close({restore}), destroy(). Set labels/IDs and handle each action yourself. This is an action menu, not a form of selects; use a dialog for filter forms. Native popover if supported; fallback needs a fixed-position-safe parent. Menu flips/clamps to layout viewport, arrow/Home/End/Escape keyboard support. When binding inside an existing dialog, keep the menu inside its modality boundary. Explicitly destroy when DOM is removed.

### Dialog
dialog.ms-dialog (optional ms-sheet) with aria-labelledby referencing .ms-dialog-title; optional data-ms-close buttons. bindDialog(dialog,{heading,backdrop}) -> open(trigger), close(), destroy(). Default heading is focused instead of first embedded select. Dialog owns actual native modality; caller supplies form behaviour and validation. Do not bind already managed dialogs before integrating. Mark controls type=button unless submit intended.

### Toast
createToast(host,{duration}) -> show(message,{actionLabel,onAction,timeout}), hide(), destroy(). Host .ms-toast[hidden], messages are text not HTML; actionable notifications need explicit undo/dismiss and do not autoexpire. Caller implements undo securely, not the component. No native dialog top-layer toasts in v1; use in-dialog status for errors inside a modal.

### Motion
originPoint(surfaceRect,triggerRect), enter(node,triggerOrRect,{duration}), motionAllowed(node), rubberBand(distance,limit). The latter is only a pure resistance curve, not gesture wiring. No custom rubber banding or gesture capture is enabled automatically. App-specific drag/skeleton handoff logic stays in the app until an integration warrants it.

## Persistence
`createLocalStore({appId:'calendar',purpose:'preferences',major:1,validate,storage,maxBytes})` returns key/read/write/remove. Supply a validator. read returns {ok:true,missing:true} or {ok:true,value,raw}; errors return {ok:false,reason}. write(value,{expectedRaw}) checks validation and prior persisted raw; expectedRaw:null means require missing. This compare is **not atomic across tabs**. Use withAppLock(appId,purpose,async()=>{read,calculate,write}) for concurrent updates with a consistent lock purpose; returns coordination-unavailable if Web Locks missing. New growing data belongs in IndexedDB transactions (a generic IDB store is intentionally deferred). Legacy keys and private store formats are not migrated. No global clearing and no automatic repair of unreadable data.

## Network and backup
fetchJson(url,{timeout,maxBytes,signal,fetcher,...fetchOptions}) reads bounded response, propagates HTTP/abort errors; caller selects trusted URL, redirect policy and authentication. No automatic retries or credential storage; backoff(attempt,{base,cap,random}) provides jittered delay only. Use a private data repo/authenticated backend and existing app merge rules.

createBackup({appId,schemaVersion,data,select,validate}) returns JSON string. select MUST choose only exportable data (explicit allowlist); core cannot classify arbitrary content. previewBackup(raw,{appId,schemaVersion,validate}) validates and previews, never applies. Existing app export formats are unchanged. Confirm restore and save recovery copy before caller commits atomically. This common envelope is for new apps, not migration of existing backup formats.

## Integrations
validateManifest(m), resolveEntry(base,m,expectedId) are pure. INF-3 owns trusted registration, redirect checks, fetching/bounded validation, launch preferences and legacy aliases. resolveEntry expects trailing slash canonical base and HTTPS (localhost HTTP allowed for dev).

validateViewerMessage(m), checkViewerEvent(event,{origin,source,appId,sessionId,receiver,widgets,routes}) validate shape, direction, origin, exact frame identity and configured session. Session creation, verified init, readiness, invalidation on navigation, lifecycle and postMessage sending belong to INF-3. Never run commands on untrusted origins or accept arbitrary URLs. Supply only trusted exact origin and active frame source. No standalone handshake dependency.

validateSnapshot(m,{appId,widgetId,now}), widgetKey(appId,widgetId), readWidget(storage,appId,widgetId,{enabled,allowPrivate,now}), createWidgetPublisher({storage,appId,widgetId}). Publisher publish(snapshot,{enabled,allowPrivate,now}) requires explicit opt-in per write; if disabled removes only owned snapshot. Sensitive data is disallowed; application is responsible for actual classification/redaction. Read returns {ok:true,value,stale} or explicit reason. Deletion/disable calls publisher.remove(). Versions/timestamps and byte limits are checked. Concurrent producer tabs must serialize publish/remove with a shared per-widget withAppLock (or enforce one producer); sequential compare-before-write alone is not atomic. Equal timestamps require identical serialized content. MySpace must not persist a second private cache, must hide on deletion, and should label stale data. No cloud upload or automatic listeners. In INF-4 choose safe adapters rather than exposing raw store data.

## Integration checks still needed
Real browser keyboard/mobile focus, embedded safe-area behaviour, actual storage quota and concurrent-tab coordination, existing app regressions, CSP compatibility and offline shell caching must be tested in consuming app batches. This core is not yet a drop-in replacement for any existing component. No live app testing or deployment in INF-2.
