// Fecha en que vuelve un producto agotado: sale de las órdenes de compra enviadas que aún no llegan.
// En la tienda pública no viajan las órdenes (son privadas); publicDoc copia solo la fecha en p.restockAt.
const OPEN = ['enviada', 'parcial'];

export function restockAt(st, productId, variantId) {
  const p = (st.products || []).find(x => x.id === productId);
  if (!st.purchaseOrders?.length) {
    const v = variantId && p?.variants?.find(x => x.id === variantId);
    return (v ? v.restockAt : p?.restockAt) || null;
  }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dates = st.purchaseOrders
    .filter(po => OPEN.includes(po.status) && po.expectedAt && new Date(po.expectedAt) >= today)
    .filter(po => po.items.some(i => i.productId === productId && (!variantId || !i.variantId || i.variantId === variantId) && (i.qty || 0) > (i.received || 0)))
    .map(po => po.expectedAt).sort();
  return dates[0] || null;
}

export function restockText(iso) {
  if (!iso) return '';
  const d = new Date(iso); const t = new Date(); t.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - t) / 864e5);
  if (days <= 0) return 'hoy';
  if (days === 1) return 'mañana';
  return 'el ' + d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
}
