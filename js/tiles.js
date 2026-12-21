((app) => {
'use strict';

/* ================= apps ================= */
const appsEl = app.helpers.$('#apps');
function launch(t) { if (t.url) window.open(t.url, '_blank', 'noopener'); else openTile(t.id); }
function tileEl(t, i) {
  const live = app.summaries.liveEl(t);
  const wrap = app.helpers.el('div', 'tile-wrap' + (live ? ' live' : ''));
  wrap.dataset.tileId = t.id;
  const fg = app.icons.COLORS[t.color][1];
  const link = !app.store.editing && t.url;
  const hl = live ? ' has-live' : '';
  const node = link ? app.helpers.el('a', 'tile' + hl) : app.helpers.el('button', 'tile' + hl + (!t.url && !app.store.editing ? ' nolink' : ''));
  if (link) { node.href = t.url; node.target = '_blank'; node.rel = 'noopener noreferrer'; app.viewer.attachLaunch(node, t); }
  else { node.type = 'button'; node.addEventListener('click', () => openTile(t.id)); }
  if (t.art) node.dataset.art = t.art;
  node.setAttribute('aria-label', app.store.editing ? 'Edit ' + t.name : t.name);
  const head = app.helpers.el('div', 'tile-head');
  const ic = app.helpers.el('span', 'tile-icon'); ic.style.color = fg; ic.append(app.icons.iconEl(t.icon));
  const go = app.helpers.el('span', 'tile-go');
  if (app.store.editing) go.append(app.icons.iconEl('pencil'));
  else if (t.url) go.append(app.icons.iconEl('arrow'));
  else go.append('Add link');
  head.append(ic, app.helpers.el('h3', null, t.name), go);
  node.append(head);
  if (t.sub) node.append(app.helpers.el('p', 'tile-sub', t.sub));
  if (live) node.append(live);
  wrap.append(node);
  const mv = app.helpers.el('div', 'reorder');
  [['left', -1, 'Move earlier'], ['right', 1, 'Move later']].forEach(([ico, dir, label]) => {
    const b = app.helpers.el('button', 'smallbtn icononly'); b.type = 'button'; b.setAttribute('aria-label', label + ': ' + t.name); b.append(app.icons.iconEl(ico));
    b.disabled = (dir < 0 && i === 0) || (dir > 0 && i === app.store.state.tiles.length - 1);
    if (b.disabled) b.style.opacity = .35;
    b.addEventListener('click', () => { const j = i + dir; if (app.store.mutateState(state => { [state.tiles[i], state.tiles[j]] = [state.tiles[j], state.tiles[i]]; })) renderApps(); });
    mv.append(b);
  });
  wrap.append(mv);
  return wrap;
}
function renderApps() {
  appsEl.replaceChildren();
  appsEl.classList.toggle('editing', app.store.editing);
  app.store.state.tiles.forEach((t, i) => appsEl.append(tileEl(t, i)));
  const add = app.helpers.el('button', 'addbar'); add.type = 'button';
  add.append(app.icons.iconEl('plus'), 'Add another app'); add.addEventListener('click', () => openTile(null));
  appsEl.append(add);
  // sidebar quick links
  const nav = app.helpers.$('#navApps'); nav.replaceChildren();
  app.store.state.tiles.forEach(t => {
    const n = t.url ? app.helpers.el('a', 'navitem') : app.helpers.el('button', 'navitem');
    if (t.url) { n.href = t.url; n.target = '_blank'; n.rel = 'noopener noreferrer'; app.viewer.attachLaunch(n, t); } else { n.type = 'button'; n.addEventListener('click', () => openTile(t.id)); }
    n.append(app.icons.iconEl(t.icon), app.helpers.el('span', null, t.name)); nav.append(n);
  });
  app.helpers.$('#profileName').textContent = app.store.state.name;
  const tg = app.helpers.$('#editToggle'); tg.classList.toggle('on', app.store.editing); tg.setAttribute('aria-pressed', app.store.editing);
  app.helpers.$('#editLabel').textContent = app.store.editing ? 'Done editing' : 'Edit layout';
}

/* ---------- add / edit dialog ---------- */
const tileDlg = app.helpers.$('#tileDialog');
let editId = null, pickIcon = 'grid', pickColor = 'gold', pickArt = '', deleteArmed = false;
function buildPickers() {
  const ip = app.helpers.$('#fIcons'); ip.replaceChildren();
  Object.keys(app.icons.ICONS).forEach(name => {
    const b = app.helpers.el('button'); b.type = 'button'; b.dataset.v = name; b.setAttribute('aria-label', name); b.append(app.icons.iconEl(name));
    b.addEventListener('click', () => { pickIcon = name; syncPickers(); }); ip.append(b);
  });
  const cp = app.helpers.$('#fColors'); cp.replaceChildren();
  Object.keys(app.icons.COLORS).forEach(name => {
    const b = app.helpers.el('button'); b.type = 'button'; b.dataset.v = name; b.setAttribute('aria-label', name);
    b.style.background = app.icons.COLORS[name][1]; b.append(app.icons.iconEl('check'));
    b.addEventListener('click', () => { pickColor = name; syncPickers(); }); cp.append(b);
  });
  const ap = app.helpers.$('#fArts'); ap.replaceChildren();
  app.icons.ART_KEYS.forEach(k => {
    const b = app.helpers.el('button', null, app.icons.ART_LABEL[k]); b.type = 'button'; b.dataset.v = k;
    if (k) b.style.backgroundImage = 'linear-gradient(0deg,rgba(0,0,0,.55),rgba(0,0,0,0) 70%),url(img/' + k + '.webp)';
    b.addEventListener('click', () => { pickArt = k; syncPickers(); }); ap.append(b);
  });
}
function syncPickers() {
  app.helpers.$('#fIcons').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pickIcon));
  app.helpers.$('#fColors').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === pickColor); b.firstChild.style.display = b.dataset.v === pickColor ? 'block' : 'none'; });
  app.helpers.$('#fArts').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pickArt));
}
function openTile(id) {
  if (!app.store.canEdit()) return;
  const t = id ? app.store.state.tiles.find(x => x.id === id) : null;
  editId = t ? t.id : null; deleteArmed = false;
  app.helpers.$('#tileTitle').textContent = t ? 'Edit app' : 'Add app';
  app.helpers.$('#fName').value = t ? t.name : ''; app.helpers.$('#fSub').value = t ? t.sub : ''; app.helpers.$('#fUrl').value = t ? t.url : '';
  app.helpers.$('#fData').value = t ? t.data : '';
  const summary = t && t.data ? app.summaries.summaryPresentation(t) : null;
  app.helpers.$('#fDataHint').textContent = summary ? [summary.text, summary.detail].filter(Boolean).join(' · ') : '';
  pickIcon = t ? t.icon : 'grid'; pickColor = t ? t.color : 'gold'; pickArt = t ? t.art : ''; syncPickers(); app.helpers.$('#fOpen').value = t ? t.open : '';
  app.helpers.$('#tileMsg').textContent = '';
  const del = app.helpers.$('#tileDelete'); del.hidden = !t; del.textContent = 'Delete app'; del.classList.remove('armed');
  if (!tileDlg.open) tileDlg.showModal();
  app.helpers.$('#fName').focus();
}
app.helpers.$('#tileForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!app.store.canEdit()) { app.helpers.$('#tileMsg').textContent = app.store.storageIssue; return; }
  const name = app.helpers.str(app.helpers.$('#fName').value, 40);
  const rawUrl = app.helpers.$('#fUrl').value.trim(), url = app.store.cleanUrl(rawUrl);
  if (!name) { app.helpers.$('#tileMsg').textContent = 'Give the app a name.'; app.helpers.$('#fName').focus(); return; }
  if (rawUrl && !url) { app.helpers.$('#tileMsg').textContent = 'Enter a valid web address, like https://yourname.github.io/finance'; app.helpers.$('#fUrl').focus(); return; }
  const rawData = app.helpers.$('#fData').value.trim(), liveData = app.store.cleanData(rawData);
  if (rawData && !liveData) { app.helpers.$('#tileMsg').textContent = 'Live data should look like gist:summary-finance.json, or be a web address.'; app.helpers.$('#fData').focus(); return; }
  const fields = { name, sub: app.helpers.str(app.helpers.$('#fSub').value, 60), url, icon: pickIcon, color: pickColor, data: liveData, art: pickArt, open: ['', 'inside', 'tab'].includes(app.helpers.$('#fOpen').value) ? app.helpers.$('#fOpen').value : '' };
  const target = editId && app.store.state.tiles.find(x => x.id === editId);
  if (!target && app.store.state.tiles.length >= app.store.MAX_TILES) { app.helpers.$('#tileMsg').textContent = 'The dashboard supports up to 60 apps.'; return; }
  app.store.mutateState(state => {
    if (target) { if (target.data !== fields.data) app.summaries.invalidateSum(target.id); Object.assign(target, fields); }
    else { let id; do { id=app.helpers.uid(); } while(state.tiles.some(t=>t.id===id)); state.tiles.push({id,...fields}); }
  }); app.summaries.persistSums(); renderApps(); tileDlg.close();
  app.summaries.refreshSummaries();
});
app.helpers.$('#tileCancel').addEventListener('click', () => tileDlg.close());
tileDlg.addEventListener('close', () => { if(app.sync.sync && !app.sync.pendingChoice) app.sync.schedulePush(); });
app.helpers.$('#tileDelete').addEventListener('click', () => {
  if (!app.store.canEdit()) { app.helpers.$('#tileMsg').textContent = app.store.storageIssue; return; }
  const b = app.helpers.$('#tileDelete');
  if (!deleteArmed) { deleteArmed = true; b.textContent = 'Tap again to delete'; b.classList.add('armed'); return; }
  app.store.mutateState(state => { app.summaries.invalidateSum(editId); state.tiles = state.tiles.filter(x => x.id !== editId); }); app.summaries.persistSums(); renderApps(); tileDlg.close();
});

// Module API: shared functions and state only.
app.tiles = {
  appsEl,
  buildPickers,
  openTile,
  renderApps,
  tileDlg
};
})(globalThis.__myspaceModules);
