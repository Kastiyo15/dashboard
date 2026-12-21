// Batch 1C: actual setup/transfer functions with browser doubles and Node Web Crypto.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const root = path.join(__dirname, '..');
const { loadDashboard } = require('./load-dashboard.cjs');
const expose = `globalThis.apiTest = { parseSetup: __test.parseSetup, previewSetup: __test.previewSetup, applyReviewedSetup: __test.applyReviewedSetup, readSetupRecovery: __test.readSetupRecovery, saveSetupRecovery: __test.saveSetupRecovery, resetSetupPreview: __test.resetSetupPreview, approvedCredential: __test.approvedCredential, filterTransferItems: __test.filterTransferItems, transferCandidates: __test.transferCandidates, sealItems: __test.sealItems, openCode: __test.openCode, transferReview: __test.transferReview, commitTransfer: __test.commitTransfer, deriveKey: __test.deriveKey, toB64: __test.toB64, exportText: __test.exportText, save: __test.save, get state(){return __test.state;}, get sync(){return __test.sync;}, get pendingSetup(){return __test.pendingSetup;}, get OWN_KEYS(){return __test.OWN_KEYS;} };`;
const HOUR = 3600000, NOW = Date.UTC(2026, 11, 21, 12);
class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [NOW])); } static now(){ return NOW; } }
class Elem {
  constructor(tag='div') { this.tagName=tag.toUpperCase(); this.className=''; this.children=[]; this.dataset={}; this.style={}; this.attrs={}; this.events={}; this._text=''; this.classList={toggle(){},add(){},remove(){}}; }
  get firstChild(){ return this.children[0]; }
  get childElementCount(){ return this.children.length; }
  get textContent(){ return this._text + this.children.map(x=>typeof x==='string'?x:x.textContent).join(''); }
  set textContent(v){ this._text=String(v); this.children=[]; }
  append(...nodes){ for(const n of nodes){ if(n && typeof n==='object') n.parent=this; this.children.push(n); } }
  prepend(...nodes){ for(const n of nodes){ if(n && typeof n==='object') n.parent=this; } this.children.unshift(...nodes); }
  replaceChildren(...nodes){ this._text=''; this.children=[]; this.append(...nodes); }
  replaceWith(node){ const i=this.parent.children.indexOf(this); this.parent.children[i]=node; node.parent=this.parent; }
  setAttribute(k,v){ this.attrs[k]=String(v); }
  addEventListener(k,fn){ this.events[k]=fn; }
  querySelectorAll(q){ const result=[]; const matches=n=>q.startsWith('.')?n.className.split(' ').includes(q.slice(1)):n.tagName===q.toUpperCase(); const traverse=n=>{for(const c of n.children){if(c instanceof Elem){if(matches(c))result.push(c);traverse(c);}}};traverse(this);return result; }
  querySelector(q){ return this.querySelectorAll(q)[0]||null; }
  focus(){}
  showModal(){this.open=true;}
  close(){this.open=false;}
  scrollIntoView(){}
  set innerHTML(v){this._html=v;if(this.tagName==='TEMPLATE')this.content={firstChild:new Elem('svg')};}
}
const today='2026-12-21';
const weather={timezone:'Europe/London',current:{temperature_2m:8,apparent_temperature:5,weather_code:3,wind_speed_10m:18,is_day:1},daily:{time:['2026-12-20',today,'2026-12-22'],temperature_2m_max:[9,8,9],temperature_2m_min:[1,2,3],weather_code:[0,3,2],precipitation_probability_max:[0,40,10]}};
const sourceA='https://example.test/a.json', sourceB='https://example.test/b.json';
const json = (body, status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
const summary = (value,updated=NOW-HOUR)=>({headline:{value,label:'Available'},updated});
const config = (data=sourceA)=>({name:'Max',updated:42,location:{name:'Seaford',lat:50.773,lon:.101},tiles:[{id:'finance',name:'Finance',icon:'coins',color:'gold',data,url:'https://example.test/finance'}]});
function harness({data=sourceA,cached,online=true,fetcher,settings=config(data),sync=null,weatherCache=null,meta,backups,failKey,seed,extras}={}) {
  const elements=new Map(), get=id=>{if(!elements.has(id))elements.set(id,new Elem());return elements.get(id);};
  const values=seed?new Map(seed):new Map([['myspace.v1',JSON.stringify(settings)]]);
  if(extras)for(const [k,v] of Object.entries(extras))values.set(k,v);
  if(meta)values.set('myspace.syncmeta.v1',JSON.stringify(meta));
  if(backups)values.set('myspace.syncbackups.v1',JSON.stringify(backups));
  if(cached!==undefined) values.set('myspace.sum.v1',JSON.stringify(cached));
  if(sync) values.set('myspace.sync.v1',JSON.stringify(sync));
  if(weatherCache)values.set('myspace.wx.v1',JSON.stringify(weatherCache));
  const reads=[];const localStorage={getItem:k=>{reads.push(k);return values.get(k)??null;},setItem:(k,v)=>{if(k===failKey)throw new Error('quota');values.set(k,String(v));},removeItem:k=>values.delete(k)};
  const navigator={onLine:online}, window={crypto:webcrypto,addEventListener(){}};
  const document={querySelector:get,querySelectorAll:()=>[],createElement:tag=>new Elem(tag),addEventListener(){},documentElement:new Elem('html'),hidden:false};
  const sandbox={Date:FakeDate,Intl,URL,AbortController,crypto:webcrypto,TextEncoder,TextDecoder,btoa,atob,console,document,window,navigator,localStorage,location:{protocol:'https:',origin:'https://example.test',hash:'',pathname:'/dashboard/',search:''},history:{},setTimeout:(fn,ms)=>ms===1500?0:setTimeout(fn,ms),clearTimeout,setInterval:()=>0,fetch:async(url,opts)=>url.includes('open-meteo')?json(weather):fetcher?fetcher(url,opts):json(summary('£720'))};
  vm.createContext(sandbox); loadDashboard(sandbox, expose);
  return {a:sandbox.apiTest,get,values,reads,navigator,settings,settle:()=>new Promise(resolve=>setImmediate(resolve))};
}
const plain=x=>JSON.parse(JSON.stringify(x));
const tile=(id)=>({id,name:id,sub:'',url:'https://example.test/'+id,icon:'grid',color:'gold',data:'',art:'',open:''});
const setup=(name='Max',tiles=[tile('finance')],location={name:'Brighton',lat:50.82,lon:-.14})=>JSON.stringify({app:'myspace',v:1,name,tiles,location});
function preview(h,text){h.get('#sData').value=text;return h.a.previewSetup(text);}
const DASH='myspace.sync.v1',FIN='monthlyPicture.sync',FILM='stubs:cfg';
const dash=JSON.stringify({token:'fake-dashboard-token',gistId:'G',lastSync:NOW});
const fin=JSON.stringify({repo:'owner/finance',token:'fake-fin-token',pass:'saved-finance-pass'});
const film=JSON.stringify({repo:'owner/film',token:'fake-film-token',path:'diary.json',tmdb:'fake-tmdb',omdb:''});
const pass='a unique twelve character phrase';
test('setup exports never include credential records or summary figures',()=>{
  const h=harness({online:false,extras:{[DASH]:dash,[FIN]:fin,[FILM]:film,'myspace.sum.v1':JSON.stringify({value:'£123'})}});
  const o=JSON.parse(h.a.exportText());assert.deepEqual(Object.keys(o).sort(),['app','location','name','tiles','updated','v']);assert.doesNotMatch(h.a.exportText(),/fake-|saved-finance-pass|£123/);
});
test('review is read-only, counts changes, and apply preserves local weather by default',()=>{
  const h=harness({online:false});const before=h.values.get('myspace.v1'),text=setup('New',[tile('film')]);
  assert.deepEqual(plain(preview(h,text)),{adds:1,removes:1,changes:0});assert.equal(h.values.get('myspace.v1'),before);
  assert.equal(h.a.state.name,'Max');assert.ok(h.a.applyReviewedSetup(false));assert.equal(h.a.state.name,'New');assert.equal(h.a.state.location.name,'Seaford');
  assert.equal(h.a.readSetupRecovery()[0].setup.name,'Max');assert.equal(h.a.readSetupRecovery()[0].setup.location.name,'Seaford');
});
test('optional weather restoration and recovery preview restore complete setup safely',()=>{
  const h=harness({online:false});preview(h,setup('New',[tile('film')]));h.a.applyReviewedSetup(true);assert.equal(h.a.state.location.name,'Brighton');
  const b=h.a.readSetupRecovery()[0];preview(h,JSON.stringify({app:'myspace',v:1,...b.setup}));h.a.applyReviewedSetup(true);assert.equal(h.a.state.name,'Max');assert.equal(h.a.state.location.name,'Seaford');assert.ok(h.a.readSetupRecovery().some(x=>x.setup.name==='New'));
});
test('malformed, unsupported, oversized and destructive setup inputs are refused',()=>{
  const h=harness({online:false}),before=h.values.get('myspace.v1');
  for(const bad of ['{','x'.repeat(256001),JSON.stringify({app:'other',v:1,name:'Max',tiles:[]}),JSON.stringify({v:2,name:'Max',tiles:[]}),setup('Max',[tile('x'),tile('x')]),setup('Max',Array.from({length:61},(_,i)=>tile('x'+i))),setup('Max',[tile('x')],{name:'Bad',lat:999,lon:0}),setup('Max',[{...tile('x'),url:'javascript:alert(1)'}])])assert.throws(()=>h.a.previewSetup(bad));
  assert.equal(h.values.get('myspace.v1'),before);
});
test('preview is invalidated if input or current configuration changes',()=>{
  const h=harness({online:false});preview(h,setup('Incoming'));h.get('#sData').value=setup('Different');assert.throws(()=>h.a.applyReviewedSetup(),/changed since review/);
  preview(h,setup('Incoming'));h.a.state.name='Local edit';h.a.save();assert.throws(()=>h.a.applyReviewedSetup(),/changed since review/);assert.equal(h.a.state.name,'Local edit');
});
test('backup or setup write failure leaves current configuration intact',()=>{
  for(const failKey of ['myspace.setupbackups.v1','myspace.v1']){
    const h=harness({online:false,failKey}),before=h.values.get('myspace.v1');preview(h,setup('Incoming'));
    assert.throws(()=>h.a.applyReviewedSetup());assert.equal(h.values.get('myspace.v1'),before);assert.equal(h.a.state.name,'Max');
  }
});
test('full recovery copies are bounded, de-duplicated and excluded from sign-in transfer',()=>{
  const h=harness({online:false});for(let i=0;i<12;i++){h.a.state.name='Copy '+i;h.a.save();h.a.saveSetupRecovery('Manual');}
  h.a.saveSetupRecovery('Manual');assert.equal(h.a.readSetupRecovery().length,10);assert.equal(h.a.readSetupRecovery()[0].setup.name,'Copy 11');assert.ok(h.a.OWN_KEYS.has('myspace.setupbackups.v1'));
});
test('allowlist reads only exact app keys and excludes unrelated browser storage',()=>{
  const h=harness({online:false,extras:{[DASH]:dash,[FIN]:fin,[FILM]:film,'unrelated.auth.token':'unrelated-secret','monthlyPicture.v2.data':'financial-data'}});
  h.reads.length=0;const list=h.a.transferCandidates();assert.deepEqual(plain(list.map(x=>x.key)),[DASH,FIN,FILM]);assert.deepEqual(h.reads,[DASH,FIN,FILM]);
  const f=h.a.filterTransferItems({[DASH]:dash,[FIN]:fin,[FILM]:film,'evil.token':'secret','__proto__':'x','myspace.v1':setup()});
  assert.equal(f.ignored,2);assert.equal(Object.keys(f.items).length,3);assert.doesNotMatch(f.items[FIN],/saved-finance-pass/);
});
test('credential schemas reject malformed records, invalid repo and unexpected token types',()=>{
  const h=harness({online:false});
  for(const [key,value] of [[DASH,'{}'],[DASH,JSON.stringify({token:'x',gistId:'../evil'})],[FIN,JSON.stringify({repo:'bad url',token:'x'})],[FIN,JSON.stringify({repo:'a/b',token:{value:'x'}})],[FILM,JSON.stringify({repo:'a/b',path:'../secret',token:'x'})],['anything',dash]])assert.equal(h.a.approvedCredential(key,value),null);
  assert.ok(h.a.approvedCredential(FILM,JSON.stringify({tmdb:'key'})));
});
test('new encryption round trip uses MS2, random salt and IV, and stripped finance passphrase',async()=>{
  const h=harness({online:false});const raw={[DASH]:dash,[FIN]:fin};
  const [one,two]=await Promise.all([h.a.sealItems(raw,pass),h.a.sealItems(raw,pass)]);assert.match(one,/^MS2\./);assert.notEqual(one,two);assert.doesNotMatch(one,/fake-fin-token/);
  const opened=await h.a.openCode(one,pass);assert.deepEqual(Object.keys(opened.items),[DASH,FIN]);assert.doesNotMatch(opened.items[FIN],/saved-finance-pass/);
  await assert.rejects(h.a.openCode(one,'incorrect password'),/passphrase/);await assert.rejects(h.a.sealItems(raw,'short'),/12/);
});
test('legacy MS1 codes decrypt but only approved credentials survive',async()=>{
  const h=harness({online:false}),salt=webcrypto.getRandomValues(new Uint8Array(16)),iv=webcrypto.getRandomValues(new Uint8Array(12));
  const key=await h.a.deriveKey('old-pass',salt,1),ct=new Uint8Array(await webcrypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify({v:1,items:{[FIN]:fin,'other.token':'secret'}}))));
  const all=new Uint8Array(28+ct.length);all.set(salt);all.set(iv,16);all.set(ct,28);
  const result=await h.a.openCode('MS1.'+h.a.toB64(all),'old-pass');assert.equal(result.ignored,1);assert.deepEqual(Object.keys(result.items),[FIN]);assert.doesNotMatch(result.items[FIN],/saved-finance-pass/);
});
test('oversized or invalid transfer code is rejected before decryption',async()=>{
  const h=harness({online:false});for(const c of ['MS2.'+'x'.repeat(120001),'MS3.abcd','MS2.a!','MS2.aaa'])await assert.rejects(h.a.openCode(c,pass),/format/);
});
test('credential review does not write; explicit selection imports only selected supported records',()=>{
  const h=harness({online:false,extras:{[FIN]:fin,'other.token':'do-not-touch'}}),before=h.values.get(FIN);
  const newFin=JSON.stringify({repo:'owner/new',token:'new-token',pass:'not-transferred'});
  const review=h.a.transferReview({items:{[FIN]:newFin,[FILM]:film,'other.token':'bad'},ignored:0});
  assert.equal(review.ignored,1);assert.equal(h.values.get(FIN),before);assert.equal(h.values.has(FILM),false);
  assert.equal(h.a.commitTransfer(review,[FIN]),1);assert.equal(JSON.parse(h.values.get(FIN)).repo,'owner/new');assert.doesNotMatch(h.values.get(FIN),/not-transferred/);assert.equal(h.values.has(FILM),false);assert.equal(h.values.get('other.token'),'do-not-touch');
});
test('same finance connection is not overwritten, preserving the existing saved passphrase',()=>{
  const h=harness({online:false,extras:{[FIN]:fin}});const review=h.a.transferReview({items:{[FIN]:fin},ignored:0});
  assert.ok(review.rows[0].unchanged);assert.throws(()=>h.a.commitTransfer(review,[FIN]));assert.equal(h.values.get(FIN),fin);
});
test('changed credentials since preview are rejected; partial multi-item storage error rolls back',()=>{
  const h=harness({online:false,extras:{[FIN]:fin}});const review=h.a.transferReview({items:{[FIN]:JSON.stringify({repo:'owner/new',token:'new'}),[FILM]:film},ignored:0});
  h.values.set(FIN,JSON.stringify({repo:'owner/changed',token:'other'}));assert.throws(()=>h.a.commitTransfer(review,[FIN,FILM]),/changed since review/);assert.equal(h.values.has(FILM),false);
  const fail=harness({online:false,extras:{[FIN]:fin},failKey:FILM});const r=fail.a.transferReview({items:{[FIN]:JSON.stringify({repo:'owner/new',token:'new'}),[FILM]:film},ignored:0});
  assert.throws(()=>fail.a.commitTransfer(r,[FIN,FILM]),/previous sign-ins were restored/);assert.equal(fail.values.get(FIN),fin);assert.equal(fail.values.has(FILM),false);
});
test('import MySpace connection resets last-sync timestamp without altering setup or other apps',()=>{
  const h=harness({online:false,extras:{[FIN]:fin}});const before=h.values.get('myspace.v1'),r=h.a.transferReview({items:{[DASH]:dash},ignored:0});
  assert.equal(h.a.commitTransfer(r,[DASH]),1);assert.equal(h.a.sync.gistId,'G');assert.equal(h.a.sync.lastSync,0);assert.equal(h.values.get('myspace.v1'),before);assert.equal(h.values.get(FIN),fin);
});
test('summary publisher will not combine an explicitly supplied partial connection with a different saved connection',async()=>{
  let calls=0;const ctx={window:{},localStorage:{getItem:()=>dash},fetch:async(url,opts)=>{calls++;assert.equal(url,'https://api.github.com/gists/G');assert.equal(opts.headers.Authorization,'Bearer fake-dashboard-token');return {ok:true,status:200};}};
  ctx.window.parent=ctx.window;vm.runInNewContext(fs.readFileSync(path.join(root,'myspace-summary.js'),'utf8'),ctx);
  const p=ctx.window.MySpaceSummary;assert.equal((await p.publish('film',{note:'test'},{token:'foreign-token'})).reason,'incomplete-connection');assert.equal(calls,0);
  assert.equal((await p.publish('film',{note:'test'})).ok,true);assert.equal(calls,1);
});

test('closing settings clears transfer secrets and reviewed setup without applying them',()=>{
  const h=harness({online:false});preview(h,setup('Incoming'));h.get('#xferPass').value='secret';h.get('#xferPassConfirm').value='secret';h.get('#xferIn').value='MS2.some-code';h.get('#xferPass2').value='secret';h.get('#xferOut').value='MS2.some-code';h.get('#sToken').value='token';
  h.get('#setDialog').events.close();
  for(const id of ['#xferPass','#xferPassConfirm','#xferPass2','#xferIn','#xferOut','#sToken'])assert.equal(h.get(id).value,'');
  assert.equal(h.a.pendingSetup,null);assert.equal(h.a.state.name,'Max');
});
test('tampered encrypted code fails authentication',async()=>{
  const h=harness({online:false}),c=await h.a.sealItems({[FIN]:fin},pass),i=Math.floor(c.length/2),changed=c.slice(0,i)+(c[i]==='A'?'B':'A')+c.slice(i+1);
  await assert.rejects(h.a.openCode(changed,pass),/passphrase/);
});
