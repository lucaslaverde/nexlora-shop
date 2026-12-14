// Recibe los eventos de Wompi (URL de eventos: <proyecto>/functions/v1/wompi?tienda=<slug>) y se los
// pasa a la base de datos. La firma (checksum con el secreto de eventos) la verifica wompi_event en SQL:
// aquí no hay secretos de la tienda. Se despliega SIN verificación de JWT (Wompi no manda sesión):
//   npx supabase functions deploy wompi --no-verify-jwt --project-ref <ref>
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ ok: true, info: 'Eventos de Wompi para Nexlora Shop' });
  const slug = (new URL(req.url).searchParams.get('tienda') ?? '').toLowerCase().slice(0, 80);
  let body: unknown;
  try { body = await req.json(); } catch { return json({ ok: false, why: 'json' }, 400); }
  // Las llaves nuevas (sb_secret_…) van solo en apikey; las antiguas (JWT) también como Bearer.
  const headers: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json' };
  if (!KEY.startsWith('sb_')) headers.Authorization = `Bearer ${KEY}`;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/wompi_event`, { method: 'POST', headers, body: JSON.stringify({ p_slug: slug, p_body: body }) });
  const out = await r.text();
  if (!r.ok) { console.error('wompi_event', r.status, out.slice(0, 300)); return json({ ok: false }, 500); } // 500 → Wompi reintenta
  // Firma mala, tienda equivocada o evento ajeno: 200 igual (reintentar no lo arregla). Queda en el registro.
  if (!JSON.parse(out)?.ok) console.warn('wompi rechazado', slug, out.slice(0, 200));
  return json(JSON.parse(out));
});
