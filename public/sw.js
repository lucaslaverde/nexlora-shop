// Nexlora Shop sin internet: guarda la app en el navegador para que el panel abra aunque no haya conexión.
// Las páginas van primero a la red (siempre la versión nueva) y, si no hay internet, salen de la copia guardada.
// Archivos de la app (JS, CSS, imágenes de la misma web): se sirven de la copia y se actualizan por detrás.
// No toca nada de otros dominios (Supabase, pagos, IA): eso sigue yendo directo a internet.
const CACHE = 'nexlora-shop-v3';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './index.html', './nexo.html', './business.html'])).then(() => self.skipWaiting()));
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
    // Nexo Web, Nexlora Business y la tienda/panel se guardan cada uno en su propia copia.
    const path = new URL(req.url).pathname;
    const page = path.endsWith('/nexo.html') ? './nexo.html' : path.endsWith('/business.html') ? './business.html' : './index.html';
    e.respondWith(fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(page, copy)); } return r; })
      .catch(() => caches.match(page)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

// ---------- Avisos push de Nexo (mensajes nuevos) ----------
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Nexo', {
    body: d.body || 'Tienes un mensaje nuevo', tag: d.tag || 'nexo', renotify: true,
    icon: './brand/nexlora-shop-icon-192.png', badge: './brand/nexlora-shop-icon-192.png', data: { url: d.url || './nexo.html' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './nexo.html', self.location.href);
  // Solo abre páginas de este mismo sitio.
  const target = url.origin === self.location.origin ? url.href : new URL('./nexo.html', self.location.href).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.split('#')[0] === target.split('#')[0]);
    if (open) { open.focus(); return open.navigate ? open.navigate(target) : null; }
    return self.clients.openWindow(target);
  }));
});
