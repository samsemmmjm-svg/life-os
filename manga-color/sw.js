/* Adds the cross-origin isolation headers GitHub Pages cannot send.
   With crossOriginIsolated === true, ONNX Runtime Web can run its WASM
   backend on several cores instead of one (2–3× faster inference). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  let sameOrigin = false;
  try { sameOrigin = new URL(req.url).origin === self.location.origin; } catch (_) {}
  if (!sameOrigin) return;                     // Hugging Face weights: leave untouched (CORS)
  e.respondWith((async () => {
    const res = await fetch(req);
    const h = new Headers(res.headers);
    h.set('Cross-Origin-Opener-Policy', 'same-origin');
    h.set('Cross-Origin-Embedder-Policy', 'require-corp');
    h.set('Cross-Origin-Resource-Policy', 'same-origin');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  })().catch(() => fetch(req)));
});
