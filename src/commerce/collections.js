// Colecciones manuales y automáticas (como las «smart collections» de Shopify).
// Manual: el producto la tiene como colección principal (p.collection) o en p.collections.
// Automática: se llena sola con reglas (etiqueta, tipo, marca, precio, inventario, oferta, título, proveedor).
const norm = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const stockOf = p => (p.variants?.length ? p.variants.reduce((a, v) => a + (Number(v.stock) || 0), 0) : Number(p.stock) || 0);

export const RULE_FIELDS = [
  { id: 'tag', label: 'Etiqueta', ops: ['eq', 'neq'] },
  { id: 'type', label: 'Tipo de producto', ops: ['eq', 'neq', 'contains'] },
  { id: 'vendor', label: 'Marca', ops: ['eq', 'neq'] },
  { id: 'title', label: 'Título', ops: ['contains', 'eq'] },
  { id: 'price', label: 'Precio', ops: ['lt', 'gt'], num: true },
  { id: 'stock', label: 'Inventario', ops: ['gt', 'lt'], num: true },
  { id: 'sale', label: 'En oferta (precio antes)', ops: ['is'] },
  { id: 'supplier', label: 'Proveedor', ops: ['eq', 'neq'] },
];
export const OPS = { eq: 'es igual a', neq: 'no es', contains: 'contiene', lt: 'es menor a', gt: 'es mayor a', is: 'sí' };

function test(p, r) {
  const v = r.value;
  switch (r.field) {
    case 'tag': { const has = (p.tags || []).some(t => norm(t) === norm(v)); return r.op === 'neq' ? !has : has; }
    case 'type': case 'vendor': case 'title': {
      const x = norm(p[r.field]);
      return r.op === 'neq' ? x !== norm(v) : r.op === 'contains' ? x.includes(norm(v)) : x === norm(v);
    }
    case 'price': return r.op === 'lt' ? p.price < Number(v) : p.price > Number(v);
    case 'stock': return r.op === 'lt' ? stockOf(p) < Number(v) : stockOf(p) > Number(v);
    case 'sale': return p.compareAt > p.price || (p.variants || []).some(x => x.compareAt > x.price);
    case 'supplier': return r.op === 'neq' ? p.supplierId !== v : p.supplierId === v;
    default: return false;
  }
}

export const isAuto = col => !!col?.rules?.length;

export function inCollection(state, p, colId) {
  const col = (state.collections || []).find(c => c.id === colId);
  if (isAuto(col)) return col.match === 'any' ? col.rules.some(r => test(p, r)) : col.rules.every(r => test(p, r));
  return p.collection === colId || (p.collections || []).includes(colId);
}

export const productsIn = (state, colId) => state.products.filter(p => inCollection(state, p, colId));
