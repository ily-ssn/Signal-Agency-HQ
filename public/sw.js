// Bumped to v8 to throw away v7 caches, which could hold a cached 404 for a
// chunk (see below) and keep a browser stuck on "Signal was just updated".
const CACHE_NAME = 'signal-v8';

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
          // Only keep real files. A chunk can 404 for a moment while a new
          // deploy rolls out; caching that answer made it permanent, and no
          // reload could recover because this branch is cache-first.
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
          }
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
        if (res.ok && (url.pathname === '/' || url.pathname.endsWith('.html'))) {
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

// ── Push notifications (062) ──────────────────────────────────────────────
// The server sends { title, body, url, tag }. The tag is the notification's
// id, so the same notification shown by an open tab is replaced, not doubled.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const url = typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/dashboard';
  e.waitUntil(self.registration.showNotification(d.title || 'Signal', {
    body: d.body || '',
    tag: d.tag || undefined,
    icon: '/brand/generated/icon-192.png',
    badge: '/brand/generated/icon-192.png',
    data: { url },
  }));
});

// Tap: focus an open Signal tab on that page, or open one.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/dashboard';
  e.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const tab of tabs) {
      if (new URL(tab.url).origin === self.location.origin) {
        await tab.focus();
        if ('navigate' in tab) { try { await tab.navigate(url); } catch { /* cross-state */ } }
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
