// Operaciones sobre pedidos (como en Shopify): historial, envío con guía, cancelar y reembolsar
// devolviendo el inventario. Todo funciona dentro de mutate(st => …).
import { log } from '../crm/engine.js';
import { logStock } from './Inventory.jsx';

export const CARRIERS = ['Servientrega', 'Interrapidísimo', 'Coordinadora', 'Envía', 'TCC', 'Deprisa', '99 Minutos', 'Mensajero propio', 'Otra'];

export function note(order, text, by = 'Tú') {
  (order.timeline ||= []).unshift({ at: new Date().toISOString(), text, by });
}

// Devuelve unidades al inventario (producto o variante).
export function restock(st, items, ref = '') {
  for (const it of items) {
    const p = st.products.find(x => x.id === it.productId);
    if (!p || !(it.qty > 0)) continue;
    if (it.variantId && p.variants?.length) {
      const v = p.variants.find(x => x.id === it.variantId);
      if (v) v.stock = (Number(v.stock) || 0) + it.qty;
      p.stock = p.variants.reduce((a, x) => a + (Number(x.stock) || 0), 0);
      logStock(st, { productId: p.id, variantId: it.variantId, delta: it.qty, after: v?.stock, reason: 'Devolución', ref: ref });
    } else { p.stock = (Number(p.stock) || 0) + it.qty; logStock(st, { productId: p.id, delta: it.qty, after: p.stock, reason: 'Devolución', ref }); }
  }
}

// Entregado: cierra el envío. En contra entrega, "y cobrado" registra el pago.
export function deliver(st, id, { collect = false } = {}) {
  const o = st.orders.find(x => x.id === id);
  if (!o || !['enviado', 'preparado'].includes(o.fulfillment)) return;
  o.fulfillment = 'entregado'; o.deliveredAt = new Date().toISOString();
  note(o, collect ? 'Entregado y cobrado.' : 'Entregado.');
  log(st, 'pedido_entregado', o.customerId, { pedido: o.number, orderId: o.id });
  if (collect && o.payment !== 'pagado') { o.payment = 'pagado'; if (o.codStatus) o.codStatus = 'confirmado'; log(st, 'pedido_pagado', o.customerId, { pedido: o.number, total: o.total, orderId: o.id }); }
}

export function ship(st, id, { carrier, tracking }) {
  const o = st.orders.find(x => x.id === id);
  if (!o) return;
  o.fulfillment = 'enviado'; o.shippedAt = new Date().toISOString();
  o.carrier = carrier || ''; o.tracking = (tracking || '').trim();
  note(o, `Enviado${carrier ? ' con ' + carrier : ''}${o.tracking ? ' · guía ' + o.tracking : ''}.`);
  log(st, 'pedido_enviado', o.customerId, { pedido: o.number, transportadora: carrier, guia: o.tracking });
}

export function cancel(st, id, { reason = '', putBack = true } = {}) {
  const o = st.orders.find(x => x.id === id);
  if (!o || o.fulfillment === 'cancelado') return;
  const canPutBack = putBack && !['enviado', 'entregado'].includes(o.fulfillment);
  if (canPutBack) restock(st, o.items.map(it => ({ ...it, qty: it.qty - (it.refunded || 0) })), 'Pedido #' + o.number + ' cancelado');
  o.fulfillment = 'cancelado'; o.cancelledAt = new Date().toISOString(); o.cancelReason = reason;
  if (o.payment === 'pendiente') o.payment = 'cancelado';
  note(o, `Pedido cancelado${reason ? ': ' + reason : ''}.${canPutBack ? ' Se devolvió el inventario.' : ''}`);
  log(st, 'pedido_cancelado', o.customerId, { pedido: o.number, motivo: reason });
}

// lines: [{ index, qty }] unidades devueltas; amount: dinero devuelto.
export function refund(st, id, { lines = [], amount = 0, putBack = true, reason = '' }) {
  const o = st.orders.find(x => x.id === id);
  if (!o) return;
  const back = lines.filter(l => l.qty > 0).map(l => ({ ...o.items[l.index], qty: l.qty }));
  if (putBack) restock(st, back, 'Reembolso pedido #' + o.number);
  for (const l of lines) if (l.qty > 0) o.items[l.index].refunded = (o.items[l.index].refunded || 0) + l.qty;
  const amt = Math.max(0, Math.min(Number(amount) || 0, o.total - (o.refunded || 0)));
  (o.refunds ||= []).push({ at: new Date().toISOString(), amount: amt, items: back.map(b => ({ title: b.title, qty: b.qty })), reason, restocked: putBack });
  o.refunded = o.refunds.reduce((a, r) => a + r.amount, 0);
  o.payment = o.refunded >= o.total ? 'reembolsado' : 'reembolso parcial';
  note(o, `Reembolso de $${Math.round(amt).toLocaleString('es-CO')}${back.length ? ` (${back.map(b => b.qty + ' × ' + b.title).join(', ')})` : ''}${reason ? ' · ' + reason : ''}.`);
  log(st, 'pedido_reembolsado', o.customerId, { pedido: o.number, monto: amt });
}

export const refundable = o => o.items.map((it, index) => ({ index, it, max: it.qty - (it.refunded || 0) }));
