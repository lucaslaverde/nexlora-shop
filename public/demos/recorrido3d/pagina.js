import { crearEstudio, crearEtiquetas, CSS_ETIQUETAS, tramo } from './motor.js';

// Número de WhatsApp con indicativo (ej. 573001234567). Vacío: el botón copia el pedido.
const WHATSAPP = '';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
document.head.append(Object.assign(document.createElement('style'), { textContent: CSS_ETIQUETAS }));
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const cab = $('#cab'), solido = $('.solido'), nav = $$('#cab nav a');
const FONDO = { audifonos: '#dfe6e3', perfume: '#4a2530', lampara: '#c5ccd4', torre: '#a9c0cf', prueba: '#cfd8d4' };
const PARADAS = { audifonos: [0, 0.55, 0.72], perfume: [0, 0.5, 0.92], lampara: [0.2, 0.65, 1], torre: [0.02, 0.4, 0.85], prueba: [0] };
const escenas = $$('.escena').map(el => ({ el, tipo: el.dataset.modelo, pasos: [...el.querySelectorAll('.paso')].map(p => ({ p, de: +p.dataset.de, a: +p.dataset.a })) }));

/* ---- textos y navegación (funcionan aunque no haya 3D) ---- */
let vh = innerHeight, marca = (new URLSearchParams(location.search).get('marca') || '').slice(0, 18);
const medir = () => { vh = $('.fijo').clientHeight || innerHeight; for (const s of escenas) { const r = s.el.getBoundingClientRect(); s.y = r.top + scrollY; s.h = r.height; } };
function pintarTextos(y) {
  escenas.forEach((s, i) => {
    const p = (y - s.y) / Math.max(1, s.h - vh), va = 1 - tramo((y - (s.y + s.h - vh)) / vh, 0, 0.22), fuera = y < s.y - vh || y > s.y + s.h;
    for (const q of s.pasos) {
      const v = fuera ? 0 : va * Math.min(q.de < 0 ? 1 : tramo(p, q.de, q.de + 0.05), q.a > 1 ? 1 : 1 - tramo(p, q.a - 0.05, q.a));
      if (q.v !== v) { q.v = v; q.p.style.opacity = v; q.p.style.visibility = v > 0.02 ? 'visible' : 'hidden'; }
    }
    const act = y >= s.y - vh / 2 && y < s.y + s.h - vh / 2; if (nav[i]) act ? nav[i].setAttribute('aria-current', 'true') : nav[i].removeAttribute('aria-current');
  });
  cab.classList.toggle('sobre', solido.getBoundingClientRect().top < 60);
}
// El menú lleva al momento más claro de cada producto, no a su primer cuadro.
nav.forEach((a, i) => a.addEventListener('click', e => { e.preventDefault(); const s = escenas[i]; scrollTo({ top: s.y + (s.h - vh) * (i === 0 ? 0 : 0.03), behavior: quieto.matches ? 'auto' : 'smooth' }); }));

/* ---- 3D ---- */
let est, etiquetas, giro = 0, giroMeta = 0, abrir = 0, abrirMeta = 0, sucio = true, y = scrollY, arrastra = null;
const modelos = {};
const vertical = () => est.ancho / est.alto < 0.85;
const progreso = (s, y) => (y - s.y) / Math.max(1, s.h - vh);
function activos(y) {
  const l = [];
  for (const s of escenas) {
    const entra = (s.y - y) / vh, sale = (y - (s.y + s.h - vh)) / vh; if (entra >= 1 || sale >= 1) continue;
    const m = modelos[s.tipo === 'prueba' ? 'audifonos' : s.tipo]; if (!m) continue;
    let p = progreso(s, y); if (s.tipo === 'prueba') p = 0; if (quieto.matches) p = PARADAS[s.tipo].reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a));
    const x = entra > 0 ? tramo(entra, 0, 1) : sale > 0 ? -tramo(sale, 0, 1) : 0;
    if (Math.abs(x) > 0.985) continue;
    l.push({ s, m, p: s.tipo === 'prueba' ? abrir * 0.5 : p, x });
  }
  return l;
}
// Dónde queda el producto para no tapar el texto
function lugar(a) {
  const { tipo } = a.s;
  if (vertical()) return { dx: 0, dy: tipo === 'prueba' ? -0.2 : tipo === 'audifonos' && a.p < 0.2 ? -0.17 : -0.11, zoom: tipo === 'prueba' ? 1.75 : tipo === 'torre' ? 1.35 : 1.42 };
  if (tipo === 'audifonos') { const e = tramo(a.p, 0.1, 0.36) * (1 - tramo(a.p, 0.82, 0.98)); return { dx: 0.22 * (1 - e) * (a.p > 0.6 ? 0 : 1), dy: -0.055 * e, zoom: 1.04 + 0.3 * e }; }
  if (tipo === 'prueba') return { dx: 0.22 - 0.03 * abrir, dy: 0, zoom: 1.15 + 0.75 * abrir };
  if (tipo === 'torre') { const d = tramo(a.p, 0.5, 0.78); return { dx: 0.17 + 0.05 * d, dy: 0, zoom: 1.1 + 0.35 * d }; }
  return { dx: tipo === 'lampara' ? -0.17 : 0.17, dy: 0, zoom: 1.1 };
}
function pintar3d(y) {
  const l = activos(y); if (!l.length) return;
  l.sort((a, b) => Math.abs(a.x) - Math.abs(b.x)); const u = lugar(l[0]);
  if (l[1]) { const v = lugar(l[1]), k = Math.abs(l[0].x); for (const c in u) u[c] += (v[c] - u[c]) * k; }
  est.pintar(l, { ...u, giroExtra: l[0].s.tipo === 'prueba' ? giro : 0 });
  etiquetas(est.puntos(l[0].m), Math.abs(l[0].x) < 0.01 ? l[0].m.etiquetas(l[0].p) * (l[0].s.tipo === 'prueba' ? 1 - tramo(Math.abs(giro), 0.1, 0.35) : 1) : 0);
}
// Prepara sombreadores y texturas antes de que el producto aparezca, para que no se trabe al llegar.
async function calentar(m) { m.marco.visible = true; await est.renderer.compileAsync(est.scene, est.cam).catch(() => {}); est.pintar([{ m, p: 0.5, x: 0 }]); est.pintar([{ m, p: 0.9, x: 0 }]); }
let pidioTorre = false;
async function cargarTorre() {
  if (pidioTorre) return; pidioTorre = true;
  try { modelos.torre = await est.sumar('torre', { fondo: FONDO.torre }); await calentar(modelos.torre); sucio = true; }
  catch { pidioTorre = false; setTimeout(() => { sucio = true; }, 4000); }
}
let t0 = 0;
function cuadro(t = 0) {
  const k = v => 1 - Math.exp(-Math.min(0.1, (t - t0) / 1000) * v), ky = k(8.5), kc = k(11); t0 = t; // igual de rápido en 30, 60 o 120 cuadros
  const meta = scrollY; let mueve = false;
  if (y !== meta) { y = quieto.matches || Math.abs(meta - y) < 0.5 || Math.abs(meta - y) > vh * 6 ? meta : y + (meta - y) * ky; mueve = true; }
  if (abrir !== abrirMeta) { abrir += (abrirMeta - abrir) * (quieto.matches ? 1 : kc); if (Math.abs(abrir - abrirMeta) < 0.002) abrir = abrirMeta; mueve = true; }
  if (giro !== giroMeta) { giro += (giroMeta - giro) * kc; if (Math.abs(giro - giroMeta) < 0.001) giro = giroMeta; mueve = true; }
  if (mueve || sucio) { sucio = false; pintarTextos(y); if (est) { if (y > escenas[1].y) cargarTorre(); pintar3d(y); } }
  requestAnimationFrame(cuadro);
}
medir();
try {
  est = crearEstudio($('#lienzo'), { alPintar: (f, oscuro) => { document.body.classList.toggle('oscuro', oscuro); } });
  etiquetas = crearEtiquetas($('#etiquetas'));
  await document.fonts.load('600 40px "Instrument Sans"').catch(() => {});
  const tam = () => { const e = $('#escenario'); est.tamano(e.clientWidth, e.clientHeight); }; tam();
  for (const t of ['audifonos', 'perfume', 'lampara']) modelos[t] = await est.sumar(t, { fondo: FONDO[t], ...(t === 'perfume' && marca ? { marca } : {}) });
  for (const m of Object.values(modelos)) await calentar(m);
  addEventListener('resize', () => { medir(); tam(); sucio = true; });
} catch (e) { console.warn('Sin 3D:', e.message); est = null; document.body.classList.add('sin3d'); $('#escenario').style.backgroundImage = 'url(portada.jpg)'; addEventListener('resize', () => { medir(); sucio = true; }); }
new ResizeObserver(() => { medir(); sucio = true; }).observe($('main'));
cuadro();
window.__recorrido = { modelos, get y() { return y; }, get quieto() { return y === scrollY; } };

/* ---- controles ---- */
const poner = v => { marca = v.trim(); modelos.perfume?.marca(marca); $('#f-marca').value = marca; escribir(); sucio = true; };
$('#marca').value = marca; $('#marca').addEventListener('input', e => poner(e.target.value));
$$('[name=tono]').forEach(r => r.addEventListener('change', () => { modelos.audifonos?.tono(r.value); sucio = true; }));
$('#abrir').addEventListener('input', e => { abrirMeta = e.target.value / 100; });
const zona = $('#prueba .fijo');
zona.addEventListener('pointerdown', e => { if (e.target.closest('label,fieldset,input')) return; arrastra = { x: e.clientX, g: giroMeta }; zona.setPointerCapture(e.pointerId); zona.classList.add('toma'); });
zona.addEventListener('pointermove', e => { if (arrastra) giroMeta = arrastra.g - (e.clientX - arrastra.x) / 170; });
for (const n of ['pointerup', 'pointercancel']) zona.addEventListener(n, () => { arrastra = null; zona.classList.remove('toma'); });

/* ---- pedido ---- */
function texto() {
  const m = $('#f-marca').value.trim(), q = $('#f-que').value.trim(), v = $$('[name=ver]:checked').map(x => x.value);
  const lista = v.length > 1 ? v.slice(0, -1).join(', ') + ' y ' + v.at(-1) : v[0];
  return `Hola, quiero una página en 3D${m ? ' para ' + m : ''}.${q ? ` Vendo ${q}.` : ''}${lista ? ` Quiero que el cliente vea ${lista}.` : ''}`;
}
function escribir() { $('#mensaje').textContent = texto(); $('#aviso').textContent = ''; }
$('#f-marca').value = marca; $('#forma').addEventListener('input', escribir); escribir();
if (WHATSAPP) $('#enviar').textContent = 'Enviar por WhatsApp';
$('#forma').addEventListener('submit', async e => {
  e.preventDefault();
  if (WHATSAPP) { open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto())}`, '_blank', 'noopener'); return; }
  try { await navigator.clipboard.writeText(texto()); $('#aviso').textContent = 'Copiado. Pégalo en el chat donde nos hablaste.'; }
  catch { getSelection().selectAllChildren($('#mensaje')); $('#aviso').textContent = 'Selecciona el mensaje y cópialo.'; }
});
