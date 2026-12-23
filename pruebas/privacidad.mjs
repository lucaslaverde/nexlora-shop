// Los datos recordados del checkout no pasan de una tienda a otra, y la contraseña de la tienda funciona.
import { browser, sleep } from './lib.mjs';
const U = process.env.URL0 || 'http://localhost:4317/'; const b = await browser(); let bad = 0;
const ok = (c, t) => { console.log(c ? '  ✓' : '  ✗ FALLA', t); if (!c) bad++; };
const X = { name: 'Víctima Prueba', email: 'victima@prueba.co', phone: '3100000000', address: 'Calle 1', remember: true };
const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); await p.setBypassCSP(true); await p.setViewport({ width: 1300, height: 900 });
const sent = []; await p.setRequestInterception(true);
p.on('request', r => { if (r.url().includes('/rpc/')) sent.push(r.url() + ' ' + (r.postData() || '')); r.continue().catch(() => {}); });
await p.goto(U + '#/tienda', { waitUntil: 'load' }); await sleep(1500);
// Datos guardados por otra tienda, por la misma tienda en otro servidor y por la versión anterior.
await p.evaluate(x => { const v = JSON.stringify(x); localStorage.setItem('nx-mis-datos', v); sessionStorage.setItem('nx-checkout', v); localStorage.setItem('nx-mis-datos|https://otro.supabase.co|nexlora-shop-cart', v); localStorage.setItem('nx-mis-datos|demo|nexlora-shop-cart:otra', v); }, X);
const checkout = async () => {
  await p.evaluate(() => { location.hash = '/tienda/coleccion/todo'; }); await sleep(1200);
  const link = await p.$eval('.sf-card-title', a => a.getAttribute('href').slice(1)); await p.evaluate(h => { location.hash = h; }, link); await sleep(1200);
  await p.evaluate(() => [...document.querySelectorAll('.sf-btn')].find(x => /Agregar/.test(x.textContent))?.click()); await sleep(700);
  await p.evaluate(() => { location.hash = '/tienda/checkout'; }); await sleep(1500);
  return p.$$eval('input, textarea', l => l.map(x => x.value).join('|'));
};
let v = await checkout();
ok(await p.evaluate(() => /Finalizar compra/.test(document.body.innerText)), 'el checkout abre');
ok(!/Víctima|victima|3100000000/.test(v), 'no rellena datos de otra tienda, otro servidor ni la versión anterior');
ok(await p.evaluate(() => !localStorage.getItem('nx-mis-datos') && !sessionStorage.getItem('nx-checkout')), 'borra los datos sin separar de la versión anterior');
// En su propia tienda sí se rellenan, pero no se envían ni registran sin tocar el formulario.
await p.evaluate(x => { const k = [...Object.keys(sessionStorage)].find(k => k.startsWith('nx-checkout|')); sessionStorage.removeItem(k); window.__k = k.replace('nx-checkout', 'nx-mis-datos'); localStorage.setItem(window.__k, JSON.stringify(x)); }, X);
await p.evaluate(() => { const k = window.__k; location.hash = '/tienda'; return k; }); await sleep(900);
await p.evaluate(() => { Object.keys(sessionStorage).filter(k => k.startsWith('nx-checkout|')).forEach(k => sessionStorage.removeItem(k)); location.hash = '/tienda/checkout'; }); await sleep(3000);
v = await p.$$eval('input, textarea', l => l.map(x => x.value).join('|'));
ok(/victima@prueba.co/.test(v), 'en su propia tienda sí recuerda los datos');
const known = () => p.evaluate(() => Object.keys(localStorage).some(k => !k.startsWith('nx-mis-datos') && localStorage.getItem(k).includes('victima@prueba.co')));
ok(!(await known()) && !sent.some(x => x.includes('victima')), 'lo rellenado solo no se registra sin que el cliente toque nada');
await p.focus('input[type=tel]'); await p.keyboard.press('Tab'); await sleep(3000);
ok(await known(), 'al tocar el formulario sí queda el checkout sin terminar');
// Contraseña de la tienda
await p.evaluate(() => { location.hash = '/tienda-online/preferencias'; }); await sleep(2000);
await p.click('[aria-label="Protección con contraseña"]'); await sleep(600);
await p.type('[aria-label="Contraseña de la tienda"]', 'clave-prueba-9'); await p.evaluate(() => { const i = document.querySelector('[aria-label="Contraseña de la tienda"]'); i.parentElement.querySelector('button').click(); }); await sleep(2500);
await p.goto(U + '?r=1#/tienda', { waitUntil: 'load' }); await sleep(2000);
ok(!!(await p.$('.sf-pass')), 'la tienda queda cerrada');
await p.type('.sf-pass input', 'otra-clave'); await p.click('.sf-pass button'); await sleep(1500);
ok(/no es la contraseña/.test(await p.$eval('.sf-pass', x => x.innerText)), 'rechaza una clave equivocada');
await p.$eval('.sf-pass input', x => x.select()); await p.type('.sf-pass input', 'clave-prueba-9'); await p.click('.sf-pass button'); await sleep(4000);
ok(!(await p.$('.sf-pass')) && !!(await p.$('.sf')), 'entra con la clave correcta');
await b.close(); console.log(bad ? `${bad} FALLAS` : 'PRIVACIDAD OK'); process.exit(bad ? 1 : 0);
