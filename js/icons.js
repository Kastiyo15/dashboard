((app) => {
'use strict';

/* ================= icons (inline, no libraries) ================= */
const ICONS = {
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M5.5 6V5.2A1.7 1.7 0 0 1 7.2 3.5H17"/><path d="M21 11.5h-4.2a2 2 0 0 0 0 4H21"/><circle cx="17.2" cy="13.5" r=".4"/>',
  film: '<rect x="3" y="11" width="18" height="9" rx="2"/><path d="M3.3 8.3 19.6 4l.9 3.2L4.2 11.5z"/><path d="M8 6.9l1.7 2.9M12.6 5.7l1.7 2.9"/>',
  tv: '<rect x="2.5" y="6.5" width="19" height="13" rx="2.2"/><path d="M8 2.8l4 3.7 4-3.7"/>',
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  camera: '<path d="M3 9a2 2 0 0 1 2-2h2l1.5-2.2h7L17 7h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.6"/>',
  heart: '<path d="M12 20.5S3.5 15 3.5 9.2A4.7 4.7 0 0 1 12 6.8a4.7 4.7 0 0 1 8.5 2.4C20.5 15 12 20.5 12 20.5z"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  notes: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  cart: '<path d="M3 4h2.5l2.2 11h10.6l2-8H6.5"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  plane: '<path d="M21 3 10 14M21 3l-6.5 18-4-7.5L3 9.5z"/>',
  star: '<path d="M12 3.5l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1-5.5-3-5.5 3 1.2-6.1-4.5-4.2 6.1-.8z"/>',
  coins: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
  chart: '<path d="M5 20v-8M11 20V5M17 20v-5M3 20h18"/>'
};
const UI = {
  dashboard: ICONS.grid, plus: '<path d="M12 5v14M5 12h14"/>', pencil: '<path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z"/>',
  arrow: '<path d="M7 17 17 7M8 7h9v9"/>', reload: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  grip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
  sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.5 4.5v15"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  locate: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>',
  // weather
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z"/>',
  'cloud-sun': '<path d="M12 2v2M4.9 4.9l1.4 1.4M20 12h2M19.1 4.9l-1.4 1.4M15.9 12.7a4 4 0 0 0-5.9-4.2"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/>',
  'cloud-rain': '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 14v6M8 14v6M12 16v6"/>',
  'cloud-snow': '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01"/>',
  'cloud-bolt': '<path d="M6 16.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 .5 9"/><path d="m13 12-3 5h4l-3 5"/>',
  'cloud-fog': '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 17H7M17 21H9"/>'
};
const svg = (name, extra) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"${extra || ''}>${ICONS[name] || UI[name] || ''}</svg>`;
const iconEl = name => { const t = document.createElement('template'); t.innerHTML = svg(name); return t.content.firstChild; };
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(n => { if (!n.firstChild || n.dataset.done !== '1') { n.prepend(iconEl(n.dataset.icon)); n.dataset.done = '1'; } });
}

// Accent colours (second value tints a tile's icon). Names are kept from earlier versions so synced data still matches.
const COLORS = {
  gold: ['#4d4430', '#ecc57e'], green: ['#344d39', '#a9d8b0'], teal: ['#2c4a48', '#8fd1c6'],
  blue: ['#2f4352', '#9cc4e4'], rose: ['#4d3540', '#e3a9bd'], violet: ['#403b4b', '#c3b2e8']
};
const ART_KEYS = ['', 'contour', 'cinema', 'coast'];
const ART_LABEL = { '': 'None', contour: 'Gold lines', cinema: 'Cinema', coast: 'Coast' };
// Tile sizes: '' = automatic (wide when the tile shows live data), s = compact, m = standard, l = wide.
const SIZE_KEYS = ['', 's', 'm', 'l'];
const SIZE_LABEL = { '': 'Auto', s: 'Small', m: 'Medium', l: 'Large' };

// Module API: shared functions and state only.
app.icons = {
  ART_KEYS,
  ART_LABEL,
  SIZE_KEYS,
  SIZE_LABEL,
  COLORS,
  ICONS,
  hydrateIcons,
  iconEl
};
})(globalThis.__myspaceModules);
