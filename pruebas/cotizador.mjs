// Cotizador 3D: el servidor hace la misma cuenta que el panel y la tienda pública no lleva costos ni margen.
// Uso: node pruebas/fakebase.mjs <proyecto> 54721  ·  PUERTO=54721 node pruebas/cotizador.mjs [http://localhost:4517/]
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { browser, page, text, sleep, setVal, click } from './lib.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/');
const BASE = process.argv[2] || 'http://localhost:4317/'; const PT = +(process.env.PUERTO || 54721); const SRV = 'http://localhost:' + PT;
const sql = async q => (await fetch('http://localhost:' + (PT + 1), { method: 'POST', body: q })).json();
const rpc = async (n, a) => (await fetch(`${SRV}/rest/v1/rpc/${n}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) })).json();
let mal = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) mal++; };
const espera = async (p, re, ms = 12000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (re.test(await text(p).catch(() => ''))) return true; await sleep(200); } return false; };
const campo = (p, l, v) => p.evaluate((l, v) => { const el = [...document.querySelectorAll('label')].find(x => x.textContent.trim().startsWith(l)).querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }, l, v);
const { outputFiles: [f] } = await build({ entryPoints: [ROOT + 'src/commerce/print3d.js'], bundle: true, write: false, format: 'esm' });
const { quoteEstimate, MATERIALS, SHAPES, INFILL, SPEED } = await import('data:text/javascript;base64,' + Buffer.from(f.contents).toString('base64'));
const b = await browser(); const corte = setTimeout(() => { console.log('✗ se cortó por tiempo'); process.exit(1); }, 90000);
try {
  const d = await page(b);
  await d.goto(BASE); await d.evaluate(s => { localStorage.clear(); localStorage.setItem('nx-server', JSON.stringify({ url: s, key: 'sb_publishable_prueba' })); localStorage.setItem('nx-owner', '1'); }, SRV);
  await d.reload(); await espera(d, /Entra a tu tienda/); await click(d, '.gate-links button', 'Crear cuenta nueva'); await sleep(200);
  await campo(d, 'Correo', 'taller@prueba.co'); await campo(d, 'Contraseña', 'clave-segura-123'); await click(d, '.gate-form button', 'Crear cuenta'); await espera(d, /Crea tu tienda/);
  await campo(d, 'Nombre de la tienda', 'Taller'); await campo(d, 'Dirección', 'taller'); await d.evaluate(() => document.querySelector('.gate-radio label:has(input) input') && [...document.querySelectorAll('.gate-radio label')].find(l => /Impresión 3D/.test(l.textContent)).querySelector('input').click()); await sleep(100);
  await click(d, '.gate-form button', 'Crear tienda'); ok(await espera(d, /Guardado en el servidor/), 'tienda de impresión 3D creada'); await d.close();

  const S = { watts: 137, kwh: 871, wearHour: 613, failPct: 12.5, laborMin: 4321, margin: 57, minOrder: 14000, gramsPerHour: 13, prices: { PLA: 83217, 'PLA seda': 109999, PETG: 97531, TPU: 143210 }, printers: 2, hoursPerDay: 17, finishDays: 1, onlyTested: false };
  const pon = s => sql(`update shop_admin set data = jsonb_set(data, '{settings,print3d}', '${JSON.stringify(s)}') returning 1`);
  const K = Object.keys; const casos = [{}, { height: 'x', qty: -4, material: '__proto__' }, { height: 999, width: 999, qty: 9999 }, { height: '12.5', qty: '7' }, { qty: 2.5 }];
  let n = 0; for (const material of K(MATERIALS)) for (const shape of K(SHAPES)) for (const infill of K(INFILL)) for (const speed of K(SPEED)) for (const qty of [1, 5, 10, 20, 50]) casos.push({ material, shape, infill, speed, qty, height: 2 + (n++ * 7) % 39 });
  for (const [nombre, s] of [['con ajustes propios', S], ['con ajustes a medias', { margin: 95, prices: { PLA: 70000 } }]]) {
    await pon(s); const filas = await sql(`select public.quote_3d('taller', q) r from jsonb_array_elements('${JSON.stringify(casos)}'::jsonb) with ordinality t(q, o) order by o`);
    const dif = casos.map((q, i) => [q, quoteEstimate({ print3d: s }, q), filas[i]?.r]).filter(([, a, r]) => !r || K(a).some(k => a[k] !== r[k]));
    ok(!dif.length, `${casos.length} cotizaciones ${nombre}: servidor = panel ` + JSON.stringify(dif.slice(0, 2)));
  }
  await pon(S);
  const pub = (await rpc('get_storefront', { p_slug: 'taller' })).data;
  ok(K(pub.settings.print3d).every(k => ['printers', 'hoursPerDay', 'finishDays', 'gramsPerHour', 'onlyTested'].includes(k)) && !/"labor"/.test(JSON.stringify(pub.products)), 'la tienda pública no lleva costos ni margen: ' + K(pub.settings.print3d));
  ok(K(await rpc('quote_3d', { p_slug: 'taller', p_q: {} })).sort().join() === 'days,grams,high,hours,low,material,qty,unit', 'el público solo recibe el precio, no la cuenta');
  ok(!!(await rpc('quote_3d', { p_slug: 'noexiste', p_q: {} })).message, 'una tienda que no existe da error');

  const c = await page(b, { w: 390, h: 844 }); const pesos = v => Number(v).toLocaleString('es-CO');
  await c.goto(`${BASE}?tienda=taller&srv=${encodeURIComponent(SRV)}&k=sb_publishable_prueba#/tienda/cotizar`); await espera(c, /h de impresión/);
  const q0 = { height: 10, shape: 'normal', material: 'PLA', infill: 'normal', qty: 1, speed: 'normal' }; const precio = () => c.evaluate(() => document.querySelector('.q3-price').textContent);
  const bien = async q => { const e = quoteEstimate({ print3d: S }, q); const fin = Date.now() + 5000; let x; while (Date.now() < fin) { x = await precio(); if (x.includes(pesos(e.low)) && x.includes(pesos(e.high))) return true; await sleep(100); } console.log(x, e); return false; };
  ok(await bien(q0), 'el cliente ve el precio del servidor'); await click(c, '.q3-mats button', 'PETG'); await click(c, '.q3-chips button', 'Express'); await setVal(c, '.q3 input[type=number]', '12');
  const q1 = { ...q0, material: 'PETG', speed: 'express', qty: 12 }; ok(await bien(q1), 'cambia al elegir material, cantidad y entrega'); await sleep(400);
  await setVal(c, '.q3 textarea', 'Llaveros con logo'); await setVal(c, '.q3 input[aria-label="Tu nombre"]', 'Ana Prueba'); await setVal(c, '.q3 input[aria-label="Celular"]', '3104445566'); await click(c, '.q3-send');
  ok(await espera(c, /Recibimos tu idea, Ana/), 'solicitud enviada'); const [r] = await sql(`select data from records where kind = 'inbox' and data ? 'quote'`); ok(r?.data.quote.low === quoteEstimate({ print3d: S }, q1).low, 'llega con el precio');
  const ex = await page(b, { w: 390, h: 844 }); await ex.setRequestInterception(true); ex.on('request', x => (/rpc\/quote_3d/.test(x.url()) ? x.abort() : x.continue()));
  await ex.goto(`${BASE}?tienda=taller&srv=${encodeURIComponent(SRV)}&k=sb_publishable_prueba#/tienda/cotizar`); ok(await espera(ex, /Te lo damos al responder/), 'si el cálculo falla, lo dice');
  await setVal(ex, '.q3 textarea', 'Perilla'); await setVal(ex, '.q3 input[aria-label="Tu nombre"]', 'Luz'); await setVal(ex, '.q3 input[aria-label="Celular"]', '3104445567'); await click(ex, '.q3-send');
  ok(await espera(ex, /Recibimos tu idea, Luz/) && !/NaN|undefined|Precio aproximado/.test(await text(ex)), 'y se puede enviar igual');
  ok(!c.errors.length, 'sin errores de página ' + c.errors.slice(0, 2));
} catch (e) { ok(false, 'Error: ' + e.message); } finally { clearTimeout(corte); await b.close(); }
console.log(mal ? mal + ' mal' : 'todo bien'); process.exit(mal ? 1 : 0);
