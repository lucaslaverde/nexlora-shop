// Rutas de la tienda pública con direcciones normales (como Shopify): /producto/organizador-pilas en vez
// de #/tienda/producto/organizador-pilas. Google indexa cada ficha y WhatsApp muestra su vista previa.
//
// · El código de la app sigue usando enlaces «#/tienda/…»: en la tienda pública se reescriben solos a
//   direcciones normales (y al hacer clic se navega sin recargar).
// · Un enlace viejo con # sigue funcionando: se convierte en la dirección normal equivalente.
// · El panel y el editor siguen con # (no se indexan y no cambian).

// Carpeta donde vive la app (p. ej. /nexlora-shop/), tomada de <base href> del index.html.
export const BASE = (() => { try { return new URL(document.baseURI).pathname.replace(/[^/]*$/, ''); } catch { return '/'; } })();
// Parámetros que identifican la tienda y se conservan al navegar (enlaces de tiendas que no son la principal).
const STICKY = ['tienda', 'srv', 'k', 'demo'];

let cleanOn = false;
export const cleanRoutes = () => cleanOn;

// Ruta interna actual: «/tienda/producto/x», «/pedidos»… (sin el «?…»).
export function currentRoute() {
  const h = location.hash.slice(1);
  if (h.startsWith('/')) return h.split('?')[0];
  const rel = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : '';
  const clean = rel.replace(/\/+$/, '').replace(/^index\.html$/, '');
  return clean ? '/tienda/' + decodeURIComponent(clean) : '/';
}

// Parámetros de la ruta («?q=lampara», «?color=lila», «?tipo=retracto»): del # o de la dirección normal.
export function routeQuery() {
  const h = location.hash.split('?')[1];
  if (h) return h;
  const q = new URLSearchParams(location.search);
  for (const k of STICKY) q.delete(k);
  return q.toString();
}

// Dirección normal para una ruta de la tienda («#/tienda/producto/x?color=rojo» → «/nexlora-shop/producto/x?color=rojo»).
export function cleanUrl(hashHref, keepAll = false) {
  const [path, query] = String(hashHref).replace(/^#/, '').split('?');
  const rest = path.replace(/^\/tienda\/?/, '');
  const cur = new URLSearchParams(location.search);
  // Al convertir un # en la misma página se conserva todo (p. ej. el ?id= con que vuelve Wompi); al navegar, solo la tienda.
  const q = keepAll ? new URLSearchParams(cur) : new URLSearchParams();
  if (!keepAll) for (const k of STICKY) if (cur.has(k)) q.set(k, cur.get(k));
  // La tienda principal no necesita ?tienda= (la dirección principal ya es ella).
  try { if (q.get('tienda') && q.get('tienda') === String(window.NX_DEFAULT_STORE || '').toLowerCase() && !q.has('srv')) q.delete('tienda'); } catch { /* */ }
  for (const [k, v] of new URLSearchParams(query || '')) q.set(k, v);
  const s = q.toString();
  const segs = rest.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  // Con «/» al final, igual que las páginas publicadas (GitHub Pages redirige a esa forma).
  return BASE + (segs ? segs + '/' : '') + (s ? '?' + s : '');
}

const isStoreHash = h => /^#\/tienda(\/|\?|$)/.test(h || '');
const emit = () => window.dispatchEvent(new Event('nx-route'));

// Lleva a una ruta de la tienda («#/tienda/checkout»). Sin direcciones normales, usa el #.
export function go(hashHref, { replace = false } = {}) {
  if (!cleanOn || !isStoreHash(hashHref)) { location.hash = hashHref; return; }
  history[replace ? 'replaceState' : 'pushState'](null, '', cleanUrl(hashHref));
  emit();
}

// Activa las direcciones normales (solo en la tienda pública).
export function enableCleanRoutes() {
  if (cleanOn || typeof window === 'undefined') return;
  cleanOn = true;
  // 1) Un # de tienda (enlace viejo o `location.hash = …` del código) se cambia por la dirección normal.
  const normalize = () => { if (isStoreHash(location.hash)) { history.replaceState(null, '', cleanUrl(location.hash, true)); emit(); } };
  window.addEventListener('hashchange', normalize);
  normalize();
  // 2) Los enlaces «#/tienda/…» muestran la dirección normal (Google los sigue; copiar el enlace da la bonita).
  const fix = a => {
    const h = a.getAttribute('href');
    if (isStoreHash(h)) { a.dataset.nxRoute = h; a.setAttribute('href', cleanUrl(h)); }
  };
  const scan = root => { if (root.nodeType !== 1) return; if (root.tagName === 'A') fix(root); root.querySelectorAll?.('a[href^="#/tienda"]').forEach(fix); };
  scan(document.body);
  new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'attributes') { if (m.target.tagName === 'A') fix(m.target); }
      else m.addedNodes.forEach(scan);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['href'] });
  // 3) Clic en un enlace de la tienda: se navega sin recargar la página.
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[data-nx-route], a[href^="#/tienda"]');
    if (!a || (a.target && a.target !== '_self')) return;
    e.preventDefault();
    const h = a.dataset.nxRoute || a.getAttribute('href');
    const next = cleanUrl(h);
    if (next === location.pathname + location.search) { window.scrollTo(0, 0); return; }
    history.pushState(null, '', next);
    emit();
  });
  window.addEventListener('popstate', emit);
}
