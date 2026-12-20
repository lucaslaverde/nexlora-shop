// IA del panel (Claude) desde el servidor. El navegador del dueño manda la tarea con su sesión;
// aquí se comprueba que es el dueño de la tienda y que no pasó el tope (ai_begin en SQL), se lee la
// clave de Claude con la llave de servicio (ai_key) y se llama a Claude. La clave nunca sale de aquí.
// Se despliega CON verificación de sesión (la que trae Supabase por defecto):
//   npx supabase functions deploy ia --project-ref <ref>
// Opcional: ALLOWED_ORIGINS="https://lucaslaverde.github.io,https://tudominio.com" para aceptar solo esos sitios.
import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map(s => s.trim()).filter(Boolean);
const MODEL = 'claude-opus-5-5';
const EFFORTS = new Set(['low', 'medium', 'high']);

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allow = !ORIGINS.length ? '*' : ORIGINS.includes(origin) ? origin : ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

// Llama una función SQL. Con la sesión del dueño (auth) o con la llave de servicio (sin auth).
async function sql(name: string, args: unknown, auth?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) { headers.apikey = ANON; headers.Authorization = auth; } else {
    headers.apikey = SERVICE;
    if (!SERVICE.startsWith('sb_')) headers.Authorization = `Bearer ${SERVICE}`;
  }
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  const text = await r.text();
  let data: unknown = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) throw new Error((data as { message?: string })?.message || `SQL ${name} ${r.status}`);
  return data;
}

function friendly(e: unknown): { error: string; status: number } {
  if (e instanceof Anthropic.AuthenticationError) return { error: 'La clave de Claude no es válida. Cámbiala en Configuración → IA.', status: 400 };
  if (e instanceof Anthropic.PermissionDeniedError) return { error: 'La clave de Claude no tiene permiso para este modelo.', status: 400 };
  if (e instanceof Anthropic.RateLimitError) return { error: 'Claude está recibiendo muchas solicitudes. Intenta en un minuto.', status: 429 };
  if (e instanceof Anthropic.BadRequestError) return { error: 'Claude no aceptó la solicitud: ' + String((e as Error).message || '').slice(0, 160), status: 400 };
  if (e instanceof Anthropic.APIConnectionError) return { error: 'El servidor no pudo conectarse con Claude. Intenta de nuevo.', status: 502 };
  if (e instanceof Anthropic.APIError) return { error: `Claude devolvió un error (${(e as { status?: number }).status ?? '?'}). Intenta de nuevo.`, status: 502 };
  return { error: 'Algo falló con la IA. Intenta de nuevo.', status: 500 };
}

const LIMIT_MSG: Record<string, string> = {
  sin_clave: 'Falta la clave de Claude. Ponla en Configuración → IA.',
  tope_hora: 'Llegaste al máximo de 30 usos de IA por hora. Intenta más tarde.',
  tope_dia: 'Llegaste al máximo de 200 usos de IA por día. Intenta mañana.',
};

Deno.serve(async (req: Request) => {
  const h = cors(req);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return json({ error: 'Usa POST' }, 405);
  if (ORIGINS.length && !ORIGINS.includes(req.headers.get('Origin') ?? '')) return json({ error: 'Sitio no permitido' }, 403);

  const auth = req.headers.get('Authorization') ?? '';
  if (!/^Bearer .+/.test(auth)) return json({ error: 'Inicia sesión en el panel.' }, 401);

  let b: { ping?: boolean; shop?: string; system?: unknown; prompt?: unknown; schema?: unknown; maxTokens?: unknown; effort?: unknown };
  try { b = await req.json(); } catch { return json({ error: 'Solicitud no válida' }, 400); }
  if (b.ping) return json({ ok: true, pong: true }); // el panel revisa si la función ya está publicada
  const shop = String(b.shop ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(shop)) return json({ error: 'Tienda no válida' }, 400);
  const prompt = typeof b.prompt === 'string' ? b.prompt : '';
  const system = typeof b.system === 'string' ? b.system : undefined;
  if (!prompt.trim() || prompt.length > 60000 || (system && system.length > 20000)) return json({ error: 'La solicitud está vacía o es demasiado larga.' }, 400);
  const schema = b.schema && typeof b.schema === 'object' ? b.schema as Record<string, unknown> : null;
  if (schema && JSON.stringify(schema).length > 20000) return json({ error: 'Formato de respuesta demasiado grande.' }, 400);
  const maxTokens = Math.min(16000, Math.max(16, Number(b.maxTokens) || 4000));
  const effort = EFFORTS.has(String(b.effort)) ? String(b.effort) as 'low' | 'medium' | 'high' : 'low';

  // 1) ¿Es el dueño? ¿Hay clave? ¿Pasó el tope? (con su sesión: si el token no es válido, falla aquí)
  let gate: { ok?: boolean; why?: string };
  try { gate = await sql('ai_begin', { p_shop: shop }, auth) as typeof gate; }
  catch (e) { return json({ error: /permiso/i.test(String((e as Error).message)) ? 'No tienes permiso en esta tienda.' : 'Tu sesión venció. Vuelve a entrar al panel.' }, 401); }
  if (!gate?.ok) return json({ error: LIMIT_MSG[gate?.why ?? ''] ?? 'No se pudo usar la IA.', code: gate?.why }, gate?.why === 'sin_clave' ? 400 : 429);

  // 2) La clave, solo aquí.
  let key = '';
  try { key = String(await sql('ai_key', { p_shop: shop }) ?? ''); } catch (e) { console.error('ai_key', (e as Error).message); }
  if (!key.startsWith('sk-ant-')) return json({ error: LIMIT_MSG.sin_clave, code: 'sin_clave' }, 400);

  // 3) Claude. Con respaldo automático del lado del servidor si el modelo declina la solicitud.
  try {
    const client = new Anthropic({ apiKey: key, maxRetries: 2 });
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      ...(system ? { system } : {}),
      output_config: { effort, ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
      messages: [{ role: 'user', content: prompt }],
    });
    if (res.stop_reason === 'refusal') return json({ error: 'Claude prefirió no responder esta solicitud. Prueba a reformularla.', code: 'refusal' }, 422);
    if (res.stop_reason === 'max_tokens') return json({ error: 'La respuesta quedó incompleta. Pide algo más corto.', code: 'max_tokens' }, 422);
    let text = '';
    for (const c of res.content) if (c.type === 'text') text += c.text;
    return json({ ok: true, text, left: (gate as { left?: number }).left });
  } catch (e) {
    const f = friendly(e);
    console.error('claude', f.status, String((e as Error)?.message ?? e).slice(0, 200));
    return json({ error: f.error }, f.status);
  }
});
