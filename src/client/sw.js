// Service worker template: the build (vite.config.ts) fills in the version and file list.
const CACHE = 'nu62-__VERSION__';
const PRECACHE = __PRECACHE__;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const page = req.mode === 'navigate';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // index.html: network-first so a deploy shows up; every other file is hashed: cache-first.
    if (!page) { const hit = await cache.match(req); if (hit) return hit; }
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(page ? './index.html' : req, res.clone()); // arenas land here on first fetch
      return res;
    } catch (err) {
      const hit = await cache.match(page ? './index.html' : req, { ignoreSearch: page });
      if (hit) return hit;
      throw err;
    }
  })());
});
