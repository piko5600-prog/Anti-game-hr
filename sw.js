// 高報酬戰將：懷舊重製版 — 離線快取
const CACHE_NAME = 'high-reward-v21';
const CORE_ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
const NAV_TIMEOUT_MS = 2500;
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(CORE_ASSETS);
        try { await cache.add('https://cdn.tailwindcss.com'); } catch (e) {}
      })
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cached = await caches.match('./index.html');
      const network = fetch(request).then(async (response) => {
        if (response && response.ok) {
          const copy = response.clone();
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', copy);
        }
        return response;
      });
      // Let a slow network finish in the background so the next open is fresh,
      // even when this open is served from cache after the timeout.
      event.waitUntil(network.catch(() => {}));
      if (!cached) {
        try { return await network; }
        catch (e) { return new Response('', { status: 504, statusText: 'Offline' }); }
      }
      try {
        return await Promise.race([
          network,
          new Promise((resolve) => setTimeout(() => resolve(cached), NAV_TIMEOUT_MS))
        ]);
      } catch (e) {
        return cached;
      }
    })());
    return;
  }
  event.respondWith(
    caches.match(request).then((hit) => hit || fetch(request).then((response) => {
      if (response && (response.ok || response.type === 'opaque')) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
      }
      return response;
    }).catch(() => new Response('', { status: 504, statusText: 'Offline' })))
  );
});
