// Buscador del panel, catálogo, secciones y navegación. Requiere npx vite preview --port 4317. Uso: node pruebas/panel.mjs
import { browser, page, sleep, text, click, setVal } from './lib.mjs';
const U = process.env.URL0 || 'http://localhost:4317/';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await browser();
const errs = [];

const open = async (store, o) => {
  const p = await page(b, o);
  p.on('dialog', d => d.accept());
  await p.goto(U + 'nx-config.js');
  await p.evaluate(s => {
    localStorage.setItem('nx-store-current', s);
    ['g1', 'g2', 'g3', 'g4'].forEach(g => { localStorage.setItem('nx-game-' + g, '1'); localStorage.setItem('nx-game-done-' + g, '1'); });
  }, store);
  await p.goto(U + '#/');
  await sleep(1800);
  p.key = store === 'aurora' ? 'nexlora-shop-v5' : 'nexlora-shop-v5:' + store;
  p.go = async h => { await p.evaluate(x => { location.hash = x; }, h); await sleep(700); };
  p.st = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), p.key);
  errs.push(p.errors);
  return p;
};
const hash = p => p.evaluate(() => location.hash);
const parte = async (name, f) => { try { await f(); } catch (e) { ok(false, name + ' se cortó: ' + e.message.slice(0, 120)); } };
const digits = x => String(x || '').replace(/\D/g, '');
const hasInput = (p, t) => p.evaluate(v => [...document.querySelectorAll('input')].some(i => i.value === v), t);

async function buscador() {
  const p = await open('aurora'); const s = await p.st();
  const res = () => p.$$eval('.search-res a', l => l.map(a => a.innerText.replace(/\n/g, ' ')));
  const find = async q => { await setVal(p, '.search input', q); await sleep(300); return res(); };
  await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control');
  ok(await p.evaluate(() => document.activeElement?.closest('.search') != null), 'Ctrl+K abre el buscador');
  let r = await find('CAFE narino');
  ok(r.some(x => /Nariño/.test(x)), 'encuentra sin tildes: ' + r[0]);
  r = await find('#' + s.orders[0].number);
  ok(r[0]?.includes('#' + s.orders[0].number), 'pedido por número: ' + r[0]);
  const c = s.customers.find(x => digits(x.phone).length >= 7);
  r = await find(digits(c.phone).slice(-7));
  ok(r.some(x => x.includes(c.name)), 'cliente por celular');
  const sku = s.products.find(x => x.sku);
  r = await find(sku.sku);
  ok(r.some(x => x.includes(sku.title)), 'producto por SKU');
  await find('envios'); await p.focus('.search input'); await p.keyboard.press('Enter'); await sleep(500);
  ok(/configuracion\/envios/.test(await hash(p)), 'escribir «envios» y Enter lleva al módulo: ' + await hash(p));
  await find('zzzqqq');
  ok(/Nada con/.test(await text(p)), 'avisa cuando no hay resultados');
}
async function celular() {
  const p = await open('nova', { w: 390, h: 844 });
  for (const r of ['/', '/pedidos', '/productos', '/configuracion/general']) {
    await p.go(r); const w = await p.evaluate(() => document.querySelector('.main').getBoundingClientRect().width);
    ok(w > 380, `el panel usa todo el ancho del celular en ${r} (${Math.round(w)} de 390)`);
  }
  for (const r of ['/pedidos', '/productos', '/clientes', '/contenido/blog', '/contenido/menus', '/productos/inventario', '/proveedores/reponer', '/tienda-online/paginas', '/pedidos/comprobantes']) {
    await p.go(r);
    const out = await p.evaluate(() => [...document.querySelectorAll('.main .card')].flatMap(c => { const m = c.getBoundingClientRect(); return [...c.querySelectorAll('input,button,table,.ix-search')].filter(e => { const x = e.getBoundingClientRect(); if (!x.width || x.right <= m.right + 2) return false; for (let q = e.parentElement; q && q !== c.parentElement; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX)) return false; return true; }).map(e => e.tagName + '.' + e.className); }));
    const alto = await p.evaluate(() => document.querySelector('.ix-search')?.getBoundingClientRect().height || 0);
    ok(!out.length && alto < 60, `nada se sale de su tarjeta en ${r}` + (out[0] ? ': ' + out[0] : ''));
  }
  ok(await p.evaluate(() => { const a = document.querySelector('.brand').getBoundingClientRect(), c = document.querySelector('.top-actions').getBoundingClientRect(); return a.right <= c.left + 1 && c.right <= 391; }), 'los botones de arriba no pisan el logo');
  await click(p, '.find-btn'); await sleep(300);
  ok(await p.evaluate(() => document.querySelector('.search').getBoundingClientRect().width > 300), 'el buscador también existe en el celular');
}
async function producto() {
  const p = await open('print3d'); const s = await p.st();
  await p.go('/productos/nuevo'); await p.go('/productos/' + s.products[0].id);
  ok(await hasInput(p, s.products[0].title), 'de «Agregar producto» a otro producto se ven sus datos, no el formulario vacío');
  await p.go('/productos/' + s.products[1].id);
  ok(await hasInput(p, s.products[1].title), 'y al saltar a otro, los del otro');
  const asks = []; p.removeAllListeners('dialog'); p.on('dialog', d => { asks.push(d.message()); d.dismiss(); });
  await p.evaluate(t => { const i = [...document.querySelectorAll('input')].find(x => x.value === t); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, t + ' X'); i.dispatchEvent(new Event('input', { bubbles: true })); }, s.products[1].title); await sleep(200);
  await click(p, '.sidebar a', 'Clientes'); await sleep(400);
  ok(/sin guardar/.test(asks[0] || '') && (await hash(p)).includes(s.products[1].id), 'salir con cambios sin guardar pregunta, y «cancelar» se queda');
  await click(p, 'button', 'Guardar'); await sleep(400); const before = asks.length;
  await click(p, '.sidebar a', 'Clientes'); await sleep(400);
  ok(asks.length === before && /clientes/.test(await hash(p)), 'después de guardar ya no pregunta');
  ok((await p.st()).products.find(x => x.id === s.products[1].id).title === s.products[1].title + ' X', 'el cambio quedó en el producto correcto');
  ok((await p.st()).products.find(x => x.id === s.products[0].id).title === s.products[0].title, 'y el otro producto quedó intacto');
  await p.go('/productos/nuevo'); await click(p, '.sidebar a', 'Pedidos'); await sleep(300);
  ok(asks.length === before, 'un formulario sin tocar no pregunta nada');
}
async function catalogo() {
  const p = await open('nova'); await p.go('/tienda/coleccion/todo');
  await click(p, '.sf-fbtn', 'Categoría'); await sleep(300);
  await p.focus('.sf-fpop input'); await p.keyboard.press('Space'); await sleep(300);
  ok(await p.evaluate(() => !!document.activeElement?.closest('.sf-fpop')), 'con teclado, marcar un filtro no pierde el foco');
  await click(p, '.sf-clear'); await sleep(300);
  if (await p.$('.sf-fpop')) { await p.keyboard.press('Escape'); await sleep(200); }
  await click(p, '.sf-fbtn', 'Precio'); await sleep(300);
  await setVal(p, 'input[aria-label="Precio desde"]', '200000'); await setVal(p, 'input[aria-label="Precio hasta"]', '50000');
  await click(p, '.sf-price-go'); await sleep(400);
  ok((await p.$$('.sf-card')).length > 0 && /50\.000 – /.test(await text(p)), 'precio «desde» mayor que «hasta» se corrige solo');
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('.sf-card .sf-price')).display !== 'grid'), 'el precio de la tarjeta ya no hereda el estilo del filtro');
}
async function navegacion() {
  const p = await open('aurora'); await p.go('/tienda/coleccion/todo');
  const cart = () => p.evaluate(() => [...document.querySelectorAll('[role=dialog]')].some(d => /Tu carrito/.test(d.innerText)));
  await click(p, '.sf-card button', 'Agregar'); await sleep(400);
  ok(await cart(), 'agregar abre el carrito');
  await p.go('/tienda/checkout');
  ok(!(await cart()), 'al pasar al checkout el carrito lateral se cierra');
  const p2 = await p.browserContext().newPage(); await p2.goto(U + '#/tienda/coleccion/todo'); await sleep(1800);
  await p2.evaluate(() => [...document.querySelectorAll('.sf-card button')].filter(x => /Agregar/.test(x.textContent)).at(-1).click()); await sleep(600);
  const n2 = await p2.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('nexlora-shop-cart') && JSON.parse(localStorage.getItem(x))?.length); return JSON.parse(localStorage.getItem(k)).length; });
  ok(n2 >= 1 && (await text(p)).includes('Finalizar compra') && await p.evaluate(m => [...document.querySelectorAll('.sf-checkout .sf-line')].length >= m, n2), 'lo que agregas en otra pestaña aparece en esta');
}
async function secciones() {
  const p = await open('aurora');
  await p.evaluate(k => {
    const s = JSON.parse(localStorage.getItem(k)); const h = s.pages.find(x => x.kind === 'inicio');
    const extra = [
      ['video', { title: 'Mira', url: 'https://youtube.com/shorts/abcdefghijk' }],
      ['countdown', { title: 'VENCIDA', text: '', date: '2020-01-01T00:00' }],
      ['countdown', { title: 'VIGENTE', text: '', date: '2099-01-01T00:00' }],
      ['countdown', { title: 'SIN FECHA', text: '', date: '' }],
      ['faq', { title: 'Dudas', items: [{ q: 'P1', a: 'R1' }, { q: 'P2', a: 'R2' }] }],
    ].map(([type, settings], i) => ({ id: 'px' + i, type, settings }));
    h.sections.push(...extra); h.published.sections.push(...structuredClone(extra));
    localStorage.setItem(k, JSON.stringify(s));
  }, p.key);
  await p.goto(U + '?x=1#/tienda'); await sleep(2000);
  const t = (await text(p)).toUpperCase();
  ok(!(await p.$('.sf-video iframe')) && !!(await p.$('.sf-vplay')), 'el video no carga YouTube hasta tocarlo');
  await click(p, '.sf-vplay'); await sleep(300);
  ok(/nocookie.*abcdefghijk/.test(await p.$eval('.sf-video iframe', x => x.src)), 'acepta Shorts y usa el reproductor sin cookies');
  ok(!/VENCIDA|SIN FECHA|\bNAN\b/.test(t) && /VIGENTE/.test(t), 'la cuenta vencida o sin fecha no se muestra; la vigente sí');
  const q = await p.$$eval('.sf-faq button', l => l.map(x => x.getAttribute('aria-expanded')));
  ok(q.includes('true') && q.includes('false'), 'preguntas frecuentes dicen si están abiertas');
}

await Promise.all([parte('Buscador', buscador), parte('Celular', celular), parte('Producto', producto), parte('Catálogo', catalogo), parte('Navegación', navegacion), parte('Secciones', secciones)]);
const e = errs.flat();
ok(!e.length, 'sin errores de JavaScript' + (e[0] ? ': ' + e[0] : ''));
await b.close();
console.log(`\n${n - bad} bien, ${bad} mal`);
process.exit(bad ? 1 : 0);
