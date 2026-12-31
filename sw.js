// Lets the app open offline. When online, it tries for the newest version first.
const CACHE = 'debt-tracker-v43';
// Keep this version the same as the one in shared/database.js.
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const LIBRARIES = ['app', 'auth', 'firestore'].map(name => SDK + name + '.js');
const MAX_WAIT = 3000; // milliseconds to wait for the network before using the saved copy
const FILES = [
  'pages/categories/categories.html', 'pages/categories/categories.css', 'pages/categories/categories.js',
  'pages/dashboard/categories.js',
  'pages/dashboard/summary.js',
  'pages/dashboard/breakdown.js',
  'shared/confirm/confirm.html', 'shared/confirm/confirm.css', 'shared/confirm/confirm.js',
  'shared/due-soon.js',
  'shared/period-filter/period-filter.html', 'shared/period-filter/period-filter.css', 'shared/period-filter/period-filter.js',
  'shared/budget-calculations.js', 'shared/budget-store.js', 'shared/privacy.js',
  'shared/back-link.js',
  'pages/dashboard/dashboard.html', 'pages/dashboard/dashboard.css', 'pages/dashboard/dashboard.js',
  'pages/budget/budget.html', 'pages/budget/budget.css', 'pages/budget/budget.js',
  'pages/budget-form/budget-form.html', 'pages/budget-form/budget-form.css', 'pages/budget-form/budget-form.js',
  './', 'index.html', 'manifest.webmanifest', 'Resources/icon-180.png', 'Resources/icon-192.png', 'Resources/icon-512.png',
  'main.js',
  'shared/auth.js',
  'shared/bill-row/bill-row.css',
  'shared/bill-row/bill-row.html',
  'shared/bill-row/bill-row.js',
  'shared/calculations.js',
  'shared/database.js',
  'shared/format.js',
  'shared/navigation.js',
  'shared/schedule-status.js',
  'shared/search.js',
  'shared/share-file.js',
  'shared/state.js',
  'shared/store.js',
  'shared/styles.css',
  'shared/ui.js',
  'shared/views.js',
  'pages/account-details/account-details.css',
  'pages/account-details/account-details.html',
  'pages/account-details/account-details.js',
  'pages/account-details/reminders.js',
  'pages/account-form/account-form.css',
  'pages/account-form/account-form.html',
  'pages/account-form/account-form.js',
  'pages/backup/backup.css',
  'pages/backup/backup.html',
  'pages/backup/backup.js',
  'pages/home/home.css',
  'pages/home/home.html',
  'pages/home/home.js',
  'pages/monthly-due/monthly-due.css',
  'pages/monthly-due/monthly-due.html',
  'pages/monthly-due/monthly-due.js',
  'pages/payment-form/payment-form.css',
  'pages/payment-form/payment-form.html',
  'pages/payment-form/payment-form.js',
  'pages/sign-in/sign-in.css',
  'pages/sign-in/sign-in.html',
  'pages/sign-in/sign-in.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...FILES, ...LIBRARIES].map(url => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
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
    // 'no-cache' asks the server for changes, instead of trusting the browser's older copy.
    const network = fetch(request, { cache: 'no-cache' }).then(async response => {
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
