((app) => {
'use strict';

/* ================= settings ================= */
const setDlg = app.helpers.$('#setDialog');
function exportText() { return JSON.stringify({ app: 'myspace', v: app.store.WIRE_VERSION, updated: app.store.state.updated, name: app.store.state.name, location: app.store.state.location, tiles: app.store.state.tiles }); }
function openSettings(tab) {
  showTab(typeof tab === 'string' ? tab : 'general');
  app.transfer.resetTransfer(); resetSetupPreview(); renderSetupRecovery();
  app.registry.resetPreview(); app.registry.render(); app.helpers.$('#regMsg').textContent='';
  app.helpers.$('#sName').value = app.store.state.name; app.helpers.$('#sSearch').value = ''; app.helpers.$('#sResults').replaceChildren();
  app.helpers.$('#locMsg').textContent = ''; app.helpers.$('#locMsg').className = 'msg';
  app.helpers.$('#dataMsg').textContent = ''; app.helpers.$('#dataMsg').className = 'msg';
  app.helpers.$('#sData').value = exportText(); app.helpers.$('#sLoc').textContent = app.store.state.location.name;
  app.helpers.$('#sToken').value = ''; app.sync.renderSyncUI();
  app.recoveryOverview?.render();
  if (!setDlg.open) setDlg.showModal();
}
// Settings sections (tabs). Panels stay in the document so every control keeps its id.
const TAB_NAMES = ['general', 'weather', 'sync', 'backup'];
function showTab(name, focus) {
  if (!TAB_NAMES.includes(name)) name = 'general';
  document.querySelectorAll('.set-tab').forEach(t => { const on = t.dataset.tab === name; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
  document.querySelectorAll('.set-panel').forEach(p => { p.hidden = p.id !== 'panel' + name[0].toUpperCase() + name.slice(1); });
  if(name==='backup')app.recoveryOverview?.render();
}
document.querySelectorAll('.set-tab').forEach(t => {
  t.addEventListener('click', () => showTab(t.dataset.tab));
  t.addEventListener('keydown', e => {
    const i = TAB_NAMES.indexOf(t.dataset.tab);
    const next = e.key === 'ArrowRight' ? (i + 1) % TAB_NAMES.length : e.key === 'ArrowLeft' ? (i + TAB_NAMES.length - 1) % TAB_NAMES.length : e.key === 'Home' ? 0 : e.key === 'End' ? TAB_NAMES.length - 1 : -1;
    if (next >= 0) { e.preventDefault(); showTab(TAB_NAMES[next], true); }
  });
});
function setMsg(id, text, kind) { app.widgets.setMessage(app.helpers.$(id), text, kind); }
function chooseLocation(loc) {
  if (!app.store.canEdit()) { setMsg('#locMsg', app.store.storageIssue, 'err'); return; }
  app.store.mutateState(state => { state.location = loc; }, {touch:false}); app.weather.applyLocation(); app.helpers.$('#sData').value = exportText();
  app.helpers.$('#sResults').replaceChildren(); setMsg('#locMsg', 'Weather location set to ' + loc.name + '.', 'ok'); app.weather.loadWeather(true);
}
app.helpers.$('#sName').addEventListener('input', e => { if (!app.store.canEdit()) { e.target.value = app.store.state.name; setMsg('#dataMsg', app.store.storageIssue, 'err'); return; } app.store.mutateState(state => { state.name = app.helpers.str(e.target.value, 30) || 'Max'; }); app.tiles.renderApps(); app.clock.tick(); app.helpers.$('#sData').value = exportText(); });
app.helpers.$('#searchForm').addEventListener('submit', async e => {
  e.preventDefault();
  const q = app.helpers.$('#sSearch').value.trim(); if (q.length < 2) return;
  const res = app.helpers.$('#sResults'); res.replaceChildren(); setMsg('#locMsg', 'Searching…');
  try {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=6&language=en&format=json');
    if (!r.ok) throw new Error();
    const list = (await r.json()).results || [];
    if (!list.length) { setMsg('#locMsg', 'No places found for “' + q + '”. Try a nearby town.', 'err'); return; }
    setMsg('#locMsg', 'Pick a place:');
    list.forEach(p => {
      const label = [p.name, p.admin1, p.country].filter((v, i, a) => v && a.indexOf(v) === i).join(', ');
      const b = app.helpers.el('button', null, label); b.type = 'button';
      b.addEventListener('click', () => chooseLocation({ name: label, lat: p.latitude, lon: p.longitude }));
      res.append(b);
    });
  } catch (err) { setMsg('#locMsg', 'Search failed. Check your connection and try again.', 'err'); }
});
app.helpers.$('#useHere').addEventListener('click', () => {
  if (!navigator.geolocation) { setMsg('#locMsg', 'This browser cannot share your location.', 'err'); return; }
  setMsg('#locMsg', 'Finding your location…');
  navigator.geolocation.getCurrentPosition(
    p => chooseLocation({ name: 'Current location', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) }),
    () => setMsg('#locMsg', 'Location was blocked. Allow it in your browser, or search for a town instead.', 'err'),
    { timeout: 10000, maximumAge: 600000 });
});
const SETUP_RECOVERY_KEY='myspace.setupbackups.v1', MAX_SETUP_TEXT=256000;
let pendingSetup=null, setupFileRequest=0;
function parseSetup(text) {
  if(typeof text!=='string'||!text.trim()||text.length>MAX_SETUP_TEXT)throw new Error('Choose a complete MySpace setup under 256 KB.');
  let o;try{o=JSON.parse(text);}catch(e){throw new Error('That is not valid JSON. No changes made.');}
  const config=app.store.normalizedConfig(o);
  if(!config||!app.store.supportedWire(o))throw new Error('Invalid or unsupported MySpace setup. Check the app list, names and addresses.');
  let location=null;
  if(o.location!==undefined&&o.location!==null){
    const l=o.location;
    if(!l||typeof l.name!=='string'||!l.name.trim()||l.name.length>80||typeof l.lat!=='number'||typeof l.lon!=='number'||!Number.isFinite(l.lat)||!Number.isFinite(l.lon)||Math.abs(l.lat)>90||Math.abs(l.lon)>180)throw new Error('The backup has an invalid weather location.');
    location={name:l.name.trim(),lat:l.lat,lon:l.lon};
  }
  return {...config,location};
}
function setupIdentity(o){return {name:o.name,tiles:o.tiles,location:o.location};}
function readSetupRecovery(){
  try{
    const raw=JSON.parse(localStorage.getItem(SETUP_RECOVERY_KEY));
    if(!Array.isArray(raw))return [];
    return raw.slice(0,10).flatMap(b=>{
      try{if(!b||!app.sync.validRevision(b.id)||!app.helpers.validTime(b.time)||typeof b.reason!=='string')return [];const setup=parseSetup(JSON.stringify(b.setup));return setup.location?[{id:b.id,time:b.time,reason:b.reason,setup}]:[];}catch(e){return [];}
    });
  }catch(e){return [];}
}
function saveSetupRecovery(reason){
  const setup=parseSetup(exportText());
  let copies=readSetupRecovery(),existing=copies.find(b=>app.store.same(setupIdentity(b.setup),setupIdentity(setup)));
  copies=copies.filter(b=>!app.store.same(setupIdentity(b.setup),setupIdentity(setup)));
  copies.unshift({id:existing?existing.id:app.sync.revisionId(),time:Date.now(),reason,setup});
  app.sync.writeLocal(SETUP_RECOVERY_KEY,copies.slice(0,10));renderSetupRecovery();
}
function renderSetupRecovery(){
  const list=app.helpers.$('#setupRecoveryList'),old=list.value,copies=readSetupRecovery();list.replaceChildren();
  for(const b of copies){const opt=app.helpers.el('option',null,app.helpers.stamp(b.time)+' · '+b.reason+' ('+b.setup.tiles.length+' apps)');opt.value=b.id;list.append(opt);}
  if(copies.some(b=>b.id===old))list.value=old;
  list.hidden=!copies.length;app.helpers.$('#restoreSetupCopy').hidden=app.helpers.$('#downloadSetupCopy').hidden=!copies.length;
  app.helpers.$('#setupRecoveryEmpty').hidden=!!copies.length;
}
function resetSetupPreview(){
  pendingSetup=null;app.helpers.$('#setupPreview').hidden=true;app.helpers.$('#setupPreviewText').textContent='';app.helpers.$('#importLocation').checked=false;
}
function previewSetup(text){
  resetSetupPreview();
  const setup=parseSetup(text),prior=exportText(),current=new Map(app.store.state.tiles.map(t=>[t.id,t])),incoming=new Map(setup.tiles.map(t=>[t.id,t]));
  const adds=setup.tiles.filter(t=>!current.has(t.id)).length,removes=app.store.state.tiles.filter(t=>!incoming.has(t.id)).length,changes=setup.tiles.filter(t=>current.has(t.id)&&!app.store.same(current.get(t.id),t)).length;
  pendingSetup={setup,prior,text};
  app.helpers.$('#setupPreviewText').textContent=setup.name+' · '+setup.tiles.length+' apps ('+adds+' added, '+removes+' removed, '+changes+' edited). The current app list and order will be replaced.'+(app.sync.sync?' Changes will be checked by GitHub sync after import.':'');
  app.helpers.$('#importLocationRow').hidden=!setup.location;
  app.helpers.$('#importLocationName').textContent=setup.location?'Also restore weather location: '+setup.location.name:'';
  app.helpers.$('#setupPreview').hidden=false;setMsg('#dataMsg','Review the setup before applying it.');
  return {adds,removes,changes};
}
function applyReviewedSetup(restoreLocation=false){
  if(!pendingSetup)throw new Error('Review a backup first.');
  if(!app.store.checkWritable())throw new Error(app.store.storageIssue);
  if(app.sync.syncBusy||app.sync.connecting||app.sync.pendingChoice||app.tiles.tileDlg.open)throw new Error('Finish syncing or resolve the existing conflict before importing.');
  app.sync.readSharedSetup();
  const review=pendingSetup;
  if(exportText()!==review.prior||app.helpers.$('#sData').value!==review.text){resetSetupPreview();throw new Error('The setup changed since review. Preview it again.');}
  const next={...app.store.state,name:review.setup.name,tiles:app.helpers.clone(review.setup.tiles),location:restoreLocation&&review.setup.location?app.helpers.clone(review.setup.location):app.store.state.location,updated:Date.now()};
  if(app.store.same(setupIdentity(app.store.state),setupIdentity(next))){resetSetupPreview();return false;}
  saveSetupRecovery('Before setup import');
  const changedLocation=!app.store.same(next.location,app.store.state.location),changedConfig=!app.store.same(app.store.snapshot(next),app.store.snapshot(app.store.state));
  if(!changedConfig)next.updated=app.store.state.updated;
  app.store.commitState(next);
  app.summaries.persistSums();app.weather.applyLocation();app.tiles.renderApps();app.clock.tick();app.summaries.refreshSummaries();if(changedLocation)app.weather.loadWeather(true);
  if(changedConfig)app.sync.schedulePush();
  app.helpers.$('#sName').value=app.store.state.name;app.helpers.$('#sData').value=exportText();resetSetupPreview();
  return true;
}
function downloadSetup(text){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='myspace-setup-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.append(a);try{a.click();app.recoveryOverview?.noteExport();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
function reportSetupError(e){setMsg('#dataMsg',e.message||'Could not process the setup. No import applied.','err');}
app.helpers.$('#copyData').addEventListener('click',async()=>{
  resetSetupPreview();const ta=app.helpers.$('#sData');ta.value=exportText();
  try{await navigator.clipboard.writeText(ta.value);setMsg('#dataMsg','Setup copied. No sign-ins are included.','ok');}
  catch(e){ta.select();setMsg('#dataMsg','Selected. Copy the setup text.');}
});
app.helpers.$('#downloadData').addEventListener('click',()=>{try{downloadSetup(exportText());setMsg('#dataMsg','Backup file prepared. Keep it somewhere safe.','ok');}catch(e){reportSetupError(e);}});
app.helpers.$('#sData').addEventListener('input',()=>{setupFileRequest++;resetSetupPreview();});
app.helpers.$('#importData').addEventListener('click',()=>{try{previewSetup(app.helpers.$('#sData').value);}catch(e){reportSetupError(e);}});
app.helpers.$('#applySetup').addEventListener('click',()=>{try{const changed=applyReviewedSetup(app.helpers.$('#importLocation').checked);setMsg('#dataMsg',changed?'Setup applied. Previous setup saved in recovery copies.':'This setup already matches your device.','ok');}catch(e){reportSetupError(e);}});
app.helpers.$('#cancelSetup').addEventListener('click',()=>{resetSetupPreview();setMsg('#dataMsg','Import cancelled.');});
app.helpers.$('#setupFile').addEventListener('change',async e=>{
  const file=e.target.files&&e.target.files[0],request=++setupFileRequest;e.target.value='';resetSetupPreview();if(!file)return;
  try{
    if(file.size>MAX_SETUP_TEXT)throw new Error('That backup exceeds 256 KB.');
    const text=await file.text();if(request!==setupFileRequest||!setDlg.open)return;
    app.helpers.$('#sData').value=text;previewSetup(text);
  }catch(e){if(request===setupFileRequest)reportSetupError(e);}
});
app.helpers.$('#saveSetupCopy').addEventListener('click',()=>{try{saveSetupRecovery('Manual recovery copy');setMsg('#dataMsg','Recovery copy saved on this device.','ok');}catch(e){reportSetupError(e);}});
app.helpers.$('#restoreSetupCopy').addEventListener('click',()=>{
  const b=readSetupRecovery().find(x=>x.id===app.helpers.$('#setupRecoveryList').value);if(!b)return;
  try{const text=JSON.stringify({app:'myspace',v:1,...b.setup});app.helpers.$('#sData').value=text;previewSetup(text);}catch(e){reportSetupError(e);}
});
app.helpers.$('#downloadSetupCopy').addEventListener('click',()=>{
  const b=readSetupRecovery().find(x=>x.id===app.helpers.$('#setupRecoveryList').value);if(!b)return;
  try{downloadSetup(JSON.stringify({app:'myspace',v:1,...b.setup}));}catch(e){reportSetupError(e);}
});

app.helpers.$('#setDone').addEventListener('click', () => setDlg.close());
setDlg.addEventListener('close',()=>{app.registry.resetPreview();setupFileRequest++;resetSetupPreview();app.transfer.resetTransfer();app.helpers.$('#sToken').value='';});

// Module API: shared functions and state only.
app.settings = {
  SETUP_RECOVERY_KEY,
  exportText,
  openSettings,
  renderSetupRecovery,
  saveSetupRecovery,
  setDlg,
  showTab,
  setMsg
};
})(globalThis.__myspaceModules);
