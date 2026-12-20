// Conexión con el servidor (Supabase). Tres modos:
//  · demo:    todo vive en este navegador (como hasta ahora).
//  · owner:   el dueño inició sesión; el panel guarda en la base de datos.
//  · public:  un cliente abre la tienda (?tienda=slug); lee la tienda publicada y compra por el servidor.
// La URL y la "publishable key" de Supabase son públicas por diseño: la seguridad la ponen
// las reglas (RLS) y las funciones de supabase/schema.sql.

const params = new URLSearchParams(location.search);

export function getConfig() {
  // 1) En el enlace de la tienda (?srv=<proyecto>&k=<clave>), 2) lo que guardó el dueño, 3) nx-config.js publicado.
  const srv = params.get('srv'); const k = params.get('k');
  if (srv && k) return { url: srv.startsWith('http') ? srv : `https://${srv}.supabase.co`, key: k };
  // Lo que el dueño conectó a mano en Configuración gana sobre el archivo publicado.
  try { const c = JSON.parse(localStorage.getItem('nx-server') || 'null'); if (c?.url && c?.key) return c; } catch { /* */ }
  try { const w = window.NX_SERVER; if (w?.url && w?.key) return w; } catch { /* */ }
  return null;
}
export function saveConfig(c) {
  try { if (c) localStorage.setItem('nx-server', JSON.stringify(c)); else localStorage.removeItem('nx-server'); } catch { /* */ }
}
// Tienda que abre la dirección principal (sin ?tienda=): la define nx-config.js (NX_DEFAULT_STORE).
// Así quien entra a la página ve la tienda y nunca el panel ni la demo.
export const defaultSlug = () => { try { return String(window.NX_DEFAULT_STORE || '').toLowerCase(); } catch { return ''; } };
export const ownerWanted = () => { try { return localStorage.getItem('nx-owner') === '1'; } catch { return false; } };
export const setOwnerWanted = v => { try { localStorage.setItem('nx-owner', v ? '1' : '0'); } catch { /* */ } };
// ?panel abre el inicio de sesión del dueño (se recuerda en este navegador); ?demo, la demo.
const wantsPanel = params.has('panel') || params.has('admin');
const wantsDemo = params.has('demo');
if (wantsPanel) setOwnerWanted(true);
export const publicSlug = () => (params.get('tienda') || (!wantsPanel && !wantsDemo && !ownerWanted() ? defaultSlug() : '')).toLowerCase();

export function initialMode() {
  const c = getConfig();
  if (!c) return 'demo';
  if (params.get('tienda')) return 'public';
  if (wantsPanel || ownerWanted()) return 'owner';
  if (wantsDemo) return 'demo';
  return defaultSlug() ? 'public' : 'demo';
}

let client = null;
export async function sb() {
  if (client) return client;
  const c = getConfig();
  if (!c) throw new Error('Primero conecta el servidor (Configuración → Servidor).');
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(c.url, c.key, { auth: { persistSession: true, storageKey: 'nx-auth', autoRefreshToken: true } });
  return client;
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
export async function rpc(name, args) {
  // Tienda pública: llamada directa (sin descargar la librería de Supabase), así la tienda abre más rápido.
  if (initialMode() === 'public') return rpcFetch(name, args);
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
  if (inConfigFile && slug === defaultSlug()) return base;
  return `${base}?tienda=${slug}${inConfigFile ? '' : `&srv=${encodeURIComponent(ref)}&k=${encodeURIComponent(c?.key || '')}`}#/tienda`;
}

async function rpcFetch(name, args) {
  const c = getConfig();
  let r;
  try {
    r = await fetch(`${c.url.replace(/\/$/, '')}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json', ...(c.key.startsWith('eyJ') ? { Authorization: 'Bearer ' + c.key } : {}) }, body: JSON.stringify(args || {}) });
  } catch (e) { throw new Error(errText(e)); }
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) throw new Error(errText({ message: data?.message || data?.error || ('Error ' + r.status) }));
  return data;
}
