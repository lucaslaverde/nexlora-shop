// Seguimiento del pedido para el cliente (como la "página de estado del pedido" de Shopify):
// enlace privado con token, línea de tiempo, enlace a la transportadora y datos seguros para mostrar.

// Página de rastreo de cada transportadora. Si la transportadora acepta la guía en la URL, se usa;
// si no, se abre su página de rastreo y se muestra la guía para copiarla.
export const CARRIER_LINKS = {
  Servientrega: g => `https://www.servientrega.com/wps/portal/rastreo-envio?id=${encodeURIComponent(g)}`,
  'Interrapidísimo': () => 'https://interrapidisimo.com/sigue-tu-envio/',
  Coordinadora: g => `https://coordinadora.com/rastreo/rastreo-de-guia/detalle-de-rastreo-de-guia/?guia=${encodeURIComponent(g)}`,
  'Envía': () => 'https://envia.co/',
  TCC: () => 'https://tcc.com.co/courier/mensajeria/rastrear-envio/',
  Deprisa: () => 'https://www.deprisa.com/Tracking/',
  '99 Minutos': g => `https://tracking.99minutos.com/search/${encodeURIComponent(g)}`,
};
export const trackUrl = o => (o?.carrier && o.tracking && CARRIER_LINKS[o.carrier] ? CARRIER_LINKS[o.carrier](o.tracking) : '');

export function newToken() {
  const a = new Uint8Array(12);
  (globalThis.crypto?.getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; }));
  return [...a].map(x => x.toString(36).padStart(2, '0').slice(-2)).join('');
}

// Enlace que se le manda al cliente (sirve en demo y con servidor: ?tienda=slug se conserva).
export function statusLink(o, base = location.href.split('#')[0]) {
  if (!o?.token) return '';
  return `${base}#/tienda/pedido/${o.number}/${o.token}`;
}

// Pasos que ve el cliente. done = ya pasó; at = fecha.
export function orderSteps(o) {
  if (o.fulfillment === 'cancelado') return [
    { key: 'recibido', label: 'Pedido recibido', at: o.createdAt, done: true },
    { key: 'cancelado', label: 'Pedido cancelado', at: o.cancelledAt, done: true, bad: true, text: o.cancelReason ? 'Motivo: ' + o.cancelReason : '' },
  ];
  const cod = o.paymentMethod === 'contraentrega';
  const confirmed = cod ? o.codStatus === 'confirmado' || ['preparado', 'enviado', 'entregado'].includes(o.fulfillment) : o.payment === 'pagado' || ['preparado', 'enviado', 'entregado'].includes(o.fulfillment);
  return [
    { key: 'recibido', label: 'Pedido recibido', at: o.createdAt, done: true },
    { key: 'confirmado', label: cod ? 'Pedido confirmado' : 'Pago confirmado', done: confirmed, text: confirmed ? '' : cod ? 'Te escribiremos por WhatsApp para confirmar.' : o.paymentMethod === 'transferencia' ? 'Esperando tu transferencia.' : 'Esperando el pago.' },
    { key: 'preparado', label: 'Preparando tu pedido', done: ['preparado', 'enviado', 'entregado'].includes(o.fulfillment) },
    { key: 'enviado', label: 'En camino', at: o.shippedAt, done: ['enviado', 'entregado'].includes(o.fulfillment), text: o.carrier ? `${o.carrier}${o.tracking ? ' · guía ' + o.tracking : ''}` : '' },
    { key: 'entregado', label: 'Entregado', at: o.deliveredAt, done: o.fulfillment === 'entregado' },
  ];
}

// Lo único que sale hacia el cliente (sin costos, notas internas, riesgo ni etiquetas).
export function publicOrder(o, customer) {
  return {
    number: o.number, token: o.token, createdAt: o.createdAt, shippedAt: o.shippedAt, deliveredAt: o.deliveredAt, cancelledAt: o.cancelledAt, cancelReason: o.cancelReason,
    items: (o.items || []).map(i => ({ title: i.title, qty: i.qty, price: i.price, image: i.image, tierOff: i.tierOff || 0, productId: i.productId, variantId: i.variantId })),
    subtotal: o.subtotal, shipping: o.shipping, discount: o.discount, total: o.total, refunded: o.refunded || 0, code: o.code,
    payment: o.payment, fulfillment: o.fulfillment, paymentMethod: o.paymentMethod, codStatus: o.codStatus,
    carrier: o.carrier, tracking: o.tracking, city: o.city, department: o.department, address: o.address,
    name: customer?.name || o.customer?.name || '',
  };
}

// "Buscar mi pedido": número + correo o celular (últimos 10 dígitos).
const digits = t => String(t || '').replace(/\D/g, '').slice(-10);
export function findOrder(st, number, contact) {
  const o = st.orders.find(x => String(x.number) === String(number).replace(/\D/g, ''));
  if (!o) return null;
  const c = st.customers.find(x => x.id === o.customerId) || o.customer || {};
  const v = String(contact || '').trim().toLowerCase();
  if (!v) return null;
  const ok = (v.includes('@') && (c.email || '').toLowerCase() === v) || (digits(v).length >= 7 && digits(c.phone) === digits(v));
  return ok ? o : null;
}
