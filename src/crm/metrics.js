// Métricas del CRM, con las reglas de medición de Lucas (las mismas de sus tableros en GHL):
// - Ventas REALES = pedidos pagados. Los pendientes no se cancelan, pero no cuentan.
// - Prefijos: «Tienda ·» (pedidos), «Anuncios ·» (lo que reporta la plataforma de anuncios),
//   «Juntas ·» (mezcla de fuentes; siempre se dice que mezcla, ej. ROAS = ventas reales ÷ gasto).
// - Venta por anuncio = último clic con UTM de anuncio en los 7 días antes de la compra.
// - Ventas por chat = canal WhatsApp / Instagram / Chat web (no la tienda online).

import { attributedSource } from '../commerce/pricing.js';

export const CHAT_CHANNELS = ['WhatsApp', 'Instagram', 'Chat web'];
const T = iso => new Date(iso).getTime();
export const inRange = (iso, from, to = Date.now()) => { const t = T(iso); return t >= from && t <= to; };

// Ventana de 24 h de WhatsApp: abierta si el cliente escribió en las últimas 24 h.
export function window24(cv) {
  const last = [...(cv.messages || [])].reverse().find(m => m.from === 'cliente');
  if (!last) return { open: false, left: 0 };
  const left = T(last.at) + 864e5 - Date.now();
  return { open: left > 0, left: Math.max(0, left), lastAt: last.at };
}

// Tiempos de respuesta: para cada mensaje del cliente que abre un turno, cuánto tardó la
// primera respuesta (asistente, asesor o tienda). Separado por quién respondió.
export function responseTimes(conversations, from = 0) {
  const all = [], human = [], bot = [];
  let unanswered = 0;
  for (const cv of conversations || []) {
    let waiting = null;
    for (const m of cv.messages || []) {
      if (m.from === 'cliente') { if (!waiting) waiting = m; continue; }
      if (!waiting || !['asistente', 'asesor', 'tienda'].includes(m.from)) continue;
      if (T(waiting.at) >= from) {
        const d = Math.max(0, T(m.at) - T(waiting.at));
        all.push(d); (m.from === 'asistente' ? bot : human).push(d);
      }
      waiting = null;
    }
    if (waiting && T(waiting.at) >= from && cv.stage !== 'cerrada') unanswered++;
  }
  const med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  return { median: med(all), human: med(human), bot: med(bot), count: all.length, botShare: all.length ? bot.length / all.length : 0, unanswered };
}
export function fmtDuration(ms) {
  if (ms === null || ms === undefined) return '—';
  const m = Math.round(ms / 6e4);
  if (m < 1) return 'menos de 1 min';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h${m % 60 && h < 10 ? ' ' + (m % 60) + ' min' : ''}` : `${Math.round(h / 24)} días`;
}

// Resumen de la bandeja.
export function inboxStats(state) {
  const cvs = state.conversations || [];
  const open = cvs.filter(c => (c.stage || 'abierta') !== 'cerrada');
  return {
    open: open.length,
    unassigned: open.filter(c => !c.assignee).length,
    waiting: open.filter(c => c.messages.at(-1)?.from === 'cliente').length,
    pending: cvs.filter(c => c.stage === 'pendiente').length,
    approve: cvs.filter(c => c.messages.some(m => m.from === 'sugerencia')).length,
    window: cvs.filter(c => c.channel === 'whatsapp' && window24(c).open).length,
  };
}

// Ventas del período con las reglas de arriba.
export function salesSummary(state, from, to = Date.now()) {
  const os = state.orders.filter(o => inRange(o.createdAt, from, to));
  const paid = os.filter(o => o.payment === 'pagado');
  const sum = a => a.reduce((s, o) => s + o.total, 0);
  const chat = paid.filter(o => CHAT_CHANNELS.includes(o.channel));
  const ads = paid.filter(o => { const u = attributedSource(o); return u && /facebook|instagram|meta|fb|ig|google|tiktok/i.test(u.source); });
  const pending = os.filter(o => o.payment !== 'pagado' && o.payment !== 'reembolsado' && o.fulfillment !== 'cancelado');
  return { orders: os.length, paidN: paid.length, real: sum(paid), chat: sum(chat), chatN: chat.length, ads: sum(ads), adsN: ads.length, pending: sum(pending), pendingN: pending.length, aov: paid.length ? sum(paid) / paid.length : 0 };
}

// Embudo de WhatsApp (como el tablero «Campañas WhatsApp» de Devier): enviados → respondieron → compraron.
// Sin la API oficial no hay «leídos» ni «clics»: se muestran solo cuando existan datos.
export function whatsappFunnel(state, from) {
  const sent = (state.events || []).filter(e => e.type === 'whatsapp_enviado' && T(e.at) >= from);
  const who = new Map();
  for (const e of sent) if (!who.has(e.contactId) || T(e.at) < who.get(e.contactId)) who.set(e.contactId, T(e.at));
  let replied = 0, bought = 0, revenue = 0;
  for (const [cid, t0] of who) {
    if ((state.events || []).some(e => e.contactId === cid && e.type === 'chat_recibido' && T(e.at) > t0 && T(e.at) - t0 < 7 * 864e5)) replied++;
    const os = state.orders.filter(o => o.customerId === cid && o.payment === 'pagado' && T(o.createdAt) > t0 && T(o.createdAt) - t0 < 7 * 864e5);
    if (os.length) { bought++; revenue += os.reduce((s, o) => s + o.total, 0); }
  }
  const reads = sent.filter(e => e.data?.leido).length;
  return { messages: sent.length, people: who.size, reads: reads || null, replied, bought, revenue };
}

// Serie diaria (para gráficas). `get(order)` devuelve el valor de cada pedido.
export function dailySeries(items, dateOf, valueOf, days) {
  const out = [];
  const start = new Date(); start.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d0 = start.getTime() - i * 864e5, d1 = d0 + 864e5;
    out.push({ day: new Date(d0), value: items.filter(x => { const t = T(dateOf(x)); return t >= d0 && t < d1; }).reduce((s, x) => s + valueOf(x), 0) });
  }
  return out;
}
