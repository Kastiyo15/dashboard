((app)=>{
'use strict';
// Consume only opted-in, bounded metadata for explicitly registered apps. Never inspect sibling configs/records.
const $=app.helpers.$, contract=globalThis.MySpaceRecoveryStatus;
const labels={local:'Local only',pending:'Waiting to sync',syncing:'Syncing',synced:'Last reported synced',offline:'Offline',attention:'Needs attention',unknown:'Not checked'};
const recover={available:'Recovery copy reported',none:'No recovery copies reported',unknown:'Recovery status unknown',error:'Recovery needs attention'};
const exportKey='myspace.app.dashboard.last-export-request.v1';
function noteExport(){try{localStorage.setItem(exportKey,new Date().toISOString());}catch{}render();}
function formatDate(v){return v?new Date(v).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'Not reported';}
function row(name,status,details,appUrl){
 const root=app.helpers.el('div','registry-row recovery-row'),desc=app.helpers.el('div');
 desc.append(app.helpers.el('strong',null,name),app.helpers.el('small','hint',status),app.helpers.el('small','hint',details));
 if(appUrl){const a=app.helpers.el('a','smallbtn','Open app');a.href=appUrl;a.target='_blank';a.rel='noopener noreferrer';root.append(desc,a);}
 else root.append(desc);
 return root;
}
function ownStatus(){
 const s=app.sync;let state=!app.store.storageOk||s.pendingChoice||s.syncBlocked?'attention':!s.sync?'local':navigator.onLine===false?'offline':s.syncBusy||s.connecting?'syncing':s.syncStatus.kind==='err'?'attention':s.syncStatus.kind==='ok'?'synced':'unknown';
 let exported=null;try{const raw=localStorage.getItem(exportKey);if(raw&&Number.isFinite(Date.parse(raw))&&Date.parse(raw)<=Date.now())exported=raw;}catch{}
 return row('MySpace',labels[state],'Last setup export requested: '+formatDate(exported)+'. Manage setup backups below.');
}
function render(){
 const list=$('#recoveryOverviewList');if(!list)return;
 list.replaceChildren(ownStatus());
 const entries=app.registry.entries();
 for(const r of entries){
  if(r.id==='dashboard')continue;
  const report=contract.read(localStorage,r.id);
  const href=r.id==='money-map'?r.entry+'#preferences':r.entry;
  if(!report.ok){list.append(row(r.manifest.name,'Status not available','Open the app and enable backup & sync status sharing, if supported.',href));continue;}
  const v=report.value;
  list.append(row(r.manifest.name,(report.stale?'Stale · ':'')+labels[v.sync],recover[v.recovery]+' · Export requested: '+formatDate(v.exportRequestedAt)+' · Reported: '+formatDate(v.reportedAt),href));
 }
 if(!entries.length)list.append(app.helpers.el('p','hint','Register your apps under General to see their status here.'));
}
$('#recoveryRefresh').addEventListener('click',render);
$('#recoveryOverviewLink').addEventListener('click',()=>{app.settings.showTab('backup',true);render();});
window.addEventListener('storage',e=>{if(e.key===null||e.key===app.registry.KEY||e.key===exportKey||typeof e.key==='string'&&e.key.startsWith('myspace.shared.recovery.v1.'))render();});
window.addEventListener('focus',render);
app.recoveryOverview={render,noteExport};
})(globalThis.__myspaceModules);
