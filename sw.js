// Lets the app open offline. When online, it tries for the newest version first.
const CACHE = 'debt-tracker-v2';
// Keep this version the same as the one in app.js.
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const LIBRARIES = ['app', 'auth', 'firestore'].map(name => SDK + name + '.js');
const MAX_WAIT = 3000; // milliseconds to wait for the network before using the saved copy
const FILES =['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...FILES, ...LIBRARIES])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // The Firebase files never change for a given version, so use the saved copy.
  if (LIBRARIES.includes(request.url)) {
    event.respondWith(caches.match(request.url).then(cached => cached || fetch(request)));
    return;
  }
  if (!request.url.startsWith(self.registration.scope)) return;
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
