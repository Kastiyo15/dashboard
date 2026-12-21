globalThis.__myspaceModules = Object.create(null);
((app) => {
'use strict';

/* ================= helpers ================= */
const KEY = 'myspace.v1', WXKEY = 'myspace.wx.v1';
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const pad = n => String(n).padStart(2, '0');
const uid = () => Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));
const MINUTE = 60e3, HOUR = 60 * MINUTE;
const validTime = n => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 8640000000000000;
function stamp(ms) {
  const d = new Date(ms);
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit' });
}
async function fetchJson(url, opts = {}, timeout = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...opts, signal: controller.signal });
    if (!response.ok) {
      const e = new Error('HTTP ' + response.status); e.status = response.status;
      if(response.headers&&typeof response.headers.get==='function'){
        e.retryAfter=response.headers.get('retry-after');e.rateRemaining=response.headers.get('x-ratelimit-remaining');e.rateReset=response.headers.get('x-ratelimit-reset');
      }
      throw e;
    }
    return await response.json();
  } finally { clearTimeout(timer); }
}

// Module API: shared functions and state only.
app.helpers = {
  $,
  HOUR,
  KEY,
  MINUTE,
  WXKEY,
  clone,
  el,
  fetchJson,
  pad,
  stamp,
  str,
  uid,
  validTime
};
})(globalThis.__myspaceModules);
