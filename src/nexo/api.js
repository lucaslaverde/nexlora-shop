// Nexo · conexión con el servidor. Público (chat web de la tienda) y dueño (bandeja en vivo).
import { getConfig, publicSlug, rpc, sb, configFromUrl } from '../server/client.js';
import { mineKey } from '../storefront/tools.js';

export const NEXO = { name: 'Nexo', tagline: 'Atención al cliente de Nexlora' };
export const functionsUrl = () => (getConfig()?.url || '') + '/functions/v1/nexo';
export const webhookUrl = (slug, canal = '') => `${functionsUrl()}?tienda=${slug}${canal ? '&canal=' + canal : ''}`;

// ---------- Público: el visitante ----------
const VKEY = () => mineKey('nx-nexo-chat');
export function visitorSession() { try { return JSON.parse(localStorage.getItem(VKEY()) || 'null'); } catch { return null; } }
export function saveVisitor(s) { try { if (s) localStorage.setItem(VKEY(), JSON.stringify(s)); else localStorage.removeItem(VKEY()); } catch { /* */ } }

export async function chatStart(name = '', contact = {}) {
  const r = await rpc('chat_start', { p_slug: publicSlug(), p_name: name, p_contact: { ...contact, page: location.hash.slice(0, 200) } });
  const s = { thread: r.thread, token: r.token, after: 0, name };
  saveVisitor(s); return s;
}
export const chatPost = (s, text, bot = []) => rpc('chat_post', { p_slug: publicSlug(), p_thread: s.thread, p_token: s.token, p_text: text, p_bot: bot.map(b => ({ text: b.text, products: b.products || [] })) });
export const chatPoll = (s, after = 0) => rpc('chat_poll', { p_slug: publicSlug(), p_thread: s.thread, p_token: s.token, p_after: after });
// Foto o archivo del visitante: pasa por la Edge Function (revisa tipo, tamaño y el token del chat).
export async function chatUpload(s, file, caption = '') {
  const f = new FormData(); f.set('file', file); f.set('slug', publicSlug()); f.set('thread', s.thread); f.set('token', s.token); if (caption) f.set('caption', caption);
  let r; try { r = await fetch(`${functionsUrl()}?canal=subir`, { method: 'POST', headers: { apikey: getConfig().key }, body: f }); }
  catch { throw new Error('No se pudo enviar el archivo. Revisa tu conexión.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.ok) throw new Error(out.error || 'No se pudo enviar el archivo');
  return out;
}
// Seguir este chat en Nexo Web (con cuenta, desde cualquier aparato).
export const nexoClaimUrl = s => (configFromUrl() || !/^[0-9a-f-]{36}$/.test(s?.thread || '') ? '' : `./nexo.html#/reclamar?s=${encodeURIComponent(publicSlug())}&h=${encodeURIComponent(s.thread)}&t=${encodeURIComponent(s.token)}`);

// ---------- Dueño ----------
export async function pullMessages(shopId, after = 0) {
  const c = await sb(); const out = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await c.from('chat_messages').select('id, thread_id, dir, body, meta, status, created_at, chat_threads(id, channel, address, name, contact, last_in_at)')
      .eq('shop_id', shopId).gt('id', after).order('id').range(from, from + 499);
    if (error) throw error;
    out.push(...data);
    if (data.length < 500 || out.length >= 5000) return out;
  }
}
// Estados recientes (enviado → entregado → leído) de lo que salió en las últimas 48 h.
export async function pullStatuses(shopId) {
  const c = await sb();
  const { data, error } = await c.from('chat_messages').select('id, status, meta').eq('shop_id', shopId).eq('dir', 'out').gt('created_at', new Date(Date.now() - 48 * 36e5).toISOString()).limit(1000);
  if (error) throw error; return data;
}
// Avisa al instante de cada mensaje nuevo o cambio de estado. Devuelve la función para apagarlo.
export async function subscribe(shopId, onChange) {
  const c = await sb();
  const ch = c.channel('nexo-' + shopId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages', filter: `shop_id=eq.${shopId}` }, () => onChange())
    .subscribe();
  return () => { c.removeChannel(ch); };
}

// Enviar desde el panel. El chat web se escribe directo (RLS); WhatsApp, SMS y correo pasan por la
// Edge Function, que tiene los tokens. `thread` = hilo existente; `to` = { channel, address, name } para iniciar.
export async function ownerSend(shop, { thread, channel, to, text, template, subject, by, auto }) {
  const c = await sb();
  if (channel === 'web' && thread) {
    const { data, error } = await c.from('chat_messages').insert({ shop_id: shop.id, thread_id: thread, dir: 'out', body: text, meta: { by: by || 'Yo', ...(auto ? { auto: true } : {}) } }).select('id, status, created_at').single();
    if (error) throw error;
    return { message: data, thread };
  }
  const { data: { session } } = await c.auth.getSession();
  if (!session) throw new Error('Inicia sesión de nuevo.');
  let r;
  try { r = await fetch(`${functionsUrl()}?tienda=${shop.slug}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token, apikey: getConfig().key }, body: JSON.stringify({ action: 'send', thread, to, text, template, subject, by, auto }) }); }
  catch { throw new Error('No se pudo llegar al servidor de mensajes. ¿Está desplegada la función «nexo»?'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.ok) throw new Error(out.error || (r.status === 404 ? 'La función «nexo» no está desplegada en Supabase.' : 'El servidor respondió ' + r.status));
  return out;
}
export async function channelStatus(shop) {
  const c = await sb(); const { data: { session } } = await c.auth.getSession();
  const r = await fetch(`${functionsUrl()}?tienda=${shop.slug}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session?.access_token, apikey: getConfig().key }, body: JSON.stringify({ action: 'ping' }) });
  if (!r.ok) throw new Error(r.status === 404 ? 'La función «nexo» aún no está desplegada.' : 'El servidor respondió ' + r.status);
  return r.json();
}
// Comprobar un canal de verdad contra Meta o Twilio (solo el dueño) y arreglos de un clic. Función «business».
async function bizAction(accion, body) {
  const c = await sb(); const { data: { session } } = await c.auth.getSession();
  let r; try { r = await fetch(`${getConfig()?.url || ''}/functions/v1/business?accion=${accion}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session?.access_token, apikey: getConfig().key }, body: JSON.stringify(body) }); }
  catch { throw new Error('No se pudo hablar con el servidor. Revisa tu conexión e intenta de nuevo.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.ok) throw new Error(out.error || 'El servidor respondió ' + r.status + '. Intenta de nuevo.');
  return out;
}
export const channelCheck = (shop, canal) => bizAction('comprobar', { shop: shop.id, canal });
export const channelFix = (shop, que) => bizAction('arreglar', { shop: shop.id, que });
// Números reales de Twilio (solo el dueño): action = numbers-search | numbers-mine | numbers-buy | numbers-link.
export async function twilioNumbers(shop, action, args = {}) {
  const c = await sb(); const { data: { session } } = await c.auth.getSession();
  let r; try { r = await fetch(`${functionsUrl()}?tienda=${shop.slug}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session?.access_token, apikey: getConfig().key }, body: JSON.stringify({ action, ...args }) }); }
  catch { throw new Error('No se pudo hablar con el servidor. Revisa tu conexión.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.ok) throw new Error(out.error || (r.status === 404 ? 'La función «nexo» aún no está desplegada.' : 'El servidor respondió ' + r.status));
  return out;
}
