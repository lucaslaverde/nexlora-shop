// Tienda online → Temas: biblioteca de 12 estilos, vista previa REAL con tu tienda (escritorio y
// celular) antes de aplicar, «Mis temas» (guardar, duplicar, exportar/importar) y tema desde el logo.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Paintbrush, Eye, Check, Monitor, Smartphone, X, Save, Download, Upload, Trash2, Wand2 } from 'lucide-react';
import { useStore, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { RenderSection, ShopCtx, themeVars, themeAttrs } from '../sections/registry.jsx';
import { THEME_LIBRARY, THEME_DEFAULTS, normalizeTheme, paletteFromImage, defaultSchemes, FONTS } from '../theme/themes.js';
import { loadFont } from '../theme/fonts.js';
import { Card, Badge, Btn, LinkBtn } from '../ui.jsx';

const fakeShop = { add: () => {}, count: 0, open: () => {}, qtyOf: () => 0 };

// La tienda de verdad (página de inicio) pintada con el tema que se está probando.
export function ThemePreview({ theme, device = 'desktop', height = 520, maxSections = 99, focus = false }) {
  const { state } = useStore();
  const home = state.pages.find(p => p.kind === 'inicio');
  const all = (home?.sections || []).filter(s => !s.hidden && !['custom-code', 'community', 'game-embed', 'form-embed'].includes(s.type));
  // En miniatura se ve mejor el encabezado + productos (donde más cambia un tema) que la foto de portada.
  const secs = focus ? [all.find(s => s.type === 'header'), ...all.filter(s => ['featured', 'collection-tiles'].includes(s.type))].filter(Boolean).slice(0, maxSections) : all.slice(0, maxSections);
  const w = device === 'mobile' ? 390 : 1280;
  useMemo(() => { loadFont(theme.headingFont); loadFont(theme.bodyFont); }, [theme.headingFont, theme.bodyFont]);
  const ref = useRef(null); const [k, setK] = useState(0.5);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const fit = () => setK(Math.min(1, (el.clientWidth || w) / w));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [w]);
  return (
    <div ref={ref} className={'thp-frame ' + device} style={{ height }}>
      <div className="thp-scaler" style={{ width: w, transform: `scale(${k})` }}>
        <ShopCtx.Provider value={fakeShop}>
          <div className={'sf' + (theme.glass ? ' sf-glass' : '')} style={themeVars(theme)} {...themeAttrs(theme)} inert="">
            {secs.map(s => <RenderSection key={s.id} section={s} />)}
          </div>
        </ShopCtx.Provider>
      </div>
    </div>
  );
}

const Swatch = ({ t }) => (
  <div className="swatch" style={{ background: t.background, color: t.text, borderRadius: Math.min(t.radius, 12) }}>
    <div style={{ fontFamily: t.headingFont, fontSize: 22, fontWeight: t.headingWeight || 700 }}>Aa</div>
    <div className="row" style={{ gap: 4 }}>{[t.primary, t.accent, t.surface, t.text].map((c, i) => <i key={i} style={{ background: c }} />)}</div>
    <span style={{ background: t.primary, color: '#fff', borderRadius: t.buttonShape === 'pastilla' ? 99 : t.buttonShape === 'recto' ? 0 : Math.min(t.radius, 8) }}>Botón</span>
  </div>
);

function PreviewModal({ list, start, onClose, onApply }) {
  const [i, setI] = useState(start);
  const [device, setDevice] = useState('desktop');
  const t = normalizeTheme(list[i]);
  return (
    <div className="thp-modal" role="dialog" aria-label="Vista previa del tema">
      <div className="thp-top">
        <b>Vista previa: {t.name}</b>
        <div className="ios-seg"><button className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}><Monitor size={15} /> Escritorio</button><button className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}><Smartphone size={15} /> Celular</button></div>
        <div className="row"><Btn variant="primary" icon={Check} onClick={() => onApply(list[i])}>Aplicar este tema</Btn><button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
      </div>
      <div className="thp-body">
        <aside className="thp-list">{list.map((x, k) => (
          <button key={x.id || x.name} className={k === i ? 'on' : ''} onClick={() => setI(k)}>
            <span className="thp-dots"><i style={{ background: x.primary }} /><i style={{ background: x.accent }} /><i style={{ background: x.background }} /></span>
            <span><b style={{ fontFamily: x.headingFont }}>{x.name}</b><small>{x.desc || 'Tema guardado'}</small></span>
          </button>
        ))}</aside>
        <div className="thp-stage"><ThemePreview theme={t} device={device} height={device === 'mobile' ? 720 : 640} /></div>
      </div>
      <p className="muted sm thp-note">Así se vería TU tienda (tus secciones, textos y productos). Nada cambia en vivo hasta que apliques y publiques.</p>
    </div>
  );
}

export default function ThemeLibrary() {
  const { state, mutate } = useStore();
  const [prev, setPrev] = useState(null);
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);
  const cur = normalizeTheme(state.theme);
  const mine = state.savedThemes || [];
  const home = state.pages.find(p => p.kind === 'inicio');
  const apply = t => { mutate(st => { st.theme = { ...structuredClone(t), id: undefined }; }); setPrev(null); setMsg(`Tema «${t.name}» aplicado. Revísalo y publica cuando quieras.`); };
  const saveCurrent = () => {
    const name = prompt('Nombre para guardar este tema', cur.name + ' (mío)');
    if (!name) return;
    mutate(st => { st.savedThemes = [{ ...structuredClone(normalizeTheme(st.theme)), id: uid('th'), name: name.slice(0, 40), savedAt: new Date().toISOString() }, ...(st.savedThemes || [])].slice(0, 20); });
    setMsg('Guardado en Mis temas.');
  };
  const exportTheme = t => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ nexloraTheme: 1, theme: { ...t, id: undefined } }, null, 2)], { type: 'application/json' }));
    a.download = `tema-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const importTheme = async f => {
    try {
      const j = JSON.parse(await f.text());
      const src = j.theme || j;
      if (!/^#[0-9a-f]{6}$/i.test(src.primary || '')) throw new Error('No parece un tema de Nexlora.');
      // Solo pasan las claves conocidas y con valores simples.
      // Se valida cada valor: colores #rrggbb, números en su rango y textos de una lista conocida.
      // El CSS propio de un archivo ajeno NO se importa (podría espiar la tienda).
      const HEX = /^#[0-9a-f]{6}$/i;
      const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
      const word = (v, d) => (typeof v === 'string' && /^[a-z-]{2,20}$/.test(v) ? v : d);
      const t = { name: String(src.name || 'Tema importado').replace(/[<>]/g, '').slice(0, 40) };
      for (const k of ['primary', 'accent', 'background', 'surface', 'text', 'muted', 'badgeColor']) if (HEX.test(src[k] || '')) t[k] = src[k];
      for (const k of ['primary', 'background', 'text']) if (!t[k]) throw new Error('Faltan colores básicos.');
      t.headingFont = FONTS.includes(src.headingFont) ? src.headingFont : 'Inter';
      t.bodyFont = FONTS.includes(src.bodyFont) ? src.bodyFont : 'Inter';
      Object.assign(t, { radius: num(src.radius, 0, 40, 12), width: num(src.width, 900, 1700, 1200), headingWeight: num(src.headingWeight, 400, 900, 700), headingScale: num(src.headingScale, 0.7, 1.5, 1), bodySize: num(src.bodySize, 12, 20, 16), letterSpacing: num(src.letterSpacing, -0.1, 0.2, 0), glass: !!src.glass, quickAdd: !!src.quickAdd, showVendor: !!src.showVendor });
      for (const k of ['headingCase', 'buttonStyle', 'buttonShape', 'buttonCase', 'cardStyle', 'imageRatio', 'imageFit', 'cardHover', 'cardAlign', 'headerLayout', 'headerStyle', 'density']) t[k] = word(src[k], THEME_DEFAULTS[k]);
      if (Array.isArray(src.schemes) && src.schemes.length === 4 && src.schemes.every(x => ['bg', 'text', 'surface', 'primary'].every(k => HEX.test(x?.[k] || '')))) t.schemes = src.schemes.map(x => ({ bg: x.bg, text: x.text, surface: x.surface, primary: x.primary }));
      t.customCss = '';
      const hadCss = !!String(src.customCss || '').trim();
      mutate(st => { st.savedThemes = [{ ...normalizeTheme(t), id: uid('th'), name: String(t.name || 'Tema importado').slice(0, 40), savedAt: new Date().toISOString() }, ...(st.savedThemes || [])].slice(0, 20); });
      setMsg('Tema importado a Mis temas.' + (hadCss ? ' Por seguridad, su CSS propio no se importó.' : ''));
    } catch (e) { setMsg('No se pudo importar: ' + e.message); }
  };
  const fromLogo = async () => {
    if (!state.settings.logoImage) { setMsg('Sube tu logo en Configuración → General y vuelve a intentar.'); return; }
    try {
      const p = await paletteFromImage(state.settings.logoImage);
      const t = { ...cur, ...p, name: 'Mi marca', desc: 'Colores tomados de tu logo' }; delete t.colors; t.schemes = defaultSchemes(t);
      setPrev({ list: [t, ...THEME_LIBRARY], start: 0 });
    } catch (e) { setMsg(e.message); }
  };
  return (
    <div className="stack">
      <Card>
        <div className="theme-cur">
          <div className="thp-cur"><ThemePreview theme={cur} height={260} maxSections={4} /></div>
          <div>
            <Badge tone="green">Tema actual</Badge>
            <h2 style={{ margin: '8px 0 4px' }}>{cur.name}</h2>
            <p className="muted">Última publicación: {home?.published?.at ? fmtDate(home.published.at) : '—'}</p>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <LinkBtn variant="primary" icon={Paintbrush} href="#/editor/home">Personalizar</LinkBtn>
              <Btn icon={Save} onClick={saveCurrent}>Guardar en Mis temas</Btn>
              <Btn icon={Download} onClick={() => exportTheme(cur)}>Exportar</Btn>
              <Btn icon={Wand2} onClick={fromLogo}>Tema desde mi logo</Btn>
            </div>
            {msg && <p className="muted sm">{msg}</p>}
          </div>
        </div>
      </Card>
      <Card title="Biblioteca de temas" actions={<span className="muted sm">Cambiar de tema conserva tus secciones y contenido</span>}>
        <div className="themes">{THEME_LIBRARY.map((t, k) => (
          <div key={t.name} className="theme-card">
            <button className="thp-thumb" onClick={() => setPrev({ list: THEME_LIBRARY, start: k })} aria-label={`Ver ${t.name} con mi tienda`}><ThemePreview theme={normalizeTheme(t)} height={190} maxSections={3} focus /></button>
            <div className="row between"><b>{t.name}</b>{cur.name === t.name ? <Badge tone="green"><Check size={12} /> En uso</Badge> : <div className="row" style={{ gap: 6 }}><Btn icon={Eye} onClick={() => setPrev({ list: THEME_LIBRARY, start: k })}>Ver</Btn><Btn onClick={() => apply(t)}>Aplicar</Btn></div>}</div>
            <p className="muted sm" style={{ margin: 0 }}>{t.desc}</p>
          </div>
        ))}</div>
      </Card>
      <Card title="Mis temas" actions={<><input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => e.target.files[0] && importTheme(e.target.files[0])} /><Btn icon={Upload} onClick={() => fileRef.current.click()}>Importar tema</Btn></>}>
        {!mine.length ? <p className="muted sm">Guarda aquí tus versiones (por ejemplo, «Navidad» o «Black Friday») para volver a ellas con un clic.</p> : (
          <div className="themes">{mine.map((t, k) => (
            <div key={t.id} className="theme-card">
              <button className="thp-thumb" onClick={() => setPrev({ list: mine, start: k })}><Swatch t={t} /></button>
              <div className="row between"><b>{t.name}</b><div className="row" style={{ gap: 4 }}>
                <Btn onClick={() => apply(t)}>Aplicar</Btn>
                <button className="icon-btn" title="Exportar" onClick={() => exportTheme(t)}><Download size={15} /></button>
                <button className="icon-btn" title="Eliminar" onClick={() => confirm(`¿Eliminar «${t.name}»?`) && mutate(st => { st.savedThemes = st.savedThemes.filter(x => x.id !== t.id); })}><Trash2 size={15} /></button>
              </div></div>
              <p className="muted sm" style={{ margin: 0 }}>Guardado {fmtDate(t.savedAt)}</p>
            </div>
          ))}</div>
        )}
      </Card>
      {prev && <PreviewModal list={prev.list} start={prev.start} onClose={() => setPrev(null)} onApply={apply} />}
    </div>
  );
}
