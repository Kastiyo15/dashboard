// Batch 1B: actual modular sync engine, simulated DOM, storage and GitHub API.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const { loadDashboard } = require('./load-dashboard.cjs');
const expose = `globalThis.apiTest = { planSync: __test.planSync, mergeConfigs: __test.mergeConfigs, parseRemote: __test.parseRemote, recordFor: __test.recordFor, snapshot: __test.snapshot, syncNow: __test.syncNow, connectSync: __test.connectSync, disconnectSync: __test.disconnectSync, readMeta: __test.readMeta, readBackups: __test.readBackups, backupConfigs: __test.backupConfigs, restoreSyncBackup: __test.restoreSyncBackup, save: __test.save, applyConfig: __test.applyConfig, schedulePush: __test.schedulePush,
    get state(){return __test.state;}, get choice(){return __test.pendingChoice;}, get busy(){return __test.syncBusy;}, get sync(){return __test.sync;}, get status(){return __test.syncStatus;}, get OWN_KEYS(){return __test.OWN_KEYS;} };`;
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
function harness({data=sourceA,cached,online=true,fetcher,settings=config(data),sync=null,weatherCache=null,meta,backups,failKey,seed}={}) {
  const elements=new Map(), get=id=>{if(!elements.has(id))elements.set(id,new Elem());return elements.get(id);};
  const values=seed?new Map(seed):new Map([['myspace.v1',JSON.stringify(settings)]]);
  if(meta)values.set('myspace.syncmeta.v1',JSON.stringify(meta));
  if(backups)values.set('myspace.syncbackups.v1',JSON.stringify(backups));
  if(cached!==undefined) values.set('myspace.sum.v1',JSON.stringify(cached));
  if(sync) values.set('myspace.sync.v1',JSON.stringify(sync));
  if(weatherCache)values.set('myspace.wx.v1',JSON.stringify(weatherCache));
  const localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>{if(k===failKey)throw new Error('quota');values.set(k,String(v));},removeItem:k=>values.delete(k)};
  const navigator={onLine:online}, window={addEventListener(){}};
  const document={querySelector:get,querySelectorAll:()=>[],createElement:tag=>new Elem(tag),addEventListener(){},documentElement:new Elem('html'),hidden:false};
  const sandbox={Date:FakeDate,Intl,URL,AbortController,console,document,window,navigator,localStorage,location:{protocol:'https:',origin:'https://example.test',hash:'',pathname:'/dashboard/',search:''},history:{},setTimeout:(fn,ms)=>ms===1500?0:setTimeout(fn,ms),clearTimeout,setInterval:()=>0,fetch:async(url,opts)=>url.includes('open-meteo')?json(weather):fetcher?fetcher(url,opts):json(summary('£720'))};
  vm.createContext(sandbox); loadDashboard(sandbox, expose);
  return {a:sandbox.apiTest,get,values,navigator,settings,settle:()=>new Promise(resolve=>setImmediate(resolve))};
}
const plain=x=>JSON.parse(JSON.stringify(x));
const tile=(id,params={})=>({id,name:id,sub:'',url:'https://example.test/'+id,icon:'grid',color:'gold',data:'',art:'',open:'',...params});
const conf=(name='Max',tiles=[tile('finance'),tile('film')])=>({name,tiles});
const rec=(config,revision='base',ancestors=[],updated=NOW-HOUR)=>({config:plain(config),revision,ancestors,updated});
const configState=(c,updated=NOW-1)=>({...plain(c),updated,location:{name:'Seaford',lat:50.773,lon:.101}});
const body=r=>({app:'myspace',v:1,updated:r.updated,...plain(r.config),revision:r.revision,ancestors:r.ancestors});
const G='G', connection={token:'test-token',gistId:G,lastSync:NOW-100};
const meta=(...history)=>({gistId:G,history,pending:null});
const names=c=>c.tiles.map(t=>t.name);
const getTile=(c,id)=>c.tiles.find(t=>t.id===id);
function server(initial) {
  const srv={payload:body(initial),gets:0,patches:0,posted:[],summary:{content:JSON.stringify({headline:{value:'£100'}})},getHook:null,patchHook:null};
  srv.gist=()=>({id:G,files:{'myspace.json':{content:JSON.stringify(srv.payload)},'summary-finance.json':srv.summary}});
  srv.fetcher=async(url,opts)=>{
    if(!url.includes('api.github.com'))return json(summary('£720'));
    assert.equal(opts.headers.Authorization,'Bearer test-token');
    if(url.endsWith('/gists/G')&&opts.method==='GET'){
      srv.gets++;if(srv.getHook){const reply=await srv.getHook(srv.gets);if(reply)return reply;}
      return json(srv.gist());
    }
    if(url.endsWith('/gists/G')&&opts.method==='PATCH'){
      srv.patches++;const b=JSON.parse(opts.body);
      assert.deepEqual(Object.keys(b.files),['myspace.json']);
      const sent=JSON.parse(b.files['myspace.json'].content);
      srv.posted.push(sent);
      if(srv.patchHook){const reply=await srv.patchHook(sent,srv.patches);if(reply)return reply;}
      srv.payload=sent;return json(srv.gist());
    }
    throw Error('Unexpected API request '+url);
  };
  return srv;
}
const settle=async h=>{for(let i=0;i<20;i++){await h.settle();if(!h.a.busy)return;}throw Error('Sync did not settle');};
async function synced(srv,local,history=[],opts={}){
  const h=harness({settings:configState(local),sync:connection,meta:meta(...history),fetcher:srv.fetcher,...opts});
  await settle(h);return h;
}
const localEdit=(h,fn)=>{fn(h.a.state);h.a.save();};

test('independent field edits merge against shared base, not timestamps',async()=>{
  const base=conf(), r=conf();r.tiles[0].url='https://example.test/new-url';
  const l=conf('Maximilian');l.tiles[1].color='blue';
  const srv=server(rec(r,'remote',['base'],NOW+99999999));const h=await synced(srv,l,[rec(base)]);
  assert.equal(srv.patches,1);assert.equal(srv.payload.name,'Maximilian');
  assert.equal(getTile(srv.payload,'finance').url,'https://example.test/new-url');
  assert.equal(getTile(srv.payload,'film').color,'blue');assert.equal(h.a.state.location.name,'Seaford');
  assert.equal(srv.summary.content,JSON.stringify({headline:{value:'£100'}}));
  assert.equal(h.a.readMeta(G).history[0].revision,srv.payload.revision);
  assert.ok(h.a.readBackups().length>=2);
});
test('simultaneous app additions and a nonconflicting deletion are retained',()=>{
  const h=harness({online:false}), base=conf();
  const l=conf('Max',[tile('finance'),tile('local')]);const r=conf('Max',[tile('finance'),tile('film'),tile('remote')]);
  const m=h.a.mergeConfigs(base,l,r);assert.equal(m.conflicts.length,0);
  assert.deepEqual([...m.config.tiles.map(t=>t.id)].sort(),['finance','local','remote']);
});
test('divergent edits pause sync; chosen side affects only conflicting fields',async()=>{
  const b=conf(),l=conf('Local'),r=conf('Remote');l.tiles[0].color='blue';r.tiles[1].sub='New description';
  const srv=server(rec(r,'remote',['base']));const h=await synced(srv,l,[rec(b)]);
  assert.equal(srv.patches,0);assert.ok(h.a.choice);assert.match(h.get('#conflictList').textContent,/Dashboard name/);
  await h.a.syncNow();assert.equal(srv.patches,0);assert.equal(h.a.state.name,'Local');
  await h.a.syncNow('remote');
  assert.equal(srv.patches,1);assert.equal(srv.payload.name,'Remote');
  assert.equal(getTile(srv.payload,'finance').color,'blue');assert.equal(getTile(srv.payload,'film').sub,'New description');
  assert.equal(h.a.choice,null);
});
test('delete versus edit is an explicit conflict and both versions can be selected',()=>{
  const h=harness({online:false}), b=conf(), l=conf('Max',[tile('film')]), r=conf();r.tiles[0].sub='Updated description';
  const left=h.a.mergeConfigs(b,l,r,'local'),right=h.a.mergeConfigs(b,l,r,'remote');
  assert.match(left.conflicts.join(' '),/deletion vs edit/);assert.ok(!getTile(left.config,'finance'));assert.equal(getTile(right.config,'finance').sub,'Updated description');
});
test('one-device reorder is preserved and incompatible simultaneous moves conflict',()=>{
  const h=harness({online:false}),b=conf('Max',[tile('a'),tile('b'),tile('c')]);
  const l=conf('Max',[tile('b'),tile('a'),tile('c')]);const r=conf('Max',[tile('a'),tile('b'),tile('c'),tile('d')]);
  assert.deepEqual(plain(names(h.a.mergeConfigs(b,l,r).config)),['b','a','c','d']);
  const other=conf('Max',[tile('a'),tile('c'),tile('b')]);
  assert.ok(h.a.mergeConfigs(b,l,other).conflicts.includes('App order'));
  assert.deepEqual(plain(names(h.a.mergeConfigs(b,l,other,'remote').config)),['a','c','b']);
});
test('first upgrade with different setups and no shared baseline requires a whole-setup choice',async()=>{
  const srv=server(rec(conf('Remote'),'remote',[],NOW+HOUR));const h=await synced(srv,conf('Local'));
  assert.equal(h.a.choice.mode,'whole');assert.equal(srv.patches,0);
  await h.a.syncNow('remote');assert.equal(h.a.state.name,'Remote');assert.equal(srv.patches,0);
  assert.ok(h.a.readBackups().some(b=>b.config.name==='Local'));
});
test('pristine device safely downloads initial remote setup; identical legacy setups seed baseline',async()=>{
  const srv=server(rec(conf('Remote'),'remote'));const settings={name:'Max',updated:0,location:{name:'Brighton',lat:50.82,lon:-.14},tiles:[{id:'finance',name:'Finance tracker',sub:'Monthly overview',url:'',icon:'coins',color:'gold',data:'',art:'contour',open:''},{id:'film',name:'TV & Film',sub:'Reviews and watchlist',url:'',icon:'film',color:'gold',data:'',art:'cinema',open:''}]};
  const h=await synced(srv,conf(),[],{settings});assert.equal(h.a.state.name,'Remote');assert.equal(h.a.state.location.name,'Brighton');assert.equal(srv.patches,0);
  const legacy=server(rec(conf()));delete legacy.payload.revision;delete legacy.payload.ancestors;
  const sameH=await synced(legacy,conf());assert.match(sameH.a.readMeta(G).history[0].revision,/^legacy-/);assert.equal(legacy.patches,0);
});
test('invalid, truncated, over-capacity and unsupported remote configurations cannot be overwritten',async()=>{
  for(const invalid of [{app:'myspace',v:2,...conf()},{app:'myspace',v:1,name:'Max',tiles:[tile('a'),tile('a')]},{app:'myspace',v:1,name:'Max',tiles:Array.from({length:61},(_,i)=>tile('x'+i))}]){
    const srv=server(rec(conf()));srv.payload=invalid;const h=await synced(srv,conf('My local'));assert.equal(srv.patches,0);assert.equal(h.a.state.name,'My local');assert.match(h.a.status.text,/missing, truncated or invalid/);
  }
  const srv=server(rec(conf()));srv.getHook=()=>json({id:G,files:{'myspace.json':{content:'{}',truncated:true}}});const h=await synced(srv,conf('My local'));assert.equal(srv.patches,0);assert.match(h.a.status.text,/invalid/);
});
test('offline edits remain queued and merge after reconnect',async()=>{
  const b=conf(),r=conf();r.tiles[1].sub='Remote edit';const srv=server(rec(r,'remote',['base']));
  const h=await synced(srv,b,[rec(b)],{online:false});localEdit(h,s=>{s.tiles[0].color='blue';});
  assert.equal(srv.gets,0);assert.match(h.a.status.text,/Offline/);h.navigator.onLine=true;await h.a.syncNow();
  assert.equal(srv.patches,1);assert.equal(getTile(srv.payload,'finance').color,'blue');assert.equal(getTile(srv.payload,'film').sub,'Remote edit');
});
test('preflight re-read stops an upload if another writer changed the gist',async()=>{
  const b=conf(),l=conf('Local'),r=conf();r.tiles[1].color='rose';const srv=server(rec(b));
  srv.getHook=n=>{if(n===2)srv.payload=body(rec(r,'other',['base']));};
  const h=await synced(srv,l,[rec(b)]);assert.equal(srv.patches,0);
  await h.a.syncNow();assert.equal(srv.patches,1);assert.equal(srv.payload.name,'Local');assert.equal(getTile(srv.payload,'film').color,'rose');
});
test('lost PATCH response is reconciled from persisted pending revision on restart',async()=>{
  const b=conf(),l=conf('Local');const srv=server(rec(b));srv.patchHook=sent=>{srv.payload=sent;throw Error('Request failed after writing');};
  const h=await synced(srv,l,[rec(b)]);assert.equal(srv.patches,1);assert.ok(h.a.readMeta(G).pending);
  assert.match(h.a.status.text,/could not be verified/i);srv.patchHook=null;
  const h2=harness({seed:h.values,fetcher:srv.fetcher});await settle(h2);
  assert.equal(srv.patches,1);assert.equal(h2.a.readMeta(G).pending,null);assert.equal(h2.a.state.name,'Local');assert.match(h2.a.status.text,/Synced/);
});
test('edits made while PATCH is in flight survive and are uploaded on the following pass',async()=>{
  const b=conf(),l=conf('Local');const srv=server(rec(b));let release,first=true;
  srv.patchHook=sent=>{srv.payload=sent;if(first){first=false;return new Promise(r=>{release=r;});}};
  const h=harness({settings:configState(l),sync:connection,meta:meta(rec(b)),fetcher:srv.fetcher});
  for(let i=0;i<10&&!release;i++)await h.settle();assert.ok(release);
  localEdit(h,s=>{s.tiles[1].color='violet';});release(json(srv.gist()));await settle(h);
  assert.equal(h.a.state.tiles[1].color,'violet');assert.match(h.a.status.text,/waiting to sync/);
  srv.patchHook=null;await h.a.syncNow();assert.equal(srv.patches,2);assert.equal(getTile(srv.payload,'film').color,'violet');
});
test('a concurrent write after verification merges from retained common ancestor',async()=>{
  const b=conf(),l=conf('Local'),r=conf();r.tiles[1].color='rose';const srv=server(rec(b));
  const h=await synced(srv,l,[rec(b)]);const localRevision=srv.payload.revision;assert.equal(srv.patches,1);
  srv.payload=body(rec(r,'parallel',['base']));await h.a.syncNow();
  assert.equal(srv.patches,2);assert.equal(srv.payload.name,'Local');assert.equal(getTile(srv.payload,'film').color,'rose');
  assert.ok(srv.payload.ancestors.includes(localRevision));assert.ok(srv.payload.ancestors.includes('parallel'));
});
test('a stale conflict decision is never applied against a changed remote snapshot',async()=>{
  const b=conf(),l=conf('Local'),r=conf('Remote');const srv=server(rec(r,'r1',['base']));const h=await synced(srv,l,[rec(b)]);
  assert.ok(h.a.choice);srv.payload=body(rec(conf('Remote changed'),'r2',['r1','base']));
  await h.a.syncNow('local');assert.equal(srv.patches,0);assert.ok(h.a.choice);assert.equal(h.a.choice.remote.config.name,'Remote changed');
  await h.a.syncNow('local');assert.equal(srv.patches,1);assert.equal(srv.payload.name,'Local');
});
test('a stale conflict decision also requires re-review after local edits',async()=>{
  const b=conf(),l=conf('Local'),r=conf('Remote');const srv=server(rec(r,'r1',['base']));const h=await synced(srv,l,[rec(b)]);
  localEdit(h,s=>{s.name='Local changed';});await h.a.syncNow('remote');
  assert.equal(srv.patches,0);assert.equal(h.a.state.name,'Local changed');assert.equal(h.a.choice.local.name,'Local changed');
});
test('disconnecting during a read prevents late adoption or upload',async()=>{
  const srv=server(rec(conf('Remote'),'remote',['base']));let release;
  srv.getHook=()=>new Promise(r=>{release=r;});
  const h=harness({settings:configState(conf()),sync:connection,meta:meta(rec(conf())),fetcher:srv.fetcher});
  for(let i=0;i<10&&!release;i++)await h.settle();assert.ok(release);h.a.disconnectSync();
  release(json(srv.gist()));await settle(h);assert.equal(h.a.state.name,'Max');assert.equal(srv.patches,0);assert.equal(h.a.sync,null);
});
test('failure to store recovery copies blocks outgoing writes and incoming replacement',async()=>{
  const b=conf(),l=conf('Local');const srv=server(rec(b));const h=await synced(srv,l,[rec(b)],{failKey:'myspace.syncbackups.v1'});
  assert.equal(srv.patches,0);assert.equal(h.a.state.name,'Local');assert.match(h.a.status.text,/recovery data/);
  const r=server(rec(conf('Remote'),'remote',['base']));const incoming=await synced(r,b,[rec(b)],{failKey:'myspace.syncbackups.v1'});
  assert.equal(incoming.a.state.name,'Max');assert.equal(r.patches,0);
});
test('recovery history restores configuration, retains current weather location and protects against transfer',async()=>{
  const h=harness({settings:configState(conf('Current')),online:false});
  h.a.backupConfigs({config:conf('Previous'),reason:'Test copy'});const backup=h.a.readBackups()[0];
  assert.ok(h.a.restoreSyncBackup(backup.id));assert.equal(h.a.state.name,'Previous');assert.equal(h.a.state.location.name,'Seaford');
  assert.ok(h.a.readBackups().some(x=>x.config.name==='Current'));assert.ok(h.a.OWN_KEYS.has('myspace.syncmeta.v1'));assert.ok(h.a.OWN_KEYS.has('myspace.syncbackups.v1'));
  assert.doesNotMatch(h.values.get('myspace.syncbackups.v1'),/test-token|gistId/);
});
test('recovery list retains both most recent snapshots even at its 10-copy cap',()=>{
  const h=harness({online:false});for(let i=0;i<10;i++)h.a.backupConfigs({config:conf('Copy '+i),reason:'Test'});
  h.a.backupConfigs({config:conf('Copy 0'),reason:'Local before sync'},{config:conf('New remote'),reason:'Remote before sync'});
  const b=h.a.readBackups();assert.equal(b.length,10);assert.ok(b.some(x=>x.config.name==='Copy 0'));assert.ok(b.some(x=>x.config.name==='New remote'));
});
test('same revision with changed content pauses, and older known revision is not automatically reapplied',()=>{
  const h=harness({online:false}),b=rec(conf(),'base'),latest=rec(conf('Latest'),'latest',['base']);
  const collision=h.a.planSync(conf('Latest'),rec(conf('Edited manually'),'latest',['base']),[latest,b],false);assert.equal(collision.mode,'whole');
  const older=h.a.planSync(conf('Latest'),b,[latest,b],false);assert.equal(older.mode,'whole');
});
test('merged capacity overflow asks for explicit complete-setup choice',()=>{
  const h=harness({online:false}),b=conf('Max',[]),l=conf('Max',Array.from({length:35},(_,i)=>tile('l'+i))),r=conf('Max',Array.from({length:35},(_,i)=>tile('r'+i)));
  const p=h.a.planSync(l,rec(r,'remote',['base']),[rec(b)],false);assert.equal(p.mode,'whole');assert.match(p.conflicts[0],/60-app/);
});
test('an open tile-edit dialog defers setup changes until the draft is closed',async()=>{
  const b=conf(),srv=server(rec(conf('Remote'),'remote',['base']));const h=harness({settings:configState(b),sync:connection,meta:meta(rec(b)),fetcher:srv.fetcher,online:false});
  h.get('#tileDialog').open=true;h.navigator.onLine=true;await h.a.syncNow();assert.equal(h.a.state.name,'Max');
  h.get('#tileDialog').open=false;await h.a.syncNow();assert.equal(h.a.state.name,'Remote');
});
test('duplicate matching gists block setup connection rather than guessing',async()=>{
  let posts=0;const h=harness({settings:configState(conf()),fetcher:(url,opts)=>{if(opts.method==='POST')posts++;return json([{id:'G',description:'MySpace dashboard sync',files:{'myspace.json':{}}},{id:'H',description:'MySpace dashboard sync',files:{'myspace.json':{}}}]);}});
  await h.a.connectSync('test-token');assert.equal(posts,0);assert.equal(h.a.sync,null);assert.match(h.a.status.text,/More than one/);
});
test('remote divergence during the post-write verification keeps intent and reconciles next time',async()=>{
  const b=conf(),l=conf('Local'),r=conf();r.tiles[1].sub='Parallel edit';const srv=server(rec(b));
  srv.patchHook=()=>{srv.payload=body(rec(r,'parallel',['base']));return json(srv.gist());};
  const h=await synced(srv,l,[rec(b)]);assert.equal(srv.patches,1);assert.equal(h.a.state.name,'Local');
  assert.ok(h.a.readMeta(G).pending);srv.patchHook=null;await h.a.syncNow();
  assert.equal(srv.patches,2);assert.equal(srv.payload.name,'Local');assert.equal(getTile(srv.payload,'film').sub,'Parallel edit');
});
test('new connection creates a private/unlisted gist with a revision then verifies it',async()=>{
  let created=null,posts=0;
  const h=harness({settings:configState(conf('Local')),fetcher:async(url,opts)=>{
    if(url.includes('/gists?'))return json([]);
    if(opts.method==='POST'){posts++;const b=JSON.parse(opts.body);assert.equal(b.public,false);created=JSON.parse(b.files['myspace.json'].content);return json({id:G,files:{'myspace.json':{content:JSON.stringify(created)}}});}
    assert.equal(opts.method,'GET');return json({id:G,files:{'myspace.json':{content:JSON.stringify(created)}}});
  }});
  await h.a.connectSync('test-token');assert.equal(posts,1);assert.equal(h.a.sync.gistId,G);
  assert.equal(h.a.readMeta(G).history[0].revision,created.revision);assert.match(h.a.status.text,/Synced/);
});
test('same-browser persisted changes are picked up before a sync write',async()=>{
  const b=conf(),srv=server(rec(b));const h=await synced(srv,b,[rec(b)]);
  const other=configState(conf('Another tab'));h.values.set('myspace.v1',JSON.stringify(other));
  await h.a.syncNow();assert.equal(srv.payload.name,'Another tab');assert.equal(h.a.state.name,'Another tab');
});
test('malformed existing fields are not silently normalised into destructive edits',async()=>{
  const b=conf(),bad=conf();bad.tiles[0].url='javascript:bad';const srv=server(rec(bad,'bad',['base']));
  const h=await synced(srv,b,[rec(b)]);assert.equal(srv.patches,0);assert.equal(getTile(h.a.state,'finance').url,'https://example.test/finance');assert.match(h.a.status.text,/invalid/);
});
test('rate-limited GitHub requests enter a cooldown rather than retrying in a loop',async()=>{
  const srv=server(rec(conf()));srv.getHook=()=>json({},429);const h=await synced(srv,conf(),[rec(conf())]);
  assert.equal(srv.gets,1);assert.match(h.a.status.text,/retry after/);await h.a.syncNow();assert.equal(srv.gets,1);assert.equal(srv.patches,0);
});
test('conflict comparison describes changed web addresses without revealing URL parameters',async()=>{
  const b=conf(),l=conf(),r=conf();l.tiles[0].url='https://example.test/local?token=local-secret';r.tiles[0].url='https://example.test/remote?token=remote-secret';
  const srv=server(rec(r,'remote',['base'])),h=await synced(srv,l,[rec(b)]);
  const shown=h.get('#conflictList').textContent;assert.match(shown,/parameters hidden/);assert.doesNotMatch(shown,/local-secret|remote-secret/);
});
