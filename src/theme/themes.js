// Motor de temas de la tienda: tokens completos (colores, esquemas de color por sección, tipografía,
// botones, tarjetas de producto, fotos, encabezado, espaciado) + CSS propio con alcance seguro.
// Todo se aplica con variables CSS y atributos data-* sobre la raíz .sf (ver storefront/theme.css).

export const FONTS = ['Inter', 'Playfair Display', 'Space Grotesk', 'DM Serif Display', 'Poppins', 'Montserrat', 'Lora', 'Outfit', 'Fraunces', 'Syne', 'Nunito', 'Archivo', 'Cormorant Garamond', 'Bricolage Grotesque', 'Sora', 'Libre Baskerville'];

// Valores por defecto de los tokens nuevos (los temas viejos solo traen colores, fuentes, radio y ancho).
export const THEME_DEFAULTS = {
  headingWeight: 700, headingCase: 'normal', headingScale: 1, bodySize: 16, letterSpacing: 0,
  buttonStyle: 'relleno', buttonShape: 'tema', buttonCase: 'normal',
  cardStyle: 'plano', imageRatio: 'cuadrado', imageFit: 'cubrir', cardHover: 'zoom', cardAlign: 'izquierda', quickAdd: false, showVendor: false,
  headerLayout: 'logo-izquierda', headerStyle: 'fondo', density: 'normal', badgeColor: '',
  logoSize: 34, buttonSize: 'normal', titleAlign: 'izquierda', priceColor: '', animations: false,
  schemes: null, customCss: '',
  // Etiquetas: descuento, oferta (metacampo), agotado y pocas unidades. Vacío = como siempre.
  saleFormat: 'porcentaje', saleText: 'Oferta', badgePos: 'arriba-izquierda', badgeShape: 'tema',
  offerColor: '#e0245e', offerTextColor: '#ffffff', offerPos: 'abajo-izquierda',
  soldText: 'Agotado', soldColor: '', soldPos: 'arriba-derecha', soldDim: false,
  lowStock: true, lowStockAt: 10, lowStockText: '', lowStockColor: '#b4471c',
  // Página de colección y buscador.
  colCols: 4, colMobile: 2, colPer: 24, colFilters: true, colSearch: true, colSort: true, colDesc: true, colBanner: false,
};
// Ajustes que son de la tienda y no del estilo: se conservan al cambiar de tema.
export const KEEP_KEYS = ['customCss', 'saleFormat', 'saleText', 'badgePos', 'badgeShape', 'offerColor', 'offerTextColor', 'offerPos', 'soldText', 'soldColor', 'soldPos', 'soldDim', 'lowStock', 'lowStockAt', 'lowStockText', 'lowStockColor', 'colCols', 'colMobile', 'colPer', 'colFilters', 'colSearch', 'colSort', 'colDesc', 'colBanner'];
export const keepLabels = (style, prev = {}) => ({ ...style, ...Object.fromEntries(KEEP_KEYS.filter(k => prev[k] !== undefined).map(k => [k, prev[k]])) });

const CORNER = { 'arriba-izquierda': { top: 10, left: 10, right: 'auto', bottom: 'auto' }, 'arriba-derecha': { top: 10, right: 10, left: 'auto', bottom: 'auto' }, 'abajo-izquierda': { bottom: 10, left: 10, right: 'auto', top: 'auto' }, 'abajo-derecha': { bottom: 10, right: 10, left: 'auto', top: 'auto' } };
// Textos y estilos de las etiquetas, iguales en la tarjeta y en la ficha.
export function labelsOf(t0) {
  const t = { ...THEME_DEFAULTS, ...t0 };
  const radius = { recta: 0, redondeada: 6, pastilla: 99 }[t.badgeShape];
  return {
    t, sold: t.soldText || 'Agotado', dim: !!t.soldDim, low: n => t.lowStock !== false && n > 0 && n < (Number(t.lowStockAt) || 10),
    lowText: (n, def) => (t.lowStockText || def).replace('{n}', n), lowStyle: { color: t.lowStockColor },
    sale: (price, compareAt, fmt) => (t.saleFormat === 'ninguno' ? '' : t.saleFormat === 'texto' ? t.saleText || 'Oferta' : t.saleFormat === 'ahorro' ? 'Ahorra ' + fmt(compareAt - price) : `-${Math.round((1 - price / compareAt) * 100)}%`),
    saleStyle: { ...CORNER[t.badgePos], borderRadius: radius },
    soldStyle: { ...CORNER[t.soldPos], borderRadius: radius, ...(t.soldColor ? { background: t.soldColor, color: readableSmall(t.soldColor) } : {}) },
    offerInline: { background: t.offerColor, color: t.offerTextColor, borderRadius: radius },
    offerStyle: { background: t.offerColor, color: t.offerTextColor, borderRadius: radius, ...CORNER[t.offerPos] },
  };
}

const sch = (bg, text, surface, primary) => ({ bg, text, surface, primary });
// Esquemas de color: cada sección puede usar uno (como «Color schemes» de Shopify).
export const defaultSchemes = t => [
  sch(t.background, t.text, t.surface, t.primary),
  sch(t.surface, t.text, t.background, t.primary),
  sch(t.text, t.background, mix(t.text, t.background, 0.12), t.accent || t.primary),
  sch(t.primary, readable(t.primary), mix(t.primary, '#ffffff', 0.15), readable(t.primary)),
];

const P = (name, desc, base) => ({ name, desc, ...THEME_DEFAULTS, ...base });
export const THEME_LIBRARY = [
  P('Aurora', 'Cálido y artesanal, para café, comida o hecho a mano.', { primary: '#6b3e26', accent: '#d98e48', background: '#fbf7f2', surface: '#ffffff', text: '#2b1d14', muted: '#7b6a5e', headingFont: 'Playfair Display', bodyFont: 'Inter', radius: 14, width: 1200, cardStyle: 'plano', imageRatio: 'vertical' }),
  P('Minimal', 'Blanco y negro, mucho aire. Moda, diseño, lujo discreto.', { primary: '#111111', accent: '#d4d4d4', background: '#ffffff', surface: '#f6f6f6', text: '#111111', muted: '#6b6b6b', headingFont: 'Inter', bodyFont: 'Inter', radius: 4, width: 1180, headingWeight: 600, letterSpacing: -0.02, buttonShape: 'recto', cardHover: 'segunda-foto', density: 'amplio' }),
  P('Neón', 'Oscuro con brillos. Gaming, tecnología, música.', { primary: '#7c3aed', accent: '#22d3ee', background: '#0b0b14', surface: '#151527', text: '#f4f4ff', muted: '#a3a3c2', headingFont: 'Space Grotesk', bodyFont: 'Inter', radius: 18, width: 1240, buttonStyle: 'sombra', cardStyle: 'borde', cardHover: 'levantar' }),
  P('Editorial', 'Revista elegante con serifas. Libros, joyería, decoración.', { primary: '#1f3a2e', accent: '#c8a96a', background: '#f3efe6', surface: '#ffffff', text: '#1d1d1b', muted: '#6d6a60', headingFont: 'DM Serif Display', bodyFont: 'Inter', radius: 0, width: 1160, buttonStyle: 'contorno', buttonShape: 'recto', buttonCase: 'mayusculas', headerLayout: 'logo-centro', imageRatio: 'vertical' }),
  P('Nexlora 3D', 'Taller moderno: naranja y vidrio. Impresión 3D, makers.', { primary: '#ff5a1f', accent: '#0a84ff', background: '#f6f5f3', surface: '#ffffff', text: '#121212', muted: '#6b6b70', headingFont: 'Inter', bodyFont: 'Inter', radius: 20, width: 1240, glass: true, headingWeight: 800, letterSpacing: -0.02, cardStyle: 'sombra', cardHover: 'levantar', quickAdd: true }),
  P('Boutique', 'Rosado suave y femenino. Belleza, accesorios, regalos.', { primary: '#c2416b', accent: '#f6c1cf', background: '#fff7f8', surface: '#ffffff', text: '#3a1f29', muted: '#8a6b75', headingFont: 'Cormorant Garamond', bodyFont: 'Nunito', radius: 24, width: 1180, headingWeight: 600, headingScale: 1.12, buttonShape: 'pastilla', imageRatio: 'vertical', cardAlign: 'centro' }),
  P('Brutal', 'Contraste duro, bordes negros. Streetwear, marcas jóvenes.', { primary: '#111111', accent: '#ffe600', background: '#f4f1e8', surface: '#ffffff', text: '#111111', muted: '#444444', headingFont: 'Archivo', bodyFont: 'Archivo', radius: 0, width: 1280, headingWeight: 800, headingCase: 'mayusculas', buttonStyle: 'sombra', buttonShape: 'recto', buttonCase: 'mayusculas', cardStyle: 'borde', badgeColor: '#ffe600' }),
  P('Orgánico', 'Verdes naturales. Cosmética natural, plantas, salud.', { primary: '#3f6b4a', accent: '#c9b99a', background: '#f5f3ec', surface: '#fffdf8', text: '#233127', muted: '#6c7a6f', headingFont: 'Fraunces', bodyFont: 'Nunito', radius: 18, width: 1200, buttonShape: 'pastilla', cardStyle: 'plano', density: 'amplio' }),
  P('Tecnología', 'Azul limpio y preciso. Electrónica, gadgets, software.', { primary: '#2563eb', accent: '#06b6d4', background: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#64748b', headingFont: 'Sora', bodyFont: 'Inter', radius: 12, width: 1280, headingWeight: 700, letterSpacing: -0.02, cardStyle: 'borde', imageFit: 'contener', quickAdd: true, showVendor: true }),
  P('Lujo oscuro', 'Negro y dorado. Perfumería, relojes, premium.', { primary: '#c9a24a', accent: '#e8d9b0', background: '#0e0d0b', surface: '#1a1814', text: '#f3ede0', muted: '#a49b88', headingFont: 'Cormorant Garamond', bodyFont: 'Inter', radius: 2, width: 1200, headingWeight: 500, headingScale: 1.18, letterSpacing: 0.01, buttonStyle: 'contorno', buttonCase: 'mayusculas', headerLayout: 'logo-centro', imageRatio: 'vertical', density: 'amplio' }),
  P('Infantil', 'Colores alegres y redondos. Juguetes, niños, papelería.', { primary: '#ff6b35', accent: '#4ecdc4', background: '#fffaf0', surface: '#ffffff', text: '#2d3047', muted: '#6b6f88', headingFont: 'Poppins', bodyFont: 'Nunito', radius: 28, width: 1200, headingWeight: 800, buttonShape: 'pastilla', buttonStyle: 'sombra', cardStyle: 'sombra', cardHover: 'levantar', cardAlign: 'centro', badgeColor: '#4ecdc4' }),
  P('Deportes', 'Energía y movimiento. Fitness, ropa deportiva, suplementos.', { primary: '#e11d48', accent: '#111827', background: '#ffffff', surface: '#f3f4f6', text: '#111827', muted: '#6b7280', headingFont: 'Bricolage Grotesque', bodyFont: 'Inter', radius: 8, width: 1280, headingWeight: 800, headingCase: 'mayusculas', letterSpacing: -0.01, buttonCase: 'mayusculas', cardHover: 'segunda-foto', quickAdd: true }),
];

// Completa un tema (viejo o nuevo) con los valores por defecto y esquemas.
export function normalizeTheme(t = {}) {
  const x = { ...THEME_DEFAULTS, ...t };
  if (!Array.isArray(x.schemes) || x.schemes.length < 4) x.schemes = defaultSchemes(x);
  return x;
}

// ---------- Utilidades de color ----------
const hex = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export function mix(a, b, w) { const x = hex(a), y = hex(b); if (!x || !y) return a; return toHex(x.map((v, i) => v * (1 - w) + y[i] * w)); }
const lum = rgb => { const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const isDark = c => { const x = hex(c); return x ? lum(x) < 0.4 : false; };
export const readable = c => (isDark(c) ? '#ffffff' : '#111111');
export const contrast = (a, b) => { const x = hex(a), y = hex(b); if (!x || !y) return 21; const [l1, l2] = [lum(x), lum(y)].sort((m, n) => n - m); return (l1 + 0.05) / (l2 + 0.05); };
// Para letra pequeña: blanco o negro, el que más se lea.
export const readableSmall = c => (contrast(c, '#ffffff') >= 4.5 || contrast(c, '#ffffff') >= contrast(c, '#111111') ? '#ffffff' : '#111111');
// Acerca un color al del texto solo lo necesario para que se lea (4,5:1) sobre todos los fondos dados.
export function legible(color, toward, bgs, min = 4.6) {
  let c = color;
  for (let w = 0; w <= 1; w += 0.05) { c = mix(color, toward, w); if (bgs.every(b => contrast(c, b) >= min)) return c; }
  return c;
}

// ---------- Variables y atributos para la raíz .sf ----------
export function themeVars(t0) {
  const t = normalizeTheme(t0);
  const btnRadius = { recto: '0px', pastilla: '999px', tema: Math.min(t.radius, 18) + 'px' }[t.buttonShape] || Math.min(t.radius, 18) + 'px';
  const v = {
    '--sf-primary': t.primary, '--sf-accent': t.accent, '--sf-bg': t.background, '--sf-surface': t.surface,
    '--sf-text': t.text, '--sf-muted': legible(t.muted, t.text, [t.background, t.surface]), '--sf-ink': legible(t.primary, t.text, [t.background, t.surface]), '--sf-radius': t.radius + 'px', '--sf-width': t.width + 'px',
    '--sf-hfont': `'${t.headingFont}', serif`, '--sf-bfont': `'${t.bodyFont}', system-ui, sans-serif`,
    '--sf-on-primary': readable(t.primary), '--sf-fab-ink': readableSmall(t.primary), '--sf-on-accent': readableSmall(t.accent || '#e0452b'), '--sf-btn-radius': btnRadius,
    '--sf-hweight': t.headingWeight, '--sf-hscale': t.headingScale, '--sf-bsize': t.bodySize + 'px', '--sf-track': t.letterSpacing + 'em',
    '--sf-ratio': { cuadrado: '1 / 1', vertical: '4 / 5', horizontal: '4 / 3', alto: '2 / 3' }[t.imageRatio] || '1 / 1',
    '--sf-fit': t.imageFit === 'contener' ? 'contain' : 'cover',
    '--sf-space': { compacto: 0.7, normal: 1, amplio: 1.35 }[t.density] || 1,
    '--sf-badge': t.badgeColor || t.primary, '--sf-on-badge': readableSmall(t.badgeColor || t.primary),
    '--sf-logo-h': (Number(t.logoSize) || 34) + 'px', '--sf-price': t.priceColor || legible(t.primary, t.text, [t.background, t.surface]),
  };
  t.schemes.forEach((s, i) => { v[`--sch${i + 1}-bg`] = s.bg; v[`--sch${i + 1}-text`] = s.text; v[`--sch${i + 1}-surface`] = s.surface; v[`--sch${i + 1}-primary`] = s.primary; v[`--sch${i + 1}-on`] = readable(s.primary); });
  return v;
}
export function themeAttrs(t0) {
  const t = normalizeTheme(t0);
  return {
    'data-btn': t.buttonStyle, 'data-btn-case': t.buttonCase, 'data-hcase': t.headingCase, 'data-card': t.cardStyle,
    'data-hover': t.cardHover, 'data-card-align': t.cardAlign, 'data-header': t.headerLayout, 'data-header-style': t.headerStyle,
    'data-dark': isDark(t.background) ? '1' : '0', 'data-btn-size': t.buttonSize, 'data-title-align': t.titleAlign, 'data-anim': t.animations ? '1' : '0',
  };
}

// ---------- CSS propio con alcance (.sf) y limpio ----------
// Se quitan @import, expresiones, javascript:, url() que no sean https/data:image y cualquier intento
// de cerrar la etiqueta <style>. Cada selector queda dentro de la tienda (no toca el panel).
export function scopeCss(css, scope = '.sf') {
  // Primero se normaliza (comentarios fuera y SIN escapes con barra invertida: así nadie disfraza
  // una palabra prohibida), y luego se filtra en bucle hasta que el texto no cambie.
  let s = String(css || '').slice(0, 20000).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\*[\s\S]*$/, '').replace(/[\\<|]/g, '');
  for (let k = 0; k < 5; k++) {
    const before = s;
    s = s
      .replace(/@import[^;]*;?/gi, '')
      .replace(/@charset[^;]*;?/gi, '')
      .replace(/@namespace[^;]*;?/gi, '')
      .replace(/expression\s*\(/gi, '(')
      .replace(/(javascript|vbscript)\s*:/gi, '')
      .replace(/behavior\s*:/gi, '')
      .replace(/-moz-binding\s*:/gi, '')
      .replace(/position\s*:\s*fixed/gi, 'position: absolute')
      .replace(/url\(\s*(['"]?)(?!https:|data:image\/)[^)]*\)/gi, 'none');
    if (s === before) break;
  }
  const out = []; let i = 0;
  // Selectores que podrían salirse de la tienda (hermanos con ~ o +, html/body/:root) o leer lo que el
  // cliente escribe ([value…]) se descartan; de los atributos solo se permiten los data-*.
  const bad = x => /^[~+]/.test(x) || /(^|[\s>~+(,])(:root|html|body)\b/i.test(x) || /:has\(/i.test(x) || /\[(?!\s*data-[a-z0-9-]+\s*([~|^$*]?=\s*("[^"]*"|'[^']*'|[a-z0-9_-]+)\s*)?\])/i.test(x);
  const prefix = sel => sel.split(',').map(x => x.trim()).filter(Boolean).filter(x => !bad(x)).map(x => `${scope} ${x}`).join(', ');
  while (i < s.length) {
    const open = s.indexOf('{', i); if (open < 0) break;
    const head = s.slice(i, open).trim();
    if (/^@(media|supports|container)/i.test(head)) {
      // bloque anidado de un nivel
      let depth = 1, j = open + 1; while (j < s.length && depth) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; j++; }
      out.push(`${head} { ${scopeCss(s.slice(open + 1, j - 1), scope)} }`); i = j; continue;
    }
    const close = s.indexOf('}', open); if (close < 0) break;
    const body = s.slice(open + 1, close);
    if (head.startsWith('@')) { if (/^@keyframes/i.test(head)) { let depth = 1, j = open + 1; while (j < s.length && depth) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; j++; } out.push(s.slice(i, j)); i = j; continue; } i = close + 1; continue; }
    const sel = head && prefix(head);
    if (sel) out.push(`${sel} { ${body} }`);
    i = close + 1;
  }
  return out.join('\n');
}

// ---------- Tema desde el logo: colores dominantes de una imagen ----------
export async function paletteFromImage(src) {
  const img = await new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error('No se pudo leer la imagen (prueba con otra o súbela de nuevo).')); im.src = src; });
  const c = document.createElement('canvas'); const W = 64; c.width = W; c.height = W;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, W);
  let data; try { data = g.getImageData(0, 0, W, W).data; } catch { throw new Error('Esa imagen no permite leer sus colores. Súbela a Archivos y vuelve a intentar.'); }
  const buckets = {};
  for (let k = 0; k < data.length; k += 4) {
    const [r, gg, b, a] = [data[k], data[k + 1], data[k + 2], data[k + 3]];
    if (a < 128) continue;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    if (mx > 240 && mn > 240) continue; // blanco de fondo
    const key = [r, gg, b].map(v => Math.round(v / 32)).join(',');
    const sat = mx ? (mx - mn) / mx : 0;
    (buckets[key] ||= { n: 0, r: 0, g: 0, b: 0, sat: 0 }); const bk = buckets[key]; bk.n++; bk.r += r; bk.g += gg; bk.b += b; bk.sat += sat;
  }
  const cols = Object.values(buckets).map(b => ({ hex: toHex([b.r / b.n, b.g / b.n, b.b / b.n]), n: b.n, sat: b.sat / b.n })).sort((a, b) => b.n * (0.4 + b.sat) - a.n * (0.4 + a.sat));
  if (!cols.length) throw new Error('No encontramos colores en la imagen.');
  const primary = (cols.find(c => c.sat > 0.25) || cols[0]).hex;
  const accent = (cols.find(c => c.hex !== primary && c.sat > 0.2) || cols[1] || cols[0]).hex;
  const darkLogo = isDark(primary) && cols.every(c => isDark(c.hex));
  return { primary, accent, background: darkLogo ? '#ffffff' : mix(primary, '#ffffff', 0.95), surface: '#ffffff', text: mix(primary, '#111111', 0.85), muted: mix(primary, '#777777', 0.75), colors: cols.slice(0, 6).map(c => c.hex) };
}

// Valida un tema que viene de afuera (archivo importado o el editor de código): solo pasan las claves
// conocidas, colores #rrggbb, números en su rango y palabras de una lista corta. No trae CSS propio.
export function sanitizeTheme(src = {}) {
  const HEX = /^#[0-9a-f]{6}$/i;
  const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
  const word = (v, d) => (typeof v === 'string' && /^[a-z-]{2,20}$/.test(v) ? v : d);
  const t = { name: String(src.name || 'Tema importado').replace(/[<>]/g, '').slice(0, 40) };
  if (src.desc) t.desc = String(src.desc).replace(/[<>]/g, '').slice(0, 120);
  for (const k of ['primary', 'accent', 'background', 'surface', 'text', 'muted', 'badgeColor']) if (HEX.test(src[k] || '')) t[k] = src[k];
  for (const k of ['primary', 'background', 'text']) if (!t[k]) throw new Error(`Falta el color «${k}» (formato #rrggbb).`);
  t.headingFont = FONTS.includes(src.headingFont) ? src.headingFont : 'Inter';
  t.bodyFont = FONTS.includes(src.bodyFont) ? src.bodyFont : 'Inter';
  Object.assign(t, { radius: num(src.radius, 0, 40, 12), width: num(src.width, 900, 1700, 1200), headingWeight: num(src.headingWeight, 400, 900, 700), headingScale: num(src.headingScale, 0.7, 1.5, 1), bodySize: num(src.bodySize, 12, 20, 16), letterSpacing: num(src.letterSpacing, -0.1, 0.2, 0), glass: !!src.glass, quickAdd: !!src.quickAdd, showVendor: !!src.showVendor });
  for (const k of ['headingCase', 'buttonStyle', 'buttonShape', 'buttonCase', 'cardStyle', 'imageRatio', 'imageFit', 'cardHover', 'cardAlign', 'headerLayout', 'headerStyle', 'density']) t[k] = word(src[k], THEME_DEFAULTS[k]);
  for (const k of ['offerColor', 'offerTextColor', 'soldColor', 'lowStockColor']) if (HEX.test(src[k] || '')) t[k] = src[k];
  for (const k of ['saleFormat', 'badgePos', 'badgeShape', 'offerPos', 'soldPos']) if (src[k]) t[k] = word(src[k], THEME_DEFAULTS[k]);
  for (const k of ['saleText', 'soldText', 'lowStockText']) if (typeof src[k] === 'string') t[k] = src[k].replace(/[<>]/g, '').slice(0, 40);
  for (const k of ['soldDim', 'lowStock', 'colFilters', 'colSearch', 'colSort', 'colDesc', 'colBanner']) if (typeof src[k] === 'boolean') t[k] = src[k];
  for (const [k, lo, hi] of [['lowStockAt', 1, 100], ['colCols', 2, 6], ['colMobile', 1, 2], ['colPer', 4, 96]]) if (src[k] !== undefined) t[k] = num(src[k], lo, hi, THEME_DEFAULTS[k]);
  if (Array.isArray(src.schemes) && src.schemes.length === 4 && src.schemes.every(x => ['bg', 'text', 'surface', 'primary'].every(k => HEX.test(x?.[k] || '')))) t.schemes = src.schemes.map(x => ({ bg: x.bg, text: x.text, surface: x.surface, primary: x.primary }));
  return t;
}
