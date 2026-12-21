// Panel «Tema» del editor: todo lo que cambia el aspecto de la tienda entera, agrupado como en
// Shopify (Colores, Tipografía, Botones, Tarjetas de producto, Encabezado, Diseño, CSS propio).
import React, { useState } from 'react';
import { Wand2 } from 'lucide-react';
import { useStore } from '../store.jsx';
import { Toggle } from '../ui.jsx';
import { THEME_LIBRARY, FONTS, normalizeTheme, defaultSchemes, paletteFromImage, readable } from '../theme/themes.js';

const SEL = {
  headingWeight: [[500, 'Normal'], [600, 'Semi negrita'], [700, 'Negrita'], [800, 'Extra negrita']],
  headingCase: [['normal', 'Normal'], ['mayusculas', 'MAYÚSCULAS']],
  buttonStyle: [['relleno', 'Relleno'], ['contorno', 'Contorno'], ['sombra', 'Sombra dura'], ['suave', 'Sombra suave'], ['subrayado', 'Subrayado']],
  buttonShape: [['tema', 'Como el tema'], ['recto', 'Recto'], ['pastilla', 'Pastilla']],
  buttonCase: [['normal', 'Normal'], ['mayusculas', 'MAYÚSCULAS']],
  cardStyle: [['plano', 'Plana'], ['borde', 'Con borde'], ['sombra', 'Con sombra'], ['elevado', 'Elevada']],
  imageRatio: [['cuadrado', 'Cuadrada 1:1'], ['vertical', 'Vertical 4:5'], ['alto', 'Alta 2:3'], ['horizontal', 'Horizontal 4:3']],
  imageFit: [['cubrir', 'Llenar el recuadro'], ['contener', 'Mostrar completa']],
  cardHover: [['zoom', 'Acercar foto'], ['segunda-foto', 'Mostrar 2.ª foto'], ['levantar', 'Levantar tarjeta'], ['ninguno', 'Nada']],
  cardAlign: [['izquierda', 'Izquierda'], ['centro', 'Centro']],
  headerLayout: [['logo-izquierda', 'Logo a la izquierda'], ['logo-centro', 'Logo al centro'], ['menu-abajo', 'Logo arriba, menú abajo']],
  headerStyle: [['fondo', 'Color de fondo'], ['oscuro', 'Oscuro'], ['acento', 'Color de marca']],
  density: [['compacto', 'Compacto'], ['normal', 'Normal'], ['amplio', 'Amplio']],
  buttonSize: [['pequeno', 'Pequeño'], ['normal', 'Normal'], ['grande', 'Grande']],
  titleAlign: [['izquierda', 'A la izquierda'], ['centro', 'Centrados']],
};
const COLORS = [['primary', 'Principal (botones)'], ['accent', 'Acento'], ['background', 'Fondo'], ['surface', 'Tarjetas'], ['text', 'Texto'], ['muted', 'Texto secundario']];
const SCHEME_NAMES = ['1 · Fondo', '2 · Superficie', '3 · Oscuro', '4 · Marca'];

const SEARCH_INDEX = ["estilos listos plantilla preset tema", "Colores principal acento fondo tarjetas texto esquemas logo precio", "Tipografía fuente letra titulos texto tamaño grosor mayusculas", "Botones boton estilo forma tamaño mayusculas", "Tarjetas de producto producto foto imagen etiqueta agregar marca hover", "Encabezado y logo header menu logo distribucion color", "Diseño y espacios bordes redondeados ancho espacio vidrio animaciones movimiento", "CSS propio (avanzado) css codigo avanzado"];
const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Grupo plegable. Con búsqueda, solo se muestran los grupos que coinciden (y se abren solos).
function Group({ title, open, kw = '', q = '', children }) {
  const hit = !q || norm(title + ' ' + kw).includes(norm(q));
  if (!hit) return null;
  return <details className="th-group" open={open || !!q}><summary>{title}</summary><div className="th-body">{children}</div></details>;
}
const Select = ({ label, k, t, set }) => (
  <label className="field"><span>{label}</span><select className="input" value={t[k]} onChange={e => set(k, typeof SEL[k][0][0] === 'number' ? Number(e.target.value) : e.target.value)}>{SEL[k].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
);
const Range = ({ label, k, t, set, min, max, step = 1, fmt = x => x }) => (
  <label className="field"><span>{label}: {fmt(t[k])}</span><input type="range" min={min} max={max} step={step} value={t[k]} onChange={e => set(k, Number(e.target.value))} /></label>
);

export default function ThemePanel({ q = '' }) {
  const { state, mutate } = useStore();
  const t = normalizeTheme(state.theme);
  const set = (k, v) => mutate(st => { st.theme = { ...normalizeTheme(st.theme), [k]: v }; });
  const [msg, setMsg] = useState('');
  const apply = p => mutate(st => { st.theme = { ...structuredClone(p), customCss: st.theme.customCss || '' }; });
  const setScheme = (i, k, v) => mutate(st => { const x = normalizeTheme(st.theme); x.schemes = x.schemes.map((s, j) => (j === i ? { ...s, [k]: v } : s)); st.theme = x; });
  const fromLogo = async () => {
    const src = state.settings.logoImage;
    if (!src) { setMsg('Primero sube tu logo en Configuración → General.'); return; }
    setMsg('Leyendo los colores de tu logo…');
    try {
      const p = await paletteFromImage(src);
      mutate(st => { const x = { ...normalizeTheme(st.theme), primary: p.primary, accent: p.accent, background: p.background, surface: p.surface, text: p.text, muted: p.muted, name: (st.theme.name || 'Tema') }; x.schemes = defaultSchemes(x); st.theme = x; });
      setMsg('Listo: colores tomados de tu logo. Ajusta lo que quieras.');
    } catch (e) { setMsg(e.message); }
  };
  return (
    <div className="pad stack th-panel">
      {(!q || norm('estilos listos plantilla preset tema').includes(norm(q))) && <div>
        <h4>Estilos listos</h4>
        <div className="preset-row">{THEME_LIBRARY.map(p => (
          <button key={p.name} title={p.desc} className={t.name === p.name ? 'on' : ''} onClick={() => apply(p)} style={{ background: p.background }}>
            <i style={{ background: p.primary }} /><i style={{ background: p.accent }} /><span style={{ color: p.text, fontFamily: p.headingFont }}>{p.name}</span>
          </button>
        ))}</div>
        <p className="muted sm">Cambiar de estilo conserva tus secciones, textos y productos. En Tienda online → Temas puedes verlos con tu tienda antes de aplicarlos.</p>
      </div>}
      <Group q={q} title="Colores" kw="principal acento fondo tarjetas texto esquemas logo precio" open>
        {COLORS.map(([k, l]) => <label key={k} className="color-row"><input type="color" value={t[k]} onChange={e => set(k, e.target.value)} /><span>{l}</span><code>{t[k]}</code></label>)}
        <button className="btn" onClick={fromLogo}><Wand2 size={15} />Tomar colores de mi logo</button>
        {msg && <p className="muted sm">{msg}</p>}
        <h5>Esquemas de color</h5>
        <p className="muted sm">Cada sección puede usar un esquema (pestaña Estilo de la sección). Así cambias el color de muchas secciones desde un solo lugar.</p>
        {t.schemes.map((s, i) => (
          <div key={i} className="th-scheme" style={{ background: s.bg, color: s.text }}>
            <b>{SCHEME_NAMES[i]}</b>
            <span className="th-sch-btn" style={{ background: s.primary, color: readable(s.primary) }}>Botón</span>
            {[['bg', 'Fondo'], ['text', 'Texto'], ['surface', 'Tarjetas'], ['primary', 'Botón']].map(([k, l]) => <input key={k} type="color" title={l} aria-label={`${l} del esquema ${i + 1}`} value={s[k]} onChange={e => setScheme(i, k, e.target.value)} />)}
          </div>
        ))}
        <button className="btn sm" onClick={() => mutate(st => { const x = normalizeTheme(st.theme); x.schemes = defaultSchemes(x); st.theme = x; })}>Recalcular esquemas desde los colores</button>
        <label className="color-row"><input type="color" value={t.priceColor || t.primary} onChange={e => set('priceColor', e.target.value)} /><span>Color de los precios</span>{t.priceColor && <button className="linkish sm" onClick={() => set('priceColor', '')}>Usar el principal</button>}</label>
      </Group>
      <Group q={q} title="Tipografía" kw="fuente letra titulos texto tamaño grosor mayusculas">
        <label className="field"><span>Títulos</span><select className="input" value={t.headingFont} onChange={e => set('headingFont', e.target.value)}>{FONTS.map(f => <option key={f} style={{ fontFamily: f }}>{f}</option>)}</select></label>
        <label className="field"><span>Texto</span><select className="input" value={t.bodyFont} onChange={e => set('bodyFont', e.target.value)}>{FONTS.map(f => <option key={f}>{f}</option>)}</select></label>
        <Select label="Grosor de títulos" k="headingWeight" t={t} set={set} />
        <Select label="Títulos en" k="headingCase" t={t} set={set} />
        <Range label="Tamaño de títulos" k="headingScale" t={t} set={set} min={0.8} max={1.4} step={0.02} fmt={x => Math.round(x * 100) + ' %'} />
        <Range label="Tamaño del texto" k="bodySize" t={t} set={set} min={14} max={19} fmt={x => x + ' px'} />
        <Range label="Espacio entre letras de títulos" k="letterSpacing" t={t} set={set} min={-0.04} max={0.08} step={0.005} fmt={x => (x * 100).toFixed(1)} />
        <Select label="Títulos de las secciones" k="titleAlign" t={t} set={set} />
      </Group>
      <Group q={q} title="Botones" kw="boton estilo forma tamaño mayusculas">
        <Select label="Estilo" k="buttonStyle" t={t} set={set} />
        <Select label="Forma" k="buttonShape" t={t} set={set} />
        <Select label="Texto" k="buttonCase" t={t} set={set} />
        <Select label="Tamaño" k="buttonSize" t={t} set={set} />
        {t.glass && <p className="muted sm">Con el efecto vidrio activo, los botones usan el estilo de vidrio.</p>}
      </Group>
      <Group q={q} title="Tarjetas de producto" kw="producto foto imagen etiqueta agregar marca hover">
        <Select label="Tarjeta" k="cardStyle" t={t} set={set} />
        <Select label="Forma de la foto" k="imageRatio" t={t} set={set} />
        <Select label="Ajuste de la foto" k="imageFit" t={t} set={set} />
        <Select label="Al pasar el mouse" k="cardHover" t={t} set={set} />
        <Select label="Alineación del texto" k="cardAlign" t={t} set={set} />
        <label className="color-row"><input type="color" value={t.badgeColor || t.primary} onChange={e => set('badgeColor', e.target.value)} /><span>Color de etiquetas (−20 %, Agotado)</span></label>
        <div className="row between"><span>Botón «Agregar» en la tarjeta</span><Toggle checked={!!t.quickAdd} onChange={v => set('quickAdd', v)} /></div>
        <div className="row between"><span>Mostrar la marca</span><Toggle checked={!!t.showVendor} onChange={v => set('showVendor', v)} /></div>
      </Group>
      <Group q={q} title="Encabezado y logo" kw="header menu logo distribucion color">
        <Select label="Distribución" k="headerLayout" t={t} set={set} />
        <Select label="Color" k="headerStyle" t={t} set={set} />
        <Range label="Tamaño del logo (imagen)" k="logoSize" t={t} set={set} min={20} max={80} fmt={x => x + ' px'} />
        {!state.settings.logoImage && <p className="muted sm">Aún no tienes logo en imagen: súbelo en <a className="link" href="#/configuracion/general">Configuración → General</a>.</p>}
      </Group>
      <Group q={q} title="Diseño y espacios" kw="bordes redondeados ancho espacio vidrio animaciones movimiento">
        <Range label="Bordes redondeados" k="radius" t={t} set={set} min={0} max={32} fmt={x => x + ' px'} />
        <Range label="Ancho máximo" k="width" t={t} set={set} min={960} max={1600} step={20} fmt={x => x + ' px'} />
        <Select label="Espacio entre secciones" k="density" t={t} set={set} />
        <div className="row between"><span>Efecto vidrio (estilo iOS)</span><Toggle checked={!!t.glass} onChange={v => set('glass', v)} /></div>
        <div className="row between"><span>Animar secciones al cargar</span><Toggle checked={!!t.animations} onChange={v => set('animations', v)} /></div>
      </Group>
      <Group q={q} title="CSS propio (avanzado)" kw="css codigo avanzado">
        <textarea className="input mono" rows={8} value={t.customCss} onChange={e => set('customCss', e.target.value)} placeholder={'.sf-card-title { font-size: 18px; }\n.sec-hero .sf-h1 { letter-spacing: -0.03em; }'} spellCheck={false} />
        <p className="muted sm">Solo afecta a tu tienda. Por seguridad se quitan @import, scripts y enlaces que no sean https.</p>
      </Group>
      {q && !SEARCH_INDEX.some(x => norm(x).includes(norm(q))) && <p className="muted sm">No hay ajustes del tema con «{q}». Prueba con «color», «botón», «logo» o «fuente».</p>}
    </div>
  );
}
