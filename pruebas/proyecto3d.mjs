// Sección «Proyecto inmobiliario en 3D»: se agrega desde el catálogo del editor, carga el modelo 3D y no rompe la app sin internet.
import { correr, sleep, URL0 } from './base.mjs';
const clicEn = async (p, sel, txt = '') => {
  await p.waitForFunction((s, t) => [...document.querySelectorAll(s)].some(e => e.offsetParent !== null && (!t || e.textContent.includes(t))), { timeout: 6000 }, sel, txt).catch(() => {});
  const h = await p.evaluateHandle((s, t) => [...document.querySelectorAll(s)].find(e => e.offsetParent !== null && (!t || e.textContent.includes(t))), sel, txt);
  const e = h.asElement(); if (!e) throw new Error('no está: ' + sel + ' ' + txt);
  await e.click(); await sleep(500);
};

await correr({
  'Agregar la sección 3D desde el editor': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/editor/home');
    const g = (await p.$$('.ed-gap'))[2];
    await g.evaluate(e => e.scrollIntoView({ block: 'center' })); await sleep(300);
    const box = await g.evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; });
    await p.mouse.move(box.x + 120, box.y + 1); await sleep(400);
    await p.mouse.click(box.x + box.w / 2, box.y); await sleep(400);
    check(await p.evaluate(() => [...document.querySelectorAll('.add-scroll button')].some(b => b.textContent.includes('Proyecto inmobiliario en 3D'))), 'aparece en el catálogo de secciones');
    await clicEn(p, '.add-scroll button', 'Proyecto inmobiliario en 3D');
    await sleep(600);
    check(!!await p.$('.ed-canvas .sf-3d'), 'la sección queda en la página');
    check(!!await p.$('.ed-canvas .sf-3d-go img'), 'muestra la portada antes de cargar el 3D (no gasta datos)');
    check(!p.errs.length, 'sin errores de página ' + (p.errs[0] || ''));
  },
  'El 3D carga dentro de la tienda': async ({ abrir, check }) => {
    const p = await abrir();
    const r = await p.evaluate(async base => {
      const f = async u => (await fetch(base + u)).status;
      return [await f('demos/torre3d/index.html'), await f('demos/torre3d/torre.glb'), await f('demos/torre3d/apto.glb'), await f('demos/lago3d/index.html'), await f('demos/lago3d/vallora.glb'), await f('demos/torre3d/portada.jpg')];
    }, URL0);
    check(r.every(x => x === 200), 'archivos del 3D disponibles: ' + r.join(','));
    const q = await p.browser().newPage(); const errs = []; q.on('pageerror', e => errs.push(e.message));
    await q.goto(URL0 + 'demos/torre3d/index.html?embed=1', { waitUntil: 'networkidle2', timeout: 60000 }); await q.waitForFunction(() => !!window.__torre && getComputedStyle(document.getElementById('velo')).opacity === '0', { timeout: 45000 }).catch(() => {});
    check(await q.evaluate(() => !!window.__torre && getComputedStyle(document.getElementById('velo')).opacity === '0'), 'la torre 3D termina de cargar');
    check(await q.evaluate(() => !document.querySelector('a[href="../"]')), 'en modo incrustado no sale el enlace a otras demos');
    await q.evaluate(() => window.__torre.elegirPiso(12)); await sleep(800);
    check(await q.$eval('#nivel', e => e.textContent.startsWith('12')), 'elegir piso muestra sus datos');
    check(!errs.length, 'la demo no da errores ' + (errs[0] || ''));
    await q.close();
  },
  'Sin internet la app no se cambia por la demo': async ({ abrir, check }) => {
    const p = await abrir();
    const sw = await p.evaluate(async b => (await fetch(b + 'sw.js')).text(), URL0);
    check(sw.includes("pathname.includes('/demos/')"), 'el service worker deja pasar las demos sin guardarlas');
  },
});
