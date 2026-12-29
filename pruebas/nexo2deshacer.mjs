// Prueba el archivo para deshacer Nexo v2: v2 → deshacer → la v1 sigue funcionando → v2 de nuevo.
// Uso: node pruebas/nexo2deshacer.mjs "$(pwd -W)"
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const ROOT = process.argv[2] || '.';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  create schema net; create table net.salida (url text, body jsonb, headers jsonb); grant usage on schema net to public; grant insert on net.salida to public;
  create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql security definer as $$ insert into net.salida values (url, body, headers) returning 1::bigint $$;
`);
const rd = f => readFileSync(ROOT + '/supabase/' + f, 'utf8');
await db.exec(rd('schema.sql'));
const DUE = '11111111-1111-4111-8111-111111111111', CLI = '33333333-3333-4333-8333-333333333333';
await db.exec(`insert into auth.users values ('${DUE}', 'l@x.co'), ('${CLI}', 'c@x.co')`);
const q = (s, p = []) => db.query(s, p);
const as = async (who, fn) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${who === 'anon' ? '' : who}', false); set role ${who === 'anon' ? 'anon' : 'authenticated'};`); try { return await fn(); } finally { await db.exec('reset role;'); } };
const shop = (await q(`insert into public.shops (owner_id, slug, name) values ($1, 'tienda', 'Tienda') returning id`, [DUE])).rows[0].id;
await q(`insert into public.shop_admin (shop_id, data) values ($1, '{}')`, [shop]);
// Datos de v2: chat web de visitante, chat de cliente con cuenta, nota, tarea, Messenger
const v = (await as('anon', () => q(`select public.chat_start('tienda', 'Ana', '{}') r`))).rows[0].r;
await as('anon', () => q(`select public.chat_post('tienda', $1, $2, 'hola', '[]')`, [v.thread, v.token]));
const mine = (await as(CLI, () => q(`select public.nexo_me_start('tienda') r`))).rows[0].r;
await as(DUE, () => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'note', 'nota')`, [shop, v.thread]));
await as(DUE, () => q(`insert into public.chat_tasks (shop_id, thread_id, title) values ($1, $2, 'llamar')`, [shop, v.thread]));
await q(`select public.nexo_inbound($1, 'messenger', '999', 'Meta', 'hola', 'm.1', '{}')`, [shop]);
ok(true, 'v2 con datos: visitante, cliente con cuenta, nota, tarea y Messenger' + (mine ? '' : ''));

// Lo que se instaló después (Business y NexSocial) va encima: se deshace primero, de lo más nuevo a lo más viejo.
for (const f of ['2026-12-29-nexsocial-publicar', '2026-12-28-whatsapp-usuario', '2026-12-28-nexsocial-estado', '2026-12-28-business-hora-colombia', '2026-12-26-business-anuncios', '2026-12-26-business-publicar', '2026-12-23-nexsocial-conexion', '2026-12-23-business']) {
  const e = await db.exec(rd(`migraciones/${f}-deshacer.sql`)).then(() => '', x => x.message);
  ok(!e, `deshacer ${f}${e ? ': ' + e : ''}`);
}
// Primero se deshacen los niveles del equipo (van encima de v2)
await q(`insert into public.shop_members (shop_id, user_id, role) values ($1, $2, 'lector')`, [shop, CLI]);
await db.exec(rd('migraciones/2026-12-23-nexo-niveles-deshacer.sql'));
ok((await q(`select role from public.shop_members where user_id = $1`, [CLI])).rows[0].role === 'agente', 'deshacer niveles: el lector vuelve a asesor');
ok(!(await q(`select 1 from pg_proc where proname in ('nx_shop_rank', 'nexo_member_role')`)).rows.length, 'deshacer niveles: se fueron sus funciones');
ok((await q(`select 1 from pg_policies where policyname = 'chat_tasks_team'`)).rows.length === 1, 'deshacer niveles: vuelven las reglas de v2');
await q(`delete from public.shop_members where user_id = $1`, [CLI]);
await db.exec(rd('migraciones/2026-12-23-nexo-niveles.sql'));
await db.exec(rd('migraciones/2026-12-23-nexo-niveles-deshacer.sql'));
ok(true, 'niveles → deshacer → niveles → deshacer corre sin errores');

await db.exec(rd('migraciones/2026-12-23-nexo-v2-deshacer.sql'));
ok(true, 'el archivo para deshacer corre sin errores');
const has = async t => (await q(`select to_regclass($1) r`, ['public.' + t])).rows[0].r !== null;
ok(!(await has('shop_members')) && !(await has('chat_tasks')) && !(await has('nexo_qr')), 'se fueron las tablas de la v2');
ok(!(await q(`select 1 from information_schema.columns where table_name = 'shops' and column_name = 'code'`)).rows.length, 'las tiendas ya no tienen código');
ok((await q(`select count(*)::int n from public.chat_threads`)).rows[0].n === 2, 'quedan los chats web (visitante y cliente); Messenger se fue');
ok((await q(`select count(*)::int n from public.chat_messages where body = 'nota'`)).rows[0].n === 0, 'las notas internas se borraron');
ok(!(await q(`select 1 from pg_proc where proname in ('nx_can_chat', 'nexo_me_start', 'chat_claim')`)).rows.length, 'las funciones de la v2 se fueron');
const r = (await as('anon', () => q(`select public.chat_poll('tienda', $1, $2, 0) r`, [v.thread, v.token]))).rows[0].r;
ok(r.length === 1 && r[0].body === 'hola', 'v1: el visitante sigue leyendo su chat');
await as('anon', () => q(`select public.chat_post('tienda', $1, $2, 'sigo', '[]')`, [v.thread, v.token]));
ok((await as(DUE, () => q(`select count(*)::int n from public.chat_messages`))).rows[0].n === 2, 'v1: el dueño ve los mensajes');
await as(DUE, () => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'out', 'respuesta')`, [shop, v.thread]));
ok(true, 'v1: el dueño responde');
ok(!(await as(CLI, () => q(`select count(*)::int n from public.chat_threads`))).rows[0].n, 'v1: un extraño no ve chats');

await db.exec(rd('migraciones/2026-12-23-nexo-v2.sql'));
ok(/^[A-HJ-NP-Z2-9]{6}$/.test((await q(`select code from public.shops`)).rows[0].code), 'la v2 se puede volver a instalar encima (código nuevo)');
console.log(fails ? `\n${fails} FALLARON` : '\nDESHACER V2 OK');
process.exit(fails ? 1 : 0);
