// Popups: una sola ventana automática por visita, ninguna en «Mi cuenta»; botón flotante de descuento.
// Requiere npx vite preview. Uso: URL0=http://localhost:4417/ node pruebas/popups.mjs
import { browser, page, sleep, click } from './lib.mjs';
const U = process.env.URL0 || 'http://localhost:4317/';
let bad = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) bad++; };
const KEY = 'nexlora-shop-v5';
const b = await browser();
const dialogs = p => p.evaluate(() => [...document.querySelectorAll('.gm-layer, .sf-form-layer')].length);
const fresh = async () => { const p = await page(b); await p.goto(U + 'nx-config.js'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('nx-store-current', 'aurora'); }); return p; };

// 1) En la portada: sale una ventana; al cerrarla no aparece otra en la misma visita.
let p = await fresh();
await p.goto(U + '#/tienda'); await sleep(2500);
let seen = 0, closed = 0;
for (let t = 0; t < 26; t++) {
  const n = await dialogs(p);
  if (n > 0) { seen++; await p.evaluate(() => { const x = document.querySelector('.gm-layer [aria-label^="Cerrar"], .gm-layer .gm-x, .sf-form-layer .sf-form-x'); if (x) x.click(); else document.querySelector('.gm-bg')?.click(); }); closed++; await sleep(600); }
  await sleep(1000);
}
ok(seen === 1, `una sola ventana automática por visita (salieron ${seen})`);
ok(!p.errors.length, 'sin errores en la portada' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
await p.close();

// 2) En «Mi cuenta» no sale ninguna (ni el regalo flotante).
p = await fresh();
await p.goto(U + '#/tienda/cuenta'); await sleep(14000);
ok((await dialogs(p)) === 0, 'en «Mi cuenta» no se abre ninguna ventana');
ok(!(await p.$('.gm-teaser')), 'en «Mi cuenta» no sale el regalo flotante');
await p.close();

// 3) Botón flotante de descuento.
p = await fresh();
await p.goto(U + '#/tienda'); await sleep(1500);
const d = await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); const d = s.discounts.find(x => x.code && x.active && !x.personal && !x.contactId && !(x.endsAt && Date.parse(x.endsAt) < Date.now()) && !(x.limit && x.uses >= x.limit)); s.settings.discountButton = { active: true, discountId: d.id, label: '', title: '', text: 'Solo esta semana' }; localStorage.setItem(k, JSON.stringify(s)); sessionStorage.setItem('nx-auto-popup', 'x'); return d; }, KEY);
await p.reload(); await sleep(1800);
const pos = await p.evaluate(() => { const r = document.querySelector('.sf-dbtn')?.getBoundingClientRect(); return r && { left: r.left, bottom: innerHeight - r.bottom }; });
ok(!!pos && pos.left < 40 && pos.bottom < 120, 'sale el botón abajo a la izquierda ' + JSON.stringify(pos));
await click(p, '.sf-dbtn-tab'); await sleep(300);
const card = await p.evaluate(() => document.querySelector('.sf-dbtn-card')?.innerText || '');
ok(card.includes(d.code.toUpperCase()) && card.includes('Solo esta semana'), 'al tocarlo muestra el código ' + d.code);
await click(p, '.sf-dbtn-use', 'Usar'); await sleep(200);
ok((await p.evaluate(() => sessionStorage.getItem('nx-code'))) === d.code.toUpperCase(), '«Usar en mi compra» deja el código listo para el checkout');
await p.evaluate(() => { location.hash = '#/tienda/cuenta'; }); await sleep(700);
ok(!(await p.$('.sf-dbtn')), 'el botón no sale en «Mi cuenta»');
await p.evaluate(() => { location.hash = '#/tienda'; }); await sleep(700);
await click(p, '.sf-dbtn-x'); await sleep(300);
ok(!(await p.$('.sf-dbtn')), 'la × lo esconde en esta visita');
// Descuento apagado: el botón no sale.
await p.evaluate((k, id) => { sessionStorage.removeItem('nx-dbtn-hide'); const s = JSON.parse(localStorage.getItem(k)); s.discounts.find(x => x.id === id).active = false; localStorage.setItem(k, JSON.stringify(s)); }, KEY, d.id);
await p.reload(); await sleep(1500);
ok(!(await p.$('.sf-dbtn')), 'si el descuento se apaga, el botón desaparece solo');
// Panel: el ajuste está en Descuentos.
await p.evaluate(() => { location.hash = '#/descuentos'; }); await sleep(1200);
ok(/Botón flotante en la tienda/.test(await p.evaluate(() => document.body.innerText)) && /no está activo/.test(await p.evaluate(() => document.body.innerText)), 'en Descuentos está el ajuste y avisa que el descuento está apagado');
ok(!p.errors.length, 'sin errores' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
await b.close();
console.log(bad ? `POPUPS: ${bad} FALLAS` : 'POPUPS OK');
process.exit(bad ? 1 : 0);
