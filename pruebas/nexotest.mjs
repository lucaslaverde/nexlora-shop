// Prueba la parte de servidor de Nexo (chats) en PGlite con roles como Supabase.
// Uso: node pruebas/nexotest.mjs "$(pwd -W)"
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const ROOT = process.argv[2] || '.';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  create schema net; create table net.salida (body jsonb); grant usage on schema net to public; grant insert on net.salida to public;
  create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql security definer as $$ insert into net.salida values (body) returning 1::bigint $$;
`);
const SQL = readFileSync(ROOT + '/supabase/schema.sql', 'utf8');
await db.exec(SQL); await db.exec(SQL); ok(true, 'el esquema con Nexo se puede correr dos veces');
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users values ('${A}'), ('${B}')`);
const q = (sql, p = []) => db.query(sql, p);
const as = async (who, fn) => {
  const role = who === 'anon' ? 'anon' : who === 'srv' ? 'service_role' : 'authenticated';
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${['anon', 'srv'].includes(who) ? '' : who}', false); set role ${role};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
};
const err = async fn => { try { await fn(); return null; } catch (e) { return e.message; } };

const shop = (await q(`insert into public.shops (owner_id, slug, name) values ('${A}', 'tienda-a', 'A') returning id`)).rows[0].id;
const shopB = (await q(`insert into public.shops (owner_id, slug, name) values ('${B}', 'tienda-b', 'B') returning id`)).rows[0].id;
await q(`insert into public.shop_admin (shop_id, data) values ($1, $2)`, [shop, { settings: { notify: { enabled: true, ntfyTopic: 'nexlora-x', clickUrl: 'https://x' } } }]);
await q(`insert into public.shop_admin (shop_id, data) values ($1, '{}')`, [shopB]);

// Chat web
const st = await as('anon', () => q(`select public.chat_start('tienda-a', 'Ana', '{"phone":"300 123 4567","email":"ANA@x.co"}') r`));
const { thread, token } = st.rows[0].r;
ok(thread && token.length === 64, 'el visitante abre un chat y recibe un token');
const stored = (await q('select secret_hash, contact from public.chat_threads where id = $1', [thread])).rows[0];
ok(stored.secret_hash !== token && stored.secret_hash.length === 64, 'en la base solo queda el hash del token');
ok(stored.contact.email === 'ana@x.co' && stored.contact.phone.endsWith('3001234567'), 'guarda correo y celular limpios');
await as('anon', () => q(`select public.chat_post('tienda-a', $1, $2, 'Hola, ¿tienen envío?', '[{"text":"¡Hola! Sí, a todo el país.","products":["p1"]}]')`, [thread, token]));
const e1 = await as('anon', () => err(() => q(`select public.chat_post('tienda-a', $1, $2, 'hack', null)`, [thread, 'x'.repeat(64)])));
ok(/no encontrado/.test(e1 || ''), 'con un token falso no se puede escribir');
const e2 = await as('anon', () => err(() => q(`select public.chat_post('tienda-b', $1, $2, 'hola', null)`, [thread, token])));
ok(!!e2, 'el token no sirve en otra tienda');
let poll = (await as('anon', () => q(`select public.chat_poll('tienda-a', $1, $2, 0) r`, [thread, token]))).rows[0].r;
ok(poll.length === 2 && poll[0].dir === 'in' && poll[1].dir === 'bot', 'el visitante ve su mensaje y la respuesta automática');
ok((await as('anon', () => q(`select public.chat_poll('tienda-a', $1, 'nada', 0) r`, [thread]))).rows[0].r === null, 'chat_poll con token malo no devuelve nada');
ok(!!(await as('anon', () => err(() => q('select * from public.chat_messages')))), 'el público no lee la tabla de mensajes');

// Respuesta del navegador: solo hasta 6 productos de texto corto y tamaño limitado
await as('anon', () => q(`select public.chat_post('tienda-a', $1, $2, 'otra', $3)`, [thread, token, JSON.stringify([{ text: 'ok', products: [{ x: 1 }, 'p1', 'p'.repeat(500), 'a', 'b', 'c', 'd', 'e', 'f'] }])]));
const pr = (await q(`select meta->'products' p from public.chat_messages where dir = 'bot' order by id desc limit 1`)).rows[0].p;
ok(pr.length === 6 && pr.every(x => typeof x === 'string' && x.length <= 60), 'los productos del navegador quedan limpios (máx. 6, texto corto)');
const big = await as('anon', () => err(() => q(`select public.chat_post('tienda-a', $1, $2, 'x', $3)`, [thread, token, JSON.stringify([{ text: 'x'.repeat(7000) }])])));
ok(/largo/.test(big || ''), 'rechaza respuestas del navegador demasiado grandes');

// Dueño
const mine = await as(A, () => q('select count(*)::int n from public.chat_messages'));
ok(mine.rows[0].n === 4, 'el dueño ve los mensajes de su tienda');
ok((await as(B, () => q('select count(*)::int n from public.chat_messages'))).rows[0].n === 0, 'otro dueño no ve nada');
await as(A, () => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'out', 'Claro, te ayudo')`, [shop, thread]));
poll = (await as('anon', () => q(`select public.chat_poll('tienda-a', $1, $2, $3) r`, [thread, token, poll[1].id]))).rows[0].r;
ok(poll.at(-1).body === 'Claro, te ayudo' && poll.at(-1).dir === 'out', 'el visitante recibe la respuesta del asesor');
const e3 = await as(B, () => err(() => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'out', 'x')`, [shopB, thread])));
ok(!!e3, 'nadie puede colgar mensajes en hilos de otra tienda');

// Límite de velocidad
let blocked = null;
for (let i = 0; i < 18 && !blocked; i++) blocked = await as('anon', () => err(() => q(`select public.chat_post('tienda-a', $1, $2, $3, null)`, [thread, token, 'm' + i])));
ok(/rápido/.test(blocked || ''), 'frena a quien manda más de 15 mensajes por minuto');

// WhatsApp entrante (servidor)
const m1 = (await as('srv', () => q(`select public.nexo_inbound($1, 'whatsapp', '573001112233', 'Pedro', 'Buenas', 'wamid.1', '{}') r`, [shop]))).rows[0].r;
const m2 = (await as('srv', () => q(`select public.nexo_inbound($1, 'whatsapp', '573001112233', 'Pedro P', 'Buenas', 'wamid.1', '{}') r`, [shop]))).rows[0].r;
ok(m1 && m2 === null, 'un mensaje de WhatsApp repetido por Meta no se duplica');
await as('srv', () => q(`select public.nexo_inbound($1, 'whatsapp', '573001112233', 'Otro', 'Sigo aquí', 'wamid.2', '{}')`, [shop]));
const th = (await q(`select count(*)::int n, max(name) name from public.chat_threads where channel = 'whatsapp'`)).rows[0];
ok(th.n === 1 && th.name === 'Pedro', 'el mismo número va al mismo hilo y conserva el nombre');
ok(!!(await as('anon', () => err(() => q(`select public.nexo_inbound($1, 'whatsapp', '57300', 'x', 'x', 'y', '{}')`, [shop])))), 'el público no puede inyectar mensajes de WhatsApp');
ok(!!(await as(A, () => err(() => q(`select public.nexo_inbound($1, 'whatsapp', '57300', 'x', 'x', 'y', '{}')`, [shop])))), 'ni siquiera el dueño puede fingir mensajes entrantes');

// Estados
const tid = (await q(`select id from public.chat_threads where channel = 'whatsapp'`)).rows[0].id;
await q(`insert into public.chat_messages (shop_id, thread_id, dir, body, ext_id, status) values ($1, $2, 'out', 'hola', 'wamid.out', 'sent')`, [shop, tid]);
await as('srv', () => q(`select public.nexo_status($1, 'wamid.out', 'read')`, [shop]));
await as('srv', () => q(`select public.nexo_status($1, 'wamid.out', 'delivered')`, [shop]));
ok((await q(`select status from public.chat_messages where ext_id = 'wamid.out'`)).rows[0].status === 'read', 'el estado no retrocede (leído no vuelve a entregado)');

// Avisos ntfy: uno por conversación cada 10 minutos
const avisos = (await q('select body from net.salida')).rows.map(r => r.body).filter(b => b && b.topic); // solo ntfy (v2 también despierta la función)
ok(avisos.length === 2 && avisos.every(a => a.topic === 'nexlora-x'), `avisa al dueño una vez por chat nuevo (${avisos.length})`);
ok(avisos.some(a => /WhatsApp/.test(a.title) && !/Pedro/.test(a.title + a.message)), 'el aviso dice el canal, sin el nombre ni el texto del cliente');

// Secretos
const e4 = await as(A, () => err(() => q(`select public.set_shop_secret($1, 'wa_app_secret', 'no-es-hex')`, [shop])));
ok(/32/.test(e4 || ''), 'valida el formato de la clave secreta de Meta');
ok((await as(A, () => q(`select public.set_shop_secret($1, 'wa_token', 'EAAG123')`, [shop]))).rows[0].set_shop_secret === true, 'guarda el token de WhatsApp');
ok(!!(await as(A, () => err(() => q('select * from public.shop_secrets')))), 'el dueño no puede leer los secretos desde el navegador');

console.log(fails ? `\n${fails} FALLAS` : '\nTodo bien');
process.exit(fails ? 1 : 0);
