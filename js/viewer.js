((app) => {
'use strict';

/* ================= in-dashboard app viewer ================= */
// Apps open in a full-screen layer over the dashboard, with a bar to get back. Works the same in the phone app,
// the desktop app and the .exe. GitHub Pages only lets a page be framed by the same address (YOURNAME.github.io),
// so "automatic" uses the viewer for apps on the dashboard's own address and a new tab for everything else.
const viewerEl = app.helpers.$('#viewer');
let viewerTile = null, viewerFrame = null, viewerTimer = null, viewerTrigger = null;
let session=null, handshakeTimer=null, safeObserver=null;
function cancelHandshake(){clearTimeout(handshakeTimer);handshakeTimer=null;session=null;if(safeObserver){safeObserver.disconnect();safeObserver=null;}}
function frameLocation(frame){
  try{return new URL(frame.contentWindow.location.href);}catch{return null;}
}
function frameInApp(frame,registration){
  const u=frameLocation(frame);
  return !!(u&&registration&&u.origin===location.origin&&u.pathname.startsWith(new URL(registration.base).pathname));
}
function beginHandshake(frame){
  cancelHandshake();
  const registered=app.registry.resolveTile(viewerTile);
  if(!registered?.manifest.capabilities.viewerProtocol||!frameInApp(frame,registered)||!globalThis.crypto?.randomUUID){
    try{trimSafeArea(frame);}catch{}return;
  }
  const token=crypto.randomUUID();
  session={frame,registered,sessionId:token,ready:false};
  let attempts=0;
  function attempt(){
    if(!session||session.sessionId!==token||session.ready||viewerFrame!==frame||!frameInApp(frame,registered))return;
    if(attempts>=3){session=null;try{trimSafeArea(frame);}catch{}return;}
    attempts++;
    try{frame.contentWindow.postMessage({contractVersion:1,type:'myspace:init',appId:registered.id,sessionId:token},location.origin);}catch{}
    handshakeTimer=setTimeout(attempt,450);
  }
  attempt();
}
function onViewerMessage(e){
  if(!viewerTile||!viewerFrame||e.origin!==location.origin||e.source!==viewerFrame.contentWindow)return;
  const registered=app.registry.resolveTile(viewerTile);
  // A registered protocol app must finish its handshake; legacy close is allowed
  // only from the current same-origin manual/non-protocol frame.
  if(!registered?.manifest.capabilities.viewerProtocol&&e.data?.type==='myspace:close'&&e.data.contractVersion===undefined){
    const u=frameLocation(viewerFrame);let expected;try{expected=new URL(viewerTile.url);}catch{return;}if(u&&u.origin===location.origin&&expected.origin===location.origin)closeViewer(false);return;
  }
  if(!session||session.frame!==viewerFrame||!registered||registered.id!==session.registered.id||registered.base!==session.registered.base||!frameInApp(viewerFrame,registered))return;
  if(!app.core.checkViewerEvent(e,{origin:location.origin,source:viewerFrame.contentWindow,appId:registered.id,sessionId:session.sessionId,receiver:'hub',widgets:registered.manifest.widgets}))return;
  if(e.data.type==='myspace:ready'){session.ready=true;clearTimeout(handshakeTimer);handshakeTimer=null;return;}
  if(!session.ready)return;
  if(e.data.type==='myspace:close')closeViewer(false);
  if(e.data.type==='myspace:widget-changed')app.summaries.updateLiveTiles();
}
function opensInside(t) {
  if (!t.url) return false;
  const registered=app.registry.resolveTile(t);if(registered&&!registered.manifest.capabilities.embedded)return false;
  if (t.open === 'inside') return true;
  if (t.open === 'tab') return false;
  try { return /^https?:$/.test(location.protocol) && new URL(t.url).origin === location.origin; } catch (e) { return false; }
}
function attachLaunch(a, t) {
  a.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // keep "open in new tab" shortcuts working
    if (opensInside(t)) { e.preventDefault(); openViewer(t,a); }
  });
}
// The viewer already keeps the app clear of the notch and the home bar, but browsers still report the phone's full
// safe-area sizes inside the frame, so an app that pads for them would pad twice. For apps on our own address we can
// read their styles, so we override just those safe-area values with 0. (Other addresses can't be read, and don't need it.)
const HAS_ENV = /safe-area-inset/i, ENV_RE = /env\(\s*safe-area-inset-(?:top|right|bottom|left)\s*(?:,[^)]*)?\)/gi;
const zeroEnv = t => t.replace(ENV_RE, '0px');
function safeAreaOverrides(rules) {
  let out = '';
  for (const r of rules) {
    if (r.type === 1) { // a normal style rule
      const decls = r.style.cssText.split(/;(?![^(]*\))/).map(d => d.trim()).filter(d => HAS_ENV.test(d));
      if (decls.length) out += r.selectorText + '{' + decls.map(d => zeroEnv(d).replace(/\s*!important\s*$/i, '') + ' !important').join(';') + '}';
    } else if ((r.type === 4 || r.type === 12) && r.cssRules) { // @media / @supports
      const inner = safeAreaOverrides(r.cssRules);
      if (inner) out += (r.type === 4 ? '@media ' + r.media.mediaText : '@supports ' + r.conditionText) + '{' + inner + '}';
    }
  }
  return out;
}
function trimSafeArea(frame) {
  let doc; try { doc = frame.contentDocument; } catch (e) { return; }
  if (!doc || !doc.documentElement || doc.querySelector('meta[name="myspace-safe-area"][content="keep"]')) return;
  const apply = () => {
    let css = '';
    for (const sheet of doc.styleSheets) {
      if (sheet.ownerNode && sheet.ownerNode.id === 'myspace-nosafe') continue;
      try { css += safeAreaOverrides(sheet.cssRules); } catch (e) { /* a sheet from another address can't be read */ }
    }
    doc.querySelectorAll('[style*="safe-area"]').forEach(n => n.setAttribute('style', zeroEnv(n.getAttribute('style'))));
    let tag = doc.getElementById('myspace-nosafe');
    if (!css) { if (tag) tag.remove(); return; }
    if (!tag) { tag = doc.createElement('style'); tag.id = 'myspace-nosafe'; (doc.head || doc.documentElement).append(tag); }
    if (tag.textContent !== css) tag.textContent = css;
  };
  apply();
  // apps that add styles later (after load) get trimmed too
  try {
    let t; const Obs = frame.contentWindow.MutationObserver;
    safeObserver=new Obs(muts => { if (muts.some(m => [...m.addedNodes].some(n => /^(STYLE|LINK)$/.test(n.nodeName) && n.id !== 'myspace-nosafe'))) { clearTimeout(t); t = setTimeout(()=>{if(viewerFrame===frame&&frame.contentDocument===doc)apply();},120); } });
    safeObserver.observe(doc.documentElement, { childList: true, subtree: true });
  } catch (e) {}
}
function armSlowHint() { clearTimeout(viewerTimer); viewerTimer = setTimeout(() => { if (!app.helpers.$('#vLoading').hidden) app.helpers.$('#vSlow').hidden = false; }, 7000); }
function removeFrame() { cancelHandshake(); clearTimeout(viewerTimer); if (viewerFrame) { viewerFrame.remove(); viewerFrame = null; } }
function openViewer(t,trigger=null) {
  if (viewerTile) removeFrame();
  viewerTile = t; viewerTrigger=trigger;
  app.helpers.$('#vName').textContent = t.name;
  const vi = app.helpers.$('#vIcon'); vi.replaceChildren(app.icons.iconEl(t.icon)); vi.style.color = app.icons.COLORS[t.color][1];
  app.helpers.$('#vOpen').href = t.url; app.helpers.$('#vSlowOpen').href = t.url;
  app.helpers.$('#vLoading').hidden = false; app.helpers.$('#vLoading').textContent = 'Opening ' + t.name + '…'; app.helpers.$('#vSlow').hidden = true;
  const f = document.createElement('iframe');
  f.title = t.name;
  f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals');
  f.setAttribute('allow', 'clipboard-write; fullscreen');
  f.addEventListener('load', () => { if(f!==viewerFrame)return; beginHandshake(f); app.helpers.$('#vLoading').hidden = true; app.helpers.$('#vSlow').hidden = true; clearTimeout(viewerTimer); });
  f.src = t.url; viewerFrame = f; app.helpers.$('#vBody').append(f);
  viewerEl.hidden = false; document.documentElement.classList.add('viewing');
  history.pushState({ viewer: t.id }, '', '#app-' + t.id); // so the phone's back gesture returns to the dashboard
  armSlowHint(); app.helpers.$('#vBack').focus();
}
function closeViewer(viaHistory) {
  if (!viewerTile) return;
  const trigger=viewerTrigger,id=viewerTile.id; removeFrame(); viewerTile = null; viewerTrigger=null; viewerEl.hidden = true; document.documentElement.classList.remove('viewing');
  if (!viaHistory && location.hash.startsWith('#app-')) history.back();
  app.summaries.refreshSummaries(); app.sync.syncNow(); // numbers may have changed while you were in the app
  if(trigger?.isConnected)trigger.focus({preventScroll:true});
  else {const tile=[...app.tiles.appsEl.querySelectorAll('.tile-wrap')].find(w=>w.dataset.tileId===id);(tile?.querySelector('.tile')||app.helpers.$('#addBtn'))?.focus();}
}
app.helpers.$('#vBack').addEventListener('click', () => closeViewer(false));
app.helpers.$('#vReload').addEventListener('click', () => {
  if (!viewerFrame) return;
  cancelHandshake();
  app.helpers.$('#vLoading').hidden = false; app.helpers.$('#vLoading').textContent = 'Reloading…'; armSlowHint();
  try { viewerFrame.contentWindow.location.reload(); } catch (e) { viewerFrame.src = viewerFrame.src; }
});
window.addEventListener('popstate', () => { if (viewerTile && !location.hash.startsWith('#app-')) closeViewer(true); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && viewerTile && !document.querySelector('dialog[open]')) closeViewer(false); });
// An app can hand control back: parent.postMessage({ type: 'myspace:close' }, location.origin)
window.addEventListener('message', onViewerMessage);
if (location.hash.startsWith('#app-')) history.replaceState(null, '', location.pathname + location.search); // stale link after a reload

// Module API: shared functions and state only.
app.viewer = {
  attachLaunch
};
})(globalThis.__myspaceModules);
