// Prueba Nexlora Business en Chrome contra un Supabase local (fakebase): dueño en computador y asesora en celular.
// Uso: npx vite build && node pruebas/businessweb.mjs   Fotos: SHOTS=carpeta   Puertos: 4395 / 54395
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { puppeteer } from './base.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const FB = +(process.env.FB || 54395), WEB = +(process.env.WEB || 4395), SHOTS = process.env.SHOTS;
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
const U = { due: '11111111-1111-4111-8111-111111111111', ana: '22222222-2222-4222-8222-222222222222', sofi: '44444444-4444-4444-8444-444444444444' };
await sql(`insert into auth.users (id, email, password) values ('${U.due}', 'lucas@nexlora.co', 'clave-123'), ('${U.ana}', 'ana@nexlora.co', 'clave-123'), ('${U.sofi}', 'sofi@nexlora.co', 'clave-123')`);
const [shop] = await sql(`insert into public.shops (owner_id, slug, name) values ('${U.due}', 'nexlora-3d', 'Nexlora 3D') returning id, code`);
await sql(`insert into public.shop_admin (shop_id, data) values ('${shop.id}', '{"settings":{"nexo":{"whatsapp":{"replyOnly":true,"freeLimit":1000}}},"customers":[{"id":"c1","name":"Marta Ruiz","phone":"315 000 2222","tags":["vip"]},{"id":"c2","name":"Laura G.","phone":"3001112233"},{"id":"c3","name":"=HYPERLINK(1)","email":"x@y.co"}]}')`);
await sql(`insert into public.nexo_profiles (user_id, name) values ('${U.due}', 'Lucas'), ('${U.ana}', 'Ana Ruiz'), ('${U.sofi}', 'Sofía')`);
await sql(`insert into public.shop_members (shop_id, user_id, role, name, email) values ('${shop.id}', '${U.ana}', 'agente', 'Ana Ruiz', 'ana@nexlora.co'), ('${shop.id}', '${U.sofi}', 'supervisor', 'Sofía', 'sofi@nexlora.co')`);
// Clientes que escriben por WhatsApp e Instagram, y un pedido de la tienda
await sql(`select public.nexo_inbound('${shop.id}', 'whatsapp', '573001112233', 'Laura Gómez', 'Hola, ¿tienen el llavero de dragón en azul?', 'w1', '{}')`);
await sql(`select public.nexo_inbound('${shop.id}', 'whatsapp', '573209998877', 'Camilo', '¿Hacen envíos a Cali?', 'w2', '{}')`);
await sql(`select public.nexo_inbound('${shop.id}', 'instagram', '17841400000001', 'Vale 3D', 'Me encantó su último reel 😍', 'i1', '{}')`);
await sql(`insert into public.records (shop_id, kind, id, data) values ('${shop.id}', 'orders', 'o1', '{"number":1001,"total":89000,"payment":"pagado","customer":{"name":"Laura Gómez","phone":"3001112233"},"items":[{"title":"Llavero dragón","qty":2}],"createdAt":"${new Date().toISOString()}","utm":{"source":"instagram","medium":"paid"}}')`);

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const BASE = `http://localhost:${WEB}/`;
async function person(movil = false) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  if (process.env.NET) p.on('response', async r => { if (r.status() >= 400) console.log('NET', r.status(), r.request().method(), r.url().slice(0, 140), (await r.text().catch(() => '')).slice(0, 200)); });
  p.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/realtime|websocket|WebSocket|Failed to load resource|ERR_CONNECTION_REFUSED/i.test(t)) p.errs.push(t); });
  p.on('dialog', d => d.accept());
  await p.setViewport(movil ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1366, height: 860 });
  await p.evaluateOnNewDocument(fb => { if (location.protocol === 'http:') localStorage.setItem('nx-server', JSON.stringify({ url: fb, key: 'sb_publishable_prueba' })); }, `http://localhost:${FB}`);
  await p.setRequestInterception(true);
  p.on('request', r => { const u = r.url(); if (/supabase\.co/.test(u)) { p.errs.push('pidió al Supabase real: ' + u); r.abort(); } else r.continue(); });
  return p;
}
const open = async (p, hash = '#/inicio') => { await p.goto(BASE + 'business.html' + hash, { waitUntil: 'networkidle2' }); await sleep(700); };
const nav = async (p, hash) => { await p.evaluate(h => { location.hash = h; }, hash); await sleep(900); };
const login = async (p, email) => {
  await p.waitForSelector('input[type=email]');
  await p.type('input[type=email]', email); await p.type('input[type=password]', 'clave-123');
  await p.click('.bz-auth-box form button.bz-btn');
  await p.waitForFunction(() => !document.querySelector('.bz-auth'), { timeout: 10000 }).catch(() => {}); await sleep(1500);
};
const text = p => p.evaluate(() => document.body.innerText);
const clickText = async (p, sel, t) => { const found = await p.evaluate((s, x) => { const el = [...document.querySelectorAll(s)].find(e => e.innerText.trim().includes(x) || e.getAttribute('aria-label') === x); if (el) el.click(); return !!el; }, sel, t); if (!found) throw new Error(`no encontré «${t}» en ${sel}`); await sleep(600); };
const setVal = (p, sel, v) => p.evaluate((s, val) => { const el = document.querySelector(s); if (!el) return false; const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true; }, sel, v);
const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
const overflow = p => p.evaluate(() => [...document.querySelectorAll('.bz-page *, .bz-split *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 2 && !e.closest('.bz-board, .bz-chips.scroll'); }).map(e => e.className || e.tagName).slice(0, 5));

try {
  // 1) Entrar
  const due = await person();
  await open(due);
  ok((await text(due)).includes('Todo tu negocio, en un solo lugar.'), 'pantalla de entrada de Business');
  await shot(due, 'b01-entrar');
  await login(due, 'lucas@nexlora.co');
  const navs = await due.$$eval('.bz-side .bz-nav', a => a.map(x => x.innerText.trim()));
  ok(['Inicio', 'Bandeja', 'Contactos', 'Ventas', 'Tareas', 'Publicar', 'Difusiones', 'Social', 'Estadísticas', 'Ajustes'].every(x => navs.some(n => n.startsWith(x))), 'el dueño ve las 10 secciones');

  // 2) Inicio
  const home = await text(due);
  ok(/Esperando respuesta\s*3/.test(home), 'Inicio: 3 clientes esperando respuesta');
  ok(home.includes('Ventas de hoy') && home.includes('$89 mil'), 'Inicio: ventas de hoy para el dueño');
  ok(home.includes('de 1.000 respuestas gratis') && home.includes('Solo responder'), 'Inicio: cupo gratis de WhatsApp');
  ok(home.includes('Laura Gómez') && home.includes('Vale 3D'), 'Inicio: lista de chats por responder');
  await shot(due, 'b02-inicio');

  // 3) Bandeja con el botón al contacto
  await clickText(due, '.bz-row', 'Laura Gómez'); await sleep(1200);
  ok(due.url().includes('#/bandeja/'), 'desde Inicio se abre el chat en la bandeja');
  ok((await text(due)).includes('Ver contacto completo'), 'la ficha del chat lleva al contacto completo');
  await shot(due, 'b03-bandeja');
  await clickText(due, 'button', 'Crear oportunidad de venta'); ok(await due.$eval('.bz-sheet input', e => e.value) === 'Venta a Laura Gómez', 'desde el chat se crea una oportunidad del cliente'); await clickText(due, '.bz-sheet-f button', 'Cancelar');
  await clickText(due, '.bz-contact-cta', 'Ver contacto completo'); await sleep(1500);

  // 4) Contacto: pedidos, nota, etiqueta, oportunidad
  let t4 = await text(due);
  ok(due.url().includes('#/contactos/') && t4.includes('Pedido #1001') && t4.includes('1 pedido'), 'el contacto muestra su pedido de la tienda (por su WhatsApp verificado)');
  await setVal(due, 'textarea[aria-label="Nota interna"]', 'Quiere 20 llaveros para su empresa en enero'); await sleep(200);
  await clickText(due, 'button', 'Guardar nota'); await sleep(800);
  ok((await text(due)).includes('Quiere 20 llaveros') && (await sql(`select by_name from public.biz_notes`))[0]?.by_name === 'Lucas', 'guarda la nota con el autor que pone el servidor');
  await due.type('input[aria-label="Nueva etiqueta"]', 'mayorista'); await due.keyboard.press('Enter'); await sleep(900);
  ok((await sql(`select tags from public.biz_contacts where name = 'Laura Gómez'`))[0]?.tags?.includes('mayorista'), 'agrega la etiqueta');
  await clickText(due, 'button', 'Nueva'); await sleep(500);
  await setVal(due, '.bz-sheet input[inputmode="numeric"]', '850000');
  await clickText(due, '.bz-sheet-f button', 'Guardar'); await sleep(900);
  ok((await sql(`select count(*)::int n from public.biz_deals where value = 850000`))[0].n === 1, 'crea una oportunidad desde el contacto');
  await shot(due, 'b04-contacto');

  // 5) Contacto a mano + lista
  await nav(due, '#/contactos');
  ok(await due.$$eval('.bz-split-list .bz-row', r => r.length) === 3, 'la lista tiene un contacto por persona (3)');
  await clickText(due, 'button', 'Nuevo');
  await setVal(due, '.bz-sheet input[required]', 'Pedro Pérez'); await setVal(due, '.bz-sheet input[inputmode="tel"]', '310 555 0000');
  await clickText(due, '.bz-sheet-f button', 'Crear contacto'); await sleep(1000);
  ok((await sql(`select phones from public.biz_contacts where name = 'Pedro Pérez'`))[0]?.phones?.[0] === '+573105550000', 'crea un contacto a mano con el celular normalizado');
  await shot(due, 'b05-contactos');
  // Rondas 61-79: tildes, repetidos, errores a la vista, seguimiento
  await setVal(due, 'input[aria-label="Buscar contactos"]', 'gomez'); await sleep(300);
  ok(await due.$$eval('.bz-split-list .bz-row', r => r.length) === 1, 'buscar «gomez» sin tilde encuentra a Laura Gómez');
  await setVal(due, 'input[aria-label="Buscar contactos"]', ''); await sleep(200);
  await clickText(due, 'button', 'Nuevo'); await setVal(due, '.bz-sheet input[inputmode="tel"]', '+57 300 1112233'); await sleep(300);
  ok((await text(due)).includes('Ya existe Laura Gómez'), 'al crear un contacto avisa si el celular ya existe');
  let avisos = 0; due.on('dialog', d => { if (d.message().includes('sin guardar')) avisos++; });
  await due.keyboard.press('Escape'); await sleep(300);
  ok(avisos === 1 && !(await due.$('.bz-sheet')), 'cerrar con algo escrito pide confirmar');
  await clickText(due, '.bz-split-detail button', 'Editar'); await setVal(due, '.bz-sheet .bz-field:nth-of-type(3) input', 'esto no es correo'); await clickText(due, '.bz-sheet-f button', 'Guardar');
  ok(await due.$eval('.bz-sheet', e => e.innerText.includes('no parece un correo')), 'el error de «Editar contacto» se ve en la misma ventana');
  for (let i = 0; i < 12; i++) await due.keyboard.press('Tab');
  ok(await due.evaluate(() => document.querySelector('.bz-sheet').contains(document.activeElement)), 'el Tab se queda dentro de la ventana abierta');
  await clickText(due, '.bz-sheet-f button', 'Cancelar');
  await clickText(due, '.bz-split-list .bz-row', 'Laura Gómez'); await sleep(900);
  await clickText(due, 'button', 'En 3 días'); await sleep(600);
  { const [tk] = await sql(`select title, thread_id, extract(day from due_at - now())::int d from public.chat_tasks`);
    ok(tk?.title === 'Escribirle a Laura Gómez' && tk.thread_id && tk.d >= 1 && tk.d <= 3 && (await text(due)).includes('Escribirle a Laura Gómez'), 'la ficha crea un recordatorio unido al chat'); }
  await clickText(due, 'a.bz-row', 'Venta a Laura'); await sleep(300);
  ok(await due.$eval('.bz-sheet input[inputmode="numeric"]', e => e.value) === '850.000', 'desde la ficha se edita la oportunidad y el valor lleva puntos');
  await clickText(due, '.bz-sheet-f button', 'Cancelar');
  await nav(due, '#/inicio'); ok(/1 pendientes?/.test(await text(due)), 'Inicio cuenta el recordatorio');
  await clickText(due, 'button', 'Marcar hecha: Escribirle a Laura Gómez'); await sleep(500);
  ok((await sql(`select done from public.chat_tasks`))[0].done === true, 'desde Inicio se marca una tarea como hecha'); await sql(`update public.chat_tasks set done = false`);

  // 6) Ventas: mover a Ganado
  await nav(due, '#/ventas');
  ok((await text(due)).includes('Venta a Laura Gómez'), 'el embudo muestra la oportunidad');
  await due.select('.bz-deal select', 'ganado'); await sleep(1000);
  ok(!!(await sql(`select won_at from public.biz_deals`))[0]?.won_at, 'mover a Ganado anota la venta');
  await sql(`alter table public.biz_deals disable trigger biz_deal_touch`);
  await sql(`insert into public.biz_deals (shop_id, title, value, stage, updated_at) select shop_id, 'Cotización colegio', 400000, 'cotizado', now() - interval '10 days' from public.biz_deals limit 1`);
  await sql(`alter table public.biz_deals enable trigger biz_deal_touch`);
  await due.reload(); await sleep(1500); await nav(due, '#/ventas');
  ok((await text(due)).includes('Sin moverse hace 10 días'), 'Ventas avisa de las oportunidades quietas hace más de 7 días');
  ok(await due.evaluate(() => { const b = document.querySelector('.bz-board'); const h = document.querySelector('.bz-page h1').getBoundingClientRect().left; const c = b.querySelector('.bz-col').getBoundingClientRect().left; return b.scrollWidth <= b.clientWidth + 1 && Math.abs(h - c) < 3; }), 'en el computador caben todas las etapas, alineadas con el título');
  ok(await due.$eval('.bz-deal-chat', e => e.getAttribute('href').startsWith('#/bandeja/')), 'la tarjeta lleva al chat del cliente');
  { const edit = await due.$$('.bz-deal button[aria-label="Editar"]'); await edit[0].click(); await sleep(300); await clickText(due, '.bz-sheet-f button', 'Guardar'); await sleep(700);
    ok((await sql(`select owner from public.biz_deals where title = 'Cotización colegio'`))[0].owner === null, 'editar una oportunidad sin responsable no la asigna a quien la edita');
    await sql(`alter table public.biz_deals disable trigger biz_deal_touch`); await sql(`update public.biz_deals set updated_at = now() - interval '10 days' where title = 'Cotización colegio'`); await sql(`alter table public.biz_deals enable trigger biz_deal_touch`); await due.reload(); await sleep(1500); }
  await nav(due, '#/inicio'); await sleep(600);
  { const ti = await text(due); ok(ti.includes('Ventas por seguir') && ti.includes('Cotización colegio'), 'Inicio muestra las ventas por seguir'); }
  await nav(due, '#/ventas');
  await shot(due, 'b06-ventas');
  { const sel = await due.$('.bz-col[aria-label="Cotizado"] select'); await sql(`update public.biz_deals set contact_id = (select id from public.biz_contacts where name = 'Camilo') where title = 'Cotización colegio'`); await due.reload(); await sleep(1500);
    await due.select('.bz-col[aria-label="Cotizado"] select', 'perdido'); await sleep(700); await shot(due, 'b15-perdida'); await clickText(due, '.bz-sheet button', 'Precio'); await sleep(600);
    ok((await sql(`select body from public.biz_notes where body like 'Venta perdida%'`))[0]?.body === 'Venta perdida «Cotización colegio»: Precio', 'al perder una venta se guarda el motivo en la ficha');
    await due.select('.bz-col[aria-label="Perdido"] select', 'cotizado'); await sleep(500); }

  // 7) Publicar
  await nav(due, '#/publicar');
  ok((await text(due)).includes('Aún no hay redes conectadas'), 'avisa que se puede programar antes de conectar redes');
  await clickText(due, 'button', 'Nueva publicación');
  await setVal(due, '.bz-sheet textarea', '¡Nuevos llaveros de dragón en 6 colores! 🐉 Pídelos por WhatsApp.');
  const tomorrow = new Date(Date.now() + 864e5); const pad = n => String(n).padStart(2, '0');
  await setVal(due, '.bz-sheet input[type="datetime-local"]', `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T19:00`);
  await shot(due, 'b07-editor');
  ok(/NexSocial\s*Sin conectar/.test(await text(due)), 'el editor avisa que NexSocial está sin conectar');
  await clickText(due, '.bz-net', 'NexSocial'); ok(!(await text(due)).includes('∞'), 'sin redes elegidas el contador no muestra «∞»'); await clickText(due, '.bz-net', 'NexSocial');
  await clickText(due, '.bz-sheet-f button', 'Programar'); await sleep(1000);
  ok((await sql(`select status from public.biz_posts`))[0]?.status === 'programada', 'programa la publicación');
  ok((await text(due)).includes('¡Nuevos llaveros'), 'la publicación aparece en el calendario');
  await clickText(due, '.bz-ev', 'Nuevos llaveros'); await clickText(due, '.bz-sheet-f button', 'Duplicar'); await sleep(300);
  ok(await due.$eval('.bz-sheet', e => e.innerText.includes('Copia de una publicación') && e.querySelector('textarea').value.includes('llaveros de dragón')), 'se puede duplicar una publicación'); await clickText(due, '.bz-sheet-f button', 'Guardar borrador'); await sleep(700);
  ok((await sql(`select count(*)::int n from public.biz_posts`))[0].n === 2, 'la copia queda aparte'); await sql(`delete from public.biz_posts where status = 'borrador'`);
  await shot(due, 'b08-calendario');

  // 8) Estadísticas y Ajustes
  await nav(due, '#/estadisticas'); await sleep(800);
  const t8 = await text(due);
  ok(t8.includes('Mensajes por canal') && t8.includes('WhatsApp') && t8.includes('Respuesta por asesor') && t8.includes('Embudo: de mensaje a venta'), 'estadísticas: canales, respuesta por asesor y embudo');
  ok(/Ventas que vinieron de anuncios[^\n]*1/.test(t8), 'estadísticas: cuenta la venta que vino de un anuncio');
  await shot(due, 'b09-estadisticas');
  await sql(`insert into public.records (shop_id, kind, id, data) values ('${shop.id}', 'orders', 'viejo', jsonb_build_object('number', 900, 'total', 44500, 'payment', 'pagado', 'createdAt', (now() - interval '40 days')::text))`);
  await clickText(due, 'button', '90 días'); await sleep(700); await clickText(due, 'button', '30 días'); await sleep(1000);
  ok((await text(due)).includes('▲ 100 % frente a los 30 días anteriores'), 'estadísticas compara con el periodo anterior');
  await due.click('.bz-bars button:last-child'); await sleep(200); ok((await due.$eval('.bz-bars-v', e => e.innerText)).includes('$89.000'), 'tocar una barra dice el valor del día');
  await shot(due, 'b16-comparar'); await sql(`delete from public.records where id = 'viejo'`);
  await nav(due, '#/ajustes'); await sleep(900);
  const t9 = await text(due);
  ok(t9.includes('Etapas del embudo') && t9.includes('Meta de ventas del mes') && t9.includes('Equipo y niveles') && t9.includes('Plan y facturación'), 'ajustes del dueño completos');
  await setVal(due, 'input[placeholder="envios"]', '/Envios'); await setVal(due, 'textarea[placeholder^="Hacemos"]', 'Enviamos a todo el país'); await clickText(due, 'button', 'Agregar respuesta'); await sleep(700);
  ok((await sql(`select shortcut from public.chat_quick`))[0]?.shortcut === 'envios', 'se crea una respuesta rápida desde Ajustes');
  await setVal(due, 'input[placeholder="Ej.: 5.000.000"]', '1000000'); await clickText(due, 'button', 'Guardar meta'); await sleep(800);
  await nav(due, '#/estadisticas'); await sleep(900);
  const tm = await text(due);
  ok(tm.includes('$89.000 de $1.000.000') && tm.includes('Faltan $911.000'), 'la meta del mes muestra lo vendido y lo que falta');
  await clickText(due, 'button', '7 días'); await sleep(900);
  const t7 = await text(due);
  ok(new Date().getDate() <= 7 ? t7.includes('Faltan') : t7.includes('para ver el avance de todo el mes'), 'con 7 días no muestra una meta incompleta');
  await clickText(due, 'button', '30 días'); await sleep(500);
  await nav(due, '#/ajustes'); await sleep(600);
  await shot(due, 'b10-ajustes');
  await nav(due, '#/social'); await sleep(500);
  ok((await text(due)).includes('Vale 3D'), 'Social muestra los mensajes de Instagram');
  // NexSocial conectada: Social dice la cuenta, el editor la marca sola y una que falló a medias no repite lo que ya salió
  await sql(`insert into public.nexsocial_links (shop_id, code_hash, used_at) values ('${shop.id}', 'x', now())`); await due.reload(); await sleep(2000);
  ok((await text(due)).includes('Tus publicaciones salen en @mitienda'), 'Social dice en qué cuenta de NexSocial se publica'); await shot(due, 'b17-social-nexsocial');
  await sql(`insert into public.biz_posts (shop_id, body, networks, scheduled_at, status, results) values ('${shop.id}', 'A medias', '{nexsocial,facebook}', now(), 'fallida', '{"nexsocial":{"id":"n1","url":"https://x.co"},"facebook":{"error":"token vencido"}}')`);
  await nav(due, '#/publicar'); await sleep(600); await clickText(due, 'button', 'Nueva publicación'); await sleep(300);
  ok(await due.$eval('.bz-sheet', e => /Conectada: @mitienda/.test(e.innerText) && e.querySelector('.bz-net input').checked && [...e.querySelectorAll('.bz-sheet-f button')].some(b => b.innerText.includes('Publicar ahora'))), 'con NexSocial conectada se puede publicar ahora'); await shot(due, 'b18-editor-nexsocial');
  // Fotos con otro formato que la primera: avisa en NexSocial e Instagram, no en Facebook, y se quita al sacar la foto
  const foto = (n, ratio) => ({ path: `${shop.id}/publicaciones/${n}.jpg`, mime: 'image/jpeg', name: n, ratio });
  await sql(`insert into public.biz_posts (shop_id, body, networks, scheduled_at, status, media) values ('${shop.id}', 'Formatos', '{instagram,nexsocial}', now() + interval '1 minute', 'borrador', '${JSON.stringify([foto('a', 0.8), foto('b', 1), foto('c', 0.801), foto('d', 1.778)])}')`);
  await due.reload(); await sleep(1500); await clickText(due, '.bz-ev', 'Formatos'); await sleep(400);
  const aviso = () => due.$eval('.bz-sheet', e => e.innerText.match(/Las? fotos? [^.]*recortar/)?.[0] || '');
  const red = async n => { await due.evaluate(n => [...document.querySelectorAll('.bz-sheet .bz-net')].find(x => x.innerText.startsWith(n)).querySelector('input').click(), n); await sleep(200); };
  const quitar = async i => { await due.evaluate(i => document.querySelectorAll('.bz-sheet [aria-label="Quitar foto"]')[i].click(), i); await sleep(200); };
  const a1 = await aviso(); await shot(due, 'b19-formatos');
  ok(a1 === 'Las fotos 2 y 4 tienen otro formato que la primera: NexSocial e Instagram las pueden recortar', 'avisa qué fotos tienen otro formato: ' + a1);
  await quitar(3); await red('Instagram'); const a2 = await aviso();
  ok(a2 === 'La foto 2 tiene otro formato que la primera: NexSocial la puede recortar', 'con una sola foto distinta lo dice en singular: ' + a2);
  await red('Facebook'); await red('NexSocial'); ok(await aviso() === '', 'Facebook solo no recorta: sin aviso');
  await red('NexSocial'); ok(await aviso() === a2, 'al volver a marcar NexSocial avisa otra vez'); await quitar(1); ok(await aviso() === '', 'con fotos del mismo formato no hay aviso');
  await sql(`delete from public.biz_posts where body = 'Formatos'`);
  await due.reload(); await sleep(1500); await clickText(due, '.bz-ev', 'A medias'); await sleep(400);
  ok(await due.$eval('.bz-sheet', e => e.innerText.includes('Ya salió en NexSocial: ahí no se repite') && e.innerText.includes('token vencido')), 'una que falló a medias dice qué salió y qué no');
  await sql(`delete from public.biz_posts where body = 'A medias'`); await sql(`delete from public.nexsocial_links`); await nav(due, '#/social'); await due.reload(); await sleep(1500);
  await shot(due, 'b11-social');
  // Buscador global
  await due.keyboard.down('Control'); await due.keyboard.press('k'); await due.keyboard.up('Control'); await sleep(400);
  await due.type('.bz-finder input', '300 111'); await sleep(300);
  ok((await text(due)).includes('Laura Gómez'), 'Ctrl+K encuentra a Laura por su celular');
  await shot(due, 'b12-buscar');
  await due.keyboard.press('ArrowDown'); await due.keyboard.press('ArrowUp'); await due.keyboard.press('Enter'); await sleep(900);
  ok(due.url().includes('#/contactos/'), 'Enter abre el resultado');
  await due.keyboard.down('Control'); await due.keyboard.press('k'); await due.keyboard.up('Control'); await sleep(400);
  await due.type('.bz-finder input', 'laura'); await sleep(300);
  const fop = await due.$$eval('.bz-finder-list .bz-row', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ')));
  ok(fop.some(r => r.includes('Venta a Laura') && r.includes('Ganado')), 'Ctrl+K encuentra la oportunidad con su etapa: ' + fop.join(' | '));
  await due.keyboard.press('Escape'); await sleep(200);
  await nav(due, '#/contactos?nuevo=Rosa'); ok(await due.$eval('.bz-sheet input', e => e.value) === 'Rosa', 'el buscador lleva a «Nuevo contacto» con el nombre puesto'); await clickText(due, '.bz-sheet-f button', 'Cancelar'); ok(!(await due.$('.bz-sheet')), 'cancelar el contacto nuevo cierra la ventana');
  // Tareas y Difusiones (de Nexo)
  await nav(due, '#/tareas'); ok(!!(await due.$('.bz-nexo')), 'sección Tareas');
  await setVal(due, '.nx-taskadd.wide input', 'Empacar pedido 1001'); await due.select('.nx-taskadd.wide select[aria-label="Responsable"]', U.ana); await clickText(due, '.nx-taskadd.wide button', 'Agregar'); await sleep(700);
  ok((await sql(`select assignee from public.chat_tasks where title = 'Empacar pedido 1001'`))[0]?.assignee === U.ana, 'el dueño asigna una tarea a Ana');
  await shot(due, 'b14-tareas');
  await nav(due, '#/difusiones'); ok((await text(due)).toLowerCase().includes('difusi'), 'sección Difusiones');
  await due.select('.bz-pick select', 'mayorista'); await clickText(due, '.bz-pick button', 'Usar 1 contacto'); await sleep(300);
  const lista = await due.$eval('textarea', t => t.value);
  ok(/^\+?57?3001112233, Laura Gómez$/.test(lista), 'Difusiones: «Desde contactos» llena la lista por etiqueta: ' + lista);
  await setVal(due, '.nx-form textarea', '3001112233, Laura\n+57 300 111 2233, Laura otra vez\nno-sirve\n3209998877, Camilo'); await sleep(200);
  { const td = await text(due); ok(td.includes('Enviar a 2') && td.includes('1 sin un celular válido') && td.includes('1 repetido'), 'Difusiones quita repetidos y direcciones que no sirven'); }
  await shot(due, 'b13-difusiones');
  // Traer clientes del panel
  await nav(due, '#/ajustes'); await clickText(due, 'button', 'Revisar clientes del panel'); await sleep(800);
  ok((await text(due)).includes('Traer 2 clientes'), 'propone traer 2 clientes (Laura ya existe por su celular)');
  await clickText(due, 'button', 'Traer 2 clientes'); await sleep(1500);
  ok((await sql(`select count(*)::int n from public.biz_contacts where source = 'panel'`))[0].n === 2, 'trae los clientes del panel sin repetir');
  await nav(due, '#/inicio'); await nav(due, '#/ajustes');
  { const csv = (await import('node:os')).tmpdir() + '/nx-business-prueba.csv'; (await import('node:fs')).writeFileSync(csv, Buffer.from('Nombre;Teléfono;Correo;Etiquetas\n"Peña; Andrés";312 444 5566;;vip\nLaura;300 111 2233;;\n', 'latin1'));
    await (await due.$('input[type=file][accept^=".csv"]')).uploadFile(csv); await sleep(600);
    ok((await text(due)).includes('Traer 1 cliente'), 'un CSV de Excel propone solo a quien no está'); await clickText(due, 'button', 'Traer 1 cliente'); await sleep(1200);
    ok((await sql(`select claimed from public.biz_contacts where name = 'Peña; Andrés'`))[0]?.claimed.phones[0] === '+573124445566', 'el CSV entra con tildes y como «sin confirmar»'); await sql(`delete from public.biz_contacts where name = 'Peña; Andrés'`); }
  ok(!(await overflow(due)).length, 'nada se sale de la pantalla en el computador: ' + (await overflow(due)).join(', '));
  // Tableta (entre celular y computador): ninguna sección se sale y el chat no queda angosto.
  await due.setViewport({ width: 900, height: 1100 });
  const malas = [];
  for (const h of ['#/inicio', '#/contactos', '#/ventas', '#/publicar', '#/social', '#/estadisticas', '#/ajustes', '#/difusiones']) { await nav(due, h); await shot(due, 't-' + h.slice(2)); const o = await overflow(due); if (o.length) malas.push(`${h}: ${o.join(', ')}`); }
  ok(!malas.length, 'nada se sale de la pantalla en la tableta: ' + malas.join(' | '));
  await nav(due, '#/ajustes');
  const etapas = await due.$$eval('input[aria-label^="Etapa "]', es => es.map(e => Math.round(e.getBoundingClientRect().width)));
  ok(etapas.length && Math.min(...etapas) >= 110, 'en la tableta los nombres de las etapas se pueden leer: ' + etapas.join(', ') + ' px');
  await nav(due, '#/bandeja'); await clickText(due, '.nx-item', 'Camilo'); await sleep(900);
  const tab = await due.evaluate(() => { const c = document.querySelector('.nx-conv').getBoundingClientRect(); return Math.round(c.width); });
  ok(tab >= 450, `en la tableta el chat tiene espacio (${tab} px)`);
  await shot(due, 't01-bandeja-tableta');
  await due.setViewport({ width: 1366, height: 860 });
  ok(!due.errs.length, 'sin errores en la consola del dueño' + (due.errs.length ? ': ' + due.errs.slice(0, 3).join(' | ') : ''));
  // El dueño en el celular: también pasa por todas las secciones.
  await due.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await due.reload(); await sleep(1500);
  const malasM = [];
  for (const h of ['#/inicio', '#/contactos', '#/ventas', '#/tareas', '#/publicar', '#/difusiones', '#/social', '#/estadisticas', '#/ajustes']) { await nav(due, h); await shot(due, 'd-' + h.slice(2)); const o = await overflow(due); const w = await due.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o.length || w > 1) malasM.push(`${h}: ${o.join(', ')} ${w}`); }
  await due.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  for (const h of ['#/inicio', '#/ventas', '#/estadisticas', '#/ajustes', '#/contactos']) { await nav(due, h); const o = await overflow(due); if (o.length) malasM.push(`360 ${h}: ${o.join(', ')}`); }
  await due.setOfflineMode(true); await sleep(300); ok((await text(due)).includes('Sin internet'), 'avisa cuando no hay internet'); await due.setOfflineMode(false); await sleep(800); ok(!(await text(due)).includes('Sin internet'), 'el aviso se quita al volver el internet');
  ok(!malasM.length, 'nada se sale de la pantalla en el celular del dueño: ' + malasM.join(' | '));

  // 9) Asesora en el celular
  const ana = await person(true);
  await open(ana); await shot(ana, 'm01-entrar');
  await login(ana, 'ana@nexlora.co');
  const ta = await text(ana);
  ok(!ta.includes('Ventas de hoy') && ta.includes('Esperando respuesta'), 'la asesora no ve montos de ventas en Inicio');
  ok(await ana.$('.bz-tabs') && await ana.$eval('.bz-tabs', e => getComputedStyle(e).display) === 'flex', 'en el celular hay barra de pestañas abajo');
  await shot(ana, 'm02-inicio');
  ok(!(await overflow(ana)).length, 'Inicio no se sale de la pantalla del celular: ' + (await overflow(ana)).join(', '));
  await clickText(ana, '.bz-tabs button', 'Más'); await sleep(400);
  const more = await text(ana);
  ok(more.includes('Ventas') && !more.includes('Estadísticas'), 'la asesora no tiene Estadísticas en «Más»');
  await shot(ana, 'm03-mas');
  await nav(ana, '#/estadisticas');
  ok(!(await text(ana)).includes('Respuesta por asesor'), 'si abre Estadísticas por el enlace, no las ve');
  await nav(ana, '#/bandeja'); await shot(ana, 'm04-bandeja');
  await clickText(ana, '.nx-item', 'Camilo'); await sleep(900); await shot(ana, 'm05-chat');
  const anchoChat = await ana.evaluate(() => Math.round(document.querySelector('.nx-conv').getBoundingClientRect().width / innerWidth * 100));
  ok(anchoChat >= 97, `el chat ocupa todo el ancho del celular (${anchoChat} %)`);
  await nav(ana, '#/contactos'); await shot(ana, 'm06-contactos');
  await clickText(ana, '.bz-split-list .bz-row', 'Laura Gómez'); await sleep(1200);
  const tc = await text(ana);
  ok(tc.includes('Pedido #1001') && tc.includes('Quiere 20 llaveros'), 'la asesora ve pedido (por dato verificado) y la nota del dueño');
  ok(!tc.includes('Borrar contacto'), 'la asesora no puede borrar contactos');
  await shot(ana, 'm07-contacto');
  ok(!(await overflow(ana)).length, 'la ficha no se sale de la pantalla del celular: ' + (await overflow(ana)).join(', '));
  await nav(ana, '#/publicar'); await shot(ana, 'm08-publicar');
  ok(!(await text(ana)).includes('Nueva publicación'), 'la asesora no publica');
  await nav(ana, '#/ventas'); await shot(ana, 'm09-ventas');
  ok(!ana.errs.length, 'sin errores en la consola de la asesora' + (ana.errs.length ? ': ' + ana.errs.slice(0, 3).join(' | ') : ''));
} catch (e) { ok(false, 'la prueba se detuvo: ' + e.message); }
await browser.close(); cleanup();
console.log(fails ? `\n${fails} FALLAS` : '\nBUSINESS WEB OK');
process.exit(fails ? 1 : 0);
