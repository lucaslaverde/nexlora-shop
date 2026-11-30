// Campañas a un segmento por WhatsApp o email.
// Reglas: solo a quien acepta marketing; WhatsApp solo con plantilla aprobada por Meta y con
// el límite diario de conversaciones iniciadas por la empresa (250 si el negocio no está verificado).
import { uid } from '../seed.js';
import { segmentMembers } from './segments.js';
import { conversationFor, pushMessage, render, issueCode } from './engine.js';

export const WA_DAILY_LIMIT = 250;
export const FREQ_HOURS = 24; // como máximo un WhatsApp de marketing por persona cada 24 h

export function sentToday(state) {
  const today = new Date().toDateString();
  return (state.events || []).filter(e => e.type === 'whatsapp_enviado' && new Date(e.at).toDateString() === today).length;
}

// Devuelve quién recibiría la campaña y por qué se salta a los demás (para mostrarlo antes de enviar).
export function audience(state, camp) {
  const seg = state.segments.find(s => s.id === camp.segmentId);
  const members = segmentMembers(state, seg);
  const ok = []; const skipped = { sinPermiso: 0, sinCanal: 0, limite: 0, frecuencia: 0 };
  let left = WA_DAILY_LIMIT - sentToday(state);
  for (const c of members) {
    if (!c.marketing) { skipped.sinPermiso++; continue; }
    if (camp.channel === 'whatsapp' && String(c.phone || '').replace(/\D/g, '').length < 10) { skipped.sinCanal++; continue; }
    if (camp.channel === 'email' && !/\S+@\S+\.\S+/.test(c.email || '')) { skipped.sinCanal++; continue; }
    if (camp.channel === 'whatsapp') {
      // Meta frena (error 131049) los mensajes de marketing a quien ya recibió otro hace poco.
      const recent = (state.events || []).some(e => e.contactId === c.id && e.type === 'whatsapp_enviado' && Date.now() - new Date(e.at) < FREQ_HOURS * 36e5);
      if (recent) { skipped.frecuencia++; continue; }
      if (left <= 0) { skipped.limite++; continue; } left--;
    }
    ok.push(c);
  }
  return { members, ok, skipped };
}

export function sendCampaign(st, campId) {
  const camp = st.campaigns.find(c => c.id === campId);
  if (!camp || camp.status === 'enviada') return null;
  const tpl = st.templates.find(t => t.id === camp.template);
  if (camp.channel === 'whatsapp' && tpl?.status !== 'aprobada') throw new Error('La plantilla no está aprobada por Meta.');
  const { ok, skipped } = audience(st, camp);
  const now = new Date().toISOString();
  for (const c of ok) {
    const vars = { nombre: (c.name || '').split(' ')[0], tienda: st.settings.storeName, ciudad: c.city || '' };
    if (camp.codePct) vars.codigo = issueCode(st, { value: camp.codePct, days: camp.codeDays || 7, contactId: c.id, origin: 'campana:' + camp.id, prefix: 'CAMP' });
    if (camp.channel === 'whatsapp') {
      pushMessage(st, conversationFor(st, c.id, 'whatsapp'), 'tienda', render(tpl.body, vars), { template: tpl.name, campaign: camp.name });
      st.events.unshift({ id: uid('e'), at: now, type: 'whatsapp_enviado', contactId: c.id, data: { plantilla: tpl.name, campaña: camp.name, campaignId: camp.id } });
    } else {
      st.events.unshift({ id: uid('e'), at: now, type: 'email_enviado', contactId: c.id, data: { asunto: render(camp.subject, vars), campaña: camp.name, campaignId: camp.id } });
    }
  }
  camp.status = 'enviada'; camp.sentAt = now; camp.recipients = ok.map(c => c.id); camp.skipped = skipped;
  return camp;
}

// Resultado honesto: respuestas por chat y compras dentro de 7 días después del envío.
export function campaignResults(state, camp) {
  if (camp.status !== 'enviada') return null;
  const t0 = new Date(camp.sentAt).getTime();
  const ids = new Set(camp.recipients || []);
  const replied = new Set((state.events || []).filter(e => ids.has(e.contactId) && e.type === 'chat_recibido' && new Date(e.at).getTime() > t0).map(e => e.contactId));
  const orders = state.orders.filter(o => ids.has(o.customerId) && new Date(o.createdAt).getTime() > t0 && new Date(o.createdAt).getTime() - t0 <= 7 * 864e5);
  return { sent: ids.size, replied: replied.size, buyers: new Set(orders.map(o => o.customerId)).size, revenue: orders.filter(o => o.payment === 'pagado').reduce((s, o) => s + o.total, 0) };
}

export const newCampaign = () => ({ id: uid('cp'), name: 'Nueva campaña', segmentId: 'sg3', channel: 'whatsapp', template: 'wt5', subject: '', body: '', codePct: 10, codeDays: 7, status: 'borrador', createdAt: new Date().toISOString() });
