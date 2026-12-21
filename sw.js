// MySpace service worker: keeps the app working offline.
// Bump CACHE when deploying a new dashboard shell.
const CACHE = 'myspace-v12';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './img/coast.webp', './img/contour.webp', './img/cinema.webp', './img/avatar.webp', './myspace-summary.js',
  './css/base.css', './css/components.css', './css/dashboard.css', './css/responsive.css', './js/bootstrap.js', './js/clock.js', './js/display.js', './js/helpers.js', './js/icons.js', './js/settings.js', './js/store.js', './js/summaries.js', './js/sync.js', './js/tiles.js', './js/transfer.js', './js/viewer.js', './js/weather.js', './js/widgets.js'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const SHELL_PATHS = new Set(SHELL.map(path => new URL(path, self.registration.scope).pathname));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // CacheStorage is shared across same-origin apps. Delete ONLY old MySpace releases.
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => /^myspace-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;

  // The heading font: remember it after the first online visit so it also shows offline.
  if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(async cache => {
      const hit = await cache.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type === 'opaque') await cache.put(req, res.clone()).catch(() => {}); return res; }
      catch (err) { return Response.error(); }
    }));
    return;
  }

  // Only the explicit dashboard shell is cached, even if deployed at the origin root.
  // Live JSON, other sites and sibling application requests always go to the network.
  if (url.origin !== self.location.origin || !SHELL_PATHS.has(url.pathname)) return;
  const cachePromise = caches.open(CACHE);
  const network = fetch(req).then(async res => {
    if (res.ok) {
      try { const cache = await cachePromise; await cache.put(req, res.clone()); } catch (err) {}
    }
    return res;
  }).catch(() => null);
  // Keep background revalidation alive after a cached response is returned.
  e.waitUntil(network.then(() => {}));
  e.respondWith((async () => {
    const cache = await cachePromise.catch(() => null);
    const cached = cache && await cache.match(req, { ignoreSearch: true }).catch(() => null);
    if (cached) return cached;
    const res = await network;
    if (res) return res;
    const fallback = cache && req.mode === 'navigate' && await cache.match('./index.html').catch(() => null);
    return fallback || Response.error();
  })());
});
