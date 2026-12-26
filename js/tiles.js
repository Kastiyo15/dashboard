((app) => {
'use strict';

/* ================= apps ================= */
const appsEl = app.helpers.$('#apps');
function launch(t) { if (t.url) window.open(t.url, '_blank', 'noopener'); else openTile(t.id); }
// Effective size: an explicit choice wins; Auto = wide with live data, otherwise medium.
const effectiveSize = (t, live) => t.size || (live ? 'l' : 'm');
// Shared by real tiles and the dialog preview so both always look the same.
function fillTile(node, t, live, tail) {
  const fg = app.icons.COLORS[t.color][1];
  if (t.art) node.dataset.art = t.art;
  const head = app.helpers.el('div', 'tile-head');
  const ic = app.helpers.el('span', 'tile-icon'); ic.style.color = fg; ic.append(app.icons.iconEl(t.icon));
  const go = app.helpers.el('span', 'tile-go');
  if (tail === 'edit') go.append(app.icons.iconEl('pencil'));
  else if (tail === 'link') go.append(app.icons.iconEl('arrow'));
  else go.append('Add link');
  head.append(ic, app.helpers.el('h3', null, t.name), go);
  node.append(head);
  if (t.sub) node.append(app.helpers.el('p', 'tile-sub', t.sub));
  if (live) node.append(live);
}
function tileEl(t, i) {
  const live = app.summaries.liveEl(t);
  const size = effectiveSize(t, live);
  const wrap = app.helpers.el('div', 'tile-wrap' + (live ? ' live' : ''));
  wrap.dataset.tileId = t.id; wrap.dataset.size = size;
  const link = !app.store.editing && t.url;
  const hl = live ? ' has-live' : '';
  const node = link ? app.helpers.el('a', 'tile' + hl) : app.helpers.el('button', 'tile' + hl + (!t.url && !app.store.editing ? ' nolink' : ''));
  if (link) { node.href = t.url; node.target = '_blank'; node.rel = 'noopener noreferrer'; app.viewer.attachLaunch(node, t); }
  else { node.type = 'button'; node.addEventListener('click', () => openTile(t.id)); }
  node.setAttribute('aria-label', app.store.editing ? 'Edit ' + t.name : t.name);
  fillTile(node, t, live, app.store.editing ? 'edit' : t.url ? 'link' : 'add');
  wrap.append(node);

  // Edit-mode controls: drag handle, move earlier/later, size.
  const mv = app.helpers.el('div', 'reorder');
  const grip = app.helpers.el('span', 'grip'); grip.append(app.icons.iconEl('grip')); grip.title = 'Drag to move ' + t.name;
  grip.addEventListener('pointerdown', e => startDrag(e, wrap, grip));
  mv.append(grip);
  [['left', -1, 'Move earlier'], ['right', 1, 'Move later']].forEach(([ico, dir, label]) => {
    const b = app.helpers.el('button', 'smallbtn icononly'); b.type = 'button'; b.setAttribute('aria-label', label + ': ' + t.name); b.append(app.icons.iconEl(ico));
    b.disabled = (dir < 0 && i === 0) || (dir > 0 && i === app.store.state.tiles.length - 1);
    if (b.disabled) b.style.opacity = .35;
    b.addEventListener('click', () => { const j = i + dir; if (app.store.mutateState(state => { [state.tiles[i], state.tiles[j]] = [state.tiles[j], state.tiles[i]]; })) { renderApps(); focusControl(t.id, dir < 0 ? 0 : 1); } });
    mv.append(b);
  });
  const sz = app.helpers.el('button', 'smallbtn sizebtn', app.icons.SIZE_LABEL[t.size || '']); sz.type = 'button';
  sz.setAttribute('aria-label', 'Tile size for ' + t.name + ': ' + app.icons.SIZE_LABEL[t.size || ''] + '. Change size');
  sz.addEventListener('click', () => { if (setSize(t.id, nextSize(t.size || ''))) { renderApps(); focusControl(t.id, 2); } });
  mv.append(sz);
  wrap.append(mv);
  return wrap;
}
function nextSize(cur) { const k = app.icons.SIZE_KEYS; return k[(k.indexOf(cur) + 1) % k.length]; }
function setSize(id, size) {
  if (!app.icons.SIZE_KEYS.includes(size)) return false;
  return app.store.mutateState(state => { const t = state.tiles.find(x => x.id === id); if (t) t.size = size; });
}
function focusControl(id, index) { // renderApps rebuilds the DOM; put keyboard focus back on the control that was used
  const wrap = [...appsEl.querySelectorAll('.tile-wrap')].find(w => w.dataset.tileId === id);
  const c = wrap && wrap.querySelectorAll('.reorder button')[index]; if (c && c.focus) c.focus();
}
// Reorder by a complete list of ids. Unknown, missing or duplicate ids are rejected.
function reorderTiles(order) {
  const tiles = app.store.state.tiles;
  if (!Array.isArray(order) || order.length !== tiles.length || new Set(order).size !== order.length || !order.every(id => tiles.some(t => t.id === id))) return false;
  if (order.every((id, i) => tiles[i].id === id)) return false;
  return app.store.mutateState(state => { const by = new Map(state.tiles.map(t => [t.id, t])); state.tiles = order.map(id => by.get(id)); });
}

/* ---------- drag and drop (pointer events: mouse, touch and pen) ---------- */
let drag = null;
function startDrag(e, wrap, grip) {
  if (!app.store.editing || drag || (e.button != null && e.button !== 0)) return;
  e.preventDefault();
  drag = { wrap, grip, id: e.pointerId, x: e.clientX, y: e.clientY };
  try { grip.setPointerCapture(e.pointerId); } catch (err) {}
  wrap.classList.add('dragging'); appsEl.classList.add('dragging-any');
  grip.addEventListener('pointermove', onDragMove); grip.addEventListener('pointerup', onDragEnd); grip.addEventListener('pointercancel', cancelDrag);
  document.addEventListener('keydown', onDragKey);
}
function onDragMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  // Scroll while dragging near the top or bottom of the screen.
  if (e.clientY < 90) window.scrollBy(0, -14); else if (e.clientY > window.innerHeight - 90) window.scrollBy(0, 14);
  const over = document.elementFromPoint(e.clientX, e.clientY), target = over && over.closest ? over.closest('.tile-wrap') : null;
  if (!target || target === drag.wrap || target.parentNode !== appsEl) return;
  // Only swap once the pointer is well inside the other tile, so different tile sizes do not flicker.
  const r = target.getBoundingClientRect(), mx = r.width * .25, my = r.height * .25;
  if (e.clientX < r.left + mx || e.clientX > r.right - mx || e.clientY < r.top + my || e.clientY > r.bottom - my) return;
  const list = [...appsEl.querySelectorAll('.tile-wrap')];
  if (list.indexOf(drag.wrap) < list.indexOf(target)) target.after(drag.wrap); else target.before(drag.wrap);
}
function endDrag() {
  const d = drag; drag = null; if (!d) return null;
  d.grip.removeEventListener('pointermove', onDragMove); d.grip.removeEventListener('pointerup', onDragEnd); d.grip.removeEventListener('pointercancel', cancelDrag);
  document.removeEventListener('keydown', onDragKey);
  try { d.grip.releasePointerCapture(d.id); } catch (err) {}
  return d;
}
function onDragEnd(e) {
  if (!drag || e.pointerId !== drag.id) return;
  endDrag();
  const order = [...appsEl.querySelectorAll('.tile-wrap')].map(w => w.dataset.tileId);
  reorderTiles(order); renderApps();
}
function cancelDrag() { if (endDrag()) renderApps(); }
function onDragKey(e) { if (e.key === 'Escape') { e.stopPropagation(); cancelDrag(); } }

/* ---------- reset layout ---------- */
// Sizes go back to Auto and this device's display options to their defaults. Apps, order and
// every other setting are kept. A recovery copy of the full setup is saved first.
function resetLayout() {
  if (!app.store.canEdit()) return false;
  const hasSizes = app.store.state.tiles.some(t => t.size);
  if (hasSizes) {
    try { app.settings.saveSetupRecovery('Before layout reset'); } catch (e) { return false; }
    if (!app.store.mutateState(state => { state.tiles.forEach(t => { t.size = ''; }); })) return false;
  }
  app.display.reset(); renderApps();
  return true;
}
// Two-step button: the first press arms it, the second performs the reset.
function armButton(btn, label, armedText, action) {
  let armed = false, timer = 0;
  const disarm = () => { armed = false; clearTimeout(timer); label.textContent = label.dataset.base; btn.classList.remove('armed'); };
  label.dataset.base = label.textContent;
  btn.addEventListener('click', () => {
    if (!armed) { armed = true; label.textContent = armedText; btn.classList.add('armed'); timer = setTimeout(disarm, 5000); return; }
    disarm(); action();
  });
  btn.addEventListener('blur', disarm);
}

function renderApps() {
  endDrag();
  if(app.store.storageOk&&!app.store.storageIssue)app.registry.pruneSelections(app.store.state.tiles);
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
    n.title = t.name; // tooltip when the sidebar shows icons only
    n.append(app.icons.iconEl(t.icon), app.helpers.el('span', null, t.name)); nav.append(n);
  });
  app.helpers.$('#profileName').textContent = app.store.state.name;
  const tg = app.helpers.$('#editToggle'); tg.classList.toggle('on', app.store.editing); tg.setAttribute('aria-pressed', app.store.editing);
  app.helpers.$('#editLabel').textContent = app.store.editing ? 'Done editing' : 'Edit layout';
  app.helpers.$('#resetLayoutBtn').hidden = !app.store.editing;
}

/* ---------- add / edit dialog ---------- */
const tileDlg = app.helpers.$('#tileDialog');
let editId = null, pickIcon = 'grid', pickColor = 'gold', pickArt = '', pickSize = '', deleteArmed = false;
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
  const sp = app.helpers.$('#fSizes'); sp.replaceChildren();
  app.icons.SIZE_KEYS.forEach(k => {
    const b = app.helpers.el('button', null, app.icons.SIZE_LABEL[k]); b.type = 'button'; b.dataset.v = k;
    b.addEventListener('click', () => { pickSize = k; syncPickers(); }); sp.append(b);
  });
}
function syncPickers() {
  app.helpers.$('#fIcons').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pickIcon));
  app.helpers.$('#fColors').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.v === pickColor); b.firstChild.style.display = b.dataset.v === pickColor ? 'block' : 'none'; });
  app.helpers.$('#fArts').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pickArt));
  app.helpers.$('#fSizes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pickSize));
  renderPreview();
}
// Live preview: draws the tile from the unsaved form values, using the same renderer as the dashboard.
function renderPreview() {
  const box = app.helpers.$('#tilePreview'), raw = app.helpers.$('#fData').value || '';
  const t = { id: editId || '__draft', name: app.helpers.str(app.helpers.$('#fName').value, 40) || 'App name', sub: app.helpers.str(app.helpers.$('#fSub').value, 60),
    icon: pickIcon, color: pickColor, art: pickArt, size: pickSize, data: app.store.cleanData(raw) };
  const localChoice=app.helpers.$('#fWidget').value;
  const live = localChoice ? app.widgets.renderSummary({}, {text:'On-device widget',detail:'Preview only'}) : t.data ? app.summaries.liveEl(t) : null;
  const node = app.helpers.el('div', 'tile' + (live ? ' has-live' : ''));
  fillTile(node, t, live, 'link');
  box.dataset.size = effectiveSize(t, live);
  box.replaceChildren(node);
}
// Registry lookup never changes existing names, order, appearance or sync identity.
function refreshRegistered(t){
  const el=app.helpers.$('#fRegistered');el.replaceChildren();
  const manual=app.helpers.el('option',null,'Enter address manually');manual.value='';el.append(manual);
  for(const r of app.registry.entries()){const o=app.helpers.el('option',null,r.manifest.name);o.value=r.id;el.append(o);}
  const r=app.registry.resolveTile(t);el.value=r?r.id:'';
}
function refreshWidgetPicker(t,preferred){
  const r=app.registry.resolveTile(t),el=app.helpers.$('#fWidget'),old=preferred||null;
  el.replaceChildren();const off=app.helpers.el('option',null,'Off (use normal live data)');off.value='';el.append(off);
  if(r?.manifest.capabilities.localWidgets)for(const id of r.manifest.widgets){const o=app.helpers.el('option',null,id.replace(/-/g,' '));o.value=id;el.append(o);}
  app.helpers.$('#fLocalRow').hidden=!r?.manifest.capabilities.localWidgets;
  el.value=old&&r?.manifest.widgets.includes(old.widgetId)?old.widgetId:'';
  app.helpers.$('#fPrivate').checked=!!(el.value&&old?.allowPrivate);
  app.helpers.$('#fPrivateRow').hidden=!el.value;
}
function draftTile(){return {id:editId||'__draft',url:app.store.cleanUrl(app.helpers.$('#fUrl').value||'')};}
app.helpers.$('#fRegistered').addEventListener('change',()=>{
  const r=app.registry.entries().find(x=>x.id===app.helpers.$('#fRegistered').value);
  if(!r)return; // manual choice leaves URL and other values in place
  app.helpers.$('#fUrl').value=r.entry;
  if(!editId){
    if(!app.helpers.$('#fName').value)app.helpers.$('#fName').value=r.manifest.name;
    if(!app.helpers.$('#fSub').value)app.helpers.$('#fSub').value=r.manifest.description.slice(0,60);
    if(Object.hasOwn(app.icons.ICONS,r.manifest.icon))pickIcon=r.manifest.icon;
  }
  refreshWidgetPicker(draftTile(),app.registry.selection(draftTile()));syncPickers();
});
app.helpers.$('#fUrl').addEventListener('input',()=>{const t=draftTile();refreshRegistered(t);refreshWidgetPicker(t,app.registry.selection(t));});
app.helpers.$('#fWidget').addEventListener('change',()=>{app.helpers.$('#fPrivate').checked=false;app.helpers.$('#fPrivateRow').hidden=!app.helpers.$('#fWidget').value;renderPreview();});
function openTile(id) {
  if (!app.store.canEdit()) return;
  const t = id ? app.store.state.tiles.find(x => x.id === id) : null;
  editId = t ? t.id : null; deleteArmed = false;
  app.helpers.$('#tileTitle').textContent = t ? 'Edit app' : 'Add app';
  app.helpers.$('#fName').value = t ? t.name : ''; app.helpers.$('#fSub').value = t ? t.sub : ''; app.helpers.$('#fUrl').value = t ? t.url : '';
  app.helpers.$('#fData').value = t ? t.data : '';
  refreshRegistered(t); refreshWidgetPicker(t,app.registry.selection(t));
  const summary = t && t.data ? app.summaries.summaryPresentation(t) : null;
  app.helpers.$('#fDataHint').textContent = summary ? [summary.text, summary.detail].filter(Boolean).join(' · ') : '';
  pickIcon = t ? t.icon : 'grid'; pickColor = t ? t.color : 'gold'; pickArt = t ? t.art : ''; pickSize = t ? t.size : ''; syncPickers(); app.helpers.$('#fOpen').value = t ? t.open : '';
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
  const fields = { name, sub: app.helpers.str(app.helpers.$('#fSub').value, 60), url, icon: pickIcon, color: pickColor, data: liveData, art: pickArt, size: pickSize, open: ['', 'inside', 'tab'].includes(app.helpers.$('#fOpen').value) ? app.helpers.$('#fOpen').value : '' };
  const target = editId && app.store.state.tiles.find(x => x.id === editId);
  if (!target && app.store.state.tiles.length >= app.store.MAX_TILES) { app.helpers.$('#tileMsg').textContent = 'The dashboard supports up to 60 apps.'; return; }
  let savedId=target?.id;
  app.store.mutateState(state => {
    if (target) { if (target.data !== fields.data) app.summaries.invalidateSum(target.id); Object.assign(target, fields); }
    else { let id; do { id=app.helpers.uid(); } while(state.tiles.some(t=>t.id===id)); state.tiles.push({id,...fields}); savedId=id; }
  }); 
  const saved=app.store.state.tiles.find(t=>t.id===savedId);
  if(saved&&app.store.storageOk){
    const widgetId=app.helpers.$('#fWidget').value||'',privateAllowed=app.helpers.$('#fPrivate').checked;
    if((widgetId||app.registry.selection(saved)||target)&&!app.registry.setSelection(saved,widgetId,privateAllowed)){
      app.helpers.$('#tileMsg').textContent='Tile saved, but local widget preference could not be saved. Try again.';editId=savedId;renderApps();return;
    }
  }
  if(!app.store.storageOk){app.helpers.$('#tileMsg').textContent='Could not save the tile on this device. Check browser storage.';editId=savedId;renderApps();return;}
  app.summaries.persistSums(); renderApps(); tileDlg.close();
  app.summaries.refreshSummaries();
});
app.helpers.$('#tileCancel').addEventListener('click', () => tileDlg.close());
['#fName', '#fSub', '#fData'].forEach(id => app.helpers.$(id).addEventListener('input', renderPreview));
tileDlg.addEventListener('close', () => { if(app.sync.sync && !app.sync.pendingChoice) app.sync.schedulePush(); });
app.helpers.$('#tileDelete').addEventListener('click', () => {
  if (!app.store.canEdit()) { app.helpers.$('#tileMsg').textContent = app.store.storageIssue; return; }
  const b = app.helpers.$('#tileDelete');
  if (!deleteArmed) { deleteArmed = true; b.textContent = 'Tap again to delete'; b.classList.add('armed'); return; }
  app.store.mutateState(state => { app.summaries.invalidateSum(editId); state.tiles = state.tiles.filter(x => x.id !== editId); }); app.registry.clearSelection(editId); app.summaries.persistSums(); renderApps(); tileDlg.close();
});

// Module API: shared functions and state only.
app.tiles = {
  appsEl,
  armButton,
  reorderTiles,
  resetLayout,
  setSize,
  buildPickers,
  openTile,
  renderApps,
  tileDlg
};
})(globalThis.__myspaceModules);
