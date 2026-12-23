// Exportar a Odoo: CSV con nombres técnicos de campos, que el importador de Odoo reconoce solo.
// Cada registro lleva un id externo (columna «id»), así volver a importar actualiza en vez de duplicar
// y los pedidos encuentran su producto y su cliente sin depender del nombre.
import { toCsv, download } from './csv.js';

export const ODOO_LABEL = { productos: 'productos', clientes: 'clientes', pedidos: 'pedidos' };

const safe = s => String(s || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
const prodXid = (p, v) => 'nexlora.prod_' + safe(p.id) + (v ? '_' + safe(v.id) : '');
const custXid = c => 'nexlora.cliente_' + safe(c.id);
const varName = (p, v) => v ? `${p.title} (${Object.values(v.options || {}).join(', ')})` : p.title;
const day = iso => { const d = new Date(iso || Date.now()); return isNaN(d) ? '' : d.toISOString().slice(0, 19).replace('T', ' '); };

export function odooRows(state, kind) {
  if (kind === 'productos') {
    const rows = [['id', 'name', 'default_code', 'list_price', 'standard_price', 'barcode', 'description_sale', 'sale_ok', 'active']];
    for (const p of state.products || []) {
      const list = (p.variants || []).length ? p.variants.map(v => [p, v]) : [[p, null]];
      for (const [x, v] of list) rows.push([
        prodXid(x, v), varName(x, v), (v?.sku || x.sku || '') || prodXid(x, v).slice(8),
        v?.price ?? x.price ?? 0, x.cost ?? '', v?.barcode || x.barcode || '',
        String(x.description || '').slice(0, 2000), 'True', x.status === 'archivado' ? 'False' : 'True',
      ]);
    }
    return rows;
  }
  if (kind === 'clientes') {
    const rows = [['id', 'name', 'email', 'phone', 'city', 'country_id', 'customer_rank', 'comment']];
    for (const c of state.customers || []) rows.push([custXid(c), c.name || c.email || 'Cliente', c.email || '', c.phone || '', c.city || '', 'Colombia', 1, (c.tags || []).join(', ')]);
    return rows;
  }
  if (kind === 'pedidos') {
    // Formato de varias filas: la primera fila trae el pedido y la primera línea; las demás, solo la línea.
    const rows = [['client_order_ref', 'partner_id/id', 'date_order', 'note', 'order_line/product_id/id', 'order_line/name', 'order_line/product_uom_qty', 'order_line/price_unit']];
    const byId = Object.fromEntries((state.products || []).map(p => [p.id, p]));
    const custs = new Set((state.customers || []).map(c => c.id));
    for (const o of state.orders || []) {
      if (o.payment === 'cancelado' || !custs.has(o.customerId) || !(o.items || []).length) continue;
      o.items.forEach((i, k) => {
        const p = byId[i.productId];
        const v = p && (p.variants || []).length ? (p.variants.find(x => x.id === i.variantId) || p.variants[0]) : null;
        const line = [p ? prodXid(p, v) : '', i.title || p?.title || 'Producto', i.qty || 1, i.price ?? 0];
        rows.push(k === 0 ? ['Nexlora #' + (o.number ?? o.id), custXid({ id: o.customerId }), day(o.createdAt), o.notes || '', ...line] : ['', '', '', '', ...line]);
      });
    }
    return rows;
  }
  return [];
}

// Devuelve cuántos registros salieron (sin contar el encabezado).
export function downloadOdoo(state, kind) {
  const rows = odooRows(state, kind);
  download(`odoo-${kind}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  return kind === 'pedidos' ? rows.slice(1).filter(r => r[0]).length : rows.length - 1;
}
