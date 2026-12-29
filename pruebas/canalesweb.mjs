// Un dueño nuevo, desde el celular: crea su tienda, conecta Meta, Twilio y NexSocial (todo simulado) y usa Business a 390 y 360 px.
// Uso: npx vite build && node pruebas/canalesweb.mjs canales  (y, a la vez, … negocio). Sin parte, corre las dos.
// Fotos: SHOTS=carpeta   Puertos: 4405 / 54405 (canales) y 4415 / 54415 (negocio)
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { puppeteer } from './base.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const PARTE = process.argv[2] || 'todo'; const D = PARTE === 'negocio' ? 10 : 0; const FB = 54405 + D, WEB = 4405 + D, SHOTS = process.env.SHOTS; const SRV = `http://localhost:${FB}`, BASE = `http://localhost:${WEB}/`;
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms)); const procs = [];
const start = (cmd, args, ready) => new Promise((res, rej) => { const p = spawn(cmd, args, { cwd: ROOT, shell: process.platform === 'win32' }); procs.push(p);
  const t = setTimeout(() => rej(new Error('no arrancó: ' + cmd)), 60000); const on = d => { if (String(d).includes(ready)) { clearTimeout(t); res(p); } }; p.stdout.on('data', on); p.stderr.on('data', on); });
const cleanup = () => procs.forEach(p => { try { process.platform === 'win32' ? spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']) : p.kill(); } catch { /* */ } });
process.on('exit', cleanup);
await Promise.all([start('node', ['pruebas/fakebase.mjs', ROOT, FB], 'fakebase en'), start('npx', ['vite', 'preview', '--port', WEB, '--strictPort'], String(WEB))]);
const sql = async q => { const r = await fetch(`http://localhost:${FB + 1}`, { method: 'POST', body: q }); const j = await r.json(); if (!r.ok) throw new Error(j.message); return j; };
const meta = body => fetch(SRV + '/prueba/meta', { method: 'POST', body: JSON.stringify(body) });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const size = (p, w, h = 844) => p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const CARD = `(x => { const cs = [...document.querySelectorAll('.card')]; return cs.find(c => c.innerText.trim().startsWith(x)) || cs.find(c => c.innerText.includes(x)); })`;
const p = await browser.newPage(); const errs = []; const dialogs = [];
p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
await p.evaluateOnNewDocument(fb => { if (location.protocol !== 'http:') return; localStorage.setItem('nx-server', JSON.stringify({ url: fb, key: 'sb_publishable_prueba' })); localStorage.setItem('nx-owner', '1'); }, SRV);
await p.evaluateOnNewDocument(`window.nxCard = ${CARD}`);
await p.setRequestInterception(true); p.on('request', r => { if (/supabase\.co|graph\.facebook|twilio\.com/.test(r.url())) { errs.push('salió a internet: ' + r.url()); r.abort(); } else r.continue(); });
const body = () => p.evaluate(() => document.body.innerText);
const wait = (t, ms = 12000) => p.waitForFunction(x => document.body.innerText.includes(x), { timeout: ms }, t).then(() => true).catch(() => false);
const click = async (sel, t, within = '') => { const f = await p.evaluate((s, x, w) => { const root = w ? window.nxCard(w) : document; const el = [...(root || document).querySelectorAll(s)].find(e => (e.innerText.trim().includes(x) || e.getAttribute('aria-label') === x) && !e.disabled); if (el) { el.scrollIntoView({ block: 'center' }); el.click(); } return !!el; }, sel, t, within); if (!f) throw new Error(`no encontré «${t}»`); await sleep(400); };
// Escribe en el campo cuya etiqueta empieza por…
const field = async (label, v) => { const h = await p.evaluateHandle(l => { const e = [...document.querySelectorAll('label, .field')].find(x => x.innerText.trim().startsWith(l)); return e?.querySelector('input, textarea, select') || e?.parentElement.querySelector('input'); }, label); const el = h.asElement(); if (!el) throw new Error('sin campo ' + label); await el.focus(); await el.evaluate(e => e.select?.()); await p.keyboard.press('Backspace'); await el.type(v); await sleep(100); };
const card = t => p.evaluate(x => window.nxCard(x)?.innerText || '', t);
const shot = async (n, t) => { if (!SHOTS) return; if (t) await p.evaluate(x => window.nxCard(x)?.scrollIntoView(), t); await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
const ancho = () => p.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: innerWidth, out: [...document.querySelectorAll('.bz-page *, .bz-split *, .bz-sheet *, .card *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 2 && !e.closest('.bz-board, .bz-chips.scroll'); }).map(e => e.className?.baseVal ?? e.className ?? e.tagName).slice(0, 4) }));
const cabe = async n => { const a = await ancho(); ok(a.doc <= a.win + 1 && !a.out.length, `${n}: cabe en ${a.win} px ${a.out.join(' | ')}`); };
const secret = async (label, v) => { await field(label, v); await p.evaluate(l => [...document.querySelectorAll('label, .field')].find(x => x.innerText.trim().startsWith(l)).closest('.field, label').querySelector('button').click(), label); await sleep(700); };
const comprobar = async (titulo, i = 0) => { await p.evaluate((t, n) => { const b = [...window.nxCard(t).querySelectorAll('.nx-check .btn.primary')][n]; b.scrollIntoView({ block: 'center' }); b.click(); }, titulo, i); await sleep(500); await p.waitForFunction(() => ![...document.querySelectorAll('.nx-check .btn')].some(b => b.disabled), { timeout: 15000 }); await sleep(200); return card(titulo); };
const WA = 'WhatsApp oficial', FI = 'Messenger e Instagram', TW = 'SMS (Twilio)';
let t = '';
try {
  await size(p, 390);
  await p.goto(BASE, { waitUntil: 'networkidle2' });
  await click('.gate-links button', 'Crear cuenta nueva'); await field('Correo', 'nuevo@prueba.co'); await field('Contraseña', 'clave-segura-123'); await click('.gate-form button', 'Crear cuenta');
  await wait('Crea tu tienda'); await field('Nombre de la tienda', 'Tienda Nueva'); await click('.gate-form button', 'Crear tienda'); await sleep(2500);
  const [shop] = await sql('select id, slug from public.shops');
  if (PARTE !== 'negocio') {
  await p.evaluate(() => { location.hash = '#/configuracion/canales'; }); await wait(WA); await sleep(1500);
  // 1) Sin datos nada parece conectado
  t = await card(WA); ok(/Sin conectar/i.test(t) && !/Conectado\b/.test(t) && /Sin conectar/i.test(await card(TW)), 'recién abierto, todo dice «Sin conectar»');
  await cabe('Canales'); await shot('c01-meta', 'Tu app de Meta');
  t = await comprobar(WA); ok(t.includes('Faltan el identificador del número y el token'), 'comprobar sin datos dice qué falta');
  // 2) WhatsApp: con errores típicos y luego bien
  await field('Identificador del número de teléfono', '3001112233'); await field('Identificador de la cuenta de WhatsApp Business', '222'); await secret('Token de WhatsApp', 'EAAG-sistema');
  t = await card(WA); ok(/Sin comprobar/i.test(t) && !/Conectado\b/.test(t), 'con datos pegados pero sin comprobar, NO dice conectado');
  t = await comprobar(WA); ok(/Falta algo/i.test(t) && t.includes('no el número de teléfono'), 'si pegó su celular en vez del identificador, se lo explica'); await shot('c02-wa-mal', WA);
  await field('Clave secreta de la app', 'corta'); ok(await p.evaluate(() => { const i = document.activeElement; return i.type !== 'password' && getComputedStyle(i).webkitTextSecurity === 'disc'; }), 'las claves se ven ocultas y el navegador no ofrece guardarlas como contraseña'); await secret('Clave secreta de la app', 'corta'); ok((await card('Tu app de Meta')).includes('32 letras y números'), 'una clave secreta mal copiada se rechaza con explicación');
  await secret('Clave secreta de la app', 'a'.repeat(32)); await field('Identificador del número de teléfono', '111');
  await meta({ wabaApps: [], subs: ['page'] });
  t = await comprobar(WA); ok(t.includes('Verificar y guardar') && t.includes('Arreglar') && /Falta algo/i.test(t), 'avisa que faltan el webhook y unir la cuenta'); await shot('c03-wa-arreglar', WA);
  await meta({ subs: ['whatsapp_business_account', 'page'] }); await click('.nx-check button', 'Arreglar', WA); await sleep(3000);
  t = await card(WA); ok(/Conectado/i.test(t) && t.includes('+57 300 1112233'), 'con «Arreglar» queda conectado y muestra el número'); await shot('c04-wa-bien', WA);
  await field('Identificador del número de teléfono', '999'); t = await card(WA); ok(/Sin comprobar/i.test(t) && t.includes('vuelve a comprobar'), 'si cambia un dato, deja de decir conectado'); await field('Identificador del número de teléfono', '111');
  await cabe('WhatsApp con resultados');
  // 3) Facebook e Instagram
  await field('Identificador de la página de Facebook', '333'); await secret('Token de la página', 'EAAG-sistema');
  t = await comprobar(FI, 0); ok(/Facebook: Conectado/i.test(t) && /Instagram: Sin conectar/i.test(t), 'Facebook queda conectado e Instagram sigue sin conectar');
  ok((await sql(`select value from public.shop_secrets where name = 'fb_page_token'`))[0].value === 'EAAG-pagina', 'el token del usuario del sistema se cambió por el de la página');
  t = await comprobar(FI, 1); ok(t.includes('@nexlora3d') && t.includes('Usar esta cuenta'), 'encuentra la cuenta de Instagram sola');
  await click('.nx-check button', 'Usar esta cuenta', FI); await sleep(4000); t = await card(FI); ok(/Instagram: Falta algo/i.test(t), 'Instagram sin webhook no dice conectado');
  await meta({ subs: ['whatsapp_business_account', 'page', 'instagram'] }); t = await comprobar(FI, 1); ok(/Instagram: Conectado/i.test(t), 'Instagram queda conectado'); await shot('c05-fb-ig', FI);
  // 4) Twilio
  await field('Account SID', 'AC' + 'c'.repeat(32)); await secret('Auth Token', '0'.repeat(32)); await field('Número de Twilio', '+13055550101');
  t = await comprobar(TW); ok(t.includes('Twilio no reconoce esos datos') && !/Conectado\b/.test(t.split('\n')[0]), 'Auth Token equivocado: lo explica');
  await secret('Auth Token', 'f'.repeat(32)); await meta({ tw: { type: 'Trial' } }); t = await comprobar(TW); ok(t.includes('es de prueba') && t.includes('Arreglar'), 'avisa que la cuenta es de prueba y que el número no está unido');
  await click('.nx-check button', 'Arreglar', TW); await sleep(3000); t = await card(TW); ok(/Conectado/i.test(t), 'Twilio queda conectado'); await shot('c06-twilio', TW); await cabe('Twilio');
  await meta({ caido: true }); t = await comprobar(TW); ok(/Sin comprobar/i.test(t) && t.includes('no respondió'), 'si Twilio no responde, no dice conectado'); await meta({ caido: false });
  await size(p, 360, 640); await sleep(300); await cabe('Canales'); await size(p, 390);
  // 5) NexSocial en el panel
  await p.evaluate(() => { const l = [...document.querySelectorAll('a[href*="nexsocial"]')].find(a => a.hash?.includes('configuracion')); location.hash = l ? l.hash : '#/configuracion/nexsocial'; }); await sleep(1000);
  t = await body(); ok(t.includes('Sin conectar: NexSocial aún no ha usado'), 'NexSocial empieza sin conectar');
  await click('button', 'Generar código'); await sleep(600); const code = (await body()).match(/([A-Z2-9]{5})-([A-Z2-9]{5})/); ok(!!code, 'genera el código');
  const red = () => fetch(SRV + '/rest/v1/rpc/nexsocial_link_redeem', { method: 'POST', body: JSON.stringify({ p_code: code[1] + code[2] }) }); await red(); ok(await wait('NexSocial aceptó tu código', 9000), 'el panel se entera solo cuando NexSocial usa el código'); await shot('c07-nexsocial');

  } else { // la parte «negocio» empieza con los canales ya conectados
    await sql(`update public.shop_admin set data = jsonb_set(data, '{settings,nexo}', '{"whatsapp":{"phoneId":"111","wabaId":"222"},"messenger":{"pageId":"333"},"instagram":{"igId":"444"}}')`);
    for (const [k, v] of [['wa_token', 'EAAG-sistema'], ['fb_page_token', 'EAAG-pagina'], ['wa_app_secret', 'a'.repeat(32)]]) await sql(`insert into public.shop_secrets (shop_id, name, value) values ('${shop.id}', '${k}', '${v}')`);
    await sql(`insert into public.nexsocial_links (shop_id, code_hash, used_at) values ('${shop.id}', 'x', now())`);
  }
  if (PARTE !== 'canales') {
  // 6) Business, dueño nuevo a 390 y 360 px
  for (const w of [390, 360]) {
    await size(p, w, w === 360 ? 640 : 844); const go = async h => { await p.evaluate(x => { location.hash = x; }, h); await sleep(900); };
    await p.goto(BASE + 'business.html#/inicio', { waitUntil: 'networkidle2' }); await sleep(1500);
    if (await p.$('.bz-auth')) { await p.type('input[type=email]', 'nuevo@prueba.co'); await p.type('input[type=password]', 'clave-segura-123'); await p.click('.bz-auth-box form button.bz-btn'); await sleep(2500); }
    await cabe('Inicio'); await shot(`n${w}-1-inicio`);
    await go('#/contactos'); await cabe('Contactos vacío'); await shot(`n${w}-2-contactos`);
    await click('button', 'Nuevo'); await cabe('Nuevo contacto'); await shot(`n${w}-3-nuevo`);
    await field('Nombre', 'Cliente ' + w); await p.type('.bz-sheet input[inputmode="tel"]', '310 555 0' + w); await click('.bz-sheet-f button', 'Crear contacto'); await sleep(1200); await cabe('Ficha'); await shot(`n${w}-4-ficha`);
    ok((await body()).includes('Cliente ' + w), 'el contacto se crea y se ve su ficha');
    await go('#/ventas'); await cabe('Ventas'); await shot(`n${w}-5-ventas`);
    await click('button', 'Oportunidad'); await sleep(300); await shot(`n${w}-6-oportunidad`); await cabe('Nueva oportunidad');
    await p.evaluate(n => { const s = [...document.querySelectorAll('.bz-sheet select')].find(x => [...x.options].some(o => o.text.includes(n))); if (s) { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, [...s.options].find(o => o.text.includes(n)).value); s.dispatchEvent(new Event('change', { bubbles: true })); } }, 'Cliente ' + w);
    await p.evaluate(n => { const i = document.querySelector('.bz-sheet input'); if (!i.value) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, n); i.dispatchEvent(new Event('input', { bubbles: true })); } }, 'Venta ' + w);
    await p.type('.bz-sheet input[inputmode="numeric"]', '50000'); await click('.bz-sheet-f button', 'Guardar'); await sleep(900); await shot(`n${w}-7-tablero`);
    const antes = (await sql(`select stage from public.biz_deals order by created_at desc limit 1`))[0]?.stage;
    const mv = await p.evaluate(() => { const c = document.querySelector('.bz-deal'); return c ? { html: [...c.querySelectorAll('button, select, a')].map(b => b.getAttribute('aria-label') || b.innerText).join(' | ') } : null; }); console.log('     controles de la tarjeta:', mv?.html);
    await p.evaluate(() => { const c = document.querySelector('.bz-deal'); const s = c.querySelector('select'); if (s) { s.selectedIndex++; s.dispatchEvent(new Event('change', { bubbles: true })); } else [...c.querySelectorAll('button')].find(b => /pasar|mover|siguiente|→/i.test(b.getAttribute('aria-label') || b.innerText))?.click(); }); await sleep(900);
    const desp = (await sql(`select stage from public.biz_deals order by created_at desc limit 1`))[0]?.stage; ok(antes && desp && antes !== desp, `mueve la venta en el embudo: ${antes} → ${desp}`); await shot(`n${w}-8-movida`); await cabe('Ventas con tarjeta');
    await go('#/publicar'); await cabe('Publicar'); await shot(`n${w}-9-publicar`);
    await click('button', 'Nueva publicación'); await sleep(300); await p.type('.bz-sheet textarea', 'Llegaron los llaveros nuevos'); await cabe('Editor de publicación'); await shot(`n${w}-10-editor`);
    ok(await p.evaluate(() => /Instagram\s*Conectada/.test(document.querySelector('.bz-sheet').innerText)), 'el editor sabe que Instagram está conectada');
    console.log('     botones del editor:', await p.$$eval('.bz-sheet-f button', b => b.map(x => x.innerText).join(' | ')));
    await click('.bz-sheet-f button', 'orrador'); await sleep(900); ok((await sql(`select count(*)::int n from public.biz_posts`))[0].n >= 1, 'guarda la publicación como borrador'); await shot(`n${w}-11-calendario`);
    await go('#/estadisticas'); await sleep(600); await cabe('Estadísticas'); await shot(`n${w}-12-stats`);
    await go('#/social'); await sleep(900); const so = await body(); ok(so.includes('salen en @mitienda') && (so.match(/Conectada/g) || []).length === 3, 'Social muestra lo que de verdad está conectado'); await cabe('Social'); await shot(`n${w}-13-social`);
    const chicos = await p.evaluate(() => [...document.querySelectorAll('.bz-tabs button, .bz-tabs a')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 40; }).length); ok(!chicos, 'la barra de abajo se puede tocar bien');
  }
  await sql(`update public.shop_secrets set value = 'vencido' where name = 'fb_page_token'`); await p.evaluate(() => { location.hash = '#/inicio'; }); await sleep(500); await p.evaluate(() => { location.hash = '#/social'; }); await sleep(1500);
  t = await body(); ok(t.includes('Falta algo') && t.includes('El token venció') && (t.match(/Conectada/g) || []).length === 1, 'si el token vence, Social deja de decir «Conectada» y explica qué hacer'); await shot('n-14-vencido');
  await p.evaluate(() => { location.hash = '#/ajustes'; }); await sleep(1200); t = await body(); ok(/WhatsApp \(API oficial de Meta\)\s*Falta comprobar/.test(t) && /Instagram\s*Falta comprobar/.test(t) && /Correo \(Brevo\)\s*Sin conectar/.test(t), 'Ajustes no llama conectado a lo que solo tiene claves');
  }
  ok(!errs.length, 'sin errores: ' + errs.slice(0, 3).join(' | '));
} catch (e) { ok(false, 'la prueba se detuvo: ' + e.message); await shot('zz-error-' + PARTE); }
await browser.close(); cleanup(); console.log(fails ? `\n${fails} FALLAS` : '\nCANALES WEB OK'); process.exit(fails ? 1 : 0);
