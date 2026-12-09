// Network first, so updates arrive; cached copy when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || ![location.origin, 'https://fonts.googleapis.com', 'https://fonts.gstatic.com'].includes(new URL(e.request.url).origin)) return;
  e.respondWith(caches.open('map-v1').then(async c => {
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch { return (await c.match(e.request)) || Response.error(); }
  }));
});
