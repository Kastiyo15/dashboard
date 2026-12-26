// Generated from pinned dashboard-core 1.0.0. Run node tools/build-core-adapter.cjs.
((app)=>{
"use strict";
// Runtime validation for the INF-1 v1 contracts. JSON schemas remain the interchange specification.
const VERSION = '1.0.0';
const CONTRACT_VERSION = 1;
const isId = v => typeof v === 'string' && v.length <= 48 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(v);
const isPlain = v => v !== null && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const text = (v,n) => typeof v === 'string' && v.length > 0 && [...v].length <= n;
const bytes = v => new TextEncoder().encode(v).length;
const finite = v => typeof v === 'number' && Number.isFinite(v);
function shape(o, required, optional=[]) {
  return isPlain(o) && required.every(k => Object.hasOwn(o,k)) && Object.keys(o).every(k => required.includes(k) || optional.includes(k));
}
function dateUtc(v) {
  if(typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(v)) return NaN;
  const n=Date.parse(v);
  // Reject normalized impossible dates (e.g. February 30).
  return Number.isFinite(n) && new Date(n).toISOString().slice(0,19) === v.slice(0,19) ? n : NaN;
}
function parseBounded(raw,max) {
  if(typeof raw!=='string'|| bytes(raw)>max) return {ok:false,reason:'size-or-type'};
  try { return {ok:true,value:JSON.parse(raw)}; } catch { return {ok:false,reason:'invalid-json'}; }
}
function validateManifest(m) {
  if(!shape(m,['contractVersion','id','name','description','version','entry','icon','category','capabilities','widgets'],['accent'])) return false;
  const c=m.capabilities, w=m.widgets;
  return m.contractVersion===1 && isId(m.id) && text(m.name,40) && text(m.description,120)
    && typeof m.version==='string' && /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(m.version)
    && ['./','index.html'].includes(m.entry) && isId(m.icon) && isId(m.category)
    && (!Object.hasOwn(m,'accent') || typeof m.accent==='string' && /^#[0-9a-f]{6}$/i.test(m.accent))
    && shape(c,['embedded','viewerProtocol','offline','localWidgets']) && Object.values(c).every(v=>typeof v==='boolean')
    && (!c.viewerProtocol||c.embedded) && Array.isArray(w) && w.length<=12 && w.every(isId) && new Set(w).size===w.length && c.localWidgets===(w.length>0);
}
function resolveEntry(base,manifest,expectedId) {
  if(!validateManifest(manifest)||manifest.id!==expectedId) return null;
  try {
    const b=new URL(base);
    if(!(b.protocol==='https:' || b.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(b.hostname)) || b.username||b.password||b.search||b.hash||!b.pathname.endsWith('/')) return null;
    const u=new URL(manifest.entry,b);
    return u.origin===b.origin&&u.pathname.startsWith(b.pathname)?u.href:null;
  } catch {return null;}
}
function validateViewerMessage(m) {
  const types={'myspace:init':[],'myspace:ready':[],'myspace:close':[],'myspace:widget-changed':['widgetId'],'myspace:navigate':['routeId']};
  if(!isPlain(m)||typeof m.type!=='string'||!Object.hasOwn(types,m.type)) return false;
  const extra=types[m.type];
  return shape(m,['contractVersion','type','appId','sessionId',...extra]) && m.contractVersion===1 && isId(m.appId)
    && typeof m.sessionId==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(m.sessionId)
    && extra.every(k=>isId(m[k])) && bytes(JSON.stringify(m))<=2048;
}
// Validate the transport context as well as the message. The caller owns session lifecycle.
function checkViewerEvent(event,{origin,source,appId,sessionId,receiver,widgets=[],routes=[]}) {
  if(!source || typeof origin!=='string'|| !origin || origin==='null'||origin==='*'||event.origin!==origin||event.source!==source) return false;
  const m=event.data;
  if(!validateViewerMessage(m)||m.appId!==appId||m.sessionId!==sessionId)return false;
  if(receiver==='hub') return ['myspace:ready','myspace:close'].includes(m.type)||m.type==='myspace:widget-changed'&&widgets.includes(m.widgetId);
  if(receiver==='child') return m.type==='myspace:init'||m.type==='myspace:navigate'&&routes.includes(m.routeId);
  return false;
}


function widgetKey(appId,widgetId) {
  if(!isId(appId)||!isId(widgetId))throw new TypeError('Invalid widget ID');
  return `myspace.shared.widget.v1.${appId}.${widgetId}`;
}
const stat=v=>shape(v,['label','value'])&&text(v.label,40)&&text(v.value,32);
const recent=v=>shape(v,['label','title'],['rating'])&&text(v.label,30)&&text(v.title,60)&&(!Object.hasOwn(v,'rating')||text(v.rating,8));
function validateSnapshot(v,{appId,widgetId,now=Date.now()}={}) {
  if(!shape(v,['contractVersion','appId','widgetId','updatedAt','expiresAt','privacy','content'])||v.contractVersion!==1||!isId(v.appId)||!isId(v.widgetId)||!['public-safe','private'].includes(v.privacy)||appId!==undefined&&v.appId!==appId||widgetId!==undefined&&v.widgetId!==widgetId)return false;
  const u=dateUtc(v.updatedAt),e=dateUtc(v.expiresAt),c=v.content;
  if(!Number.isFinite(u)||!Number.isFinite(e)||u>now+300000||e<=u||!shape(c,[],['headline','progress','stats','trend','recent','note'])||!Object.keys(c).length)return false;
  return Object.entries(c).every(([k,x])=>({
    headline:stat,
    progress:v=>shape(v,['label','percent'])&&text(v.label,40)&&finite(v.percent)&&v.percent>=0&&v.percent<=100,
    stats:v=>Array.isArray(v)&&v.length>=1&&v.length<=3&&v.every(stat),
    trend:v=>Array.isArray(v)&&v.length>=2&&v.length<=60&&v.every(n=>finite(n)&&Math.abs(n)<=1e12),
    recent,
    note:v=>text(v,80)
  })[k](x)) && bytes(JSON.stringify(v))<=8192;
}
function readWidget(storage,appId,widgetId,{enabled=false,allowPrivate=false,now=Date.now()}={}) {
  if(!enabled)return {ok:false,reason:'disabled'};
  try{
    const raw=storage.getItem(widgetKey(appId,widgetId));if(raw===null)return {ok:false,reason:'missing'};
    const r=parseBounded(raw,8192);
    if(!r.ok||!validateSnapshot(r.value,{appId,widgetId,now}))return {ok:false,reason:'invalid'};
    if(r.value.privacy==='private'&&!allowPrivate)return {ok:false,reason:'private-disabled'};
    return {ok:true,value:r.value,stale:dateUtc(r.value.expiresAt)<=now};
  }catch{return {ok:false,reason:'storage-unavailable'};}
}
// Producer instance is bound to declared IDs. Opt-in must be provided explicitly per write.
function createWidgetPublisher({storage,appId,widgetId}) {
  const key=widgetKey(appId,widgetId);
  function remove(){try{storage.removeItem(key);return {ok:true};}catch{return {ok:false,reason:'remove-failed'};}}
  function publish(snapshot,{enabled=false,allowPrivate=false,now=Date.now()}={}){
    if(!enabled || snapshot?.privacy==='private'&&!allowPrivate){const r=remove();return r.ok?{ok:false,reason:'disabled'}:r;}
    if(!validateSnapshot(snapshot,{appId,widgetId,now}))return {ok:false,reason:'invalid'};
    try {
      const raw=JSON.stringify(snapshot),previous=readWidget(storage,appId,widgetId,{enabled:true,allowPrivate:true,now});
      if(previous.ok){
        const old=dateUtc(previous.value.updatedAt),next=dateUtc(snapshot.updatedAt);
        if(next<old||next===old&&JSON.stringify(previous.value)!==raw)return {ok:false,reason:'older-or-conflict'};
        if(next===old)return {ok:true,unchanged:true};
      }
      storage.setItem(key,raw);return {ok:true};
    }catch(e){return {ok:false,reason:e?.name==='QuotaExceededError'?'quota':'write-failed'};}
  }
  return Object.freeze({key,publish,remove});
}

// Shared transport primitives, not a universal sync engine or token manager.
async function fetchJson(url,{timeout=15000,maxBytes=65536,fetcher=globalThis.fetch,signal,...options}={}) {
  const controller=new AbortController();
  const abort=()=>controller.abort(signal?.reason);
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(()=>controller.abort(),timeout);
  try {
    const r=await fetcher(url,{...options,signal:controller.signal});
    if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;e.retryAfter=r.headers?.get('retry-after');throw e;}
    // Limit during reading; do not trust Content-Length alone.
    if(!r.body?.getReader) throw new Error('Streaming response unavailable');
    const reader=r.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0,raw='';
    try {while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw new Error('Response too large');raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}
    catch(e){try {await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
    return JSON.parse(raw);
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
function backoff(attempt,{base=1000,cap=60000,random=Math.random}={}) {
  const exponent=Math.min(30,Math.max(0,Math.trunc(attempt)||0));
  const limit=Math.min(cap,base*2**exponent);
  return Math.round(limit*(0.5+0.5*Math.min(1,Math.max(0,random()))));
}

app.core=Object.freeze({VERSION,isId,validateManifest,resolveEntry,checkViewerEvent,validateViewerMessage,readWidget,widgetKey,fetchJson,parseBounded,dateUtc});
})(globalThis.__myspaceModules);
