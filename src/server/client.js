// Conexión con el servidor (Supabase). Tres modos:
//  · demo:    todo vive en este navegador (como hasta ahora).
//  · owner:   el dueño inició sesión; el panel guarda en la base de datos.
//  · public:  un cliente abre la tienda (?tienda=slug); lee la tienda publicada y compra por el servidor.
// La URL y la "publishable key" de Supabase son públicas por diseño: la seguridad la ponen
// las reglas (RLS) y las funciones de supabase/schema.sql.

const params = new URLSearchParams(location.search);

// El servidor que llega en el enlace (?srv=&k=) solo vale para la tienda pública (?tienda=) y solo si es un
// proyecto de Supabase (o localhost para pruebas). Nunca en Nexo Web (<meta name="nx-app" content="nexo">), que maneja cuentas.
const isNexoApp = () => { try { return !!document.querySelector('meta[name="nx-app"][content="nexo"]'); } catch { return true; } };
function urlServer() {
  const srv = params.get('srv') || ''; const k = params.get('k');
  if (!srv || !k || !publicSlug() || isNexoApp()) return null;
  const url = /^[a-z0-9]{20}$/.test(srv) ? `https://${srv}.supabase.co` : srv;
  // Solo servidores de confianza: el publicado en nx-config.js o el que el dueño guardó en este navegador.
  // Cualquier otro podría servir una tienda con código que corre en este mismo sitio.
  const trusted = [];
  try { if (window.NX_SERVER?.url) trusted.push(window.NX_SERVER.url); } catch { /* */ }
  try { const c = JSON.parse(localStorage.getItem('nx-server') || 'null'); if (c?.url) trusted.push(c.url); } catch { /* */ }
  if (trusted.includes(url)) return url;
  // Pruebas locales: localhost solo cuando el sitio también corre en localhost.
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(url)) return url;
  return null;
}
export const configFromUrl = () => !!urlServer();
export function getConfig() {
  // 1) En el enlace de la tienda (?srv=<proyecto>&k=<clave>), 2) lo que guardó el dueño, 3) nx-config.js publicado.
  const fromUrl = urlServer();
  if (fromUrl) return { url: fromUrl, key: params.get('k') };
  // Lo que el dueño conectó a mano en Configuración gana sobre el archivo publicado.
  try { const c = JSON.parse(localStorage.getItem('nx-server') || 'null'); if (c?.url && c?.key) return c; } catch { /* */ }
  try { const w = window.NX_SERVER; if (w?.url && w?.key) return w; } catch { /* */ }
  return null;
}
export function saveConfig(c) {
  try { if (c) localStorage.setItem('nx-server', JSON.stringify(c)); else localStorage.removeItem('nx-server'); } catch { /* */ }
}
export const publicSlug = () => (params.get('tienda') || '').toLowerCase();
export const ownerWanted = () => { try { return localStorage.getItem('nx-owner') === '1'; } catch { return false; } };
export const setOwnerWanted = v => { try { localStorage.setItem('nx-owner', v ? '1' : '0'); } catch { /* */ } };

export function initialMode() {
  const c = getConfig();
  if (!c) return 'demo';
  if (publicSlug()) return 'public';
  return ownerWanted() ? 'owner' : 'demo';
}

let client = null;
export async function sb() {
  if (client) return client;
  const c = getConfig();
  if (!c) throw new Error('Primero conecta el servidor (Configuración → Servidor).');
  const { createClient } = await import('@supabase/supabase-js');
  // Un servidor que llega por el enlace (?srv=) es solo para la tienda pública: nunca recibe ni guarda la sesión del dueño.
  const fromUrl = configFromUrl();
  client = createClient(c.url, c.key, { auth: fromUrl ? { persistSession: false, storageKey: 'nx-auth-enlace', autoRefreshToken: false } : { persistSession: true, storageKey: 'nx-auth', autoRefreshToken: true } });
  return client;
}

// Cerrar sesión en este aparato: también deja de recibir los avisos de Nexo de esa cuenta.
export async function signOutHere() {
  const c = await sb();
  try {
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration('./sw.js');
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { await c.from('nexo_push').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  } catch { /* sin avisos */ }
  await c.auth.signOut();
}

// Mensaje entendible a partir de un error de Supabase.
export function errText(e) {
  const m = e?.message || String(e || '');
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No hay conexión con el servidor. Revisa internet e intenta de nuevo.';
  if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/Email not confirmed/i.test(m)) return 'Confirma tu correo: te llegó un enlace de Supabase.';
  if (/duplicate key.*slug|shops_slug_key/i.test(m)) return 'Esa dirección de tienda ya existe. Elige otra.';
  if (/Could not find the function|schema cache/i.test(m)) return 'El servidor no tiene la base de datos instalada: corre supabase/schema.sql en el SQL Editor.';
  return m;
}

// Llamada a una función pública (RPC) que devuelve el error con texto claro.
async function publicRpc(name, args) {
  const c = getConfig(); if (!c) throw new Error('La tienda no está conectada.');
  const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 20000);
  let r;
  try { r = await fetch(`${c.url}/rest/v1/rpc/${name}`, { method: 'POST', signal: stop.signal, headers: { apikey: c.key, 'Content-Type': 'application/json', ...(c.key.startsWith('eyJ') ? { Authorization: 'Bearer ' + c.key } : {}) }, body: JSON.stringify(args || {}) }); }
  catch (e) { throw new Error(e.name === 'AbortError' ? 'La tienda está tardando demasiado. Intenta de nuevo.' : 'Sin conexión. Revisa tu internet e intenta de nuevo.'); }
  finally { clearTimeout(t); }
  const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* */ }
  // rechazado: la base contestó que NO con su motivo. Sin esa marca (corte, demora, 5xx) no se sabe si alcanzó a guardarse.
  if (!r.ok) throw Object.assign(new Error(errText(data?.message ? data : { message: 'El servidor respondió ' + r.status })), { rechazado: r.status >= 400 && r.status < 500 && !!data?.message });
  return data;
}
export async function rpc(name, args) {
  // La tienda pública llama directo por HTTP: no necesita bajar la librería de Supabase (233 KB).
  if (publicSlug()) return publicRpc(name, args);
  const c = await sb();
  const { data, error } = await c.rpc(name, args);
  if (error) throw new Error(errText(error));
  return data;
}

export function publicLink(slug) {
  const c = getConfig();
  const base = location.origin + location.pathname;
  const inConfigFile = (() => { try { return !!window.NX_SERVER?.url && window.NX_SERVER.url === getConfig()?.url; } catch { return false; } })();
  const ref = c?.url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] || c?.url;
  return `${base}?tienda=${slug}${inConfigFile ? '' : `&srv=${encodeURIComponent(ref)}&k=${encodeURIComponent(c?.key || '')}`}#/tienda`;
}
