// Cuentas de cliente (quien compra en la tienda, no el dueño).
// Con servidor: Supabase Auth por HTTP directo (sin bajar la librería) y la función my_orders.
// La sesión del comprador vive aparte de la del dueño (clave nx-buyer|<servidor>): nunca se mezclan.
// En demo: cuentas locales de prueba en este navegador y los pedidos de la tienda demo con ese correo.
import { getConfig, publicSlug, errText } from '../server/client.js';

const srv = () => getConfig()?.url || 'demo';
const KEY = () => 'nx-buyer|' + srv();
const RESET = 'nx-buyer-reset';
const DEMO = 'nx-buyer-demo';
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch { /* */ } };
const listeners = new Set();
const emit = () => listeners.forEach(f => { try { f(); } catch { /* */ } });
export const onBuyer = f => { listeners.add(f); return () => listeners.delete(f); };

export const isServer = () => !!publicSlug() && !!getConfig();
export const buyerSession = () => read(KEY());
const setSession = s => { write(KEY(), s); emit(); };
const shopUrl = () => location.origin + location.pathname + location.search;
const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

function fromToken(d, extra) {
  return { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (+d.expires_in || 3600),
    email: d.user?.email || '', name: d.user?.user_metadata?.name || '', ...extra };
}

function authMsg(e) {
  const m = String(e?.msg || e?.error_description || e?.message || e || '');
  if (/invalid login credentials|invalid_grant/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(m)) return 'Primero confirma tu correo: te enviamos un enlace al crear la cuenta.';
  if (/password should be at least|weak/i.test(m)) return 'La contraseña debe tener al menos 8 caracteres.';
  if (/rate limit|too many|over_email_send_rate/i.test(m)) return 'Hiciste muchos intentos seguidos. Espera unos minutos e intenta de nuevo.';
  if (/signups not allowed/i.test(m)) return 'Esta tienda no está recibiendo cuentas nuevas por ahora.';
  return errText({ message: m });
}

async function gt(path, body, { method = 'POST', token } = {}) {
  const c = getConfig(); if (!c) throw new Error('La tienda no está conectada.');
  let r;
  try {
    r = await fetch(`${c.url}/auth/v1/${path}`, { method, headers: { apikey: c.key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error('Sin conexión. Revisa tu internet e intenta de nuevo.'); }
  const text = await r.text(); let d = null; try { d = text ? JSON.parse(text) : null; } catch { /* */ }
  if (!r.ok) throw new Error(authMsg(d || r.status));
  return d;
}

// Al volver del correo (confirmar cuenta o cambiar contraseña) Supabase deja la sesión en el #.
// Se lee antes de pintar la app: guarda la sesión del comprador, limpia el # y abre «Mi cuenta».
export function captureAuthHash() {
  const h = location.hash || '';
  if (!/access_token=/.test(h) || !/refresh_token=/.test(h)) return;
  const p = new URLSearchParams(h.replace(/^#\/?/, ''));
  const type = p.get('type') || '';
  const back = read(RESET);
  // El correo pudo abrir la dirección general de la app (sin ?tienda=): volver a la tienda donde se pidió.
  if (!publicSlug() && back?.url && Date.now() - back.at < 3600e3 && /^https?:\/\//.test(back.url)) {
    location.replace(back.url.split('#')[0] + h); return; // la marca se borra allá, al comprobarla
  }
  if (!publicSlug()) return; // sin tienda: es del dueño, lo maneja su propio inicio de sesión
  // El correo de la sesión (dentro del token) y el tipo deben ser los que este navegador pidió.
  let em = ''; try { em = String(JSON.parse(atob(p.get('access_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || '').toLowerCase(); } catch { /* token raro */ }
  const pending = back?.url && Date.now() - back.at < 3600e3 && em && em === back.email && type === back.type;
  if (pending) write(RESET, null);
  // Solo si este navegador pidió ese correo: un enlace ajeno no puede abrir la sesión de otra cuenta aquí.
  // (Si se abrió en otro aparato, el correo igual quedó confirmado: se entra con la contraseña.)
  if (!pending) { history.replaceState(null, '', location.pathname + location.search + '#/tienda/cuenta'); return; }
  setSession(fromToken({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in') }, { recovery: type === 'recovery', email: em }));
  history.replaceState(null, '', location.pathname + location.search + '#/tienda/cuenta');
}

async function token() {
  const s = buyerSession(); if (!s?.access_token) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  try { const d = await gt('token?grant_type=refresh_token', { refresh_token: s.refresh_token }); setSession(fromToken(d, { recovery: s.recovery })); return d.access_token; }
  catch { setSession(null); return null; }
}

export async function buyerSignUp({ name, email, password }) {
  email = email.trim().toLowerCase(); name = name.trim();
  if (!name) throw new Error('Escribe tu nombre.');
  if (!okEmail(email)) throw new Error('Escribe un correo válido.');
  if ((password || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  if (!isServer()) {
    const all = read(DEMO) || {};
    if (all[email]) throw new Error('Ya hay una cuenta con ese correo. Entra con tu contraseña.');
    all[email] = { name, pw: await hash(password) }; write(DEMO, all);
    setSession({ demo: true, email, name }); return { ok: true };
  }
  write(RESET, { url: shopUrl(), at: Date.now(), email, type: 'signup' });
  const d = await gt('signup?redirect_to=' + encodeURIComponent(shopUrl()), { email, password, data: { name } });
  if (d?.access_token) { setSession(fromToken(d)); return { ok: true }; }
  return { confirm: true }; // llega un correo para confirmar (o la cuenta ya existía: mismo mensaje, no se revela)
}

export async function buyerSignIn({ email, password }) {
  email = email.trim().toLowerCase();
  if (!okEmail(email) || !password) throw new Error('Escribe tu correo y tu contraseña.');
  if (!isServer()) {
    const a = (read(DEMO) || {})[email];
    if (!a || a.pw !== await hash(password)) throw new Error('Correo o contraseña incorrectos.');
    setSession({ demo: true, email, name: a.name }); return;
  }
  setSession(fromToken(await gt('token?grant_type=password', { email, password })));
}

export async function buyerRecover(email) {
  email = email.trim().toLowerCase();
  if (!okEmail(email)) throw new Error('Escribe el correo de tu cuenta.');
  if (!isServer()) throw new Error('En la tienda de prueba no se envían correos. Crea otra cuenta de prueba.');
  write(RESET, { url: shopUrl(), at: Date.now(), email, type: 'recovery' });
  await gt('recover?redirect_to=' + encodeURIComponent(shopUrl()), { email });
}

export async function buyerSetPassword(password) {
  if ((password || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  const t = await token(); if (!t) throw new Error('El enlace venció. Pide otro desde «¿Olvidaste tu contraseña?».');
  await gt('user', { password }, { method: 'PUT', token: t });
  const s = buyerSession(); setSession({ ...s, recovery: false });
}

export async function buyerSignOut() {
  const s = buyerSession();
  if (s?.access_token && !s.demo) { try { await gt('logout', null, { token: s.access_token }); } catch { /* igual se cierra aquí */ } }
  setSession(null);
}

// Pedidos de la cuenta. Servidor: my_orders. Demo: pedidos locales con ese correo.
export async function myOrders(localOrders, publicOrder, customers) {
  const s = buyerSession(); if (!s) return null;
  if (s.demo || !isServer()) {
    const em = s.email;
    // Como el servidor: solo pedidos con ese correo; el perfil, del último de ellos.
    const mineO = (localOrders || []).filter(o => o.token && (o.customer?.email || (customers || []).find(c => c.id === o.customerId)?.email || '').trim().toLowerCase() === em)
      .sort((a, b) => b.number - a.number).slice(0, 100);
    const last = mineO[0]; const lc = last && (last.customer || (customers || []).find(c => c.id === last.customerId));
    return { email: em, name: lc?.name || s.name, profile: lc ? { name: lc.name, phone: lc.phone, department: last.department, city: last.city, address: last.address } : null, orders: mineO.map(o => publicOrder(o)) };
  }
  const t = await token(); if (!t) return null;
  const c = getConfig();
  let r;
  try { r = await fetch(`${c.url}/rest/v1/rpc/my_orders`, { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_slug: publicSlug() }) }); }
  catch { throw new Error('Sin conexión. Revisa tu internet e intenta de nuevo.'); }
  if (r.status === 401) { setSession(null); return null; }
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(errText(d || { message: 'El servidor respondió ' + r.status }));
  return d;
}

// Solo para las cuentas de prueba del demo (nunca viaja a ningún lado).
async function hash(s) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('nx-demo|' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch { return 'x' + s.length + s; }
}
