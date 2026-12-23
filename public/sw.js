// Nexlora Shop sin internet: guarda la app en el navegador para que el panel abra aunque no haya conexión.
// Las páginas van primero a la red (siempre la versión nueva) y, si no hay internet, salen de la copia guardada.
// Archivos de la app (JS, CSS, imágenes de la misma web): se sirven de la copia y se actualizan por detrás.
// No toca nada de otros dominios (Supabase, pagos, IA): eso sigue yendo directo a internet.
const CACHE = 'nexlora-shop-v1';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Las demos 3D (public/demos) van directo a la red: no se guardan ni pisan la copia de la app.
  if (new URL(req.url).pathname.includes('/demos/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return r; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
