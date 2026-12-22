// El editor de la tienda como lo usa el dueño: navegar con un clic, «+» entre secciones, tuerca, plantillas y metacampos.
import { correr, sleep } from './base.mjs';
const hash = p => p.evaluate(() => location.hash);
const clicEn = async (p, sel, txt = '') => {
  await p.waitForFunction((s, t) => [...document.querySelectorAll(s)].some(e => e.offsetParent !== null && (!t || e.textContent.includes(t))), { timeout: 6000 }, sel, txt).catch(() => {});
  const h = await p.evaluateHandle((s, t) => [...document.querySelectorAll(s)].find(e => e.offsetParent !== null && (!t || e.textContent.includes(t))), sel, txt);
  const e = h.asElement(); if (!e) throw new Error('no está: ' + sel + ' ' + txt);
  await e.click(); await sleep(500);
};
const poner = async (p, label, v) => {
  await p.waitForFunction(l => [...document.querySelectorAll('.ed-right .field, .ed-left .field')].some(f => f.textContent.includes(l)), { timeout: 6000 }, label).catch(() => {});
  const h = await p.evaluateHandle(l => [...document.querySelectorAll('.ed-right .field, .ed-left .field')].find(f => f.textContent.includes(l))?.querySelector('input,textarea'), label);
  const e = h.asElement(); if (!e) throw new Error('sin campo ' + label);
  await e.click({ count: 3 }); await e.type(v); await sleep(300);
};
const secciones = p => p.evaluate(() => [...document.querySelectorAll('.ed-canvas [data-ed]')].map(e => e.dataset.ed));
const limpio = (p, check) => check(!p.errs.length, 'sin errores de página ' + (p.errs[0] || ''));

await correr({
  'Grupos y tuerca como Shopify': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/editor/home');
    const g = await p.evaluate(() => [...document.querySelectorAll('.sec-grp > h5')].map(e => e.textContent));
    check(g.join() === 'Encabezado,Plantilla,Pie de página', 'grupos: ' + g.join(' / '));
    await clicEn(p, '.ed-tabs button[aria-label="Configuración"]');
    check(await p.evaluate(() => document.querySelector('.ed-left-h').textContent === 'Configuración' && [...document.querySelectorAll('.th-group summary')].some(s => s.textContent.includes('Etiquetas'))), 'la tuerca abre la configuración del tema');
    limpio(p, check);
  },
  '«+» entre secciones': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/editor/home');
    const antes = await secciones(p);
    const g = (await p.$$('.ed-gap'))[2];
    await g.evaluate(e => e.scrollIntoView({ block: 'center' })); await sleep(300);
    const box = await g.evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; });
    await p.mouse.move(box.x + 120, box.y + 1); await sleep(400);
    const visto = await p.waitForFunction(() => [...document.querySelectorAll('.ed-gap button')].some(b => getComputedStyle(b).opacity === '1'), { timeout: 4000 }).then(() => true, () => false);
    check(visto, 'el «+» aparece al parar el mouse');
    await p.mouse.click(box.x + box.w / 2, box.y); await sleep(400);
    check(!!await p.$('.add-modal'), 'abre el catálogo de secciones');
    await clicEn(p, '.add-scroll button', 'Video');
    const desp = await secciones(p);
    check(desp.length === antes.length + 1 && !antes.includes(desp[3]) && desp[2] === antes[2], 'la sección cae justo ahí');
    await clicEn(p, '.ed-top button[aria-label="Deshacer"]');
    check((await secciones(p)).join() === antes.join(), 'Deshacer la quita');
    limpio(p, check);
  },
  'Navegar en el lienzo': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/editor/home');
    await clicEn(p, '.ed-canvas a[href*="/producto/"] img');
    check(/^#\/editor\/ver\/producto\//.test(await hash(p)), 'un clic en un producto abre su página en el editor: ' + await hash(p));
    check(!!await p.$('.ed-canvas [data-blk]') && !!await p.$('.ed-right .insp-tpl'), 'con la ficha y sus ajustes');
    await clicEn(p, '.ed-canvas a', 'Inicio');
    check(/^#\/editor\/home/.test(await hash(p)), 'el menú vuelve a la portada: ' + await hash(p));
    await clicEn(p, '.ed-mode button', 'Navegar');
    const r = await p.evaluate(() => { const h = [...document.querySelectorAll('.ed-canvas [data-ed]')].find(e => e.querySelector('h1')).getBoundingClientRect(); return { x: h.right - 60, y: h.top + 60 }; });
    await p.mouse.click(r.x, r.y); await sleep(600);
    check(/^#\/editor\/ver\/coleccion\//.test(await hash(p)), 'navegando, el banner lleva a su enlace: ' + await hash(p));
    await clicEn(p, '.ed-canvas a[href*="/producto/"]');
    check(/producto/.test(await hash(p)), 'y de ahí a un producto');
    const pedidos = (await p.estado()).orders.length;
    await clicEn(p, '.ed-canvas .sf-btn', 'Agregar');
    check((await p.estado()).orders.length === pedidos && /^#\/editor/.test(await hash(p)), 'nada sale del editor ni crea pedidos');
    await clicEn(p, '.ed-picker-btn'); await clicEn(p, '.ed-pop-l button', 'Inicio');
    check(/^#\/editor\/home/.test(await hash(p)), 'el selector de página vuelve al inicio');
    limpio(p, check);
  },
  'Texto dentro de un botón': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/editor/home');
    await clicEn(p, '.ed-canvas a [contenteditable="true"]', 'Comprar');
    check(/home/.test(await hash(p)) && !!await p.$('.ed-link-pill'), 'se edita y ofrece «Abrir enlace»');
    await p.click('.ed-link-pill'); await sleep(500);
    check(/\/ver\//.test(await hash(p)), 'y el enlace abre dentro del editor');
    limpio(p, check);
  },
  'Ofertas y agotado': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/editor/ver/producto/cafe-huila');
    await poner(p, 'Oferta', '2x1 hoy');
    check(JSON.stringify((await p.estado()).products.find(x => x.slug === 'cafe-huila')).includes('2x1 hoy'), 'la oferta queda en el producto');
    await clicEn(p, '.ed-right .link, .ed-right button', 'Color, forma');
    check(await p.evaluate(() => [...document.querySelectorAll('.th-group[open] summary')].some(x => x.textContent.includes('Etiquetas'))), 'lleva a los colores de las etiquetas');
    await poner(p, 'Texto en la etiqueta y el botón', 'Se acabó');
    check((await p.estado()).theme.soldText === 'Se acabó', 'cambia el texto de agotado');
    await p.ir('/tienda/producto/cafe-huila');
    check((await p.texto()).toLowerCase().includes('2x1 hoy'), 'el cliente ve la oferta');
    limpio(p, check);
  },
  'Publicar desde un producto no toca la portada': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/editor/home');
    await clicEn(p, '.ed-canvas h1[contenteditable="true"], .ed-canvas h1 [contenteditable="true"]');
    await p.keyboard.type('BORRADOR '); await p.evaluate(() => document.activeElement.blur()); await sleep(300);
    await p.ir('/editor/ver/producto/cafe-huila');
    check(await p.evaluate(() => document.querySelector('.ed-top .btn.primary').disabled), 'sin cambios de encabezado no hay nada que publicar');
    await clicEn(p, '.ed-left .sec-name', 'Barra de anuncio');
    await p.evaluate(() => { const e = document.querySelector('.ed-right .insp-b input.input, .ed-right .insp-b textarea'); e.focus(); e.select(); });
    await p.keyboard.type('Aviso nuevo'); await sleep(300);
    await clicEn(p, '.ed-top .btn.primary');
    const h = (await p.estado()).pages.find(x => x.id === 'home'); const pub = JSON.stringify(h.published.sections);
    check(pub.includes('Aviso nuevo'), 'sale el aviso nuevo');
    check(!pub.includes('BORRADOR') && JSON.stringify(h.sections).includes('BORRADOR'), 'el borrador de la portada sigue sin salir');
    limpio(p, check);
  },
  'Plantilla y colección': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/editor/ver/coleccion/todo');
    const cols = () => p.evaluate(() => getComputedStyle(document.querySelector('.ed-canvas .sf-grid')).gridTemplateColumns.split(' ').length);
    const a = await cols();
    await p.evaluate(() => { [...document.querySelectorAll('.ed-right .field')].find(f => f.textContent.includes('Columnas en computador')).querySelector('select').id = 'cc'; });
    await p.select('#cc', '3'); await sleep(400);
    const b = await cols(); check(a === 4 && b === 3, `columnas ${a} a ${b}`);
    await clicEn(p, '.ed-top button[aria-label="Deshacer"]');
    check(await cols() === 4, 'deshacer también cubre la configuración');
    await p.ir('/editor/ver/producto/cafe-huila');
    check((await p.$$('.tpl-zone .sec-row')).length > 8, 'la plantilla lista sus bloques');
    await clicEn(p, '.ed-canvas [data-blk] h1');
    check(!!await p.$('.tpl-zone .sec-row.on'), 'clic en el título elige su bloque');
    limpio(p, check);
  },
  'Celular': async ({ abrir, check }) => {
    const p = await abrir({ movil: true }); await p.ir('/editor/home');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no se desborda');
    await clicEn(p, '.ed-mobile-bar button', 'Secciones');
    check(await p.evaluate(() => document.querySelector('.ed-left').getBoundingClientRect().width > 300), 'abre el panel');
    limpio(p, check);
  },
});
