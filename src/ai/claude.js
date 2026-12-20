// IA de Nexlora con Claude, desde el servidor.
// La clave de Claude se guarda en Supabase (shop_secrets) y SOLO la lee la Edge Function «ia»
// (supabase/functions/ia). El navegador manda la tarea con la sesión del dueño y recibe el texto:
// la clave nunca está en el navegador, ni en el código, ni en GitHub. Solo funciona en el panel con
// cuenta (modo servidor); en la demo y en la tienda pública la IA está apagada.
import { useSyncExternalStore } from 'react';
import { rpc, sb } from '../server/client.js';

export const AI_MODEL = 'claude-opus-5-5';
const OLD_KEY = 'nx-ai-key'; // donde la guardaba la versión anterior (en el navegador)

export class AiError extends Error {}

// ---------- Estado de la IA (¿hay clave en el servidor para esta tienda?) ----------
const wasMigrated = () => { try { return sessionStorage.getItem('nx-ai-migrated') === '1'; } catch { return false; } };
let st = { shopId: null, ready: false, hint: '', updatedAt: null, checked: false, migrated: wasMigrated() };
const subs = new Set();
const set = patch => { st = { ...st, ...patch }; subs.forEach(f => f()); };
export const useAiStatus = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => st);
export const hasKey = () => st.ready;

const oldKey = () => { try { return localStorage.getItem(OLD_KEY) || ''; } catch { return ''; } };
const dropOldKey = () => { try { localStorage.removeItem(OLD_KEY); } catch { /* */ } };

export async function refreshAi() {
  if (!st.shopId) return;
  const s = await rpc('shop_secret_status', { p_shop: st.shopId });
  const k = s?.anthropic_key;
  set({ ready: !!k?.set, hint: k?.hint || '', updatedAt: k?.updatedAt || null, checked: true });
}

// La llama la tienda al entrar el dueño. Si quedó una clave vieja en este navegador, la pasa al
// servidor (si el servidor aún no tiene una) y la borra del navegador.
export async function connectAi(shopId) {
  if (st.shopId === shopId && st.checked) return;
  set({ shopId, ready: false, hint: '', checked: false });
  try {
    await refreshAi();
    const old = oldKey();
    if (old) {
      if (!st.ready && /^sk-ant-[A-Za-z0-9_-]+$/.test(old.trim())) { await rpc('set_shop_secret', { p_shop: shopId, p_name: 'anthropic_key', p_value: old.trim() }); await refreshAi(); }
      dropOldKey(); try { sessionStorage.setItem('nx-ai-migrated', '1'); } catch { /* */ } set({ migrated: true });
    }
  } catch { set({ checked: true }); }
}
export function disconnectAi() { set({ shopId: null, ready: false, hint: '', checked: false }); }

export async function saveKey(k) {
  if (!st.shopId) throw new AiError('Entra al panel con tu cuenta para guardar la clave.');
  await rpc('set_shop_secret', { p_shop: st.shopId, p_name: 'anthropic_key', p_value: (k || '').trim() });
  dropOldKey();
  await refreshAi();
}
export const removeKey = () => saveKey('');

// ---------- Llamada ----------
// Una sola tarea. Con `schema` devuelve un objeto ya validado por la API (salida estructurada).
export async function ask({ system, prompt, schema, maxTokens = 4000, effort = 'low' }) {
  if (!st.shopId) throw new AiError('La IA funciona en el panel con tu cuenta. En la demo está apagada.');
  if (st.checked && !st.ready) throw new AiError('Falta la clave de Claude. Ponla en Configuración → IA.');
  const c = await sb();
  const { data, error } = await c.functions.invoke('ia', { body: { shop: st.shopId, system, prompt, schema, maxTokens, effort } });
  if (error) {
    let msg = '';
    try { msg = (await error.context?.json?.())?.error || ''; } catch { /* */ }
    if (!msg && error.name === 'FunctionsFetchError') msg = 'No se pudo hablar con el servidor de IA. Revisa tu internet o que la función «ia» esté publicada en Supabase.';
    throw new AiError(msg || 'La IA no respondió. Intenta de nuevo.');
  }
  if (!data?.ok) throw new AiError(data?.error || 'La IA no respondió. Intenta de nuevo.');
  const text = String(data.text || '');
  if (!schema) return text.trim();
  try { return JSON.parse(text); } catch { throw new AiError('La IA devolvió un formato inesperado. Intenta de nuevo.'); }
}

export async function testKey() {
  return ask({ prompt: 'Responde solo: OK', maxTokens: 50 });
}

// Esquema estricto: todos los objetos cierran con additionalProperties: false.
export const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const str = (description) => ({ type: 'string', ...(description ? { description } : {}) });
