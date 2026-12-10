// Vidrio líquido (Liquid Glass) para la web.
// 1) Refracción: un filtro SVG dobla lo que hay detrás en los bordes del vidrio, como un lente.
//    Solo en navegadores Chromium (Chrome, Edge, Opera, Brave), que aceptan backdrop-filter: url().
//    En Safari y Firefox se queda el vidrio esmerilado normal.
// 2) Brillo que sigue al puntero sobre las superficies de vidrio (--mx, --my).
// 3) Estados de desplazamiento: html.nx-scrolled (encabezado más pequeño) y html.nx-down
//    (la barra de pestañas se encoge al bajar y vuelve al subir, como en iOS).

const SPEC = '.lg, .topbar, .sidebar, .card, .kpi, .ios-list, .sw-btn, .btn.primary, .sf-card, .sf-header, .sf-btn, .sf-tabbar, .sf-filters, .sf-tile-label, .sf-chip';

// Mapa de desplazamiento: neutro (128,128) en el centro; en el borde empuja hacia adentro.
function lensMap(size = 256, band = 0.2) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      const dx = u < 0.5 ? u : 1 - u, dy = v < 0.5 ? v : 1 - v;
      const fx = dx < band ? (1 - dx / band) ** 2 : 0;
      const fy = dy < band ? (1 - dy / band) ** 2 : 0;
      const i = (y * size + x) * 4;
      img.data[i] = 128 + (u < 0.5 ? 1 : -1) * fx * 127;
      img.data[i + 1] = 128 + (v < 0.5 ? 1 : -1) * fy * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

function canRefract() {
  const ua = navigator.userAgent;
  const chromium = /Chrome\/|Chromium\/|Edg\/|OPR\//.test(ua) && !/Firefox\//.test(ua);
  const reduced = matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)').matches;
  return chromium && !reduced && CSS.supports('backdrop-filter', 'url(#a)');
}

function installFilters() {
  if (document.getElementById('nx-liquid-svg')) return;
  const map = lensMap();
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.id = 'nx-liquid-svg';
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none');
  // Dos lentes: uno suave para paneles grandes y uno marcado para piezas pequeñas (botones, cápsulas).
  const lens = (id, blur, scale, sat) => `
    <filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="b"/>
      <feImage href="${map}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="m"/>
      <feDisplacementMap in="b" in2="m" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="d"/>
      <feColorMatrix in="d" type="saturate" values="${sat}"/>
    </filter>`;
  svg.innerHTML = lens('nx-lens', 10, 34, 1.9) + lens('nx-lens-md', 9, 26, 2) + lens('nx-lens-sm', 6, 12, 2.1);
  document.body.appendChild(svg);
}

export function startLiquid() {
  if (typeof window === 'undefined' || window.__nxLiquid) return;
  window.__nxLiquid = true;
  const root = document.documentElement;
  if (canRefract()) { installFilters(); root.classList.add('nx-refract'); }

  // Brillo que sigue al puntero (solo con mouse; en el teléfono no hay puntero).
  let raf = 0, last = null;
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    last = e;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const el = last.target.closest?.(SPEC);
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (last.clientX - r.left) + 'px');
      el.style.setProperty('--my', (last.clientY - r.top) + 'px');
    });
  }, { passive: true });
  addEventListener('pointerout', e => {
    const el = e.target.closest?.(SPEC);
    if (el && !el.contains(e.relatedTarget)) { el.style.removeProperty('--mx'); el.style.removeProperty('--my'); }
  }, { passive: true });

  // Desplazamiento: escucha la ventana y también el panel (.main) que tiene su propio scroll.
  const pos = new WeakMap();
  addEventListener('scroll', e => {
    const t = e.target === document ? document.scrollingElement : e.target;
    if (!t || t.scrollTop === undefined) return;
    const y = t.scrollTop, prev = pos.get(t) ?? 0;
    pos.set(t, y);
    root.classList.toggle('nx-scrolled', y > 24);
    if (Math.abs(y - prev) > 4) root.classList.toggle('nx-down', y > prev && y > 120);
  }, { passive: true, capture: true });
}
