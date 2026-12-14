// PQR: peticiones, quejas y reclamos (Ley 1480 art. 50 mod. Ley 2439 de 2024; garantía art. 58;
// datos personales Ley 1581 arts. 14-15). Cada solicitud tiene radicado, fecha y hora y un plazo de
// respuesta de 15 días hábiles (las consultas de datos personales, 10).
import { uid } from '../seed.js';
import { ensureContact, createTask, log, addTag } from './engine.js';
import { addBusinessDaysCO } from '../commerce/calendar.js';

export const PQR_KINDS = {
  peticion: { label: 'Petición', hint: 'Pides información, una factura o algo sobre tu compra.', days: 15 },
  queja: { label: 'Queja', hint: 'No te gustó la atención o el servicio.', days: 15 },
  reclamo: { label: 'Reclamo', hint: 'El producto, el cobro o la entrega no salió como debía.', days: 15 },
  garantia: { label: 'Garantía', hint: 'La pieza llegó con un defecto o se dañó sin mal uso.', days: 15 },
  retracto: { label: 'Retracto (devolver la compra)', hint: 'Te arrepentiste: 5 días hábiles desde que recibiste.', days: 15 },
  reversion: { label: 'Reversión del pago', hint: 'Pagaste en línea y hubo fraude, no llegó o no es lo que pediste.', days: 15 },
  datos: { label: 'Mis datos personales', hint: 'Conocer, corregir o borrar tus datos, o dejar de recibir mensajes.', days: 10 },
  felicitacion: { label: 'Felicitación o sugerencia', hint: 'Cuéntanos qué te gustó o qué mejorarías.', days: 15 },
};
export const PQR_STATUS = { radicada: 'Radicada', tramite: 'En trámite', respondida: 'Respondida', cerrada: 'Cerrada' };

export const newRadicado = () => 'PQR-' + new Date(Date.now() - 5 * 36e5).toISOString().slice(2, 10).replace(/-/g, '') + '-' + Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

// Crea la PQR en el CRM: contacto, tarea con vencimiento y evento en la ficha del cliente.
export function addPqr(st, it, { untrusted = false } = {}) {
  const kind = PQR_KINDS[it.kind] ? it.kind : 'peticion';
  st.pqrs ||= [];
  const radicado = it.radicado || newRadicado();
  if (st.pqrs.some(x => x.radicado === radicado)) return null;
  const at = it.at ? new Date(it.at).toISOString() : new Date().toISOString();
  const before = new Set(st.customers.map(x => x.id));
  const c = ensureContact(st, { name: String(it.name || 'Cliente').slice(0, 80), email: String(it.email || '').slice(0, 120), phone: String(it.phone || '').slice(0, 20), source: 'PQR', lead: false, untrusted });
  const due = addBusinessDaysCO(at, PQR_KINDS[kind].days).toISOString();
  const order = it.orderNumber ? st.orders.find(o => String(o.number) === String(it.orderNumber).replace(/\D/g, '')) : null;
  const q = { id: uid('pq'), radicado, kind, status: 'radicada', at, due, contactId: c.id, name: c.name, email: it.email || '', phone: it.phone || '',
    orderNumber: order ? order.number : (String(it.orderNumber || '').replace(/\D/g, '') || null), orderId: order?.id || null,
    message: String(it.message || '').slice(0, 2000), wants: String(it.wants || '').slice(0, 40), history: [{ at, by: 'cliente', text: 'Radicó la solicitud.' }] };
  st.pqrs.unshift(q);
  addTag(st, c.id, 'pqr');
  // Pedido de borrar datos o no recibir mensajes: si el contacto es nuevo se aplica ya; si ya existía y el
  // envío llegó sin verificar (tienda pública), el dueño confirma que es la misma persona antes de cambiarlo.
  const optOut = kind === 'datos' && /borr|elimin|supri|no (me )?(escrib|envi|mand)/i.test(q.message);
  if (optOut && (!untrusted || !before.has(c.id))) { c.marketing = false; c.whatsappOk = false; }
  else if (optOut) q.history.push({ at, by: 'sistema', text: 'Pide dejar de recibir mensajes o borrar sus datos: confirma que es el titular y desactiva el marketing en su ficha.' });
  createTask(st, { kind: 'pqr', title: `⚖️ Responder ${PQR_KINDS[kind].label.toLowerCase()} ${radicado}`, contactId: c.id, pqrId: q.id, due });
  log(st, 'pqr_radicada', c.id, { radicado, tipo: PQR_KINDS[kind].label, pedido: q.orderNumber || undefined });
  return q;
}

export const pqrOpen = q => q.status === 'radicada' || q.status === 'tramite';
