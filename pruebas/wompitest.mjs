// Prueba los pagos con Wompi en un Postgres real (PGlite): firma de integridad, eventos firmados,
// permisos y lo que ve el cliente. Uso: node pruebas/wompitest.mjs <carpeta del repo>
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const ROOT = process.argv[2] || '.';
const seed = await import(pathToFileURL(ROOT + '/src/seed.js'));

let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const sha = t => createHash('sha256').update(t, 'utf8').digest('hex');
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
`);
const SQL = readFileSync(ROOT + '/supabase/schema.sql', 'utf8');
await db.exec(SQL); await db.exec(SQL); ok(true, 'el esquema se puede correr dos veces sin error');

const A = '11111111-1111-1111-1111-111111111111';
await db.exec(`insert into auth.users values ('${A}')`);
const as = async (who, fn) => {
  const role = who === 'anon' ? 'anon' : who === 'service' ? 'service_role' : 'authenticated';
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${who === 'anon' || who === 'service' ? '' : who}', false); set role ${role};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
};
const q = (sql, p = []) => db.query(sql, p);
const err = async fn => { try { await fn(); return null; } catch (e) { return e.message; } };

// ---------- Datos de Wompi (de su documentación) ----------
ok((await q(`select encode(sha256(convert_to('sk8-438k4-xmxm392-sn2m2490000COPprod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6', 'UTF8')), 'hex') h`)).rows[0].h
  === '37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5', 'la firma de integridad da lo mismo que el ejemplo de Wompi');
// (El hash impreso en el ejemplo de eventos de Wompi no corresponde a su propia cadena; abajo se prueba la cadena.)

// ---------- Tienda ----------
const state = { products: structuredClone(seed.seedProducts), collections: structuredClone(seed.seedCollections), discounts: [], settings: structuredClone(seed.seedSettings), customers: [], orders: [] };
const p = state.products.find(x => x.status === 'activo' && !x.variants?.length);
const inv = [{ productId: p.id, variantId: '', stock: 50 }];
const sid = await as(A, async () => (await q('select public.create_shop($1,$2,$3,$4,$5) id', ['tienda-w', 'Tienda W', state, { settings: state.settings, products: state.products }, JSON.stringify(inv)])).rows[0].id);
ok(!!sid, 'tienda creada');
const cust = { name: 'Laura Gómez', email: 'laura@x.co', phone: '3001234567', department: 'Antioquia', city: 'Medellín', address: 'Calle 1' };
const place = (opts = {}) => as('anon', async () => (await q('select public.place_order($1,$2,$3,$4) r', ['tienda-w', JSON.stringify([{ productId: p.id, qty: 1 }]), cust, { terms: true, ...opts }])).rows[0].r);
const checkout = (n, t) => as('anon', async () => (await q('select public.wompi_checkout($1,$2,$3) r', ['tienda-w', n, t])).rows[0].r);
const status = (n, t) => as('anon', async () => (await q('select public.order_status($1,$2,$3) r', ['tienda-w', n, t])).rows[0].r);
const event = (body, slug = 'tienda-w') => as('service', async () => (await q('select public.wompi_event($1,$2) r', [slug, body])).rows[0].r);

ok(/no está disponible/.test(await err(() => place({ pay: 'wompi' })) || ''), 'sin configurar, no deja pedir con Wompi');

// ---------- Configuración ----------
const INT = 'test_integrity_AbC123xyz', EV = 'test_events_QwE987poi';
const secret = (name, v) => as(A, () => q('select public.set_shop_secret($1,$2,$3)', [sid, name, v]));
ok(/integridad/.test(await err(() => secret('wompi_integrity', 'prv_test_xxx')) || ''), 'rechaza una llave privada pegada donde va el secreto de integridad');
ok(/eventos/.test(await err(() => secret('wompi_events', INT)) || ''), 'rechaza el secreto de integridad pegado donde va el de eventos');
ok(!!(await err(() => as('anon', () => q('select public.set_shop_secret($1,$2,$3)', [sid, 'wompi_events', EV])))), 'un visitante no puede guardar secretos');
await secret('wompi_integrity', INT); await secret('wompi_events', EV);
const st1 = await as(A, async () => (await q('select public.shop_secret_status($1) r', [sid])).rows[0].r);
ok(st1.wompi_integrity?.set && st1.wompi_events?.set && st1.wompi_events.hint === '…7poi', 'el dueño ve que están guardados, sin ver el valor');
const setWompi = w => q(`update shop_admin set data = jsonb_set(data, '{settings,payments}', $2::jsonb) where shop_id = $1`, [sid, JSON.stringify({ wompi: w })]);
await setWompi({ enabled: true, publicKey: 'pub_prod_abc' });
ok(/no está disponible/.test(await err(() => place({ pay: 'wompi' })) || ''), 'llave pública de producción con secreto de pruebas: no cobra (ambientes cruzados)');
await setWompi({ enabled: true, publicKey: 'pub_test_abc' });

// ---------- Pedido y firma ----------
const o = await place({ pay: 'wompi' });
ok(o?.number > 0, 'pedido con Wompi creado #' + o.number);
const w = await checkout(o.number, o.token);
const cents = Math.round(o.total * 100);
ok(w.amountInCents === cents && w.currency === 'COP' && w.publicKey === 'pub_test_abc', 'el monto sale del pedido (en centavos)');
ok(w.signature === sha(w.reference + cents + 'COP' + INT), 'la firma es SHA-256 de referencia + monto + moneda + secreto');
ok(w.reference.startsWith((await q(`select id from records where kind = 'orders' and (data->>'number')::int = $1`, [o.number])).rows[0].id + '-'), 'la referencia empieza por el id del pedido');
ok(!JSON.stringify(w).includes(INT), 'el secreto nunca sale al navegador');
await new Promise(r => setTimeout(r, 5));
ok((await checkout(o.number, o.token)).reference !== w.reference, 'cada intento tiene su propia referencia');
ok(/no encontrado/.test(await err(() => checkout(o.number, 'x'.repeat(24))) || ''), 'con un token equivocado no firma nada');
const t = await place({ pay: 'transferencia' });
ok(/no se paga en línea/.test(await err(() => checkout(t.number, t.token)) || ''), 'un pedido por transferencia no se manda a Wompi');

// ---------- Permisos ----------
ok(!!(await err(() => as('anon', () => q('select public.wompi_event($1,$2)', ['tienda-w', {}])))), 'un visitante no puede llamar wompi_event');
ok(!!(await err(() => as('anon', () => q('select * from payments')))), 'un visitante no puede leer los pagos');
ok(!!(await err(() => as(A, () => q('select * from payments')))), 'ni con sesión se leen los pagos directo');

// ---------- Eventos ----------
let ts = 1765700000;
const tx = (status, extra = {}) => ({ id: '15113-' + status + '-' + (extra.n || 1), amount_in_cents: cents, reference: w.reference, currency: 'COP', payment_method_type: 'CARD', status, ...extra });
const evt = (transaction, { env = 'test', secret = EV, props = ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'] } = {}) => {
  ts++;
  const raw = props.map(k => k.split('.').reduce((a, b) => a?.[b], { transaction })).join('') + ts + secret;
  return { event: 'transaction.updated', data: { transaction }, environment: env, signature: { properties: props, checksum: sha(raw).toUpperCase() }, timestamp: ts, sent_at: new Date().toISOString() };
};
const inbox = async () => (await q(`select data from records where shop_id = $1 and kind = 'inbox' and data->>'type' = 'pago' order by created_at`, [sid])).rows.map(r => r.data);

const forged = evt(tx('APPROVED'), { secret: 'test_events_otro' });
ok((await event(forged)).why === 'firma', 'un evento firmado con otro secreto se rechaza');
const tampered = evt(tx('DECLINED')); tampered.data.transaction.status = 'APPROVED';
ok((await event(tampered)).why === 'firma', 'si cambian el estado después de firmar, se rechaza');
ok((await event(evt(tx('APPROVED'), { env: 'prod' }))).why === 'ambiente', 'un evento de producción no entra a una tienda en pruebas');
ok((await event(evt(tx('APPROVED')), 'otra-tienda')).ok === false, 'tienda que no existe');
ok((await inbox()).length === 0 && (await status(o.number, o.token)).payment === 'pendiente', 'nada de lo anterior marcó el pedido como pagado');

const d = await event(evt(tx('DECLINED', { n: 1 })));
ok(d.ok && d.status === 'DECLINED', 'pago rechazado registrado');
let s1 = await status(o.number, o.token);
ok(s1.payment === 'pendiente' && s1.wompi?.status === 'DECLINED', 'el cliente ve que su pago fue rechazado y el pedido sigue pendiente');
ok((await inbox()).length === 0, 'un rechazo no molesta al panel');

const short = await event(evt(tx('APPROVED', { n: 9, amount_in_cents: cents - 100000 })));
ok(short.ok && (await status(o.number, o.token)).payment === 'pendiente', 'un pago aprobado por MENOS del total no marca el pedido como pagado');

const approved = evt(tx('APPROVED', { n: 2 }));
ok((await event(approved)).status === 'APPROVED', 'pago aprobado');
s1 = await status(o.number, o.token);
ok(s1.payment === 'pagado' && s1.wompi.status === 'APPROVED' && s1.wompi.test === true, 'el cliente ya ve su pedido pagado (aunque el panel esté cerrado)');
await event(approved); await event(approved);
const ib = await inbox();
ok(ib.length === 2 && ib.filter(x => x.txId === '15113-APPROVED-2').length === 1, 'el mismo evento repetido no duplica el aviso al panel');
const last = ib.find(x => x.txId === '15113-APPROVED-2');
ok(last.number === o.number && last.amount === o.total && last.env === 'test' && last.method === 'CARD', 'el aviso al panel trae pedido, monto, medio y ambiente');
ok(/ya está pagado/.test(await err(() => checkout(o.number, o.token)) || ''), 'no deja volver a pagar un pedido pagado');

const voided = await event(evt(tx('VOIDED', { n: 2, id: '15113-APPROVED-2' })));
ok(voided.status === 'VOIDED' && (await inbox()).some(x => x.status === 'VOIDED' && x.txId === '15113-APPROVED-2'), 'si Wompi anula un pago aprobado, el panel se entera');

// Reintentos fuera de orden: el aviso viejo de «aprobado» llega después del de «anulado».
const ib1 = (await inbox()).length;
const late = await event(approved);
ok(late.ignored && late.status === 'VOIDED' && (await status(o.number, o.token)).payment === 'pendiente' && (await inbox()).length === ib1, 'un aviso viejo de «aprobado» que llega tarde no revive un pago anulado');
const re = evt(tx('APPROVED', { n: 2, id: '15113-APPROVED-2' }));
ok((await event(re)).ignored, 'un pago anulado es final: ni un aviso nuevo de «aprobado» lo cambia');
const pend = evt(tx('PENDING', { n: 7 })); const ok7 = evt(tx('APPROVED', { n: 7, id: '15113-PENDING-7' }));
ok((await event(ok7)).status === 'APPROVED' && (await event(pend)).ignored, 'si «pendiente» llega después de «aprobado», se ignora (va por la hora del aviso)');
ok((await event({ ...evt(tx('APPROVED', { n: 3 })), event: 'nequi_token.updated' })).ignored, 'otros eventos se ignoran sin error');
const other = evt({ ...tx('APPROVED', { n: 4 }), reference: 'o_noexiste123-1' });
ok((await event(other)).ignored, 'una referencia que no es de esta tienda se ignora');

// La cadena del checksum se arma igual que los pasos 1-3 del ejemplo de Wompi (evento literal de su documentación).
await q(`update shop_secrets set value = 'prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z' where shop_id = $1 and name = 'wompi_events'`, [sid]);
const docEvt = { event: 'transaction.updated', environment: 'prod', timestamp: 1530291411, sent_at: '2018-07-20T16:45:05.000Z',
  data: { transaction: { id: '1234-1610641025-49201', amount_in_cents: 4490000, reference: 'MZQ3X2DE2SMX', currency: 'COP', status: 'APPROVED' } },
  signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'], checksum: sha('1234-1610641025-49201APPROVED44900001530291411prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z') } };
const dr = await event(docEvt);
ok(dr.ok && dr.ignored, 'el evento del ejemplo de Wompi pasa la firma (cadena idéntica a la de su documentación)');

console.log(fails ? `\n${fails} FALLAS` : '\nTodo bien');
process.exit(fails ? 1 : 0);
