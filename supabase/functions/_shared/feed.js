// Catálogo de productos para Google Merchant Center, Meta (Facebook/Instagram) y TikTok Shop.
// Archivo compartido: lo usa la Edge Function «feed» (la URL que leen esas plataformas) y el panel
// (vista previa y descarga en Marketing → Canales de venta). Sin dependencias.
//
// Formatos: RSS 2.0 con el espacio de nombres g: de Google (lo aceptan las tres) y CSV (Meta lo prefiere).
// Una fila por variante (con item_group_id para agruparlas) o una por producto si no tiene variantes.
// Nunca sale nada privado: se arma solo con lo publicado (publicDoc → shop_public) y el stock público.

const MAX_DESC = 5000, MAX_TITLE = 150, MAX_EXTRA_IMGS = 10;

const clean = t => String(t ?? '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const isWebUrl = u => /^https?:\/\/[^\s]+$/i.test(String(u || ''));
const money = (n, cur) => `${(Math.round(Number(n) * 100) / 100).toFixed(2)} ${cur}`;

// Nombres de opción que las plataformas entienden como color / talla.
const COLOR = /^(colou?r|tono)$/i, SIZE = /^(talla|tama[nñ]o|size|medida)$/i;

const HOME = 'https://lucaslaverde.github.io/nexlora-shop/';
// Dirección completa y en JPG: las fotos que vienen con la app son rutas cortas (ambar/p/…) y Meta solo admite JPG o PNG.
export function photo(src, base) {
  let u = String(src || '').trim();
  if (!u || /^(data|blob|javascript):/i.test(u)) return '';
  u = u.replace(/^(?:\.?\/)?ambar\/p\/([\w-]+)\.webp$/, 'ambar/jpg/$1.jpg');
  try { const b = new URL(base || HOME); b.search = ''; b.hash = ''; u = new URL(u, b).toString(); } catch { return ''; }
  if (/x-oss-process=/.test(u)) u = u.replace(/format,webp/, 'format,jpeg');
  if (/^https:\/\/images\.unsplash\.com\//.test(u)) u = u.replace('auto=format', 'fm=jpg');
  return isWebUrl(u) ? u : '';
}

function images(p, v, base) {
  const list = (p.images || []).map(i => photo(i?.src, base)).filter(Boolean);
  if (!list.length && p.image) list.push(photo(p.image, base));
  const main = photo(v?.image, base) || list.find(isWebUrl);
  const extra = list.filter(u => isWebUrl(u) && u !== main).slice(0, MAX_EXTRA_IMGS);
  return { main, extra };
}

// Dirección de la ficha del producto. Lleva ?producto= además del #/… porque los rastreadores
// (Google) ignoran lo que va después de «#»; main.jsx convierte ?producto= en la ruta de la ficha.
export function productLink(base, slug, pslug, vid, options) {
  let u;
  try { u = new URL(base); } catch { u = new URL(HOME); }
  u.hash = '';
  for (const k of ['srv', 'k', 'producto', 'v']) u.searchParams.delete(k); // nunca filtrar claves en el catálogo
  u.searchParams.set('tienda', slug);
  u.searchParams.set('producto', pslug);
  if (vid) u.searchParams.set('v', vid);
  const q = Object.entries(options || {}).filter(([, x]) => x).map(([k, x]) => encodeURIComponent(k) + '=' + encodeURIComponent(x)).join('&'); // abre ya con ese color o talla
  return u.toString() + '#/tienda/producto/' + encodeURIComponent(pslug) + (q ? '?' + q : '');
}

// data = documento público de la tienda (settings, products…), stock = { pid | pid::vid: n }.
// Devuelve { items, skipped: [{ id, title, why }] }.
export function feedItems(data, stock = {}, { slug, base } = {}) {
  const S = data?.settings || {};
  const cur = String(S.currency || 'COP').toUpperCase();
  const brand = clean(S.storeName) || slug;
  const home = base || S.storeUrl || '';
  const items = [], skipped = [];
  const stockOf = (p, v) => {
    const k = v ? `${p.id}::${v.id}` : p.id;
    if (k in stock) return Number(stock[k]) || 0;
    return Number(v ? v.stock : p.stock) || 0;
  };
  for (const p of data?.products || []) {
    if (p.status && p.status !== 'activo') continue;
    if (!p.slug) { skipped.push({ id: p.id, title: p.title, why: 'sin dirección (slug)' }); continue; }
    const vs = p.variants?.length ? p.variants : [null];
    const optNames = (p.options || []).map(o => o.name);
    for (const v of vs) {
      const id = v ? `${p.id}-${v.id}` : p.id;
      const values = v ? optNames.map(n => v.options?.[n]).filter(Boolean) : [];
      const title = cut(clean([p.title, ...values].join(' · ')), MAX_TITLE);
      const { main, extra } = images(p, v, home);
      if (!main) { skipped.push({ id, title, why: 'sin foto pública (súbela con la tienda conectada al servidor)' }); continue; }
      const price = Number(v ? v.price ?? p.price : p.price);
      if (!(price > 0)) { skipped.push({ id, title, why: 'sin precio' }); continue; }
      const compare = Number(v ? v.compareAt ?? p.compareAt : p.compareAt);
      const qty = stockOf(p, v);
      const vendor = clean(p.vendor), own = !vendor || vendor.toLowerCase() === brand.toLowerCase(); // marca propia o de otro
      const it = {
        id, item_group_id: v ? p.id : '',
        title,
        description: cut(clean(p.description) || title, MAX_DESC),
        link: productLink(home, slug, p.slug, v?.id, v?.options),
        image_link: main, additional_image_link: extra,
        availability: qty > 0 ? 'in_stock' : 'out_of_stock', // «preorder» exige fecha de llegada: no se usa
        price: money(compare > price ? compare : price, cur),
        sale_price: compare > price ? money(price, cur) : '',
        brand: cut(vendor || brand, 70),
        condition: 'new',
        mpn: own ? clean(v?.sku || p.sku) : '', // en productos de otra marca, tu SKU no es el código del fabricante
        gtin: clean(v?.barcode || p.barcode),
        product_type: clean(p.type),
        color: '', size: '',
        custom_label_0: clean(p.collection),
        inventory: qty,
      };
      if (v) optNames.forEach(n => { if (COLOR.test(n)) it.color = clean(v.options?.[n]); else if (SIZE.test(n)) it.size = clean(v.options?.[n]); });
      // De otra marca y sin código de barras: no se afirma nada (sí existe, pero no lo tenemos).
      it.identifier_exists = it.gtin || it.mpn ? 'yes' : own ? 'no' : '';
      items.push(it);
    }
  }
  return { items, skipped };
}

const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); // XML 1.0 no admite esos caracteres
const FIELDS = ['id', 'item_group_id', 'title', 'description', 'link', 'image_link', 'availability', 'price', 'sale_price', 'brand', 'condition', 'mpn', 'gtin', 'identifier_exists', 'product_type', 'color', 'size', 'custom_label_0'];

export function feedXml(items, { title = 'Catálogo', link = '' } = {}) {
  const row = it => {
    const tags = FIELDS.filter(f => it[f] !== '' && it[f] != null).map(f => `<g:${f}>${esc(it[f])}</g:${f}>`);
    for (const u of it.additional_image_link || []) tags.push(`<g:additional_image_link>${esc(u)}</g:additional_image_link>`);
    return `<item>${tags.join('')}</item>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${esc(title)}</title><link>${esc(link)}</link><description>${esc(title)}</description>\n${items.map(row).join('\n')}\n</channel></rss>\n`;
}

export function feedCsv(items) {
  const cols = [...FIELDS, 'additional_image_link'];
  const cell = v => { const s = Array.isArray(v) ? v.map(u => u.replace(/,/g, '%2C')).join(',') : String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  // Defensa contra fórmulas al abrir el CSV en Excel: un texto que empieza con = + - @ va con apóstrofo.
  const safe = v => (typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v);
  return [cols.join(','), ...items.map(it => cols.map(c => cell(safe(it[c]))).join(','))].join('\r\n') + '\r\n';
}
