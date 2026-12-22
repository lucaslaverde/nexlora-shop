// Nexo · puente de mensajería de Nexlora Shop.
//   <proyecto>/functions/v1/nexo?tienda=<slug>              ← webhook de WhatsApp (Meta)
//   <proyecto>/functions/v1/nexo?tienda=<slug>&canal=sms     ← SMS entrantes y estados (Twilio)
//   <proyecto>/functions/v1/nexo?tienda=<slug>&canal=correo&k=<clave>  ← correos entrantes (Brevo Inbound)
//   POST { action: 'send', ... } con la sesión del dueño     ← enviar por WhatsApp, SMS o correo
// Se despliega SIN verificación de JWT (Meta y Twilio no mandan sesión); cada ruta verifica
// su propia firma: X-Hub-Signature-256 (Meta), X-Twilio-Signature (Twilio), clave en la URL
// (Brevo) o la sesión del dueño (enviar).
//   npx supabase functions deploy nexo --no-verify-jwt --project-ref <ref>
// @ts-ignore: módulo JS compartido con el panel
import { autoReplies } from '../_shared/auto.js';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const PUBLIC_URL = `${SUPABASE_URL}/functions/v1/nexo`;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const text = (body: string, status = 200, type = 'text/plain') => new Response(body, { status, headers: { 'Content-Type': type, ...CORS } });

const H: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json' };
if (!KEY.startsWith('sb_')) H.Authorization = `Bearer ${KEY}`;
async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers as Record<string, string> || {}) } });
  const t = await r.text(); const data = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(`${path.split('?')[0]} ${r.status} ${t.slice(0, 200)}`);
  return data;
}
const rpc = (name: string, args: unknown) => rest(`rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });

type Shop = { id: string; slug: string; owner_id: string; cfg: Record<string, any>; mail: Record<string, any> };
async function shopBySlug(slug: string): Promise<Shop | null> {
  const s = (await rest(`shops?slug=eq.${encodeURIComponent(slug)}&select=id,slug,owner_id`))?.[0];
  if (!s) return null;
  const a = (await rest(`shop_admin?shop_id=eq.${s.id}&select=data->settings->nexo,data->settings->mail,data->settings->storeName,data->settings->storeUrl`))?.[0] || {};
  return { ...s, cfg: { ...(a.nexo || {}), storeName: a.storeName, storeUrl: a.storeUrl }, mail: a.mail || {} };
}
async function secret(shop: string, name: string): Promise<string> {
  return (await rest(`shop_secrets?shop_id=eq.${shop}&name=eq.${name}&select=value`))?.[0]?.value ?? '';
}

// ---------- Firmas ----------
const enc = new TextEncoder();
async function hmac(alg: 'SHA-256' | 'SHA-1', key: string, data: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: alg }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
const hex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
function same(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

// ---------- WhatsApp (Meta Cloud API) ----------
const waVersion = (cfg: any) => /^v\d{2}\.\d$/.test(cfg?.whatsapp?.version || '') ? cfg.whatsapp.version : 'v26.0';
function waText(m: any): string {
  switch (m.type) {
    case 'text': return m.text?.body ?? '';
    case 'button': return m.button?.text ?? '';
    case 'interactive': return m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '';
    case 'image': return '📷 Foto' + (m.image?.caption ? `: ${m.image.caption}` : '');
    case 'video': return '🎥 Video' + (m.video?.caption ? `: ${m.video.caption}` : '');
    case 'audio': return m.audio?.voice ? '🎤 Nota de voz' : '🎵 Audio';
    case 'document': return '📄 ' + (m.document?.filename || 'Documento') + (m.document?.caption ? `: ${m.document.caption}` : '');
    case 'sticker': return '🙂 Sticker';
    case 'location': return `📍 Ubicación: ${m.location?.name || ''} https://maps.google.com/?q=${m.location?.latitude},${m.location?.longitude}`.trim();
    case 'contacts': return '👤 Contacto: ' + (m.contacts?.[0]?.name?.formatted_name || '');
    case 'reaction': return `Reaccionó ${m.reaction?.emoji || ''}`;
    default: return `[${m.type}]`;
  }
}
async function waInbound(shop: Shop, raw: string, sig: string) {
  const appSecret = await secret(shop.id, 'wa_app_secret');
  if (!appSecret) return json({ ok: false, why: 'sin clave secreta' }, 401);
  const want = 'sha256=' + hex(await hmac('SHA-256', appSecret, raw));
  if (!same(want, sig || '')) return json({ ok: false, why: 'firma' }, 401);
  const body = JSON.parse(raw);
  for (const e of body.entry ?? []) for (const ch of e.changes ?? []) {
    const v = ch.value ?? {};
    // Solo el número configurado en esta tienda (una app de Meta puede tener varios).
    if (shop.cfg?.whatsapp?.phoneId && v.metadata?.phone_number_id && v.metadata.phone_number_id !== shop.cfg.whatsapp.phoneId) continue;
    const names: Record<string, string> = Object.fromEntries((v.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name ?? '']));
    for (const m of v.messages ?? []) {
      const media = m[m.type]?.id ? { mediaId: m[m.type].id, mime: m[m.type].mime_type } : {};
      const mid = await rpc('nexo_inbound', { p_shop: shop.id, p_channel: 'whatsapp', p_address: String(m.from).replace(/\D/g, ''), p_name: names[m.from] ?? '', p_body: waText(m), p_ext: m.id, p_meta: { type: m.type, ...media, ...(m.context?.id ? { replyTo: m.context.id } : {}) } });
      if (m.type !== 'reaction') await runAuto(shop, mid, waText(m));
    }
    for (const s of v.statuses ?? []) await rpc('nexo_status', { p_shop: shop.id, p_ext: s.id, p_status: s.status, p_error: s.errors?.[0] ? `${s.errors[0].code} ${s.errors[0].title}` : null });
  }
  return json({ ok: true });
}
async function waSend(shop: Shop, to: string, msg: { text?: string; template?: { name: string; lang?: string; params?: string[] } }) {
  const token = await secret(shop.id, 'wa_token'); const phoneId = shop.cfg?.whatsapp?.phoneId;
  if (!token || !phoneId) throw new Error('WhatsApp no está conectado: falta el token o el identificador del número (Configuración → Canales).');
  const payload: any = { messaging_product: 'whatsapp', recipient_type: 'individual', to };
  if (msg.template) {
    payload.type = 'template';
    payload.template = { name: msg.template.name, language: { code: msg.template.lang || 'es' } };
    if (msg.template.params?.length) payload.template.components = [{ type: 'body', parameters: msg.template.params.map(t => ({ type: 'text', text: String(t).slice(0, 1000) })) }];
  } else { payload.type = 'text'; payload.text = { body: msg.text, preview_url: /https?:\/\//.test(msg.text || '') }; }
  const r = await fetch(`https://graph.facebook.com/${waVersion(shop.cfg)}/${phoneId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = out?.error; const code = e?.code;
    const hint = code === 131047 || code === 131026 ? 'Pasaron más de 24 h desde el último mensaje del cliente: usa una plantilla aprobada.'
      : code === 190 ? 'El token de WhatsApp venció o es inválido: genera uno permanente (usuario del sistema) y pégalo de nuevo.'
      : code === 131049 ? 'Meta no entregó el mensaje para cuidar la experiencia del cliente (límite de marketing por persona). Intenta otro día.'
      : code === 132001 ? 'La plantilla no existe o no está aprobada en ese idioma.' : '';
    throw new Error(`WhatsApp respondió ${r.status}${code ? ` (${code})` : ''}: ${e?.message || ''}${hint ? ' · ' + hint : ''}`);
  }
  return out?.messages?.[0]?.id as string;
}

// ---------- SMS (Twilio) ----------
async function twilioValid(shop: Shop, url: string, params: URLSearchParams, sig: string) {
  const tok = await secret(shop.id, 'twilio_token'); if (!tok) return false;
  const data = url + [...params.keys()].sort().map(k => k + params.get(k)).join('');
  return same(b64(await hmac('SHA-1', tok, data)), sig || '');
}
async function smsSend(shop: Shop, to: string, body: string) {
  const sid = shop.cfg?.sms?.sid; const from = shop.cfg?.sms?.from; const tok = await secret(shop.id, 'twilio_token');
  if (!sid || !from || !tok) throw new Error('SMS no está conectado: falta el Account SID, el número de Twilio o el Auth Token (Configuración → Canales).');
  const form = new URLSearchParams({ To: '+' + to, From: from, Body: body, StatusCallback: `${PUBLIC_URL}?tienda=${shop.slug}&canal=sms` });
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, { method: 'POST', headers: { Authorization: 'Basic ' + btoa(`${sid}:${tok}`), 'Content-Type': 'application/x-www-form-urlencoded' }, body: form });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Twilio respondió ${r.status}: ${out?.message || ''}`);
  return out.sid as string;
}

// ---------- Correo (Brevo) ----------
async function mailSend(shop: Shop, to: string, name: string, subject: string, body: string) {
  const k = await secret(shop.id, 'brevo_key'); const from = shop.mail?.fromEmail;
  if (!k || !from) throw new Error('El correo no está conectado: configura Brevo en Configuración → Notificaciones.');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': k, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { email: from, name: shop.mail?.fromName || shop.slug }, to: [{ email: to, ...(name ? { name } : {}) }], subject: subject || 'Respuesta a tu mensaje', textContent: body, ...(shop.mail?.replyTo ? { replyTo: { email: shop.mail.replyTo } } : {}) }) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Brevo respondió ${r.status}: ${out?.message || ''}`);
  return out.messageId as string;
}

// ---------- Respuestas automáticas (bienvenida, palabras clave, fuera de horario) ----------
async function runAuto(shop: Shop, mid: number | null, incoming: string) {
  const cfg = shop.cfg?.auto;
  if (!mid || !cfg) return;
  const m = (await rest(`chat_messages?id=eq.${mid}&select=thread_id,chat_threads(id,channel,address,name)`))?.[0];
  const th = m?.chat_threads; if (!th) return;
  const ins = await rest(`chat_messages?thread_id=eq.${th.id}&dir=eq.in&select=id&limit=2`);
  const outs = await rest(`chat_messages?thread_id=eq.${th.id}&dir=eq.out&select=meta,created_at&order=id.desc&limit=20`);
  // Si un asesor está atendiendo (respondió hace menos de 30 min), el robot no se mete.
  if (outs.some((o: any) => !o.meta?.auto && Date.now() - new Date(o.created_at).getTime() < 30 * 6e4)) return;
  const recent = outs.filter((o: any) => o.meta?.auto).map((o: any) => ({ key: o.meta.key, at: o.created_at }));
  const vars = { nombre: (th.name || '').split(' ')[0], tienda: shop.cfg?.storeName || shop.slug, enlace: shop.cfg?.storeUrl || '' };
  for (const r of autoReplies(cfg, incoming, { first: ins.length === 1, recent, vars })) {
    try {
      const ext = th.channel === 'whatsapp' ? await waSend(shop, th.address, { text: r.text }) : await smsSend(shop, th.address, r.text);
      await rest('chat_messages', { method: 'POST', body: JSON.stringify({ shop_id: shop.id, thread_id: th.id, dir: 'out', body: r.text, ext_id: ext || null, status: 'sent', meta: { auto: true, key: r.key, kind: r.kind, by: 'Respuesta automática' } }) });
    } catch (e) { console.warn('auto', (e as Error).message); }
  }
}

// ---------- Enviar (dueño con sesión) ----------
async function ownerOf(req: Request): Promise<string | null> {
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt || jwt === KEY) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${jwt}` } });
  if (!r.ok) return null;
  return (await r.json())?.id ?? null;
}
async function send(req: Request, slug: string, b: any) {
  const uid = await ownerOf(req);
  if (!uid) return json({ ok: false, error: 'Inicia sesión en el panel.' }, 401);
  const shop = await shopBySlug(slug);
  if (!shop || shop.owner_id !== uid) return json({ ok: false, error: 'Sin permiso sobre esta tienda.' }, 403);
  const msgText = String(b.text ?? '').trim().slice(0, 4096);
  let th = b.thread ? (await rest(`chat_threads?id=eq.${encodeURIComponent(b.thread)}&shop_id=eq.${shop.id}&select=*`))?.[0] : null;
  if (!th && b.to) { // conversación nueva iniciada por la tienda
    const channel = ['whatsapp', 'sms', 'email'].includes(b.to.channel) ? b.to.channel : '';
    const address = channel === 'email' ? String(b.to.address || '').trim().toLowerCase() : String(b.to.address || '').replace(/\D/g, '').replace(/^(3\d{9})$/, '57$1');
    if (!channel || !address || (channel === 'email' ? !/^\S+@\S+\.\S+$/.test(address) : address.length < 11)) return json({ ok: false, error: 'Destino no válido' }, 400);
    th = await rpc('nexo_thread_for', { p_shop: shop.id, p_channel: channel, p_address: address, p_name: String(b.to.name || '').slice(0, 80) });
  }
  if (!th) return json({ ok: false, error: 'Conversación no encontrada' }, 404);
  if (!msgText && !b.template) return json({ ok: false, error: 'Mensaje vacío' }, 400);
  let ext = ''; let body = msgText;
  try {
    if (th.channel === 'whatsapp') {
      const open = th.last_in_at && Date.now() - new Date(th.last_in_at).getTime() < 24 * 36e5;
      if (!b.template && !open) return json({ ok: false, error: 'La ventana de 24 h está cerrada: WhatsApp solo deja enviar una plantilla aprobada.' }, 409);
      ext = await waSend(shop, th.address, b.template ? { template: b.template } : { text: msgText });
      if (b.template) body = msgText || `[Plantilla ${b.template.name}]`;
    } else if (th.channel === 'sms') ext = await smsSend(shop, th.address, msgText.slice(0, 1500));
    else if (th.channel === 'email') ext = await mailSend(shop, th.address, th.name, String(b.subject || ''), msgText);
  } catch (e) { return json({ ok: false, error: (e as Error).message }, 502); }
  const row = (await rest('chat_messages', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ shop_id: shop.id, thread_id: th.id, dir: 'out', body, ext_id: ext || null, status: th.channel === 'web' ? 'ok' : 'sent', meta: { by: String(b.by || 'Yo').slice(0, 40), ...(b.template ? { template: b.template.name } : {}), ...(b.auto ? { auto: true } : {}) } }) }))?.[0];
  await rest(`chat_threads?id=eq.${th.id}`, { method: 'PATCH', body: JSON.stringify({ last_at: new Date().toISOString() }) });
  return json({ ok: true, message: row, thread: th.id });
}

// ---------- Rutas ----------
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return text('ok');
  const url = new URL(req.url);
  const slug = (url.searchParams.get('tienda') ?? '').toLowerCase().slice(0, 80);
  const canal = url.searchParams.get('canal') ?? 'whatsapp';
  try {
    if (req.method === 'GET') {
      // Verificación del webhook de Meta: devuelve el reto si el token coincide.
      if (url.searchParams.get('hub.mode') === 'subscribe') {
        const shop = slug ? await shopBySlug(slug) : null;
        const want = shop?.cfg?.whatsapp?.verify;
        return want && same(want, url.searchParams.get('hub.verify_token') ?? '') ? text(url.searchParams.get('hub.challenge') ?? '') : text('token no coincide', 403);
      }
      return json({ ok: true, info: 'Nexo · mensajería de Nexlora Shop' });
    }
    if (req.method !== 'POST') return text('método', 405);
    const type = req.headers.get('content-type') || '';
    if (type.includes('application/json') && req.headers.get('authorization') && !req.headers.get('x-hub-signature-256')) {
      const b = await req.json();
      if (b?.action === 'send') return await send(req, slug, b);
      if (b?.action === 'ping') { const uid = await ownerOf(req); const shop = await shopBySlug(slug); return json({ ok: !!uid && shop?.owner_id === uid, whatsapp: !!(shop?.cfg?.whatsapp?.phoneId && await secret(shop.id, 'wa_token')), sms: !!(shop?.cfg?.sms?.sid && await secret(shop.id, 'twilio_token')), email: !!(shop?.mail?.fromEmail && await secret(shop.id, 'brevo_key')) }); }
      return json({ ok: false, error: 'acción' }, 400);
    }
    const shop = slug ? await shopBySlug(slug) : null;
    if (!shop) return json({ ok: false, why: 'tienda' }, 404);
    if (canal === 'sms') {
      const params = new URLSearchParams(await req.text());
      if (!await twilioValid(shop, `${PUBLIC_URL}${url.search}`, params, req.headers.get('x-twilio-signature') ?? '')) return text('firma', 403);
      if (params.get('MessageStatus') && !params.get('Body')) {
        const map: Record<string, string> = { sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed', undelivered: 'failed' };
        const s = map[params.get('MessageStatus') ?? '']; if (s) await rpc('nexo_status', { p_shop: shop.id, p_ext: params.get('MessageSid'), p_status: s, p_error: params.get('ErrorCode') });
      } else {
        const media = Number(params.get('NumMedia') || 0);
        const mid = await rpc('nexo_inbound', { p_shop: shop.id, p_channel: 'sms', p_address: (params.get('From') ?? '').replace(/\D/g, ''), p_name: '', p_body: (params.get('Body') ?? '') + (media ? ` 📎 ${media} adjunto(s)` : ''), p_ext: params.get('MessageSid'), p_meta: media ? { media: params.get('MediaUrl0') } : {} });
        await runAuto(shop, mid, params.get('Body') ?? '');
      }
      return text('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', 200, 'text/xml');
    }
    if (canal === 'correo') {
      const k = shop.cfg?.email?.inboundKey;
      if (!k || !same(k, url.searchParams.get('k') ?? '')) return text('clave', 403);
      const b = await req.json();
      for (const it of b.items ?? [b]) {
        const from = String(it.From?.Address ?? it.ReplyTo?.Address ?? '').toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(from)) continue;
        const body = String(it.ExtractedMarkdownMessage ?? it.RawTextBody ?? '').slice(0, 4000);
        await rpc('nexo_inbound', { p_shop: shop.id, p_channel: 'email', p_address: from, p_name: it.From?.Name ?? '', p_body: (it.Subject ? `✉️ ${it.Subject}\n` : '') + body, p_ext: it.MessageId ?? it.Uuid?.[0] ?? null, p_meta: { subject: it.Subject ?? '' } });
      }
      return json({ ok: true });
    }
    return await waInbound(shop, await req.text(), req.headers.get('x-hub-signature-256') ?? '');
  } catch (e) {
    console.error('nexo', slug, canal, (e as Error).message);
    return json({ ok: false }, 500);
  }
});
