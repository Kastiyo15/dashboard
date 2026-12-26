((app) => {
'use strict';
// Registry and per-tile display consent are owned by this device, not synced with layout.
const KEY='myspace.app.dashboard.registry.v1', WIDGET_KEY='myspace.app.dashboard.widgets.v1';
const MAX=60;
const seenSnapshots=new Map(); // transient comparison metadata only, never saved or synced
function read(key){
  try{
    const raw=localStorage.getItem(key);
    if(raw===null)return {ok:true,rows:[]};
    if(raw.length>1024*1024)return {ok:false,rows:[]};
    const parsed=JSON.parse(raw);
    if(!parsed||parsed.schemaVersion!==1||!Array.isArray(parsed.data)||parsed.data.length>MAX)return {ok:false,rows:[]};
    return {ok:true,rows:parsed.data};
  }catch{return {ok:false,rows:[]};}
}
function write(key,rows){
  if(rows.length>MAX||!read(key).ok)return false;
  try{localStorage.setItem(key,JSON.stringify({schemaVersion:1,data:rows}));return true;}catch{return false;}
}
function canonicalBase(raw){
  try{
    const u=new URL(raw);
    if(u.origin!==location.origin||u.username||u.password||u.search||u.hash||u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))return null;
    if(!u.pathname.endsWith('/'))u.pathname+='/';
    if(u.pathname==='/'||u.pathname.includes('%')||!/^\/(?:[A-Za-z0-9._-]+\/)+$/.test(u.pathname))return null;
    const hub=new URL('./',location.origin+location.pathname);
    if(hub.pathname!=='/'&&(u.pathname===hub.pathname||hub.pathname.startsWith(u.pathname)||u.pathname.startsWith(hub.pathname)))return null;
    return u.href;
  }catch{return null;}
}
function checkedEntry(row){
  if(!row||typeof row!=='object'||!app.core.isId(row.id)||row.id==='dashboard'||canonicalBase(row.base)!==row.base||!app.core.validateManifest(row.manifest)||row.manifest.id!==row.id)return null;
  const entry=app.core.resolveEntry(row.base,row.manifest,row.id);
  return entry?{id:row.id,base:row.base,manifest:row.manifest,entry}:null;
}
function entries(){
  const rows=read(KEY);if(!rows.ok)return [];
  const result=[],ids=new Set(),bases=new Set();
  for(const raw of rows.rows){const r=checkedEntry(raw);if(r&&!ids.has(r.id)&&![...bases].some(b=>b.startsWith(r.base)||r.base.startsWith(b))){ids.add(r.id);bases.add(r.base);result.push(r);}}
  return result;
}
function resolveTile(t){
  if(!t?.url)return null;
  let u;try{u=new URL(t.url);}catch{return null;}
  // No broad path-prefix trust for initial tile association. Accept repo root or exact manifest entry.
  if(u.username||u.password||u.search||u.hash)return null;
  return entries().find(r=>u.href===r.entry||u.href===r.base||u.href+'/'===r.base||u.href===r.base+'index.html')||null;
}
async function lookup(id,raw,{fetchJson=app.core.fetchJson}={}){
  const base=canonicalBase(raw);
  if(!app.core.isId(id)||id==='dashboard'||!base)throw Error('Enter an app ID and a same-origin app folder URL, not the dashboard.');
  const manifest=await fetchJson(new URL('app.json',base).href,{redirect:'error',credentials:'omit',cache:'no-store',maxBytes:16384,timeout:10000});
  const row=checkedEntry({id,base,manifest});
  if(!row)throw Error('Manifest is invalid, unsupported or does not match the app ID.');
  return row;
}
function register(row){
  const checked=checkedEntry(row);if(!checked)return false;
  const old=read(KEY);if(!old.ok)return false;
  const rows=entries();
  // Do not silently replace an existing app's base or reuse another ID's base.
  if(rows.some(r=>r.id===checked.id&&r.base!==checked.base||r.id!==checked.id&&(r.base.startsWith(checked.base)||checked.base.startsWith(r.base))))return false;
  const prefs=read(WIDGET_KEY);
  if(prefs.ok){
    const retained=prefs.rows.filter(p=>p?.appId!==checked.id||checked.manifest.capabilities.localWidgets&&checked.manifest.widgets.includes(p.widgetId));
    if(retained.length!==prefs.rows.length&&!write(WIDGET_KEY,retained))return false;
  }
  return write(KEY,[...rows.filter(r=>r.id!==checked.id),{id:checked.id,base:checked.base,manifest:checked.manifest}]);
}
function unregister(id){
  const old=read(KEY);if(!old.ok)return false;
  // Clear consent first; never let re-registration revive a previous private grant.
  const w=read(WIDGET_KEY);
  if(!w.ok)return false;
  const retained=w.rows.filter(x=>x?.appId!==id);
  if(retained.length!==w.rows.length&&!write(WIDGET_KEY,retained))return false;
  if(!write(KEY,entries().filter(r=>r.id!==id)))return false;
  for(const key of seenSnapshots.keys())if(key.startsWith(id+'/'))seenSnapshots.delete(key);
  return true;
}
function selection(t){
  const r=resolveTile(t);if(!r||!r.manifest.capabilities.localWidgets)return null;
  const prefs=read(WIDGET_KEY);if(!prefs.ok)return null;
  const p=prefs.rows.find(p=>p&&p.tileId===t.id&&p.url===t.url&&p.appId===r.id&&p.base===r.base);
  if(!p||!r.manifest.widgets.includes(p.widgetId)||typeof p.allowPrivate!=='boolean')return null;
  return {appId:r.id,widgetId:p.widgetId,allowPrivate:p.allowPrivate};
}
function setSelection(t,widgetId,allowPrivate=false){
  const prefs=read(WIDGET_KEY);if(!prefs.ok)return false;
  const rows=prefs.rows.filter(p=>p?.tileId!==t.id);
  if(!widgetId)return rows.length===prefs.rows.length||write(WIDGET_KEY,rows);
  const r=resolveTile(t);
  if(!r||!r.manifest.capabilities.localWidgets||!r.manifest.widgets.includes(widgetId))return false;
  return write(WIDGET_KEY,[...rows,{tileId:t.id,url:t.url,appId:r.id,base:r.base,widgetId,allowPrivate:allowPrivate===true}]);
}
function clearSelection(id){
  const p=read(WIDGET_KEY);if(!p.ok)return false;const rows=p.rows.filter(x=>x?.tileId!==id);return rows.length===p.rows.length||write(WIDGET_KEY,rows);
}
function localSnapshot(t,now=Date.now()){
  const p=selection(t);if(!p)return null;
  try{
    const key=p.appId+'/'+p.widgetId,result=app.core.readWidget(localStorage,p.appId,p.widgetId,{enabled:true,allowPrivate:p.allowPrivate,now});
    if(!result.ok){if(result.reason==='missing')seenSnapshots.delete(key);return result;}
    const at=Date.parse(result.value.updatedAt),signature=JSON.stringify(result.value),previous=seenSnapshots.get(key);
    if(previous&&(at<previous.at||at===previous.at&&signature!==previous.signature))return {ok:false,reason:'older-or-conflict'};
    seenSnapshots.set(key,{at,signature});
    // Bounded memory only; no extra persisted copy of private content.
    if(seenSnapshots.size>MAX)seenSnapshots.delete(seenSnapshots.keys().next().value);
    return result;
  }catch{return {ok:false,reason:'storage-unavailable'};}
}
function pruneSelections(tiles){
  const selected=new Set(tiles.map(t=>selection(t)).filter(Boolean).map(p=>p.appId+'/'+p.widgetId));
  for(const key of seenSnapshots.keys())if(!selected.has(key))seenSnapshots.delete(key);
  const p=read(WIDGET_KEY);if(!p.ok)return;
  const rows=p.rows.filter(row=>row&&tiles.some(t=>t.id===row.tileId&&t.url===row.url));
  if(rows.length!==p.rows.length)write(WIDGET_KEY,rows);
}
function isWidgetStorageKey(key){return typeof key==='string'&&key.startsWith('myspace.shared.widget.v1.');}
function refresh(){app.tiles.renderApps();app.summaries.refreshSummaries();}
// Settings registry UI: inspect public manifest before explicit approval.
const $=app.helpers.$;
let pending=null,request=0;
function resetPreview(){request++;pending=null;$('#regConfirm').hidden=true;$('#regPreview').textContent='';}
function render(){
  const list=$('#regList');list.replaceChildren();
  const rows=entries();
  if(!rows.length)list.append(app.helpers.el('p','hint','No registered apps. Manual tiles still work.'));
  for(const r of rows){
    const box=app.helpers.el('div','registry-row');
    const desc=app.helpers.el('div');
    desc.append(app.helpers.el('strong',null,r.manifest.name),app.helpers.el('small','hint',r.id+' · v'+r.manifest.version+' · '+(r.manifest.widgets.length?r.manifest.widgets.length+' local widgets':'No local widgets')));
    const button=app.helpers.el('button','smallbtn','Remove');button.type='button';
    button.addEventListener('click',()=>{if(unregister(r.id)){render();refresh();$('#regMsg').textContent='Registration removed. App tiles retained.';}else $('#regMsg').textContent='Could not remove registration.';});
    box.append(desc,button);list.append(box);
  }
}
$('#regCheck').addEventListener('click',async()=>{
  resetPreview();const n=request,id=$('#regId').value.trim(),url=$('#regUrl').value.trim();
  $('#regMsg').textContent='Checking manifest…';
  try{const r=await lookup(id,url);if(n!==request)return;pending=r;$('#regPreview').textContent=r.manifest.name+' · '+r.entry+' · version '+r.manifest.version+'. Only register applications you trust.';$('#regConfirm').hidden=false;$('#regMsg').textContent='Review and register.';}
  catch(e){if(n===request)$('#regMsg').textContent=e.message||'Manifest unavailable. Manual app links still work.';}
});
['#regId','#regUrl'].forEach(id=>$(id).addEventListener('input',()=>{resetPreview();$('#regMsg').textContent='';}));
$('#regConfirm').addEventListener('click',()=>{
  if(!pending)return;
  if(register(pending)){resetPreview();render();refresh();$('#regMsg').textContent='App registered on this device.';}
  else $('#regMsg').textContent='Could not register. Check for duplicate ID or folder, or browser storage errors.';
});
app.registry={KEY,WIDGET_KEY,canonicalBase,entries,resolveTile,lookup,register,unregister,selection,setSelection,clearSelection,pruneSelections,localSnapshot,isWidgetStorageKey,render,resetPreview,refresh};
})(globalThis.__myspaceModules);
