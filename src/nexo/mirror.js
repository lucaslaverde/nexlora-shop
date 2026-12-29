// Nexo · espejo de los chats del servidor en el CRM del panel (state.conversations).
// Así la bandeja de siempre (asignar, notas, respuestas rápidas, ficha del cliente, flujos)
// funciona igual para el chat web, WhatsApp, SMS y correo.
import { ensureContact, log, moveDeal } from '../crm/engine.js';
import { uid } from '../seed.js';
import { hiddenPhone, threadName } from './who.js';

export const CHANNEL_SOURCE = { web: 'Chat web', whatsapp: 'WhatsApp', sms: 'SMS', email: 'Correo', messenger: 'Messenger', instagram: 'Instagram' };
const localPhone = a => String(a || '').replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '');

// Meta mostró (o cambió) el celular de un chat que ya estaba: se guarda en su ficha, o se pasa a la del cliente que ya lo tenía.
function phoneKnown(st, cv, th) {
  cv.address = th.address; if (hiddenPhone(th)) return;
  const phone = localPhone(th.address); const mine = st.customers.find(c => c.id === cv.contactId);
  if (mine?.phone) return;
  const known = st.customers.find(c => c !== mine && c.phone && localPhone(c.phone) === phone);
  if (known) cv.contactId = known.id; else if (mine) mine.phone = phone;
}

function convFor(st, th) {
  st.conversations ||= [];
  let cv = st.conversations.find(c => c.serverThread === th.id);
  if (cv) { if (th.channel === 'whatsapp' && cv.address !== th.address) phoneKnown(st, cv, th); return cv; }
  let contact;
  if (th.channel !== 'whatsapp' || hiddenPhone(th)) { // sin celular no hay con qué unirlo a un cliente
    const anon = hiddenPhone(th) ? threadName(th) : '';
    // Lo que escribe un visitante (nombre, celular, correo) no está verificado: NO se une a un
    // cliente existente, para que nadie pueda hacerse pasar por otro. Se guarda como «dice ser».
    // El remitente de un correo o de un SMS también se puede falsificar: tampoco se une a un cliente existente.
    // Solo WhatsApp (Meta autentica el número) se une automáticamente.
    contact = ensureContact(st, { name: th.name || anon || (th.channel === 'email' ? th.address.split('@')[0] : th.channel === 'sms' ? '+' + th.address : 'Visitante web ' + th.id.slice(0, 4)), source: CHANNEL_SOURCE[th.channel], lead: false, untrusted: true, email: undefined, phone: undefined, _fresh: uid('x') });
    if (contact.phone || contact.email) { // ensureContact sin datos puede reutilizar: crear aparte
      contact = { id: uid('c'), name: th.name || anon || (th.channel === 'email' ? th.address.split('@')[0] : th.channel === 'sms' ? '+' + th.address : 'Visitante web'), email: '', phone: '', tags: [], source: CHANNEL_SOURCE[th.channel], createdAt: new Date().toISOString() };
      st.customers.unshift(contact);
    }
  } else {
    const info = th.channel === 'email' ? { email: th.address } : { phone: localPhone(th.address) };
    contact = ensureContact(st, { ...info, name: th.name || (th.channel === 'email' ? th.address.split('@')[0] : '+' + th.address), source: CHANNEL_SOURCE[th.channel], lead: false, untrusted: true });
  }
  // Si ya había una conversación local de ese cliente y canal (por ejemplo del modo demo), se reutiliza.
  cv = st.conversations.find(c => c.contactId === contact.id && c.channel === th.channel && !c.serverThread);
  if (!cv) { cv = { id: uid('cv'), contactId: contact.id, channel: th.channel, status: 'abierta', unread: 0, messages: [], updatedAt: new Date().toISOString() }; st.conversations.unshift(cv); }
  cv.serverThread = th.id; cv.address = th.address;
  if (th.channel === 'web' && (th.contact?.phone || th.contact?.email)) cv.claimed = { phone: th.contact.phone || '', email: th.contact.email || '' };
  if (th.channel === 'email') cv.claimed = { phone: '', email: th.address };
  if (th.channel === 'sms') cv.claimed = { phone: th.address, email: '' };
  return cv;
}

// «bot-web»: respuesta que armó el navegador del visitante. Tipo propio para que nada (IA, métricas)
// la tome como palabra de la tienda.
const FROM = { in: 'cliente', note: 'nota' }; // note: nota interna escrita en Nexo Web

// rows = filas de chat_messages con su chat_threads. Devuelve el estado (mutado) y cuántos mensajes nuevos de clientes entraron.
export function applyServerMessages(st, rows) {
  st.nexoSync ||= { lastId: 0 };
  let fresh = 0;
  for (const r of rows) {
    st.nexoSync.lastId = Math.max(st.nexoSync.lastId, r.id);
    const th = r.chat_threads; if (!th) continue;
    const cv = convFor(st, th);
    if (cv.messages.some(m => m.srvId === r.id)) continue;
    if (r.dir === 'out') {
      // Lo que mandó el panel ya está en la lista (esperando confirmación): solo se le pone el id.
      const mine = cv.messages.find(m => m.sending && !m.srvId && m.text === r.body);
      if (mine) { mine.srvId = r.id; mine.status = r.status; delete mine.sending; continue; }
    }
    const from = r.dir === 'bot' ? (r.meta?.browser ? 'bot-web' : 'asistente') : FROM[r.dir] || (r.meta?.auto || r.meta?.template ? 'tienda' : 'asesor');
    const msg = { from, text: r.body, at: r.created_at, srvId: r.id, ...(r.dir === 'out' ? { status: r.status } : {}), ...(r.meta?.template ? { template: r.meta.template } : {}),
      ...(r.meta?.auto ? { workflow: 'Respuesta automática' } : {}), ...(r.meta?.by && (r.dir === 'out' || r.dir === 'note') ? { by: r.meta.by } : {}), ...(Array.isArray(r.meta?.products) && r.meta.products.length ? { products: r.meta.products.filter(x => typeof x === 'string').slice(0, 6) } : {}),
      ...(r.dir === 'bot' && r.meta?.browser ? { browserBot: true } : {}),
      ...(r.meta?.type && r.meta.type !== 'text' ? { media: r.meta.type } : {}), ...(r.meta?.error ? { error: r.meta.error } : {}) };
    // En orden por fecha (los mensajes pueden llegar desordenados entre canales).
    const i = cv.messages.findIndex(m => m.at > msg.at && m.from !== 'nota');
    if (i < 0) cv.messages.push(msg); else cv.messages.splice(i, 0, msg);
    if (msg.at > cv.updatedAt) cv.updatedAt = msg.at;
    if (r.dir === 'in') {
      fresh++;
      cv.unread = (cv.unread || 0) + 1;
      if (cv.stage === 'cerrada') cv.stage = 'abierta';
      log(st, 'chat_recibido', cv.contactId, { canal: cv.channel, texto: r.body.slice(0, 200) });
      if (cv.messages.filter(m => m.from === 'cliente').length === 1) moveDeal(st, { pipelineId: 'chat', stageId: 'nuevo', contactId: cv.contactId, title: CHANNEL_SOURCE[cv.channel] });
    }
  }
  return fresh;
}

export function applyStatuses(st, rows) {
  const by = new Map(rows.map(r => [r.id, r]));
  let changed = false;
  for (const cv of st.conversations || []) for (const m of cv.messages) {
    const r = m.srvId && by.get(m.srvId);
    if (r && r.status !== m.status) { m.status = r.status; if (r.meta?.error) m.error = r.meta.error; changed = true; }
  }
  return changed;
}
