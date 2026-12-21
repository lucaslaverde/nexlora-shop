// Auditor: recorre panel y tienda de las 5 tiendas de prueba (PC y celular) y lista problemas.
// Requiere el sitio en el puerto 4317 (npx vite preview --port 4317). Uso: node pruebas/auditar.mjs [salida.json]
import { createRequire } from 'module';
import fs from 'fs';
const puppeteer = createRequire(new URL('../package.json', import.meta.url))('puppeteer-core');
const URL0 = process.env.URL0 || 'http://localhost:4317/';
const src = fs.readFileSync(new URL('../src/AdminShell.jsx', import.meta.url), 'utf8');
const nav = [...new Set([...src.split('const ALIASES')[0].matchAll(/'(\/[a-z0-9/-]*)'/g)].map(m => m[1]))];
const tabs = ['general', 'plan', 'usuarios', 'pagos', 'envios', 'impuestos', 'politicas', 'servidor', 'ia', 'notificaciones', 'medicion', 'legal', 'dominios', 'mercados', 'checkout'];
const ADMIN = [...nav, ...tabs.map(t => '/configuracion/' + t), '/apps/resenas', '/proveedores/dropshipping/catalogo', '/pedidos/nuevo', '/productos/nuevo'];
const SHOP = ['', '/coleccion/todo', '/buscar', '/checkout', '/pedido', '/cuenta', '/favoritos', '/blog', '/pqr', '/cotizar', '/p/terminos', '/p/privacidad', '/p/envios-y-devoluciones', '/p/contacto', '/no-existe'];
const STORES = (process.env.STORES || 'aurora,popkids,nova,print3d,market').split(',');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function scan() {
  const out = []; const vis = e => { if (e.closest('[inert]') || (e.checkVisibility && !e.checkVisibility())) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const id = e => (e.tagName.toLowerCase() + '.' + String(e.className?.baseVal ?? e.className).trim().split(/\s+/).slice(0, 2).join('.') + ' «' + (e.innerText || e.placeholder || e.alt || '').trim().slice(0, 30) + '»').replace(/\n/g, ' ');
  const t = document.body.innerText;
  for (const m of t.matchAll(/.{0,25}\b(undefined|NaN|\[object Object\]|Invalid Date|Infinity)\b.{0,15}/g)) out.push(['texto', m[0]]);
  const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) {
    const e = [...document.querySelectorAll('body *')].filter(x => x.getBoundingClientRect().right > W + 1 && vis(x)).slice(0, 2);
    out.push(['desborde', document.documentElement.scrollWidth - W + 'px ' + e.map(id).join(' | ')]);
  }
  document.querySelectorAll('button,a[href]').forEach(e => { if (vis(e) && !(e.innerText || '').trim() && !e.getAttribute('aria-label') && !e.title && !e.querySelector('img[alt]:not([alt=""]),[aria-label]')) out.push(['sin nombre', id(e) + ' ' + (e.getAttribute('href') || '')]); });
  document.querySelectorAll('input:not([type=hidden]),select,textarea').forEach(e => { if (vis(e) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.closest('label') && !(e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) && !e.placeholder && !e.title) out.push(['campo sin etiqueta', id(e) + ' en ' + (e.parentElement.innerText || '').slice(0, 30).replace(/\n/g, ' ')]); });
  document.querySelectorAll('img').forEach(e => { if (e.complete && !e.naturalWidth && e.getAttribute('src') && vis(e)) out.push(['imagen rota', e.src.slice(0, 90)]); if (!e.hasAttribute('alt')) out.push(['imagen sin alt', e.src.slice(-50)]); });
  const h1 = [...document.querySelectorAll('h1')].filter(vis).length; if (h1 !== 1) out.push(['h1', h1 + ' títulos principales']);
  const ids = {}; document.querySelectorAll('[id]').forEach(e => { ids[e.id] = (ids[e.id] || 0) + 1; }); for (const [k, n] of Object.entries(ids)) if (n > 1) out.push(['id repetido', k]);
  document.querySelectorAll('a[href^="#/tienda"]').forEach(e => { if (!e.closest('[inert]')) out.push(['_link', e.getAttribute('href')]); });
  document.querySelectorAll('button button,a a,a button,button a').forEach(e => out.push(['interactivo anidado', id(e)]));
  if (W < 500) document.querySelectorAll('button,a.sf-btn,.sf input:not([type=checkbox]):not([type=radio]),.sf select').forEach(e => { const r = e.getBoundingClientRect(); if (vis(e) && (r.height < 28 || r.width < 24)) out.push(['toque pequeño', `${Math.round(r.width)}x${Math.round(r.height)} ` + id(e)]); });
  if (W < 500) document.querySelectorAll('.sf input,.sf select,.sf textarea').forEach(e => { if (vis(e) && parseFloat(getComputedStyle(e).fontSize) < 16 && !/checkbox|radio|range/.test(e.type)) out.push(['zoom iOS', getComputedStyle(e).fontSize + ' ' + id(e)]); });
  // contraste
  const lum = c => { const a = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
  const p = s => { const m = s.match(/[\d.]+/g)?.map(Number); return m && { c: m.slice(0, 3), a: m[3] ?? 1 }; };
  const bg = e => { const st = []; for (; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none' || (s.position === 'absolute' && e.closest('.sf-hero,.sf-banner'))) return null; const b = p(s.backgroundColor); if (b?.a > 0) { st.push(b); if (b.a === 1) break; } } let r = [255, 255, 255]; for (const b of st.reverse()) r = r.map((v, i) => v * (1 - b.a) + b.c[i] * b.a); return r; };
  const seen = new Set(); const tw = document.createTreeWalker(document.body, 4); let n;
  while ((n = tw.nextNode())) { const e = n.parentElement; if (!n.data.trim() || !e || seen.has(e) || !vis(e) || e.closest('[disabled],.off,.out,script,style,svg,iframe')) continue; seen.add(e); const s = getComputedStyle(e); const f = p(s.color), b = bg(e); if (!f || !b) continue; let op = f.a; for (let x = e; x; x = x.parentElement) op *= +getComputedStyle(x).opacity; if (op < .3) continue; const c = f.c.map((v, i) => v * op + b[i] * (1 - op)); const l1 = lum(c), l2 = lum(b); const r = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05); const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700); if (r < (big ? 3 : 4.5) - .05) out.push(['contraste', r.toFixed(1) + ' ' + id(e)]); }
  return out;
}

const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const found = {}; let visits = 0;
const add = (kind, what, where) => { const k = kind + ' · ' + what; (found[k] ||= { n: 0, donde: [] }).n++; if (found[k].donde.length < 3) found[k].donde.push(where); };
async function run(store, mobile) {
  const ctx = await b.createBrowserContext(); const pg = await ctx.newPage(); let at = '';
  await pg.setViewport(mobile ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1366, height: 860 });
  pg.on('pageerror', e => add('ERROR JS', e.message.slice(0, 140), at)); pg.on('dialog', d => d.dismiss());
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) add('consola', m.text().slice(0, 140), at); });
  await pg.goto(URL0 + 'nx-config.js'); await pg.evaluate(s => { localStorage.setItem('nx-store-current', s); ['g1', 'g2', 'g3', 'g4'].forEach(g => localStorage.setItem('nx-game-' + g, '1')); }, store);
  await pg.goto(URL0 + '#/', { waitUntil: 'load' }); await sleep(1800);
  const st = await pg.evaluate(k => JSON.parse(localStorage.getItem(k)), store === 'aurora' ? 'nexlora-shop-v5' : 'nexlora-shop-v5:' + store);
  const prod = st.products.filter(p => p.status === 'activo');
  const v = prod.find(p => p.variants?.length) || prod[1];
  const out = prod.find(p => (p.variants?.length ? p.variants.every(x => x.stock <= 0) : p.stock <= 0));
  const A = [...ADMIN, '/pedidos/' + st.orders[0]?.id, '/productos/' + prod[0].id, '/clientes/' + st.customers[0]?.id, '/conversaciones/' + st.conversations?.[0]?.id, '/juegos/' + st.games?.[0]?.id, '/editor/' + st.pages[0].id].filter(x => !/undefined/.test(x));
  const S = [...SHOP, ...[prod[0], v, out].filter(Boolean).map(p => '/producto/' + p.slug), ...st.collections.slice(0, 2).map(c => '/coleccion/' + c.id), ...st.pages.filter(p => p.published && p.kind !== 'inicio').map(p => '/p/' + p.slug)];
  const list = [...(process.env.SOLO === 'tienda' ? [] : A), ...[...new Set(S)].map(x => '/tienda' + x)];
  await pg.evaluate(pid => localStorage.setItem('nexlora-shop-cart', JSON.stringify([{ productId: pid, qty: 2 }])), prod.find(p => !p.variants?.length && p.stock > 2)?.id || prod[0].id);
  await pg.reload({ waitUntil: 'load' });
  const slugs = new Set(['', ...st.products.map(p => 'producto/' + p.slug), ...st.pages.map(p => 'p/' + p.slug), ...st.collections.map(c => 'coleccion/' + c.id), 'coleccion/todo', 'p/terminos', 'p/privacidad', 'p/envios-y-devoluciones', 'p/contacto', 'p/nosotros']);
  for (const r of list) {
    at = store + (mobile ? ' 📱' : ' 🖥') + r; visits++;
    await pg.evaluate(h => { location.hash = h; }, r); await sleep(r.startsWith('/tienda') || r.startsWith('/editor') ? 420 : 200);
    for (const [k, w] of await pg.evaluate(scan).catch(e => [['ERROR al revisar', e.message.slice(0, 100)]])) {
      if (k === '_link') { const x = w.replace(/^#\/tienda\/?/, '').split('?')[0]; if (/^(p|producto|coleccion)\//.test(x) && !slugs.has(decodeURIComponent(x))) add('enlace roto', store + ' ' + w, at); continue; }
      if (r.startsWith('/editor') && k === 'h1') continue;
      add(k, w, at);
    }
  }
  await ctx.close();
}
const t0 = Date.now(); const jobs = STORES.flatMap(s => [[s, 0], [s, 1]]);
await Promise.all(Array.from({ length: +process.env.HILOS || 10 }).map(async () => { while (jobs.length) await run(...jobs.shift()); }));
await b.close();
const rows = Object.entries(found).sort((a, c) => a[0].localeCompare(c[0]));
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(found, null, 1));
const by = {}; rows.forEach(([k, x]) => { const g = k.split(' · ')[0]; (by[g] ||= []).push([k, x]); });
console.log(`${visits} visitas en ${Math.round((Date.now() - t0) / 1000)} s`);
for (const [g, l] of Object.entries(by)) { console.log(`\n## ${g}: ${l.length} distintos`); l.sort((a, c) => c[1].n - a[1].n).slice(0, +process.env.TOP || 14).forEach(([k, x]) => console.log(` ${x.n}× ${k.slice(g.length + 3)}  → ${x.donde[0]}`)); }
