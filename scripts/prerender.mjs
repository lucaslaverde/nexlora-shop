// Después de `vite build`: crea una página HTML real por cada producto, colección y página de la
// tienda principal (dist/producto/<slug>/index.html…), con su título, descripción, foto para compartir
// (Open Graph) y datos de producto para Google. Así:
//   · Google indexa cada ficha (responde 200 en /nexlora-shop/producto/<slug>/).
//   · Al pegar el enlace en WhatsApp se ve la foto, el nombre y el precio.
// También escribe sitemap.xml, robots.txt y 404.html (cualquier otra ruta abre la app).
//
// Los datos salen de la tienda publicada en Supabase (lo mismo que ve el cliente). Si no hay conexión,
// usa el catálogo de la plantilla y NO pone precios (para no publicar un precio que no es).
// Uso: node scripts/prerender.mjs   (SITE_URL=https://midominio.com/ para un dominio propio)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const BASE = process.env.NX_BASE || '/nexlora-shop/';
const SITE = (process.env.SITE_URL || 'https://lucaslaverde.github.io' + BASE).replace(/\/?$/, '/');
const cfgText = readFileSync(join(ROOT, 'public/nx-config.js'), 'utf8');
const pick = re => cfgText.match(re)?.[1] || '';
const SRV = { url: pick(/url:\s*'([^']+)'/), key: pick(/key:\s*'([^']+)'/) };
const SLUG = pick(/NX_DEFAULT_STORE\s*=\s*'([^']+)'/);
// Sin tienda principal en nx-config.js, la dirección principal abre el panel o la demo (como siempre):
// no se publican fichas sueltas, solo lo básico para GitHub Pages.
if (!SLUG) {
  if (!existsSync(join(DIST, '.nojekyll'))) writeFileSync(join(DIST, '.nojekyll'), '');
  console.log('prerender: sin NX_DEFAULT_STORE en nx-config.js; no se publican fichas (la app abre como siempre)');
  process.exit(0);
}

const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = t => String(t ?? '').replace(/[*_#>`]/g, '').replace(/\s+/g, ' ').trim();
const cut = (t, n) => { const s = plain(t); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const abs = src => (!src ? '' : /^https?:/.test(src) ? src : SITE + String(src).replace(/^\.?\//, ''));
const cop = n => '$' + Math.round(n).toLocaleString('es-CO');

async function loadStore() {
  if (SRV.url && SRV.key && SLUG && !process.env.NX_OFFLINE) {
    try {
      const r = await fetch(SRV.url + '/rest/v1/rpc/get_storefront', { method: 'POST', headers: { apikey: SRV.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_slug: SLUG }), signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      if (r.ok && j?.data?.products) {
        const stock = j.stock || {};
        for (const p of j.data.products) {
          if (p.variants?.length) { for (const v of p.variants) { const k = p.id + '::' + v.id; if (k in stock) v.stock = stock[k]; } p.stock = p.variants.reduce((a, v) => a + (+v.stock || 0), 0); }
          else if (p.id in stock) p.stock = stock[p.id];
        }
        return { st: j.data, live: true };
      }
      console.warn('prerender: la tienda publicada no respondió bien (' + r.status + '); uso la plantilla sin precios.');
    } catch (e) { console.warn('prerender: sin conexión con Supabase (' + e.message + '); uso la plantilla sin precios.'); }
  }
  const m = await import(pathToFileURL(join(ROOT, 'src/stores/print3d.js')).href);
  return { st: m.print3dState({ settings: { checkout: {} }, games: [], workflows: [], forms: [], templates: [], pipelines: [] }), live: false };
}

const { st, live } = await loadStore();
const S = st.settings || {};
const store = S.storeName || 'Nexlora 3D';
// La tienda pide sus datos a Supabase apenas carga: conectarse antes ahorra tiempo.
const shell = readFileSync(join(DIST, 'index.html'), 'utf8').replace('</head>', SRV.url ? `  <link rel="preconnect" href="${SRV.url}" crossorigin />\n  </head>` : '</head>');
const homePage = (st.pages || []).find(p => p.kind === 'inicio');
const defaultImg = SITE + 'brand/compartir-1200x630.png';

// Inserta las etiquetas de una página en el index.html de la app.
function page({ path, title, desc, image, type = 'website', jsonld, body = '', noindex = false }) {
  const url = SITE + path;
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}" />`,
    noindex ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="${type}" />`, `<meta property="og:site_name" content="${esc(store)}" />`, '<meta property="og:locale" content="es_CO" />',
    `<meta property="og:title" content="${esc(title)}" />`, `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`, `<meta property="og:image" content="${esc(image || defaultImg)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    ...(jsonld ? [`<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>`] : []),
  ].join('\n    ');
  let html = shell.replace(/<title>[\s\S]*?<\/title>/, head);
  // Texto visible para quien no corre JavaScript (buscadores simples); la app lo reemplaza al cargar.
  if (body) html = html.replace('<div id="root"></div>', `<div id="root"><main class="nx-static">${body}</main></div>`);
  const file = path ? join(DIST, path, 'index.html') : join(DIST, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  return url;
}

const urls = [];
const homeTitle = homePage?.seo?.title || store;
const homeDesc = cut(homePage?.seo?.description || `${store}: compra en línea con envío a toda Colombia.`, 160);
const org = { '@context': 'https://schema.org', '@type': 'OnlineStore', name: store, url: SITE, logo: abs(S.logoImage || 'brand/nexlora-3d-mark.svg'), areaServed: 'CO', currenciesAccepted: 'COP' };
urls.push(page({ path: '', title: homeTitle, desc: homeDesc, jsonld: org }));

const active = (st.products || []).filter(p => p.status === 'activo');
const minPrice = p => (p.variants?.length ? Math.min(...p.variants.map(v => +v.price || 0)) : +p.price || 0);
const maxPrice = p => (p.variants?.length ? Math.max(...p.variants.map(v => +v.price || 0)) : +p.price || 0);
const stockOf = p => (p.variants?.length ? p.variants.reduce((a, v) => a + (+v.stock || 0), 0) : +p.stock || 0);
const colTitle = id => (st.collections || []).find(c => c.id === id)?.title || '';
for (const p of active) {
  if (!p.slug) continue;
  const title = p.seoTitle || `${p.title} · ${store}`;
  const price = minPrice(p);
  const desc = cut(p.seoDesc || String(p.description || p.title).split(/\n\s*\n/)[0], 160);
  const images = [...new Set([p.image, ...(p.images || []).map(i => i.src)].filter(Boolean))].slice(0, 5).map(abs);
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: p.title, description: cut(p.description || p.title, 500), image: images, sku: p.sku || p.id, brand: { '@type': 'Brand', name: p.vendor || store }, category: colTitle(p.collection) || undefined };
  if (live && price > 0) {
    const max = maxPrice(p);
    const avail = stockOf(p) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock';
    ld.offers = max > price
      ? { '@type': 'AggregateOffer', priceCurrency: 'COP', lowPrice: price, highPrice: max, offerCount: p.variants.length, availability: avail, url: SITE + 'producto/' + p.slug + '/' }
      : { '@type': 'Offer', priceCurrency: 'COP', price, availability: avail, url: SITE + 'producto/' + p.slug + '/', seller: { '@type': 'Organization', name: store } };
  }
  const body = `<h1>${esc(p.title)}</h1>${live && price ? `<p>${maxPrice(p) > price ? 'Desde ' : ''}${cop(price)}</p>` : ''}<p>${esc(cut(p.description, 400))}</p>${images[0] ? `<img src="${esc(images[0])}" alt="${esc(p.title)}" width="600" height="600" />` : ''}<p><a href="${esc(SITE + 'coleccion/' + (p.collection || 'todo') + '/')}">${esc(colTitle(p.collection) || 'Ver catálogo')}</a></p>`;
  urls.push(page({ path: `producto/${p.slug}/`, title: live && price ? `${p.title} · ${cop(price)} · ${store}` : title, desc, image: images[0], type: 'product', jsonld: ld, body }));
}
for (const c of [...(st.collections || []), { id: 'todo', title: 'Todos los productos', description: `Catálogo completo de ${store}.` }]) {
  const items = c.id === 'todo' ? active : active.filter(p => p.collection === c.id || (p.collections || []).includes(c.id));
  if (!items.length) continue;
  const body = `<h1>${esc(c.title)}</h1><p>${esc(c.description || '')}</p><ul>${items.slice(0, 60).map(p => `<li><a href="${esc(SITE + 'producto/' + p.slug + '/')}">${esc(p.title)}</a></li>`).join('')}</ul>`;
  urls.push(page({ path: `coleccion/${c.id}/`, title: `${c.title} · ${store}`, desc: cut(c.description || `${c.title} en ${store}.`, 160), image: abs(c.image) || undefined, body }));
}
for (const pg of (st.pages || []).filter(p => p.slug && p.kind !== 'inicio')) {
  const path = pg.slug === 'cotizar' ? 'cotizar/' : `p/${pg.slug}/`;
  urls.push(page({ path, title: pg.seo?.title || `${pg.title} · ${store}`, desc: cut(pg.seo?.description || pg.title, 160) }));
}
if (S.print3d && !(st.pages || []).some(p => p.slug === 'cotizar')) urls.push(page({ path: 'cotizar/', title: `Cotiza tu impresión 3D · ${store}`, desc: 'Precio aproximado al instante para tu pieza impresa en 3D.' }));
if (S.print3d) urls.push(page({ path: 'nosotros/', title: `Quiénes somos · ${store}`, desc: `${store}: taller de impresión 3D en Colombia. Imprimimos bajo pedido y enviamos a todo el país.` }));
urls.push(page({ path: 'contacto/', title: `Contacto · ${store}`, desc: `Escríbele a ${store}, consulta tu pedido o radica una PQR.` }));
urls.push(page({ path: 'pqr/', title: `Peticiones, quejas y reclamos · ${store}`, desc: 'Radica tu petición, queja, reclamo, garantía o retracto y recibe un radicado.' }));
// Páginas de la app que no deben indexarse pero sí abrir directo (con respuesta 200).
for (const path of ['checkout/', 'cuenta/', 'pedido/', 'buscar/']) page({ path, title: store, desc: homeDesc, noindex: true });

// 404.html: GitHub Pages lo sirve para cualquier otra ruta; la app abre y muestra la página o «no encontrada».
writeFileSync(join(DIST, '404.html'), shell.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(store)}</title>\n    <meta name="robots" content="noindex" />`));
const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...new Set(urls)].map(u => `  <url><loc>${esc(u)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
// robots.txt solo sirve en la raíz del dominio: en github.io queda en /nexlora-shop/robots.txt para cuando haya dominio propio.
writeFileSync(join(DIST, 'robots.txt'), `User-agent: *\nDisallow: ${BASE}checkout/\nDisallow: ${BASE}cuenta/\nDisallow: ${BASE}pedido/\n\nSitemap: ${SITE}sitemap.xml\n`);
if (!existsSync(join(DIST, '.nojekyll'))) writeFileSync(join(DIST, '.nojekyll'), '');
console.log(`prerender: ${urls.length} páginas (${live ? 'datos de la tienda publicada' : 'plantilla, sin precios'}) · sitemap con ${new Set(urls).size} direcciones · base ${BASE}`);
