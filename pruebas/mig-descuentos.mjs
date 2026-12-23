// La migración de descuentos (23-dic) sobre el esquema de producción deja las funciones IGUAL que schema.sql, y deshacerla vuelve al de antes.
// Uso: node pruebas/mig-descuentos.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync as leer } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const rd = f => String(leer(ROOT + f)).replace(/\r\n/g, '\n');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const NAMES = ['nx_price', 'place_order', 'quote_cart', 'nx_combines', 'nx_value', 'nx_prod_offs', 'nx_combos'];
const boot = async () => {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated; grant usage on schema public to anon, authenticated;`);
  return db;
};
const defs = async db => Object.fromEntries((await db.query(`select p.proname, pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = any($1) order by 1`, [NAMES])).rows.map(x => [x.proname, x.d]));
const viejo = String(execFileSync('git', ['show', 'origin/main:supabase/schema.sql'], { cwd: ROOT, maxBuffer: 1e8 })).replace(/\r\n/g, '\n');
const a = await boot(); await a.exec(rd('supabase/schema.sql')); const nuevo = await defs(a);
const b = await boot(); await b.exec(viejo); const antes = await defs(b);
await b.exec(rd('supabase/migraciones/2026-12-23-descuentos-shopify.sql'));
const tras = await defs(b);
for (const n of NAMES) ok(tras[n] === nuevo[n], `tras migrar, ${n} queda igual que schema.sql`);
const anon = (await b.query(`select has_function_privilege('anon', 'public.nx_value(jsonb,jsonb,numeric)', 'execute') a, has_function_privilege('anon', 'public.nx_price(uuid,jsonb,jsonb,jsonb)', 'execute') p`)).rows[0];
ok(!anon.a && !anon.p, 'el público no puede llamar las funciones internas nuevas');
await b.exec(rd('supabase/migraciones/2026-12-23-descuentos-shopify-deshacer.sql'));
const vuelta = await defs(b);
for (const n of ['nx_price', 'place_order', 'quote_cart', 'nx_combines']) ok(vuelta[n] === antes[n], `deshacer deja ${n} como antes`);
ok(!vuelta.nx_value, 'deshacer borra las funciones nuevas');
console.log(fails ? `\n${fails} fallas` : '\nMIGRACIÓN OK'); process.exit(fails ? 1 : 0);
