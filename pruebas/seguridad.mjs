// Seguridad: enlaces que ejecutan código, datos privados en la tienda pública y avisos sin texto del cliente.
// Requiere vite preview. Uso: URL0=http://localhost:4317/ node pruebas/seguridad.mjs
import { build } from 'esbuild';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { browser, page, sleep } from './lib.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/');
const URL0 = process.env.URL0 || 'http://localhost:4317/';
let mal = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) mal++; };
const corte = setTimeout(() => { console.log('✗ se cortó por tiempo'); process.exit(1); }, 70000);

// ---------- 1) Documento público ----------
const { outputFiles: [f] } = await build({ stdin: { contents: "export { publicDoc } from './src/server/sync.js'; export { shippingQuote } from './src/commerce/pricing.js';", resolveDir: ROOT, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', external: ['@supabase/supabase-js'], logLevel: 'error' });
globalThis.location = { search: '', hash: '', hostname: 'x', origin: 'http://x', pathname: '/' }; globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { publicDoc, shippingQuote } = await import('data:text/javascript;base64,' + Buffer.from(f.contents).toString('base64'));
const st = {
  settings: { currency: 'COP', profit: { x: 'SECRETO' }, notify: { ntfyTopic: 'SECRETO' }, staff: [{ name: 'SECRETO', email: 'SECRETO@x.co' }], mail: { from: 'SECRETO' }, dropship: { forwarded: { o1: 'SECRETO' } }, billing: { regime: 'no_iva', prefix: 'SECRETO' },
    cod: { enabled: true, feeToStore: 98761 }, shipping: { mode: 'departamento', handling: 98762, restPrice: 18000, restDays: '3-5', restCarrierCost: 98763, zones: [{ id: 'a', name: 'Antioquia', departments: ['Antioquia'], price: 11500, days: '1-2', carrierCost: 98764 }] } },
  suppliers: [{ id: 's1', name: 'Dropi (dropshipping)' }], collections: [], pages: [], discounts: [], orders: [], customers: [], purchaseOrders: [], menus: [],
  products: [{ id: 'p1', title: 'Lámpara', status: 'activo', price: 50000, stock: 3, cost: 98765, costEstimated: true, refPrice: 98766, refSource: 'SECRETO', supplierId: 's1', vendor: 'Dropi', sku: 'DS-X1', tags: ['dropshipping', 'hogar'], dropship: { provider: 'dropi', cost: 98767 }, variants: [{ id: 'v1', cost: 98768, price: 50000, stock: 3 }] },
    { id: 'p2', title: 'Perfume', status: 'activo', price: 60000, stock: 2, vendor: 'Lattafa', sku: 'AMB-1', tags: ['hombre'] }] };
const antes = JSON.stringify(st); const pub = publicDoc(st); const J = JSON.stringify(pub);
ok(!/SECRETO|9876\d/.test(J), 'sin costos, equipo, remitente, pedidos a proveedor ni tarifas internas ' + (J.match(/SECRETO|9876\d/g) || ''));
ok(!/dropi|dropship|DS-X1/i.test(J), 'no se nota qué producto es de dropshipping');
ok(pub.products[1].vendor === 'Lattafa' && pub.products[1].sku === 'AMB-1' && pub.products[0].tags.includes('hogar'), 'marca, SKU y etiquetas normales siguen');
ok(shippingQuote({ settings: pub.settings }, 'Antioquia', 1000).price === 11500, 'el envío se sigue cobrando igual');
ok(JSON.stringify(st) === antes, 'el documento del panel no cambia');

// ---------- 2) Avisos al celular ----------
const db = new PGlite();
await db.exec("create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;");
await db.exec(readFileSync(ROOT + 'supabase/schema.sql', 'utf8'));
await db.exec(`create schema if not exists net; create table net.salida (b jsonb); create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$ insert into net.salida values (body) returning 1::bigint $$;`);
const migra = n => db.exec(readFileSync(ROOT + 'supabase/migraciones/2026-12-28-avisos-sin-texto-cliente' + n + '.sql', 'utf8'));
await db.exec(`insert into auth.users values ('00000000-0000-0000-0000-000000000001');
  insert into shops (id, owner_id, slug, name) values ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000001', 'x1', 'X');
  insert into shop_admin (shop_id, data) values ('00000000-0000-0000-0000-0000000000aa', '{"settings":{"notify":{"enabled":true,"ntfyTopic":"tema-de-prueba-123456"}}}');
  drop trigger if exists nx_notify on records; create trigger nx_notify after insert on records for each row execute function nx_notify();`);
let k = 0; const Z = 'ZZTEXTO';
const casos = [['orders', { pending: true, number: 1001, total: 141400, city: Z, customer: { name: Z }, paymentMethod: 'contraentrega', items: [{ qty: 1, title: 'Khamrah' }] }], ['inbox', { type: 'contacto', name: Z, quote: { idea: Z, low: 1, high: 2 } }], ['inbox', { type: 'contacto', formId: Z, name: Z }],
  ['inbox', { type: 'contacto', source: 'Página de contacto', name: Z, message: Z }], ['inbox', { type: 'pqr', kind: 'queja', radicado: 'PQR-1', name: Z, orderNumber: Z, message: Z }], ['inbox', { type: 'resena', stars: 4, text: Z }]];
const probar = async () => {
  await db.exec('delete from net.salida');
  for (const [kind, d] of casos) await db.query("insert into records (shop_id, kind, id, data) values ('00000000-0000-0000-0000-0000000000aa', $1, $2, $3)", [kind, 'r' + ++k, JSON.stringify(d)]);
  await db.exec(`insert into chat_threads (shop_id, channel, name) values ('00000000-0000-0000-0000-0000000000aa', 'web', '${Z}'); insert into chat_messages (shop_id, thread_id, dir, body) select shop_id, id, 'in', '${Z}' from chat_threads order by id desc limit 1;`);
  return (await db.query('select b from net.salida')).rows.map(r => r.b);
};
let s = await probar();
ok(s.length === 7, 'salen los 7 avisos (' + s.length + ')'); ok(!JSON.stringify(s).includes(Z), 'ninguno lleva algo escrito por el cliente');
ok(/Pedido #1001/.test(s[0]?.title) && /contra entrega/.test(s[0].message) && /1 × Khamrah/.test(s[0].message), 'el del pedido sí dice número, pago y productos');
await migra('-deshacer'); ok(JSON.stringify(await probar()).includes(Z), 'la migración se puede deshacer'); await migra(''); ok(!JSON.stringify(await probar()).includes(Z), 'y volver a aplicar');

// ---------- 3) Enlaces ----------
const b = await browser();
try {
  const p = await page(b); await p.goto(URL0); await sleep(1200);
  const malos = ['javascript:window.__x=1', ' java\nscript:window.__x=1', 'JaVaScRiPt:window.__x=1', 'data:text/html,<script>1</script>'];
  const n = await p.evaluate(m => {
    const k = 'nexlora-shop-v5'; const st = JSON.parse(localStorage.getItem(k)); let i = 0; const x = () => m[i++ % m.length]; const item = () => ({ title: 'T', text: 't', button: 'B', link: x(), image: 'brand/nexlora-3d-mark.svg' });
    const sec = (type, settings) => ({ id: 'z' + i++, type, hidden: false, settings });
    const secs = [sec('header', { logo: 'X' }), sec('slideshow', { items: [item(), { ...item(), button: '' }] }), sec('split-banners', { items: [item(), item()] }), sec('collection-tiles', { items: [item(), item()] }), sec('featured', { title: 'F', button: 'B', link: x(), count: 2 }), sec('hero', { title: 'H', button: 'B', link: x(), button2: 'C', link2: x() }),
      sec('store-card', { title: 'S', map: x(), phone: '3000000000' }), sec('footer', { layout: 'prestige', instagram: x(), columns: [{ title: 'A', links: 'Malo=' + x() }] }), sec('footer', { columns: [{ title: 'A', links: 'Malo=' + x() + ', Bueno=https://example.com/a' }] })];
    const h = st.pages.find(q => q.kind === 'inicio'); h.sections = secs; h.published = { ...h.published, sections: secs };
    st.menus = [{ id: 'principal', title: 'M', items: [{ label: 'Uno', link: x() }, { label: 'Dos', link: x(), children: [{ label: 'Hijo', link: x() }] }, { label: 'Bien', link: '#/tienda/coleccion/todo' }] }];
    st.games = []; st.forms = []; localStorage.setItem(k, JSON.stringify(st)); return secs.length;
  }, malos);
  await p.goto(URL0 + '?s=1#/tienda'); await sleep(2500);
  const r = await p.evaluate(() => { const l = [...document.querySelectorAll('a[href]')]; return { total: l.length, malos: l.filter(a => /^(javascript|data):/i.test(a.protocol)).map(a => a.outerHTML.slice(0, 120)), bien: l.some(a => a.href === 'https://example.com/a') && l.some(a => a.hash === '#/tienda/coleccion/todo') }; });
  ok(r.total > 12 && !r.malos.length, `${n} secciones con enlaces trampa: ninguno queda activo (${r.total} enlaces) ` + r.malos.join(' '));
  ok(r.bien, 'los enlaces normales siguen'); ok(!p.errors.length, 'sin errores de página ' + p.errors.slice(0, 2));
} catch (e) { ok(false, 'Error: ' + e.message); } finally { await b.close(); clearTimeout(corte); }
console.log(mal ? mal + ' mal' : 'todo bien'); process.exit(mal ? 1 : 0);
