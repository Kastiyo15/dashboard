// Shared browser double for the Batch 3 tests (copied from the Batch 1A harness, with class tracking).
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const root=path.join(__dirname,'..');const { loadDashboard } = require('./load-dashboard.cjs');
const HOUR = 3600000, NOW = Date.UTC(2026, 11, 21, 12);
class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [NOW])); } static now(){ return NOW; } }
class Elem {
  constructor(tag='div') { this.tagName=tag.toUpperCase(); this.className=''; this.children=[]; this.dataset={}; this.style={}; this.attrs={}; this.events={}; this._text=''; const set=new Set();this.classes=set;this.classList={toggle:(c,on)=>{(on===undefined?!set.has(c):on)?set.add(c):set.delete(c)},add:c=>set.add(c),remove:c=>set.delete(c),contains:c=>set.has(c)};this.hidden=false;this.checked=false; }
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
  removeEventListener(k){ delete this.events[k]; }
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
function harness({expose,data=sourceA,cached,online=true,fetcher,settings=config(data),sync=null,weatherCache=null}={}) {
  const elements=new Map(), get=id=>{if(!elements.has(id))elements.set(id,new Elem());return elements.get(id);};
  const values=new Map([['myspace.v1',JSON.stringify(settings)]]);
  if(cached!==undefined) values.set('myspace.sum.v1',JSON.stringify(cached));
  if(sync) values.set('myspace.sync.v1',JSON.stringify(sync));
  if(weatherCache)values.set('myspace.wx.v1',JSON.stringify(weatherCache));
  const localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
  const navigator={onLine:online}, windowEvents={},window={addEventListener(k,f){windowEvents[k]=f;}};
  const document={querySelector:get,querySelectorAll:()=>[],createElement:tag=>new Elem(tag),addEventListener(){},documentElement:new Elem('html'),hidden:false};
  const sandbox={Date:FakeDate,Intl,URL,TextEncoder,TextDecoder,crypto:globalThis.crypto,AbortController,console,document,window,navigator,localStorage,location:{protocol:'https:',origin:'https://example.test',hash:'',pathname:'/dashboard/',search:''},history:{},setTimeout,clearTimeout,setInterval:()=>0,fetch:async(url,opts)=>url.includes('open-meteo')?json(weather):fetcher?fetcher(url,opts):json(summary('£720'))};
  vm.createContext(sandbox); loadDashboard(sandbox, expose);
  return {a:sandbox.apiTest,app:sandbox.__app,sandbox,windowEvents,get,values,navigator,settings,settle:()=>new Promise(resolve=>setImmediate(resolve))};
}

module.exports={harness,NOW,config,json,plain:x=>JSON.parse(JSON.stringify(x))};
