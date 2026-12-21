((app) => {
'use strict';

/* ================= move sign-ins to another device ================= */
// Builds one code that is encrypted with a passphrase (PBKDF2 + AES-GCM, in this browser). Nothing is uploaded.
// Exact, schema-checked sign-in records from the three supported apps.
// No arbitrary storage enumeration, and no data, recovery history or saved finance passphrase.
const OWN_KEYS=new Set([app.helpers.KEY,app.helpers.WXKEY,app.summaries.SUMKEY,app.sync.SYNC_META_KEY,app.sync.SYNC_BACKUP_KEY,app.settings.SETUP_RECOVERY_KEY]);
const TRANSFER_LABELS=Object.freeze({'myspace.sync.v1':'MySpace · GitHub sync','monthlyPicture.sync':'Finance tracker · GitHub connection','stubs:cfg':'TV & Film · Connections and API keys'});
const MAX_ITEM=20000, MAX_CODE=120000, MAX_PASS=1024;
const toB64=u8=>{let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const fromB64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const credentialString=(v,required=false,max=4096)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v)&&(!required||!!v.trim());
const repoValid=v=>credentialString(v,true,300)&&/^[\w.-]+\/[\w.-]+$/.test(v);
function approvedCredential(key,value){
  if(!app.store.own(TRANSFER_LABELS,key)||typeof value!=='string'||value.length>MAX_ITEM)return null;
  let o;try{o=JSON.parse(value);}catch(e){return null;}
  if(!o||typeof o!=='object'||Array.isArray(o))return null;
  if(key===app.sync.SYNCKEY){
    const x=app.sync.cleanConnection(o);if(!x||!credentialString(x.token,true))return null;
    return JSON.stringify({token:x.token,gistId:x.gistId,lastSync:0});
  }
  if(key==='monthlyPicture.sync'){
    if(!repoValid(o.repo)||!credentialString(o.token,true))return null;
    return JSON.stringify({repo:o.repo,token:o.token}); // never carry a remembered finance decryption passphrase
  }
  if(key==='stubs:cfg'){
    const a={repo:'',path:'diary.json',token:'',tmdb:'',omdb:''};
    for(const k of Object.keys(a)){if(o[k]!==undefined){if(!credentialString(o[k],false,k==='path'?500:4096))return null;a[k]=o[k];}}
    if(a.repo&&!repoValid(a.repo))return null;
    if(a.path.split('/').some(x=>x==='..')||a.path.startsWith('/')||!a.path.trim())return null;
    if(!a.token&&!a.tmdb&&!a.omdb)return null;
    return JSON.stringify(a);
  }
  return null;
}
function filterTransferItems(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('format');
  const items=Object.create(null);let ignored=0;
  for(const [key,value] of Object.entries(raw)){
    const clean=approvedCredential(key,value);
    if(clean===null)ignored++;else items[key]=clean;
  }
  return {items,ignored};
}
async function deriveKey(pass,salt,version){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:version===1?250000:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function sealItems(raw,pass){
  if(typeof pass!=='string'||pass.length<12||pass.length>MAX_PASS)throw new Error('Use a unique passphrase of 12 or more characters.');
  const {items}=filterTransferItems(raw);if(!Object.keys(items).length)throw new Error('Select at least one supported sign-in.');
  const plain=new TextEncoder().encode(JSON.stringify({v:2,items}));if(plain.length>65000)throw new Error('Transfer data is too large.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await deriveKey(pass,salt,2),plain));
  const all=new Uint8Array(28+ct.length);all.set(salt);all.set(iv,16);all.set(ct,28);return 'MS2.'+toB64(all);
}
async function openCode(code,pass){
  if(typeof code!=='string'||code.length>MAX_CODE||typeof pass!=='string'||!pass||pass.length>MAX_PASS)throw new Error('format');
  code=code.trim().replace(/\s+/g,'');if(!/^MS[12]\.[A-Za-z0-9_-]+$/.test(code))throw new Error('format');
  const version=Number(code[2]);let all;try{all=fromB64(code.slice(4));}catch(e){throw new Error('format');}
  if(all.length<45||all.length>90000)throw new Error('format');
  const key=await deriveKey(pass,all.slice(0,16),version);let pt;
  try{pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:all.slice(16,28)},key,all.slice(28));}catch(e){throw new Error('passphrase');}
  let o;try{o=JSON.parse(new TextDecoder().decode(pt));}catch(e){throw new Error('format');}
  if(!o||o.v!==version)throw new Error('format');return filterTransferItems(o.items);
}
function transferCandidates(){
  const out=[];for(const key of Object.keys(TRANSFER_LABELS)){
    try{const value=approvedCredential(key,localStorage.getItem(key));if(value!==null)out.push({key,label:TRANSFER_LABELS[key]});}catch(e){}
  }return out;
}
function transferReview(decoded){
  const result=filterTransferItems(decoded.items),rows=[];
  for(const [key,value] of Object.entries(result.items)){
    const current=localStorage.getItem(key),unchanged=approvedCredential(key,current)===value;
    rows.push({key,value,expected:current,unchanged,label:TRANSFER_LABELS[key]});
  }return {rows,ignored:(decoded.ignored||0)+result.ignored};
}
function sameCredentialBefore(row,current){
  if(row.key===app.sync.SYNCKEY){const a=approvedCredential(row.key,current),b=approvedCredential(row.key,row.expected);return a!==null&&b!==null?a===b:current===row.expected;}
  return current===row.expected;
}
function commitTransfer(review,selected){
  if(app.sync.connecting||app.sync.syncBusy||app.sync.pendingChoice)throw new Error('Finish GitHub sync or resolve the conflict before importing sign-ins.');
  const wanted=new Set(selected),rows=review.rows.filter(r=>wanted.has(r.key)&&!r.unchanged);
  if(!rows.length)throw new Error('Select at least one new or replacement sign-in.');
  const originals=new Map(),written=[];
  for(const r of rows){
    const value=approvedCredential(r.key,r.value),current=localStorage.getItem(r.key);
    if(value===null||!sameCredentialBefore(r,current))throw new Error('A sign-in changed since review. Unlock the code again before importing.');
    originals.set(r.key,current);
  }
  try{for(const r of rows){localStorage.setItem(r.key,approvedCredential(r.key,r.value));written.push(r.key);}}
  catch(e){
    let rollback=true;for(const key of written.reverse()){try{const v=originals.get(key);if(v===null)localStorage.removeItem(key);else localStorage.setItem(key,v);}catch(err){rollback=false;}}
    throw new Error(rollback?'Import failed; previous sign-ins were restored.':'Import failed and storage rollback was incomplete. Check the selected apps’ sign-ins before retrying.');
  }
  if(rows.some(r=>r.key===app.sync.SYNCKEY)){
    app.sync.sync=app.sync.cleanConnection(JSON.parse(localStorage.getItem(app.sync.SYNCKEY)));app.sync.syncBlocked=false;app.sync.syncRetryAt=0;app.sync.pendingChoice=null;clearTimeout(app.sync.syncTimer);
    app.sync.renderSyncUI();app.summaries.persistSums();app.summaries.updateLiveTiles();app.sync.syncNow();
  }
  return rows.length;
}
let pendingTransfer=null,transferEpoch=0;
function resetTransfer(){
  transferEpoch++;pendingTransfer=null;
  for(const id of ['#xferMakePanel','#xferUsePanel','#xferOut','#xferCopy','#xferReview'])app.helpers.$(id).hidden=true;
  for(const id of ['#xferPass','#xferPassConfirm','#xferPass2','#xferIn','#xferOut'])app.helpers.$(id).value='';
  app.helpers.$('#xferReviewList').replaceChildren();app.helpers.$('#xferList').replaceChildren();app.helpers.$('#xferCreate').disabled=app.helpers.$('#xferImport').disabled=false;
  app.settings.setMsg('#xferMsg','');
}
function credentialRow(key,label,detail,disabled=false){
  const row=app.helpers.el('label','xitem'),cb=document.createElement('input');cb.type='checkbox';cb.dataset.k=key;cb.checked=false;cb.disabled=disabled;
  row.append(cb,app.helpers.el('span',null,label));if(detail)row.append(app.helpers.el('small',null,detail));return row;
}
app.helpers.$('#xferMake').addEventListener('click',()=>{
  resetTransfer();const candidates=transferCandidates();
  if(!candidates.length){app.settings.setMsg('#xferMsg','No supported sign-ins found. Connect one of the supported apps first.');return;}
  for(const c of candidates)app.helpers.$('#xferList').append(credentialRow(c.key,c.label));
  app.helpers.$('#xferMakePanel').hidden=false;
});
app.helpers.$('#xferUse').addEventListener('click',()=>{resetTransfer();app.helpers.$('#xferUsePanel').hidden=false;app.helpers.$('#xferIn').focus();});
app.helpers.$('#xferCreate').addEventListener('click',async()=>{
  if(!(window.crypto&&crypto.subtle)){app.settings.setMsg('#xferMsg','Encryption requires a supported secure browser.','err');return;}
  const pass=app.helpers.$('#xferPass').value;
  if(pass!==app.helpers.$('#xferPassConfirm').value||pass.length<12||pass.length>MAX_PASS){app.settings.setMsg('#xferMsg','Use matching passphrases of at least 12 characters.','err');return;}
  const items=Object.create(null);
  try{for(const cb of app.helpers.$('#xferList').querySelectorAll('input:checked')){const k=cb.dataset.k,v=approvedCredential(k,localStorage.getItem(k));if(v!==null)items[k]=v;}}catch(e){app.settings.setMsg('#xferMsg','Could not read the selected sign-ins.','err');return;}
  if(!Object.keys(items).length){app.settings.setMsg('#xferMsg','Select at least one supported sign-in.','err');return;}
  const request=++transferEpoch;app.helpers.$('#xferCreate').disabled=true;app.helpers.$('#xferOut').hidden=app.helpers.$('#xferCopy').hidden=true;app.helpers.$('#xferOut').value='';app.settings.setMsg('#xferMsg','Encrypting…');
  try{
    const code=await sealItems(items,pass);if(request!==transferEpoch)return;
    app.helpers.$('#xferOut').value=code;app.helpers.$('#xferOut').hidden=app.helpers.$('#xferCopy').hidden=false;
    app.helpers.$('#xferPass').value=app.helpers.$('#xferPassConfirm').value='';
    app.settings.setMsg('#xferMsg','Code encrypted. Share it only with your own device; communicate the passphrase separately and delete the code after use.','ok');
  }catch(e){if(request===transferEpoch)app.settings.setMsg('#xferMsg','Could not create the transfer code.','err');}
  finally{if(request===transferEpoch)app.helpers.$('#xferCreate').disabled=false;}
});
app.helpers.$('#xferCopy').addEventListener('click',async()=>{
  const ta=app.helpers.$('#xferOut');try{await navigator.clipboard.writeText(ta.value);app.settings.setMsg('#xferMsg','Encrypted code copied.','ok');}catch(e){ta.select();app.settings.setMsg('#xferMsg','Selected. Copy the encrypted code.');}
});
app.helpers.$('#xferIn').addEventListener('input',()=>{transferEpoch++;pendingTransfer=null;app.helpers.$('#xferReview').hidden=true;app.helpers.$('#xferReviewList').replaceChildren();app.helpers.$('#xferImport').disabled=false;});
app.helpers.$('#xferImport').addEventListener('click',async()=>{
  if(!(window.crypto&&crypto.subtle)){app.settings.setMsg('#xferMsg','Decryption requires a supported secure browser.','err');return;}
  const code=app.helpers.$('#xferIn').value,pass=app.helpers.$('#xferPass2').value,request=++transferEpoch;
  pendingTransfer=null;app.helpers.$('#xferReview').hidden=true;app.helpers.$('#xferReviewList').replaceChildren();app.helpers.$('#xferImport').disabled=true;app.settings.setMsg('#xferMsg','Unlocking…');
  try{
    const decoded=await openCode(code,pass);if(request!==transferEpoch)return;
    pendingTransfer=transferReview(decoded);
    app.helpers.$('#xferIn').value=app.helpers.$('#xferPass2').value='';
    for(const r of pendingTransfer.rows)app.helpers.$('#xferReviewList').append(credentialRow(r.key,r.label,r.unchanged?'Already matches':r.expected===null?'New sign-in':'Replace existing sign-in',r.unchanged));
    app.helpers.$('#xferReview').hidden=false;
    app.settings.setMsg('#xferMsg',(pendingTransfer.rows.length?'Select the sign-ins to import. Nothing has been changed.':'No supported sign-ins to import.')+(pendingTransfer.ignored?' '+pendingTransfer.ignored+' unsupported or invalid item(s) ignored.':''));
  }catch(e){if(request===transferEpoch)app.settings.setMsg('#xferMsg',e.message==='passphrase'?'Incorrect passphrase or damaged code.':'Invalid or oversized transfer code.','err');}
  finally{if(request===transferEpoch)app.helpers.$('#xferImport').disabled=false;}
});
app.helpers.$('#applyTransfer').addEventListener('click',()=>{
  if(!pendingTransfer)return;
  try{
    const keys=[...app.helpers.$('#xferReviewList').querySelectorAll('input:checked')].map(cb=>cb.dataset.k);
    const count=commitTransfer(pendingTransfer,keys);pendingTransfer=null;app.helpers.$('#xferReview').hidden=true;app.helpers.$('#xferReviewList').replaceChildren();
    app.settings.setMsg('#xferMsg',count+' sign-in(s) imported. Reopen the relevant apps. Finance may ask for its own decryption passphrase.','ok');
  }catch(e){app.settings.setMsg('#xferMsg',e.message,'err');}
});
app.helpers.$('#cancelTransfer').addEventListener('click',()=>{resetTransfer();app.settings.setMsg('#xferMsg','Transfer cancelled. No sign-ins changed.');});

// Module API: shared functions and state only.
app.transfer = {
  resetTransfer
};
})(globalThis.__myspaceModules);
