// Prueba Nexo Web en Chrome contra un Supabase local (fakebase): dueño, asesora invitada, clienta con cuenta y QR.
// Uso: node pruebas/nexoweb.mjs   (compila antes con «npx vite build»). Fotos: SHOTS=carpeta
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { puppeteer } from './base.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const FB = 54391, WEB = 4391, SHOTS = process.env.SHOTS;
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const procs = [];
const start = (cmd, args, ready) => new Promise((res, rej) => {
  const p = spawn(cmd, args, { cwd: ROOT, shell: process.platform === 'win32' }); procs.push(p);
  const t = setTimeout(() => rej(new Error('no arrancó: ' + cmd)), 60000);
  const on = d => { if (String(d).includes(ready)) { clearTimeout(t); res(p); } };
  p.stdout.on('data', on); p.stderr.on('data', on);
});
const cleanup = () => procs.forEach(p => { try { process.platform === 'win32' ? spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']) : p.kill(); } catch { /* */ } });
process.on('exit', cleanup);

await start('node', ['pruebas/fakebase.mjs', ROOT, FB], 'fakebase en');
await start('npx', ['vite', 'preview', '--port', WEB, '--strictPort'], String(WEB));
const sql = async q => { const r = await fetch(`http://localhost:${FB + 1}`, { method: 'POST', body: q }); const j = await r.json(); if (!r.ok) throw new Error(j.message); return j; };
const U = { due: '11111111-1111-4111-8111-111111111111', ana: '22222222-2222-4222-8222-222222222222', carla: '33333333-3333-4333-8333-333333333333' };
await sql(`insert into auth.users values ('${U.due}', 'lucas@nexlora.co', 'clave-123'), ('${U.ana}', 'ana@nexlora.co', 'clave-123'), ('${U.carla}', 'carla@correo.co', 'clave-123')`);
const [shop] = await sql(`insert into public.shops (owner_id, slug, name) values ('${U.due}', 'nexlora-3d', 'Nexlora 3D') returning id, code`);
await sql(`insert into public.shop_admin (shop_id, data) values ('${shop.id}', '{}')`);
await sql(`insert into public.nexo_profiles (user_id, name) values ('${U.due}', 'Lucas'), ('${U.ana}', 'Ana Ruiz'), ('${U.carla}', 'Carla Gómez')`);

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const BASE = `http://localhost:${WEB}/`;
async function person(movil = false) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  if (process.env.NET) p.on('response', async r => { if (r.status() >= 400) console.log('NET', r.status(), r.request().method(), r.url().slice(0, 120), (await r.text().catch(() => '')).slice(0, 200), r.request().postData()?.slice(0, 150)); });
  p.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/realtime|websocket|WebSocket|Failed to load resource|ERR_CONNECTION_REFUSED/i.test(t)) p.errs.push(t); });
  await p.setViewport(movil ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1366, height: 860 });
  // Antes de cualquier script de la página: nunca tocar el Supabase real
  await p.evaluateOnNewDocument(fb => { if (location.protocol === 'http:') localStorage.setItem('nx-server', JSON.stringify({ url: fb, key: 'sb_publishable_prueba' })); }, `http://localhost:${FB}`);
  await p.setRequestInterception(true);
  p.on('request', r => { const u = r.url(); if (/supabase\.co/.test(u)) { p.errs.push('pidió al Supabase real: ' + u); r.abort(); } else r.continue(); });
  return p;
}
const go = async (p, hash = '') => { await p.goto('about:blank'); await p.goto(BASE + 'nexo.html' + hash, { waitUntil: 'networkidle2' }); await sleep(500); };
const login = async (p, email) => {
  await p.waitForSelector('input[type=email]');
  await p.type('input[type=email]', email); await p.type('input[type=password]', 'clave-123');
  await p.click('.nx-auth-box form button.nx-btn');
  await p.waitForFunction(() => !document.querySelector('.nx-auth'), { timeout: 10000 }).catch(() => {}); await sleep(800);
};
const text = p => p.evaluate(() => document.body.innerText);
const clickText = async (p, sel, t) => { const ok2 = await p.evaluate((s, x) => { const el = [...document.querySelectorAll(s)].find(e => e.innerText.includes(x) || e.getAttribute('aria-label') === x || e.title === x); if (el) el.click(); return !!el; }, sel, t); if (!ok2) throw new Error(`no encontré «${t}» en ${sel}`); await sleep(500); };
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });

try {
  // 1) Dueño entra y ve su app de equipo
  const due = await person();
  await go(due);
  ok((await text(due)).includes('Entrar con el celular'), 'la pantalla de entrada ofrece QR en el computador');
  await shot(due, '01-entrar');
  await login(due, 'lucas@nexlora.co');
  const rail = await due.$$eval('.nx-rail button', b => b.map(x => x.getAttribute('aria-label')));
  ok(['Chats de la tienda', 'Mis chats', 'Tareas', 'Equipo y tienda', 'Difusiones', 'Ajustes'].every(x => rail.includes(x)), 'el dueño ve chats, mis chats, tareas, equipo, difusiones y ajustes');

  // 2) Equipo: código de la tienda + invitación con QR
  await clickText(due, '.nx-rail button', 'Equipo y tienda');
  ok((await text(due)).includes(shop.code), 'muestra el código de la tienda ' + shop.code);
  ok(await due.$$eval('.nx-qr svg', s => s.length) >= 1, 'muestra el QR para que los clientes le escriban a la tienda');
  await due.type('.nx-card input[placeholder="Nombre (opcional)"]', 'Ana');
  await clickText(due, 'button', 'Crear invitación'); await sleep(600);
  const link = await due.$eval('.nx-invite code', () => null).catch(() => null);
  const tok = (await sql(`select count(*)::int n from public.shop_invites`))[0].n;
  ok(tok === 1 && await due.$('.nx-invite .nx-qr'), 'crea la invitación con enlace y QR');
  const inviteUrl = await due.evaluate(() => { let u = ''; const orig = navigator.clipboard?.writeText; return u; });
  await shot(due, '02-equipo');
  // El enlace real está en el estado de la página: lo leemos del botón «Copiar»
  const invLink = await due.evaluate(async () => { let got = ''; navigator.clipboard.writeText = t => { got = t; return Promise.resolve(); }; [...document.querySelectorAll('.nx-invite button')].find(b => b.innerText.includes('Copiar'))?.click(); await new Promise(r => setTimeout(r, 50)); return got; });
  ok(/#\/unirse\?t=[0-9a-f]{64}$/.test(invLink), 'el enlace de invitación tiene un token de un solo uso');

  // 3) Ana abre la invitación, entra y se une
  const ana = await person();
  await go(ana, invLink.slice(invLink.indexOf('#')));
  ok((await text(ana)).includes('Inicia sesión para continuar'), 'sin sesión, la invitación pide entrar');
  await login(ana, 'ana@nexlora.co');
  { const tx = await text(ana); ok(tx.includes('Te invitaron a Nexlora 3D'), 'después de entrar ve la invitación a la tienda' + (tx.includes('Te invitaron') ? '' : ' → ' + tx.slice(-400).replace(/\n/g, ' / '))); }
  await clickText(ana, 'button', 'Unirme'); await sleep(1500);
  ok(await ana.$('.nx-rail button[aria-label="Chats de la tienda"]') && !await ana.$('.nx-rail button[aria-label="Difusiones"]'), 'Ana ya es asesora: ve los chats pero no las difusiones');

  // 4) Carla (clienta, celular) abre el QR de la tienda → chat
  const carla = await person(true);
  await go(carla, `#/tienda/${shop.code}`);
  await login(carla, 'carla@correo.co'); await sleep(1000);
  const conf = await text(carla);
  ok(conf.includes('¿Escribirle a Nexlora 3D?') && conf.includes('carla@correo.co'), 'antes de abrir el chat le dice qué datos verá la tienda');
  ok((await sql(`select count(*)::int n from public.chat_threads`))[0].n === 0, 'y no crea nada hasta que ella confirme');
  await clickText(carla, 'button', 'Abrir chat'); await sleep(1200);
  ok((await text(carla)).includes('Nexlora 3D'), 'al confirmar, la clienta llega al chat con la tienda');
  ok(!await carla.$('.nx-rail button[aria-label="Chats de la tienda"]'), 'la clienta no ve nada del equipo');
  await carla.waitForSelector('.nx-composer textarea');
  await carla.type('.nx-composer textarea', 'Hola, ¿tienen la lámpara luna?'); await carla.keyboard.press('Enter'); await sleep(1200);
  const th = (await sql(`select id, unread, name, contact from public.chat_threads where customer_id = '${U.carla}'`))[0];
  ok(th && th.unread === 1 && th.name === 'Carla Gómez' && th.contact.account === true, 'el mensaje llega a la tienda con nombre y correo verificado');
  await shot(carla, '03-clienta-celular');

  // 5) Ana atiende: abre, responde, nota interna, se asigna, etiqueta y tarea
  await go(ana); await sleep(800);
  ok((await text(ana)).includes('Carla Gómez'), 'el chat de Carla aparece en la bandeja de Ana');
  ok(await ana.$eval('.nx-item .nx-badge', b => b.innerText).catch(() => '') === '1', 'con 1 mensaje sin leer');
  await clickText(ana, '.nx-item', 'Carla Gómez'); await sleep(900);
  ok((await text(ana)).includes('lámpara luna'), 'Ana ve el mensaje de Carla');
  ok((await sql(`select unread from public.chat_threads where id = '${th.id}'`))[0].unread === 0, 'al abrirlo se marca leído');
  ok(!await ana.$('.nx-item .nx-badge'), 'y la bandeja quita el contador al instante');
  await ana.type('.nx-composer textarea', '¡Hola Carla! Sí, la tenemos en blanco y en madera.'); await ana.keyboard.press('Enter'); await sleep(1200);
  await clickText(ana, '.nx-modes button', 'Nota interna');
  await ana.type('.nx-composer textarea', 'Cliente frecuente, ofrecerle envío gratis'); await ana.keyboard.press('Enter'); await sleep(1000);
  const msgs = await sql(`select dir, body, sender from public.chat_messages where thread_id = '${th.id}' order by id`);
  ok(msgs.some(m => m.dir === 'out' && m.sender === U.ana) && msgs.some(m => m.dir === 'note'), 'la respuesta queda firmada por Ana y la nota como interna');
  await ana.select('select[aria-label="Asignar a"]', U.ana); await sleep(700);
  if (!await ana.$('.nx-side')) await clickText(ana, 'button', 'Datos del cliente');
  await ana.type('.nx-side input[placeholder^="vip"]', 'vip'); await clickText(ana, '.nx-side button', 'Agregar');
  await ana.type('.nx-side .nx-taskadd input[placeholder^="Ej."]', 'Enviar fotos de la lámpara'); await clickText(ana, '.nx-side button', 'Tarea'); await sleep(800);
  const t2 = (await sql(`select assignee, tags from public.chat_threads where id = '${th.id}'`))[0];
  ok(t2.assignee === U.ana && t2.tags.includes('vip'), 'Ana se asignó el chat y le puso la etiqueta vip');
  ok((await sql(`select count(*)::int n from public.chat_tasks where thread_id = '${th.id}'`))[0].n === 1, 'la tarea queda ligada al chat');
  await shot(ana, '04-asesora-chat');

  // 5b) Ana reacciona al mensaje de Carla (tiene cuenta, así que lo ve)
  await ana.$eval('.nx-row.in .nx-react-btn', b => b.click()); await sleep(200);
  await shot(ana, '04b-reaccion-elegir');
  await ana.$eval('.nx-reactpick button[aria-label$="❤️"]', b => b.click()); await sleep(800);
  ok((await sql(`select reaction from public.chat_messages where thread_id = '${th.id}' and dir = 'in' order by id limit 1`))[0].reaction === '❤️' && !!await ana.$('.nx-row.in .nx-reaction'), 'Ana reacciona con ❤️ y queda guardado');
  ok(!await ana.$('.nx-row.out .nx-react-btn'), 'no se puede reaccionar a los mensajes propios');

  // 6) Carla ve la respuesta, nunca la nota
  await go(carla); await sleep(600);
  await clickText(carla, '.nx-item', 'Nexlora 3D'); await sleep(900);
  const ct = await text(carla);
  ok(ct.includes('blanco y en madera') && !ct.includes('envío gratis'), 'Carla ve la respuesta y NO la nota interna');
  ok(await carla.$eval('.nx-reaction', e => e.textContent).catch(() => '') === '❤️' && !await carla.$('.nx-react-btn'), 'Carla ve la reacción de la tienda');
  await shot(carla, '05-clienta-respuesta');

  // 6b) Un enlace para «reclamar» un chat ajeno no se acepta
  await go(carla, `#/reclamar?s=nexlora-3d&h=00000000-0000-4000-8000-000000000000&t=${'a'.repeat(48)}`);
  ok((await text(carla)).includes('no es de este navegador'), 'no deja pasar a su cuenta un chat que empezó otra persona');

  // 7) Tareas del dueño
  await go(due); await clickText(due, '.nx-rail button', 'Tareas'); await clickText(due, '.nx-filters button', 'Todas');
  ok((await text(due)).includes('Enviar fotos de la lámpara'), 'el dueño ve la tarea que creó Ana');

  // 8) Entrar con QR: el computador muestra el código, el celular de Lucas lo aprueba
  const pc = await person();
  await go(pc); await sleep(2500);
  const qr = (await sql(`select id from public.nexo_qr order by created_at desc limit 1`))[0];
  ok(!!qr && await pc.$('.nx-qrlogin .nx-qr svg'), 'el computador muestra un QR nuevo');
  const cel = await person(true);
  await go(cel); await login(cel, 'lucas@nexlora.co');
  await go(cel, `#/vincular?id=${qr.id}`); await sleep(800);
  ok((await text(cel)).includes('¿Entrar en este computador?') && (await text(cel)).includes('Chrome'), 'el celular pregunta antes de aprobar y muestra el navegador');
  await sleep(2500);
  ok((await text(pc)).includes('Escaneado'), 'el computador avisa que ya lo escanearon');
  await clickText(cel, 'button', 'Aprobar');
  const entro = await pc.waitForSelector('.nx-rail button[aria-label="Chats de la tienda"]', { timeout: 12000 }).then(() => true).catch(() => false);
  ok(entro, 'el computador entró a la cuenta de Lucas sin escribir la clave' + (entro ? '' : ' → pc: ' + (await text(pc)).slice(-300) + ' | cel: ' + (await text(cel)).slice(-200) + ' | qr: ' + JSON.stringify(await sql(`select seen, approved_by, done from public.nexo_qr where id = '${qr.id}'`))));
  await shot(pc, '06-qr-entro');

  // 9) Celular: vista de una columna
  await go(carla); await sleep(500);
  const cols = await carla.evaluate(() => getComputedStyle(document.querySelector('.nx-app')).gridTemplateRows);
  ok(cols.split(' ').length === 2, 'en el celular la barra de secciones va abajo');

  // 10) App instalable (PWA): manifiesto, íconos y service worker
  const pwa = await due.evaluate(async () => {
    const href = document.querySelector('link[rel=manifest]')?.href; const m = await (await fetch(href)).json();
    const icons = await Promise.all(m.icons.map(async i => (await fetch(new URL(i.src, href))).ok));
    const reg = await navigator.serviceWorker.getRegistration('./sw.js');
    return { name: m.short_name, start: m.start_url, display: m.display, icons: icons.every(Boolean), maskable: m.icons.some(i => i.purpose === 'maskable'), big: m.icons.some(i => i.sizes === '512x512'), sw: !!reg?.active || !!reg?.installing || !!reg?.waiting };
  });
  ok(pwa.name === 'Nexo' && pwa.display === 'standalone' && pwa.icons && pwa.maskable && pwa.big && pwa.sw, 'Nexo es instalable como app (manifiesto, íconos y service worker): ' + JSON.stringify(pwa));
  await go(due); await clickText(due, '.nx-rail button', 'Ajustes');
  ok((await text(due)).includes('App de Nexo'), 'Ajustes explica cómo instalar Nexo');

  // 12) Olvidé mi contraseña: pide el enlace y, al volver con él, crea una nueva y entra con ella
  { const np = await person(); await go(np); await clickText(np, 'button', '¿Olvidaste tu contraseña?');
    await np.type('input[type=email]', 'lucas@nexlora.co'); await clickText(np, 'button', 'Enviarme el enlace'); await sleep(900);
    ok((await text(np)).includes('te llegó un enlace'), 'Olvidé mi contraseña envía el enlace al correo'); await np.close(); }
  { const ap = await person(); await ap.goto(BASE + 'nexo.html', { waitUntil: 'networkidle2' });
    await ap.type('input[type=email]', 'ana@nexlora.co'); await ap.type('input[type=password]', 'clave-123'); await clickText(ap, 'button', 'Entrar'); await sleep(1200);
    await ap.goto('about:blank'); await ap.goto(BASE + 'nexo.html?type=recovery', { waitUntil: 'networkidle2' }); await sleep(900);
    ok(!(await text(ap)).includes('Crea tu contraseña nueva'), 'escribir ?type=recovery a mano NO abre el cambio de contraseña'); await ap.close(); }
  { const lucasPide = await person(); await lucasPide.goto(BASE + 'nexo.html?type=recovery', { waitUntil: 'networkidle2' }); await sleep(600);
    ok(!(await text(lucasPide)).includes('Crea tu contraseña nueva'), 'ni siquiera si la cuenta pidió el enlace hace poco: hace falta el enlace mismo'); await lucasPide.close(); }
  // El enlace real: Supabase vuelve a Nexo con #access_token=…&type=recovery (token con amr «recovery»)
  const tk = await (await fetch(`http://localhost:${FB}/prueba/token-recuperacion?email=lucas@nexlora.co`)).json();
  await due.goto('about:blank'); await due.goto(BASE + `nexo.html#access_token=${tk.access_token}&refresh_token=${tk.refresh_token}&expires_in=3600&expires_at=${Math.floor(Date.now() / 1000) + 3600}&token_type=bearer&type=recovery`, { waitUntil: 'networkidle2' }); await sleep(1200);
  ok((await text(due)).includes('Crea tu contraseña nueva'), 'el enlace abre «Crea tu contraseña nueva»');
  { const ins = await due.$$('input[type=password]'); await ins[0].type('ClaveNueva2026'); await ins[1].type('ClaveNueva2026'); }
  await clickText(due, 'button', 'Guardar y entrar'); await sleep(1200);
  ok((await sql("select password from auth.users where email = 'lucas@nexlora.co'"))[0].password === 'ClaveNueva2026', 'la contraseña nueva queda guardada');
  ok(!(await text(due)).includes('Crea tu contraseña nueva'), 'y entra a Nexo');

  // 11) Niveles: el dueño pasa a Ana a «Solo lectura» y ella ya no puede responder
  await go(due); await clickText(due, '.nx-rail button', 'Equipo y tienda'); await sleep(600);
  ok((await text(due)).includes('Qué puede hacer cada nivel'), 'Equipo muestra qué puede hacer cada nivel');
  await due.select('.nx-member select', 'lector'); await sleep(1500);
  ok((await sql(`select role from public.shop_members where user_id = '${U.ana}'`))[0].role === 'lector', 'el dueño cambia el nivel de Ana a Solo lectura');
  ok((await sql(`select assignee from public.chat_threads where id = '${th.id}'`))[0].assignee === null, 'sus chats asignados quedan libres');
  await go(ana); await sleep(800); await clickText(ana, '.nx-item', 'Carla Gómez'); await sleep(900);
  ok(!!await ana.$('.nx-readonly') && !await ana.$('.nx-composer'), 'Ana (lectora) ve el chat pero no tiene dónde escribir');
  ok(!await ana.$('.nx-task button[aria-label="Borrar tarea"]'), 'y no ve botones para borrar tareas');
  await shot(ana, '08-lectora');
  await go(due); await clickText(due, '.nx-rail button', 'Equipo y tienda'); await sleep(600); await shot(due, '07-niveles');
  // Celular del dueño (como la app instalada)
  await due.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await go(due); await sleep(800); await shot(due, '09-celular-bandeja');
  await clickText(due, '.nx-item', 'Carla Gómez'); await sleep(900); await shot(due, '10-celular-chat');

  for (const [n, p] of [['dueño', due], ['Ana', ana], ['Carla', carla], ['computador', pc], ['celular', cel]]) ok(!p.errs.length, `sin errores (${n}): ${p.errs.slice(0, 3).join(' | ')}`);
} catch (e) { ok(false, 'la prueba se cayó: ' + e.message); }
await browser.close(); cleanup();
console.log(fails ? `\n${fails} FALLARON` : '\nNEXO WEB OK');
process.exit(fails ? 1 : 0);
