// Prueba la Edge Function «nexo» de verdad (el mismo archivo .ts), en Node, con:
//  · un Supabase falso (PGlite con el esquema real + un PostgREST mínimo para lo que usa la función),
//  · Meta (WhatsApp), Twilio y Brevo simulados (se registra lo que la función les manda).
// Uso: node pruebas/nexoedge.mjs "$(pwd -W)"
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = process.argv[2] || '.';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- Base de datos ----------
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role; grant usage on schema public to anon, authenticated, service_role;
  create schema net; create table net.salida (body jsonb); grant usage on schema net to public; grant insert on net.salida to public;
  create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql security definer as $$ insert into net.salida values (body) returning 1::bigint $$;
`);
await db.exec(readFileSync(ROOT + '/supabase/schema.sql', 'utf8'));
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users values ('${A}'), ('${B}')`);
const q = (sql, p = []) => db.query(sql, p);
const shop = (await q(`insert into public.shops (owner_id, slug, name) values ($1, 'tienda', 'T') returning id`, [A])).rows[0].id;
const APP_SECRET = 'a'.repeat(32), TW_TOKEN = 'b'.repeat(32);
const settings = { storeName: 'Tienda Prueba', storeUrl: 'https://t.co/', mail: { fromEmail: 'hola@t.co', fromName: 'T' },
  nexo: { whatsapp: { phoneId: '999', verify: 'verifica-123' }, sms: { sid: 'AC1', from: '+15550001' }, email: { inbound: true, inboundKey: 'k'.repeat(32) },
    auto: { welcome: { on: true, text: '¡Hola {{nombre}}! Bienvenido a {{tienda}}' }, away: { on: false }, keywords: [{ id: 'precio', on: true, words: ['precio'], reply: 'Precios en {{enlace}}' }], cooldownMin: 30 } } };
await q('insert into public.shop_admin (shop_id, data) values ($1, $2)', [shop, { settings }]);
for (const [n, v] of [['wa_token', 'EAAG-token'], ['wa_app_secret', APP_SECRET], ['twilio_token', TW_TOKEN], ['brevo_key', 'xkeysib-1']]) await q('insert into public.shop_secrets (shop_id, name, value) values ($1, $2, $3)', [shop, n, v]);

// ---------- PostgREST mínimo (llave de servicio: sin RLS) ----------
const SB = 'http://sb.test';
const eq = (u, k) => u.searchParams.get(k)?.replace(/^eq\./, '');
async function restFake(u, init) {
  const p = u.pathname.replace('/rest/v1/', ''); const body = init.body ? JSON.parse(init.body) : null; const m = init.method || 'GET';
  const rows = async (sql, args) => (await q(sql, args)).rows;
  if (p.startsWith('rpc/')) {
    const fn = p.slice(4); const keys = Object.keys(body);
    const call = `public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})`;
    const vals = keys.map(k => (body[k] !== null && typeof body[k] === 'object' ? JSON.stringify(body[k]) : body[k]));
    const r = fn === 'nexo_thread_for' ? (await rows(`select row_to_json(${call}) r`, vals))[0].r : (await rows(`select ${call} r`, vals))[0].r;
    return r;
  }
  if (p === 'shops') return rows('select id, slug, owner_id from public.shops where slug = $1', [eq(u, 'slug')]);
  if (p === 'shop_admin') return rows(`select data->'settings'->'nexo' nexo, data->'settings'->'mail' mail, data->'settings'->>'storeName' "storeName", data->'settings'->>'storeUrl' "storeUrl" from public.shop_admin where shop_id = $1`, [eq(u, 'shop_id')]);
  if (p === 'shop_secrets') return rows('select value from public.shop_secrets where shop_id = $1 and name = $2', [eq(u, 'shop_id'), eq(u, 'name')]);
  if (p === 'chat_threads' && m === 'GET') return rows('select * from public.chat_threads where id = $1 and shop_id = $2', [eq(u, 'id'), eq(u, 'shop_id')]);
  if (p === 'chat_threads' && m === 'PATCH') { await q('update public.chat_threads set last_at = $2 where id = $1', [eq(u, 'id'), body.last_at]); return null; }
  if (p === 'chat_messages' && m === 'POST') return rows(`insert into public.chat_messages (shop_id, thread_id, dir, body, ext_id, status, meta) values ($1,$2,$3,$4,$5,$6,$7) returning *`, [body.shop_id, body.thread_id, body.dir, body.body, body.ext_id, body.status, JSON.stringify(body.meta || {})]);
  if (p === 'chat_messages' && u.searchParams.get('id')) return (await rows(`select m.thread_id, json_build_object('id', t.id, 'channel', t.channel, 'address', t.address, 'name', t.name) chat_threads from public.chat_messages m join public.chat_threads t on t.id = m.thread_id where m.id = $1`, [eq(u, 'id')]));
  if (p === 'chat_messages' && eq(u, 'dir') === 'in') return rows(`select id from public.chat_messages where thread_id = $1 and dir = 'in' order by id limit 2`, [eq(u, 'thread_id')]);
  if (p === 'chat_messages' && eq(u, 'dir') === 'out') return rows(`select meta, created_at from public.chat_messages where thread_id = $1 and dir = 'out' order by id desc limit 20`, [eq(u, 'thread_id')]);
  throw new Error('ruta falsa no implementada: ' + m + ' ' + u.pathname + u.search);
}

// ---------- fetch simulado ----------
const sent = { wa: [], tw: [], mail: [] }; let waFail = null;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  const res = (obj, status = 200) => new Response(obj === null ? '' : JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.origin === SB && u.pathname.startsWith('/rest/v1/')) { try { return res(await restFake(u, init)); } catch (e) { return res({ message: e.message }, 400); } }
  if (u.origin === SB && u.pathname === '/auth/v1/user') { const t = (init.headers?.Authorization || '').split(' ')[1]; return t === 'jwt-A' ? res({ id: A }) : t === 'jwt-B' ? res({ id: B }) : res({ msg: 'bad' }, 401); }
  if (u.host === 'graph.facebook.com') { const b = JSON.parse(init.body); sent.wa.push({ url: u.pathname, auth: init.headers.Authorization, body: b }); if (waFail) return res({ error: { code: waFail, message: 'x' } }, 400); return res({ messages: [{ id: 'wamid.out.' + sent.wa.length }] }); }
  if (u.host === 'api.twilio.com') { sent.tw.push({ url: u.pathname, auth: init.headers.Authorization, body: Object.fromEntries(new URLSearchParams(init.body)) }); return res({ sid: 'SMout' + sent.tw.length }); }
  if (u.host === 'api.brevo.com') { sent.mail.push(JSON.parse(init.body)); return res({ messageId: '<m' + sent.mail.length + '@brevo>' }); }
  throw new Error('fetch inesperado ' + url);
};

// ---------- Cargar la función con un Deno de mentira ----------
let handler;
globalThis.Deno = { env: { get: k => ({ SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test' })[k] }, serve: h => { handler = h; } };
const out = await build({ entryPoints: [ROOT + '/supabase/functions/nexo/index.ts'], bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'error' });
const file = join(mkdtempSync(join(tmpdir(), 'nexo-')), 'fn.mjs'); writeFileSync(file, out.outputFiles[0].text);
await import(pathToFileURL(file));
const FN = SB + '/functions/v1/nexo';
const call = (path, init) => handler(new Request(FN + path, init));

// 1) Verificación del webhook de Meta
let r = await call('?tienda=tienda&hub.mode=subscribe&hub.verify_token=verifica-123&hub.challenge=777', { method: 'GET' });
ok(r.status === 200 && await r.text() === '777', 'Meta verifica el webhook con el token correcto');
r = await call('?tienda=tienda&hub.mode=subscribe&hub.verify_token=otro&hub.challenge=777', { method: 'GET' });
ok(r.status === 403, 'con un token de verificación equivocado responde 403');

// 2) Mensaje entrante de WhatsApp firmado
const waBody = (id, text, from = '573001112233') => JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '999' }, contacts: [{ wa_id: from, profile: { name: 'Pedro Pérez' } }], messages: [{ from, id, timestamp: '1', type: 'text', text: { body: text } }] } }] }] });
const sign = raw => 'sha256=' + createHmac('sha256', APP_SECRET).update(raw).digest('hex');
let raw = waBody('wamid.in.1', 'Hola, ¿qué precio tiene la taza?');
r = await call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': sign(raw) }, body: raw });
ok(r.status === 200, 'acepta un mensaje de WhatsApp con firma válida');
let msgs = (await q(`select dir, body, meta from public.chat_messages order by id`)).rows;
ok(msgs[0]?.dir === 'in' && msgs[0].body.includes('precio'), 'el mensaje queda guardado en la conversación');
ok(sent.wa.length === 2 && sent.wa[0].body.text.body === '¡Hola Pedro! Bienvenido a Tienda Prueba' && sent.wa[1].body.text.body === 'Precios en https://t.co/', 'responde solo: bienvenida + palabra clave «precio», con nombre de pila');
ok(sent.wa[0].url === '/v26.0/999/messages' && sent.wa[0].auth === 'Bearer EAAG-token' && sent.wa[0].body.to === '573001112233', 'envía por la API de Meta al número del cliente con el token de la tienda');
ok(msgs.filter(m => m.dir === 'out' && m.meta.auto).length === 2, 'las respuestas automáticas quedan en la conversación marcadas');

// Repetido por Meta: no duplica ni vuelve a responder
r = await call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': sign(raw) }, body: raw });
ok((await q(`select count(*)::int n from public.chat_messages where dir = 'in'`)).rows[0].n === 1 && sent.wa.length === 2, 'un reenvío de Meta no duplica el mensaje ni la respuesta');
// Segundo mensaje con «precio» enseguida: no repite (espera 30 min)
raw = waBody('wamid.in.2', 'y el precio del envío?');
await call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': sign(raw) }, body: raw });
ok(sent.wa.length === 2, 'no repite la misma respuesta automática antes de 30 minutos');

// Firma falsa
raw = waBody('wamid.in.3', 'mensaje falso');
r = await call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) }, body: raw });
ok(r.status === 401 && !(await q(`select 1 from public.chat_messages where ext_id = 'wamid.in.3'`)).rows.length, 'rechaza mensajes con firma falsa (nadie puede fingir ser Meta)');
// Otro número de la misma app de Meta: se ignora
raw = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: '111' }, messages: [{ from: '573009', id: 'wamid.otro', type: 'text', text: { body: 'x' } }] } }] }] });
await call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': sign(raw) }, body: raw });
ok(!(await q(`select 1 from public.chat_messages where ext_id = 'wamid.otro'`)).rows.length, 'ignora mensajes de otro número de la misma app');

// Estados de entrega
raw = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: '999' }, statuses: [{ id: 'wamid.out.1', status: 'read' }] } }] }] });
await call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': sign(raw) }, body: raw });
ok((await q(`select status from public.chat_messages where ext_id = 'wamid.out.1'`)).rows[0]?.status === 'read', 'marca «leído» cuando Meta avisa');

// 3) El dueño responde
const thread = (await q(`select id from public.chat_threads where channel = 'whatsapp'`)).rows[0].id;
const send = (b, tok = 'jwt-A') => call('?tienda=tienda', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ action: 'send', ...b }) });
r = await send({ thread, text: 'Claro Pedro, la taza vale 35.000', by: 'Laura' });
let j = await r.json();
ok(j.ok && sent.wa.at(-1).body.text.body === 'Claro Pedro, la taza vale 35.000', 'el dueño responde por WhatsApp desde el panel');
ok(j.message?.meta?.by === 'Laura' && j.message.status === 'sent', 'queda quién respondió y el estado «enviado»');
r = await send({ thread, text: 'hack' }, 'jwt-B');
ok(r.status === 403, 'otro usuario no puede enviar desde esta tienda');
r = await send({ thread, text: 'sin sesión' }, 'basura');
ok(r.status === 401, 'sin sesión válida no se envía nada');
// Ventana de 24 h cerrada
await q(`update public.chat_threads set last_in_at = now() - interval '25 hours' where id = $1`, [thread]);
r = await send({ thread, text: 'hola de nuevo' });
ok(r.status === 409, 'con la ventana de 24 h cerrada no deja texto libre');
r = await send({ thread, text: 'Hola Pedro, tu pedido salió', template: { name: 'pedido_enviado', lang: 'es', params: ['Pedro'] } });
j = await r.json();
ok(j.ok && sent.wa.at(-1).body.type === 'template' && sent.wa.at(-1).body.template.components[0].parameters[0].text === 'Pedro', 'con plantilla sí envía (nombre, idioma y variables)');
// Error de Meta explicado
waFail = 190; r = await send({ thread, text: 'x', template: { name: 'y' } }); j = await r.json(); waFail = null;
ok(r.status === 502 && /token/.test(j.error), 'si el token venció, el error lo dice en español');

// 4) Iniciar conversación nueva por SMS y correo
r = await send({ to: { channel: 'sms', address: '300 555 1234', name: 'Marta' }, text: 'Hola Marta, tu pedido está listo' });
j = await r.json();
ok(j.ok && sent.tw.at(-1).body.To === '+573005551234' && sent.tw.at(-1).body.From === '+15550001', 'inicia un SMS por Twilio con indicativo de Colombia');
ok(sent.tw.at(-1).auth === 'Basic ' + Buffer.from('AC1:' + TW_TOKEN).toString('base64'), 'Twilio recibe la autenticación de la tienda');
r = await send({ to: { channel: 'email', address: 'Cliente@Correo.co', name: 'Cli' }, text: 'Te escribimos por tu PQR', subject: 'Tu solicitud' });
j = await r.json();
ok(j.ok && sent.mail.at(-1).to[0].email === 'cliente@correo.co' && sent.mail.at(-1).subject === 'Tu solicitud' && sent.mail.at(-1).sender.email === 'hola@t.co', 'responde por correo con Brevo desde el remitente de la tienda');

// 5) SMS entrante firmado por Twilio
const twUrl = FN + '?tienda=tienda&canal=sms';
const params = { From: '+573005551234', To: '+15550001', Body: 'Gracias! cuál es el precio del envío?', MessageSid: 'SMin1', NumMedia: '0' };
const twSig = createHmac('sha1', TW_TOKEN).update(twUrl + Object.keys(params).sort().map(k => k + params[k]).join('')).digest('base64');
r = await call('?tienda=tienda&canal=sms', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'x-twilio-signature': twSig }, body: new URLSearchParams(params) });
ok(r.status === 200 && (await r.text()).includes('<Response>'), 'acepta un SMS con firma de Twilio válida');
ok((await q(`select t.channel, t.address from public.chat_messages m join public.chat_threads t on t.id = m.thread_id where m.ext_id = 'SMin1'`)).rows[0]?.address === '573005551234', 'el SMS entra en la conversación de ese número');
r = await call('?tienda=tienda&canal=sms', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'x-twilio-signature': 'falsa' }, body: new URLSearchParams({ ...params, MessageSid: 'SMin2' }) });
ok(r.status === 403, 'rechaza SMS con firma falsa');

// 6) Correo entrante (Brevo Inbound) con clave
const mailIn = { items: [{ From: { Address: 'Nueva@Cliente.co', Name: 'Nueva' }, Subject: 'Pregunta', RawTextBody: '¿Hacen envíos a Pasto?', MessageId: '<in1@x>' }] };
r = await call('?tienda=tienda&canal=correo&k=' + 'k'.repeat(32), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mailIn) });
ok(r.status === 200 && (await q(`select body from public.chat_messages where ext_id = '<in1@x>'`)).rows[0]?.body.includes('Pasto'), 'un correo del cliente entra como conversación');
r = await call('?tienda=tienda&canal=correo&k=mala', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mailIn) });
ok(r.status === 403, 'sin la clave de la URL no entra ningún correo');

console.log(fails ? `\n${fails} FALLAS` : '\nTodo bien');
process.exit(fails ? 1 : 0);
