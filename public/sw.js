const CACHE_NAME = 'signal-v6';

self.addEventListener('install', e => {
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

  // Other sites are none of our business: Cloudflare's bot check (which must
  // be fetched straight from Cloudflare, never proxied or served stale),
  // Supabase, fonts. Passing them through the worker only added a way for
  // them to fail — and a failed one used to get our index.html back.
  if (url.origin !== self.location.origin) return;

  // Hashed /assets/* — cache-first (content-addressed)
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

  // Everything else — network first, fall back to cached index.html
  e.respondWith(
    fetch(e.request)
      .then(res => {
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
