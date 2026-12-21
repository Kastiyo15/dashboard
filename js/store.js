((app) => {
'use strict';

/* ================= state ================= */
const DEFAULTS = {
  name: 'Max',
  updated: 0,
  location: { name: 'Seaford, East Sussex', lat: 50.773, lon: 0.101 },
  tiles: [
    { id: 'finance', name: 'Finance tracker', sub: 'Monthly overview', url: '', icon: 'coins', color: 'gold', data: '', art: 'contour', open: '', size: '' },
    { id: 'film', name: 'TV & Film', sub: 'Reviews and watchlist', url: '', icon: 'film', color: 'gold', data: '', art: 'cinema', open: '', size: '' }
  ]
};

function cleanUrl(u) {
  u = app.helpers.str(u, 500);
  if (!u) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
  try { const p = new URL(u); return /^https?:$/.test(p.protocol) ? p.href : ''; } catch (e) { return ''; }
}
// Live data source: either a file in the sync gist ("gist:summary-finance.json") or a web address.
function cleanData(v) {
  v = app.helpers.str(v, 500);
  if (!v) return '';
  if (/^gist:/i.test(v)) { const f = v.slice(5).trim(); return /^[\w.-]{1,80}\.json$/i.test(f) && f.toLowerCase() !== 'myspace.json' ? 'gist:' + f : ''; }
  return cleanUrl(v);
}
function sanitize(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.tiles)) return null;
  const l = o.location || {};
  const okLoc = typeof l.lat === 'number' && typeof l.lon === 'number' && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180;
  const location = okLoc ? { name: app.helpers.str(l.name, 80) || 'Custom location', lat: l.lat, lon: l.lon } : app.helpers.clone(DEFAULTS.location);
  const seen = new Set();
  const tiles = o.tiles.slice(0, MAX_TILES).filter(t => t && typeof t === 'object').map(t => {
    let id = app.helpers.str(t.id, 16) || app.helpers.uid(); if (seen.has(id)) id = app.helpers.uid(); seen.add(id);
    let icon = Object.prototype.hasOwnProperty.call(app.icons.ICONS,t.icon) ? t.icon : 'grid', color = Object.prototype.hasOwnProperty.call(app.icons.COLORS,t.color) ? t.color : 'green';
    let art = app.icons.ART_KEYS.includes(t.art) ? t.art : '';
    if (t.art === undefined || t.art === null) { // saved before backgrounds existed: give the two starter tiles the new look
      if (id === 'finance') { art = 'contour'; if (icon === 'wallet' && color === 'green') { icon = 'coins'; color = 'gold'; } }
      else if (id === 'film') { art = 'cinema'; if (color === 'violet') color = 'gold'; }
    }
    return { id, name: app.helpers.str(t.name, 40) || 'Untitled', sub: app.helpers.str(t.sub, 60), url: cleanUrl(t.url), icon, color, data: cleanData(t.data), art, open: ['', 'inside', 'tab'].includes(t.open) ? t.open : '', size: app.icons.SIZE_KEYS.includes(t.size) ? t.size : '' };
  });
  return { name: app.helpers.str(o.name, 30) || 'Max', updated: typeof o.updated === 'number' && isFinite(o.updated) ? o.updated : 0, location, tiles };
}
// Local schema is independent of the exported backup and GitHub wire protocol.
const SCHEMA_VERSION = 1, WIRE_VERSION = 1, MAX_TILES = 60;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const snapshot = s => ({name: s.name, tiles: app.helpers.clone(s.tiles)});
const supportedWire = o => !!o && (o.app === undefined || o.app === 'myspace') && (o.v === undefined || o.v === WIRE_VERSION);
function normalizedConfig(o) {
  if (!o || typeof o !== 'object' || typeof o.name !== 'string' || !o.name.trim() ||
      o.name.length > 30 || !Array.isArray(o.tiles) || o.tiles.length > MAX_TILES) return null;
  const seen = new Set();
  for (const t of o.tiles) {
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !t.id.trim() || t.id.length > 16 ||
        seen.has(t.id.trim()) || typeof t.name !== 'string' || !t.name.trim() || t.name.length > 40) return null;
    if (t.sub != null && (typeof t.sub !== 'string' || t.sub.length > 60)) return null;
    for (const key of ['url','data']) {
      if (t[key] != null && (typeof t[key] !== 'string' || t[key].length > 500 || (t[key].trim() && !(key === 'url' ? cleanUrl(t[key]) : cleanData(t[key]))))) return null;
    }
    if (t.icon != null && !own(app.icons.ICONS,t.icon)) return null;
    if (t.color != null && !own(app.icons.COLORS,t.color)) return null;
    if (t.art != null && !app.icons.ART_KEYS.includes(t.art)) return null;
    if (t.open != null && !['','inside','tab'].includes(t.open)) return null;
    if (t.size != null && !app.icons.SIZE_KEYS.includes(t.size)) return null;
    seen.add(t.id.trim());
  }
  const clean = sanitize({ name: o.name, tiles: o.tiles, location: null });
  return clean ? snapshot(clean) : null;
}

const migrations = new Map([
  [0, raw => ({...raw, schemaVersion: 1})]
]);
const versionOf = raw => raw && own(raw, 'schemaVersion') ? raw.schemaVersion : 0;
const supportsVersion = raw => Number.isInteger(versionOf(raw)) && versionOf(raw) >= 0 && versionOf(raw) <= SCHEMA_VERSION;
function migrateConfiguration(raw) {
  if (!raw || typeof raw !== 'object' || !supportsVersion(raw)) return null;
  let next = raw;
  for (let version = versionOf(raw); version < SCHEMA_VERSION; version++) {
    const migrate = migrations.get(version);
    if (!migrate) return null;
    next = migrate(next);
  }
  return sanitize(next);
}
let storageOk = true, storageIssue = '';
function checkStorageVersion(raw) {
  if (raw && !supportsVersion(raw)) {
    storageOk = false;
    storageIssue = 'This setup uses an unsupported version. Update MySpace before editing or syncing; your saved setup is retained.';
    return false;
  }
  return true;
}
function checkWritable() {
  if (storageIssue) return false;
  try {
    const raw = localStorage.getItem(app.helpers.KEY);
    return !raw || checkStorageVersion(JSON.parse(raw));
  } catch (e) { return true; } // existing storage error handling still applies
}
function canEdit() {
  const allowed = checkWritable();
  if (!allowed) app.weather.updateFooter();
  return allowed;
}
function persistState(next) {
  if (!checkWritable()) throw new Error(storageIssue);
  localStorage.setItem(app.helpers.KEY, JSON.stringify({...next, schemaVersion: SCHEMA_VERSION}));
  storageOk = true;
}
function commitState(next) {
  // Atomic replacement: don't update memory unless the persisted write succeeds.
  try { persistState(next); }
  catch (e) { const error = new Error(storageIssue || 'Could not save recovery data on this device. Sync paused; your setup is retained. Free browser storage and retry.'); error.safeSync = true; throw error; }
  state = next;
}
function adoptState(next) { state = next; }
function load() {
  try { const raw = localStorage.getItem(app.helpers.KEY); if (raw) { const parsed = JSON.parse(raw); if (checkStorageVersion(parsed)) { const s = migrateConfiguration(parsed); if (s) return s; } } } catch (e) {}
  return app.helpers.clone(DEFAULTS);
}
// save({touch:false}) stores without marking a user edit (used for location and for data that arrived from sync)
function save(o = {}) {
  const edit = o.touch !== false;
  if (edit) state.updated = Date.now();
  try { persistState(state); } catch (e) { storageOk = false; app.weather.updateFooter(); }
  if (edit && !storageIssue) app.sync.schedulePush();
}
// User edits use one mutation/persistence path. Keep the existing in-memory
// behaviour on quota errors; unsupported versions cannot be edited at all.
function mutateState(change, options) {
  if (!canEdit()) return false;
  change(state);
  save(options);
  return true;
}
let state = load();
let editing = false;

// Module API: shared functions and state only.
app.store = {
  DEFAULTS, SCHEMA_VERSION, WIRE_VERSION, MAX_TILES,
  supportedWire, normalizedConfig, snapshot, same, own, migrateConfiguration, checkStorageVersion, checkWritable, canEdit, commitState, adoptState, mutateState,
  cleanData,
  cleanUrl,
  get editing() { return editing; }, set editing(value) { editing = value; },
  get state() { return state; },
  get storageOk() { return storageOk; }, get storageIssue() { return storageIssue; }
};
})(globalThis.__myspaceModules);
