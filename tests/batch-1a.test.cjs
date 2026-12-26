// Node-only regression tests. Runs the actual dashboard script with a minimal
// DOM/browser double (no dependencies, real browser, network or personal data).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const { loadDashboard } = require('./load-dashboard.cjs');
const expose = `globalThis.apiTest = { cleanSummary: __test.cleanSummary, storeSum: __test.storeSum, cachedSum: __test.cachedSum, summarySource: __test.summarySource, summaryPresentation: __test.summaryPresentation, persistSums: __test.persistSums, invalidateSum: __test.invalidateSum, renderApps: __test.renderApps, refreshSummaries: __test.refreshSummaries, ingestGist: __test.ingestGist, gistReadFailed: __test.gistReadFailed, liveEl: __test.liveEl, validWeather: __test.validWeather, forecastDate: __test.forecastDate, renderWeather: __test.renderWeather, loadWeather: __test.loadWeather, fetchJson: __test.fetchJson,
    get state() { return __test.state; }, get sums() { return __test.sums; }, setSync(v) { __test.sync = v; }, syncNow: __test.syncNow, sumStatus: __test.sumStatus };`;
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
  set innerHTML(v){this._html=v;if(this.tagName==='TEMPLATE')this.content={firstChild:new Elem('svg')};}
}
const today='2026-12-21';
const weather={timezone:'Europe/London',current:{temperature_2m:8,apparent_temperature:5,weather_code:3,wind_speed_10m:18,is_day:1},daily:{time:['2026-12-20',today,'2026-12-22'],temperature_2m_max:[9,8,9],temperature_2m_min:[1,2,3],weather_code:[0,3,2],precipitation_probability_max:[0,40,10]}};
const sourceA='https://example.test/a.json', sourceB='https://example.test/b.json';
const json = (body, status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
const summary = (value,updated=NOW-HOUR)=>({headline:{value,label:'Available'},updated});
const config = (data=sourceA)=>({name:'Max',updated:42,location:{name:'Seaford',lat:50.773,lon:.101},tiles:[{id:'finance',name:'Finance',icon:'coins',color:'gold',data,url:'https://example.test/finance'}]});
function harness({data=sourceA,cached,online=true,fetcher,settings=config(data),sync=null,weatherCache=null}={}) {
  const elements=new Map(), get=id=>{if(!elements.has(id))elements.set(id,new Elem());return elements.get(id);};
  const values=new Map([['myspace.v1',JSON.stringify(settings)]]);
  if(cached!==undefined) values.set('myspace.sum.v1',JSON.stringify(cached));
  if(sync) values.set('myspace.sync.v1',JSON.stringify(sync));
  if(weatherCache)values.set('myspace.wx.v1',JSON.stringify(weatherCache));
  const localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
  const navigator={onLine:online}, window={addEventListener(){}};
  const document={querySelector:get,querySelectorAll:()=>[],createElement:tag=>new Elem(tag),addEventListener(){},documentElement:new Elem('html'),hidden:false};
  const sandbox={Date:FakeDate,Intl,URL,AbortController,console,document,window,navigator,localStorage,location:{protocol:'https:',origin:'https://example.test',hash:'',pathname:'/dashboard/',search:''},history:{},setTimeout,clearTimeout,setInterval:()=>0,fetch:async(url,opts)=>url.includes('open-meteo')?json(weather):fetcher?fetcher(url,opts):json(summary('£720'))};
  vm.createContext(sandbox); loadDashboard(sandbox, expose);
  return {a:sandbox.apiTest,app:sandbox.__app,get,values,navigator,settings,settle:()=>new Promise(resolve=>setImmediate(resolve))};
}
const entry=(source,value,t=NOW-HOUR,updated=NOW-2*HOUR)=>({source,t,s:summary(value,updated)});
const plain=x=>JSON.parse(JSON.stringify(x));

test('complete startup preserves saved configuration and reads public summary', async()=>{
  const h=harness(); await h.settle();
  assert.deepEqual(JSON.parse(h.values.get('myspace.v1')),h.settings);
  assert.equal(h.a.cachedSum(h.a.state.tiles[0]).s.headline.value,'£720');
  assert.match(h.get('#apps').textContent,/£720/);
});
test('existing sample files normalise and missing percentages do not become zero', async()=>{
  const {a,settle}=harness(); await settle();
  for(const name of ['sample-finance.json','sample-film.json']) assert.ok(a.cleanSummary(JSON.parse(fs.readFileSync(path.join(root,name)))));
  for(const value of [null,undefined,'','  ',false,true,[],{},Infinity,NaN,'NaN','0xFF','0b10']){
    assert.equal(a.cleanSummary({progress:{percent:value}}),null);
  }
  assert.equal(a.cleanSummary({progress:{percent:0}}).progress.percent,0);
  assert.equal(a.cleanSummary({progress:{percent:'124.25'}}).progress.percent,124.25);
});
test('over-budget percentage is preserved, visual fill is clamped',async()=>{
  const {a,settle}=harness();await settle();const t=a.state.tiles[0];
  assert.equal(a.storeSum(t,sourceA,{progress:{label:'Budget used',percent:124.25},updated:NOW}),true);
  const box=a.liveEl(t);assert.match(box.textContent,/124.25%/);assert.equal(box.querySelector('.fill').style.width,'100%');
  a.storeSum(t,sourceA,{progress:{percent:-5},updated:NOW});assert.equal(a.liveEl(t).querySelector('.fill').style.width,'0%');
});
test('older, undated and future responses cannot overwrite verified data',async()=>{
  const {a,settle}=harness();await settle();const t=a.state.tiles[0];const prev=plain(a.cachedSum(t));
  for(const raw of [summary('£1',NOW-2*HOUR),{headline:{value:'£2'}},summary('£3',NOW+HOUR)]){
    assert.equal(a.storeSum(t,sourceA,raw),false);assert.deepEqual(plain(a.cachedSum(t)),prev);assert.equal(a.summaryPresentation(t).kind,'warn');
  }
});
test('offline reload restores source-verified cache, legacy cache is not shown',()=>{
  const good=harness({online:false,cached:{finance:entry(sourceA,'£400')}});
  assert.equal(good.a.cachedSum(good.a.state.tiles[0]).s.headline.value,'£400');
  assert.match(good.get('#apps').textContent,/Offline · Last known data/);
  const legacy=harness({online:false,cached:{finance:{t:NOW,s:summary('£999')}}});
  assert.equal(legacy.a.cachedSum(legacy.a.state.tiles[0]),null);assert.doesNotMatch(legacy.get('#apps').textContent,/£999/);
  assert.match(legacy.get('#apps').textContent,/No cached data/);
  const mismatched=harness({online:false,cached:{finance:entry(sourceB,'£999')}});
  assert.equal(mismatched.a.cachedSum(mismatched.a.state.tiles[0]),null);
});
test('source switches and deleted tiles reject an in-flight response',async()=>{
  let resolveA;
  const h=harness({fetcher:url=>url===sourceA?new Promise(r=>{resolveA=r;}):json(summary('£222',NOW))});
  const {a}=h; const t=a.state.tiles[0]; t.data=sourceB; a.invalidateSum(t.id); a.persistSums(); a.renderApps();
  await a.refreshSummaries();resolveA(json(summary('£999',NOW)));await h.settle();
  assert.equal(a.cachedSum(t).s.headline.value,'£222');
  assert.doesNotMatch(h.get('#apps').textContent,/£999/);
  a.state.tiles.splice(0);a.persistSums();assert.equal(a.storeSum(t,sourceB,summary('£333')),false);
  assert.equal(Object.keys(a.sums).length,0);
});
test('out-of-order concurrent requests cannot replace newer results',async()=>{
  const pending=[];const h=harness({fetcher:()=>new Promise(r=>pending.push(r))});
  const p=h.a.refreshSummaries();assert.equal(pending.length,2);
  pending[1](json(summary('£600',NOW)));await p;pending[0](json(summary('£100',NOW-HOUR)));await h.settle();
  assert.equal(h.a.cachedSum(h.a.state.tiles[0]).s.headline.value,'£600');
});
test('errors and malformed responses preserve last-known figures and label them',async()=>{
  let payload=json(summary('£321',NOW));
  const h=harness({fetcher:()=>payload});await h.settle();const t=h.a.state.tiles[0];
  payload=json({},503);await h.a.refreshSummaries();assert.equal(h.a.cachedSum(t).s.headline.value,'£321');assert.match(h.get('#apps').textContent,/Could not refresh summary · Last known data/);
  payload=json({progress:{percent:null}});await h.a.refreshSummaries();assert.match(h.get('#apps').textContent,/Invalid summary format · Last known data/);
  payload=json(summary('£333',NOW));await h.a.refreshSummaries();assert.match(h.get('#apps').textContent,/Live data/);
});
test('publication age and check age are distinguished; undated summaries do not claim a publish time',async()=>{
  const h=harness({fetcher:()=>json(summary('£321',NOW-25*HOUR))});await h.settle();const t=h.a.state.tiles[0];
  assert.match(h.a.summaryPresentation(t).text,/over 24 hours/);
  assert.match(h.a.summaryPresentation(t,NOW+16*60000).text,/Refresh needed/);
  const noDate=harness({fetcher:()=>json({headline:{label:'Value',value:'£15'}})});await noDate.settle();
  assert.match(noDate.a.summaryPresentation(noDate.a.state.tiles[0]).detail,/Publication time unknown/);
});
test('Gist summaries are bound to the current gist identity and handle missing files',async()=>{
  const h=harness({data:'gist:summary-finance.json',online:false});await h.settle();const t=h.a.state.tiles[0];
  assert.match(h.a.summaryPresentation(t).text,/Connect GitHub/);
  h.a.setSync({gistId:'A',token:'fake'});h.navigator.onLine=true;
  h.a.ingestGist({id:'A',files:{'summary-finance.json':{content:JSON.stringify(summary('£50',NOW))}}},'A');
  assert.equal(h.a.cachedSum(t).s.headline.value,'£50');
  h.a.ingestGist({id:'A',files:{}},'A');assert.match(h.a.summaryPresentation(t).text,/not found/);
  h.a.setSync({gistId:'B',token:'fake'});assert.equal(h.a.cachedSum(t),null);
  h.a.ingestGist({id:'A',files:{'summary-finance.json':{content:JSON.stringify(summary('£60',NOW))}}},'A');assert.equal(h.a.cachedSum(t),null);
  h.a.setSync(null);h.a.persistSums();assert.equal(Object.keys(h.a.sums).length,0);
});
test('GitHub sync reads summaries without changing existing settings or leaking the token to the cache',async()=>{
  const data='gist:summary-finance.json', settings=config(data);
  const h=harness({data,settings,sync:{gistId:'A',token:'test-only-token'},fetcher:(url,opts)=>{
    assert.equal(url,'https://api.github.com/gists/A');assert.equal(opts.headers.Authorization,'Bearer test-only-token');
    return json({id:'A',files:{'myspace.json':{content:JSON.stringify(settings)},'summary-finance.json':{content:JSON.stringify(summary('£88',NOW))}}});
  }});
  await h.settle();assert.equal(h.a.cachedSum(h.a.state.tiles[0]).s.headline.value,'£88');
  assert.deepEqual(JSON.parse(h.values.get('myspace.v1')),settings);assert.doesNotMatch(h.values.get('myspace.sum.v1'),/test-only-token/);
});
test('a disconnected session cannot ingest its late GitHub response',async()=>{
  let release;
  const h=harness({data:'gist:summary-finance.json',sync:{gistId:'A',token:'fake'},fetcher:()=>new Promise(r=>{release=r})});
  h.a.setSync(null);h.a.persistSums();
  release(json({id:'A',files:{'summary-finance.json':{content:JSON.stringify(summary('£88',NOW))}}}));await h.settle();
  assert.equal(h.a.cachedSum(h.a.state.tiles[0]),null);
});
test('stale weather is labelled and yesterday is not rendered as Today',async()=>{
  const h=harness({online:false,weatherCache:{key:'50.773,0.101',t:NOW-HOUR,data:weather}});
  assert.match(h.get('#wxNowBody').textContent,/Offline · Last known weather/);
  const days=h.get('#forecast').querySelectorAll('.daybox');assert.equal(days.length,2);assert.match(days[0].textContent,/Today/);
  assert.equal(h.a.forecastDate({timezone:'Asia/Tokyo'},new Date('2026-12-20T23:30Z')),today);
  assert.equal(h.a.validWeather({...weather,current:{...weather.current,temperature_2m:null}}),false);
  assert.equal(h.a.validWeather({...weather,daily:{...weather.daily,temperature_2m_min:[]}}),false);
});
test('weather cache with a different location is never displayed',()=>{
  const h=harness({online:false,weatherCache:{key:'0,0',t:NOW-HOUR,data:weather}});
  assert.match(h.get('#wxNowBody').textContent,/No cached forecast for this location/);
});
test('fetch timeout is bounded and HTTP status is preserved',async()=>{
  const h=harness({fetcher:(url,opts)=>url.endsWith('timeout')?new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new Error('aborted')))):json({},401)});await h.settle();
  await assert.rejects(h.a.fetchJson('https://example.test/timeout',{},5),/aborted/);
  await assert.rejects(h.a.fetchJson('https://example.test/status'),e=>e.status===401);
});
function worker(scope='https://example.test/dashboard/'){
  const handlers={},deleted=[],added=[],writes=[];
  const shellCache={addAll:async x=>{assert.ok(x.every(r=>r.cache==='reload'));added.push(...x.map(r=>r.url));},match:async()=>null,put:async(req,res)=>writes.push(req.url)};
  const env={URL,Set,Promise,Response,Request:class{constructor(url,options){this.url=url;this.cache=options.cache;}},self:{registration:{scope},location:{origin:'https://example.test'},addEventListener:(k,f)=>handlers[k]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}}},caches:{keys:async()=>['myspace-v5','myspace-v7','myspace-v8','myspace-v9','myspace-v10','myspace-v11','myspace-v12','myspace-v13','myspace-v14','money-map-v4','stubs-v1','myspace-other'],delete:async k=>deleted.push(k),open:async()=>shellCache},fetch:async()=>({ok:true,clone(){return this;}})};
  vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),env);
  return {handlers,deleted,added,writes,env,shellCache};
}
test('service worker only deletes old MySpace caches',async()=>{
  const w=worker(),pending=[];w.handlers.activate({waitUntil:p=>pending.push(p)});await Promise.all(pending);
  assert.deepEqual(w.deleted.sort(),['myspace-v10','myspace-v11','myspace-v12','myspace-v13','myspace-v5','myspace-v7','myspace-v8','myspace-v9']);
  w.handlers.install({waitUntil:p=>pending.push(p)});await Promise.all(pending);assert.ok(w.added.includes('./myspace-summary.js'));
  for(const asset of w.added)if(asset!=='./')assert.ok(fs.existsSync(path.join(root,asset)),asset);
});
test('service worker does not intercept JSON, sibling apps or unrelated root paths',async()=>{
  const w=worker('https://example.test/');let intercepted=0;const event=url=>({request:{url,method:'GET',headers:new Headers()},respondWith:()=>intercepted++,waitUntil(){}});
  for(const url of ['https://example.test/finance/','https://example.test/stubs/index.html','https://example.test/sample-finance.json','https://other.test/index.html'])w.handlers.fetch(event(url));
  assert.equal(intercepted,0);
  const responses=[],pending=[];w.handlers.fetch({request:{url:'https://example.test/index.html',method:'GET',headers:new Headers()},respondWith:p=>responses.push(p),waitUntil:p=>pending.push(p)});
  assert.equal(responses.length,1);await Promise.all([...responses,...pending]);assert.deepEqual(w.writes,[]); // versioned shell is not overwritten by newer files
});
test('service worker serves cached shell when offline and tolerates cache write failure',async()=>{
  const w=worker(),cached={ok:true,body:'offline shell'},res=[],wait=[];
  w.env.fetch=async()=>{throw new Error('offline')};w.shellCache.match=async()=>cached;
  const e={request:{url:'https://example.test/dashboard/index.html',method:'GET',headers:new Headers(),mode:'navigate'},respondWith:p=>res.push(p),waitUntil:p=>wait.push(p)};
  w.handlers.fetch(e);assert.equal(await res[0],cached);await Promise.all(wait);
  w.shellCache.match=async()=>null;w.shellCache.put=async()=>{throw new Error('quota')};
  const network={ok:true,clone(){return this;}};w.env.fetch=async()=>network;w.handlers.fetch(e);assert.equal(await res[1],network);await Promise.all(wait);
});

// Batch 2: module integration, migration and reusable widget contracts.
test('legacy local configuration migrates without a startup write; next edit records schema version', async () => {
  const legacy=config(''); legacy.tiles[0].icon='wallet'; legacy.tiles[0].color='green';
  const h=harness({settings:legacy,online:false}); await h.settle();
  assert.deepEqual(JSON.parse(h.values.get('myspace.v1')),legacy);
  assert.equal(h.app.store.state.tiles[0].art,'contour');
  assert.equal(h.app.store.state.tiles[0].icon,'coins');
  h.app.store.mutateState(s=>{s.name='Updated'});
  const saved=JSON.parse(h.values.get('myspace.v1'));
  assert.equal(saved.schemaVersion,1); assert.equal(saved.name,'Updated');
  assert.deepEqual(saved.location,legacy.location);
  const restarted=harness({settings:saved,online:false});await restarted.settle();
  assert.deepEqual(plain(restarted.app.store.state),plain(h.app.store.state));
});
test('explicit v1 local setup retains tiles, names and device weather location; export remains v1',async()=>{
  const settings={...config(''),schemaVersion:1}; const h=harness({settings,online:false});await h.settle();
  assert.equal(h.app.store.state.name,settings.name);
  assert.deepEqual(plain(h.app.store.state.location),settings.location);
  const exported=JSON.parse(h.app.settings.exportText());
  assert.equal(exported.v,1);assert.equal(exported.app,'myspace');assert.ok(!('schemaVersion' in exported));
  assert.deepEqual(JSON.parse(h.values.get('myspace.v1')),settings);
});
test('unsupported local schema is retained byte-for-byte and blocks edits, replacement and sync',async()=>{
  const settings={...config(''),schemaVersion:99,unknown:'retain me'};let requests=0;
  const h=harness({settings,sync:{token:'test-only-token',gistId:'G',lastSync:0},fetcher:async()=>{requests++;throw Error('unexpected network')}});
  await h.settle();const before=h.values.get('myspace.v1');
  assert.equal(h.app.store.storageOk,false);assert.match(h.get('#footerNote').textContent,/unsupported version/);
  assert.equal(h.app.store.mutateState(s=>{s.name='Bad edit'}),false);
  assert.throws(()=>h.app.store.commitState({...h.app.store.state,name:'Bad replacement'}),/unsupported version/);
  await h.a.syncNow();assert.equal(requests,0);assert.equal(h.values.get('myspace.v1'),before);
});
test('newer schema arriving in another tab cannot be overwritten by a local edit',async()=>{
  const h=harness({settings:config(''),online:false});await h.settle();
  const other=JSON.stringify({...config(''),schemaVersion:2,unknown:'new field'});h.values.set('myspace.v1',other);
  assert.equal(h.app.store.mutateState(s=>{s.name='Bad edit'}),false);
  assert.equal(h.values.get('myspace.v1'),other);assert.match(h.get('#footerNote').textContent,/unsupported version/);
});
test('shared widget status preserves its classes, detail and retry behaviour',async()=>{
  const h=harness({online:false});await h.settle();let attempts=0;
  const node=h.app.widgets.statusElement('wx-msg',{kind:'warn',text:'Offline',detail:'Cached reading',retry:()=>attempts++});
  assert.equal(node.className,'wx-msg warn');assert.match(node.textContent,/OfflineCached readingTry again/);
  assert.equal(node.attrs.role,'status');node.querySelector('button').events.click();assert.equal(attempts,1);
  const quiet=h.app.widgets.statusElement('wx-msg',{text:'Loading',announce:false});assert.equal(quiet.attrs.role,undefined);
});
test('all external dashboard scripts and styles are included in the offline shell',async()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const assets=[...html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map(x=>x[1]).filter(x=>/^(?:js|css)\//.test(x));
  assert.ok(assets.length>=12);assert.equal(new Set(assets).size,assets.length);
  const w=worker(),pending=[];w.handlers.install({waitUntil:p=>pending.push(p)});await Promise.all(pending);
  for(const asset of assets){assert.ok(w.added.includes('./'+asset),asset);assert.ok(fs.existsSync(path.join(root,asset)),asset);}
  for(const asset of assets.filter(x=>x.startsWith('css/'))){
    const css=fs.readFileSync(path.join(root,asset),'utf8');
    for(const [,url] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(fs.existsSync(path.resolve(root,path.dirname(asset),url)),url);
  }
});
