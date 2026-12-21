// Fotos por color (como Shopify con el tema Prestige): cada foto puede tener `color`; al elegir un
// color la ficha muestra SOLO sus fotos, el selector de color usa la foto de la prenda en miniatura
// y la tarjeta del catálogo cambia de foto al tocar un color.
const norm = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '');

export const colorOptionName = p => (p?.options || []).find(o => /^(colou?r|colores?)$/i.test(o.name.trim()) && o.values.length)?.name || null;

// ¿El producto tiene fotos marcadas por color?
export const hasColorMedia = p => !!colorOptionName(p) && (p.images || []).some(i => i?.color);

// Fotos de un color (si ese color no tiene fotos marcadas, todas).
export function imagesForColor(p, color, all) {
  const list = all || (p.images || []).filter(i => i?.src);
  if (!color || !hasColorMedia(p)) return list;
  const own = list.filter(i => i.color === color);
  return own.length ? own : list;
}

// Miniatura del color: la foto de su variante o la primera foto de ese color.
export function swatchImage(p, color) {
  const name = colorOptionName(p);
  const v = (p.variants || []).find(x => x.options?.[name] === color && x.image);
  return v?.image || (p.images || []).find(i => i.color === color)?.src || '';
}

// Las fotos del CDN de Shopify (?width=) y de Unsplash (?w=) se pueden pedir en una versión liviana.
const UNSPLASH = /^https:\/\/images\.unsplash\.com\//;
export function srcSet(src, widths) {
  return src && (UNSPLASH.test(src) || /cdn\.shopify\.com|\/cdn\/shop\//.test(src)) ? widths.map(w => `${sized(src, w)} ${w}w`).join(', ') : undefined;
}
export function sized(src, w) {
  if (src && UNSPLASH.test(src)) { const u = new URL(src); u.searchParams.set('w', w); if (!u.searchParams.has('auto')) u.searchParams.set('auto', 'format'); const h = +u.searchParams.get('h'), w0 = +new URL(src).searchParams.get('w'); if (h && w0) u.searchParams.set('h', Math.round(h * w / w0)); return u.href; }
  if (!src || !/cdn\.shopify\.com|\/cdn\/shop\//.test(src)) return src;
  return src.replace(/([?&])width=\d+/, '').replace(/[?&]$/, '') + (src.includes('?') ? '&' : '?') + 'width=' + w;
}

// Enlaces cortos para anuncios: #/tienda/producto/<prenda>?color=lila&talla=6
// (sin importar mayúsculas, tildes ni espacios).
export function variantFromParams(p, query) {
  if (!p?.variants?.length || !query) return null;
  const q = new URLSearchParams(query);
  const want = {};
  for (const o of p.options || []) {
    const key = [...q.keys()].find(k => norm(k) === norm(o.name) || (norm(k) === 'color' && /^(colou?r|colores?)$/i.test(o.name)) || (norm(k) === 'talla' && /^(talla|size)$/i.test(o.name)));
    if (!key) continue;
    const val = o.values.find(v => norm(v) === norm(q.get(key)));
    if (val) want[o.name] = val;
  }
  if (!Object.keys(want).length) return null;
  const all = p.variants.filter(v => Object.entries(want).every(([k, val]) => v.options?.[k] === val));
  return all.find(v => v.stock > 0) || all[0] || null;
}
