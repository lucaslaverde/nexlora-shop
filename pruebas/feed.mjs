// Catálogo para Google / Meta / TikTok: el generador (supabase/functions/_shared/feed.js) con la
// tienda de ejemplo, y la Edge Function «feed» de verdad (el mismo .ts) contra el esquema real en PGlite.
// Uso: node pruebas/feed.mjs "$(pwd -W)"
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { feedItems, feedXml, feedCsv, productLink, photo } from '../supabase/functions/_shared/feed.js';
import { seedProducts } from '../src/seed.js';

const ROOT = process.argv[2] || fileURLToPath(new URL('..', import.meta.url));
const pz = await build({ stdin: { contents: "export { perfumesProducts } from './src/stores/perfumes.js'; export { print3dState } from './src/stores/print3d.js'; export { initialState } from './src/store.jsx';", resolveDir: ROOT, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'browser', loader: { '.css': 'empty' }, logLevel: 'error' });
globalThis.window ||= globalThis; globalThis.location ||= { search: '', hash: '', hostname: 'x', origin: 'http://x', pathname: '/', href: 'http://x/' }; globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.document ||= { addEventListener() {}, documentElement: {}, querySelector: () => null, createElement: () => ({ style: {} }) };
const pm = await import('data:text/javascript;base64,' + Buffer.from(pz.outputFiles[0].contents).toString('base64')); const perfumes = pm.perfumesProducts();
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- 1) Generador ----------
const base = 'https://lucaslaverde.github.io/nexlora-shop/?tienda=otra&srv=abc&k=CLAVE-SECRETA#/tienda';
const data = {
  settings: { storeName: 'Café Aurora', currency: 'COP', storeUrl: base },
  products: [
    ...seedProducts.map(p => ({ ...p, cost: undefined })),
    { id: 'px', title: 'Sin foto', slug: 'sin-foto', price: 1000, status: 'activo', image: 'data:image/webp;base64,AAAA' },
    { id: 'pb', title: 'Borrador', slug: 'borrador', price: 1000, status: 'borrador', image: 'https://x.co/a.jpg' },
    { id: 'pz', title: '=HYPERLINK("http://malo") & <b>"raro"</b>\u0007', slug: 'raro', price: 5000, status: 'activo', image: 'https://x.co/r.jpg', description: 'Uno <script>x</script> & dos' },
  ],
};
const { items, skipped } = feedItems(data, { 'p1::v11': 3, 'p1::v12': 0 }, { slug: 'cafe-aurora' });
const p1 = items.filter(i => i.item_group_id === 'p1');
ok(p1.length === 6, 'una fila por variante (Huila tiene 6)');
const v11 = items.find(i => i.id === 'p1-v11');
ok(v11.title === 'Café de origen Huila · 500 g · Grano', 'el título lleva los valores de la variante');
ok(v11.price === '48000.00 COP' && v11.sale_price === '42000.00 COP', 'con precio de antes: price = antes, sale_price = oferta');
ok(v11.availability === 'in_stock' && items.find(i => i.id === 'p1-v12').availability === 'out_of_stock', 'disponibilidad sale del stock del servidor (gana sobre el documento)');
ok(items.find(i => i.id === 'p1-v13').availability === 'out_of_stock', 'sin dato del servidor usa el stock del documento (0 → agotado)');
const p2 = items.find(i => i.id === 'p2');
ok(p2 && p2.item_group_id === '' && p2.sale_price === '', 'producto sin variantes: una fila, sin grupo ni oferta');
ok(v11.brand === 'Café Aurora' && v11.mpn === 'HUI-500-G' && v11.identifier_exists === 'yes' && v11.condition === 'new', 'marca, SKU como mpn y estado nuevo');
ok(skipped.some(s => s.id === 'px' && /foto/.test(s.why)), 'una foto guardada dentro del navegador (data:) no sirve: se avisa');
ok(!items.some(i => i.id === 'pb'), 'los borradores no salen');
ok(!items.some(i => 'cost' in i || 'supplierId' in i), 'nunca sale el costo ni el proveedor');
ok(v11.link.startsWith('https://lucaslaverde.github.io/nexlora-shop/?tienda=cafe-aurora&producto=cafe-huila&v=v11#/tienda/producto/cafe-huila?') && v11.link.includes('=Grano'), 'enlace directo a la ficha con ?producto= para los rastreadores');
ok(!items.some(i => /CLAVE-SECRETA|srv=/.test(i.link)), 'la clave del servidor de la URL de la tienda nunca pasa al catálogo');
ok(productLink('no es url', 't', 'x').startsWith('https://lucaslaverde.github.io/nexlora-shop/?tienda=t&producto=x'), 'sin URL válida usa la dirección pública de Nexlora');
const raro = items.find(i => i.id === 'pz');
ok(raro.description === 'Uno x & dos', 'la descripción va sin etiquetas HTML');

const xml = feedXml(items, { title: 'Café & Aurora', link: base });
ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>') && xml.includes('xmlns:g="http://base.google.com/ns/1.0"'), 'XML con el espacio de nombres de Google');
ok((xml.match(/<item>/g) || []).length === items.length, 'un <item> por fila');
ok(!/\u0007/.test(xml) && xml.includes('&amp; &quot;raro&quot;</g:title>') && xml.includes('Café &amp; Aurora'), 'XML escapado y sin caracteres de control');
ok(!/<g:sale_price><\/g:sale_price>/.test(xml) && !/<g:item_group_id><\/g:item_group_id>/.test(xml), 'los campos vacíos no se escriben');
const csv = feedCsv(items);
const lines = csv.trim().split('\r\n');
ok(lines.length === items.length + 1 && lines[0].startsWith('id,item_group_id,title'), 'CSV con encabezado y una línea por fila');
ok(csv.includes(`"'=HYPERLINK(""http://malo"") & ""raro"""`) && !/\u0007/.test(csv), 'CSV: comillas escapadas y fórmula desactivada');
const big = feedItems({ settings: {}, products: [{ id: 'l', slug: 'l', status: 'activo', price: 1, image: 'https://x.co/1.jpg', title: 'x'.repeat(400), description: 'y'.repeat(9000), images: Array.from({ length: 15 }, (_, i) => ({ src: `https://x.co/${i}.jpg` })) }] }, {}, { slug: 's' }).items[0];
ok(big.title.length <= 150 && big.description.length <= 5000 && big.additional_image_link.length === 10, 'respeta los límites (título 150, descripción 5000, 10 fotos extra)');
ok(big.identifier_exists === 'no' && big.brand === 's', 'sin SKU ni código: identifier_exists = no; sin nombre de tienda la marca es la dirección');

// Fotos y códigos: lo que pide cada plataforma.
ok(photo('ambar/p/khamrah.webp', base) === 'https://lucaslaverde.github.io/nexlora-shop/ambar/jpg/khamrah.jpg' && !photo('data:image/png;base64,AA') && !photo('javascript:1'), 'las fotos de la app salen completas y en JPG');
ok(photo('https://m.co/a.jpg?x-oss-process=image/resize,w_900/format,webp') === 'https://m.co/a.jpg?x-oss-process=image/resize,w_900/format,jpeg', 'las de MakerWorld se piden en JPG');
const am = feedItems({ settings: { storeName: 'Ámbar', currency: 'COP' }, products: perfumes }, {}, { slug: 'ambar' });
ok(am.items.length >= 44 && !am.skipped.length && am.items.every(i => existsSync(ROOT + '/public/' + i.image_link.split('/nexlora-shop/')[1])), `Ámbar: ${am.items.length} perfumes con foto que existe`);
ok(am.items.every(i => i.brand !== 'Ámbar' && !i.mpn && !i.identifier_exists), 'en perfumes de otra marca no se inventa el código del fabricante');
const cc = feedCsv(feedItems({ settings: {}, products: [{ id: 'c', slug: 'c', status: 'activo', price: 1, title: 'C', images: ['a', 'b', 'c'].map(x => ({ src: `https://m.co/${x}.jpg?x-oss-process=image/resize,w_9/format,webp` })) }] }, {}, { slug: 's' }).items);
ok(/b\.jpg\?x-oss-process=image\/resize%2Cw_9%2Fformat|b\.jpg\?x-oss-process=image\/resize%2Cw_9\/format%2Cjpeg,https/.test(cc), 'CSV: las comas dentro de una foto no parten la lista');

const n3 = pm.print3dState(pm.initialState()); const T3 = JSON.stringify([n3.settings, n3.forms, n3.workflows, n3.community]);
ok(!/caf[eé]|frescura|30 d[ií]as para|gratis en 30|\bkg\b/i.test(T3.replace(/Eje cafetero/g, '')) && /5 días hábiles de retracto/.test(n3.settings.checkout.trustText), 'la plantilla 3D no hereda textos ni promesas del café ' + (T3.replace(/Eje cafetero/g, '').match(/.{30}(caf[eé]|frescura|30 d[ií]as para|\bkg\b).{20}/i) || [''])[0]);
const f3 = feedItems({ settings: n3.settings, products: n3.products }, {}, { slug: 'nexlora-3d' });
ok(f3.items.length > 89 && !f3.items.some(i => /format,webp|\.webp$/.test(i.image_link)), `Nexlora 3D: ${f3.items.length} filas, ninguna foto en WebP`);

// ---------- 2) Edge Function contra el esquema real ----------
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
const A = '11111111-1111-1111-1111-111111111111';
await db.exec(`insert into auth.users values ('${A}')`);
const shop = (await db.query(`insert into public.shops (owner_id, slug, name) values ($1, 'cafe-aurora', 'Café Aurora') returning id`, [A])).rows[0].id;
const pub = { settings: { storeName: 'Café Aurora', currency: 'COP' }, products: data.products.filter(p => p.id === 'p1' || p.id === 'p2') };
await db.query('insert into public.shop_public (shop_id, data) values ($1, $2)', [shop, JSON.stringify(pub)]);
await db.query(`insert into public.inventory (shop_id, product_id, variant_id, stock) values ($1, 'p1', 'v11', 0), ($1, 'p2', '', 7)`, [shop]);

const SB = 'http://sb.test'; const seen = [];
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url); seen.push(u.pathname);
  if (u.origin === SB && u.pathname === '/rest/v1/rpc/get_storefront') {
    const { p_slug } = JSON.parse(init.body);
    const r = (await db.query('select public.get_storefront($1) r', [p_slug])).rows[0].r;
    return new Response(JSON.stringify(r), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  throw new Error('fetch inesperado ' + url);
};
let handler;
globalThis.Deno = { env: { get: k => ({ SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'sb_publishable_test' })[k] }, serve: h => { handler = h; } };
const out = await build({ entryPoints: [ROOT + '/supabase/functions/feed/index.ts'], bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'error' });
const file = join(mkdtempSync(join(tmpdir(), 'feed-')), 'fn.mjs'); writeFileSync(file, out.outputFiles[0].text);
await import(pathToFileURL(file));
const call = (qs, init = {}) => handler(new Request(SB + '/functions/v1/feed' + qs, init));

let r = await call('?tienda=cafe-aurora');
let body = await r.text();
ok(r.status === 200 && /application\/xml/.test(r.headers.get('content-type')), 'GET devuelve XML');
ok((body.match(/<item>/g) || []).length === 7 && r.headers.get('x-feed-items') === '7', '7 filas: 6 variantes + 1 producto');
ok(/<g:id>p1-v11<\/g:id>.*?<g:availability>out_of_stock<\/g:availability>/.test(body), 'el stock real del servidor (0) marca agotado');
ok(/<g:id>p2<\/g:id>.*?<g:availability>in_stock<\/g:availability>/.test(body), 'producto sin variantes con stock del servidor (7) disponible');
ok(!/cost|21000|supplier/i.test(body), 'nada privado en la respuesta');
r = await call('?tienda=CAFE-Aurora&formato=csv');
body = await r.text();
ok(r.status === 200 && /text\/csv/.test(r.headers.get('content-type')) && body.split('\r\n')[0].startsWith('id,'), 'formato=csv devuelve CSV (la dirección no distingue mayúsculas)');
ok(/max-age=900/.test(r.headers.get('cache-control')), 'se guarda en caché 15 minutos');
r = await call('?tienda=no-existe'); ok(r.status === 404, 'tienda que no existe → 404');
r = await call(''); ok(r.status === 400, 'sin ?tienda → 400');
r = await call("?tienda=x';drop table shops;--"); ok(r.status === 404, 'la dirección se limpia (solo letras, números y guiones)');
r = await call('?tienda=cafe-aurora', { method: 'POST', body: '{}' }); ok(r.status === 405, 'POST no se acepta');
ok((await db.query('select count(*)::int n from public.shops')).rows[0].n === 1, 'la base sigue intacta');
ok(seen.every(p => p === '/rest/v1/rpc/get_storefront'), 'la función solo llama a get_storefront (lectura pública)');

console.log(fails ? `${fails} fallas` : 'todo bien'); process.exit(fails ? 1 : 0);
