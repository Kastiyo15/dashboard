const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {harness,NOW,config}=require('./harness-b3.cjs');
const root=path.join(__dirname,'..');
const expose='globalThis.apiTest={begin:__test.beginHandshake,cancel:__test.cancelHandshake,message:__test.onViewerMessage,setFrame(f,t){__test.viewerFrame=f;__test.viewerTile=t;},get session(){return __test.session;}}';
const base='https://example.test/stubs/';
const hnew=(data='')=>harness({online:false,settings:{...config(data),tiles:[{...config(data).tiles[0],id:'film',name:'Film',url:base}]},expose});
const inVm=(h,v)=>vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(v))+')',h.sandbox);
function manifest(id='stubs',widgets=['annual-progress'],protocol=true){return {contractVersion:1,id,name:'Stubs',description:'Film diary',version:'1.0.0',entry:'./',icon:'film',category:'entertainment',capabilities:{embedded:true,viewerProtocol:protocol,offline:true,localWidgets:!!widgets.length},widgets};}
function register(h,id='stubs',b=base,widgets=['annual-progress'],protocol=true){return h.app.registry.register(inVm(h,{id,base:b,manifest:manifest(id,widgets,protocol)}));}
function snap({privacy='private',updatedAt=new Date(NOW).toISOString(),expiresAt=new Date(NOW+3600000).toISOString(),content={headline:{label:'Watched',value:'123'}}}={}){return {contractVersion:1,appId:'stubs',widgetId:'annual-progress',privacy,updatedAt,expiresAt,content};}
const tile=h=>h.app.store.state.tiles[0];
const put=(h,value)=>h.values.set('myspace.shared.widget.v1.stubs.annual-progress',JSON.stringify(value));
test('registry explicit trust, canonical paths, valid manifest ID and conflict rules',async()=>{
 const h=hnew(),r=h.app.registry;
 assert.equal(r.canonicalBase('https://other.test/stubs/'),null);assert.equal(r.canonicalBase('https://example.test/dashboard/'),null);assert.equal(r.canonicalBase(base.slice(0,-1)),base);
 let requested;
 const row=await r.lookup('stubs',base,{fetchJson:async(url,opts)=>{requested={url,...opts};return inVm(h,manifest());}});
 assert.equal(requested.url,base+'app.json');assert.equal(requested.redirect,'error');assert.equal(requested.credentials,'omit');assert.equal(requested.maxBytes,16384);
 await assert.rejects(r.lookup('money-map',base,{fetchJson:async()=>inVm(h,manifest())}),/invalid/);
 assert(r.register(row));assert.equal(r.resolveTile(tile(h)).id,'stubs');assert.equal(tile(h).id,'film');assert.equal(tile(h).name,'Film');
 assert(!register(h,'stubs','https://example.test/new/'));assert(!register(h,'nested',base+'nested/'));
 assert.equal(r.resolveTile({url:base+'not-entry'}),null);assert.equal(r.resolveTile({url:base+'?x=1'}),null);
});
test('local widgets default off and do not touch synced layout or legacy summary cache',()=>{
 const h=hnew('https://example.test/old.json');const r=h.app.registry;assert(register(h));const old=h.values.get('myspace.v1');put(h,snap());
 assert.equal(r.selection(tile(h)),null);assert(!h.app.summaries.liveEl(tile(h)).textContent.includes('123'));
 assert(r.setSelection(tile(h),'annual-progress',false));assert.equal(r.localSnapshot(tile(h)).reason,'private-disabled');
 assert(!h.app.summaries.liveEl(tile(h)).textContent.includes('123'));
 assert(r.setSelection(tile(h),'annual-progress',true));assert.equal(r.localSnapshot(tile(h)).value.content.headline.value,'123');
 assert.match(h.app.summaries.liveEl(tile(h)).textContent,/123.*Local data/);
 assert.equal(h.values.get('myspace.v1'),old);assert(!h.values.get('myspace.sum.v1').includes('123'));
});
test('widget deletion, invalid future snapshot, expiry and URL change fail closed',()=>{
 const h=hnew();assert(register(h));const r=h.app.registry;assert(r.setSelection(tile(h),'annual-progress',true));put(h,snap());
 assert.match(h.app.summaries.liveEl(tile(h)).textContent,/123/);
 h.values.delete('myspace.shared.widget.v1.stubs.annual-progress');assert.match(h.app.summaries.liveEl(tile(h)).textContent,/Waiting for app/);
 put(h,snap({updatedAt:new Date(NOW+3600000).toISOString(),expiresAt:new Date(NOW+7200000).toISOString()}));assert.equal(r.localSnapshot(tile(h)).reason,'invalid');
 put(h,snap({updatedAt:new Date(NOW-7200000).toISOString(),expiresAt:new Date(NOW-3600000).toISOString()}));assert.match(h.app.summaries.liveEl(tile(h)).textContent,/Stale/);
 const changed={...tile(h),url:'https://example.test/stubs/other/'};assert.equal(r.localSnapshot(changed),null);r.pruneSelections([changed]);assert.equal(r.selection(tile(h)),null);
});
test('registration removal keeps layout and clears consent; unsupported storage not overwritten',()=>{
 const h=hnew();assert(register(h));const r=h.app.registry;assert(r.setSelection(tile(h),'annual-progress',true));const before=h.values.get('myspace.v1');assert(r.unregister('stubs'));assert.equal(r.resolveTile(tile(h)),null);assert.equal(h.values.get('myspace.v1'),before);assert(register(h));assert.equal(r.selection(tile(h)),null);
 const raw='{"schemaVersion":2,"data":[]}';h.values.set(r.KEY,raw);assert(!register(h));assert.equal(h.values.get(r.KEY),raw);
});
test('verified handshake accepts only active origin/source/session and declared widget',()=>{
 const h=hnew();assert(register(h));const sent=[],frame={contentWindow:{location:{href:base},postMessage:(m,o)=>sent.push({m,o})}};
 h.a.setFrame(frame,tile(h));h.a.begin(frame);
 assert.equal(sent.length,1);assert.equal(sent[0].o,'https://example.test');
 const id=sent[0].m.sessionId,reply=(type,extra={})=>inVm(h,{contractVersion:1,type:'myspace:'+type,appId:'stubs',sessionId:id,...extra});
 const e=(data,source=frame.contentWindow,origin='https://example.test')=>({data,source,origin});
 h.a.message(e(reply('ready'),{}));assert.equal(h.a.session.ready,false);
 h.a.message(e(reply('ready'),frame.contentWindow,'https://other.test'));assert.equal(h.a.session.ready,false);
 h.a.message(e(reply('ready',{sessionId:'b59ca2b1-1bd7-4b79-85ba-c80948888d43'})));assert.equal(h.a.session.ready,false);
 h.a.message(e(reply('ready')));assert.equal(h.a.session.ready,true);
 let refreshed=0;h.app.summaries.updateLiveTiles=()=>refreshed++;
 h.a.message(e(reply('widget-changed',{widgetId:'undeclared'})));assert.equal(refreshed,0);
 h.a.message(e(reply('widget-changed',{widgetId:'annual-progress'})));assert.equal(refreshed,1);
 frame.contentWindow.location.href='https://example.test/another/';h.a.message(e(reply('widget-changed',{widgetId:'annual-progress'})));assert.equal(refreshed,1);
 h.a.cancel();assert.equal(h.a.session,null);
});
test('generated adapter matches pinned source and required assets are precached',()=>{
 const {spawnSync}=require('node:child_process');const r=spawnSync(process.execPath,['tools/build-core-adapter.cjs','--check'],{cwd:root});assert.equal(r.status,0,r.stderr.toString());
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');for(const f of ['js/core-adapter.js','js/registry.js'])assert(sw.includes("'./"+f+"'"));
});
test('reader will not regress or show inconsistent equal-timestamp local snapshots',()=>{
 const h=hnew();assert(register(h));const r=h.app.registry;assert(r.setSelection(tile(h),'annual-progress',true));put(h,snap());assert(r.localSnapshot(tile(h)).ok);
 put(h,snap({updatedAt:new Date(NOW-1000).toISOString()}));assert.equal(r.localSnapshot(tile(h)).reason,'older-or-conflict');
 put(h,snap({content:{note:'Different'}}));assert.equal(r.localSnapshot(tile(h)).reason,'older-or-conflict');
 h.values.delete('myspace.shared.widget.v1.stubs.annual-progress');assert.equal(r.localSnapshot(tile(h)).reason,'missing');assert.match(h.app.summaries.liveEl(tile(h)).textContent,/Waiting/);
});
test('legacy close only accepts the active frame, verified protocol close requires ready',()=>{
 const h=hnew();let removed=0;const frame={contentWindow:{location:{href:base},postMessage(){}},remove(){removed++;}};
 h.a.setFrame(frame,tile(h));
 h.a.message({origin:'https://example.test',source:{},data:{type:'myspace:close'}});assert.equal(removed,0);
 h.a.message({origin:'https://other.test',source:frame.contentWindow,data:{type:'myspace:close'}});assert.equal(removed,0);
 h.a.message({origin:'https://example.test',source:frame.contentWindow,data:{type:'myspace:close'}});assert.equal(removed,1);
 assert(register(h));h.a.setFrame(frame,tile(h));h.a.begin(frame);const sid=h.a.session.sessionId;
 const msg=type=>({origin:'https://example.test',source:frame.contentWindow,data:inVm(h,{contractVersion:1,type:'myspace:'+type,appId:'stubs',sessionId:sid})});
 h.a.message(msg('close'));assert.equal(removed,1);h.a.message(msg('ready'));h.a.message(msg('close'));assert.equal(removed,2);assert.equal(h.a.session,null);
});
