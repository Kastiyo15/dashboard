((app) => {
'use strict';

/* ================= live tile data ================= */
// A summary is a small JSON file an app publishes. Every part is optional:
// { headline:{label,value}, progress:{label,percent}, stats:[{label,value}], trend:[numbers], note, updated }
const SUMKEY = 'myspace.sum.v1';
const summaryNumber = v => typeof v === 'number' || (typeof v === 'string' && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim())) ? Number(v) : NaN;
// Cached summaries are disposable. Entries from the old format have no verified source
// identity and must be fetched again, never displayed against a potentially different app.
const sums = (() => {
  const out = Object.create(null);
  try {
    const raw = JSON.parse(localStorage.getItem(SUMKEY));
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [id, entry] of Object.entries(raw)) {
        if (!entry || typeof entry.source !== 'string' || !entry.source || !app.helpers.validTime(entry.t) || entry.t > Date.now() + 5 * app.helpers.MINUTE) continue;
        const s = cleanSummary(entry.s);
        if (s) out[id] = { source: entry.source, t: entry.t, s };
      }
    }
  } catch (e) {}
  return out;
})();
const sumStatus = Object.create(null), sumRequests = new Map();
const SUMMARY_CHECK_MS = 15 * app.helpers.MINUTE, SUMMARY_AGE_MS = 24 * app.helpers.HOUR;
function summarySource(t) {
  if (!t || !t.data) return null;
  if (t.data.startsWith('gist:')) return app.sync.sync && app.sync.sync.gistId ? 'gist:' + app.sync.sync.gistId + ':' + t.data.slice(5) : null;
  return t.data;
}
function cachedSum(t) {
  const source = summarySource(t), e = sums[t.id];
  return source && e && e.source === source ? e : null;
}
function invalidateSum(id) {
  delete sums[id]; delete sumStatus[id]; sumRequests.delete(id);
}
function persistSums() {
  const sources = new Map(app.store.state.tiles.map(t => [t.id, summarySource(t)]));
  for (const id of Object.keys(sums)) if (sums[id].source !== sources.get(id)) delete sums[id];
  for (const id of Object.keys(sumStatus)) if (sumStatus[id].source !== sources.get(id)) delete sumStatus[id];
  for (const [id, req] of sumRequests) if (req.source !== sources.get(id)) sumRequests.delete(id);
  try { localStorage.setItem(SUMKEY, JSON.stringify(sums)); } catch (e) {}
}
function cleanSummary(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const out = {}, txt = (v, n) => (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))) ? String(v).trim().slice(0, n) : '';
  if (o.headline && typeof o.headline === 'object' && txt(o.headline.value, 24)) out.headline = { label: txt(o.headline.label, 40), value: txt(o.headline.value, 24) };
  const percent = o.progress && typeof o.progress === 'object' ? summaryNumber(o.progress.percent) : NaN;
  if (Number.isFinite(percent)) out.progress = { label: txt(o.progress.label, 40), percent };
  if (Array.isArray(o.stats)) { const st = o.stats.slice(0, 3).filter(x => x && typeof x === 'object' && txt(x.value, 16)).map(x => ({ label: txt(x.label, 24), value: txt(x.value, 16) })); if (st.length) out.stats = st; }
  if (Array.isArray(o.trend)) { const tr = o.trend.slice(0, 60).map(x => (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) ? Number(x) : NaN).filter(isFinite); if (tr.length > 1) out.trend = tr; }
  if (o.recent && typeof o.recent === 'object' && txt(o.recent.title, 60)) out.recent = { label: txt(o.recent.label, 30), title: txt(o.recent.title, 60), rating: txt(o.recent.rating, 8) };
  const note = txt(o.note, 80); if (note) out.note = note;
  if (typeof o.updated === 'string' || typeof o.updated === 'number') { const ms = new Date(o.updated).getTime(); if (app.helpers.validTime(ms)) out.updated = ms; }
  return out.headline || out.progress || out.stats || out.trend || out.recent || out.note ? out : null;
}
function setSumStatus(id, source, kind, text) {
  sumStatus[id] = { source, kind, text };
}
function storeSum(t, source, raw) {
  // The caller may have started fetching before the tile was edited or deleted.
  if (summarySource(app.store.state.tiles.find(x => x.id === t.id)) !== source || !source) return false;
  const s = cleanSummary(raw);
  if (!s) { setSumStatus(t.id, source, 'error', 'Invalid summary format'); return false; }
  if (s.updated && s.updated > Date.now() + 5 * app.helpers.MINUTE) { setSumStatus(t.id, source, 'warn', 'Source timestamp is in the future'); return false; }
  const previous = sums[t.id] && sums[t.id].source === source ? sums[t.id] : null;
  if (previous && previous.s.updated && (!s.updated || s.updated < previous.s.updated)) {
    setSumStatus(t.id, source, 'warn', s.updated ? 'Source returned older data' : 'Source omitted its update time');
    return false; // do not replace good figures or refresh their successful-check time
  }
  const changed = JSON.stringify(previous && previous.s) !== JSON.stringify(s);
  sums[t.id] = { source, t: Date.now(), s };
  setSumStatus(t.id, source, 'ok', 'Data checked');
  return changed;
}
function localPresentation(result){
  if(!result.ok){
    const messages={'private-disabled':'Private widget hidden','missing':'Waiting for app to publish','invalid':'Invalid local widget','storage-unavailable':'Local storage unavailable','disabled':'Local widget disabled','older-or-conflict':'Older or conflicting local data'};
    return {kind:'warn',text:messages[result.reason]||'Local widget unavailable',detail:'On this device'};
  }
  return {kind:result.stale?'warn':'ok',text:result.stale?'Local data · Stale':'Local data · On this device',detail:'Published '+app.helpers.stamp(Date.parse(result.value.updatedAt))};
}
function summaryPresentation(t, now = Date.now()) {
  const local=app.registry.localSnapshot(t,now);if(local)return localPresentation(local);
  const source = summarySource(t), e = cachedSum(t);
  const status = source && sumStatus[t.id] && sumStatus[t.id].source === source ? sumStatus[t.id] : null;
  let kind = '', text = '', detail = '';
  if (!source) { kind = 'warn'; text = 'Connect GitHub sync to load live data'; }
  else if (navigator.onLine === false) { kind = 'warn'; text = e ? 'Offline · Last known data' : 'Offline · No cached data'; }
  else if (status && (status.kind === 'error' || status.kind === 'warn')) { kind = status.kind; text = status.text + (e ? ' · Last known data' : ''); }
  else if (!e) { text = 'Waiting for live data…'; }
  else if (now - e.t >= SUMMARY_CHECK_MS) { kind = 'warn'; text = 'Cached · Refresh needed'; }
  else if (e.s.updated && now - e.s.updated >= SUMMARY_AGE_MS) { kind = 'warn'; text = 'Last published over 24 hours ago'; }
  else if (e.s.updated && e.s.updated > now + 5 * app.helpers.MINUTE) { kind = 'warn'; text = 'Source timestamp is in the future'; }
  else { text = status && status.kind === 'ok' ? 'Live data' : 'Recently checked · Cached data'; }
  if (e) detail = e.s.updated ? 'Published ' + app.helpers.stamp(e.s.updated) + ' · Checked ' + app.helpers.stamp(e.t) : 'Checked ' + app.helpers.stamp(e.t) + ' · Publication time unknown';
  return { kind, text, detail };
}
function updateLiveTiles(id) {
  // Replace just the summary, not the entire card or sidebar. Keep keyboard focus
  // and tile size stable while readings and connection status change.
  const byId = new Map(app.store.state.tiles.map(t => [t.id, t]));
  app.tiles.appsEl.querySelectorAll('.tile-wrap').forEach(wrap => {
    if (id != null && wrap.dataset.tileId !== id) return;
    const t = byId.get(wrap.dataset.tileId), old = wrap.querySelector('.tile-live');
    if (t && old) {const live=liveEl(t);if(live)old.replaceWith(live);}
  });
}
async function refreshSummaries() {
  persistSums(); updateLiveTiles(); // re-evaluate cached freshness even without a public feed
  if (navigator.onLine === false) return;
  await Promise.all(app.store.state.tiles.filter(t => t.data && !t.data.startsWith('gist:') && !app.registry.selection(t)).map(async t => {
    const id = t.id, source = summarySource(t);
    // Supersede a slow earlier response, but never let it write into a changed tile.
    const req = { source }; sumRequests.set(id, req);
    const current = () => sumRequests.get(id) === req && summarySource(app.store.state.tiles.find(x => x.id === id)) === source;
    try {
      const raw = await app.helpers.fetchJson(source, { cache: 'no-store' });
      if (current()) storeSum(t, source, raw);
    } catch (e) {
      if (current()) setSumStatus(id, source, 'error', 'Could not refresh summary');
    } finally {
      if (current()) { sumRequests.delete(id); persistSums(); updateLiveTiles(id); }
    }
  }));
}
function ingestGist(g, gistId) {
  if (!app.sync.sync || app.sync.sync.gistId !== gistId || !g || g.id !== gistId) return;
  app.store.state.tiles.forEach(t => {
    if (!t.data || !t.data.startsWith('gist:')) return;
    const source = summarySource(t), f = g.files && g.files[t.data.slice(5)];
    if (!f || typeof f.content !== 'string' || f.truncated) {
      setSumStatus(t.id, source, 'error', f && f.truncated ? 'Summary file is too large' : 'Summary file not found in sync gist'); return;
    }
    try { storeSum(t, source, JSON.parse(f.content)); } catch (e) { setSumStatus(t.id, source, 'error', 'Invalid summary JSON'); }
  });
  persistSums(); updateLiveTiles();
}
function gistReadFailed(gistId) {
  if (!app.sync.sync || app.sync.sync.gistId !== gistId) return;
  app.store.state.tiles.forEach(t => {
    if (t.data && t.data.startsWith('gist:')) setSumStatus(t.id, summarySource(t), 'error', 'Could not refresh from GitHub');
  });
  updateLiveTiles();
}
// Bind summary data and connection state to the reusable renderer.
function liveEl(t) {
  const local=app.registry.localSnapshot(t);
  if(local)return app.widgets.renderSummary(local.ok?local.value.content:{},localPresentation(local));
  if (!t.data) return null;
  const cached = cachedSum(t);
  return app.widgets.renderSummary(cached ? cached.s : {}, summaryPresentation(t));
}

// Module API: shared functions and state only.
app.summaries = {
  SUMKEY,
  gistReadFailed,
  ingestGist,
  invalidateSum,
  liveEl,
  persistSums,
  refreshSummaries,
  summaryPresentation,
  updateLiveTiles
};
})(globalThis.__myspaceModules);
