// Catálogo público de una tienda para Google Merchant Center, Meta (Facebook/Instagram) y TikTok Shop.
//   GET <proyecto>/functions/v1/feed?tienda=<slug>               ← XML (RSS 2.0 con g:), el de las tres
//   GET <proyecto>/functions/v1/feed?tienda=<slug>&formato=csv   ← CSV (Meta lo acepta igual)
// Solo lee lo que ya es público (get_storefront: lo publicado + stock), nunca costos ni clientes.
// Se despliega SIN verificación de JWT (Google, Meta y TikTok no mandan sesión):
//   npx supabase functions deploy feed --no-verify-jwt --project-ref <ref>
// @ts-ignore: módulo JS compartido con el panel
import { feedItems, feedXml, feedCsv } from '../_shared/feed.js';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''; // la clave pública basta: get_storefront es lo que ve cualquier visitante
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
const text = (body: string, status = 200, type = 'text/plain; charset=utf-8', extra: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'Content-Type': type, ...CORS, ...extra } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'GET' && req.method !== 'HEAD') return text('Solo GET', 405);
  const u = new URL(req.url);
  const slug = (u.searchParams.get('tienda') ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
  if (!slug) return text('Falta ?tienda=<dirección de la tienda>', 400);
  const csv = (u.searchParams.get('formato') ?? '').toLowerCase() === 'csv';
  const headers: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json' };
  if (!KEY.startsWith('sb_')) headers.Authorization = `Bearer ${KEY}`;
  let r: Response;
  try { r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_storefront`, { method: 'POST', headers, body: JSON.stringify({ p_slug: slug }), signal: AbortSignal.timeout(20000) }); }
  catch (e) { console.error('get_storefront', String(e)); return text('Error al leer la tienda', 502); }
  if (!r.ok) { console.error('get_storefront', r.status, (await r.text()).slice(0, 300)); return text('Error al leer la tienda', 502); }
  const sf = await r.json();
  if (!sf?.data) return text('Tienda no encontrada', 404);
  const { items, skipped } = feedItems(sf.data, sf.stock || {}, { slug });
  if (skipped.length) console.warn('feed', slug, 'sin incluir', skipped.length);
  const cache = { 'Cache-Control': 'public, max-age=900', 'X-Feed-Items': String(items.length), 'X-Feed-Skipped': String(skipped.length) };
  if (csv) return text(feedCsv(items), 200, 'text/csv; charset=utf-8', { ...cache, 'Content-Disposition': `inline; filename="catalogo-${slug}.csv"` });
  return text(feedXml(items, { title: sf.shop?.name || slug, link: sf.data?.settings?.storeUrl || '' }), 200, 'application/xml; charset=utf-8', cache);
});
