// Recorrido 3D: la sección se agrega en el editor, el 3D sigue el deslizamiento y la página de venta arma el pedido.
import { correr, sleep, URL0 } from './base.mjs';
const agregar = async p => {
  await p.ir('/editor/home'); await p.waitForSelector('.ed-gap', { timeout: 20000 }); const g = (await p.$$('.ed-gap'))[2];
  await g.evaluate(e => e.scrollIntoView({ block: 'center' })); await sleep(300);
  const r = await g.evaluate(e => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y }; });
  await p.mouse.move(r.x - 90, r.y + 1); await sleep(400); await p.mouse.click(r.x, r.y); await sleep(400);
  await p.clic('.add-scroll button', 'Recorrido 3D al deslizar'); await sleep(500);
};
const marcoDe = async p => { for (let i = 0; i < 60; i++) { const f = p.frames().find(x => x.url().includes('pieza.html')); if (f && await f.evaluate(() => !!window.__pieza?.lista).catch(() => false)) return f; await sleep(250); } throw new Error('el 3D no cargó'); };
const deslizar = (p, q) => p.evaluate(q => { const e = document.querySelector('.sf-r3d'); let s = e.parentElement; while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement; s ||= document.scrollingElement; const top = e.getBoundingClientRect().top - (s === document.scrollingElement ? 0 : s.getBoundingClientRect().top) + s.scrollTop; s.scrollTo({ top: top + (e.getBoundingClientRect().height - e.firstElementChild.getBoundingClientRect().height) * q, behavior: 'instant' }); }, q);
const pega = p => p.evaluate(() => { const f = document.querySelector('.sf-r3d-fijo').getBoundingClientRect(), c = document.querySelector('.ed-canvas-wrap')?.getBoundingClientRect().top || 0; return Math.abs(f.top - c) < 20; });

await correr({
  'Enlaces peligrosos': async ({ abrir, check }) => {
    const { safeLink } = await import('../src/blog.js');
    check(['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,x', 'vbscript:x'].every(x => safeLink(x) === '#'), 'el botón no acepta código');
    check(['#/tienda', '#pedir', '/ruta', 'https://a.co/x?y=1', 'tel:+573001234567', 'mailto:a@b.co'].every(x => safeLink(x) === x), 'los enlaces normales siguen igual');
    const p = await abrir(); await agregar(p); check(await p.evaluate(() => [...document.querySelectorAll('.sf-r3d a.sf-btn')].every(a => a.getAttribute('href') === '#/tienda')), 'los dos botones llevan a la tienda');
  },
  'Ámbar: se agrega sin borrar lo guardado': async ({ abrir, check }) => {
    const p = await abrir({ store: 'perfumes' }); const tipos = st => st.pages.find(x => x.kind === 'inicio').published.sections.map(x => x.type);
    await p.ir('/tienda'); await p.waitForSelector('.sf-r3d', { timeout: 15000 });
    // Tienda guardada antes de esta versión: sin la sección ni la marca, con un cambio del dueño.
    const editar = f => p.evaluate((k, f) => { const st = JSON.parse(localStorage.getItem(k)); new Function('st', f)(st); localStorage.setItem(k, JSON.stringify(st)); }, p.key, f);
    const quitar = "const h = st.pages.find(x => x.kind === 'inicio'); for (const o of [h, h.published]) o.sections = o.sections.filter(x => x.type !== 'recorrido-3d');";
    const reabrir = async () => { await p.goto(URL0 + '#/tienda', { waitUntil: 'load' }); await sleep(1500); };
    const guardada = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), p.key);
    await p.estado(); await p.goto(URL0 + 'nx-config.js'); await editar(quitar + "delete st._recorrido3d; st.products[0].price = 123456;"); await reabrir();
    const v = await p.$$eval('.sf-sec', l => l.map(e => e.className)); const i = v.findIndex(c => c.includes('recorrido-3d'));
    check(i > 0 && v[i + 1]?.includes('scent-quiz') && v.filter(c => c.includes('recorrido-3d')).length === 1, 'aparece una vez, justo antes del test');
    const st = await guardada(); check(st.products[0].price === 123456, 'el cambio del dueño sigue');
    await p.goto(URL0 + 'nx-config.js'); await editar(quitar + 'st._recorrido3d = true;'); await reabrir();
    check(!await p.$('.sf-r3d') && !tipos(await guardada()).includes('recorrido-3d'), 'si el dueño la borra, no vuelve');
    check(await p.evaluate(async () => ((await fetch('ambar/b/recorrido.webp')).headers.get('content-type') || '').startsWith('image/')), 'la foto de carga de Ámbar existe');
    check(!p.errs.length, 'sin errores ' + (p.errs[0] || ''));
  },
  'En el editor': async ({ abrir, check }) => {
    const p = await abrir(); await agregar(p);
    check(!!await p.$('.ed-canvas .sf-r3d'), 'la sección queda en la página');
    await deslizar(p, 0.5); const f = await marcoDe(p);
    // Las fotos de arriba cambian el alto de la página al llegar: se vuelve a deslizar cuando el alto ya no cambia.
    for (let a = -1, i = 0; i < 20; i++) { const h = await p.evaluate(() => document.querySelector('.ed-canvas-wrap').scrollHeight); if (h === a) break; a = h; await sleep(400); }
    await deslizar(p, 0.5); await f.waitForFunction(() => Math.abs(window.__pieza.p - 0.5) < 0.05 && +document.getElementById('et').style.opacity > 0.9, { timeout: 15000 }).catch(() => {});
    const pos = await p.evaluate(() => ['.sf-r3d', '.sf-r3d-fijo', '.ed-canvas-wrap'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.top | 0, r.height | 0]; }).join(' / '));
    check(await pega(p), 'el producto se queda fijo mientras se desliza (' + pos + ')');
    const q = await f.evaluate(() => window.__pieza.p); check(Math.abs(q - 0.5) < 0.05, 'el 3D sigue el deslizamiento: ' + q.toFixed(2));
    check(await f.evaluate(() => [...document.querySelectorAll('.r3-et span')].some(e => e.textContent === 'Batería') && +document.getElementById('et').style.opacity > 0.9), 'muestra los nombres de las piezas');
    const v = await p.evaluate(() => [...document.querySelectorAll('.sf-r3d-textos > div')].filter(e => +e.style.opacity > 0.5).length); check(v === 1, 'un solo texto a la vez: ' + v);
    check(!p.errs.length, 'sin errores ' + (p.errs[0] || ''));
  },
  'Página de venta': async ({ abrir, check }) => {
    const p = await abrir(); await p.goto(URL0 + 'demos/recorrido3d/index.html?marca=Prueba', { waitUntil: 'load' });
    await p.waitForFunction(() => window.__recorrido, { timeout: 30000 });
    check(await p.evaluate(() => !!window.__recorrido.modelos.lampara && !document.body.classList.contains('sin3d')), 'cargan los tres productos');
    check(await p.$eval('#marca', e => e.value) === 'Prueba', 'la marca del enlace queda puesta');
    await p.evaluate(() => { const i = document.querySelector('#f-que'); i.value = 'termos'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    const t = await p.$eval('#mensaje', e => e.textContent); check(t.includes('para Prueba') && t.includes('Vendo termos') && !t.includes('undefined'), 'el pedido se escribe solo');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no se sale de ancho');
    check(!p.errs.length, 'sin errores ' + (p.errs[0] || ''));
  },
  'Página de venta sin 3D': async ({ abrir, check }) => {
    const p = await abrir({ movil: true }); await p.evaluateOnNewDocument(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await p.goto(URL0 + 'demos/recorrido3d/index.html', { waitUntil: 'load' }); await p.waitForFunction(() => document.body.classList.contains('sin3d'), { timeout: 15000 }).catch(() => {});
    check(await p.evaluate(() => document.body.classList.contains('sin3d') && getComputedStyle(document.querySelector('.paso')).visibility === 'visible'), 'queda la imagen con el texto y el botón');
    check(await p.evaluate(async () => ((await fetch('portada.jpg')).headers.get('content-type') || '').startsWith('image/')), 'la imagen de respaldo existe');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'en celular no se sale de ancho');
  },
});
