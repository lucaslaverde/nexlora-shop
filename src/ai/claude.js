// IA de Nexlora con Claude (SDK oficial de Anthropic).
// Dos formas, la IA funciona igual con cualquiera:
//  · En el servidor (más segura): con cuenta en el panel, la clave se guarda en Supabase y solo la usa la
//    función «ia» (supabase/functions/ia). El navegador nunca la ve. Se activa cuando el dueño corre el
//    SQL nuevo, publica la función y pulsa «Pasar la clave al servidor» en Configuración → IA.
//  · En este navegador (como antes): la clave queda en localStorage de este navegador y la llamada sale
//    de aquí. Es la que usan la demo y las tiendas que aún no tienen la función del servidor.
// La tienda pública nunca usa la IA. El SDK se descarga solo cuando se usa la IA en el navegador.
import { useSyncExternalStore } from 'react';
import { rpc, sb } from '../server/client.js';

let Anthropic = null;
async function sdk() { if (!Anthropic) Anthropic = (await import('@anthropic-ai/sdk')).default; return Anthropic; }

const KEY_STORE = 'nx-ai-key';
export const AI_MODEL = 'claude-opus-5-5';

export class AiError extends Error {}

// ---------- Estado (para que la pantalla se actualice al guardar o quitar la clave) ----------
let st = { shopId: null, server: false, hint: '', local: false };
const subs = new Set();
const set = patch => { st = { ...st, ...patch }; subs.forEach(f => f()); };
export const useAiStatus = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => st);

export function getKey() { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } }
export function setKey(k) { try { k ? localStorage.setItem(KEY_STORE, k.trim()) : localStorage.removeItem(KEY_STORE); } catch { /* */ } set({ local: !!getKey() }); }
export const hasKey = () => st.server || !!getKey();
set({ local: !!getKey() });

// Con cuenta en el panel: ¿esta tienda ya tiene la clave en el servidor? (si el SQL nuevo no está, queda en no)
export async function connectAi(shopId) {
  set({ shopId, local: !!getKey() });
  try {
    const s = await rpc('shop_secret_status', { p_shop: shopId });
    set({ server: !!s?.anthropic_key?.set, hint: s?.anthropic_key?.hint || '' });
  } catch { set({ server: false, hint: '' }); }
}
export function disconnectAi() { set({ shopId: null, server: false, hint: '' }); }

// ¿Está publicada la función «ia» en Supabase? (responde sin gastar nada)
async function serverReady() {
  try { const c = await sb(); const { data } = await c.functions.invoke('ia', { body: { ping: true } }); return !!data?.pong; } catch { return false; }
}

// Pasa la clave de este navegador al servidor y la borra de aquí. Solo si la función ya está publicada.
export async function moveKeyToServer() {
  if (!st.shopId) throw new AiError('Entra al panel con tu cuenta para guardar la clave en el servidor.');
  const k = getKey();
  if (!k) throw new AiError('No hay clave en este navegador para pasar.');
  if (!(await serverReady())) throw new AiError('Todavía no se puede: falta publicar la función «ia» en Supabase. La IA sigue funcionando con la clave de este navegador.');
  try { await rpc('set_shop_secret', { p_shop: st.shopId, p_name: 'anthropic_key', p_value: k }); }
  catch (e) { throw new AiError(/no válida/i.test(e.message) ? 'Todavía no se puede: falta correr el SQL nuevo (supabase/schema.sql) en Supabase. La IA sigue funcionando con la clave de este navegador.' : e.message); }
  setKey('');
  await connectAi(st.shopId);
}
export async function removeServerKey() {
  await rpc('set_shop_secret', { p_shop: st.shopId, p_name: 'anthropic_key', p_value: '' });
  await connectAi(st.shopId);
}

// ---------- Llamada ----------
function friendly(e) {
  if (e instanceof AiError) return e;
  if (!Anthropic) return new AiError('No se pudo cargar la IA: ' + (e?.message || e));
  if (e instanceof Anthropic.AuthenticationError) return new AiError('La clave de Claude no es válida. Revísala en Configuración → IA.');
  if (e instanceof Anthropic.PermissionDeniedError) return new AiError('Tu clave no tiene permiso para este modelo.');
  if (e instanceof Anthropic.RateLimitError) return new AiError('Claude está recibiendo muchas solicitudes. Intenta en un minuto.');
  if (e instanceof Anthropic.BadRequestError) return new AiError('Claude no aceptó la solicitud: ' + (e.message || '').slice(0, 160));
  if (e instanceof Anthropic.APIConnectionError) return new AiError('No hay conexión con Claude. Revisa tu internet.');
  if (e instanceof Anthropic.APIError) return new AiError('Claude devolvió un error (' + (e.status || '?') + '). Intenta de nuevo.');
  return new AiError('Algo falló con la IA: ' + (e?.message || e));
}

async function askServer({ system, prompt, schema, maxTokens, effort }) {
  const c = await sb();
  const { data, error } = await c.functions.invoke('ia', { body: { shop: st.shopId, system, prompt, schema, maxTokens, effort } });
  if (error) {
    let msg = '';
    try { msg = (await error.context?.json?.())?.error || ''; } catch { /* */ }
    throw new AiError(msg || 'La IA del servidor no respondió. Intenta de nuevo.');
  }
  if (!data?.ok) throw new AiError(data?.error || 'La IA no respondió. Intenta de nuevo.');
  return String(data.text || '');
}

async function askBrowser({ system, prompt, schema, maxTokens, effort }) {
  const A = await sdk();
  const apiKey = getKey();
  if (!apiKey) throw new AiError('Falta la clave de Claude. Ponla en Configuración → IA.');
  // dangerouslyAllowBrowser: uso aceptado SOLO porque la clave es del propio dueño y vive en su navegador.
  const client = new A({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
  // Incluye respaldo automático del lado del servidor si el modelo declina la solicitud.
  const res = await client.beta.messages.create({
    model: AI_MODEL,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    output_config: { effort, ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
    messages: [{ role: 'user', content: prompt }],
  });
  if (res.stop_reason === 'refusal') throw new AiError('Claude prefirió no responder esta solicitud. Prueba a reformularla.');
  if (res.stop_reason === 'max_tokens') throw new AiError('La respuesta quedó incompleta. Pide algo más corto.');
  return res.content.filter(b => b.type === 'text').map(b => b.text).join('');
}

// Una sola llamada. Con `schema` devuelve un objeto ya validado por la API (salida estructurada).
export async function ask({ system, prompt, schema, maxTokens = 4000, effort = 'low' }) {
  try {
    const args = { system, prompt, schema, maxTokens, effort };
    const text = st.shopId && st.server ? await askServer(args) : await askBrowser(args);
    if (!schema) return text.trim();
    try { return JSON.parse(text); } catch { throw new AiError('La IA devolvió un formato inesperado. Intenta de nuevo.'); }
  } catch (e) { throw friendly(e); }
}

export async function testKey() {
  return ask({ prompt: 'Responde solo: OK', maxTokens: 50 });
}

// Esquema estricto: todos los objetos cierran con additionalProperties: false.
export const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const str = (description) => ({ type: 'string', ...(description ? { description } : {}) });
