// CSV de productos compatible con Shopify (mismas columnas): se puede traer el catálogo de Shopify
// y lo que se exporta aquí se puede volver a subir a Shopify o abrir en Excel.
import { uid } from '../seed.js';
import { hasVariants } from '../commerce/pricing.js';
import { productImages } from './media.js';

// Lector de CSV: comillas, comas y saltos de línea dentro de comillas, BOM, ; o , como separador.
export function parseCsv(text) {
  text = String(text || '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const clean = rows.filter(r => r.some(x => x.trim() !== ''));
  const head = (clean.shift() || []).map(h => h.trim());
  return clean.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

// Celda segura: una fórmula (=, +, -, @) se guarda como texto para que Excel no la ejecute.
const cell = v => { const s = String(v ?? ''); return `"${s.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`; };
export const toCsv = rows => '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
export function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const HEAD = ['Handle', 'Title', 'Body (HTML)', 'Vendor', 'Type', 'Tags', 'Published', 'Option1 Name', 'Option1 Value', 'Option2 Name', 'Option2 Value', 'Option3 Name', 'Option3 Value', 'Variant SKU', 'Variant Inventory Tracker', 'Variant Inventory Qty', 'Variant Inventory Policy', 'Variant Fulfillment Service', 'Variant Price', 'Variant Compare At Price', 'Variant Requires Shipping', 'Variant Taxable', 'Image Src', 'Image Position', 'Image Alt Text', 'SEO Title', 'SEO Description', 'Variant Image', 'Cost per item', 'Status', 'Collection'];
const esc = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const STATUS_OUT = { activo: 'active', borrador: 'draft', archivado: 'archived' };
const STATUS_IN = { active: 'activo', draft: 'borrador', archived: 'archivado', activo: 'activo', borrador: 'borrador', archivado: 'archivado' };

export function productsCsv(st, products = st.products) {
  const rows = [HEAD];
  for (const p of products) {
    const imgs = productImages(p);
    const col = st.collections.find(c => c.id === p.collection)?.title || '';
    const base = { Handle: p.slug, Title: p.title, 'Body (HTML)': (p.description || '').split(/\n+/).filter(Boolean).map(x => `<p>${esc(x)}</p>`).join(''), Vendor: p.vendor || '', Type: p.type || '', Tags: (p.tags || []).join(', '), Published: p.status === 'activo' ? 'TRUE' : 'FALSE', 'SEO Title': p.seoTitle || '', 'SEO Description': p.seoDesc || '', Status: STATUS_OUT[p.status] || 'draft', Collection: col };
    const variants = hasVariants(p) ? p.variants : [{ options: {}, sku: p.sku, stock: p.stock, price: p.price, compareAt: p.compareAt, cost: p.cost, image: '' }];
    const opts = hasVariants(p) ? (p.options || []).slice(0, 3) : [];
    const n = Math.max(variants.length, imgs.length);
    for (let i = 0; i < n; i++) {
      const v = variants[i]; const im = imgs[i];
      const r = { Handle: p.slug };
      if (i === 0) Object.assign(r, base);
      if (v) {
        opts.forEach((o, k) => { if (i === 0) r[`Option${k + 1} Name`] = o.name; r[`Option${k + 1} Value`] = v.options?.[o.name] || ''; });
        if (!opts.length && i === 0) { r['Option1 Name'] = 'Title'; r['Option1 Value'] = 'Default Title'; }
        Object.assign(r, { 'Variant SKU': v.sku || '', 'Variant Inventory Tracker': 'shopify', 'Variant Inventory Qty': v.stock ?? 0, 'Variant Inventory Policy': 'deny', 'Variant Fulfillment Service': 'manual', 'Variant Price': v.price ?? '', 'Variant Compare At Price': v.compareAt || '', 'Variant Requires Shipping': 'TRUE', 'Variant Taxable': 'TRUE', 'Variant Image': v.image || '', 'Cost per item': v.cost ?? p.cost ?? '' });
      }
      if (im) Object.assign(r, { 'Image Src': im.src.startsWith('data:') ? '' : im.src, 'Image Position': i + 1, 'Image Alt Text': im.alt || '' });
      rows.push(HEAD.map(h => r[h] ?? ''));
    }
  }
  return toCsv(rows);
}

const htmlToText = h => String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n').replace(/<li[^>]*>/gi, '• ').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
// Números como los escribe la gente: 39900 · 39.900 · 39,900 · 1.234.567 · 49,90 · 49.90 · $ 39.900
const num = v => {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  let s = String(v).replace(/[^\d.,-]/g, '');
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');            // solo separadores de miles
  else if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');      // coma decimal
  else s = s.replace(/,/g, '');                                                  // punto decimal
  const n = Number(s); return Number.isFinite(n) ? n : null;
};
const slugify = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const get = (r, ...ks) => { for (const k of ks) { const hit = Object.keys(r).find(h => h.toLowerCase() === k.toLowerCase()); if (hit && r[hit] !== '') return r[hit]; } return ''; };

// Convierte filas (Shopify o una tabla sencilla) en productos. Devuelve también avisos por fila.
export function rowsToProducts(rows, st) {
  const warn = [];
  const groups = new Map();
  rows.forEach((r, i) => {
    const handle = slugify(get(r, 'Handle', 'slug') || get(r, 'Title', 'titulo', 'título', 'nombre'));
    if (!handle) { warn.push(`Fila ${i + 2}: sin título ni handle, se omite.`); return; }
    if (!groups.has(handle)) groups.set(handle, []);
    groups.get(handle).push({ r, line: i + 2 });
  });
  const colByTitle = t => st.collections.find(c => c.title.toLowerCase() === String(t).toLowerCase())?.id;
  const products = [];
  for (const [handle, list] of groups) {
    const head = list[0].r;
    const title = get(head, 'Title', 'titulo', 'título', 'nombre');
    if (!title) { warn.push(`Fila ${list[0].line}: «${handle}» no tiene título, se omite.`); continue; }
    const optNames = [1, 2, 3].map(k => get(head, `Option${k} Name`)).filter(n => n && n !== 'Title');
    const images = []; const variants = [];
    for (const { r, line } of list) {
      const src = get(r, 'Image Src', 'imagen', 'image');
      if (src && !images.some(x => x.src === src)) images.push({ src, alt: get(r, 'Image Alt Text'), pos: num(get(r, 'Image Position')) ?? 99 });
      const price = num(get(r, 'Variant Price', 'precio', 'price'));
      const hasVar = price !== null || get(r, 'Variant SKU', 'sku') || get(r, 'Option1 Value');
      if (!hasVar) continue;
      if (price === null) warn.push(`Fila ${line}: «${title}» sin precio, queda en 0.`);
      const options = {}; optNames.forEach((n, k) => { const v = get(r, `Option${k + 1} Value`); if (v) options[n] = v; });
      variants.push({ id: uid('v'), options, price: price ?? 0, compareAt: num(get(r, 'Variant Compare At Price', 'precio_antes', 'compare_at')) || null, stock: Math.max(0, num(get(r, 'Variant Inventory Qty', 'stock', 'inventario', 'cantidad')) ?? 0), sku: get(r, 'Variant SKU', 'sku'), image: get(r, 'Variant Image'), cost: num(get(r, 'Cost per item', 'costo', 'cost')) ?? undefined });
    }
    images.sort((a, b) => a.pos - b.pos);
    const status = STATUS_IN[get(head, 'Status', 'estado').toLowerCase()] || (get(head, 'Published').toUpperCase() === 'FALSE' ? 'borrador' : 'activo');
    const multi = optNames.length && variants.length > 1;
    const v0 = variants[0] || { price: 0, stock: 0, sku: '', compareAt: null };
    const supplierName = get(head, 'proveedor', 'supplier');
    const p = {
      id: uid('p'), slug: handle, title, description: htmlToText(get(head, 'Body (HTML)', 'descripcion', 'descripción', 'description')),
      vendor: get(head, 'Vendor', 'marca'), type: get(head, 'Type', 'tipo', 'Product Category'), tags: get(head, 'Tags', 'etiquetas').split(',').map(t => t.trim()).filter(Boolean),
      status, price: multi ? Math.min(...variants.map(v => v.price)) : v0.price, compareAt: multi ? null : v0.compareAt, cost: v0.cost ?? 0, sku: multi ? '' : v0.sku, stock: multi ? variants.reduce((a, v) => a + v.stock, 0) : v0.stock,
      images: images.map(({ src, alt }) => ({ src, alt })), image: images[0]?.src || '',
      collection: colByTitle(get(head, 'Collection', 'coleccion', 'colección')) || st.collections[0]?.id || '',
      supplierId: supplierName ? (st.suppliers || []).find(s => s.name.toLowerCase() === supplierName.toLowerCase())?.id : undefined,
      seoTitle: get(head, 'SEO Title'), seoDesc: get(head, 'SEO Description'),
    };
    if (multi) { p.options = optNames.map(n => ({ name: n, values: [...new Set(variants.map(v => v.options[n]).filter(Boolean))] })); p.variants = variants.map(({ cost, ...v }) => ({ ...v, ...(cost !== undefined ? { cost } : {}) })); }
    products.push(p);
  }
  return { products, warn };
}
