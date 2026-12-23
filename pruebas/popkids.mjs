// Prueba de la tienda POP KIDS (copia de popkids.com.co) en modo demo.
// Requiere: npx vite --port 4317   ·   Uso: node pruebas/popkids.mjs [carpeta para capturas]
import { createRequire } from 'module';
const puppeteer = createRequire(new URL('../package.json', import.meta.url))('puppeteer-core');
const OUT = (process.argv[2] || '.') + '/';
const URL0 = process.env.URL0 || 'http://localhost:4317/';
let ok = 0, bad = 0;
const check = (c, m) => { if (c) { ok++; console.log('✓', m); } else { bad++; console.log('✗', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const pg = await b.newPage();
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.setViewport({ width: 1400, height: 900 });
await pg.goto(URL0, { waitUntil: 'domcontentloaded' });
// Datos viejos de la tienda de ejemplo: deben reemplazarse por la copia real.
await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('nx-store-current', 'popkids'); localStorage.setItem('nexlora-shop-v5:popkids', JSON.stringify({ products: [{ id: 'k1', title: 'Bloques de construcción POP' }] })); });
await pg.goto(URL0 + '#/tienda', { waitUntil: 'networkidle2' }); await pg.reload({ waitUntil: 'networkidle2' }); await wait(2500);
await pg.screenshot({ path: OUT + 'pk-inicio.jpg', type: 'jpeg', quality: 60, fullPage: true });
const home = await pg.evaluate(() => ({ cards: document.querySelectorAll('.sf-card').length, sw: document.querySelectorAll('.sf-card-sw button').length, bloques: document.body.innerText.includes('Bloques de construcción'), font: getComputedStyle(document.querySelector('.sf h2') || document.body).fontFamily, logo: !!document.querySelector('.sf-logo-img, .pz-logo img') }));
check(home.cards >= 8 && !home.bloques, `inicio con prendas reales (${home.cards} tarjetas, sin el ejemplo viejo)`);
check(home.sw > 0, `colores en miniatura en las tarjetas (${home.sw})`);
check(/Montserrat/.test(home.font) && home.logo, 'tema Prestige: Montserrat y logo');
// Tarjeta: tocar otro color cambia la foto y el enlace.
const card = await pg.evaluate(() => { const c = [...document.querySelectorAll('.sf-card')].find(x => x.querySelectorAll('.sf-card-sw button').length > 1); const before = c.querySelector('.sf-card-img img').src; c.querySelectorAll('.sf-card-sw button')[1].click(); return { before, id: [...document.querySelectorAll('.sf-card')].indexOf(c) }; });
await wait(300);
const after = await pg.evaluate(i => { const c = document.querySelectorAll('.sf-card')[i]; return { src: c.querySelector('.sf-card-img img').src, href: c.querySelector('.sf-card-img').getAttribute('href') }; }, card.id);
check(after.src !== card.before && /\?color=/.test(after.href), 'la tarjeta cambia de foto y de enlace al tocar un color');
// Ficha: solo las fotos del color elegido.
await pg.goto(URL0 + '#/tienda/producto/prueba-vestido-tutu-candy', { waitUntil: 'networkidle2' }); await wait(1500);
const f1 = await pg.evaluate(() => ({ thumbs: document.querySelectorAll('.sf-gal-thumbs button').length, sw: document.querySelectorAll('.sf-swatch').length, first: document.querySelector('.sf-gal-main img').src, det: [...document.querySelectorAll('.sf-pdetails summary')].map(s => s.textContent), now: !!document.querySelector('.sf-buynow') }));
check(f1.sw === 6, `selector de color con foto (${f1.sw} colores)`);
check(f1.thumbs > 0 && f1.thumbs <= 6, `galería solo con las fotos de un color (${f1.thumbs}, no 24)`);
check(f1.det.join() === 'Descripción,Características,Recomendaciones', 'plegables: ' + f1.det.join(', '));
check(f1.now, 'botón Comprar ahora');
await pg.screenshot({ path: OUT + 'pk-ficha.jpg', type: 'jpeg', quality: 60 });
await pg.evaluate(() => document.querySelectorAll('.sf-swatch')[3].click()); await wait(400);
const f2 = await pg.evaluate(() => ({ first: document.querySelector('.sf-gal-main img').src, sel: document.querySelector('.sf-opt .sf-swatches')?.parentElement.querySelector('span b')?.textContent }));
check(f2.first !== f1.first && /IRIS/i.test(f2.first), `al elegir ${f2.sel} cambian las fotos (${f2.first.split('/').pop().slice(0, 40)})`);
// Enlace corto de anuncio.
await pg.goto(URL0 + '#/tienda/producto/prueba-vestido-tutu-candy?color=BANANA&talla=6', { waitUntil: 'networkidle2' }); await wait(1200);
const f3 = await pg.evaluate(() => [...document.querySelectorAll('.sf-opt > span b')].map(x => x.textContent).join(' / ') + ' | ' + document.querySelector('.sf-gal-main img').src);
check(/^6 \/ Banana/.test(f3) && /BANANA/i.test(f3), 'enlace ?color=BANANA&talla=6 abre talla 6 color Banana: ' + f3.split(' | ')[0]);
// Panel: el tema actual es el de POP KIDS.
await pg.goto(URL0 + '#/tienda-online/temas', { waitUntil: 'networkidle2' }); await wait(1500);
const th = await pg.evaluate(() => document.querySelector('.theme-cur > div:last-child h2')?.textContent);
check(th === 'POP KIDS · Prestige', 'Tienda online → Temas → Tema actual: ' + th);
await pg.screenshot({ path: OUT + 'pk-temas.jpg', type: 'jpeg', quality: 60 });
// Celular.
await pg.setViewport({ width: 390, height: 844, isMobile: true });
await pg.goto(URL0 + '#/tienda/producto/leggins-nina-candy', { waitUntil: 'networkidle2' }); await wait(1500);
await pg.screenshot({ path: OUT + 'pk-celular.jpg', type: 'jpeg', quality: 60, fullPage: true });
// Icono de la pestaña, tamaño del logo y foto al elegir color (dic. 2026).
await pg.setViewport({ width: 1400, height: 900 }); await pg.goto(URL0 + '#/tienda/coleccion/todo', { waitUntil: 'networkidle2' }); await wait(1500);
await pg.waitForFunction(() => document.querySelector('.pz-logo img')?.naturalWidth > 0, { timeout: 8000 }).catch(() => {});
const marca = await pg.evaluate(() => ({ vis: document.querySelector('.pz-logo img')?.naturalWidth > 0, ic: document.querySelector('link[rel~=icon]')?.href || '', w: Math.round(document.querySelector('.pz-logo img')?.getBoundingClientRect().width || 0) }));
check(/cdn.shopify.com.*REVISAR-SI-SE-VE/.test(marca.ic), 'icono de la pestaña: la «O» verde de POP');
check(marca.vis, 'el logo carga (no queda en blanco)');
check(marca.w === 125, `logo de 125 px como popkids.com.co (${marca.w})`);
await pg.evaluate(() => { const c = [...document.querySelectorAll('.sf-card')].find(c => c.querySelectorAll('.sf-card-sw button').length > 2); c.id = 'kk'; c.scrollIntoView({ block: 'center' }); }); await wait(400);
await (await pg.$$('#kk .sf-card-sw button'))[1].click(); await wait(600);
const foto = await pg.evaluate(() => ({ main: document.querySelector('#kk .sf-card-img img').src.split('?')[0], alt: getComputedStyle(document.querySelector('#kk .sf-card-alt')).opacity }));
check(/1\.png$/.test(foto.main) && foto.alt === '0', 'al elegir color se ve el frente, no la espalda');
await pg.mouse.move(2, 2); await wait(300);
// Tienda guardada con la versión 3: se corrigen icono y logo sin tocar lo demás.
await pg.evaluate(() => { const k = 'nexlora-shop-v5:popkids'; const s = JSON.parse(localStorage.getItem(k)); s._template = 'popkids-real-3'; s.settings.favicon = 'https://popkids.com.co/cdn/shop/files/LOGO-NEGRO-_1.png?width=96'; s.settings.storeName = 'POP editado'; for (const p of s.pages) for (const x of p.sections) if (x.type === 'header') x.settings.logoWidth = 110; localStorage.setItem(k, JSON.stringify(s)); });
await pg.reload({ waitUntil: 'networkidle2' }); await wait(1200);
const v3 = await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('nexlora-shop-v5:popkids')); return { ic: s.settings.favicon, n: s.settings.storeName, w: s.pages.find(p => p.kind === 'inicio').sections.find(x => x.type === 'header').settings.logoWidth, t: s._template }; });
check(/REVISAR/.test(v3.ic) && /cdn.shopify.com/.test(v3.ic) && v3.w === 125 && v3.n === 'POP editado' && v3.t === 'popkids-real-5', 'una tienda de la versión 3 se actualiza y conserva lo editado');
check(!errs.length, 'sin errores de JavaScript ' + errs.slice(0, 2).join(' | '));
await b.close();
console.log(`\n${ok} bien, ${bad} mal`);
process.exit(bad ? 1 : 0);
