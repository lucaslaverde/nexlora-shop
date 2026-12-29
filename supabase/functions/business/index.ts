// Nexlora Business · publicar en Instagram y Facebook (API oficial de Meta, Graph API) y en NexSocial.
//   POST /business?accion=vencidas   ← la base la llama cada 5 min (cabecera x-nexo-internal)
//   POST /business?accion=publicar   ← «Publicar ahora» desde la app (sesión del equipo, supervisor o más)
//   GET  /business?accion=estado&shop=<id>  ← qué redes pueden publicar, preguntándole a Meta (sin mostrar claves)
//   POST /business?accion=comprobar  ← { shop, canal } solo el dueño: revisa el canal contra Meta o Twilio
//   POST /business?accion=arreglar   ← { shop, que } solo el dueño: une su cuenta de WhatsApp o su página con su app
// Claves solo en shop_secrets (fb_page_token). Ids públicos en shop_admin.data.settings.nexo.{messenger.pageId, instagram.igId}.
// Nada de vías no oficiales: solo graph.facebook.com y NexSocial.
// NexSocial no usa clave guardada: cada llamada lleva un permiso de un solo uso (nexsocial_ticket_create) que NexSocial canjea en esta base.

// @ts-ignore: módulo JS
import { checkWhatsapp, checkFacebook, checkInstagram, checkSms, publishReady, joinWhatsapp, joinPage, stateOf } from './canales.js';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const H: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json' };
if (!KEY.startsWith('sb_')) H.Authorization = `Bearer ${KEY}`;
async function rest(path: string, init: RequestInit = {}, as?: string) {
  const headers = as ? { apikey: ANON || KEY, Authorization: `Bearer ${as}`, 'Content-Type': 'application/json' } : H;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> || {}) } });
  const t = await r.text(); const data = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(`${path.split('?')[0]} ${r.status} ${t.slice(0, 200)}`);
  return data;
}
const rpc = (name: string, args: unknown, as?: string) => rest(`rpc/${name}`, { method: 'POST', body: JSON.stringify(args) }, as);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Meta = { version: string; token: string; pageId: string; igId: string };
async function meta(shop: string): Promise<Meta> {
  const a = (await rest(`shop_admin?shop_id=eq.${shop}&select=nexo:data->settings->nexo`))?.[0]?.nexo || {};
  const token = (await rest(`shop_secrets?shop_id=eq.${shop}&name=eq.fb_page_token&select=value`))?.[0]?.value ?? '';
  const v = a?.whatsapp?.version;
  return { version: /^v\d{2}\.\d$/.test(v || '') ? v : 'v26.0', token, pageId: String(a?.messenger?.pageId || ''), igId: String(a?.instagram?.igId || '') };
}

// Todo lo que se necesita para comprobar un canal. Las claves nunca salen de aquí.
async function channelCfg(shop: string) {
  const [s, a, sec] = await Promise.all([rest(`shops?id=eq.${shop}&select=slug`), rest(`shop_admin?shop_id=eq.${shop}&select=nexo:data->settings->nexo`),
    rest(`shop_secrets?shop_id=eq.${shop}&name=in.(wa_token,wa_app_secret,fb_page_token,twilio_token)&select=name,value`)]);
  const n = a?.[0]?.nexo || {}; const k = Object.fromEntries((sec || []).map((x: any) => [x.name, x.value]));
  const id = (v: unknown) => String(v || '').replace(/\D/g, ''); const v = n.whatsapp?.version;
  return { version: /^v\d{2}\.\d$/.test(v || '') ? v : 'v26.0', hook: `${SUPABASE_URL}/functions/v1/nexo?tienda=${s?.[0]?.slug || ''}`,
    waToken: k.wa_token || '', appSecret: k.wa_app_secret || '', pageToken: k.fb_page_token || '', smsToken: k.twilio_token || '',
    phoneId: id(n.whatsapp?.phoneId), wabaId: id(n.whatsapp?.wabaId), pageId: id(n.messenger?.pageId), igId: id(n.instagram?.igId), smsSid: String(n.sms?.sid || '').trim(), smsFrom: String(n.sms?.from || '') };
}
// El estado se guarda un rato en memoria para no preguntarle a Meta en cada visita.
const readyCache = new Map<string, { at: number; key: string; out: any }>();
async function ready(shop: string) {
  const c = await channelCfg(shop); const key = JSON.stringify([c.pageToken, c.pageId, c.igId, c.appSecret, c.version]); const hit = readyCache.get(shop);
  if (hit && hit.key === key && Date.now() - hit.at < (hit.out.facebook.ok || hit.out.instagram.ok ? 5 : 1) * 60e3) return hit.out;
  const out = await publishReady(c); readyCache.set(shop, { at: Date.now(), key, out }); return out;
}

// Enlace temporal (1 h) para que Meta descargue la foto del bucket privado.
// Solo rutas como las que crea la app: <tienda>/publicaciones/<archivo>. Nada de «..» ni otras carpetas.
const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
function photoPath(shop: string, path: unknown): string {
  const seg = String(path || '').split('/');
  if (seg.length !== 3 || seg[0] !== shop || seg[1] !== 'publicaciones' || !FILE.test(seg[2]) || seg[2].includes('..')) throw new Error('Foto no válida');
  return seg.join('/');
}
async function signed(path: string): Promise<string> {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/nexo-media/${path.split('/').map(encodeURIComponent).join('/')}`, { method: 'POST', headers: H, body: JSON.stringify({ expiresIn: 3600 }) });
  const d = await r.json(); if (!r.ok || !d?.signedURL) throw new Error('No se pudo preparar la foto');
  return `${SUPABASE_URL}/storage/v1${d.signedURL}`;
}

// El token va en la cabecera (nunca en la URL) y solo se guardan mensajes de Meta, no textos internos.
async function graph(m: Meta, path: string, params: Record<string, unknown>, method = 'POST') {
  const url = `https://graph.facebook.com/${m.version}/${path}`;
  const headers = { Authorization: `Bearer ${m.token}`, 'Content-Type': 'application/json' };
  let r: Response;
  try {
    r = method === 'GET' ? await fetch(`${url}?${new URLSearchParams(params as Record<string, string>)}`, { headers })
      : await fetch(url, { method, headers, body: JSON.stringify(params) });
  } catch { throw new Error('No hay conexión con Meta. Intenta de nuevo.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.error) throw new Error(String(d?.error?.error_user_msg || d?.error?.message || `Meta respondió ${r.status}`).replace(/access_token=[^&\s]+/gi, 'access_token=…'));
  return d;
}

async function toFacebook(m: Meta, body: string, photos: string[]) {
  if (!m.pageId || !m.token) throw new Error('Facebook no está conectado (falta la página o su token en Configuración → Canales).');
  let id: string;
  if (!photos.length) id = (await graph(m, `${m.pageId}/feed`, { message: body })).id;
  else if (photos.length === 1) { const d = await graph(m, `${m.pageId}/photos`, { url: photos[0], caption: body }); id = d.post_id || d.id; }
  else {
    const ids = []; for (const url of photos) ids.push((await graph(m, `${m.pageId}/photos`, { url, published: false })).id);
    id = (await graph(m, `${m.pageId}/feed`, { message: body, attached_media: ids.map(media_fbid => ({ media_fbid })) })).id;
  }
  return { id, url: `https://www.facebook.com/${id}` };
}

async function waitReady(m: Meta, container: string) {
  for (let i = 0; i < 10; i++) {
    const s = (await graph(m, container, { fields: 'status_code' }, 'GET')).status_code;
    if (s === 'FINISHED' || !s) return; if (s === 'ERROR' || s === 'EXPIRED') throw new Error('Instagram no pudo procesar la foto');
    await sleep(1500);
  }
}
async function toInstagram(m: Meta, body: string, photos: string[]) {
  if (!m.igId || !m.token) throw new Error('Instagram no está conectado (falta la cuenta o el token en Configuración → Canales).');
  if (!photos.length) throw new Error('Instagram necesita al menos una foto.');
  let container: string;
  if (photos.length === 1) container = (await graph(m, `${m.igId}/media`, { image_url: photos[0], caption: body })).id;
  else {
    const kids = []; for (const image_url of photos.slice(0, 10)) kids.push((await graph(m, `${m.igId}/media`, { image_url, is_carousel_item: true })).id);
    container = (await graph(m, `${m.igId}/media`, { media_type: 'CAROUSEL', children: kids.join(','), caption: body })).id;
  }
  await waitReady(m, container);
  const id = (await graph(m, `${m.igId}/media_publish`, { creation_id: container })).id;
  const url = await graph(m, id, { fields: 'permalink' }, 'GET').then(d => d.permalink).catch(() => '');
  return { id, url };
}

// NexSocial recibe solo el permiso; la tienda, el texto y las fotos los lee de esta base al canjearlo.
const NEXSOCIAL = (Deno.env.get('NEXSOCIAL_URL') || 'https://nexsocial-sigma.vercel.app').replace(/\/$/, '');
async function nexsocial(shop: string, payload: Record<string, unknown>, ms: number) {
  const ticket = await rpc('nexsocial_ticket_create', { p_shop: shop, p_payload: payload });
  let r: Response;
  try { r = await fetch(`${NEXSOCIAL}/api/shop/publish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket }), signal: AbortSignal.timeout(ms) }); }
  catch { throw new Error('NexSocial no respondió. Vuelve a programarla: si ya había salido, no se repite.'); }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new Error(String(d?.error || `NexSocial respondió ${r.status}`));
  return d;
}
async function toNexsocial(post: any, photos: string[]) {
  const d = await nexsocial(post.shop_id, { action: 'publish', ref: post.id, caption: post.body, photos: photos.map((url, i) => ({ url, ratio: Number(post.media[i]?.ratio) || null })) }, 60e3);
  if (!d.id) throw new Error('NexSocial no confirmó la publicación. Vuelve a programarla: si ya había salido, no se repite.');
  return { id: String(d.id), url: String(d.url || '') };
}
// ¿Hay una cuenta de NexSocial conectada ahora mismo? Lo dice NexSocial (allá se puede desconectar). null = no se sabe.
const nsCache = new Map<string, { at: number; out: { ok: boolean | null; user: string } }>();
async function nsReady(shop: string) {
  const hit = nsCache.get(shop); if (hit && Date.now() - hit.at < 60e3) return hit.out;
  try {
    if (!(await rest(`nexsocial_links?shop_id=eq.${shop}&used_at=not.is.null&select=id&limit=1`))?.length) return { ok: false, user: '' }; // nunca se conectó
    const d = await nexsocial(shop, { action: 'status' }, 8e3); const out = { ok: d.connected === true, user: String(d.username || '') };
    if (out.ok) nsCache.set(shop, { at: Date.now(), out });
    return out;
  } catch (e) { console.error('business nexsocial', (e as Error).message.slice(0, 200)); return { ok: null, user: '' }; }
}

// Publica una publicación ya reservada (status = publicando). Nunca deja una en «publicando».
async function run(post: any) {
  const results: Record<string, unknown> = { ...(post.results || {}) }; let failed = false;
  try {
    const m = await meta(post.shop_id);
    const photos: string[] = [];
    for (const x of (post.media || []).slice(0, 10)) photos.push(await signed(photoPath(post.shop_id, x?.path)));
    for (const net of ['facebook', 'instagram', 'nexsocial']) {
      if (!post.networks.includes(net) || (results[net] as any)?.id) continue; // no repetir lo que ya salió
      try { results[net] = { ...(net === 'facebook' ? await toFacebook(m, post.body, photos) : net === 'instagram' ? await toInstagram(m, post.body, photos) : await toNexsocial(post, photos)), at: new Date().toISOString() }; }
      catch (e) { failed = true; results[net] = { error: String((e as Error).message).slice(0, 300), at: new Date().toISOString() }; }
    }
  } catch (e) {
    failed = true; const msg = String((e as Error).message);
    console.error('business run', post.id, msg.slice(0, 300));
    results._ = { error: msg === 'Foto no válida' || msg.startsWith('No se pudo preparar') ? msg : 'No se pudo preparar la publicación. Intenta de nuevo.' };
  }
  await rest(`biz_posts?id=eq.${post.id}`, { method: 'PATCH', body: JSON.stringify({ status: failed ? 'fallida' : 'publicada', results, tries: (post.tries || 0) + 1 }) });
  return { ok: !failed, results };
}
// Reserva atómica: solo una llamada gana la publicación.
async function claim(filter: string) {
  return (await rest(`biz_posts?${filter}&status=eq.programada`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status: 'publicando' }) }))?.[0] || null;
}

async function due(req: Request) {
  if (!(await rpc('nexo_srv_internal_ok', { p_key: req.headers.get('x-nexo-internal') || '' }))) return json({ ok: false }, 403);
  // Se rescata lo que quedó a medias hace más de 15 min (la función se cortó).
  await rest(`biz_posts?status=eq.publicando&updated_at=lt.${new Date(Date.now() - 15 * 60e3).toISOString()}`, { method: 'PATCH', body: JSON.stringify({ status: 'fallida', results: { _: { error: 'Se interrumpió al publicar. Revísala y vuelve a programarla.' } } }) });
  const list = await rest(`biz_posts?status=eq.programada&scheduled_at=lte.${new Date().toISOString()}&networks=ov.{instagram,facebook,nexsocial}&select=id&order=scheduled_at&limit=10`);
  let n = 0;
  for (const { id } of list || []) { const p = await claim(`id=eq.${id}`); if (p) { await run(p); n++; } }
  return json({ ok: true, published: n });
}

async function user(req: Request) {
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON || KEY, Authorization: `Bearer ${jwt}` } });
  return r.ok ? jwt : null;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const accion = new URL(req.url).searchParams.get('accion');
  try {
    if (accion === 'vencidas' && req.method === 'POST') return await due(req);
    const jwt = await user(req); if (!jwt) return json({ ok: false, error: 'Inicia sesión' }, 401);
    if (accion === 'estado') {
      const shop = new URL(req.url).searchParams.get('shop') || '';
      if (!UUID.test(shop) || (await rpc('nx_shop_rank', { p_shop: shop }, jwt)) < 1) return json({ ok: false, error: 'Sin permiso' }, 403);
      const [r, ns] = await Promise.all([ready(shop), nsReady(shop)]);
      return json({ ok: true, nexsocial: ns.ok, nexsocialUser: ns.user, facebook: r.facebook.ok, instagram: r.instagram.ok, why: { facebook: r.facebook.why, instagram: r.instagram.why } });
    }
    if ((accion === 'comprobar' || accion === 'arreglar') && req.method === 'POST') {
      const b = await req.json().catch(() => ({})); const shop = String(b.shop || '');
      if (!UUID.test(shop) || (await rpc('nx_shop_rank', { p_shop: shop }, jwt)) < 5) return json({ ok: false, error: 'Solo el dueño de la tienda conecta los canales.' }, 403);
      const c = await channelCfg(shop); readyCache.delete(shop);
      if (accion === 'arreglar') {
        if (b.que !== 'unir-whatsapp' && b.que !== 'unir-pagina') return json({ ok: false, error: 'Acción no válida' }, 400);
        const err = b.que === 'unir-whatsapp' ? await joinWhatsapp(c) : await joinPage(c);
        return err ? json({ ok: false, error: err }, 400) : json({ ok: true });
      }
      const swap = async (r: any) => { // pegaron el token del usuario del sistema: se guarda el de la página, que es el que sirve para enviar y publicar
        if (r.swap) await rest(`shop_secrets?shop_id=eq.${shop}&name=eq.fb_page_token`, { method: 'PATCH', body: JSON.stringify({ value: r.swap, updated_at: new Date().toISOString() }) });
        return r.items;
      };
      const items = b.canal === 'whatsapp' ? await checkWhatsapp(c) : b.canal === 'sms' ? await checkSms(c)
        : b.canal === 'facebook' ? await swap(await checkFacebook(c)) : b.canal === 'instagram' ? await swap(await checkInstagram(c)) : null;
      return items ? json({ ok: true, state: stateOf(items), items, at: new Date().toISOString() }) : json({ ok: false, error: 'Canal no válido' }, 400);
    }
    if (accion === 'publicar' && req.method === 'POST') {
      const { post } = await req.json().catch(() => ({}));
      if (!UUID.test(String(post || ''))) return json({ ok: false, error: 'Publicación no válida' }, 400);
      // Con la sesión de la persona: RLS decide si la ve; el nivel lo dice la base.
      const p0 = (await rest(`biz_posts?id=eq.${post}&select=id,shop_id,status,scheduled_at`, {}, jwt))?.[0];
      if (!p0 || (await rpc('nx_shop_rank', { p_shop: p0.shop_id }, jwt)) < 3) return json({ ok: false, error: 'Solo un supervisor o más publica' }, 403);
      if (p0.status !== 'programada') return json({ ok: false, error: 'Primero prográmala (no está en «programada»)' }, 409);
      const p = await claim(`id=eq.${post}`); if (!p) return json({ ok: false, error: 'Ya se está publicando' }, 409);
      if (!p.networks.length) { await rest(`biz_posts?id=eq.${post}`, { method: 'PATCH', body: JSON.stringify({ status: 'programada' }) }); return json({ ok: false, error: 'Elige al menos una red para publicar ahora' }, 400); }
      return json(await run(p));
    }
    return json({ ok: false, error: 'Acción no válida' }, 404);
  } catch (e) {
    console.error('business', (e as Error).message);
    return json({ ok: false, error: 'Algo falló. Intenta de nuevo.' }, 500);
  }
});
