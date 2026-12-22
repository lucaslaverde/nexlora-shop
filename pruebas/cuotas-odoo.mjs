// App «Pago a cuotas» (aviso tipo Addi en la ficha) y exportación a Odoo (3 CSV).
// Requiere npx vite preview --port 4317. Uso: node pruebas/cuotas-odoo.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { browser, page, sleep, click } from './lib.mjs';
const U = process.env.URL0 || 'http://localhost:4317/';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await browser();
const p = await page(b);
p.on('dialog', d => d.accept());
const errs = [];
p.on('pageerror', e => errs.push(e.message));
const KEY = 'nexlora-shop-v5';
const st = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const go = async h => { await p.evaluate(x => { location.hash = x; }, h); await sleep(900); };

await p.goto(U + 'nx-config.js');
await p.evaluate(() => { localStorage.setItem('nx-store-current', 'aurora'); ['g1', 'g2', 'g3', 'g4'].forEach(g => { localStorage.setItem('nx-game-' + g, '1'); localStorage.setItem('nx-game-done-' + g, '1'); }); });
await p.goto(U + '#/');
await sleep(1800);

// 1. La app aparece en la tienda de apps y se instala
await go('#/apps/tienda');
ok(await p.evaluate(() => document.body.innerText.includes('Pago a cuotas')), 'la app «Pago a cuotas» está en la tienda de apps');
await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.apps.cuotas = { installed: true, provider: 'Addi', n: 4, min: 0 }; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
await p.reload(); await sleep(1500);
await go('#/apps');
ok(await p.evaluate(() => document.body.innerText.includes('Número de cuotas')), 'instalada: muestra sus ajustes');

// 2. En la ficha sale el valor de cada cuota
const s0 = await st();
const prod = s0.products.find(x => x.status === 'activo' && x.price > 0);
await go('#/tienda/producto/' + prod.slug);
await sleep(600);
const t = await p.evaluate(() => document.querySelector('.sf-cuotas')?.innerText || '');
const cuota = Math.ceil(prod.price / 4);
ok(/4 cuotas de/.test(t) && t.includes('Addi'), 'la ficha dice «4 cuotas de … con Addi»: ' + t);
const shown = (await p.evaluate(() => document.querySelector('.sf-price')?.innerText || '')).split('\n')[0];
const precio = +(shown.match(/\$\s?[\d.]+/) || [''])[0].replace(/\D/g, '');
console.log('   precio guardado', prod.price, '· en pantalla', shown, '· cuota', cuota);
ok(precio > 0 && t.replace(/\D/g, '').includes(String(Math.ceil(precio / 4))), 'la cuota es el precio que ve el cliente / 4, redondeado hacia arriba');

// 3. Precio mínimo: si el producto no llega, no sale
await p.evaluate((k, min) => { const s = JSON.parse(localStorage.getItem(k)); s.apps.cuotas.min = min; localStorage.setItem(k, JSON.stringify(s)); }, KEY, prod.price + 1);
await p.reload(); await sleep(1500);
await go('#/tienda/producto/' + prod.slug);
ok(!(await p.evaluate(() => !!document.querySelector('.sf-cuotas'))), 'con precio mínimo mayor, el aviso no sale');

// 4. Desinstalada: no sale
await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.apps.cuotas = { installed: false }; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
await p.reload(); await sleep(1500);
await go('#/tienda/producto/' + prod.slug);
ok(!(await p.evaluate(() => !!document.querySelector('.sf-cuotas'))), 'desinstalada, el aviso desaparece');

// 5. Odoo: tarjeta en conexiones y tres descargas
await go('#/apps/conexiones');
ok(await p.evaluate(() => document.body.innerText.includes('Odoo (ERP)')), 'tarjeta «Odoo (ERP)» en conexiones');
await go('#/apps/conexiones/odoo');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'odoo-'));
const cdp = await p.target().createCDPSession();
await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
for (const l of ['Productos y variantes', 'Clientes', 'Pedidos']) { ok(await click(p, 'button', l), 'botón ' + l); await sleep(900); }
const files = fs.readdirSync(dir);
const read = k => { const f = files.find(x => x.startsWith('odoo-' + k)); return f ? fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\uFEFF/, '') : ''; };
const P = read('productos'), C = read('clientes'), O = read('pedidos');
ok(P.startsWith('"id","name","default_code","list_price"'), 'productos con columnas de Odoo');
ok(C.startsWith('"id","name","email","phone"'), 'clientes con columnas de Odoo');
ok(O.startsWith('"client_order_ref","partner_id/id"'), 'pedidos en formato de varias filas');
const pids = new Set(P.split('\r\n').slice(1).map(l => l.split('","')[0].replace(/^"/, '')));
const lineas = O.split('\r\n').slice(1).filter(Boolean).map(l => l.split('","')[4]);
ok(lineas.length > 0 && lineas.every(x => pids.has(x)), 'cada línea de pedido apunta a un producto exportado');
const cids = new Set(C.split('\r\n').slice(1).map(l => l.split('","')[0].replace(/^"/, '')));
const pc = O.split('\r\n').slice(1).filter(Boolean).map(l => l.split('","')[1]).filter(Boolean);
ok(pc.length > 0 && pc.every(x => cids.has(x)), 'cada pedido apunta a un cliente exportado');
ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs[0] : ''));

console.log(`\n${n - bad}/${n} bien`);
await b.close();
process.exit(bad ? 1 : 0);
