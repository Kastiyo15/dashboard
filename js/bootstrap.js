((app) => {
'use strict';

/* ================= wire up ================= */
app.helpers.$('#settingsBtn').addEventListener('click', app.settings.openSettings);
app.helpers.$('#profileBtn').addEventListener('click', app.settings.openSettings);
app.helpers.$('#locBtn').addEventListener('click', () => { app.settings.openSettings('weather'); setTimeout(() => app.helpers.$('#sSearch').focus(), 0); });
app.helpers.$('#addBtn').addEventListener('click', () => app.tiles.openTile(null));
app.helpers.$('#navAdd').addEventListener('click', () => app.tiles.openTile(null));
app.helpers.$('#editToggle').addEventListener('click', () => { if (!app.store.canEdit()) return; app.store.editing = !app.store.editing; app.tiles.renderApps(); });
app.helpers.$('#navHome').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
app.helpers.$('#sideToggle').addEventListener('click', app.display.toggleSidebar);
app.helpers.$('#sCompact').addEventListener('change', e => app.display.setCompact(e.target.checked));
app.helpers.$('#sSideCollapsed').addEventListener('change', e => app.display.setSidebar(e.target.checked));
app.tiles.armButton(app.helpers.$('#resetLayoutBtn'), app.helpers.$('#resetLayoutLabel'), 'Press again to reset', app.tiles.resetLayout);
app.tiles.armButton(app.helpers.$('#sResetLayout'), app.helpers.$('#sResetLayoutLabel'), 'Press again to reset', () => {
  const ok = app.tiles.resetLayout();
  app.widgets.setMessage(app.helpers.$('#layoutMsg'), ok ? 'Layout reset. A recovery copy was saved first.' : 'Could not reset the layout. Nothing was changed.', ok ? 'ok' : 'err');
});
[app.tiles.tileDlg, app.settings.setDlg].forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); })); // click on backdrop closes

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; app.helpers.$('#installRow').hidden = false; });
app.helpers.$('#installBtn').addEventListener('click', async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; app.helpers.$('#installRow').hidden = true; });
window.addEventListener('appinstalled', () => { app.helpers.$('#installRow').hidden = true; });

document.addEventListener('visibilitychange', () => { if (!document.hidden) { app.clock.tick(); app.sync.syncNow(); app.summaries.refreshSummaries(); app.weather.loadWeather(); } });
window.addEventListener('online', () => { app.weather.loadWeather(true); app.sync.syncNow(); app.summaries.refreshSummaries(); });
window.addEventListener('offline', () => { app.weather.loadWeather(); app.summaries.updateLiveTiles(); });
window.addEventListener('storage', e => {
  if(e.storageArea!==localStorage)return;
  if(e.key===app.registry.KEY||e.key===app.registry.WIDGET_KEY||e.key===null){app.registry.render();app.registry.refresh();}
  if(app.registry.isWidgetStorageKey(e.key))app.summaries.updateLiveTiles();
  if(e.key===app.helpers.KEY){app.sync.readSharedSetup();app.weather.updateFooter();}
  if(e.key===app.sync.SYNCKEY){
    let next=null;try{next=app.sync.cleanConnection(JSON.parse(e.newValue));}catch(err){}
    if((!app.sync.sync&&!next)||(app.sync.sync&&next&&app.sync.sync.gistId===next.gistId&&app.sync.sync.token===next.token))return;
    app.sync.sync=next;app.sync.pendingChoice=null;app.sync.syncBlocked=false;app.sync.syncRetryAt=0;clearTimeout(app.sync.syncTimer);app.summaries.persistSums();app.summaries.updateLiveTiles();app.sync.renderSyncUI();
    if(app.sync.sync)app.sync.schedulePush();else app.sync.setSyncStatus('','Disconnected in another tab.');
  }
  if(e.key===app.display.UIKEY)app.display.reload();
  if(e.key===app.sync.SYNC_BACKUP_KEY)app.sync.renderSyncBackups();
  if(e.key===app.settings.SETUP_RECOVERY_KEY)app.settings.renderSetupRecovery();
});

app.icons.hydrateIcons(); app.display.init(); app.tiles.buildPickers(); app.weather.applyLocation(); app.tiles.renderApps(); app.clock.tick();
setInterval(app.clock.tick, 1000);
app.weather.loadWeather(); setInterval(() => app.weather.loadWeather(), 30 * 60e3);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // ask the browser not to evict our data
app.sync.renderSyncUI(); app.sync.syncNow(); app.summaries.refreshSummaries();
setInterval(() => { if (!document.hidden) { app.sync.syncNow(); app.summaries.refreshSummaries(); } }, 5 * 60e3);

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

})(globalThis.__myspaceModules);

// Modules keep the captured registry; don't leave the internal API globally exposed.
delete globalThis.__myspaceModules;
