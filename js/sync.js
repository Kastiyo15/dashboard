((app) => {
'use strict';

/* ================= GitHub Gist sync ================= */
const SYNCKEY = 'myspace.sync.v1', GIST_DESC = 'MySpace dashboard sync', GIST_FILE = 'myspace.json';
const SYNC_META_KEY = 'myspace.syncmeta.v1', SYNC_BACKUP_KEY = 'myspace.syncbackups.v1';
const MAX_HISTORY = 12, MAX_ANCESTORS = 32, MAX_BACKUPS = 10;
const validRevision = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x);
const revisionId = () => 'r-' + (window.crypto && typeof window.crypto.randomUUID === 'function' ? window.crypto.randomUUID() : Date.now().toString(36) + '-' + app.helpers.uid() + '-' + app.helpers.uid());
// Deterministic identity for legacy files, independent of their unreliable timestamps.
// The fingerprint identifies content for reconciliation, not for authentication.
function legacyRevision(config) {
  let h = 14695981039346656037n;
  for (const c of JSON.stringify(config)) { h ^= BigInt(c.codePointAt(0)); h = BigInt.asUintN(64, h * 1099511628211n); }
  return 'legacy-' + h.toString(16).padStart(16, '0');
}
function cleanRecord(r) {
  const config = r && app.store.normalizedConfig(r.config);
  if (!config || !validRevision(r.revision)) return null;
  return { config, revision: r.revision, ancestors: Array.isArray(r.ancestors) ? [...new Set(r.ancestors.filter(validRevision).filter(x => x !== r.revision))].slice(0, MAX_ANCESTORS) : [],
    updated: app.helpers.validTime(r.updated) ? r.updated : 0 };
}
function parseRemote(g) {
  const f = g && g.files && g.files[GIST_FILE];
  if (!f || f.truncated || typeof f.content !== 'string') return null;
  try {
    const o = JSON.parse(f.content);
    if (!app.store.supportedWire(o)) return null;
    const config = app.store.normalizedConfig(o);
    if (!config) return null;
    return cleanRecord({ config, revision: validRevision(o.revision) ? o.revision : legacyRevision(config),
      ancestors: validRevision(o.revision) ? o.ancestors : [], updated: o.updated });
  } catch (e) { return null; }
}
const sameRecord = (a, b) => !!(a && b && a.revision === b.revision && app.store.same(a.config, b.config));
function recordFor(config, ...parents) {
  const ancestors = [];
  const known=parents.filter(Boolean);
  for (const p of known) if(!ancestors.includes(p.revision))ancestors.push(p.revision);
  for(let i=0;i<MAX_ANCESTORS;i++)for(const p of known){const id=p.ancestors[i];if(id&&!ancestors.includes(id))ancestors.push(id);}
  return { config: app.helpers.clone(config), revision: revisionId(), ancestors: ancestors.slice(0, MAX_ANCESTORS), updated: Date.now() };
}
const payload = r => JSON.stringify({ app: 'myspace', v: app.store.WIRE_VERSION, updated: r.updated, ...r.config, revision: r.revision, ancestors: r.ancestors });
function syncSafety(text) { const e = new Error(text); e.safeSync = true; return e; }
function writeLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch (e) { throw syncSafety('Could not save recovery data on this device. Sync paused; your setup is retained. Free browser storage and retry.'); }
}
function readMeta(gistId) {
  try {
    const m = JSON.parse(localStorage.getItem(SYNC_META_KEY));
    if (m && m.gistId === gistId) return { gistId, history: Array.isArray(m.history) ? m.history.map(cleanRecord).filter(Boolean).slice(0, MAX_HISTORY) : [],
      pending: cleanRecord(m.pending) };
  } catch (e) {}
  return { gistId, history: [], pending: null };
}
function remember(meta, r) {
  meta.history = [app.helpers.clone(r), ...meta.history.filter(x => x.revision !== r.revision)].slice(0, MAX_HISTORY);
}
function commitMeta(meta) { writeLocal(SYNC_META_KEY, meta); }
// A timeout after PATCH may mean the write actually succeeded. Recover its identity
// from the next GET instead of re-sending a potentially stale payload.
function recoverPending(meta, remote) {
  if (!meta.pending) return;
  const p = meta.pending;
  if (sameRecord(p, remote) || remote.ancestors.includes(p.revision)) remember(meta, p);
  meta.pending = null; commitMeta(meta);
}
function readBackups() {
  try {
    const b = JSON.parse(localStorage.getItem(SYNC_BACKUP_KEY));
    return Array.isArray(b) ? b.filter(x => x && validRevision(x.id) && app.helpers.validTime(x.time) && typeof x.reason === 'string' && app.store.normalizedConfig(x.config)).slice(0, MAX_BACKUPS) : [];
  } catch (e) { return []; }
}
function backupConfigs(...items) {
  let backups = readBackups();
  for (const item of items) {
    if (!item || !item.config) continue;
    const config = app.store.normalizedConfig(item.config);
    if (!config) throw syncSafety('The setup is invalid. No sync changes were uploaded.');
    const existing=backups.find(b=>app.store.same(b.config,config));
    backups=backups.filter(b=>!app.store.same(b.config,config));
    backups.unshift({ id: existing?existing.id:revisionId(), time: Date.now(), reason: item.reason, config });
  }
  backups = backups.slice(0, MAX_BACKUPS);
  writeLocal(SYNC_BACKUP_KEY, backups); renderSyncBackups();
}
function renderSyncBackups() {
  const list = app.helpers.$('#syncBackupList'), previous = list.value, backups = readBackups();
  list.replaceChildren();
  for (const b of backups) { const opt = app.helpers.el('option', null, app.helpers.stamp(b.time) + ' · ' + b.reason + ' (' + b.config.tiles.length + ' apps)'); opt.value = b.id; list.append(opt); }
  if (backups.some(b => b.id === previous)) list.value = previous;
  app.helpers.$('#syncBackupEmpty').hidden = !!backups.length;
  list.hidden = !backups.length;
  app.helpers.$('#restoreSyncBackup').hidden = !backups.length;
  app.helpers.$('#restoreSyncBackup').disabled = syncBusy || !!pendingChoice || connecting;
}
function restoreSyncBackup(id) {
  if (syncBusy || pendingChoice || connecting || app.tiles.tileDlg.open) return false;
  const b = readBackups().find(x => x.id === id);
  if (!b) return false;
  const config = app.store.normalizedConfig(b.config);
  if (!config || app.store.same(config, app.store.snapshot(app.store.state))) return false;
  backupConfigs({config:app.store.snapshot(app.store.state), reason:'Before recovery'});
  applyConfig(config, Date.now()); schedulePush();
  setSyncStatus('', 'Backup restored on this device. ' + (sync ? 'Sync will check for other changes.' : 'Your GitHub copy is unchanged.'));
  return true;
}

// Three-way merge: compare each field against the last common snapshot, not clock time.
function conflictValue(value,key) {
  if(value===undefined||value===null)return 'Removed';
  if(typeof value==='object')return value.name?'Keep '+value.name:'Changed';
  if(value==='')return 'Not set';
  if(key==='url'||key==='data'){
    if(String(value).startsWith('gist:'))return String(value);
    try{const u=new URL(value);return (u.host+u.pathname).slice(0,90)+(u.search||u.hash?' (parameters hidden)':'');}catch(e){return 'Address changed';}
  }
  return String(value).slice(0,100);
}
function mergeConfigs(base, local, remote, prefer = 'local') {
  const conflicts = [], details=[];
  const choose = (b, l, r, label, key) => {
    if (app.store.same(l, r)) return l;
    if (app.store.same(l, b)) return r;
    if (app.store.same(r, b)) return l;
    conflicts.push(label); details.push({label,local:conflictValue(l,key),remote:conflictValue(r,key)}); return prefer === 'remote' ? r : l;
  };
  const name = choose(base.name, local.name, remote.name, 'Dashboard name');
  const maps = [base, local, remote].map(s => new Map(s.tiles.map(t => [t.id, t])));
  const ids = [...new Set(maps.flatMap(m => [...m.keys()]))], merged = new Map();
  for (const id of ids) {
    const [b, l, r] = maps.map(m => m.get(id));
    const label = (l || r || b).name;
    if (!b || !l || !r) {
      const selected = choose(b, l, r, (!l || !r) && b ? label + ' · deletion vs edit' : label + ' · app');
      if (selected) merged.set(id, app.helpers.clone(selected));
      continue;
    }
    const out = { id };
    for (const key of ['name','sub','url','icon','color','data','art','open','size']) out[key] = choose(b[key], l[key], r[key], label + ' · ' + ({sub:'description',url:'web address',data:'live data',art:'background',open:'opening mode',size:'tile size'}[key] || key), key);
    merged.set(id, out);
  }
  // Detect conflicting moves among existing apps present on both devices.
  // Additions/deletions alone do not count as a reorder.
  const shared = new Set(base.tiles.map(t=>t.id).filter(id=>maps[1].has(id)&&maps[2].has(id)&&merged.has(id)));
  const relative = s => s.tiles.map(t=>t.id).filter(id=>shared.has(id));
  const bOrder=relative(base), lOrder=relative(local), rOrder=relative(remote);
  const lMoved=!app.store.same(bOrder,lOrder), rMoved=!app.store.same(bOrder,rOrder);
  let primary=remote, secondary=local;
  if (lMoved && rMoved && !app.store.same(lOrder,rOrder)) {
    conflicts.push('App order');
    details.push({label:'App order',local:local.tiles.map(t=>t.name).join(' → ').slice(0,120),remote:remote.tiles.map(t=>t.name).join(' → ').slice(0,120)});
    if (prefer === 'local') { primary=local; secondary=remote; }
  } else if (lMoved && !rMoved) { primary=local; secondary=remote; }
  const order = primary.tiles.map(t=>t.id).filter(id=>merged.has(id));
  const other = secondary.tiles.map(t=>t.id).filter(id=>merged.has(id));
  // Insert additions from the other side next to their nearest surviving following app.
  for (let i=0;i<other.length;i++) {
    const id=other[i]; if (order.includes(id)) continue;
    const next=other.slice(i+1).find(x=>order.includes(x));
    if (next) order.splice(order.indexOf(next),0,id); else order.push(id);
  }
  for (const id of merged.keys()) if (!order.includes(id)) order.push(id);
  return { config: {name,tiles:order.map(id=>merged.get(id))}, conflicts, details };
}
function planSync(local, remote, history, pristine, prefer='local') {
  if (app.store.same(local, remote.config)) return { config: remote.config, conflicts: [], mode:'merge' };
  const latest = history[0];
  if (!latest && pristine) return { config: remote.config, conflicts:[], mode:'merge' };
  // The newest known revision must be the same as, or an ancestor of, the
  // incoming copy. A concurrent branch can merge from an older known ancestor.
  let base = history.find(r => sameRecord(r, remote) || remote.ancestors.includes(r.revision));
  const knownOlder = latest && history.slice(1).some(r => sameRecord(r, remote));
  const collision = history.some(r=>r.revision===remote.revision&&!app.store.same(r.config,remote.config));
  if (latest && app.store.same(latest.config, remote.config)) base = latest;
  if (!base || knownOlder || collision) return { config: prefer==='remote'?remote.config:local, conflicts:[collision?'GitHub content changed without a new revision':knownOlder?'GitHub contains an earlier saved revision':'No verified common sync history'], mode:'whole' };
  const merged=mergeConfigs(base.config,local,remote.config,prefer);
  if (merged.config.tiles.length > app.store.MAX_TILES) return { config:prefer==='remote'?remote.config:local, conflicts:['Combined setup exceeds the 60-app limit'], mode:'whole' };
  return { ...merged, mode:'merge' };
}

function cleanConnection(x) { return x && typeof x.token === 'string' && x.token.trim() && x.token.length <= 4096 && !/[\x00-\x1f\x7f]/.test(x.token) && typeof x.gistId === 'string' && /^[\w-]{1,100}$/.test(x.gistId) ? { token:x.token, gistId:x.gistId, lastSync:app.helpers.validTime(x.lastSync)?x.lastSync:0 } : null; }
let sync = (() => { try { return cleanConnection(JSON.parse(localStorage.getItem(SYNCKEY))); } catch (e) { return null; } })();
let syncBusy = false, syncAgain = false, syncTimer = null, syncBlocked = false, pendingChoice = null, connecting = false;
let syncStatus = { kind: '', text: '' }, syncRetryAt=0;
const isPristine = () => app.store.state.updated === 0 && app.store.same(app.store.snapshot(app.store.state), app.store.snapshot(app.store.DEFAULTS));
const hhmm = t => { const d = new Date(t); return app.helpers.pad(d.getHours()) + ':' + app.helpers.pad(d.getMinutes()); };
function saveSyncKey() {
  try { if (sync && sync.gistId) localStorage.setItem(SYNCKEY, JSON.stringify(sync)); else localStorage.removeItem(SYNCKEY); }
  catch (e) { throw syncSafety('The GitHub connection could not be saved in this browser.'); }
}
async function gh(method, path, body, token) {
  return app.helpers.fetchJson('https://api.github.com' + path, {
    method, cache: 'no-store',
    headers: Object.assign({ 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + token }, body ? { 'Content-Type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined
  }, 20000);
}
function setSyncStatus(kind,text) {
  syncStatus={kind,text}; const m=app.helpers.$('#syncMsg'); m.textContent=text; m.className='msg'+(kind?' '+kind:''); app.weather.updateFooter(); if(app.settings.setDlg.open)app.recoveryOverview?.render();
}
function explainSyncError(e) {
  if (e.safeSync) return ['err',e.message];
  if (e.status===401) { syncBlocked=true; return ['err','GitHub rejected the token. Disconnect and reconnect with a valid token.']; }
  if (e.status===403 || e.status===429) {
    const now=Date.now(), raw=e.retryAfter, retry=raw&&/^\d+$/.test(raw)?now+Number(raw)*1000:raw?Date.parse(raw):0;
    const reset=e.rateRemaining==='0'?Number(e.rateReset)*1000:0;
    syncRetryAt=Math.min(now+24*app.helpers.HOUR,Math.max(now+app.helpers.MINUTE,Number.isFinite(retry)?retry:0,Number.isFinite(reset)?reset:0));
    return ['err','GitHub refused the request. Check permission or retry after '+app.helpers.stamp(syncRetryAt)+'.'];
  }
  if (e.status===404) { syncBlocked=true; return ['err','The sync gist was not found. Disconnect and reconnect.']; }
  if (navigator.onLine===false) return ['','Offline. Changes remain on this device until sync can resume.'];
  return ['err','Sync could not be verified. Your local setup is retained; retry after checking your connection.'];
}
function renderSyncUI() {
  const connected=!!(sync&&sync.gistId);
  app.helpers.$('#syncOff').hidden=connected;
  app.helpers.$('#syncOn').hidden=!connected;
  app.helpers.$('#syncChoice').hidden=!pendingChoice;
  app.helpers.$('#syncNotice').hidden=!pendingChoice;
  app.helpers.$('#syncNowBtn').disabled=syncBusy || connecting || !!pendingChoice;
  app.helpers.$('#useLocal').disabled=app.helpers.$('#useRemote').disabled=syncBusy || connecting;
  app.helpers.$('#connectBtn').disabled=connecting||syncBusy;
  renderSyncBackups();
}
function showConflict(local, remote, plan) {
  pendingChoice={local:app.helpers.clone(local),remote:app.helpers.clone(remote),mode:plan.mode,conflicts:[...plan.conflicts]};
  const whole=plan.mode==='whole';
  app.helpers.$('#choiceText').textContent=(whole?'Choose the complete setup to use. Both versions will be backed up before changes are made.':'Both devices changed the same items. Other independent changes will merge automatically.')+' This device: '+local.tiles.length+' apps. GitHub: '+remote.config.tiles.length+' apps.';
  const list=app.helpers.$('#conflictList');list.replaceChildren();
  if(whole){
    const describe=c=>c.name+' · '+(c.tiles.slice(0,5).map(t=>t.name).join(', ')||'No apps')+(c.tiles.length>5?' and '+(c.tiles.length-5)+' more':'');
    list.append(app.helpers.el('li',null,'This device: '+describe(local)),app.helpers.el('li',null,'GitHub: '+describe(remote.config)));
  }
  for(const [i,label] of plan.conflicts.slice(0,8).entries()){
    const item=app.helpers.el('li',null,label),detail=plan.details&&plan.details[i];
    if(detail)item.append(app.helpers.el('small','conflict-values','This device: '+detail.local+' | GitHub: '+detail.remote));
    list.append(item);
  }
  if(plan.conflicts.length>8)list.append(app.helpers.el('li',null,'And '+(plan.conflicts.length-8)+' more'));
  app.helpers.$('#useLocal').textContent=whole?'Use this device’s setup':'Keep this device’s conflicting edits';
  app.helpers.$('#useRemote').textContent=whole?'Use GitHub’s setup':'Keep GitHub’s conflicting edits';
  renderSyncUI();setSyncStatus('err','Sync paused. Review the conflict in Settings. Your data is retained on both sides.');
}
function applyConfig(config,updated) {
  if (app.store.same(app.store.snapshot(app.store.state), config)) return;
  // Persist the changed copy BEFORE touching memory or acknowledging a sync.
  const priorExport=app.settings.exportText(), next={...app.store.state,name:config.name,tiles:app.helpers.clone(config.tiles),updated};
  app.store.commitState(next);
  app.summaries.persistSums();app.tiles.renderApps();app.clock.tick();app.summaries.refreshSummaries();
  if(app.settings.setDlg.open){app.helpers.$('#sName').value=app.store.state.name;if(app.helpers.$('#sData').value===priorExport)app.helpers.$('#sData').value=app.settings.exportText();}
}
function readSharedSetup() {
  if (!app.store.storageOk || app.tiles.tileDlg.open) return;
  try {
    const raw=localStorage.getItem(app.helpers.KEY), parsed=raw&&JSON.parse(raw), stored=app.store.checkStorageVersion(parsed)&&app.store.normalizedConfig(parsed)&&app.store.migrateConfiguration(parsed);
    if(stored&&!app.store.same(stored,app.store.state)){
      const locationChanged=!app.store.same(stored.location,app.store.state.location), priorExport=app.settings.exportText();
      app.store.adoptState(stored);app.summaries.persistSums();app.tiles.renderApps();app.clock.tick();app.summaries.refreshSummaries();
      if(locationChanged){app.weather.applyLocation();app.weather.loadWeather(true);}
      if(app.settings.setDlg.open){app.helpers.$('#sName').value=app.store.state.name;if(app.helpers.$('#sData').value===priorExport)app.helpers.$('#sData').value=app.settings.exportText();}
    }
  }catch(e){}
}
function markSynced(session) {
  if(sync!==session)return;
  session.lastSync=Date.now();saveSyncKey();setSyncStatus('ok','Synced at '+hhmm(session.lastSync)+'.');
}
async function readRemote(session) {
  const g=await gh('GET','/gists/'+encodeURIComponent(session.gistId),null,session.token);
  if(sync!==session)return null;
  if(!g||g.id!==session.gistId)throw syncSafety('GitHub returned an unexpected gist. No setup changes uploaded.');
  app.summaries.ingestGist(g,session.gistId);
  const r=parseRemote(g);
  if(!r)throw syncSafety('GitHub setup is missing, truncated or invalid. Nothing uploaded. Restore a valid myspace.json from GitHub before retrying.');
  return r;
}
async function syncNow(decision=null) {
  if(!sync||!sync.gistId||syncBlocked||connecting||Date.now()<syncRetryAt)return;
  if(syncBusy){if(!decision)syncAgain=true;return;}
  if(navigator.onLine===false){if(!pendingChoice)setSyncStatus('','Offline. Changes remain on this device.');return;}
  if(!app.store.checkWritable()||!app.store.storageOk){setSyncStatus('err',app.store.storageIssue||'Local storage is unavailable. Sync paused for safety.');return;}
  syncBusy=true;clearTimeout(syncTimer);renderSyncUI();
  const session=sync, choice=decision?pendingChoice:null;
  let read=false;
  if(!pendingChoice)setSyncStatus('','Checking GitHub…');
  try {
    const remote=await readRemote(session);
    if(sync!==session||!remote)return;
    read=true;
    if(pendingChoice&&!decision)return; // keep live summaries refreshing, but never automatically resolve a conflict
    if(app.tiles.tileDlg.open){setSyncStatus('','Finish editing the app before syncing.');return;}
    readSharedSetup();
    if(!app.store.checkWritable()){setSyncStatus('err',app.store.storageIssue);return;}
    const local=app.store.snapshot(app.store.state),meta=readMeta(session.gistId);
    recoverPending(meta,remote);
    let plan=planSync(local,remote,meta.history,isPristine(),decision||'local');
    if(plan.conflicts.length){
      const approved=choice&&app.store.same(choice.local,local)&&sameRecord(choice.remote,remote)&&choice.mode===plan.mode&&app.store.same(choice.conflicts,plan.conflicts);
      if(!approved){showConflict(local,remote,plan);return;}
    }
    pendingChoice=null;
    if(app.store.same(plan.config,remote.config)){
      if(!app.store.same(local,remote.config))backupConfigs({config:local,reason:'Before receiving GitHub setup'});
      applyConfig(remote.config,remote.updated||Date.now());
      remember(meta,remote);meta.pending=null;commitMeta(meta);markSynced(session);return;
    }
    // Gist PATCH has no documented compare-and-swap guarantee. Re-read the
    // setup immediately before writing, then verify it afterwards.
    const checked=await readRemote(session);
    if(sync!==session||!checked)return;
    readSharedSetup();
    if(!app.store.checkWritable()){setSyncStatus('err',app.store.storageIssue);return;}
    if(app.tiles.tileDlg.open||!sameRecord(remote,checked)||!app.store.same(local,app.store.snapshot(app.store.state))){
      setSyncStatus('','Setup changed during sync. Checking again shortly…');
      if(!app.tiles.tileDlg.open)schedulePush();return;
    }
    const next=recordFor(plan.config,checked,...meta.history.slice(0,1));
    backupConfigs({config:local,reason:'Before syncing this device'},{config:checked.config,reason:'Before updating GitHub'});
    applyConfig(next.config,next.updated);
    remember(meta,checked);meta.pending=next;commitMeta(meta);
    setSyncStatus('','Saving setup to GitHub…');
    await gh('PATCH','/gists/'+encodeURIComponent(session.gistId),{files:{[GIST_FILE]:{content:payload(next)}}},session.token);
    if(sync!==session)return;
    const verified=await readRemote(session);
    if(sync!==session||!verified)return;
    if(sameRecord(next,verified)){
      readSharedSetup();
      remember(meta,next);meta.pending=null;commitMeta(meta);
      if(app.store.same(app.store.snapshot(app.store.state),next.config))markSynced(session);
      else schedulePush();
    } else {
      // The write may have landed just before another device's write.
      // Keep our intent and previous base so the next pass can reconcile.
      setSyncStatus('','GitHub changed while saving. Your local changes are retained.');
      schedulePush();
    }
  }catch(e){
    if(sync===session){
      if(!read&&!e.safeSync)app.summaries.gistReadFailed(session.gistId);
      const [k,t]=explainSyncError(e);setSyncStatus(k,t);
    }
  }finally{
    syncBusy=false;renderSyncUI();
    if(syncAgain){syncAgain=false;if(!pendingChoice)schedulePush();}
  }
}
function schedulePush() {
  if(!sync||!sync.gistId||syncBlocked||connecting||Date.now()<syncRetryAt)return;
  clearTimeout(syncTimer);
  if(pendingChoice){setSyncStatus('err','Sync paused. Review the conflict in Settings.');return;}
  if(navigator.onLine===false){setSyncStatus('','Offline. Changes saved on this device.');return;}
  setSyncStatus('','Local changes waiting to sync…');syncTimer=setTimeout(()=>syncNow(),1500);
}
async function findGist(token) {
  const hits=[];
  for(let page=1;page<=5;page++){
    const list=await gh('GET','/gists?per_page=100&page='+page,null,token);
    if(!Array.isArray(list))throw syncSafety('GitHub returned an invalid gist list.');
    hits.push(...list.filter(g=>g&&g.description===GIST_DESC&&g.files&&g.files[GIST_FILE]));
    if(hits.length>1)throw syncSafety('More than one MySpace sync gist was found. Rename the duplicate gists before connecting.');
    if(list.length<100)return hits[0]||null;
  }
  if(hits.length===1)return hits[0];
  throw syncSafety('Could not safely locate your MySpace gist. No new gist was created.');
}
async function connectSync(token) {
  token=token.trim();
  if(!token){setSyncStatus('err','Paste your GitHub token first.');return;}
  if(connecting||syncBusy)return;
  if(!app.store.checkWritable()){setSyncStatus('err',app.store.storageIssue);return;}
  connecting=true;syncBlocked=false;syncRetryAt=0;pendingChoice=null;renderSyncUI();setSyncStatus('','Connecting to GitHub…');
  let connected=false;
  try{
    const found=await findGist(token);
    let initial=null, gid=found&&found.id;
    if(!gid){
      if(!app.store.checkWritable())throw syncSafety(app.store.storageIssue);
      initial=recordFor(app.store.snapshot(app.store.state));
      const made=await gh('POST','/gists',{description:GIST_DESC,public:false,files:{[GIST_FILE]:{content:payload(initial)}}},token);
      gid=made&&made.id;
    }
    const candidate=cleanConnection({token,gistId:gid,lastSync:0});
    if(!candidate)throw syncSafety('GitHub did not return a valid gist ID.');
    sync=candidate;saveSyncKey();connected=true;app.helpers.$('#sToken').value='';
    if(initial){const meta=readMeta(gid);meta.pending=initial;commitMeta(meta);}
    app.summaries.persistSums();app.summaries.updateLiveTiles();
  }catch(e){
    if(!connected)sync=null;
    const [k,t]=explainSyncError(e);setSyncStatus(k||'err',t);syncBlocked=false;
  }finally{connecting=false;renderSyncUI();}
  if(connected)await syncNow();
}
function disconnectSync() {
  sync=null;clearTimeout(syncTimer);syncBlocked=false;syncRetryAt=0;pendingChoice=null;syncAgain=false;
  try{saveSyncKey();setSyncStatus('','Disconnected. The GitHub setup and local backups are retained.');}
  catch(e){setSyncStatus('err',e.message);}
  app.summaries.persistSums();app.summaries.updateLiveTiles();app.helpers.$('#sToken').value='';renderSyncUI();
}
app.helpers.$('#syncForm').addEventListener('submit',e=>{e.preventDefault();connectSync(app.helpers.$('#sToken').value);});
app.helpers.$('#useRemote').addEventListener('click',()=>{if(pendingChoice&&!syncBusy)syncNow('remote');});
app.helpers.$('#useLocal').addEventListener('click',()=>{if(pendingChoice&&!syncBusy)syncNow('local');});
app.helpers.$('#syncNowBtn').addEventListener('click',()=>{syncBlocked=false;syncNow();});
app.helpers.$('#disconnectBtn').addEventListener('click',disconnectSync);
app.helpers.$('#syncNoticeBtn').addEventListener('click',()=>{app.settings.openSettings('sync');app.helpers.$('#syncChoice').scrollIntoView({block:'nearest'});});
app.helpers.$('#restoreSyncBackup').addEventListener('click',()=>{
  if(!window.confirm('Restore the selected dashboard setup on this device? Your current setup will be backed up and sync will check for conflicts.'))return;
  try{restoreSyncBackup(app.helpers.$('#syncBackupList').value);}catch(e){setSyncStatus('err',e.message);}
});

// Module API: shared functions and state only.
app.sync = {
  SYNCKEY,
  SYNC_BACKUP_KEY,
  SYNC_META_KEY,
  cleanConnection,
  get connecting() { return connecting; }, set connecting(value) { connecting = value; },
  get pendingChoice() { return pendingChoice; }, set pendingChoice(value) { pendingChoice = value; },
  readSharedSetup,
  renderSyncBackups,
  renderSyncUI,
  revisionId,
  schedulePush,
  setSyncStatus,
  get sync() { return sync; }, set sync(value) { sync = value; },
  get syncBlocked() { return syncBlocked; }, set syncBlocked(value) { syncBlocked = value; },
  get syncBusy() { return syncBusy; }, set syncBusy(value) { syncBusy = value; },
  syncNow,
  get syncRetryAt() { return syncRetryAt; }, set syncRetryAt(value) { syncRetryAt = value; },
  get syncStatus() { return syncStatus; }, set syncStatus(value) { syncStatus = value; },
  get syncTimer() { return syncTimer; }, set syncTimer(value) { syncTimer = value; },
  validRevision,
  writeLocal
};
})(globalThis.__myspaceModules);
