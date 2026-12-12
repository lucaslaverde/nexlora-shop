// Cotizaciones a medida (impresión 3D): contacto + oportunidad + tarea para responder + evento.
// La misma función corre en el modo demo y cuando el panel incorpora lo que llega de la tienda real.
import { uid } from '../seed.js';
import { ensureContact, log, moveDeal, createTask, addTag } from './engine.js';
import { quoteEstimate, MATERIALS, SHAPES, INFILL, SPEED } from '../commerce/print3d.js';

const PIPE = { id: 'cotiz', name: 'Cotizaciones 3D', stages: [{ id: 'nueva', name: 'Nueva solicitud' }, { id: 'revisando', name: 'Revisando modelo' }, { id: 'enviada', name: 'Cotización enviada' }, { id: 'aprobada', name: 'Aprobada · imprimiendo' }, { id: 'compro', name: 'Entregada y pagada' }, { id: 'perdido', name: 'No siguió' }] };

// Lo que llega de afuera no es confiable: se limpian los campos y el precio se recalcula aquí.
export function cleanQuote(st, raw = {}) {
  const pick = (v, obj, def) => (Object.prototype.hasOwnProperty.call(obj, v) ? v : def);
  const q = {
    idea: String(raw.idea || '').slice(0, 300), link: /^https?:\/\/\S+$/.test(String(raw.link || '')) ? String(raw.link).slice(0, 300) : '',
    height: Math.min(60, Math.max(1, Number(raw.height) || 10)), shape: pick(raw.shape, SHAPES, 'normal'), material: pick(raw.material, MATERIALS, 'PLA'),
    color: String(raw.color || '').slice(0, 30), infill: pick(raw.infill, INFILL, 'normal'), qty: Math.min(500, Math.max(1, Math.round(Number(raw.qty) || 1))), speed: pick(raw.speed, SPEED, 'normal'),
  };
  const e = quoteEstimate(st.settings, q);
  return { ...q, grams: e.grams, hours: e.hours, low: e.low, high: e.high, unit: e.unit, days: e.days };
}

export function submitQuote(st, contact, raw) {
  const q = cleanQuote(st, raw);
  if (!st.pipelines?.some(p => p.id === 'cotiz')) (st.pipelines ||= []).unshift(structuredClone(PIPE));
  const c = ensureContact(st, { name: contact.name, phone: contact.phone, email: contact.email, city: contact.city, source: 'Cotizador 3D', tags: ['cotizacion-3d'], untrusted: !!contact.untrusted });
  addTag(st, c.id, 'cotizacion-3d');
  st.quotes ||= [];
  const item = { id: uid('q'), contactId: c.id, at: new Date().toISOString(), status: 'nueva', ...q };
  st.quotes.unshift(item);
  if (st.quotes.length > 1000) st.quotes.length = 1000;
  const title = `${q.qty > 1 ? q.qty + ' × ' : ''}${q.idea.slice(0, 50) || 'Pieza a medida'}`;
  const deal = moveDeal(st, { pipelineId: 'cotiz', stageId: 'nueva', contactId: c.id, title, value: Math.round((q.low + q.high) / 2) });
  item.dealId = deal.id;
  createTask(st, { kind: 'general', title: `🧩 Responder cotización: ${title}`, contactId: c.id, dealId: deal.id, due: new Date(Date.now() + 864e5).toISOString() });
  log(st, 'cotizacion_recibida', c.id, { idea: q.idea, modelo: q.link || undefined, medidas: `${q.height} cm · ${SHAPES[q.shape].label.split(' (')[0]}`, material: `${q.material} · ${q.color || 'color libre'} · relleno ${q.infill}`, cantidad: q.qty, entrega: SPEED[q.speed].label, rango: `$${q.low.toLocaleString('es-CO')} – $${q.high.toLocaleString('es-CO')}` });
  return { contact: c, quote: item };
}
