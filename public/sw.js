const CACHE_NAME = 'signal-v4';

self.addEventListener('install', e => {
  // Pre-cache index.html immediately so the fallback always exists
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.add('/index.html'))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.includes('/api/')) return;

  const url = new URL(e.request.url);

  // Hashed /assets/* — cache-first (content-addressed, safe to keep forever)
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(e.request).then(cached => {
        if (cached) return cached;
        return fetch(e.request).then(res => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
          return res;
        });
      })
    );
    return;
  }

  // Everything else (including index.html / SPA routes) — network first,
  // fall back to cached index.html, last resort a plain error response
  e.respondWith(
    fetch(e.request)
      .then(res => {
        // Clone synchronously before any async operation — body gets consumed
        // the moment we hand res back to the browser, so clone must happen now
        if (url.pathname === '/' || url.pathname.endsWith('.html')) {
          const toCache = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, toCache));
        }
        return res;
      })
      .catch(() =>
        caches.match('/index.html').then(
          fallback => fallback || new Response('Offline — please check your connection.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain' },
          })
        )
      )
  );
});
