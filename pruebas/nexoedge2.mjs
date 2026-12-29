// Prueba lo nuevo de la Edge Function «nexo» (v2) en Node con Supabase, Meta, Claude y push simulados.
// Uso: node pruebas/nexoedge2.mjs "$(pwd -W)"
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createHmac, createECDH, createDecipheriv, hkdfSync, webcrypto } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.argv[2] || '.';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- Base ----------
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role; grant usage on schema public to anon, authenticated, service_role;
  create schema net; create table net.salida (url text, body jsonb, headers jsonb); grant usage on schema net to public; grant insert on net.salida to public;
  create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql security definer as $$ insert into net.salida values (url, body, headers) returning 1::bigint $$;
`);
await db.exec(readFileSync(ROOT + '/supabase/schema.sql', 'utf8'));
const DUE = '11111111-1111-1111-1111-111111111111', AGE = '22222222-2222-2222-2222-222222222222', AJENO = '33333333-3333-3333-3333-333333333333', CLI = '44444444-4444-4444-4444-444444444444';
await db.exec(`insert into auth.users (id, email) values ('${DUE}', 'lucas@x.co'), ('${AGE}', 'ana@x.co'), ('${AJENO}', 'z@x.co'), ('${CLI}', 'carla@x.co')`);
const q = (sql, p = []) => db.query(sql, p);
const shop = (await q(`insert into public.shops (owner_id, slug, name) values ($1, 'tienda', 'Tienda T') returning id`, [DUE])).rows[0].id;
await q(`insert into public.shop_members (shop_id, user_id, role, email) values ($1, $2, 'agente', 'ana@x.co')`, [shop, AGE]);
const APP_SECRET = 'a'.repeat(32);
const settings = { storeName: 'Tienda T', storeUrl: 'https://t.co/', mail: { fromEmail: 'hola@t.co' },
  nexo: { whatsapp: { phoneId: '999', verify: 'v' }, messenger: { pageId: '555' }, instagram: { igId: '777' }, ai: { on: true, delayMs: 0, instructions: 'Sé amable' } } };
await q('insert into public.shop_admin (shop_id, data) values ($1, $2)', [shop, { settings }]);
await q(`insert into public.shop_public (shop_id, data) values ($1, $2)`, [shop, { settings: { storeName: 'Tienda T', storeUrl: 'https://t.co/', currency: 'COP' }, products: [{ title: 'Taza 3D', price: 25000, slug: 'taza', status: 'active', stock: 3, description: '<p>Taza impresa</p>' }, { title: 'Oculto', price: 1, status: 'draft' }] }]);
for (const [n, v] of [['wa_token', 'EAAG-token'], ['wa_app_secret', APP_SECRET], ['fb_page_token', 'PAGE-token'], ['ai_key', 'sk-ant-' + 'x'.repeat(30)]]) await q('insert into public.shop_secrets (shop_id, name, value) values ($1, $2, $3)', [shop, n, v]);

// ---------- PostgREST + Storage + Auth falsos (llave de servicio) ----------
const SB = 'http://sb.test';
const eq = (u, k) => u.searchParams.get(k)?.replace(/^eq\./, '');
const files = new Map();
async function restFake(u, init) {
  const p = u.pathname.replace('/rest/v1/', ''); const body = init.body ? JSON.parse(init.body) : null; const m = init.method || 'GET';
  const rows = async (sql, args) => (await q(sql, args)).rows;
  if (p.startsWith('rpc/')) {
    const fn = p.slice(4); const keys = Object.keys(body);
    const casts = { p_users: '::uuid[]' };
    const call = `public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}${casts[k] || ''}`).join(', ')})`;
    const vals = keys.map(k => (body[k] !== null && typeof body[k] === 'object' && !Array.isArray(body[k]) ? JSON.stringify(body[k]) : body[k]));
    return fn === 'nexo_thread_for' ? (await rows(`select row_to_json(${call}) r`, vals))[0].r : (await rows(`select ${call} r`, vals))[0].r;
  }
  if (p === 'shops') return rows('select id, slug, owner_id from public.shops where slug = $1', [eq(u, 'slug')]);
  if (p === 'shop_admin') return rows(`select data->'settings'->'nexo' nexo, data->'settings'->'mail' mail, data->'settings'->>'storeName' "storeName", data->'settings'->>'storeUrl' "storeUrl" from public.shop_admin where shop_id = $1`, [eq(u, 'shop_id')]);
  if (p === 'shop_secrets') return rows('select value from public.shop_secrets where shop_id = $1 and name = $2', [eq(u, 'shop_id'), eq(u, 'name')]);
  if (p === 'chat_threads' && m === 'GET') return rows('select * from public.chat_threads where id = $1 and shop_id = $2', [eq(u, 'id'), eq(u, 'shop_id')]);
  if (p === 'chat_messages' && m === 'POST') return rows(`insert into public.chat_messages (shop_id, thread_id, dir, body, ext_id, status, meta, sender) values ($1,$2,$3,$4,$5,$6,$7,null) returning *`, [body.shop_id, body.thread_id, body.dir, body.body, body.ext_id, body.status, JSON.stringify(body.meta || {})]);
  if (p === 'chat_messages' && eq(u, 'thread_id') && u.searchParams.get('select') === 'ext_id') return rows('select ext_id from public.chat_messages where id = $1 and thread_id = $2', [eq(u, 'id'), eq(u, 'thread_id')]);
  if (p === 'chat_messages' && u.searchParams.get('id')) return rows(`select m.thread_id, json_build_object('id', t.id, 'channel', t.channel, 'address', t.address, 'name', t.name) chat_threads from public.chat_messages m join public.chat_threads t on t.id = m.thread_id where m.id = $1`, [eq(u, 'id')]);
  if (p === 'chat_messages' && eq(u, 'dir') === 'in') return rows(`select id from public.chat_messages where thread_id = $1 and dir = 'in' order by id limit 2`, [eq(u, 'thread_id')]);
  if (p === 'chat_messages' && eq(u, 'dir') === 'out') return rows(`select meta, created_at from public.chat_messages where thread_id = $1 and dir = 'out' order by id desc limit 20`, [eq(u, 'thread_id')]);
  throw new Error('ruta falsa no implementada: ' + m + ' ' + u.pathname + u.search);
}
const JWT = { 'jwt-due': { id: DUE, email: 'lucas@x.co' }, 'jwt-age': { id: AGE, email: 'ana@x.co' }, 'jwt-ajeno': { id: AJENO, email: 'z@x.co' }, 'jwt-cli': { id: CLI, email: 'carla@x.co' } };
const sent = { wa: [], fb: [], ai: [], push: [], links: [], tw: [] }; let aiReplyText = '¡Hola! La Taza 3D cuesta $25.000.';
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  const res = (obj, status = 200) => new Response(obj === null ? '' : JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.origin === SB && u.pathname === '/rest/v1/chat_messages' && init.headers?.Prefer === 'count=exact') {
    const from = u.searchParams.get('created_at').replace(/^gte\./, '');
    const n = (await q(`select count(*)::int n from public.chat_messages m join public.chat_threads t on t.id = m.thread_id where m.shop_id = $1 and m.dir in ('out','bot') and m.created_at >= $2 and t.channel = 'whatsapp'`, [eq(u, 'shop_id'), from])).rows[0].n;
    return new Response('[]', { status: 206, headers: { 'Content-Type': 'application/json', 'Content-Range': `0-0/${n}` } });
  }
  if (u.origin === SB && u.pathname.startsWith('/rest/v1/')) { try { return res(await restFake(u, init)); } catch (e) { return res({ message: e.message }, 400); } }
  if (u.origin === SB && u.pathname === '/auth/v1/user') { const t = (init.headers?.Authorization || '').split(' ')[1]; return JWT[t] ? res(JWT[t]) : res({ msg: 'bad' }, 401); }
  if (u.origin === SB && u.pathname === '/auth/v1/admin/generate_link') { const b = JSON.parse(init.body); sent.links.push(b); return res({ id: 'x', email: b.email, hashed_token: 'hash-' + b.email }); }
  if (u.origin === SB && u.pathname.startsWith('/storage/v1/object/sign/nexo-media/')) { const path = u.pathname.replace('/storage/v1/object/sign/nexo-media/', ''); return files.has(path) || /^[0-9a-f-]{36}\//.test(path) ? res({ signedURL: `/object/sign/nexo-media/${path}?token=t` }) : res({}, 404); }
  if (u.origin === SB && u.pathname.startsWith('/storage/v1/object/nexo-media/')) { files.set(u.pathname.replace('/storage/v1/object/nexo-media/', ''), { mime: init.headers['Content-Type'], size: init.body.length }); return res({ Key: 'ok' }); }
  if (u.host === 'graph.facebook.com' && init.method !== 'POST') return res({ url: 'https://lookaside.fbsbx.com/media/123', mime_type: 'image/jpeg', file_size: 5 });
  if (u.host === 'lookaside.fbsbx.com') return new Response(new Uint8Array([1, 2, 3, 4, 5]));
  if (u.host === 'graph.facebook.com' && u.pathname.endsWith('/me/messages')) { sent.fb.push({ auth: init.headers.Authorization, body: JSON.parse(init.body) }); return res({ message_id: 'm_out' + sent.fb.length }); }
  if (u.host === 'graph.facebook.com') { sent.wa.push({ url: u.pathname, body: JSON.parse(init.body) }); return res({ messages: [{ id: 'wamid.out.' + sent.wa.length }] }); }
  if (u.host === 'api.anthropic.com') { sent.ai.push({ key: init.headers['x-api-key'], body: JSON.parse(init.body) }); return res({ content: [{ type: 'text', text: aiReplyText }] }); }
  if (u.host === 'fcm.googleapis.com') { sent.push.push({ url, headers: init.headers, body: init.body, redirect: init.redirect }); return new Response('', { status: 201 }); }
  if (u.host === 'api.twilio.com' || u.host === 'pricing.twilio.com') {
    sent.tw.push({ url: u.pathname + u.search, method: init.method || 'GET', auth: init.headers?.Authorization, body: init.body ? Object.fromEntries(new URLSearchParams(String(init.body))) : null });
    if (u.host === 'pricing.twilio.com') return res({ iso_country: 'US', price_unit: 'USD', phone_number_prices: [{ number_type: 'local', base_price: '1.15', current_price: '1.15' }, { number_type: 'toll free', base_price: '2.15', current_price: '2.15' }] });
    if (u.pathname.includes('/AvailablePhoneNumbers/')) return res({ available_phone_numbers: [{ phone_number: '+13055550101', friendly_name: '(305) 555-0101', locality: 'Miami', region: 'FL', iso_country: 'US', address_requirements: 'none', capabilities: { voice: true, SMS: true, MMS: true } }] });
    if (u.pathname.endsWith('/IncomingPhoneNumbers.json') && init.method === 'POST') {
      const b = Object.fromEntries(new URLSearchParams(String(init.body)));
      if (b.PhoneNumber === '+13055550199') return res({ code: 21422, message: 'not available' }, 400);
      return res({ sid: 'PN' + 'b'.repeat(32), phone_number: b.PhoneNumber, friendly_name: b.FriendlyName, iso_country: 'US', sms_url: b.SmsUrl, capabilities: { voice: true, sms: true, mms: true } });
    }
    if (u.pathname.endsWith('/IncomingPhoneNumbers.json')) return res({ incoming_phone_numbers: [{ sid: 'PN' + 'a'.repeat(32), phone_number: '+13055550000', friendly_name: 'Viejo', sms_url: 'https://otro.sitio/sms', capabilities: { voice: true, sms: true } }] });
    if (/\/IncomingPhoneNumbers\/PN\w+\.json$/.test(u.pathname)) { const b = Object.fromEntries(new URLSearchParams(String(init.body))); return res({ sid: u.pathname.match(/PN\w+/)[0], phone_number: '+13055550000', sms_url: b.SmsUrl, capabilities: { sms: true } }); }
  }
  throw new Error('fetch inesperado ' + url);
};

// ---------- Llaves VAPID y una suscripción push real (para descifrar lo que llega) ----------
const { newVapidKeys } = await import(pathToFileURL(ROOT + '/supabase/functions/_shared/push.js'));
const vapid = await newVapidKeys();
const ua = createECDH('prime256v1'); ua.generateKeys();
const b64u = b => Buffer.from(b).toString('base64url');
const authSecret = webcrypto.getRandomValues(new Uint8Array(16));
const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: b64u(ua.getPublicKey()), auth: b64u(authSecret) };
function decryptPush(buf) { // lado del navegador (RFC 8291)
  const salt = buf.subarray(0, 16); const idlen = buf[20]; const asPub = buf.subarray(21, 21 + idlen); const ct = buf.subarray(21 + idlen);
  const shared = ua.computeSecret(asPub);
  const ikm = Buffer.from(hkdfSync('sha256', shared, authSecret, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPub]), 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16));
  const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  return JSON.parse(pt.subarray(0, pt.lastIndexOf(2)).toString());
}

// ---------- Función ----------
let handler;
const ENV = { SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', VAPID_PUBLIC: vapid.publicKey, VAPID_PRIVATE: vapid.privateKey, NEXO_WEB_URL: 'https://nexo.test/nexo.html' };
globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { handler = h; } };
const out = await build({ entryPoints: [ROOT + '/supabase/functions/nexo/index.ts'], bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'error' });
const file = join(mkdtempSync(join(tmpdir(), 'nexo2-')), 'fn.mjs'); writeFileSync(file, out.outputFiles[0].text);
await import(pathToFileURL(file));
const FN = SB + '/functions/v1/nexo';
const call = (path, init) => handler(new Request(FN + path, init));
const act = (jwt, body, slug = 'tienda') => call(`?tienda=${slug}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt }, body: JSON.stringify(body) });
const sign = raw => 'sha256=' + createHmac('sha256', APP_SECRET).update(raw).digest('hex');
const meta = raw => call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': sign(raw) }, body: raw });
const KEYI = (await q('select secret from public.nexo_internal')).rows[0].secret;
const internal = (id, k = KEYI) => call('?canal=interno', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-nexo-internal': k }, body: JSON.stringify({ message: id }) });

let r = await call('', { method: 'GET' });
ok((await r.json()).push === vapid.publicKey, 'la función publica la llave pública de avisos');

// 1) Messenger e Instagram
let raw = JSON.stringify({ object: 'page', entry: [{ id: '555', messaging: [{ sender: { id: '9001' }, recipient: { id: '555' }, message: { mid: 'm1', text: '¿Hacen envíos?' } }, { sender: { id: '555' }, message: { mid: 'm2', text: 'eco', is_echo: true } }] }] });
r = await meta(raw);
let th = (await q(`select id, channel, address from public.chat_threads where channel = 'messenger'`)).rows;
ok(r.status === 200 && th.length === 1 && th[0].address === '9001', 'un mensaje de Messenger crea el chat (y no guarda los ecos de la página)');
raw = JSON.stringify({ object: 'instagram', entry: [{ id: '777', messaging: [{ sender: { id: '42' }, message: { mid: 'ig1', attachments: [{ type: 'image', payload: { url: 'https://cdn.ig/x.jpg' } }] } }] }] });
await meta(raw);
const ig = (await q(`select m.body, m.meta from public.chat_messages m join public.chat_threads t on t.id = m.thread_id where t.channel = 'instagram'`)).rows[0];
ok(ig?.body === '📷 Foto' && ig.meta.media.url === 'https://cdn.ig/x.jpg', 'una foto de Instagram llega con su imagen');
raw = JSON.stringify({ object: 'page', entry: [{ id: '000', messaging: [{ sender: { id: '1' }, message: { mid: 'mx', text: 'otra página' } }] }] });
await meta(raw);
ok((await q(`select count(*)::int n from public.chat_messages where ext_id = 'mx'`)).rows[0].n === 0, 'ignora mensajes de otra página de Facebook');
r = await call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) }, body: raw });
ok(r.status === 401, 'Messenger sin firma válida → 401');

// 2) Foto de WhatsApp: se baja de Meta y queda en el Storage de la tienda
raw = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { metadata: { phone_number_id: '999' }, contacts: [{ wa_id: '573001112233', profile: { name: 'Pedro' } }], messages: [{ from: '573001112233', id: 'wamid.img', type: 'image', image: { id: 'MEDIA1', mime_type: 'image/jpeg', caption: 'esta' } }] } }] }] });
await meta(raw);
const img = (await q(`select meta from public.chat_messages where ext_id = 'wamid.img'`)).rows[0].meta;
ok(img.media?.path?.startsWith(shop + '/') && img.media.mime === 'image/jpeg' && files.get(img.media.path)?.size === 5 && img.media.url.includes('/object/sign/'), 'la foto de WhatsApp se guarda en el Storage privado con enlace firmado');
const waTh = (await q(`select id from public.chat_threads where channel = 'whatsapp'`)).rows[0].id;
const msTh = th[0].id;

// 3) El equipo envía (asesor sí, ajeno no), con foto y respuesta citada
r = await act('jwt-ajeno', { action: 'send', thread: waTh, text: 'hola' });
ok(r.status === 403, 'alguien que no es del equipo no puede enviar');
const path = `${shop}/${waTh}/foto.png`; files.set(path, { mime: 'image/png', size: 9 });
const inId = (await q(`select id from public.chat_messages where ext_id = 'wamid.img'`)).rows[0].id;
r = await act('jwt-age', { action: 'send', thread: waTh, text: 'Así queda', media: { path, mime: 'image/png', name: 'foto.png' }, replyTo: inId, by: 'Ana' });
let j = await r.json();
ok(r.status === 200 && j.ok, 'el asesor responde por WhatsApp');
const last = sent.wa.at(-1).body;
ok(last.type === 'image' && last.image.link.includes('/object/sign/') && last.image.caption === 'Así queda' && last.context?.message_id === 'wamid.img', 'WhatsApp recibe la foto con texto, citando el mensaje del cliente');
const row = (await q('select sender, reply_to, meta from public.chat_messages where id = $1', [j.message.id])).rows[0];
ok(row.sender === AGE && row.reply_to === inId && row.meta.media.path === path, 'queda quién respondió, a qué mensaje y el archivo');
r = await act('jwt-age', { action: 'send', thread: waTh, media: { path: `otra-tienda/${waTh}/x.png`, mime: 'image/png' } });
ok(r.status === 400, 'no se puede mandar un archivo de otro chat o tienda');
r = await act('jwt-due', { action: 'send', thread: msTh, text: 'Sí, a todo el país' });
ok(r.status === 200 && sent.fb.at(-1).body.recipient.id === '9001' && sent.fb.at(-1).auth === 'Bearer PAGE-token', 'responde por Messenger con el token de la página');
r = await act('jwt-due', { action: 'send', thread: msTh, template: { name: 'promo' } });
ok(r.status === 400, 'las plantillas son solo de WhatsApp');
r = await act('jwt-age', { action: 'ping' });
j = await r.json();
ok(j.ok && j.role === 'agente' && j.whatsapp && j.messenger && j.ai && j.push, 'el asesor ve qué canales están conectados');

// 4) Difusión: solo dueño o admin; WhatsApp exige plantilla
r = await act('jwt-age', { action: 'broadcast', channel: 'whatsapp', template: { name: 'promo' }, to: [{ address: '3001234567' }] });
ok(r.status === 403, 'un asesor no puede hacer envíos masivos');
r = await act('jwt-due', { action: 'broadcast', channel: 'whatsapp', text: 'hola', to: [{ address: '3001234567' }] });
ok(r.status === 400, 'una difusión por WhatsApp sin plantilla se rechaza');
const before = sent.wa.length;
r = await act('jwt-due', { action: 'broadcast', channel: 'whatsapp', template: { name: 'promo_navidad', lang: 'es', params: ['{{nombre}}'] }, to: [{ address: '3001234567', name: 'Laura Gómez' }, { address: '3009998877', name: 'Juan' }, { address: '12' }] });
j = await r.json();
ok(j.sent === 2 && j.failed === 1 && sent.wa.length === before + 2, 'la difusión llega a 2 números válidos y reporta el inválido');
ok(sent.wa.at(-2).body.to === '573001234567' && sent.wa.at(-2).body.template.components[0].parameters[0].text === 'Laura', 'cada persona recibe su nombre en la plantilla');

// 5) QR: el celular con sesión aprueba el computador
const qr = (await q(`select public.nexo_qr_new('Chrome') r`)).rows[0].r;
r = await act('jwt-due', { action: 'qr-approve', id: qr.id });
ok(r.status === 200 && sent.links.at(-1).email === 'lucas@x.co' && sent.links.at(-1).type === 'magiclink', 'al aprobar, se crea un acceso de un solo uso para ESA cuenta');
const pol = (await q('select public.nexo_qr_poll($1, $2) r', [qr.id, qr.secret])).rows[0].r;
ok(pol.estado === 'listo' && pol.token_hash === 'hash-lucas@x.co', 'el computador recibe el acceso');
r = await act('jwt-cli', { action: 'qr-approve', id: qr.id });
ok(r.status === 410, 'un QR ya usado no se puede aprobar de nuevo');
r = await call('', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer sb_secret_test' }, body: JSON.stringify({ action: 'qr-approve', id: qr.id }) });
ok(r.status === 401, 'sin sesión de usuario no se aprueba nada');

// 6) Fotos del cliente en el chat web
const st = (await q(`select public.chat_start('tienda', 'Pepe', '{}') r`)).rows[0].r;
const up = (token, type = 'image/png', size = 10) => { const f = new FormData(); f.set('file', new File([new Uint8Array(size)], 'mi foto.png', { type })); f.set('slug', 'tienda'); f.set('thread', st.thread); f.set('token', token); return call('?canal=subir', { method: 'POST', body: f }); };
r = await up(st.token); j = await r.json();
ok(r.status === 200 && j.media.kind === 'image', 'el cliente sube una foto al chat');
const upRow = (await q('select dir, body, meta from public.chat_messages where id = $1', [j.id])).rows[0];
ok(upRow.dir === 'in' && upRow.body === '📷 Foto' && upRow.meta.media.path.startsWith(`${shop}/${st.thread}/`), 'queda como mensaje del cliente con su archivo');
ok((await up('x'.repeat(64))).status === 404, 'con un token falso no se sube nada');
ok((await up(st.token, 'application/x-msdownload')).status === 415, 'rechaza archivos peligrosos (.exe)');
ok((await up(st.token, 'image/png', 9 * 2 ** 20)).status === 413, 'rechaza archivos de más de 8 MB');

// 7) Avisos push + IA (la base avisa de cada mensaje)
await q('insert into public.nexo_push (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)', [DUE, SUB.endpoint, SUB.p256dh, SUB.auth]);
const bad = await q(`insert into public.nexo_push (user_id, endpoint, p256dh, auth) values ($1, 'https://evil.example/x', 'a', 'b')`, [AGE]).then(() => 'entró', e => e.message);
ok(bad !== 'entró', 'la base no acepta avisos hacia servidores que no son de push');
r = await internal(1, 'x'.repeat(64));
ok(r.status === 403, 'sin el secreto interno no se puede usar esta ruta');
const askId = (await q(`select public.chat_post('tienda', $1, $2, '¿Cuánto vale la taza?', null)`, [st.thread, st.token])).rows[0].chat_post;
r = await internal(askId); j = await r.json();
ok(j.pushed >= 1 && sent.push.length >= 1 && sent.push[0].redirect === 'manual', 'el dueño recibe el aviso push');
const p0 = decryptPush(Buffer.from(sent.push.at(-1).body));
ok(p0.title.includes('Pepe') && p0.title.includes('Tienda T') && p0.body.includes('taza') && p0.url === `https://nexo.test/nexo.html#/chat/${st.thread}`, 'el aviso cifrado se descifra en el celular con nombre, tienda y enlace al chat');
ok(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/.test(sent.push.at(-1).headers.Authorization) && sent.push.at(-1).headers['Content-Encoding'] === 'aes128gcm', 'el aviso va firmado (VAPID) y cifrado (aes128gcm)');
ok(j.ai === 'respondió' && sent.ai.length === 1, 'la IA responde cuando nadie del equipo está atendiendo');
const aiBody = sent.ai[0].body;
ok(aiBody.model === 'claude-haiku-5-5' && aiBody.system.includes('Taza 3D') && aiBody.system.includes('25.000') && !aiBody.system.includes('Oculto') && aiBody.system.includes('Sé amable'), 'la IA conoce el catálogo publicado (sin borradores) y las instrucciones de la tienda');
ok(aiBody.messages.at(-1).role === 'user' && aiBody.messages.at(-1).content.includes('taza'), 'la IA recibe la conversación');
const bot = (await q(`select dir, body, meta from public.chat_messages where meta ? 'ai'`)).rows;
ok(bot.length === 1 && bot[0].dir === 'bot' && bot[0].body.includes('25.000'), 'la respuesta de la IA queda en el chat');
// Pide asesor
aiReplyText = 'Un asesor te escribirá pronto. [ASESOR]';
const ask2 = (await q(`select public.chat_post('tienda', $1, $2, 'Quiero devolver mi pedido', null)`, [st.thread, st.token])).rows[0].chat_post;
j = await (await internal(ask2)).json();
const t2 = (await q('select status, tags from public.chat_threads where id = $1', [st.thread])).rows[0];
ok(j.ai === 'respondió y pidió asesor' && t2.status === 'pendiente' && t2.tags.includes('asesor'), 'si la IA no puede, avisa al cliente y deja el chat pendiente para un asesor');
ok(!(await q(`select body from public.chat_messages where meta ? 'ai' order by id desc limit 1`)).rows[0].body.includes('[ASESOR]'), 'el cliente no ve la marca interna [ASESOR]');
// Si un asesor ya respondió, la IA no se mete
await q(`insert into public.chat_messages (shop_id, thread_id, dir, body, meta) values ($1, $2, 'out', 'Hola, soy Ana', '{}')`, [shop, st.thread]);
const ask3 = (await q(`select public.chat_post('tienda', $1, $2, 'Gracias', null)`, [st.thread, st.token])).rows[0].chat_post;
j = await (await internal(ask3)).json();
ok(j.ai === 'asesor atendiendo' && sent.ai.length === 2, 'si un asesor está atendiendo, la IA se queda callada');

// 8) Cliente con cuenta: aviso cuando la tienda le responde
const ct = (await q(`select set_config('request.jwt.claim.sub', $1, false); select public.nexo_me_start('tienda') r`, [CLI]).catch(() => null));
await q(`select set_config('request.jwt.claim.sub', $1, false)`, [CLI]);
const cth = (await q(`select public.nexo_me_start('tienda') r`)).rows[0].r;
await q(`select set_config('request.jwt.claim.sub', '', false)`);
await q('insert into public.nexo_push (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)', [CLI, SUB.endpoint + 'cli', SUB.p256dh, SUB.auth]);
const reply = (await q(`insert into public.chat_messages (shop_id, thread_id, dir, body, meta) values ($1, $2, 'out', '¡Tu pedido salió hoy!', '{}') returning id`, [shop, cth])).rows[0].id;
const nPush = sent.push.length;
j = await (await internal(reply)).json();
ok(j.pushed === 1 && sent.push.at(-1).url.endsWith('cli') && decryptPush(Buffer.from(sent.push.at(-1).body)).body.includes('pedido'), 'el cliente con cuenta recibe aviso cuando la tienda le responde');
ok(sent.push.length === nPush + 1, 'el aviso al cliente no le llega al equipo');

// 9) Conseguir número (Twilio): solo el dueño busca, compra y conecta números reales
const SID = 'AC' + 'c'.repeat(32);
j = await (await act('jwt-due', { action: 'numbers-search', country: 'US' })).json();
ok(j.ok === false && /Account SID/.test(j.error), 'sin cuenta Twilio, buscar números pide el SID y el token');
await q(`update public.shop_admin set data = jsonb_set(data, '{settings,nexo,sms}', $2) where shop_id = $1`, [shop, JSON.stringify({ sid: SID, from: '' })]);
await q('insert into public.shop_secrets (shop_id, name, value) values ($1, $2, $3)', [shop, 'twilio_token', 'f'.repeat(32)]);
r = await act('jwt-age', { action: 'numbers-search', country: 'US' });
ok(r.status === 403, 'un asesor no puede buscar ni comprar números');
const nTw = sent.tw.length;
j = await (await act('jwt-due', { action: 'numbers-search', country: 'us', kind: 'local', contains: '305abc' })).json();
const twSearch = sent.tw.slice(nTw).find(x => x.url.includes('AvailablePhoneNumbers'));
ok(j.ok && j.numbers[0].phone === '+13055550101' && j.numbers[0].sms && j.price?.month === 1.15 && j.price.unit === 'USD', 'buscar devuelve números reales con su precio por mes');
ok(twSearch.url.includes(`/Accounts/${SID}/AvailablePhoneNumbers/US/Local.json`) && twSearch.url.includes('SmsEnabled=true') && twSearch.url.includes('Contains=305') && twSearch.auth === 'Basic ' + btoa(`${SID}:${'f'.repeat(32)}`), 'la búsqueda va a la cuenta del dueño, solo con SMS y sin letras raras');
j = await (await act('jwt-due', { action: 'numbers-search', country: 'U1' })).json();
ok(j.ok === false, 'país inválido → rechazado');
j = await (await act('jwt-due', { action: 'numbers-buy', phone: '+13055550101' })).json();
ok(j.ok === false && !sent.tw.some(x => x.method === 'POST' && x.url.endsWith('/IncomingPhoneNumbers.json')), 'comprar sin confirmar el número no compra nada');
j = await (await act('jwt-due', { action: 'numbers-buy', phone: '+13055550101', confirm: '+13055550101' })).json();
const buyReq = sent.tw.find(x => x.method === 'POST' && x.url.endsWith('/IncomingPhoneNumbers.json'));
ok(j.ok && j.number.phone === '+13055550101' && j.number.linked === true && buyReq.body.SmsUrl === FN + '?tienda=tienda&canal=sms' && buyReq.body.SmsMethod === 'POST', 'comprar deja el número conectado a los SMS de Nexo');
j = await (await act('jwt-due', { action: 'numbers-buy', phone: '+13055550199', confirm: '+13055550199' })).json();
ok(j.ok === false && /ya no está disponible/.test(j.error), 'si Twilio dice que ya no está, se explica en español');
j = await (await act('jwt-due', { action: 'numbers-mine' })).json();
ok(j.ok && j.numbers[0].linked === false && j.hook.endsWith('canal=sms'), 'lista tus números y marca los que no apuntan a Nexo');
j = await (await act('jwt-due', { action: 'numbers-link', sid: 'PN' + 'a'.repeat(32) })).json();
ok(j.ok && j.number.linked === true, 'conectar un número viejo lo apunta a Nexo');
j = await (await act('jwt-due', { action: 'numbers-link', sid: '../../Messages' })).json();
ok(j.ok === false, 'conectar con un id raro → rechazado');

// 10) Modo solo responder (gratis): sin plantillas ni difusiones y con tope mensual
const setWA = async patch => q(`update public.shop_admin set data = jsonb_set(data, '{settings,nexo,whatsapp}', (data->'settings'->'nexo'->'whatsapp') || $2::jsonb) where shop_id = $1`, [shop, JSON.stringify(patch)]);
await q(`update public.chat_threads set last_in_at = now() where id = $1`, [waTh]);
j = await (await act('jwt-due', { action: 'ping' })).json();
const usedWA = j.waMonth;
ok(typeof usedWA === 'number' && usedWA > 0 && j.waLimit === 1000 && j.replyOnly === false, 'el estado cuenta las respuestas de WhatsApp del mes (tope 1.000 por defecto)');
await setWA({ replyOnly: true });
let nWa = sent.wa.length;
j = await (await act('jwt-age', { action: 'send', thread: waTh, template: { name: 'promo' } })).json();
ok(j.ok === false && /solo responder/.test(j.error) && sent.wa.length === nWa, 'en modo gratis no sale ninguna plantilla');
r = await act('jwt-due', { action: 'broadcast', channel: 'whatsapp', template: { name: 'promo' }, to: [{ address: '573001230099' }] });
j = await r.json();
ok(r.status === 400 && /difusiones/.test(j.error) && sent.wa.length === nWa && !(await q(`select 1 from public.chat_threads where address = '573001230099'`)).rows.length, 'en modo gratis las difusiones por WhatsApp se rechazan sin crear chats');
j = await (await act('jwt-age', { action: 'send', thread: waTh, text: 'Claro, te ayudo' })).json();
ok(j.ok && sent.wa.length === nWa + 1, 'en modo gratis responder sí funciona');
j = await (await act('jwt-due', { action: 'ping' })).json();
await setWA({ freeLimit: j.waMonth });
nWa = sent.wa.length;
j = await (await act('jwt-age', { action: 'send', thread: waTh, text: 'otra' })).json();
ok(j.ok === false && /respuestas gratis/.test(j.error) && sent.wa.length === nWa, 'al llegar al tope del mes, WhatsApp se pausa y no sale nada');
await setWA({ freeCap: false });
j = await (await act('jwt-age', { action: 'send', thread: waTh, text: 'otra' })).json();
ok(j.ok && sent.wa.length === nWa + 1, 'si el dueño apaga la pausa, se puede seguir respondiendo');
await setWA({ replyOnly: false, freeCap: true, freeLimit: 1000 });

// 13) WhatsApp con nombre de usuario: Meta puede no mandar el celular, solo su identificador (BSUID)
const U1 = 'CO.13491208655302741918', U2 = 'CO.555AbC777';
const wau = (id, text, { from, user, wa, name = 'Marta', username, extra = {} }) => meta(JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { metadata: { phone_number_id: '999' },
  contacts: [{ ...(wa ? { wa_id: wa } : {}), ...(user ? { user_id: user } : {}), profile: { name, ...(username ? { username } : {}) } }], messages: [{ ...(from ? { from } : {}), ...(user ? { from_user_id: user } : {}), id, type: 'text', text: { body: text }, ...extra }] } }] }] }));
const thOf = async ext => (await q('select t.* from public.chat_threads t join public.chat_messages m on m.thread_id = t.id where m.ext_id = $1', [ext])).rows[0];
const contactOf = async id => (await q('select c.* from public.biz_contacts c join public.biz_contact_threads x on x.contact_id = c.id where x.thread_id = $1', [id])).rows[0];
r = await wau('u.1', 'Hola, ¿tienen tazas?', { user: U1, username: 'marta.tazas' });
let ut = await thOf('u.1');
ok(r.status === 200 && ut?.wa_user === U1 && ut.address === U1 && ut.name === 'Marta' && ut.contact.username === 'marta.tazas', 'un mensaje sin celular entra y crea el chat con su nombre y usuario');
let bc = await contactOf(ut.id);
ok(bc?.name === 'Marta' && !bc.phones.length && !(bc.claimed?.phones || []).length && bc.keys.includes('wa:' + U1) && !bc.keys.some(k => k.startsWith('tel:')), 'su contacto no inventa un celular con los dígitos del identificador');
await wau('u.2', 'De color azul', { user: U1 });
ok((await thOf('u.2')).id === ut.id, 'su segundo mensaje sigue en el mismo chat');
r = await act('jwt-age', { action: 'send', thread: ut.id, text: 'Sí, hay azules' }); j = await r.json();
let lw = sent.wa.at(-1).body;
ok(j.ok && lw.recipient === U1 && !('to' in lw) && lw.text.body === 'Sí, hay azules', 'la respuesta sale al identificador («recipient»), sin «to»');
await wau('u.3', 'Listo', { user: U1, from: '573155550001', wa: '573155550001' });
let ut3 = await thOf('u.3'); bc = await contactOf(ut3.id);
ok(ut3.id === ut.id && ut3.address === '573155550001' && bc.phones.includes('+573155550001') && bc.verified.includes('tel:+573155550001'), 'cuando Meta muestra el celular, el mismo chat y su contacto lo guardan');
await act('jwt-age', { action: 'send', thread: ut.id, text: 'Gracias' }); lw = sent.wa.at(-1).body;
ok(lw.to === '573155550001' && !('recipient' in lw), 'y desde ahí se le responde al celular');
await wau('u.4', 'Otra cosa', { user: U1 });
ut = await thOf('u.4');
ok(ut.id === ut3.id && ut.address === '573155550001', 'si vuelve a ocultarlo, sigue en su chat y no se pierde el celular');
// Ya había chat por celular (cliente de antes) y escribe con usuario oculto; luego se ve el celular
await wau('u.5', 'Soy de antes', { from: '573155550002', wa: '573155550002', name: 'Beto' });
await wau('u.6', 'Escribo oculto', { user: U2, name: 'Beto' });
const viejoT = await thOf('u.5'), oculto = await thOf('u.6');
await wau('u.7', 'Ahora con número', { user: U2, from: '573155550002', wa: '573155550002', name: 'Beto' });
await wau('u.8', 'Y oculto otra vez', { user: U2, name: 'Beto' });
ok(viejoT.id !== oculto.id && (await thOf('u.7')).id === viejoT.id && (await thOf('u.8')).id === viejoT.id && (await thOf('u.6')).id === oculto.id, 'si ya tenía chat por celular, se sigue en ese y no se borra ningún mensaje');
// Cliente conocido por celular que empieza a llegar también con identificador
await wau('u.9', 'Hola', { from: '573155550003', wa: '573155550003', name: 'Ciro' });
await wau('u.10', 'Hola 2', { from: '573155550003', wa: '573155550003', user: 'CO.ciro1', name: 'Ciro' });
await wau('u.11', 'Hola 3', { user: 'CO.ciro1', name: 'Ciro' });
ok((await thOf('u.9')).id === (await thOf('u.11')).id, 'un cliente de siempre que pasa a usar usuario conserva su chat');
// Cambio de número
const sys = (id, system, m = {}) => meta(JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { metadata: { phone_number_id: '999' }, messages: [{ id, type: 'system', system, ...m }] } }] }] }));
const antes = await thOf('u.11');
await sys('s.1', { type: 'user_changed_user_id', previous_user_id: 'CO.ciro1', user_id: 'CO.ciro2', body: 'x' }, { from_user_id: 'CO.ciro2' });
let cambio = (await q('select * from public.chat_threads where id = $1', [antes.id])).rows[0];
ok(cambio.wa_user === 'CO.ciro2' && cambio.address === 'CO.ciro2' && String(cambio.last_in_at) === String(antes.last_in_at), 'si cambia de número y Meta no lo muestra, el chat pasa al identificador nuevo (no se escribe al número viejo)');
await sys('s.2', { type: 'user_changed_number', previous_user_id: 'CO.ciro2', user_id: 'CO.ciro3', wa_id: '573155550009', body: 'x' }, { from: '573155550003' });
await sys('s.2', { type: 'user_changed_number', previous_user_id: 'CO.ciro2', user_id: 'CO.ciro3', wa_id: '573155550009', body: 'x' }, { from: '573155550003' });
cambio = (await q('select * from public.chat_threads where id = $1', [antes.id])).rows[0];
const notas = (await q(`select body from public.chat_messages where thread_id = $1 and dir = 'note'`, [antes.id])).rows;
ok(cambio.wa_user === 'CO.ciro3' && cambio.address === '573155550009' && notas.length === 2 && notas[1].body.includes('+573155550009'), 'si Meta muestra el número nuevo, el chat lo toma y queda una nota interna (sin repetirse)');
// Uno sin remitente no puede tumbar a los demás del mismo aviso
r = await meta(JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { metadata: { phone_number_id: '999' }, messages: [{ id: 'u.x', type: 'text', text: { body: '?' } }, { from: '573155550004', id: 'u.12', type: 'text', text: { body: 'yo sí' } }] } }] }] }));
ok(r.status === 200 && !!(await thOf('u.12')) && !(await thOf('u.x')), 'un mensaje sin ningún remitente se salta y los demás entran');
await Promise.all([wau('u.13', 'a', { user: 'CO.doble' }), wau('u.14', 'b', { user: 'CO.doble' })]);
ok((await q(`select count(*)::int n from public.chat_threads where wa_user = 'CO.doble'`)).rows[0].n === 1, 'dos mensajes a la vez crean un solo chat');
ok((await q(`select has_function_privilege('authenticated', 'public.nexo_wa_moved(uuid,text,text,text,text,text)', 'execute') a, has_function_privilege('anon', 'public.nexo_inbound(uuid,text,text,text,text,text,jsonb)', 'execute') b, has_column_privilege('authenticated', 'public.chat_threads', 'wa_user', 'update') c`)).rows.every(x => !x.a && !x.b && !x.c), 'nadie con sesión puede mover chats ni cambiar el identificador');
// Deshacer y volver a aplicar
const mig = f => db.exec(readFileSync(ROOT + '/supabase/migraciones/2026-12-28-whatsapp-usuario' + f + '.sql', 'utf8'));
const nTh = (await q('select count(*)::int n from public.chat_threads')).rows[0].n;
await mig('-deshacer');
await q(`select public.nexo_inbound($1, 'whatsapp', '573155550002', 'Beto', 'con lo viejo', 'z.1', '{}')`, [shop]);
await mig(''); await mig('');
await wau('u.15', 'sigo', { user: U2 });
ok((await thOf('z.1')).id === viejoT.id && (await thOf('u.15')).id === viejoT.id && (await q('select count(*)::int n from public.chat_threads')).rows[0].n === nTh, 'deshacer y volver a aplicar no pierde ni duplica chats');

// Sin secretos VAPID: la función genera sus claves una vez y las guarda en la base
ENV.VAPID_PUBLIC = ''; ENV.VAPID_PRIVATE = '';
await import(pathToFileURL(file).href + '?sin-secretos');
const k1 = (await (await call('', { method: 'GET' })).json()).push;
const k2 = (await (await call('', { method: 'GET' })).json()).push;
const kdb = (await q('select vapid_public, vapid_private from public.nexo_internal')).rows[0];
ok(/^[\w-]{87}$/.test(k1 || '') && k1 === k2 && kdb.vapid_public === k1 && /^[\w-]{43}$/.test(kdb.vapid_private), 'sin secretos, la función crea sus claves de avisos una vez y las guarda');
console.log(fails ? `\n${fails} FALLARON` : '\nFUNCIÓN NEXO V2 OK');
process.exit(fails ? 1 : 0);
