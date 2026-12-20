// IA de Nexlora con Claude (SDK oficial de Anthropic).
// La clave la pone el dueño de la tienda y se guarda SOLO en su navegador (localStorage, clave
// aparte de los datos de la tienda). Nunca va al código ni a GitHub. Solo se usa en el panel
// de administración, nunca en la tienda pública (los visitantes no tienen la clave).
// Cuando haya servidor propio, estas llamadas se mueven al servidor y la clave sale del navegador.
// El SDK se descarga solo cuando se usa la IA (la tienda pública nunca lo carga).
let Anthropic = null;
async function sdk() { if (!Anthropic) Anthropic = (await import('@anthropic-ai/sdk')).default; return Anthropic; }

const KEY_STORE = 'nx-ai-key';
export const AI_MODEL = 'claude-opus-5-5';

export function getKey() { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } }
export function setKey(k) { try { k ? localStorage.setItem(KEY_STORE, k.trim()) : localStorage.removeItem(KEY_STORE); } catch { /* */ } }
export const hasKey = () => !!getKey();

async function client() {
  const A = await sdk();
  const apiKey = getKey();
  if (!apiKey) throw new AiError('Falta la clave de Claude. Ponla en Configuración → IA.');
  // dangerouslyAllowBrowser: uso aceptado SOLO porque la clave es del propio dueño y vive en su navegador.
  return new A({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

export class AiError extends Error {}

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

// Una sola llamada. Con `schema` devuelve un objeto ya validado por la API (salida estructurada).
// Incluye respaldo automático del lado del servidor si el modelo declina la solicitud.
export async function ask({ system, prompt, schema, maxTokens = 4000, effort = 'low' }) {
  try {
    const res = await (await client()).beta.messages.create({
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
    const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
    if (!schema) return text.trim();
    try { return JSON.parse(text); } catch { throw new AiError('La IA devolvió un formato inesperado. Intenta de nuevo.'); }
  } catch (e) { throw friendly(e); }
}

export async function testKey() {
  const r = await ask({ prompt: 'Responde solo: OK', maxTokens: 50 });
  return r;
}

// Esquema estricto: todos los objetos cierran con additionalProperties: false.
export const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const str = (description) => ({ type: 'string', ...(description ? { description } : {}) });
