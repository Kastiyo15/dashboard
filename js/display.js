((app) => {
'use strict';

/* ================= display preferences (this device only) ================= */
// Compact mode and the collapsed sidebar suit a particular screen, so they are kept
// per device and are never part of the synced setup, backups or sign-in transfer.
const UIKEY = 'myspace.ui.v1';
let prefs = read(), rail = false, query = null;
function read() {
  try {
    const o = JSON.parse(localStorage.getItem(UIKEY));
    return { compact: !!o && o.compact === true, sidebar: !!o && o.sidebar === 'collapsed' ? 'collapsed' : 'open' };
  } catch (e) { return { compact: false, sidebar: 'open' }; }
}
function write() { try { localStorage.setItem(UIKEY, JSON.stringify(prefs)); return true; } catch (e) { return false; } }
function apply() {
  const root = document.documentElement, collapsed = prefs.sidebar === 'collapsed' || rail;
  if (root && root.classList) {
    root.classList.toggle('compact', prefs.compact);
    root.classList.toggle('side-collapsed', collapsed);
    root.classList.toggle('rail', rail);
  }
  const toggle = app.helpers.$('#sideToggle');
  toggle.setAttribute('aria-expanded', String(!collapsed));
  toggle.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
  app.helpers.$('#sCompact').checked = prefs.compact;
  app.helpers.$('#sSideCollapsed').checked = prefs.sidebar === 'collapsed';
}
function setCompact(on) { prefs.compact = !!on; write(); apply(); }
function setSidebar(collapsed) { prefs.sidebar = collapsed ? 'collapsed' : 'open'; write(); apply(); }
function toggleSidebar() { setSidebar(prefs.sidebar !== 'collapsed'); }
function reset() { prefs = { compact: false, sidebar: 'open' }; write(); apply(); }
function reload() { prefs = read(); apply(); } // another tab changed the preferences
function init() {
  // Tablet widths always use the icon rail; the toggle is hidden there.
  if (typeof window.matchMedia === 'function') {
    query = window.matchMedia('(min-width: 861px) and (max-width: 1100px)');
    rail = query.matches;
    if (query.addEventListener) query.addEventListener('change', e => { rail = e.matches; apply(); });
  }
  apply();
}

// Module API: shared functions and state only.
app.display = {
  UIKEY,
  get prefs() { return { ...prefs }; },
  init, reload, reset, setCompact, setSidebar, toggleSidebar
};
})(globalThis.__myspaceModules);
