// Lets the app open offline. When online, it tries for the newest version first.
const CACHE = 'debt-tracker-v1';
const MAX_WAIT = 3000; // milliseconds to wait for the network before using the saved copy
const FILES =['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(request).then(async response => {
      if (response.ok) await cache.put(request, response.clone()).catch(console.error);
      return response;
    });
    // Let a slow download finish in the background, so the next open is up to date.
    event.waitUntil(network.catch(() => {}));

    const cached = await cache.match(request, { ignoreSearch: true });
    if (!cached) return network;
    // Use the saved copy if the network fails, returns an error or takes too long.
    const response = await Promise.race([
      network.catch(() => null),
      new Promise(resolve => setTimeout(resolve, MAX_WAIT))
    ]);
    return response && response.ok ? response : cached;
  })());
});
