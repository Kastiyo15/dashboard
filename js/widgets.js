((app) => {
'use strict';

// Shared status markup for loading, empty, stale, error and success states.
// Callers retain their existing CSS and decide whether a retry is appropriate.
function statusElement(className, {text, kind = '', detail = '', retry, announce = true}) {
  const node = app.helpers.el('div', className + (kind ? ' ' + kind : ''), text);
  if (announce) node.setAttribute('role', 'status');
  if (detail) node.append(app.helpers.el('small', null, detail));
  if (retry) {
    const button = app.helpers.el('button', 'smallbtn', 'Try again');
    button.type = 'button';
    button.addEventListener('click', retry);
    node.append(button);
  }
  return node;
}
function setMessage(node, text, kind = '') {
  node.textContent = text;
  node.className = 'msg' + (kind ? ' ' + kind : '');
  node.setAttribute('role', 'status');
}

function smoothPath(p) {
  const f = n => n.toFixed(2);
  let d = 'M' + f(p[0][0]) + ' ' + f(p[0][1]);
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
    d += ' C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
  }
  return d;
}
let sparkId = 0;
function spark(vals) {
  const scale = Math.max(1, ...vals.map(Math.abs)), scaled = vals.map(v => v / scale);
  const min = Math.min(...scaled), max = Math.max(...scaled), rng = max - min || 1;
  const pts = scaled.map((v, i) => [(i / (scaled.length - 1)) * 100, 90 - ((v - min) / rng) * 78]);
  const line = smoothPath(pts), gradient = 'spkg-' + (++sparkId);
  const t = document.createElement('template');
  t.innerHTML = '<svg class="spark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + gradient + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c373" stop-opacity=".4"/><stop offset="1" stop-color="#f6c373" stop-opacity="0"/></linearGradient></defs><path d="' + line + ' L100 100 L0 100Z" fill="url(#' + gradient + ')"/><path d="' + line + '" fill="none" stroke="#f6c373" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  const wrap = app.helpers.el('div', 'spark-wrap'); wrap.append(t.content.firstChild);
  const dot = app.helpers.el('span', 'spark-dot'); dot.style.left = '100%'; dot.style.top = pts[pts.length - 1][1].toFixed(1) + '%'; wrap.append(dot);
  return wrap;
}
function renderSummary(s, status) {
  const box = app.helpers.el('div', 'tile-live');
  if (s.headline || s.trend) {
    const head = app.helpers.el('div', 'live-head'), left = app.helpers.el('div');
    if (s.headline) left.append(app.helpers.el('div', 'live-label', s.headline.label), app.helpers.el('div', 'live-value', s.headline.value));
    head.append(left); if (s.trend) head.append(spark(s.trend)); box.append(head);
  }
  if (s.progress) {
    const wrap = app.helpers.el('div'), bar = app.helpers.el('div', 'live-bar'), track = app.helpers.el('div', 'track'), fill = app.helpers.el('div', 'fill');
    if (s.progress.label) wrap.append(app.helpers.el('div', 'live-bar-label', s.progress.label));
    fill.style.width = Math.max(0, Math.min(100, s.progress.percent)) + '%'; track.append(fill);
    bar.append(track, app.helpers.el('span', 'live-pct', String(s.progress.percent) + '%')); wrap.append(bar); box.append(wrap);
  }
  if (s.stats) { const g = app.helpers.el('div', 'live-stats'); s.stats.forEach(x => { const c = app.helpers.el('div', 'live-stat'); c.append(app.helpers.el('strong', null, x.value), app.helpers.el('span', null, x.label)); g.append(c); }); box.append(g); }
  if (s.recent) {
    const r = app.helpers.el('div', 'live-recent'), l = app.helpers.el('div');
    l.append(app.helpers.el('div', 'rl', s.recent.label || 'Latest'), app.helpers.el('div', 'rt', s.recent.title)); r.append(l);
    if (s.recent.rating) { const rr = app.helpers.el('div', 'rr'); rr.append(app.icons.iconEl('star'), s.recent.rating); r.append(rr); }
    box.append(r);
  }
  if (s.note) box.append(app.helpers.el('div', 'live-note', s.note));
  box.append(statusElement('live-status', status));
  return box;
}

// Module API: shared functions and state only.
app.widgets = { statusElement, setMessage, renderSummary };
})(globalThis.__myspaceModules);
