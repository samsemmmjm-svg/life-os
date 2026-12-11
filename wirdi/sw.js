// كل الملفات محلية: القشرة تُحفظ مرة واحدة، والتطبيق يعمل بلا شبكة بعدها.
const CACHE = 'wirdi-v8';
const SHELL = ['./', './index.html', './app.webmanifest', './icon.svg', './src/style.css', './src/app.mjs', './src/plan.mjs', './src/store.mjs', './src/session.mjs', './src/calendar.mjs'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

// نسخة مخزّنة تُعرض فورًا، وتُحدَّث في الخلفية: التحديث يصل بلا انتظار،
// والشبكة المقطوعة لا تُفرغ الشاشة.
self.addEventListener('fetch', (event) => {
  const {request} = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // صفحة الإعلان والملفات الكبيرة: لا تُخزَّن، فالتحديث يصل فورًا ولا يثقل الجهاز.
  if (location.pathname && new URL(request.url).pathname.includes('/promo/')) return;
  event.respondWith(
    caches.match(request).then((hit) => {
      const fresh = fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      });
      if (hit) {
        event.waitUntil(fresh.catch(() => {}));
        return hit;
      }
      return fresh.catch(() => caches.match('./index.html'));
    }),
  );
});
