// Prueba: dropshipping en Café Aurora (datos locales) y la tienda multicategoría Nexlora Market.
import { browser, page, sleep, text, click, setVal } from './lib.mjs';
const BASE = process.argv[2] || 'http://127.0.0.1:4317/';
const SHOTS = process.argv[3] || '/home/user/shots';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const b = await browser();
const p = await page(b, { w: 1440, h: 1000 }); p.cfg = '';
p.on('dialog', d => d.accept());
const go = async h => { await p.goto(BASE + '?r=' + Math.random() + '#' + h); await sleep(1200); };
const K = 'nexlora-shop-v5';
const st = (k = K) => p.evaluate(x => JSON.parse(localStorage.getItem(x)), k);
await p.goto(BASE + '#/x'); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('nx-store-current', 'aurora'); for (const g of ['g1', 'g2', 'g3', 'g4']) { localStorage.setItem('nx-game-' + g, '1'); localStorage.setItem('nx-game-tz-' + g, '1'); } localStorage.setItem('nx-form-done-fm-bienvenida', '1'); });

// 1) Panel
await go('/proveedores');
ok(/Dropshipping/.test(await text(p)), 'Proveedores tiene el botón Dropshipping');
await go('/proveedores/dropshipping');
let t = await text(p);
ok(/Así funciona/.test(t) && /Dropi/.test(t) && /Recomendado/.test(t) && /CJ Dropshipping/.test(t), 'cómo funciona + proveedores con recomendado');
ok(/Pedido automático\s*Apagado/.test(t), 'el resumen dice que el pedido automático está apagado');
ok(/ganas/i.test(t) && /\$\s3\d\.900/.test(t), 'ejemplos de margen con precio terminado en 900');
await p.screenshot({ path: SHOTS + '/ds-1-inicio.png', fullPage: true });
// cambiar margen a 40 % y ver ejemplo
await setVal(p, 'input[type=number]', '40'); await sleep(300);
const rule = (await st()).settings.dropship.rule;
ok(rule.value === 40, 'el margen se guarda (40 %)');

// 2) Catálogo
await go('/proveedores/dropshipping/catalogo');
t = await text(p);
ok(/Catálogo de ejemplo/.test(t), 'el catálogo avisa que es de ejemplo');
const nCards = (await p.$$('.ds-item')).length; ok(nCards >= 20, `catálogo con ${nCards} productos`);
await setVal(p, 'input[aria-label="Buscar en el catálogo"]', 'termo'); await sleep(300);
ok((await p.$$('.ds-item')).length === 1, 'buscar «termo» deja 1');
await click(p, '.ds-item button', 'Traer a mi tienda'); await sleep(300);
await setVal(p, 'input[aria-label="Buscar en el catálogo"]', 'audífonos'); await sleep(300);
await click(p, 'button', 'Traer los'); await sleep(400);
let s = await st();
const ds = s.products.filter(x => x.dropship);
ok(ds.length === 3 && ds.every(x => x.status === 'borrador'), `3 productos importados en borrador (${ds.length})`);
ok(ds.every(x => x.price >= x.dropship.cost + 15000 && String(x.price).endsWith('900')), 'precio = costo + margen, mínimo $15.000, termina en 900');
ok(s.suppliers.some(x => x.id === 'drop-dropi' && x.kind === 'dropshipping'), 'crea el proveedor Dropi (dropshipping)');
await p.screenshot({ path: SHOTS + '/ds-2-catalogo.png', fullPage: false });

// 3) Mis productos → poner a la venta
await go('/proveedores/dropshipping/productos');
ok(/3 productos de proveedor/.test(await text(p)), 'lista 3 productos de proveedor');
await click(p, 'button', 'Poner a la venta'); await sleep(300);
s = await st(); ok(s.products.filter(x => x.dropship).every(x => x.status === 'activo'), 'quedan a la venta');
await p.screenshot({ path: SHOTS + '/ds-3-productos.png', fullPage: false });

// 4) Comprar en la tienda (contra entrega, local)
const termo = s.products.find(x => x.dropship?.sourceId === 'dx-ter');
await go('/tienda/producto/' + termo.slug);
ok(/Termo de acero/.test(await text(p)), 'el producto de proveedor se ve en la tienda');
await click(p, 'button', 'Agregar al carrito'); await sleep(400);
await go('/tienda/checkout'); await sleep(600);
await setVal(p, 'input[placeholder="Nombre completo"]', 'Ana Prueba');
await setVal(p, 'input[placeholder="Correo"]', 'ana@correo.co');
await setVal(p, 'input[placeholder="Celular / WhatsApp"]', '300 123 4567');
await setVal(p, 'input[placeholder="Ciudad o municipio"]', 'Medellín');
await setVal(p, 'input[placeholder="Dirección (calle, número, barrio, apto)"]', 'Calle 10 # 43-21');
await p.evaluate(() => { const c = [...document.querySelectorAll('input[type=checkbox]')].find(x => /términos/.test(x.closest('div,label')?.textContent || '')); if (c && !c.checked) c.click(); });
await click(p, 'button', 'Confirmar pedido'); await sleep(1500);
ok(/Gracias/.test(await text(p)), 'pedido creado (local, Café Aurora)');

// 5) Pedidos al proveedor
await go('/proveedores/dropshipping/pedidos');
t = await text(p);
ok(/Por pedir/.test(t) && /Termo de acero/.test(t) && /Contra entrega: recaudar/.test(t), 'el pedido aparece por pedir con el texto para el proveedor');
ok(/Ganas/.test(t), 'muestra la ganancia');
const tg = await p.evaluate(() => { const i = document.querySelector('.toggle input, input[role=switch], .switch input'); return i ? { disabled: i.disabled, checked: i.checked } : null; });
ok(!tg || (tg.disabled && !tg.checked), 'el pedido automático está apagado y bloqueado');
await click(p, 'button', 'Ver lo que iría por API'); await sleep(200);
ok(/"recaudo"/.test(await text(p)), 'vista previa de lo que iría por API');
await p.screenshot({ path: SHOTS + '/ds-4-pedidos.png', fullPage: true });
await click(p, 'button', 'Ya se lo pedí'); await sleep(300);
s = await st(); ok(Object.values(s.settings.dropship.forwarded).some(f => f.status === 'pedido'), 'marcar «ya se lo pedí» queda guardado');
ok(s.settings.dropship.auto === false, 'auto sigue en false');
await go('/proveedores/dropshipping/conexiones');
t = await text(p); ok(/nunca se guarda en el navegador/.test(t) && !/<input[^>]*token/i.test(await p.content()), 'conexiones: no pide ni guarda llaves');
await p.screenshot({ path: SHOTS + '/ds-5-conexiones.png', fullPage: false });

// 6) Las otras tiendas no se tocan
const others = await p.evaluate(() => Object.keys(localStorage).filter(k => /nexlora-shop-v5:(popkids|nova|print3d)/.test(k)));
ok(others.length === 0, 'POP KIDS, NOVA y Nexlora 3D no se crearon ni se tocaron en esta prueba');

// 7) Nexlora Market
await p.evaluate(() => localStorage.setItem('nx-store-current', 'market'));
await go('/');
t = await text(p); ok(/Nexlora Market/.test(t), 'el selector abre Nexlora Market');
await go('/tienda');
t = await text(p);
ok(/Compra por categoría/.test(t) && /Recomendados para ti/.test(t) && /Lo más vendido en tecnología/.test(t) && /Para tu casa/.test(t), 'inicio tipo almacén: categorías, ofertas y estantes');
await p.screenshot({ path: SHOTS + '/mk-1-inicio.png', fullPage: true });
await go('/tienda/coleccion/hogar');
ok((await p.$$('.sf-card')).length >= 3, 'categoría Hogar con productos');
await go('/proveedores/dropshipping/pedidos');
t = await text(p); ok(/#5003/.test(t) && /CJ Dropshipping/.test(t), 'Market trae pedidos de ejemplo por pedir (Dropi y CJ)');
await go('/tienda-online/temas');
ok(/Tienda multicategoría/.test(await text(p)) && /Bazar/.test(await text(p)), 'tema Bazar (multicategoría) en la biblioteca');
const ms = await st(K + ':market');
ok(ms.products.length === 28 && ms.products.every(x => x.dropship && x.status === 'activo'), `Market con ${ms.products.length} productos de proveedor`);
const p3 = await p.evaluate(() => localStorage.getItem('nexlora-shop-v5:print3d'));
ok(!p3, 'Nexlora 3D sigue sin tocar');
console.log(p.errors.length ? p.errors : 'sin errores en consola');
ok(!p.errors.length, 'sin errores de consola');
await b.close();
console.log(fails ? `\n${fails} FALLAS` : '\nTODO OK'); process.exit(fails ? 1 : 0);
