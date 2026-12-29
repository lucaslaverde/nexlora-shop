// Prueba el código de conexión con NexSocial en PGlite.
// Uso: node pruebas/nexsocialtest.mjs "$(pwd -W)"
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
const SQL = readFileSync(ROOT + '/supabase/schema.sql', 'utf8');
await db.exec(SQL); await db.exec(SQL); ok(true, 'el esquema se puede correr dos veces');
const U = n => `${n.repeat(8)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(12)}`;
const DUE = U('1'), OTRO = U('2');
await db.exec(`insert into auth.users values ('${DUE}', 'd@x.co'), ('${OTRO}', 'o@x.co')`);
const q = (sql, p = []) => db.query(sql, p);
const as = async (who, fn) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${who === 'anon' ? '' : who}', false); set role ${who === 'anon' ? 'anon' : 'authenticated'};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
};
const err = async fn => { try { await fn(); return null; } catch (e) { return e.message; } };
const shop = (await q(`insert into public.shops (owner_id, slug, name) values ('${DUE}', 'nexlora-3d', 'Nexlora 3D') returning id, code`)).rows[0];
const create = who => as(who, () => q('select public.nexsocial_link_create($1) r', [shop.id])).then(r => r.rows[0].r);
const redeem = c => as('anon', () => q('select public.nexsocial_link_redeem($1) r', [c])).then(r => r.rows[0].r);

ok(/dueño/.test(await err(() => create(OTRO))), 'otra persona no puede generar códigos de una tienda ajena');
ok(/permission|permiso/i.test(await err(() => as('anon', () => q('select public.nexsocial_link_create($1)', [shop.id])))), 'sin sesión no se puede generar un código');
const first = await create(DUE);
ok(/^[A-HJ-NP-Z2-9]{10}$/.test(first.code), 'el código tiene 10 caracteres sin 0, O, 1 ni I');
const second = await create(DUE);
ok(await redeem(first.code) === null, 'generar uno nuevo anula el anterior');
const got = await redeem(second.code.toLowerCase().replace(/(.....)/, '$1-'));
ok(got?.slug === 'nexlora-3d' && got.name === 'Nexlora 3D' && got.code === shop.code, 'el canje devuelve slug, nombre y código de la tienda (acepta minúsculas y guion)');
ok(await redeem(second.code) === null, 'un código sirve una sola vez');
const third = await create(DUE);
await q(`update public.nexsocial_links set expires_at = now() - interval '1 second' where used_at is null`);
ok(await redeem(third.code) === null, 'un código vencido no sirve');
ok(/permission|permiso/i.test(await err(() => as('anon', () => q('select * from public.nexsocial_links')))), 'nadie lee la tabla de códigos directamente');
ok((await q('select count(*)::int n from public.nexsocial_links where code_hash ~ $1', ['^[A-HJ-NP-Z2-9]{10}$'])).rows[0].n === 0, 'solo se guarda el hash, nunca el código');
const fourth = await create(DUE);
for (let i = 0; i < 50; i++) await redeem('ZZZZZZZZZZ');
ok((await redeem(fourth.code))?.slug === 'nexlora-3d', 'los intentos fallidos de otros no bloquean el canje de una tienda');
const estado = who => as(who, () => q('select public.nexsocial_link_status($1) r', [shop.id])).then(r => r.rows[0].r);
ok(!!(await estado(DUE)).linked_at, 'el dueño ve cuándo NexSocial aceptó el código');
ok(/permiso/i.test(await err(() => estado(OTRO))) && /permission|permiso/i.test(await err(() => estado('anon'))), 'ni un extraño ni alguien sin sesión ven el estado');
await q('delete from public.nexsocial_links'); await create(DUE); ok((await estado(DUE)).linked_at === null, 'con un código sin usar sigue sin conectar');
const mig = f => readFileSync(ROOT + '/supabase/migraciones/2026-12-28-nexsocial-estado' + f + '.sql', 'utf8');
await db.exec(mig('-deshacer')); ok(!(await q(`select to_regprocedure('public.nexsocial_link_status(uuid)') t`)).rows[0].t, 'el deshacer del estado lo quita'); await db.exec(mig('')); await db.exec(mig('')); ok((await estado(DUE)).linked_at === null, 'la migración del estado se puede correr dos veces');
const undo = readFileSync(ROOT + '/supabase/migraciones/2026-12-23-nexsocial-conexion-deshacer.sql', 'utf8');
await db.exec(undo);
ok(!(await q(`select to_regclass('public.nexsocial_links') t`)).rows[0].t, 'el archivo de deshacer quita todo');
console.log(fails ? `\n${fails} fallos` : '\nTodo bien'); process.exit(fails ? 1 : 0);
