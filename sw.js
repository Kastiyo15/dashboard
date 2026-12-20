// MySpace service worker: keeps the app working offline.
// Bump CACHE when you want every device to drop old files straight away.
const CACHE = 'myspace-v3';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Same-origin files: serve from cache instantly, refresh the cache in the background.
// Weather and search requests go to other sites, so they are never touched here.
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  const scopePath = new URL(self.registration.scope).pathname;
  // Only cache the dashboard's own files. Other sites, other apps on the same github.io account,
  // and every .json file (live data summaries) always go straight to the network so numbers stay fresh.
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(scopePath) || url.pathname.endsWith('.json')) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
      if (cached) return cached;
      const res = await network;
      return res || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
    })
  );
});
