// Prueba la base de datos de Nexlora Shop en un Postgres real (PGlite) con roles y auth como Supabase.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const ROOT = process.argv[2];
const { priceCart, resolveLine } = await import(pathToFileURL(ROOT + '/src/commerce/pricing.js'));
const seed = await import(pathToFileURL(ROOT + '/src/seed.js'));
const s2 = await import(pathToFileURL(ROOT + '/src/seed2.js'));

let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);
const SQL = readFileSync(ROOT + '/supabase/schema.sql', 'utf8');
await db.exec(SQL); await db.exec(SQL); ok(true, 'el esquema se puede correr dos veces sin error');

const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users values ('${A}'), ('${B}')`);
const as = async (who, fn) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${who === 'anon' ? '' : who}', false); set role ${who === 'anon' ? 'anon' : 'authenticated'};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
};
const q = (sql, p = []) => db.query(sql, p);
const err = async fn => { try { await fn(); return null; } catch (e) { return e.message; } };

// ---------- Datos: la misma tienda de prueba ----------
const state = {
  products: structuredClone(seed.seedProducts), collections: structuredClone(seed.seedCollections),
  discounts: [structuredClone(s2.seedTierDiscount), ...structuredClone(seed.seedDiscounts),
    { id: 'dfijo', code: 'MENOS20', type: 'fijo', value: 20000, minSubtotal: 50000, uses: 0, limit: null, active: true },
    { id: 'dviejo', code: 'VIEJO', type: 'porcentaje', value: 30, uses: 0, active: true, endsAt: '2020-01-01T00:00:00Z' },
    { id: 'dlim', code: 'UNAVEZ', type: 'porcentaje', value: 5, uses: 0, limit: 1, active: true }],
  settings: { ...structuredClone(seed.seedSettings), shipping: structuredClone(s2.seedShipping), cod: structuredClone(s2.seedCod) },
  customers: [{ id: 'c9', name: 'Laura', phone: '3001234567', email: 'laura@x.co' }],
  games: structuredClone(s2.seedGames), orders: [{ number: 1012 }],
};
state.discounts.push({ id: 'dper', code: 'SOLOLAURA', type: 'porcentaje', value: 15, uses: 0, limit: 1, active: true, contactId: 'c9' });
// Descuentos tipo Shopify: alcance, mínimo de unidades, lleva X y llévate Y, automáticos.
state.discounts.push(
  { id: 'dcol', code: 'COL15', type: 'porcentaje', value: 15, scope: 'colecciones', targets: ['accesorios'], minQty: 2, uses: 0, active: true },
  { id: 'dprod', code: 'PROD10K', type: 'fijo', value: 10000, scope: 'productos', targets: ['p2', 'p5'], uses: 0, active: true },
  { id: 'd2x1', code: '2X1', type: 'bxgy', buyQty: 1, getQty: 1, value: 50, uses: 0, active: true },
  { id: 'dman', code: 'MANUAL20', type: 'porcentaje', value: 20, scope: 'colecciones', targets: ['regalos'], uses: 0, active: true },
  { id: 'da1', auto: true, title: '3x2 en cafés', type: 'bxgy', buyQty: 2, getQty: 1, value: 100, scope: 'colecciones', targets: ['cafes'], uses: 0, active: true },
  { id: 'da2', auto: true, title: '5 % llevando 2 accesorios', type: 'porcentaje', value: 5, scope: 'colecciones', targets: ['accesorios'], minQty: 2, uses: 0, active: true },
  { id: 'da3', auto: true, title: 'Vencida', type: 'fijo', value: 99999, uses: 0, active: true, endsAt: '2020-01-01T00:00:00Z' });
state.products.find(p => p.id === 'p4').collections = ['regalos'];

// ---------- 1) Paridad: el servidor cobra lo mismo que muestra la tienda ----------
const toLines = items => items.map(i => resolveLine(state, i)).filter(Boolean);
const sqlLines = lines => lines.map(l => ({ key: l.key, productId: l.p.id, price: l.p.price, collection: l.p.collection, collections: l.p.collections || [], qty: l.qty }));
const prods = state.products.filter(p => p.status === 'activo');
const codes = ['', '', 'BIENVENIDA10', 'ENVIOGRATIS', 'MENOS20', 'VIEJO', 'NOEXISTE', 'bienvenida10', 'COL15', 'PROD10K', '2X1', 'MANUAL20', 'col15'];
const deps = ['Antioquia', 'Bogotá D.C.', 'Amazonas', 'Valle del Cauca', 'Nariño', ''];
let mism = 0; const N = 600; let autoHits = 0, newHits = 0;
for (let n = 0; n < N; n++) {
  const k = 1 + Math.floor(Math.random() * 4); const items = [];
  for (let j = 0; j < k; j++) { const p = prods[Math.floor(Math.random() * prods.length)]; const v = p.variants?.length ? p.variants[Math.floor(Math.random() * p.variants.length)] : null; items.push({ productId: p.id, variantId: v?.id, qty: 1 + Math.floor(Math.random() * 4) }); }
  const merged = []; for (const i of items) { const m = merged.find(x => x.productId === i.productId && x.variantId === i.variantId); if (m) m.qty += i.qty; else merged.push({ ...i }); }
  const lines = toLines(merged);
  const opts = { code: codes[n % codes.length], department: deps[n % deps.length], method: n % 9 === 0 ? 'recoger' : 'envio' };
  const js = priceCart(state, lines, opts);
  const { rows } = await q('select public.nx_price(null, $1, $2, $3) r', [state, JSON.stringify(sqlLines(lines)), opts]);
  const r = rows[0].r;
  if (js.autoDiscount) autoHits++; if (js.codeDiscount && /COL15|PROD10K|2X1|MANUAL20/i.test(opts.code)) newHits++;
  const same = (r.auto?.id || null) === (js.auto?.id || null) && ['subtotal', 'tierDiscount', 'autoDiscount', 'codeDiscount', 'shipping', 'total'].every(f => Number(r[f]) === js[f]) && (r.codeError || null) === (js.codeError || null) && r.cod.ok === js.cod.ok;
  if (!same && mism++ < 3) console.log('  diferencia', JSON.stringify({ opts, merged, js: { s: js.subtotal, t: js.tierDiscount, a: js.autoDiscount, c: js.codeDiscount, sh: js.shipping, tot: js.total, e: js.codeError, cod: js.cod.ok }, sql: { s: r.subtotal, t: r.tierDiscount, a: r.autoDiscount, c: r.codeDiscount, sh: r.shipping, tot: r.total, e: r.codeError, cod: r.cod.ok } }));
}
ok(mism === 0, `paridad JS ↔ servidor en ${N} carritos al azar (${mism} diferencias)`);
ok(autoHits > 20 && newHits > 20, `los descuentos nuevos sí se probaron (automáticos ${autoHits}, códigos nuevos ${newHits})`);

// ---------- 1b) Paridad con combinaciones, envío gratis automático y contraentrega con mínimo y recargo ----------
{
  const st2 = structuredClone(state);
  st2.settings.cod = { ...st2.settings.cod, minTotal: 40000, fee: 5000 };
  st2.discounts.push(
    { id: 'cw1', code: 'SOLO10', type: 'porcentaje', value: 10, uses: 0, active: true, combinesWith: { producto: false, pedido: false, envio: true } },
    { id: 'cw2', code: 'ENVIOSOLO', type: 'envio', uses: 0, active: true, combinesWith: { producto: false, pedido: false, envio: false } },
    { id: 'cw3', code: 'TODO5', type: 'fijo', value: 5000, uses: 0, active: true, combinesWith: { producto: true, pedido: true, envio: true } },
    { id: 'as1', auto: true, title: 'Envío gratis en Antioquia desde $80.000', type: 'envio', minSubtotal: 80000, shipDepartments: ['Antioquia'], uses: 0, active: true, combinesWith: { producto: true, pedido: true, envio: false } },
    { id: 'as2', auto: true, title: 'Envío gratis desde $200.000', type: 'envio', minSubtotal: 200000, uses: 0, active: true, combinesWith: { producto: false, pedido: false, envio: false } });
  st2.discounts.find(d => d.id === 'da1').combinesWith = { producto: false, pedido: true, envio: true };
  const codes2 = ['', 'SOLO10', 'ENVIOSOLO', 'TODO5', 'COL15', 'ENVIOGRATIS', '2X1'];
  const pays = ['contraentrega', 'transferencia', 'contraentrega'];
  let m2 = 0, shipHits = 0, feeHits = 0, combHits = 0;
  for (let n = 0; n < 600; n++) {
    const k = 1 + Math.floor(Math.random() * 4); const merged = [];
    for (let j = 0; j < k; j++) { const p = prods[Math.floor(Math.random() * prods.length)]; const v = p.variants?.length ? p.variants[Math.floor(Math.random() * p.variants.length)] : null; const m = merged.find(x => x.productId === p.id && x.variantId === v?.id); if (m) m.qty += 1; else merged.push({ productId: p.id, variantId: v?.id, qty: 1 + Math.floor(Math.random() * 4) }); }
    const lines = merged.map(i => resolveLine(st2, i)).filter(Boolean);
    const opts = { code: codes2[n % codes2.length], department: deps[n % deps.length], method: n % 11 === 0 ? 'recoger' : 'envio', pay: pays[n % 3] };
    const js = priceCart(st2, lines, opts);
    const r = (await q('select public.nx_price(null, $1, $2, $3) r', [st2, JSON.stringify(sqlLines(lines)), opts])).rows[0].r;
    if (js.autoShip) shipHits++; if (js.codFee) feeHits++; if (/no se combina/.test(js.codeError || '')) combHits++;
    const same = (r.auto?.id || null) === (js.auto?.id || null) && (r.autoShip?.id || null) === (js.autoShip?.id || null) && Number(r.codFee) === js.codFee
      && ['subtotal', 'tierDiscount', 'autoDiscount', 'codeDiscount', 'shipping', 'total'].every(f => Number(r[f]) === js[f]) && (r.codeError || null) === (js.codeError || null) && r.cod.ok === js.cod.ok;
    if (!same && m2++ < 3) console.log('  diferencia 1b', JSON.stringify({ opts, merged, js: { a: js.auto?.id, as: js.autoShip?.id, c: js.codeDiscount, sh: js.shipping, fee: js.codFee, tot: js.total, e: js.codeError }, sql: { a: r.auto?.id, as: r.autoShip?.id, c: r.codeDiscount, sh: r.shipping, fee: r.codFee, tot: r.total, e: r.codeError } }));
  }
  ok(m2 === 0, `paridad con combinaciones, envío gratis automático y recargo contraentrega en 600 carritos (${m2} diferencias)`);
  ok(shipHits > 10 && feeHits > 10 && combHits > 5, `las funciones nuevas sí se probaron (envío auto ${shipHits}, recargo ${feeHits}, no combinables ${combHits})`);

  // 1c) Reglas de Shopify: varios códigos a la vez, varias promociones automáticas, fijo por artículo y 2x1 con tope.
  const st3 = structuredClone(st2);
  const cols = [...new Set(prods.map(p => p.collection))];
  const ALLC = { producto: true, pedido: true, envio: true };
  st3.discounts.push(
    { id: 'm1', code: 'PED10', type: 'porcentaje', value: 10, uses: 0, active: true, combinesWith: ALLC },
    { id: 'm2', code: 'PED20', type: 'porcentaje', value: 20, uses: 0, active: true, combinesWith: { producto: true, pedido: true, envio: true } },
    { id: 'm3', code: 'FIJO7', type: 'fijo', value: 7000, uses: 0, active: true, perItem: true, scope: 'colecciones', targets: [cols[0]], combinesWith: ALLC },
    { id: 'm4', code: 'SOLOUNO', type: 'porcentaje', value: 12, uses: 0, active: true, scope: 'colecciones', targets: [cols[1] || cols[0]], minSubtotal: 60000, combinesWith: { producto: false, pedido: false, envio: true } },
    { id: 'm5', auto: true, title: '8 % en la colección', type: 'porcentaje', value: 8, scope: 'colecciones', targets: [cols[0]], uses: 0, active: true, combinesWith: ALLC },
    { id: 'm6', auto: true, title: '2x1 con tope', type: 'bxgy', buyQty: 1, getQty: 1, value: 100, maxUses: 1, scope: 'colecciones', targets: [cols[1] || cols[0]], uses: 0, active: true, combinesWith: { producto: true, pedido: false, envio: true } });
  const multi = ['ENVIOSOLO,PED10', 'PED10,ENVIOSOLO', 'PED10,PED20', 'PED10,FIJO7,ENVIOGRATIS', 'SOLOUNO,PED10', 'PED20,SOLOUNO', 'FIJO7,TODO5,PED10,PED20,SOLO10,COL15', 'ENVIOSOLO,ENVIOGRATIS', 'NOEXISTE,PED10', ''];
  let m3 = 0, multiHits = 0;
  for (let n = 0; n < 400; n++) {
    const k = 1 + Math.floor(Math.random() * 4); const merged = [];
    for (let j = 0; j < k; j++) { const p = prods[Math.floor(Math.random() * prods.length)]; const v = p.variants?.length ? p.variants[Math.floor(Math.random() * p.variants.length)] : null; const m = merged.find(x => x.productId === p.id && x.variantId === v?.id); if (m) m.qty += 1; else merged.push({ productId: p.id, variantId: v?.id, qty: 1 + Math.floor(Math.random() * 4) }); }
    const lines = merged.map(i => resolveLine(st3, i)).filter(Boolean);
    const opts = { code: multi[n % multi.length], department: deps[n % deps.length], method: 'envio', pay: pays[n % 3] };
    const js = priceCart(st3, lines, opts);
    const r = (await q('select public.nx_price(null, $1, $2, $3) r', [st3, JSON.stringify(sqlLines(lines)), opts])).rows[0].r;
    if (js.codes.length > 1 || js.autos.length > 1) multiHits++;
    const ids = a => (a || []).map(x => x.id).join(',');
    const same = ids(r.codes) === ids(js.codes) && ids(r.autos) === ids(js.autos) && (r.auto?.id || null) === (js.auto?.id || null) && (r.autoShip?.id || null) === (js.autoShip?.id || null)
      && ['subtotal', 'tierDiscount', 'autoDiscount', 'codeDiscount', 'shipping', 'total'].every(f => Number(r[f]) === js[f]) && (r.codeError || null) === (js.codeError || null)
      && JSON.stringify(Object.entries(r.codeErrors).sort()) === JSON.stringify(Object.entries(js.codeErrors).sort()) && JSON.stringify(Object.entries(r.tierLines).map(([a, b]) => [a, Number(b)]).sort()) === JSON.stringify(Object.entries(js.tierLines).sort());
    if (!same && m3++ < 3) console.log('  diferencia 1c', JSON.stringify({ opts, merged, js: { codes: ids(js.codes), autos: ids(js.autos), t: js.tierDiscount, a: js.autoDiscount, c: js.codeDiscount, tot: js.total, e: js.codeErrors }, sql: { codes: ids(r.codes), autos: ids(r.autos), t: r.tierDiscount, a: r.autoDiscount, c: r.codeDiscount, tot: r.total, e: r.codeErrors } }));
  }
  ok(m3 === 0, `paridad con varios códigos y varias promociones (reglas de Shopify) en 400 carritos (${m3} diferencias)`);
  ok(multiHits > 40, `sí hubo carritos con varios descuentos a la vez (${multiHits})`);
  // Sin los campos nuevos, todo queda igual que antes.
  const base = priceCart(state, toLines([{ productId: 'p2', qty: 3 }]), { department: 'Antioquia', code: 'BIENVENIDA10', pay: 'contraentrega' });
  ok(base.codFee === 0 && !base.autoShip, 'sin campos nuevos no hay recargo ni envío automático (igual que antes)');
}

// ---------- 2) Crear tienda y permisos ----------
const inv = state.products.flatMap(p => p.variants?.length ? p.variants.map(v => ({ productId: p.id, variantId: v.id, stock: v.stock })) : [{ productId: p.id, stock: p.stock }]);
const pub = { products: state.products.map(({ cost, ...p }) => p) };
const sid = await as(A, async () => (await q('select public.create_shop($1,$2,$3,$4,$5) id', ['cafe-aurora', 'Café Aurora', state, pub, JSON.stringify(inv)])).rows[0].id);
ok(!!sid, 'el dueño crea su tienda');
ok((await as(B, () => q('select count(*)::int n from shop_admin'))).rows[0].n === 0, 'otro usuario NO ve los datos del panel');
ok((await as(B, () => q('select count(*)::int n from shops'))).rows[0].n === 0, 'otro usuario NO ve la tienda en la tabla');
ok(!!(await err(() => as(B, () => q(`update shop_admin set data = '{}'`)))) || (await as(A, () => q('select data->>\'products\' is not null ok from shop_admin'))).rows[0].ok, 'otro usuario NO puede cambiar los datos');
ok(!!(await err(() => as('anon', () => q('select * from shop_admin')))), 'el público NO lee tablas (permiso denegado)');
ok(!!(await err(() => as('anon', () => q('select * from records')))), 'el público NO lee pedidos');
ok(!!(await err(() => as('anon', () => q(`insert into records values ('${sid}','orders','x','{}')`)))), 'el público NO inserta pedidos a mano');
ok(!!(await err(() => as('anon', () => q(`select public.nx_price(null,'{}','[]','{}')`)))), 'el público NO llama funciones internas');
ok(!!(await err(() => as(B, () => q('select public.create_shop($1,$2,$3,$4,$5)', ['cafe-aurora', 'X', '{}', '{}', '[]'])))), 'no se puede repetir el nombre de otra tienda');
const sf = (await as('anon', () => q('select public.get_storefront($1) r', ['cafe-aurora']))).rows[0].r;
ok(sf?.shop?.name === 'Café Aurora' && sf.data.products.length && !('cost' in sf.data.products[0]), 'el público lee la tienda publicada (sin costos)');
ok(sf.stock['p1::v11'] === state.products[0].variants[0].stock, 'el público ve el stock por variante');

// ---------- 3) Pedidos ----------
const cust = { name: 'Ana Gómez', email: 'ana@x.co', phone: '3109998877', department: 'Antioquia', city: 'Medellín', address: 'Calle 1' };
const place = (items, opts = {}, c = cust) => as('anon', async () => (await q('select public.place_order($1,$2,$3,$4) r', ['cafe-aurora', JSON.stringify(items), c, { terms: true, ...opts }])).rows[0].r);
const items1 = [{ productId: 'p1', variantId: 'v11', qty: 2, price: 1 }, { productId: 'p4', qty: 1 }];
const exp = priceCart(state, toLines(items1), { department: 'Antioquia' });
const o1 = await place(items1, { pay: 'contraentrega' });
ok(Number(o1.total) === exp.total, `pedido: el servidor cobra ${o1.total} = lo que muestra la tienda ${exp.total} (ignora el precio "1" que mandó el navegador)`);
ok(o1.number === 1001, 'número de pedido sigue al último pedido guardado (#1001 en tienda sin pedidos)');
const stk = (await q(`select stock from inventory where shop_id=$1 and product_id='p1' and variant_id='v11'`, [sid])).rows[0].stock;
ok(stk === state.products[0].variants[0].stock - 2, 'descuenta el stock de la variante');
ok((await as(A, () => q(`select count(*)::int n from records where kind='orders'`))).rows[0].n === 1, 'el dueño ve el pedido');
ok(/Solo quedan 0/.test(await err(() => place([{ productId: 'p1', variantId: 'v13', qty: 1 }]))), 'no deja comprar una variante agotada');
ok(/Elige una opción/.test(await err(() => place([{ productId: 'p1', qty: 1 }]))), 'producto con variantes exige elegir opción');
ok(/Cantidad/.test(await err(() => place([{ productId: 'p4', qty: -5 }]))), 'rechaza cantidades negativas');
ok(/no está disponible/.test(await err(() => place([{ productId: 'nada', qty: 1 }]))), 'rechaza productos inventados');
ok(/contra entrega en Amazonas/.test(await err(() => place([{ productId: 'p4', qty: 1 }], { pay: 'contraentrega' }, { ...cust, email: 'b@x.co', phone: '3001110000', department: 'Amazonas' }))), 'contra entrega bloqueada en Amazonas');
ok(/venció/.test(await err(() => place([{ productId: 'p4', qty: 1 }], { code: 'VIEJO' }, { ...cust, email: 'c@x.co', phone: '3001110001' }))), 'código vencido rechazado');
const o2 = await place([{ productId: 'p4', qty: 2 }], { code: 'unavez' }, { ...cust, email: 'd@x.co', phone: '3001110002' });
ok(Number(o2.discount) > 0, 'código de 1 uso aplica la primera vez');
ok(/ya se usó/.test(await err(() => place([{ productId: 'p4', qty: 2 }], { code: 'UNAVEZ' }, { ...cust, email: 'e@x.co', phone: '3001110003' }))), 'código de 1 uso rechazado la segunda vez');
ok(/personal de otra persona/.test(await err(() => place([{ productId: 'p4', qty: 1 }], { code: 'SOLOLAURA' }, { ...cust, email: 'f@x.co', phone: '3001110004' }))), 'código personal: otra persona no lo puede usar');
const o3 = await place([{ productId: 'p4', qty: 1 }], { code: 'SOLOLAURA' }, { ...cust, name: 'Laura', email: 'laura@x.co', phone: '300 123 4567' });
ok(Number(o3.discount) > 0, 'código personal: la dueña del código sí lo usa');
const spam = { ...cust, email: 'spam@x.co', phone: '3005550000' };
await place([{ productId: 'p4', qty: 1 }], {}, spam); await place([{ productId: 'p4', qty: 1 }], {}, spam); await place([{ productId: 'p4', qty: 1 }], {}, spam);
ok(/espera unos minutos/.test(await err(() => place([{ productId: 'p4', qty: 1 }], {}, spam))), 'anti-abuso: máximo 3 pedidos por persona cada 10 minutos');
ok(/nombre/.test(await err(() => place([{ productId: 'p4', qty: 1 }], {}, { ...cust, name: '' }))), 'exige nombre');
const qt = (await as('anon', () => q('select public.quote_cart($1,$2,$3) r', ['cafe-aurora', JSON.stringify([{ productId: 'p2', qty: 3 }]), { department: 'Antioquia', code: 'BIENVENIDA10' }]))).rows[0].r;
ok(qt.total === priceCart(state, toLines([{ productId: 'p2', qty: 3 }]), { department: 'Antioquia', code: 'BIENVENIDA10' }).total && !('code' in qt), 'cotización en vivo = tienda, sin revelar datos del código');
ok(Array.isArray(qt.codes) && qt.codes.every(c => typeof c === 'string') && !/contactKey|"limit"|"uses"/.test(JSON.stringify(qt)), 'la cotización pública solo trae los nombres de los códigos (sin límite, usos ni dueño)');

const dupQ = (await as('anon', () => q('select public.quote_cart($1,$2,$3) r', ['cafe-aurora', JSON.stringify([{ productId: 'p2', qty: 3 }]), { department: 'Antioquia', code: 'BIENVENIDA10, bienvenida10 ,Bienvenida10', codes: ['BIENVENIDA10 '] }]))).rows[0].r;
ok(dupQ.total === qt.total && dupQ.codes.length === 1, 'el mismo código escrito varias veces cuenta una sola vez en el servidor');
const longQ = (await as('anon', () => q('select public.quote_cart($1,$2,$3) r', ['cafe-aurora', JSON.stringify([{ productId: 'p2', qty: 3 }]), { department: 'Antioquia', code: 'X'.repeat(40) + '1,' + 'X'.repeat(40) + '2' }]))).rows[0].r;
ok(Object.keys(longQ.codeErrors || {}).length === 1, 'textos de más de 40 letras se recortan antes de quitar repetidos (igual que la tienda)');

// ---------- 3b) Seguimiento del pedido ----------
const st1 = (tok, num = o1.number) => as('anon', async () => (await q('select public.order_status($1,$2,$3) r', ['cafe-aurora', num, tok])).rows[0].r);
const look = (num, c) => as('anon', async () => (await q('select public.order_lookup($1,$2,$3) r', ['cafe-aurora', num, c])).rows[0].r);
ok(typeof o1.token === 'string' && o1.token.length >= 20, 'place_order devuelve el token privado del pedido');
const s1 = await st1(o1.token);
ok(s1?.number === o1.number && s1.fulfillment === 'sin preparar' && s1.items.length === 2 && s1.name === 'Ana Gómez', 'order_status con token muestra el pedido');
ok(!('cost' in s1) && !('notes' in s1) && !('utm' in s1) && !('customer' in s1) && !('tags' in s1), 'order_status no muestra datos internos');
ok((await st1('x'.repeat(24))) === null && (await st1(o1.token.slice(0, 10))) === null, 'token equivocado o corto: nada');
ok((await st1(o1.token, o2.number)) === null, 'token de otro pedido: nada');
ok((await look(o1.number, 'ANA@x.co'))?.token === o1.token, 'buscar pedido por número + correo');
ok((await look(o1.number, '+57 310 999 8877'))?.token === o1.token, 'buscar pedido por número + celular con otro formato');
ok((await look(o1.number, 'otra@x.co')) === null && (await look(o1.number, '3000000000')) === null, 'otro correo o celular: no lo encuentra');
await as(A, () => q(`update records set data = jsonb_set(jsonb_set(data, '{fulfillment}', '"enviado"'), '{tracking}', '"G123"') where kind='orders' and id=$1`, [o1.id]));
ok((await st1(o1.token)).tracking === 'G123', 'cuando el dueño despacha, el cliente ve la guía');

// ---------- 3c) Cuentas de cliente (my_orders) ----------
const CA = '33333333-3333-3333-3333-333333333333', CB = '44444444-4444-4444-4444-444444444444', CC = '55555555-5555-5555-5555-555555555555';
await db.exec(`insert into auth.users values ('${CA}', 'Ana@X.co', now(), '{"name":"Ana"}'), ('${CB}', 'laura@x.co', null, '{}'), ('${CC}', 'nadie@x.co', now(), '{}')`);
const mo = (who, slug = 'cafe-aurora') => as(who, async () => (await q('select public.my_orders($1) r', [slug])).rows[0].r);
ok(!!(await err(() => mo('anon'))), 'cuentas: sin sesión no se puede pedir la lista de pedidos');
const ma = await mo(CA);
const anaN = (await q(`select count(*)::int n from records where kind='orders' and lower(data->'customer'->>'email')='ana@x.co'`)).rows[0].n;
ok(ma?.email === 'ana@x.co' && ma.orders.length === anaN && anaN >= 1 && ma.orders.some(o => o.number === o1.number && o.token === o1.token), `cuentas: Ana (correo confirmado) ve sus ${anaN} pedidos con su enlace`);
ok(ma.orders.every(o => !('cost' in o) && !('notes' in o) && !('customer' in o) && !('utm' in o)) && !ma.orders.some(o => o.number === o2.number), 'cuentas: sin datos internos y sin pedidos de otros correos');
ok(ma.profile?.phone === cust.phone && ma.profile.city === cust.city && ma.name === 'Ana Gómez', 'cuentas: el perfil sale de sus propios pedidos (no del CRM)');
ok(ma.orders.find(o => o.number === o1.number).tracking === 'G123', 'cuentas: ve el estado y la guía del envío');
ok((await mo(CB)) === null, 'cuentas: correo sin confirmar no ve nada (aunque tenga pedidos con ese correo)');
const mn = await mo(CC);
ok(mn?.orders?.length === 0, 'cuentas: correo confirmado sin compras ve la lista vacía');
ok((await mo(CA, 'no-existe')) === null, 'cuentas: tienda inexistente, nada');

// ---------- 4) Juegos ----------
const g = state.games.find(x => x.active && x.prizes.some(p => p.kind === 'porcentaje'));
const pz = g.prizes.find(p => p.kind === 'porcentaje');
// El premio lo elige el servidor: para que la prueba sea fija, solo el premio pz tiene peso.
await as(A, () => q(`update shop_admin set data = jsonb_set(data, '{games}', (select jsonb_agg(case when x->>'id' = $1 then jsonb_set(x, '{prizes}', (select jsonb_agg(jsonb_set(p, '{weight}', to_jsonb(case when p->>'id' = $2 then 100 else 0 end))) from jsonb_array_elements(x->'prizes') p)) else x end) from jsonb_array_elements(data->'games') x)) where shop_id = $3`, [g.id, pz.id, sid]));
const play = (c = null) => as('anon', async () => (await q('select public.play_game($1,$2,$3) r', ['cafe-aurora', g.id, c])).rows[0].r);
const claimT = (t, c) => as('anon', async () => (await q('select public.claim_prize($1,$2,$3,$4) r', ['cafe-aurora', g.id, t, c])).rows[0].r);
ok(/datos para jugar/.test(await err(() => play())), 'sin datos no hay jugada en ningún juego (no hay tiquetes anónimos para sortear muchas veces)');
const w1 = await play({ phone: '3201112233', name: 'Pedro', marketing: true });
ok(/^GANA-[A-Z0-9]{5}$/.test(w1.code) && w1.prize === pz.id, 'el servidor emite el código del premio que él eligió: ' + w1.code);
const w2 = await play({ phone: '320 111 2233' });
ok(w2.code === w1.code && w2.again, 'la misma persona no puede sacar otro premio (recibe el mismo código)');
ok(/ya no es válido/.test(await err(() => claimT('gp_inventado', { phone: '3209990000' }))), 'tiquete inventado rechazado');
const l1 = await play({ name: 'Luz', email: 'luz@x.co', phone: '3205550001', marketing: true });
ok(/^GANA-/.test(l1.code) && l1.prize === pz.id && !l1.ticket, 'con datos antes de girar: premio y código de una vez');
ok((await play({ email: 'LUZ@x.co', phone: '3205550002' })).code === l1.code, 'mismo correo con otro celular: mismo premio');
ok((await play({ email: 'otra@x.co', phone: '320 555 0001' })).code === l1.code, 'mismo celular con otro correo: mismo premio');
ok(/WhatsApp/.test(await err(() => play({ email: 'malo', phone: '12' }))), 'sin celular ni correo válidos no juega');
const setAsk = v => as(A, () => q(`update shop_admin set data = jsonb_set(data, '{games}', (select jsonb_agg(case when x->>'id' = $1 then jsonb_set(x, '{ask}', to_jsonb($2::text)) else x end) from jsonb_array_elements(data->'games') x)) where shop_id = $3`, [g.id, v, sid]));
await setAsk('antes');
ok(/datos para jugar/.test(await err(() => play())), 'ruleta con datos antes: sin datos no hay jugada');
ok(/celular \(10 dígitos\) y tu correo/.test(await err(() => play({ email: 'solo@x.co' }))), 'ruleta con datos antes: el servidor exige celular y correo');
await setAsk('despues');
const playIp = ip => as('anon', async () => { await q(`select set_config('request.headers', $1, false)`, [JSON.stringify({ 'x-forwarded-for': ip })]); try { return await err(() => q('select public.play_game($1,$2,$3) r', ['cafe-aurora', g.id, null])); } finally { await q(`select set_config('request.headers', '', false)`); } });
ok((await Promise.all(['190.1.2.3', '181.9.9.9', '1.1.1.1'].map(playIp))).every(m => /datos para jugar/.test(m || '')), 'cambiar o falsear la conexión no da tiquetes sin datos');
ok((await as('anon', () => q('select count(*) from game_plays').then(() => 'leyó', () => 'bloqueado'))) === 'bloqueado', 'el público no puede ver las jugadas');
ok((await as('anon', () => q(`select public.nx_settle_play($1, '{}'::jsonb, 'x', '', '', '{}'::jsonb)`, [sid]).then(() => 'corrió', () => 'bloqueado'))) === 'bloqueado', 'el público no puede cobrar jugadas por dentro');
ok((await as(A, () => q('select count(*)::int n from game_plays where claimed_at is not null'))).rows[0].n === 2, 'el dueño ve las jugadas cobradas');
ok(/personal de otra persona/.test(await err(() => place([{ productId: 'p4', qty: 1 }], { code: w1.code }, { ...cust, email: 'g@x.co', phone: '3001110005' }))), 'el código del premio es personal');
const o4 = await place([{ productId: 'p4', qty: 1 }], { code: w1.code }, { ...cust, email: 'pedro@x.co', phone: '3201112233' });
ok(Number(o4.discount) > 0, 'el ganador usa su código');
ok(/ya se usó/.test(await err(() => place([{ productId: 'p4', qty: 1 }], { code: w1.code }, { ...cust, email: 'pedro2@x.co', phone: '3201112233' }))), 'y solo una vez');
ok((await as(A, () => q(`select count(*)::int n from records where kind='inbox' and data->>'type'='juego'`))).rows[0].n === 2, 'los leads del juego llegan a la bandeja del dueño');
ok(await as('anon', async () => (await q('select public.submit_inbox($1,$2,$3) r', ['cafe-aurora', 'resena', { productId: 'p1', name: 'Ana', stars: 5, text: 'Delicioso' }])).rows[0].r), 'reseña enviada a la bandeja');
ok(/no válido/.test(await err(() => as('anon', () => q('select public.submit_inbox($1,$2,$3)', ['cafe-aurora', 'hack', {}])))), 'tipo de bandeja inventado rechazado');

// ---------- 4c) Límite de una promoción automática: lo cuenta el servidor ----------
await as(A, () => q(`update shop_admin set data = jsonb_set(data, '{discounts}', data->'discounts' || $1::jsonb) where shop_id = $2`, [JSON.stringify([{ id: 'dlim', auto: true, title: 'Solo 1', type: 'fijo', value: 50000, scope: 'todo', uses: 0, limit: 1, active: true }]), sid]));
const al1 = await place([{ productId: 'p4', qty: 1 }], {}, { ...cust, email: 'lim1@x.co', phone: '3207770001' });
const al1row = (await as(A, () => q(`select data from records where kind='orders' and data->>'number' = $1`, [String(al1.number)]))).rows[0].data;
ok(al1row.autoId === 'dlim', 'la primera compra recibe la promoción automática con límite 1');
const al2 = await place([{ productId: 'p4', qty: 1 }], {}, { ...cust, email: 'lim2@x.co', phone: '3207770002' });
const al2row = (await as(A, () => q(`select data from records where kind='orders' and data->>'number' = $1`, [String(al2.number)]))).rows[0].data;
ok(al2row.autoId !== 'dlim', 'la segunda ya no la recibe aunque el panel no haya contado el uso (contador del servidor)');
ok((await as(A, () => q(`select uses from codes where code = 'AUTO:dlim'`))).rows[0]?.uses === 1, 'el servidor lleva la cuenta de usos de la promoción');

// ---------- 5) Concurrencia de guardado ----------
const v0 = (await as(A, () => q('select version from shop_admin'))).rows[0].version;
const u1 = await as(A, () => q('update shop_admin set data = data, version = version + 1 where shop_id = $1 and version = $2 returning version', [sid, v0]));
const u2 = await as(A, () => q('update shop_admin set data = data, version = version + 1 where shop_id = $1 and version = $2 returning version', [sid, v0]));
ok(u1.rows.length === 1 && u2.rows.length === 0, 'dos pestañas: la segunda que guarda con versión vieja no pisa a la primera');

// ---------- 6) Respaldo diario ----------
await q(`insert into shop_secrets (shop_id, name, value) values ($1, 'brevo_key', 'xkeysib-secreta') on conflict do nothing`, [sid]).catch(() => {});
const nb = (await q('select public.nx_backup(14) n')).rows[0].n;
const bk = (await q('select * from shop_backups where shop_id = $1 order by id desc limit 1', [sid])).rows[0];
ok(nb >= 1 && bk && bk.admin && bk.counts.orders > 0 && bk.records.length >= bk.counts.orders, 'el respaldo guarda el panel y todos los pedidos de la tienda');
ok(!JSON.stringify(bk).includes('xkeysib-secreta'), 'el respaldo NO copia las claves secretas');
await q(`update shop_backups set taken_at = now() - interval '20 days' where id = $1`, [bk.id]);
await q('select public.nx_backup(14)');
ok(!(await q('select 1 from shop_backups where id = $1', [bk.id])).rows.length, 'los respaldos de más de 14 días se borran solos');
const anonBk = await as('anon', () => q('select count(*) from shop_backups')).then(() => 'leyó', e => 'bloqueado');
const ownBk = await as(A, () => q('select count(*) from shop_backups')).then(() => 'leyó', e => 'bloqueado');
const anonRun = await as('anon', () => q('select public.nx_backup(14)')).then(() => 'corrió', e => 'bloqueado');
ok(anonBk === 'bloqueado' && ownBk === 'bloqueado' && anonRun === 'bloqueado', 'ni visitantes ni dueños pueden leer los respaldos ni correr la copia');

// ---------- 7) Aviso al celular por la página de contacto (pg_net simulado) ----------
await q('create schema if not exists net'); await q('create table net.salida (body jsonb)'); await q('grant usage on schema net to public');
await q(`create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql security definer as $$ insert into net.salida values (body) returning 1::bigint $$`);
await q('create trigger nx_notify after insert on public.records for each row execute function public.nx_notify()');
await q(`update shop_admin set data = jsonb_set(data, '{settings,notify}', '{"enabled":true,"ntfyTopic":"tema-de-prueba-1234567"}') where shop_id = $1`, [sid]);
const slugC = (await q('select slug from shops where id = $1', [sid])).rows[0].slug;
const inbox = d => as('anon', () => q('select public.submit_inbox($1, $2, $3)', [slugC, 'contacto', JSON.stringify(d)]));
await inbox({ name: 'Ana Gómez', phone: '3104445566', message: 'Hola, ¿hacen envíos? Mi número es 310 444 5566', source: 'Página de contacto' });
await inbox({ email: 'x@y.co', message: 'Se suscribió', source: 'Boletín' });
const sal = (await q('select body from net.salida')).rows.map(r => r.body);
ok(sal.length === 1 && /Mensaje de un cliente$/.test(sal[0].title) && /panel/.test(sal[0].message) && !/Ana|310/.test(JSON.stringify(sal)), 'el mensaje de contacto avisa al celular del dueño, sin datos del cliente (el boletín no)');
ok(!/310|5566|Gómez|envíos/.test(JSON.stringify(sal)), 'el aviso no lleva apellido, celular ni el texto del cliente');

console.log(`\n${fails ? fails + ' FALLAS' : 'BASE DE DATOS OK'}`);
process.exit(fails ? 1 : 0);
