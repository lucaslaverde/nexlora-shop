// Panel «Tema» del editor: todo lo que cambia el aspecto de la tienda entera, agrupado como en
// Shopify (Colores, Tipografía, Botones, Tarjetas de producto, Encabezado, Diseño, CSS propio).
import React, { useEffect, useRef, useState } from 'react';
import { Wand2 } from 'lucide-react';
import { useStore } from '../store.jsx';
import { Toggle } from '../ui.jsx';
import { UploadImage } from './Editor.jsx';
import { THEME_LIBRARY, FONTS, normalizeTheme, defaultSchemes, paletteFromImage, readable, keepLabels } from '../theme/themes.js';

const CORNERS = [['arriba-izquierda', 'Arriba a la izquierda'], ['arriba-derecha', 'Arriba a la derecha'], ['abajo-izquierda', 'Abajo a la izquierda'], ['abajo-derecha', 'Abajo a la derecha']];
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
  saleFormat: [['porcentaje', 'Porcentaje (−20 %)'], ['ahorro', 'Cuánto ahorra'], ['texto', 'Un texto'], ['ninguno', 'No mostrar']],
  badgeShape: [['tema', 'Como el tema'], ['recta', 'Recta'], ['redondeada', 'Un poco redondeada'], ['pastilla', 'Pastilla']],
  badgePos: CORNERS, offerPos: CORNERS, soldPos: CORNERS,
  colCols: [2, 3, 4, 5, 6].map(n => [n, String(n)]), colMobile: [[1, '1'], [2, '2']],
};
const COLORS = [['primary', 'Principal (botones)'], ['accent', 'Acento'], ['background', 'Fondo'], ['surface', 'Tarjetas'], ['text', 'Texto'], ['muted', 'Texto secundario']];
const SCHEME_NAMES = ['1 · Fondo', '2 · Superficie', '3 · Oscuro', '4 · Marca'];

const SEARCH_INDEX = ["estilos listos plantilla preset tema", "Colores principal acento fondo tarjetas texto esquemas logo precio", "Tipografía fuente letra titulos texto tamaño grosor mayusculas", "Botones boton estilo forma tamaño mayusculas", "Tarjetas de producto producto foto imagen etiqueta agregar marca hover", "Logo e icono favicon imagen pestaña", "Etiquetas oferta y agotado descuento pocas unidades metacampos color texto stock badge", "Página de colección columnas filtros orden buscador catalogo", "Encabezado header menu logo distribucion color", "Diseño y espacios bordes redondeados ancho espacio vidrio animaciones movimiento", "CSS propio (avanzado) css codigo avanzado"];
const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Grupo plegable. Con búsqueda, solo se muestran los grupos que coinciden (y se abren solos).
function Group({ title, open, kw = '', q = '', id, focus, children }) {
  const ref = useRef(null);
  // Se llega aquí desde un producto («Color, forma y lugar de las etiquetas»): el grupo se abre solo.
  useEffect(() => { if (id && focus === id && ref.current) { ref.current.open = true; ref.current.scrollIntoView({ block: 'start' }); } }, [focus, id]);
  const hit = !q || norm(title + ' ' + kw).includes(norm(q));
  if (!hit) return null;
  return <details className="th-group" ref={ref} open={open || !!q}><summary>{title}</summary><div className="th-body">{children}</div></details>;
}
const Select = ({ label, k, t, set }) => (
  <label className="field"><span>{label}</span><select className="input" value={t[k]} onChange={e => set(k, typeof SEL[k][0][0] === 'number' ? Number(e.target.value) : e.target.value)}>{SEL[k].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
);
const Range = ({ label, k, t, set, min, max, step = 1, fmt = x => x }) => (
  <label className="field"><span>{label}: {fmt(t[k])}</span><input type="range" min={min} max={max} step={step} value={t[k]} onChange={e => set(k, Number(e.target.value))} /></label>
);

const Txt = ({ label, k, t, set, ph }) => <label className="field"><span>{label}</span><input className="input" maxLength={40} value={t[k] || ''} placeholder={ph} onChange={e => set(k, e.target.value)} /></label>;
const Col = ({ label, value, onChange, reset }) => <label className="color-row"><input type="color" value={value} onChange={e => onChange(e.target.value)} /><span>{label}</span>{reset ? <button type="button" className="linkish sm" onClick={reset}>Restablecer</button> : <code>{value}</code>}</label>;

// `snap` guarda el paso para Deshacer; `focus` abre un grupo al llegar.
export default function ThemePanel({ q = '', snap = () => {}, focus }) {
  const { state, mutate: mut } = useStore();
  const mutate = (fn, key) => { snap(key); mut(fn); };
  const setS = (k, v) => mut(st => { st.settings[k] = v; });
  const t = normalizeTheme(state.theme);
  const set = (k, v) => mutate(st => { st.theme = { ...normalizeTheme(st.theme), [k]: v }; }, 'tema' + k);
  const [msg, setMsg] = useState('');
  const apply = p => mutate(st => { st.theme = keepLabels(structuredClone(p), st.theme); });
  const setScheme = (i, k, v) => mutate(st => { const x = normalizeTheme(st.theme); x.schemes = x.schemes.map((s, j) => (j === i ? { ...s, [k]: v } : s)); st.theme = x; });
  const fromLogo = async () => {
    const src = state.settings.logoImage;
    if (!src) { setMsg('Primero sube tu logo arriba, en «Logo e icono».'); return; }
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
      <Group q={q} title="Logo e icono" kw="logo favicon imagen pestaña">
        {[['logoImage', 'Logo'], ['favicon', 'Icono de la pestaña (cuadrado)']].map(([k, l]) => <div key={k} className="field"><span>{l}</span><div className="logo-f">{state.settings[k] ? <img src={state.settings[k]} alt="" /> : <em>Sin imagen</em>}<UploadImage label={state.settings[k] ? 'Cambiar' : 'Subir'} onDone={u => setS(k, u)} />{state.settings[k] && <button className="linkish sm" onClick={() => setS(k, '')}>Quitar</button>}</div></div>)}
        <Range label="Tamaño del logo" k="logoSize" t={t} set={set} min={20} max={80} fmt={x => x + ' px'} />
      </Group>
      <Group q={q} title="Colores" kw="principal acento fondo tarjetas texto esquemas logo precio">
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
        <div className="row between"><span>Botón «Agregar» en la tarjeta</span><Toggle checked={!!t.quickAdd} onChange={v => set('quickAdd', v)} /></div>
        <div className="row between"><span>Mostrar la marca</span><Toggle checked={!!t.showVendor} onChange={v => set('showVendor', v)} /></div>
      </Group>
      <Group q={q} title="Etiquetas: oferta y agotado" id="etiquetas" focus={focus} kw="oferta descuento agotado pocas unidades metacampos color texto stock badge">
        <h5>Descuento</h5>
        <Select label="Qué dice" k="saleFormat" t={t} set={set} />
        {t.saleFormat === 'texto' && <Txt label="Texto" k="saleText" t={t} set={set} ph="Oferta" />}
        <Col label="Color" value={t.badgeColor || t.primary} onChange={v => set('badgeColor', v)} />
        <Select label="Lugar" k="badgePos" t={t} set={set} />
        <h5>Oferta (metacampo)</h5>
        <p className="muted sm">El texto va en cada producto: ábrelo aquí en el editor y mira «Oferta».</p>
        <Col label="Fondo" value={t.offerColor} onChange={v => set('offerColor', v)} />
        <Col label="Letra" value={t.offerTextColor} onChange={v => set('offerTextColor', v)} />
        <Select label="Lugar" k="offerPos" t={t} set={set} />
        <h5>Agotado</h5>
        <Txt label="Texto en la etiqueta y el botón" k="soldText" t={t} set={set} ph="Agotado" />
        <Col label="Color" value={t.soldColor || t.badgeColor || t.primary} onChange={v => set('soldColor', v)} reset={t.soldColor && (() => set('soldColor', ''))} />
        <Select label="Lugar" k="soldPos" t={t} set={set} />
        <div className="row between"><span>Apagar la foto del agotado</span><Toggle label="Apagar la foto del agotado" checked={!!t.soldDim} onChange={v => set('soldDim', v)} /></div>
        <h5>Pocas unidades</h5>
        <div className="row between"><span>Avisar que quedan pocas</span><Toggle label="Avisar que quedan pocas" checked={!!t.lowStock} onChange={v => set('lowStock', v)} /></div>
        {t.lowStock && <><Range label="Cuando queden menos de" k="lowStockAt" t={t} set={set} min={2} max={50} />
          <Txt label="Texto ({n} es el número)" k="lowStockText" t={t} set={set} ph="¡Quedan {n}!" />
          <Col label="Color" value={t.lowStockColor} onChange={v => set('lowStockColor', v)} /></>}
        <h5>Todas las etiquetas</h5>
        <Select label="Forma" k="badgeShape" t={t} set={set} />
      </Group>
      <Group q={q} title="Página de colección" kw="columnas filtros orden buscador catalogo">
        <Select label="Columnas en computador" k="colCols" t={t} set={set} />
        <Select label="Columnas en celular" k="colMobile" t={t} set={set} />
        {[['colSearch', 'Buscador'], ['colFilters', 'Filtros'], ['colSort', 'Menú para ordenar'], ['colDesc', 'Descripción'], ['colBanner', 'Foto de la colección como portada']].map(([k, l]) => <div key={k} className="row between"><span>{l}</span><Toggle label={l} checked={!!t[k]} onChange={v => set(k, v)} /></div>)}
      </Group>
      <Group q={q} title="Encabezado" kw="header menu logo distribucion color">
        <Select label="Distribución" k="headerLayout" t={t} set={set} />
        <Select label="Color" k="headerStyle" t={t} set={set} />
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
