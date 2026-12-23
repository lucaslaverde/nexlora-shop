import puppeteer from 'puppeteer-core';
// Fase 5 de punta a punta: dueño crea cuenta y tienda → cliente compra desde el enlace → el pedido llega al panel.
const BASE = process.argv[2] || 'http://localhost:4317/';
const PT = +(process.env.PUERTO || 54321); const SRV = 'http://localhost:' + PT; const SQL = 'http://localhost:' + (PT + 1);
const OUT = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
const mk = async ctx => { const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4/.test(m.text())) errors.push(m.text()); }); await p.setViewport({ width: 1366, height: 900 }); return p; };
const sql = async q => (await fetch(SQL, { method: 'POST', body: q })).json();
const setVal = (p, sel, v) => p.evaluate((s, val) => { const el = typeof s === 'string' ? document.querySelector(s) : s; const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }, sel, v);
const typeIn = (p, label, v) => p.evaluate((l, val) => { const lab = [...document.querySelectorAll('label')].find(x => x.textContent.trim().startsWith(l)); const el = lab?.querySelector('input') || lab?.parentElement?.querySelector('input'); if (!el) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); return true; }, label, v);
const byPh = (p, ph, v) => setVal(p, `input[placeholder^="${ph}"]`, v);
const click = (p, sel, t) => p.evaluate((s, x) => { const el = [...document.querySelectorAll(s)].find(q => q.textContent.trim().includes(x)); if (!el) return false; el.click(); return true; }, sel, t);
const body = p => p.evaluate(() => document.body.innerText).catch(() => '');
const waitText = async (p, t, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if ((await body(p)).includes(t)) return true; await sleep(300); } return false; };

// ---------- 1) Dueño: conectar, crear cuenta, crear tienda ----------
const owner = await mk(await b.createBrowserContext());
await owner.goto(BASE); await owner.evaluate(() => { localStorage.clear(); for (const id of ['g1', 'g2', 'g3', 'g4']) localStorage.setItem('nx-game-' + id, '1'); });
await owner.goto(BASE + '#/configuracion/servidor'); await sleep(700);
ok((await body(owner)).includes('Conecta un proyecto de Supabase'), 'Configuración → Servidor explica cómo conectar');
await owner.screenshot({ path: OUT + 'f5-servidor-demo.png' });
await setVal(owner, 'input[placeholder^="https://abcdxyz"]', SRV); await setVal(owner, 'input[placeholder^="sb_publishable"]', 'sb_publishable_prueba');
await click(owner, 'button', 'Conectar y entrar');
ok(await waitText(owner, 'Entra a tu tienda'), 'conectado: pide iniciar sesión');
await click(owner, '.gate-links button', 'Crear cuenta nueva'); await sleep(200);
await typeIn(owner, 'Correo', 'dueno@prueba.co'); await typeIn(owner, 'Contraseña', 'clave-segura-123');
await owner.screenshot({ path: OUT + 'f5-login.png' });
await click(owner, '.gate-form button', 'Crear cuenta');
ok(await waitText(owner, 'Crea tu tienda'), 'cuenta creada: pide crear la tienda');
await typeIn(owner, 'Nombre de la tienda', 'Café Aurora'); await sleep(100);
await owner.evaluate(() => [...document.querySelectorAll('.gate-radio label')].find(l => l.textContent.includes('Café Aurora')).querySelector('input').click());
await owner.screenshot({ path: OUT + 'f5-crear-tienda.png' });
await click(owner, '.gate-form button', 'Crear tienda');
ok(await waitText(owner, 'Guardado en el servidor', 10000), 'tienda creada: el panel dice «Guardado en el servidor»');
const shops = await sql(`select slug, name from shops`);
ok(shops.length === 1 && shops[0].slug === 'cafe-aurora', 'la tienda quedó en la base de datos: ' + JSON.stringify(shops));
ok((await sql(`select count(*)::int n from records where kind='orders'`))[0].n >= 5, 'los pedidos de prueba subieron como filas');
await owner.goto(BASE + '#/configuracion/servidor'); await sleep(800);
const link = await owner.evaluate(() => document.querySelector('input[readonly]')?.value);
ok(/\?tienda=cafe-aurora&srv=.*#\/tienda$/.test(link), 'enlace público: ' + link);
await owner.screenshot({ path: OUT + 'f5-servidor-conectado.png' });

// ---------- 2) Un cambio del dueño llega a la tienda publicada ----------
await owner.goto(BASE + '#/configuracion/envios'); await sleep(700);
await owner.evaluate(() => { const lab = [...document.querySelectorAll('label, .field')].find(x => x.textContent.includes('Hora de corte')); const el = lab.querySelector('select, input'); const sel = el.tagName === 'SELECT'; Object.getOwnPropertyDescriptor(sel ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(el, '17'); el.dispatchEvent(new Event(sel ? 'change' : 'input', { bubbles: true })); });
await sleep(3500);
ok((await sql(`select data->'settings'->'shipping'->>'cutoffHour' h from shop_public`))[0].h === '17', 'cambio en el panel → guardado y publicado (hora de corte 17)');

// ---------- 3) Cliente: abre el enlace en otro navegador y compra ----------
const cctx = await b.createBrowserContext();
const shopper = await mk(cctx);
await shopper.goto(BASE); await shopper.evaluate(() => { localStorage.clear(); for (const id of ['g1', 'g2', 'g3', 'g4']) { localStorage.setItem('nx-game-' + id, '1'); localStorage.setItem('nx-game-done-' + id, '1'); } });
await shopper.goto(link.replace('#/tienda', '#/tienda/producto/cafe-huila')); await sleep(1500);
ok((await body(shopper)).includes('Café de origen Huila'), 'el cliente ve la tienda desde el servidor');
// Chat de la tienda (Nexo): escribir, que llegue a la base y ofrezca fotos y «Seguir en Nexo»
await shopper.click('.ch-bubble'); await sleep(400);
await shopper.evaluate(() => [...document.querySelectorAll('.nx-opt.app')][0]?.click()); await sleep(300);
await shopper.type('.ch-panel form input:not([type=file])', 'Hola, ¿envían a Medellín?'); await shopper.keyboard.press('Enter'); await sleep(2500);
const chats = await sql(`select t.id, (select count(*)::int from chat_messages m where m.thread_id = t.id and m.dir = 'in') n from chat_threads t where t.channel = 'web'`);
ok(chats.length === 1 && chats[0].n === 1, 'el mensaje del chat de la tienda llega a la base: ' + JSON.stringify(chats));
ok(!!await shopper.$('.ch-attach'), 'el chat ofrece enviar fotos');
ok(!await shopper.$('.ch-nexo'), 'con el servidor en el enlace no ofrece «Seguir en Nexo» (Nexo Web usa solo el servidor publicado)');
await shopper.screenshot({ path: OUT + 'f5-chat-tienda.png' });
await shopper.click('.ch-panel header button'); await sleep(200);
await shopper.goto(link.replace('#/tienda', '#/configuracion')); await sleep(800);
ok(!(await body(shopper)).includes('Servidor y cuenta') && (await body(shopper)).includes('Café Aurora'), 'el cliente NO puede abrir el panel (lo manda a la tienda)');
const cost = await shopper.evaluate(() => JSON.stringify(window.__nx || '') + document.documentElement.innerHTML);
await shopper.goto(link.replace('#/tienda', '#/tienda/producto/cafe-huila')); await sleep(1200);
await click(shopper, '.sf-opt button', '1 kg'); await sleep(150);
await click(shopper, '.sf-btn', 'Agregar al carrito'); await sleep(400);
await shopper.goto(link.replace('#/tienda', '#/tienda/checkout')); await sleep(1500);
await byPh(shopper, 'Nombre completo', 'Ana Prueba'); await byPh(shopper, 'Correo', 'ana@prueba.co'); await byPh(shopper, 'Celular', '3104445566');
await byPh(shopper, 'Ciudad', 'Medellín'); await byPh(shopper, 'Dirección', 'Calle 10 # 20-30');
await setVal(shopper, 'input[placeholder="Código de descuento"]', 'BIENVENIDA10'); await click(shopper, 'button', 'Aplicar'); await sleep(1500);
// Reglas de Shopify: el escalonado no se combina con códigos y ahorra más, así que el servidor avisa y el cliente quita el código.
ok(/BIENVENIDA10: Este código no se combina/.test(await body(shopper)), 'el código secreto lo valida el servidor (no es público) y avisa que no se combina');
await click(shopper, '.sf-codes button', 'Quitar'); await sleep(1500);
const shown = await shopper.evaluate(() => document.querySelector('.sf-checkout button.sf-btn:not(.ghost)')?.textContent);
await shopper.screenshot({ path: OUT + 'f5-checkout.png', fullPage: true });
await shopper.evaluate(() => document.querySelector('.sf-consent-req input')?.click()); await sleep(200);
await click(shopper, '.sf-checkout button.sf-btn', 'Confirmar pedido');
ok(await waitText(shopper, '¡Gracias por tu compra!', 8000), 'pedido enviado: página de gracias');
const num = (await body(shopper)).match(/pedido #(\d+)/)?.[1];
const row = (await sql(`select data from records where kind='orders' and data->>'number' = '${num}'`))[0]?.data;
ok(row && row.pending === true && row.customer.email === 'ana@prueba.co', `el pedido #${num} quedó en la base de datos`);
ok(row && shown.includes(Number(row.total).toLocaleString('es-CO')), `el total mostrado (${shown?.trim()}) = el cobrado por el servidor (${row?.total})`);
ok(row && row.items[0].variantId && row.code === '' && row.tierDiscount > 0 && row.codeDiscount === 0, 'con variante; queda el escalonado, el mejor descuento (regla de Shopify, igual que en la demo)');
await shopper.screenshot({ path: OUT + 'f5-gracias.png' });
// ---------- 3b) Seguimiento del pedido con servidor ----------
await click(shopper, 'a.sf-btn', 'Ver el estado de mi pedido');
ok(await waitText(shopper, 'Recibimos tu pedido', 8000) && (await body(shopper)).includes('Pedido #' + num), 'seguimiento: el cliente abre su pedido desde el servidor (order_status)');
ok((await shopper.evaluate(() => location.hash)).endsWith('/' + row.token), 'el enlace lleva el token que guardó el servidor');
await shopper.evaluate(() => { location.hash = '#/tienda/pedido'; });
await shopper.waitForSelector('input[aria-label="Número de pedido"]');
await shopper.type('input[aria-label="Número de pedido"]', String(num));
await shopper.type('input[aria-label="Correo o celular"]', 'ana@prueba.co');
await click(shopper, 'button', 'Ver mi pedido');
ok(await waitText(shopper, 'Recibimos tu pedido', 8000), 'Buscar mi pedido funciona con el servidor (order_lookup)');
await shopper.evaluate(() => { location.hash = '#/tienda/cuenta'; });
ok(await waitText(shopper, 'Pedido #' + num, 8000), 'Mis pedidos muestra el pedido desde el servidor');

// ---------- 4) El pedido llega al panel del dueño ----------
await owner.goto(BASE + '#/pedidos');
ok(await waitText(owner, 'Ana Prueba', 25000), 'el pedido aparece solo en el panel del dueño (con su cliente)');
await sleep(3000);
const after = (await sql(`select data from records where kind='orders' and data->>'number' = '${num}'`))[0]?.data;
ok(after && !after.pending && after.customerId, 'el panel lo incorporó al CRM (cliente creado) y lo guardó');
await owner.screenshot({ path: OUT + 'f5-pedido-llego.png' });

// ---------- 5) Juego: el premio lo emite el servidor ----------
await shopper.evaluate(() => { localStorage.removeItem('nx-game-done-g1'); });
await shopper.goto(link); await sleep(1500);
ok(await shopper.$('.gm-teaser-open') !== null, 'píldora del juego en la tienda real');
// Si en ese momento salió el formulario emergente de la tienda, se cierra primero (si no, el clic lo cierra a él).
if (await shopper.$('.sf-form-layer')) { await shopper.mouse.click(8, 8); await sleep(500); }
await shopper.click('.gm-teaser-open'); await sleep(500);
// En la tienda real los datos van ANTES de jugar: sin datos el servidor no sortea (no hay tiquetes anónimos).
await shopper.waitForSelector('.gm-card', { timeout: 10000 }).catch(() => {}); await sleep(800);
const askOk = await shopper.$('.gm-form input[aria-label="WhatsApp o correo"]') !== null && !(await shopper.$('.gm-wheel'));
if (!askOk) console.log('  juego:', await shopper.evaluate(() => document.querySelector('.gm-card')?.innerText.slice(0, 200)));
ok(askOk, 'pide los datos antes de jugar');
await setVal(shopper, '.gm-form input[aria-label="Tu nombre"]', 'Pedro'); await setVal(shopper, '.gm-form input[aria-label="WhatsApp o correo"]', '3201234567');
await click(shopper, '.gm-form button', 'Jugar'); await shopper.waitForSelector('.gm-wheel .gm-btn', { timeout: 20000 }).catch(() => {});
ok((await sql(`select count(*)::int n from game_plays where phone = '3201234567'`))[0].n === 1, 'el servidor sorteó y guardó la jugada al recibir los datos');
await click(shopper, '.gm-wheel .gm-btn', 'Girar'); await sleep(5600); await shopper.waitForSelector('.gm-code, .gm-won', { timeout: 15000 }).catch(() => {});
const isWin = await shopper.$('.gm-code');
if (isWin) {
  const code = await shopper.evaluate(() => document.querySelector('.gm-code')?.textContent);
  ok(/^GANA-/.test(code || ''), 'premio: código emitido por el servidor ' + code);
  ok((await sql(`select count(*)::int n from codes where code = '${code}' and data->>'contactKey' = '3201234567'`))[0].n === 1, 'el código quedó personal para ese WhatsApp');
  ok(await waitText(owner, '', 1) && (await (async () => { for (let i = 0; i < 25; i++) { const n = (await sql(`select count(*)::int n from records where kind='inbox'`))[0].n; if (n === 0) return true; await sleep(1000); } return false; })()), 'el lead del juego entró al CRM y salió de la bandeja');
} else ok(true, 'la ruleta dio «sin premio» esta vez (no aplica)');

// ---------- 5b) Ruleta con datos ANTES de girar (Ámbar, POP): el servidor elige el premio ----------
const toAntes = t => `update ${t} set data = jsonb_set(data, '{games}', (select jsonb_agg(case when x->>'id' = 'g1' then x || '{"ask":"antes"}'::jsonb else x end) from jsonb_array_elements(data->'games') x))`;
await sql(toAntes('shop_admin')); await sql(toAntes('shop_public'));
const girarAntes = async (email, phone) => {
  const pg = await mk(await b.createBrowserContext());
  await pg.goto(link); await pg.waitForSelector('.gm-data', { timeout: 15000 }); // se abre sola a los 6 s
  await setVal(pg, '.gm-data input[aria-label="Nombre"]', 'Luz Prueba'); await setVal(pg, '.gm-data input[aria-label="Correo"]', email); await setVal(pg, '.gm-data input[aria-label="Celular"]', phone);
  await click(pg, '.gm-wheel .gm-btn', 'Girar'); await sleep(6500);
  const code = await pg.evaluate(() => document.querySelector('.gm-code')?.textContent);
  if (!code) { await pg.screenshot({ path: OUT + 'f5-ruleta-antes.png' }); console.log('  pantalla:', await pg.evaluate(() => document.querySelector('.gm-card')?.innerText.slice(0, 300))); }
  await pg.close(); return code;
};
const ca = await girarAntes('luz@prueba.co', '3157770001');
ok(/^GANA-/.test(ca || ''), 'datos antes: el servidor eligió el premio y dio el código ' + ca);
ok((await sql(`select count(*)::int n from game_plays where code = '${ca}' and claimed_at is not null`))[0].n === 1, 'la jugada quedó registrada en el servidor');
ok((await girarAntes('luz@prueba.co', '3157770002')) === ca, 'mismo correo con otro celular: el mismo código, no otro premio');

// ---------- 6) Otra cuenta no ve esta tienda ----------
const intr = await mk(await b.createBrowserContext());
await intr.goto(BASE); await intr.evaluate(s => { localStorage.clear(); localStorage.setItem('nx-server', JSON.stringify({ url: s, key: 'sb_publishable_prueba' })); localStorage.setItem('nx-owner', '1'); }, SRV);
await intr.goto(BASE); await sleep(800);
await click(intr, '.gate-links button', 'Crear cuenta nueva'); await sleep(200);
await typeIn(intr, 'Correo', 'otro@prueba.co'); await typeIn(intr, 'Contraseña', 'otra-clave-456');
await click(intr, '.gate-form button', 'Crear cuenta');
ok(await waitText(intr, 'Crea tu tienda'), 'otra cuenta entra y NO ve la tienda de Café Aurora (le pide crear la suya)');
const leak = await intr.evaluate(async s => { const r = await fetch(s + '/rest/v1/records?select=data', { headers: { apikey: 'x', Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('nx-auth')).access_token } }); return (await r.json()).length; }, SRV);
ok(leak === 0, 'pedir los pedidos directo a la API con otra cuenta devuelve 0 filas');

// ---------- 7) Recargar el panel conserva todo ----------
await owner.goto(BASE + '#/'); await owner.reload();
ok(await waitText(owner, 'Guardado en el servidor', 8000), 'al recargar, el panel abre con la sesión guardada');

console.log(`\n${fails ? fails + ' FALLAS' : 'FASE 5 E2E OK'} · errores: ${errors.length ? [...new Set(errors)].join(' | ') : 'ninguno'}`);
await b.close();
process.exit(fails ? 1 : 0);
