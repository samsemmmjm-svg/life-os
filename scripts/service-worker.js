const version = /*__VERSION__*/ null;
const files = /*__PRECACHE__*/ [];
const prefix = 'masar-shell-';
const key = prefix + version;
const shell = new Set(files);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(key).then((cache) => cache.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((name) => name.startsWith(prefix) && name !== key).map((name) => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  if (event.request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(key)).match('/')));
  } else if (shell.has(url.pathname)) {
    event.respondWith(caches.open(key).then(async (cache) => (await cache.match(event.request, {ignoreSearch: true})) ?? fetch(event.request)));
  }
});
