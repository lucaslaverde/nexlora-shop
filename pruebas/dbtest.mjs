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
  create schema auth; create table auth.users (id uuid primary key);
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

// ---------- 4) Juegos ----------
const g = state.games.find(x => x.active && x.prizes.some(p => p.kind === 'porcentaje'));
const pz = g.prizes.find(p => p.kind === 'porcentaje');
const claim = (c, prize = pz.id) => as('anon', async () => (await q('select public.claim_prize($1,$2,$3,$4) r', ['cafe-aurora', g.id, prize, c])).rows[0].r);
const w1 = await claim({ phone: '3201112233', name: 'Pedro', marketing: true });
ok(/^GANA-[A-Z0-9]{5}$/.test(w1.code), 'el servidor emite el código del premio: ' + w1.code);
const w2 = await claim({ phone: '320 111 2233' });
ok(w2.code === w1.code && w2.again, 'la misma persona no puede sacar otro premio (recibe el mismo código)');
ok(/personal de otra persona/.test(await err(() => place([{ productId: 'p4', qty: 1 }], { code: w1.code }, { ...cust, email: 'g@x.co', phone: '3001110005' }))), 'el código del premio es personal');
const o4 = await place([{ productId: 'p4', qty: 1 }], { code: w1.code }, { ...cust, email: 'pedro@x.co', phone: '3201112233' });
ok(Number(o4.discount) > 0, 'el ganador usa su código');
ok(/ya se usó/.test(await err(() => place([{ productId: 'p4', qty: 1 }], { code: w1.code }, { ...cust, email: 'pedro2@x.co', phone: '3201112233' }))), 'y solo una vez');
ok(/no válido/.test(await err(() => claim({ phone: '3209990000' }, 'inventado'))), 'premio inventado rechazado');
ok((await as(A, () => q(`select count(*)::int n from records where kind='inbox' and data->>'type'='juego'`))).rows[0].n === 1, 'el lead del juego llega a la bandeja del dueño');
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

// ---------- 7) Seguridad: intentos con códigos, PQR, tiendas e IA ----------
const ip = v => q(`select set_config('request.headers', $1, false)`, [JSON.stringify({ 'x-forwarded-for': v + ', 10.0.0.1' })]);
const items3 = JSON.stringify([{ productId: 'p2', qty: 3 }]);
const quote = code => as('anon', () => q('select public.quote_cart($1,$2,$3) r', ['cafe-aurora', items3, { department: 'Antioquia', code }])).then(r => r.rows[0].r);
await ip('1.2.3.4');
for (let i = 0; i < 8; i++) await quote('NOEXISTE' + i);
const blockedGood = await quote('BIENVENIDA10');
ok(blockedGood.codeError && /muchos códigos/.test(blockedGood.codeError) && blockedGood.total > 0, 'tras 8 códigos inventados, esa conexión queda en pausa (el carrito sigue funcionando sin código)');
await ip('5.6.7.8');
ok(!(await quote('BIENVENIDA10')).codeError, 'otra conexión sigue usando códigos buenos');
await ip('9.9.9.9');
for (let i = 0; i < 10; i++) await quote('BIENVENIDA10');
ok(!(await quote('BIENVENIDA10')).codeError, 'los códigos buenos nunca cuentan como intentos');
const po = await as('anon', () => q('select public.place_order($1,$2,$3,$4) r', ['cafe-aurora', items3, { name: 'Pruebas Uno', email: 'p1@x.co', phone: '3001112233', department: 'Antioquia', city: 'Medellín', address: 'Calle 1 # 2-3' }, { code: 'INVENTADO', method: 'estandar', pay: 'transferencia', terms: true }])).then(r => r.rows[0].r);
ok(po?.error === 'Código no válido', 'un pedido con código inventado se rechaza y el intento queda anotado');
ok((await q(`select count(*)::int n from code_tries where shop_id = $1`, [sid])).rows[0].n === 9, 'solo se anotan los códigos que no existen');
ok(!(await q(`select who from code_tries limit 1`)).rows[0].who.includes('1.2.3.4'), 'la IP no se guarda en claro');
const triesAnon = await as('anon', () => q('select count(*) from code_tries')).then(() => 'leyó', () => 'bloqueado');
const tryAnon = await as('anon', () => q(`select public.nx_code_try($1, 'X', '{"codeError":"Código no válido"}')`, [sid])).then(() => 'corrió', () => 'bloqueado');
ok(triesAnon === 'bloqueado' && tryAnon === 'bloqueado', 'nadie de afuera ve ni manipula los intentos');

const pqr = (data) => as('anon', () => q('select public.submit_pqr($1,$2) r', ['cafe-aurora', JSON.stringify({ kind: 'peticion', name: 'Cliente Prueba', message: 'Necesito información de mi pedido por favor', consent: true, ...data })])).then(r => r.rows[0].r);
const pqrBefore = (await q(`select count(*)::int n from records where kind = 'inbox' and data->>'type' = 'pqr'`)).rows[0].n;
const fast = await pqr({ email: 'rapido@x.co', ms: 800 });
ok(fast.radicado === 'PQR-0' && (await q(`select count(*)::int n from records where kind = 'inbox' and data->>'type' = 'pqr'`)).rows[0].n === pqrBefore, 'PQR enviada en menos de 3 segundos (robot): se responde normal pero no se guarda');
await ip('7.7.7.7');
for (let i = 0; i < 5; i++) await pqr({ email: `persona${i}@x.co`, ms: 9000 });
ok(/esta conexión/.test(await err(() => pqr({ email: 'persona9@x.co', ms: 9000 })) || ''), 'PQR: máximo 5 cada 10 minutos desde la misma conexión aunque cambien el correo');
const pqrRow = (await q(`select data from records where kind = 'inbox' and data->>'type' = 'pqr' order by created_at desc limit 1`)).rows[0].data;
ok(!JSON.stringify(pqrRow).includes('7.7.7.7') && !!pqrRow.iph, 'la PQR guarda una huella de la conexión, no la IP');

ok(/dirección de la tienda/.test(await err(() => as(B, () => q('select public.create_shop($1,$2,$3,$4,$5)', ['Mi Tienda!', 'X', '{}', '{}', '[]']))) || ''), 'dirección de tienda con símbolos rechazada');
ok(/reservada/.test(await err(() => as(B, () => q('select public.create_shop($1,$2,$3,$4,$5)', ['admin', 'X', '{}', '{}', '[]']))) || ''), 'direcciones reservadas (admin, panel…) rechazadas');
for (let i = 1; i <= 5; i++) await as(B, () => q('select public.create_shop($1,$2,$3,$4,$5)', ['tienda-b' + i, 'B' + i, '{}', '{}', '[]']));
ok(/máximo de tiendas/.test(await err(() => as(B, () => q('select public.create_shop($1,$2,$3,$4,$5)', ['tienda-b6', 'B6', '{}', '{}', '[]']))) || ''), 'máximo 5 tiendas por cuenta');
ok(/dueño/.test(await err(() => as(A, () => q('update shops set owner_id = $1 where id = $2', [B, sid]))) || ''), 'no se puede pasar una tienda a otra cuenta desde el navegador');

ok(/Sin permiso/.test(await err(() => as(B, () => q('select public.ai_begin($1)', [sid]))) || ''), 'IA: otra cuenta no puede usar la IA de esta tienda');
ok((await as(A, () => q('select public.ai_begin($1) r', [sid]))).rows[0].r.why === 'sin_clave', 'IA: sin clave guardada avisa sin_clave');
ok(/sk-ant-/.test(await err(() => as(A, () => q(`select public.set_shop_secret($1, 'anthropic_key', 'hola')`, [sid]))) || ''), 'IA: una clave que no es de Claude se rechaza');
await as(A, () => q(`select public.set_shop_secret($1, 'anthropic_key', 'sk-ant-api03-prueba-local-1234')`, [sid]));
const st = (await as(A, () => q('select public.shop_secret_status($1) r', [sid]))).rows[0].r;
ok(st.anthropic_key?.set && st.anthropic_key.hint === '…1234' && !JSON.stringify(st).includes('prueba-local'), 'IA: el panel ve que hay clave (últimos 4) pero nunca la clave');
ok((await as(A, () => q('select public.ai_begin($1) r', [sid]))).rows[0].r.ok === true, 'IA: el dueño con clave puede usarla');
const keyOwner = await as(A, () => q('select public.ai_key($1)', [sid])).then(() => 'leyó', () => 'bloqueado');
const keyAnon = await as('anon', () => q('select public.ai_key($1)', [sid])).then(() => 'leyó', () => 'bloqueado');
ok(keyOwner === 'bloqueado' && keyAnon === 'bloqueado', 'IA: ni el dueño desde el navegador ni visitantes pueden leer la clave');
ok((await q('select public.ai_key($1) k', [sid])).rows[0].k === 'sk-ant-api03-prueba-local-1234', 'IA: el servidor (llave de servicio) sí la lee');
await q(`insert into ai_usage (shop_id) select $1 from generate_series(1, 29)`, [sid]);
ok((await as(A, () => q('select public.ai_begin($1) r', [sid]))).rows[0].r.why === 'tope_hora', 'IA: tope de 30 usos por hora');
ok(!JSON.stringify((await q('select public.nx_backup(14)'), (await q('select * from shop_backups where shop_id = $1 order by id desc limit 1', [sid])).rows[0])).includes('prueba-local'), 'IA: el respaldo no copia la clave de Claude');

await q('alter table auth.users add column if not exists email text');
await q(`update auth.users set email = 'a@x.co' where id = $1`, [A]);
const C = '33333333-3333-3333-3333-333333333333';
await q(`insert into auth.users (id, email) values ($1, 'c@x.co')`, [C]);
await q(`insert into nx_allowed_owners (email) values ('a@x.co')`);
ok(/no tiene permiso/.test(await err(() => as(C, () => q('select public.create_shop($1,$2,$3,$4,$5)', ['tienda-c0', 'B0', '{}', '{}', '[]']))) || '') && !(await err(() => as(A, () => q('select public.create_shop($1,$2,$3,$4,$5)', ['segunda-a', 'A2', '{}', '{}', '[]'])))), 'con lista de dueños permitidos, solo esas cuentas crean tiendas');

console.log(`\n${fails ? fails + ' FALLAS' : 'BASE DE DATOS OK'}`);
process.exit(fails ? 1 : 0);
