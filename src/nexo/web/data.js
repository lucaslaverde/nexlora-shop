// Nexo Web · datos. Misma sesión que el panel (Supabase Auth). Todo pasa por RLS o funciones del servidor.
import { getConfig, sb, errText, signOutHere } from '../../server/client.js';
import { functionsUrl } from '../api.js';

const must = ({ data, error }) => { if (error) throw new Error(errText(error)); return data; };
export const client = () => sb();
// Texto para buscar: sin tildes ni mayúsculas («gomez» encuentra «Gómez»).
export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export async function session() { const c = await sb(); return (await c.auth.getSession()).data.session; }
export async function call(name, args = {}) { const c = await sb(); return must(await c.rpc(name, args)); }

// ---------- Cuenta ----------
export async function signIn(email, password) { const c = await sb(); must(await c.auth.signInWithPassword({ email, password })); }
// Recuperar la contraseña: llega un enlace al correo que abre Nexo en «Crea tu contraseña nueva».
export async function resetPassword(email) { const c = await sb(); must(await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); }
export async function setPassword(password) { const c = await sb(); must(await c.auth.updateUser({ password })); }
export async function signUp(email, password, name) {
  const c = await sb();
  const d = must(await c.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } }));
  if (d.session && name) await saveProfile({ name });
  return d;
}
export const signOut = () => signOutHere();
export async function profile() { const c = await sb(); const u = (await c.auth.getUser()).data.user; if (!u) return null; const p = must(await c.from('nexo_profiles').select('name, phone').eq('user_id', u.id).maybeSingle()); return { id: u.id, email: u.email, name: p?.name || u.user_metadata?.name || '', phone: p?.phone || '' }; }
export async function saveProfile({ name, phone }) { const c = await sb(); const u = (await c.auth.getUser()).data.user; must(await c.from('nexo_profiles').upsert({ user_id: u.id, name: String(name || '').slice(0, 60), phone: String(phone || '').replace(/[^\d+]/g, '').slice(0, 20), updated_at: new Date().toISOString() })); }

// ---------- QR (computador) ----------
export const qrNew = () => call('nexo_qr_new', { p_ua: uaName() });
export const qrPoll = (id, secret) => call('nexo_qr_poll', { p_id: id, p_secret: secret });
export async function qrRedeem(token_hash) { const c = await sb(); must(await c.auth.verifyOtp({ token_hash, type: 'magiclink' })); }
// ---------- QR (celular que aprueba) ----------
export const qrInfo = id => call('nexo_qr_info', { p_id: id });
export const qrApprove = id => fn({ action: 'qr-approve', id });
export function uaName(ua = navigator.userAgent) {
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const o = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) && !/Mobile/.test(ua) ? 'Mac' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Linux/.test(ua) ? 'Linux' : '';
  return `${b}${o ? ' en ' + o : ''}`;
}

// ---------- Edge Function ----------
export async function fn(body, slug = '') {
  const s = await session(); if (!s) throw new Error('Inicia sesión de nuevo.');
  let r;
  try { r = await fetch(`${functionsUrl()}${slug ? '?tienda=' + encodeURIComponent(slug) : ''}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token, apikey: getConfig().key }, body: JSON.stringify(body) }); }
  catch { throw new Error('No hay conexión con el servidor de mensajes.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok || out.ok === false) throw new Error(out.error || 'El servidor respondió ' + r.status);
  return out;
}
export async function pushKey() { try { return (await (await fetch(functionsUrl())).json()).push || null; } catch { return null; } }

// ---------- Equipo / tiendas ----------
export const myShops = () => call('nexo_my_shops');
export const team = shop => call('nexo_team', { p_shop: shop });
export const inviteCreate = (shop, role, name) => call('nexo_invite_create', { p_shop: shop, p_role: role, p_name: name });
export const inviteInfo = t => call('nexo_invite_info', { p_token: t });
export const inviteAccept = t => call('nexo_invite_accept', { p_token: t });
export const inviteRevoke = (shop, id) => call('nexo_invite_revoke', { p_shop: shop, p_id: id });
// Niveles del equipo (los mismos que en la base de datos).
export const RANK = { 'dueño': 5, admin: 4, supervisor: 3, agente: 2, lector: 1 };
export const can = (role, n) => (RANK[role] || 0) >= n;
export const ROLE_LABEL = { 'dueño': 'Dueño', admin: 'Administrador', supervisor: 'Supervisor', agente: 'Asesor', lector: 'Solo lectura' };
export const ROLE_HELP = {
  admin: 'Todo lo del supervisor, más invitar, quitar y cambiar niveles',
  supervisor: 'Todo lo del asesor, más difusiones, respuestas rápidas y borrar cualquier tarea',
  agente: 'Responde, asigna y maneja tareas (borra solo las suyas)',
  lector: 'Ve los chats y las tareas, pero no escribe ni cambia nada',
};
export const memberRole = (shop, user, role) => call('nexo_member_role', { p_shop: shop, p_user: user, p_role: role });
export const memberRemove = (shop, user) => call('nexo_member_remove', { p_shop: shop, p_user: user });

// ---------- Chats del equipo ----------
const TH = 'id, shop_id, channel, address, name, contact, status, assignee, tags, pinned, unread, last_preview, last_at, last_in_at, customer_id';
export async function threads(shopIds) {
  const c = await sb();
  return must(await c.from('chat_threads').select(TH).in('shop_id', shopIds).order('last_at', { ascending: false }).limit(500));
}
export async function messages(thread, before = null) {
  const c = await sb();
  let qy = c.from('chat_messages').select('id, thread_id, shop_id, dir, body, meta, status, created_at, sender, reply_to, reaction').eq('thread_id', thread).order('id', { ascending: false }).limit(80);
  if (before) qy = qy.lt('id', before);
  return must(await qy).reverse();
}
export async function updateThread(id, patch) { const c = await sb(); must(await c.from('chat_threads').update(patch).eq('id', id)); }
export async function addNote(shop, thread, body, by) {
  const c = await sb();
  return must(await c.from('chat_messages').insert({ shop_id: shop, thread_id: thread, dir: 'note', body, meta: { by } }).select('id, created_at').single());
}
export async function react(id, emoji) { const c = await sb(); must(await c.from('chat_messages').update({ reaction: emoji }).eq('id', id)); }
export const send = (slug, body) => fn({ action: 'send', ...body }, slug);
export const broadcast = (slug, body) => fn({ action: 'broadcast', ...body }, slug);
export const ping = slug => fn({ action: 'ping' }, slug);

// El equipo sube el archivo al Storage del chat y luego lo envía.
const SAFE = n => String(n || 'archivo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(0, 60) || 'archivo';
export async function uploadStaff(shop, thread, file) {
  if (file.size > 16 * 2 ** 20) throw new Error('El archivo pesa más de 16 MB');
  const c = await sb();
  const path = `${shop}/${thread}/${Date.now().toString(36)}-${SAFE(file.name)}`;
  must(await c.storage.from('nexo-media').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false }));
  return { path, mime: file.type, name: file.name, size: file.size };
}
export async function signed(path) { const c = await sb(); const d = must(await c.storage.from('nexo-media').createSignedUrl(path, 3600)); return d.signedUrl; }

// Tiempo real: mensajes, hilos y tareas que RLS deja ver a este usuario.
export async function live(onMsg, onThread, onTask) {
  const c = await sb();
  const ch = c.channel('nexo-web-' + Math.random().toString(36).slice(2))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, p => onMsg?.(p.new))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages' }, p => onMsg?.(p.new, true))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_threads' }, p => onThread?.(p.new, p.eventType))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_tasks' }, p => onTask?.(p.new, p.eventType, p.old))
    .subscribe();
  return () => c.removeChannel(ch);
}

// ---------- Tareas y respuestas rápidas ----------
export async function tasks(shopIds) { const c = await sb(); return must(await c.from('chat_tasks').select('*').in('shop_id', shopIds).order('done').order('due_at', { ascending: true, nullsFirst: false }).limit(300)); }
export async function addTask(t) { const c = await sb(); return must(await c.from('chat_tasks').insert(t).select().single()); }
export async function setTask(id, patch) { const c = await sb(); must(await c.from('chat_tasks').update(patch).eq('id', id)); }
export async function delTask(id) { const c = await sb(); must(await c.from('chat_tasks').delete().eq('id', id)); }
export async function quick(shopIds) { const c = await sb(); return must(await c.from('chat_quick').select('*').in('shop_id', shopIds).order('shortcut')); }
export async function addQuick(q) { const c = await sb(); return must(await c.from('chat_quick').insert(q).select().single()); }
export async function delQuick(id) { const c = await sb(); must(await c.from('chat_quick').delete().eq('id', id)); }

// ---------- Cliente con cuenta ----------
export const meThreads = () => call('nexo_me_threads');
export const meStart = code => call('nexo_me_start', { p_code: code });
export const mePost = (thread, text, reply = null) => call('nexo_me_post', { p_thread: thread, p_text: text, p_reply: reply });
export const meRead = thread => call('nexo_me_read', { p_thread: thread });
// Solo se puede pasar a la cuenta un chat que empezó en ESTE navegador (lo guardó el chat de la tienda).
export function localChat(thread, token) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k?.startsWith('nx-nexo-chat|' + (getConfig()?.url || '') + '|')) continue; // del mismo servidor
      const v = JSON.parse(localStorage.getItem(k) || 'null'); if (v && v.thread === thread && v.token === token) return v;
    }
  } catch { /* */ }
  return null;
}
export const claim = (slug, thread, token) => call('chat_claim', { p_slug: slug, p_thread: thread, p_token: token });
export const shopByCode = code => call('nexo_shop_by_code', { p_code: code });
export async function uploadCustomer(thread, file, caption = '') {
  const s = await session();
  const f = new FormData(); f.set('file', file); f.set('thread', thread); if (caption) f.set('caption', caption);
  const r = await fetch(`${functionsUrl()}?canal=subir`, { method: 'POST', headers: { Authorization: 'Bearer ' + s.access_token, apikey: getConfig().key }, body: f });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.ok) throw new Error(out.error || 'No se pudo enviar el archivo');
  return out;
}

// ---------- Avisos push ----------
const fromB64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export async function pushEnable() {
  if (!pushSupported()) throw new Error('Este navegador no permite avisos. En iPhone: agrega Nexo a la pantalla de inicio y ábrelo desde ahí.');
  const key = await pushKey(); if (!key) throw new Error('Los avisos aún no están activados en el servidor.');
  if (await Notification.requestPermission() !== 'granted') throw new Error('No diste permiso para avisos. Actívalo en la configuración del navegador.');
  const reg = await navigator.serviceWorker.register('./sw.js');
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64u(key) });
  const j = sub.toJSON();
  const c = await sb(); const u = (await c.auth.getUser()).data.user;
  await c.from('nexo_push').delete().eq('endpoint', j.endpoint);
  must(await c.from('nexo_push').insert({ user_id: u.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }));
  return true;
}
export async function pushState() {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration('./sw.js'); return !!(await reg?.pushManager.getSubscription());
}
