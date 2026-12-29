// Formularios con imagen arriba, a la izquierda o a la derecha: ventana, panel, sección y página, en PC y celular.
// Requiere vite preview. Uso: URL0=http://localhost:4317/ [SALIDA=carpeta] node pruebas/formimagen.mjs
import { browser, page, sleep, click } from './lib.mjs';
const U = process.env.URL0 || 'http://localhost:4317/'; const OUT = process.env.SALIDA; const KEY = 'nexlora-shop-v5';
let mal = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) mal++; };
const corte = setTimeout(() => { console.log('✗ se cortó por tiempo'); process.exit(1); }, 80000);
const IMG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="#c96f4a"/><circle cx="400" cy="420" r="220" fill="#f3d9b1"/></svg>');
const b = await browser();
const abrir = async (w, h, type, imagePos, hash) => {
  const p = await page(b, { w, h }); await p.goto(U + 'nx-config.js'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('nx-store-current', 'aurora'); });
  await p.goto(U + '#/tienda/carrito'); for (let i = 0; i < 40 && !(await p.evaluate(k => !!localStorage.getItem(k), KEY)); i++) await sleep(150);
  await p.evaluate((k, type, imagePos, IMG) => {
    const s = JSON.parse(localStorage.getItem(k)); const f = s.forms[0]; s.games = [];
    s.forms = [{ ...f, id: 'fm-x', type, active: true, image: IMG, imagePos, title: 'Prueba de imagen', offer: { on: false }, trigger: { delay: 0, exitIntent: false, scroll: 0, pages: 'todas', audience: 'todos', every: 0 } }];
    const h = s.pages.find(q => q.kind === 'inicio'); const secs = [{ id: 'zf', type: 'form-embed', hidden: false, settings: { formId: 'fm-x' } }]; if (type === 'inline') { h.sections = secs; h.published = { ...h.published, sections: secs }; }
    localStorage.setItem(k, JSON.stringify(s));
  }, KEY, type, imagePos, IMG);
  await p.goto('about:blank'); await p.goto(U + hash); for (let i = 0; i < 40 && !(await p.$('.sf-form-title')); i++) await sleep(150); await sleep(700); return p;
};
const medir = p => p.evaluate(() => { const r = s => { const e = document.querySelector(s)?.getBoundingClientRect(); return e && { x: e.left, y: e.top, w: e.width, h: e.height, r: e.right, b: e.bottom }; }; return { img: r('.sf-form-side, .sf-form-img'), t: r('.sf-form-title'), caja: r('.sf-form-box'), col: r('.sf-form-col'), modal: r('.sf-form-modal'), W: innerWidth, H: innerHeight, sw: document.documentElement.scrollWidth }; });
const caso = async ([w, h, type, pos, hash, espera]) => {
  const p = await abrir(w, h, type, pos, hash); const m = await medir(p); const n = `${type} · ${pos || 'sin elegir'} · ${w} px`;
  const donde = !m.img || !m.t ? 'nada' : m.img.r <= m.t.x + 1 ? 'izquierda' : m.img.x >= m.t.x + 100 && m.img.y < m.t.y ? (m.img.x >= m.col?.r - 1 ? 'derecha' : 'arriba') : 'arriba';
  ok(donde === espera && m.sw <= m.W && (espera === 'arriba' || Math.abs(m.img.h - m.caja.h) < 4) && (type !== 'popup' || (m.caja.x >= 0 && m.caja.r <= m.W)) && (!m.modal || !m.col || Math.abs(m.modal.r - m.caja.r) < 2), `${n}: ${donde}` + (donde === espera ? '' : ' ' + JSON.stringify(m)));
  if (OUT) await p.screenshot({ path: `${OUT}/fi-${type}-${pos || 'x'}-${w}.jpg`, type: 'jpeg', quality: 65 });
  if (type === 'page' && w > 600) { await p.evaluate(() => { document.querySelector('.sf-form-box').requestSubmit(); }); await sleep(300); ok(!!(await p.$('.sf-field-err')), 'los errores salen dentro del formulario'); const e = await medir(p); ok(Math.abs(e.img.h - e.caja.h) < 4, 'la imagen acompaña el alto al crecer'); }
  ok(!p.errors.length, n + ': sin errores ' + p.errors.slice(0, 1)); await p.close();
};
try {
  const T = '#/tienda', F = '#/tienda/f/fm-x';
  const casos = [[1280, 900, 'popup', 'izquierda', T, 'izquierda'], [1280, 900, 'popup', 'derecha', T, 'derecha'], [390, 844, 'popup', 'derecha', T, 'arriba'], [1280, 900, 'popup', undefined, T, 'arriba'], [1280, 900, 'flyout', 'izquierda', T, 'arriba'],
    [1280, 900, 'page', 'derecha', F, 'derecha'], [390, 844, 'page', 'izquierda', F, 'arriba'], [1280, 900, 'inline', 'izquierda', T, 'izquierda'], [390, 844, 'inline', 'derecha', T, 'arriba']];
  // Una a la vez: todas las pestañas comparten el mismo localStorage.
  for (const c of casos) await caso(c);
  const p = await abrir(1366, 900, 'popup', 'arriba', T); await p.goto(U + '#/apps/formularios/fm-x'); await sleep(1800);
  await click(p, '.seg-pick button', 'A la derecha'); await sleep(500);
  const r = await p.evaluate(k => { const s = document.querySelector('.form-prev-stage').getBoundingClientRect(); const c = document.querySelector('.form-prev-stage .sf-form-box').getBoundingClientRect(); const i = document.querySelector('.form-prev-stage .sf-form-side')?.getBoundingClientRect(); const t = document.querySelector('.form-prev-stage .sf-form-title').getBoundingClientRect(); return { cabe: c.left >= s.left && c.right <= s.right, lado: i && i.left > t.left + 60, pos: JSON.parse(localStorage.getItem(k)).forms[0].imagePos }; }, KEY);
  ok(r.cabe && r.lado, 'panel: la vista previa muestra la imagen a la derecha y cabe ' + JSON.stringify(r)); ok(!p.errors.length, 'panel sin errores ' + p.errors.slice(0, 1));
  if (OUT) await p.screenshot({ path: `${OUT}/fi-panel.jpg`, type: 'jpeg', quality: 65 });
} catch (e) { ok(false, 'Error: ' + e.message); } finally { clearTimeout(corte); await b.close(); }
console.log(mal ? mal + ' mal' : 'todo bien'); process.exit(mal ? 1 : 0);
