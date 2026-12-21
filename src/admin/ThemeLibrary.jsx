// Tienda online → Temas: biblioteca de 12 estilos, vista previa REAL con tu tienda (escritorio y
// celular) antes de aplicar, «Mis temas» (guardar, duplicar, exportar/importar) y tema desde el logo.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Paintbrush, Eye, Check, Monitor, Smartphone, X, Save, Download, Upload, Trash2, Wand2, Code2, LayoutTemplate, Palette } from 'lucide-react';
import { STORE_THEMES, GIROS, buildHome } from '../theme/storeThemes.js';
import { useStore, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { RenderSection, ShopCtx, themeVars, themeAttrs } from '../sections/registry.jsx';
import { THEME_LIBRARY, normalizeTheme, paletteFromImage, defaultSchemes, sanitizeTheme, keepLabels } from '../theme/themes.js';
import { loadFont } from '../theme/fonts.js';
import { Card, Badge, Btn, LinkBtn } from '../ui.jsx';
import './discounts.css';

const fakeShop = { add: () => {}, count: 0, open: () => {}, qtyOf: () => 0 };

// La tienda de verdad (página de inicio) pintada con el tema que se está probando.
export function ThemePreview({ theme, device = 'desktop', height = 520, maxSections = 99, focus = false, sections = null }) {
  const { state } = useStore();
  const home = state.pages.find(p => p.kind === 'inicio');
  const all = (sections || home?.sections || []).filter(s => !s.hidden && !['custom-code', 'community', 'game-embed', 'form-embed'].includes(s.type));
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

// La vista previa ya tiene botones adentro, así que la miniatura no puede ser un <button>.
const Thumb = ({ onOpen, label, children }) => <div className="thp-thumb" role="button" tabIndex={0} aria-label={label} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}>{children}</div>;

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

// Vista previa de un tema completo (estilo + su página de inicio) con TUS productos.
function FullPreview({ th, onClose, onInstall }) {
  const { state } = useStore();
  const [device, setDevice] = useState('desktop');
  const secs = useMemo(() => buildHome(th, state), [th, state]);
  return (
    <div className="thp-modal" role="dialog" aria-label={`Vista previa del tema ${th.name}`}>
      <div className="thp-top">
        <b>{th.name} · {th.giroLabel}</b>
        <div className="ios-seg"><button className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}><Monitor size={15} /> Escritorio</button><button className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}><Smartphone size={15} /> Celular</button></div>
        <div className="row"><Btn onClick={() => onInstall(th, true)}>Usar solo el estilo</Btn><Btn variant="primary" icon={Check} onClick={() => onInstall(th, false)}>Instalar tema completo</Btn><button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
      </div>
      <div className="thp-body one"><div className="thp-stage"><ThemePreview theme={normalizeTheme(th.style)} sections={secs} device={device} height={device === 'mobile' ? 720 : 660} /></div></div>
      <p className="muted sm thp-note">Con tus productos, tu logo y tu pie de página. «Instalar tema completo» cambia el estilo y arma la página de inicio como borrador; la tienda en vivo no cambia hasta que publiques. Lo de ahora queda guardado en Mis temas para volver con un clic.</p>
    </div>
  );
}

export default function ThemeLibrary() {
  const { state, mutate } = useStore();
  const [prev, setPrev] = useState(null);
  const [full, setFull] = useState(null);
  const [giro, setGiro] = useState('todos');
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);
  const cur = normalizeTheme(state.theme);
  const mine = state.savedThemes || [];
  const home = state.pages.find(p => p.kind === 'inicio');
  // Copia de seguridad del tema y del borrador de inicio antes de cambiarlos (queda en Mis temas).
  const backup = (st, why) => { const h = st.pages.find(p => p.kind === 'inicio'); st.savedThemes = [{ ...structuredClone(normalizeTheme(st.theme)), id: uid('th'), name: `Antes de «${why}»`.slice(0, 40), themeName: normalizeTheme(st.theme).name, savedAt: new Date().toISOString(), home: h ? structuredClone(h.sections) : null }, ...(st.savedThemes || [])].slice(0, 20); };
  const apply = t => {
    mutate(st => {
      if (t.home) backup(st, t.name);
      const { home: secs, id: _i, savedAt: _s, themeName, ...style } = structuredClone(t);
      st.theme = { ...style, name: themeName || style.name, customCss: style.customCss || st.theme.customCss || '' };
      if (secs) { const h = st.pages.find(p => p.kind === 'inicio'); if (h) h.sections = secs; }
    });
    setPrev(null); setFull(null);
    setMsg(t.home ? `Volviste a «${t.name}» con su página de inicio (como borrador). Publica desde Personalizar cuando quieras.` : `Estilo «${t.name}» aplicado. Tus secciones no cambiaron.`);
  };
  const install = (th, onlyStyle) => {
    mutate(st => {
      backup(st, th.name);
      st.theme = keepLabels({ ...structuredClone(th.style), name: th.name, desc: th.desc, customCss: '' }, st.theme);
      if (!onlyStyle) { const h = st.pages.find(p => p.kind === 'inicio'); if (h) h.sections = buildHome(th, st); }
    });
    setFull(null);
    setMsg(onlyStyle ? `Estilo de «${th.name}» aplicado; tus secciones no cambiaron. Lo anterior quedó en Mis temas.` : `Tema «${th.name}» instalado como BORRADOR de tu página de inicio: la tienda en vivo no cambia hasta que publiques en Personalizar. Lo anterior quedó guardado en Mis temas.`);
  };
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
      const t = sanitizeTheme(src);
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
              <LinkBtn icon={Code2} href="#/tienda-online/codigo">Editar código</LinkBtn>
              <Btn icon={Wand2} onClick={fromLogo}>Tema desde mi logo</Btn>
            </div>
            {msg && <p className="muted sm">{msg}</p>}
          </div>
        </div>
      </Card>
      <Card title={<span className="row" style={{ gap: 8 }}><LayoutTemplate size={17} /> Temas por tipo de negocio</span>} actions={<span className="muted sm">Traen su propia página de inicio armada</span>}>
        <div className="chips" style={{ marginTop: 0 }}>{GIROS.filter(([g]) => g === 'todos' || STORE_THEMES.some(t => t.giro === g)).map(([g, l]) => <button key={g} className={giro === g ? 'on' : ''} onClick={() => setGiro(g)}>{l}</button>)}</div>
        <div className="themes">{STORE_THEMES.filter(t => giro === 'todos' || t.giro === giro).map(t => (
          <div key={t.id} className="theme-card">
            <Thumb onOpen={() => setFull(t)} label={`Ver el tema ${t.name}`}><ThemePreview theme={normalizeTheme(t.style)} sections={buildHome(t, state)} height={210} maxSections={3} /></Thumb>
            <div className="row between"><div><b>{t.name}</b> <span className="muted sm">· {t.giroLabel}</span></div>{cur.name === t.name ? <Badge tone="green"><Check size={12} /> En uso</Badge> : <Btn icon={Eye} onClick={() => setFull(t)}>Ver</Btn>}</div>
            <p className="muted sm" style={{ margin: 0 }}>{t.desc}</p>
            <div className="th-incl">{t.includes.map(x => <span key={x}>{x}</span>)}</div>
          </div>
        ))}</div>
      </Card>
      <Card title={<span className="row" style={{ gap: 8 }}><Palette size={17} /> Paletas de estilo</span>} actions={<span className="muted sm">Solo colores, letras y botones: tus secciones no cambian</span>}>
        <div className="themes">{THEME_LIBRARY.map((t, k) => (
          <div key={t.name} className="theme-card">
            <Thumb onOpen={() => setPrev({ list: THEME_LIBRARY, start: k })} label={`Ver ${t.name} con mi tienda`}><ThemePreview theme={normalizeTheme(t)} height={190} maxSections={3} focus /></Thumb>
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
              <p className="muted sm" style={{ margin: 0 }}>Guardado {fmtDate(t.savedAt)}{t.home ? ' · incluye su página de inicio' : ''}</p>
            </div>
          ))}</div>
        )}
      </Card>
      {prev && <PreviewModal list={prev.list} start={prev.start} onClose={() => setPrev(null)} onApply={apply} />}
      {full && <FullPreview th={full} onClose={() => setFull(null)} onInstall={install} />}
    </div>
  );
}
