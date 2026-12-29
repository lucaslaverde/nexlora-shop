// Prueba la migración del 20-dic: base vieja + datos -> migración -> igual al esquema nuevo, datos intactos -> deshacer.
// Uso: node pruebas/migtest.mjs <carpeta del repo> <schema.sql de antes (git show origin/main:supabase/schema.sql)>
import { PGlite } from '@electric-sql/pglite';
import { readFileSync as leer } from 'node:fs'; const readFileSync = (...a) => String(leer(...a)).replace(/\r\n/g, '\n'); // en Windows git pone CRLF y las funciones no comparan igual
const [ROOT, MAIN] = process.argv.slice(2);
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const boot = async () => {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema public to anon, authenticated;`);
  return db;
};
const defs = async db => {
  const r = await db.query(`select p.proname, pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('nx_price','place_order','nx_class','nx_combines','quote_cart') order by 1`);
  return Object.fromEntries(r.rows.map(x => [x.proname, x.d]));
};
const dump = async db => {
  const t = ['shops','shop_admin','shop_public','inventory','codes','records','payments','shop_secrets'];
  const out = {};
  for (const x of t) out[x] = (await db.query(`select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h, count(*) c from public.${x} t`)).rows[0];
  return JSON.stringify(out);
};
const OLD = readFileSync(MAIN, 'utf8'), NEW = readFileSync(ROOT + '/supabase/schema.sql', 'utf8');
// Las migraciones de descuentos van en orden: 20-dic (combinaciones) y 23-dic (reglas de Shopify). Deshacer va al revés.
const MIG = readFileSync(ROOT + '/supabase/migraciones/2026-12-20-descuentos-combinados-y-contraentrega.sql', 'utf8') + '\n' + readFileSync(ROOT + '/supabase/migraciones/2026-12-23-descuentos-shopify.sql', 'utf8') + '\n' + readFileSync(ROOT + '/supabase/migraciones/2026-12-23-cuentas-cliente.sql', 'utf8') + '\n' + readFileSync(ROOT + '/supabase/migraciones/2026-12-23-codigos-repetidos.sql', 'utf8') + '\n' + readFileSync(ROOT + '/supabase/migraciones/2026-12-29-search-path.sql', 'utf8');
const UNDO = readFileSync(ROOT + '/supabase/migraciones/2026-12-29-search-path-deshacer.sql', 'utf8') + '\n' + readFileSync(ROOT + '/supabase/migraciones/2026-12-23-codigos-repetidos-deshacer.sql', 'utf8') + '\n' + readFileSync(ROOT + '/supabase/migraciones/2026-12-23-cuentas-cliente-deshacer.sql', 'utf8') + '\n' + readFileSync(ROOT + '/supabase/migraciones/2026-12-23-descuentos-shopify-deshacer.sql', 'utf8') + '\n' + readFileSync(ROOT + '/supabase/migraciones/2026-12-20-descuentos-combinados-y-contraentrega-deshacer.sql', 'utf8');

const ref = await boot(); await ref.exec(NEW); const want = await defs(ref);
const refOld = await boot(); await refOld.exec(OLD); const wantOld = await defs(refOld);

const db = await boot(); await db.exec(OLD);
const A = '11111111-1111-1111-1111-111111111111';
await db.exec(`insert into auth.users values ('${A}')`);
const doc = { products: [{ id: 'p1', title: 'Pieza', price: 50000, status: 'activo', collection: 'x', collections: ['x'] }],
  collections: [], discounts: [{ id: 'd1', code: 'HOLA', type: 'porcentaje', value: 10, uses: 0, active: true }],
  settings: { shipping: { zones: [], rest: { price: 10000 }, freeFrom: null }, cod: { enabled: true } }, orders: [{ number: 1000 }] };
await db.query(`insert into public.shops (id, slug, name, owner_id) values ('aaaaaaaa-0000-0000-0000-000000000001', 'tienda', 'Tienda', $1)`, [A]);
await db.query(`insert into public.shop_admin (shop_id, data) values ('aaaaaaaa-0000-0000-0000-000000000001', $1)`, [doc]);
await db.query(`insert into public.shop_public (shop_id, data) values ('aaaaaaaa-0000-0000-0000-000000000001', '{}')`);
await db.query(`insert into public.inventory (shop_id, product_id, variant_id, stock) values ('aaaaaaaa-0000-0000-0000-000000000001', 'p1', '', 20)`);
const o1 = await db.query(`select public.place_order('tienda', $1, $2, $3) r`, [[{ productId: 'p1', qty: 1 }], { name: 'Ana', phone: '3001112233', department: 'Antioquia', city: 'Medellín', address: 'Cl 1' }, { pay: 'contraentrega', code: 'HOLA', terms: true }]);
ok(!!o1.rows[0].r, 'pedido de prueba con la base vieja');
const QA = [[{ productId: 'p1', qty: 2 }], { department: 'Antioquia', pay: 'contraentrega', code: 'HOLA' }];
const qOld = (await db.query(`select public.quote_cart('tienda', $1, $2) r`, QA)).rows[0].r;
const before = await dump(db);

await db.exec(MIG);
ok(await dump(db) === before, 'la migración no cambia ni un dato de ninguna tabla');
const got = await defs(db);
for (const k of Object.keys(want)) ok(got[k] === want[k], `función ${k} queda igual que en el esquema nuevo`);
const g = (await db.query(`select has_function_privilege('anon', 'public.nx_combines(jsonb,jsonb)', 'execute') a`)).rows[0].a;
ok(g === false, 'anon no puede llamar las funciones internas nuevas');
await db.exec(MIG); ok(true, 'la migración se puede correr dos veces');

const qNew = (await db.query(`select public.quote_cart('tienda', $1, $2) r`, QA)).rows[0].r;
ok(['subtotal','discount','shipping','total','codeDiscount'].every(k => Number(qOld[k]) === Number(qNew[k])) && Number(qNew.codFee) === 0, `cotización igual que antes cuando no hay recargo (${qOld.total} = ${qNew.total})`);
const o2 = await db.query(`select public.place_order('tienda', $1, $2, $3) r`, [[{ productId: 'p1', qty: 1 }], { name: 'Beto', phone: '3004445566', department: 'Antioquia', city: 'Medellín', address: 'Cl 2' }, { pay: 'contraentrega', code: 'HOLA', terms: true }]);
ok(!!o2.rows[0].r, 'pedido nuevo después de la migración');

const before2 = await dump(db);
await db.exec(UNDO);
ok(await dump(db) === before2, 'deshacer no cambia datos');
const back = await defs(db);
for (const k of Object.keys(wantOld)) ok(back[k] === wantOld[k], `deshacer: ${k} vuelve a como estaba`);
ok(!back.nx_class && !back.nx_combines, 'deshacer quita las funciones nuevas');
console.log(fails ? `\n${fails} FALLAS` : '\nTODO OK'); process.exit(fails ? 1 : 0);
