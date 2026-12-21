import puppeteer from 'puppeteer-core';
import { createHash } from 'node:crypto';
// Wompi de punta a punta (con fakebase.mjs en 54321 y vite en 4317):
// dueño configura → cliente paga → Wompi rechaza → reintenta → Wompi aprueba → panel marca pagado.
const BASE = process.argv[2] || 'http://localhost:4317/';
const PT = +(process.env.PUERTO || 54321); const SRV = 'http://localhost:' + PT; const SQL = 'http://localhost:' + (PT + 1);
const OUT = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = t => createHash('sha256').update(t, 'utf8').digest('hex');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
const mk = async ctx => { const p = await ctx.newPage(); await p.setViewport({ width: 1280, height: 900 }); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4/.test(m.text())) errors.push(m.text()); }); return p; };
const sql = async q => (await fetch(SQL, { method: 'POST', body: q })).json();
const setVal = (p, sel, v) => p.evaluate((s, val) => { const el = document.querySelector(s); const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }, sel, v);
const typeIn = (p, label, v) => p.evaluate((l, val) => { const lab = [...document.querySelectorAll('label')].find(x => x.textContent.trim().startsWith(l)); const el = lab?.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); }, label, v);
const byPh = (p, ph, v) => setVal(p, `input[placeholder^="${ph}"]`, v);
const click = (p, sel, t) => p.evaluate((s, x) => { const el = [...document.querySelectorAll(s)].find(q => q.textContent.trim().includes(x)); if (!el) return false; el.click(); return true; }, sel, t);
const body = p => p.evaluate(() => document.body.innerText);
const waitText = async (p, t, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if ((await body(p)).includes(t)) return true; await sleep(300); } return false; };

// ---------- 1) Dueño: cuenta y tienda ----------
const owner = await mk(await b.createBrowserContext());
await owner.goto(BASE); await owner.evaluate(() => { localStorage.clear(); for (const id of ['g1', 'g2', 'g3', 'g4']) localStorage.setItem('nx-game-' + id, '1'); });
await owner.goto(BASE + '#/configuracion/servidor'); await sleep(700);
await setVal(owner, 'input[placeholder^="https://abcdxyz"]', SRV); await setVal(owner, 'input[placeholder^="sb_publishable"]', 'sb_publishable_prueba');
await click(owner, 'button', 'Conectar y entrar');
await waitText(owner, 'Entra a tu tienda');
await click(owner, '.gate-links button', 'Crear cuenta nueva'); await sleep(200);
await typeIn(owner, 'Correo', 'dueno@prueba.co'); await typeIn(owner, 'Contraseña', 'clave-segura-123');
await click(owner, '.gate-form button', 'Crear cuenta');
await waitText(owner, 'Crea tu tienda');
await typeIn(owner, 'Nombre de la tienda', 'Café Aurora'); await sleep(100);
await owner.evaluate(() => [...document.querySelectorAll('.gate-radio label')].find(l => l.textContent.includes('Café Aurora')).querySelector('input').click());
await click(owner, '.gate-form button', 'Crear tienda');
ok(await waitText(owner, 'Guardado en el servidor', 10000), 'tienda creada en el servidor');
await owner.goto(BASE + '#/configuracion/servidor'); await sleep(800);
const link = await owner.evaluate(() => document.querySelector('input[readonly]')?.value);

// ---------- 2) Dueño: configura Wompi ----------
await owner.goto(BASE + '#/configuracion/pagos'); await sleep(800);
ok((await body(owner)).includes('Pagos en línea con Wompi'), 'Configuración → Pagos tiene la tarjeta de Wompi');
await owner.evaluate(() => { const c = [...document.querySelectorAll('.card')].find(x => x.textContent.includes('Pagos en línea con Wompi')); c.querySelector('button.toggle').click(); });
await sleep(300);
await setVal(owner, 'input[placeholder="pub_test_…"]', 'prv_test_equivocada'); await sleep(200);
ok((await body(owner)).includes('La que empieza por prv_ es privada'), 'avisa si pegan la llave privada en la pública');
await setVal(owner, 'input[placeholder="pub_test_…"]', 'pub_test_e2eLlavePublica'); await sleep(200);
ok((await body(owner)).includes('Modo pruebas'), 'reconoce el modo pruebas por la llave');
const INT = 'test_integrity_E2eIntegridad123', EV = 'test_events_E2eEventos456';
const fill = (i, v) => owner.evaluate((i, v) => { const el = document.querySelectorAll('input[type="password"]')[i]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }, i, v);
await fill(0, EV); await owner.evaluate(() => [...document.querySelectorAll('button')].filter(x => x.textContent === 'Guardar')[0].click());
ok(await waitText(owner, 'No se pudo: El secreto de integridad empieza', 5000), 'el servidor rechaza el secreto equivocado en integridad');
await fill(0, INT); await owner.evaluate(() => [...document.querySelectorAll('button')].filter(x => x.textContent === 'Guardar')[0].click());
await waitText(owner, 'Guardado en el servidor.', 5000);
await fill(1, EV); await owner.evaluate(() => [...document.querySelectorAll('button')].filter(x => x.textContent === 'Guardar')[1].click());
await sleep(1500);
const secrets = await sql(`select name, value from shop_secrets order by name`);
ok(secrets.length === 2 && secrets.find(s => s.name === 'wompi_integrity')?.value === INT && secrets.find(s => s.name === 'wompi_events')?.value === EV, 'los dos secretos quedaron en shop_secrets');
ok(await waitText(owner, 'Listo en el checkout', 4000), 'la tarjeta dice «Listo en el checkout»');
const hook = await owner.evaluate(() => [...document.querySelectorAll('input[readonly]')].map(x => x.value).find(v => v.includes('/functions/v1/wompi')));
ok(hook === SRV + '/functions/v1/wompi?tienda=cafe-aurora', 'URL de eventos para pegar en Wompi: ' + hook);
await owner.screenshot({ path: OUT + 'w-config.png', fullPage: true });
await sleep(3000); // guarda y publica
ok((await sql(`select data->'settings'->'payments'->'wompi'->>'publicKey' k from shop_public`))[0]?.k === 'pub_test_e2eLlavePublica', 'la llave pública quedó publicada');
ok(!JSON.stringify(await sql(`select data from shop_public`)).includes('E2eIntegridad'), 'ningún secreto aparece en la tienda pública');

// ---------- 3) Cliente: compra con Wompi ----------
const shopper = await mk(await b.createBrowserContext());
const toWompi = [];
await shopper.setRequestInterception(true);
shopper.on('request', r => { if (r.url().startsWith('https://checkout.wompi.co/')) { if (r.url().startsWith('https://checkout.wompi.co/p/')) toWompi.push(r.url()); else console.log('    (otra solicitud a Wompi: ' + r.url() + ')'); r.respond({ status: 200, contentType: 'text/html', body: '<h1>Wompi (simulado)</h1>' }); } else r.continue(); });
await shopper.goto(BASE); await shopper.evaluate(() => { localStorage.clear(); for (const id of ['g1', 'g2', 'g3', 'g4']) { localStorage.setItem('nx-game-' + id, '1'); localStorage.setItem('nx-game-done-' + id, '1'); } });
await shopper.goto(link.replace('#/tienda', '#/tienda/producto/cafe-huila')); await sleep(1500);
await click(shopper, '.sf-opt button', '1 kg'); await sleep(150);
await click(shopper, '.sf-btn', 'Agregar al carrito'); await sleep(400);
await shopper.goto(link.replace('#/tienda', '#/tienda/checkout')); await sleep(1500);
const payText = await body(shopper);
ok(payText.includes('Tarjeta, PSE, Nequi o Bancolombia') && !payText.includes('aún no activa los pagos'), 'el checkout ofrece Wompi');
ok(await shopper.evaluate(() => document.querySelector('.sf-pay.on')?.textContent.includes('Tarjeta, PSE')), 'Wompi viene elegido por defecto');
await byPh(shopper, 'Nombre completo', 'Ana Prueba'); await byPh(shopper, 'Correo', 'ana@prueba.co'); await byPh(shopper, 'Celular', '3104445566');
await byPh(shopper, 'Ciudad', 'Medellín'); await byPh(shopper, 'Dirección', 'Calle 10 # 20-30');
await shopper.evaluate(() => document.querySelector('.sf-consent-req input').click());
await sleep(1200);
const btn = await shopper.evaluate(() => document.querySelector('.sf-checkout button.sf-btn:not(.ghost)')?.textContent);
ok(/^Ir a pagar ·/.test(btn || ''), 'el botón dice «Ir a pagar»: ' + btn);
await shopper.screenshot({ path: OUT + 'w-checkout.png', fullPage: true });
await click(shopper, '.sf-checkout button.sf-btn', 'Ir a pagar');
for (let i = 0; i < 30 && !toWompi.length; i++) await sleep(300);
ok(toWompi.length === 1, 'el cliente llega a checkout.wompi.co/p/ (una sola vez)');
const u = new URL(toWompi[0] || 'https://x/');
const P = k => u.searchParams.get(k);
const row = (await sql(`select id, data from records where kind='orders' and data->>'paymentMethod' = 'wompi'`))[0];
ok(row?.data.pending && row.data.payment === 'pendiente', `pedido #${row?.data.number} creado y pendiente de pago`);
const cents = Math.round(row.data.total * 100);
ok(P('public-key') === 'pub_test_e2eLlavePublica' && P('currency') === 'COP' && P('amount-in-cents') === String(cents), `monto correcto en centavos (${cents})`);
ok(P('signature:integrity') === sha(P('reference') + cents + 'COP' + INT), 'firma de integridad válida para Wompi');
ok(P('reference').startsWith(row.id + '-'), 'referencia ligada al pedido');
ok(P('customer-data:email') === 'ana@prueba.co' && P('customer-data:full-name') === 'Ana Prueba', 'Wompi recibe el correo y el nombre del cliente');
const back = P('redirect-url');
ok(back === link.replace('#/tienda', `#/tienda/pedido/${row.data.number}/${row.data.token}`), 'vuelve a la página de su pedido: ' + back);

// ---------- 4) Wompi responde (eventos firmados) ----------
let ts = 1765800000;
const event = async (status, txId, ref = P('reference')) => {
  ts++;
  const tx = { id: txId, amount_in_cents: cents, reference: ref, currency: 'COP', payment_method_type: 'PSE', status };
  const body = { event: 'transaction.updated', data: { transaction: tx }, environment: 'test', timestamp: ts, sent_at: new Date().toISOString(),
    signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'], checksum: sha(tx.id + status + cents + ts + EV).toUpperCase() } };
  return (await sql(`select public.wompi_event('cafe-aurora', '${JSON.stringify(body).replace(/'/g, "''")}'::jsonb) r`))[0].r;
};
ok((await event('DECLINED', 'tx-e2e-1')).status === 'DECLINED', 'Wompi: primer intento rechazado');
await shopper.goto(back + '?id=tx-e2e-1');
ok(await waitText(shopper, 'Tu pago no se completó', 8000), 'al volver, el cliente ve que su pago no se completó');
ok((await body(shopper)).includes('Pagar ahora'), 'y tiene el botón «Pagar ahora»');
await shopper.screenshot({ path: OUT + 'w-rechazado.png', fullPage: true });
toWompi.length = 0;
await click(shopper, 'button.sf-btn', 'Pagar ahora');
for (let i = 0; i < 30 && !toWompi.length; i++) await sleep(300);
const ref2 = toWompi[0] && new URL(toWompi[0]).searchParams.get('reference');
ok(ref2 && ref2 !== P('reference') && ref2.startsWith(row.id + '-'), 'el reintento va a Wompi con una referencia nueva');
// Vuelve ANTES de que llegue el evento: debe esperar y luego mostrar el pago.
await shopper.goto(back.replace('#', (back.includes('?') ? '&' : '?') + 'id=tx-e2e-2#'));
ok(await waitText(shopper, 'Estamos confirmando tu pago', 8000), 'vuelve antes del aviso: «Estamos confirmando tu pago»');
await shopper.screenshot({ path: OUT + 'w-confirmando.png', fullPage: true });
await sleep(2000);
ok((await event('APPROVED', 'tx-e2e-2', ref2)).status === 'APPROVED', 'Wompi: segundo intento aprobado');
ok(await waitText(shopper, '¡Pago recibido!', 10000), 'la página se actualiza sola: «¡Pago recibido!»');
ok((await body(shopper)).includes('Pagado en línea con Wompi (PSE) · pago de prueba'), 'muestra el medio y que fue de prueba');
await shopper.screenshot({ path: OUT + 'w-pagado.png', fullPage: true });

// ---------- 5) El panel lo marca pagado ----------
await owner.goto(BASE + '#/pedidos');
let paid = null;
for (let i = 0; i < 40; i++) { paid = (await sql(`select data from records where id = '${row.id}'`))[0]?.data; if (paid?.payment === 'pagado' && !paid.pending) break; await sleep(1000); }
ok(paid?.payment === 'pagado' && !paid.pending && paid.customerId, 'el panel incorporó el pedido y lo marcó pagado');
ok((paid?.timeline || []).some(t => t.by === 'Wompi' && /Pago aprobado: \$[\d.]+ \(Wompi · PSE · transacción tx-e2e-2 · PRUEBA/.test(t.text)), 'la línea de tiempo dice qué pagó, cómo y que fue prueba');
ok((await sql(`select count(*)::int n from records where kind='inbox' and data->>'type' = 'pago'`))[0].n === 0, 'el aviso de pago se borró de la bandeja después de usarlo');
await owner.goto(BASE + `#/pedidos/${row.id}`); await sleep(1200);
await owner.screenshot({ path: OUT + 'w-panel.png', fullPage: true });
ok((await body(owner)).includes('En línea (Wompi)'), 'el pedido en el panel dice «En línea (Wompi)»');

// ---------- 6) Anulación posterior ----------
await event('VOIDED', 'tx-e2e-2', ref2);
let v = null;
for (let i = 0; i < 30; i++) { v = (await sql(`select data from records where id = '${row.id}'`))[0]?.data; if (v?.payment === 'pendiente') break; await sleep(1000); }
ok(v?.payment === 'pendiente' && v.timeline.some(t => /ANULÓ/.test(t.text)), 'si Wompi anula el pago, el pedido vuelve a pendiente con aviso');

console.log(`\n${fails ? fails + ' FALLAS' : 'WOMPI E2E OK'} · errores: ${errors.length ? [...new Set(errors)].join(' | ') : 'ninguno'}`);
await b.close();
process.exit(fails ? 1 : 0);
