import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogOut, Monitor, Tablet, Smartphone, Undo2, Redo2, Eye, Plus, EyeOff, Copy, Trash2, ChevronUp, ChevronDown, Layers, Settings, History, Sparkles, X, Search, Settings2, Check, Maximize2, Clock, ShieldCheck, MessageSquare, MousePointer2, Compass, ExternalLink } from 'lucide-react';
import { useStore, fmtDate } from '../store.jsx';
import { SECTIONS, STYLE_FIELDS, RenderSection, EditCtx, ShopCtx, themeVars, themeAttrs, sectionSettings, canHide } from '../sections/registry.jsx';
import ThemePanel from './ThemePanel.jsx';
import PopupsPanel, { PopupPreview } from './PopupsPanel.jsx';
import { storeImage } from '../admin/media.js';
import { useThemeFonts } from '../theme/fonts.js';
import { scanCode, ScanReport, CODE_VARS } from '../community/code.jsx';
import { AbPanel, SchedulePop, AuditPanel } from './panels.jsx';
import AiDesign from './AiPanel.jsx';
import { PagePicker, SectionList, AddSection, Gap, OffBtn, isChrome, HEAD_TYPES } from './parts.jsx';
import { TemplateBlocks, CollectionBlocks, ProductPanel, CollectionPanel, GenericPanel, findProduct } from './TemplateViews.jsx';
import { templateFor } from '../storefront/productTemplates.js';
import { viewFor, builtinPage } from '../storefront/Storefront.jsx';
import { metaDefs } from '../commerce/metafields.js';
import './editor.css';
import { uid } from '../seed.js';
import { newSection, NewPageForm } from '../admin/OnlineStore.jsx';
import { Toggle, TagPicker, Combo } from '../ui.jsx';

const EMOJIS = ['✨', '🚚', '🎁', '💳', '🔒', '⭐', '💬', '🖨️', '🧩', '🌱', '♻️', '🏆', '⚡', '❤️', '📦', '🛡️', '🎨', '📏', '🕑', '🇨🇴', '💡', '🤝', '✅', '🔥'];
// Enlaces de la tienda que el pie de página entiende por su nombre.
const footerOptions = state => [...state.collections.map(c => c.title), ...state.pages.filter(p => p.slug && p.published).map(p => p.title), 'Mis pedidos', 'PQR', 'Contacto'];

const DEVICES = { escritorio: { w: '100%', icon: Monitor }, tablet: { w: 820, icon: Tablet }, movil: { w: 390, icon: Smartphone } };

const VIEW_NAMES = { buscar: 'Buscador', cuenta: 'Cuenta del cliente', favoritos: 'Favoritos', blog: 'Blog', pedido: 'Rastrear pedido', pqr: 'PQR', cotizar: 'Cotizador', p: 'Página', f: 'Formulario' };
const PANELS = [['secciones', Layers, 'Secciones'], ['tema', Settings, 'Configuración'], ['ventanas', MessageSquare, 'Ventanas emergentes'], ['ia', Sparkles, 'Asistente IA'], ['revision', ShieldCheck, 'Revisión'], ['historial', History, 'Versiones']];
const chromeOf = l => JSON.stringify((l || []).filter(isChrome));

// Dos modos: una página hecha con secciones (/editor/home) o cualquier otra pantalla de la tienda
// (/editor/ver/producto/…), donde se editan la plantilla, los datos y el encabezado y pie de la portada.
export default function Editor({ pageId: routeId, viewPath = '' }) {
  const { state, mutate } = useStore();
  useThemeFonts(state.theme);
  const isView = routeId === 'ver';
  const vp = isView ? viewPath.split('/').filter(Boolean) : [];
  const page = isView ? state.pages.find(p => p.kind === 'inicio') : state.pages.find(p => p.id === routeId);
  const pageId = page?.id;
  const product = vp[0] === 'producto' ? findProduct(state, vp[1]) : null;
  const isCol = vp[0] === 'coleccion' || vp[0] === 'buscar';
  const [sel, setSel] = useState(null);
  const [blk, setBlk] = useState(null); // bloque elegido en la plantilla de producto o colección
  const [mode, setMode0] = useState('editar'); // 'editar' | 'navegar'
  const [linkAt, setLinkAt] = useState(null); // «Abrir enlace» junto a un botón cuyo texto se edita
  const [focusItem, setFocusItem] = useState(null);
  const [device, setDevice] = useState(() => (window.innerWidth < 700 ? 'movil' : 'escritorio'));
  const [left, setLeft0] = useState('secciones');
  const [themeFocus, setThemeFocus] = useState(null);
  const [q, setQ] = useState(''); // buscador del panel izquierdo
  const [popPrev, setPopPrev] = useState(null); // ventana emergente vista sobre la tienda
  const setLeft = (k, focusOn = null) => { setLeft0(k); setQ(''); setThemeFocus(focusOn); };
  const setMode = m => { setMode0(m); setLinkAt(null); if (m === 'navegar') { setSel(null); setBlk(null); } };
  const [adding, setAdding] = useState(null); // { at, only }
  const [toast, setToast] = useState('');
  const [mobilePanel, setMobilePanel] = useState(null); // en teléfono: 'izq' | 'der'
  const [focus, setFocus] = useState(false);
  const past = useRef([]); const future = useRef([]); const lastKey = useRef({ k: null, t: 0 });
  const [, force] = useState(0);
  const canvasRef = useRef(null), wrapRef = useRef(null);
  // En «escritorio» la tienda se arma a 1400 px (como un PC real) y se reduce para caber en el lienzo:
  // así las columnas y los banners se ven igual que en la tienda y nada queda montado.
  const [zoomK, setZoomK] = useState(1);
  useEffect(() => {
    const el = canvasRef.current; if (!el) return;
    const fit = () => setZoomK(Math.min(1, el.clientWidth / 1400));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [device]);
  const zoomed = device === 'escritorio' && zoomK < 1;

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { past.current = []; future.current = []; setSel(null); setBlk(null); setLinkAt(null); wrapRef.current?.scrollTo(0, 0); }, [routeId, viewPath]);

  const sections = page?.sections || [];
  // Deshacer cubre secciones, tema, plantillas, colecciones y el producto abierto.
  const snapshot = () => ({ sections, theme: state.theme, tpl: state.productTemplates, cols: state.collections, product });
  const snap = key => {
    const now = Date.now();
    const merge = key && lastKey.current.k === key && now - lastKey.current.t < 900;
    if (!merge) { past.current.push(snapshot()); if (past.current.length > 80) past.current.shift(); }
    future.current = [];
    lastKey.current = { k: key, t: now };
    force(x => x + 1);
  };
  const restore = s => mutate(st => {
    st.pages.find(p => p.id === pageId).sections = structuredClone(s.sections);
    st.theme = structuredClone(s.theme); st.collections = structuredClone(s.cols);
    if (s.tpl) st.productTemplates = structuredClone(s.tpl); else delete st.productTemplates;
    if (s.product) { const i = st.products.findIndex(p => p.id === s.product.id); if (i >= 0) st.products[i] = structuredClone(s.product); }
  });
  const commit = (next, key) => { snap(key); mutate(st => { st.pages.find(p => p.id === pageId).sections = next; }); };
  const step = (from, to) => { if (!from.current.length) return; to.current.push(snapshot()); restore(from.current.pop()); lastKey.current = { k: null, t: 0 }; setBlk(null); force(x => x + 1); };
  const undo = () => step(past, future);
  const redo = () => step(future, past);

  // Qué variante se está editando en cada sección con prueba A/B ('a' por defecto).
  const [abEdit, setAbEdit] = useState({});
  const updateSetting = (id, path, value) => {
    const next = structuredClone(sections);
    const sec = next.find(s => s.id === id);
    let o = abEdit[id] === 'b' && sec.ab?.b ? sec.ab.b : sec.settings;
    for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
    o[path[path.length - 1]] = value;
    commit(next, id + (abEdit[id] || 'a') + path.join('.'));
  };
  const setSection = (id, fn) => { const next = structuredClone(sections); fn(next.find(s => s.id === id)); commit(next); };

  const ops = {
    add: (type, at, settings) => { const s = newSection(type); if (settings) Object.assign(s.settings, settings); const next = [...sections]; next.splice(at ?? next.length, 0, s); commit(next); setSel(s.id); setBlk(null); setAdding(null); setTimeout(() => scrollTo(s.id), 60); },
    move: (id, dir) => { const i = sections.findIndex(s => s.id === id); const j = i + dir; if (j < 0 || j >= sections.length) return; const next = [...sections]; [next[i], next[j]] = [next[j], next[i]]; commit(next); },
    moveTo: (from, to) => { if (from === to) return; const next = [...sections]; const [x] = next.splice(from, 1); next.splice(to > from ? to - 1 : to, 0, x); commit(next); },
    dup: id => { const i = sections.findIndex(s => s.id === id); const c = { ...structuredClone(sections[i]), id: uid('s') }; const next = [...sections]; next.splice(i + 1, 0, c); commit(next); setSel(c.id); },
    hide: id => commit(sections.map(s => s.id === id ? { ...s, hidden: !s.hidden } : s)),
    del: id => { commit(sections.filter(s => s.id !== id)); if (sel === id) setSel(null); setToast('Sección eliminada · Ctrl+Z para deshacer'); },
  };

  // Nada sale en vivo si un bloque de código propio no pasa la revisión de seguridad.
  const unsafe = () => (isView ? sections.filter(isChrome) : sections).find(s => s.type === 'custom-code' && !s.hidden && (!scanCode(s.settings).ok || (s.ab?.b && !scanCode(s.ab.b).ok)));
  const publish = () => {
    if (!page) return;
    const bad = unsafe();
    if (bad) { setSel(bad.id); setToast('No se publicó: un bloque de código no pasa la revisión de seguridad.'); return; }
    mutate(st => {
      const p = st.pages.find(x => x.id === pageId);
      if (p.published) { p.versions = [{ at: p.published.at, sections: p.published.sections }, ...(p.versions || [])].slice(0, 15); }
      // Desde un producto o colección solo salen el encabezado y el pie: el borrador de la portada se queda quieto.
      const out = isView && p.published ? [...p.sections.filter(s => HEAD_TYPES.includes(s.type)), ...p.published.sections.filter(s => !isChrome(s)), ...p.sections.filter(s => s.type === 'footer')] : p.sections;
      p.published = { sections: structuredClone(out), at: new Date().toISOString() };
    });
    setToast(isView ? '¡Publicado! El encabezado y el pie ya están en vivo.' : '¡Publicado! Ya está en la tienda en vivo.');
  };
  const [scheduling, setScheduling] = useState(false);
  const schedule = at => {
    const bad = unsafe();
    if (bad) { setSel(bad.id); setToast('No se programó: un bloque de código no pasa la revisión de seguridad.'); return; }
    if (!at || new Date(at).getTime() <= Date.now()) { setToast('Elige una fecha y hora en el futuro.'); return; }
    mutate(st => { st.pages.find(x => x.id === pageId).scheduled = { at: new Date(at).toISOString(), sections: structuredClone(sections) }; });
    setScheduling(false);
    setToast('Programado. Saldrá en vivo solo, a la hora elegida.');
  };
  const unschedule = () => { mutate(st => { delete st.pages.find(x => x.id === pageId).scheduled; }); setToast('Programación cancelada.'); };

  // Atajos de teclado
  useEffect(() => {
    const onKey = e => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.target.isContentEditable;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); publish(); }
      else if (mod && e.key.toLowerCase() === 'd' && sel && !typing) { e.preventDefault(); ops.dup(sel); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !typing) { e.preventDefault(); ops.del(sel); }
      else if (e.key === 'Escape') { setSel(null); setBlk(null); setAdding(null); setFocus(false); setLinkAt(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const phone = () => window.innerWidth < 900;
  const scrollTo = id => canvasRef.current?.querySelector(`[data-ed="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const select = id => { setSel(id); setBlk(null); if (phone()) setMobilePanel('der'); };
  const selectBlk = (id, scroll) => {
    setBlk(id); setSel(null); if (id && phone()) setMobilePanel('der');
    if (id && scroll) canvasRef.current?.querySelector(`[data-blk="${id}"] > *`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // ---------- Recorrer la tienda sin salir del editor ----------
  const go = path => {
    const [clean, query] = String(path || '').split('?');
    const parts = clean.split('/').filter(Boolean);
    if (!parts.length) { location.hash = '#/editor/' + state.pages.find(x => x.kind === 'inicio').id; return; }
    if (['checkout', 'gracias'].includes(parts[0])) { setToast('El pago se ajusta en Configuración → Checkout del panel.'); return; }
    const slug = parts[0] === 'p' ? parts[1] : parts[0] === 'cotizar' ? 'cotizar' : null;
    const own = slug && state.pages.find(x => x.slug === slug);
    location.hash = own ? '#/editor/' + own.id : '#/editor/ver/' + parts.join('/') + (query ? '?' + query : '');
  };
  const openHref = href => {
    setLinkAt(null);
    const h = String(href || '');
    if (/^#\/tienda(?=[/?]|$)/.test(h)) go(h.slice(8));
    else if (/^(https?:|mailto:|tel:)/.test(h)) setToast('Enlace fuera de la tienda: ' + h.slice(0, 60));
    else if (h.length < 2) setToast('Este botón aún no tiene enlace. Elígelo en el panel derecho.');
  };
  const onCanvasClick = e => {
    const t = e.target;
    if (t.closest('.ed-sec-tag, .ed-gap')) return;
    if (t.closest('.sf-buynow')) { e.preventDefault(); e.stopPropagation(); go('/checkout'); return; }
    const a = t.closest('a');
    if (a) {
      e.preventDefault();
      if (t.closest('[contenteditable="true"]')) { const r = a.getBoundingClientRect(); setLinkAt({ href: a.getAttribute('href'), x: r.left + r.width / 2, y: r.bottom + 6 }); return; }
      if (t.closest('button')) return; // el corazón de favoritos vive dentro del enlace de la foto
      e.stopPropagation(); openHref(a.getAttribute('href')); return;
    }
    setLinkAt(null);
    if (mode === 'editar') { const b = t.closest('[data-blk]'); if (b) selectBlk(b.dataset.blk); return; }
    // Navegando, un clic en el banner lleva a donde apunta su botón.
    if (t.closest('button, input, select, textarea, label, summary')) return;
    const s = sections.find(x => x.id === t.closest('[data-ed]')?.dataset.ed);
    const link = s && sectionSettings(s, abEdit[s.id])?.link;
    if (link) { e.stopPropagation(); openHref(link); }
  };

  const updRef = useRef(updateSetting); updRef.current = updateSetting;
  const editCtx = useMemo(() => ({ editing: mode === 'editar', onEdit: (...a) => updRef.current(...a) }), [mode]);
  const shopCtx = useMemo(() => ({ add: p => setToast(`En la tienda, «${p.title}» se agrega al carrito.`), count: 2, open: () => setToast('En la tienda esto abre el carrito.'), qtyOf: () => 0, lines: [] }), []);

  if (!page || (vp[0] === 'producto' && !product)) return <div className="page"><p>Esta página ya no existe. <a className="link" href={'#/editor/' + (state.pages.find(p => p.kind === 'inicio')?.id || '')}>Volver a la portada</a></p></div>;
  const selected = sections.find(s => s.id === sel);
  const pub = page.published;
  const dirty = isView ? chromeOf(page.sections) !== chromeOf(pub?.sections) : JSON.stringify(page.sections) !== JSON.stringify(pub?.sections);
  // Una sección nueva queda antes del pie de página, no debajo.
  const endIndex = sections.length && sections[sections.length - 1].type === 'footer' ? sections.length - 1 : sections.length;
  const colTitle = vp[0] === 'coleccion' ? state.collections.find(c => c.id === vp[1])?.title || 'Todos los productos' : '';
  const label = !isView ? page.title : product?.title || colTitle || VIEW_NAMES[vp[0]] || 'Tienda';
  const sub = product ? 'Producto' : vp[0] === 'coleccion' ? 'Colección' : '';
  const storePath = isView ? '/' + vp.join('/') : page.kind === 'inicio' ? '' : '/p/' + page.slug;
  const openLabels = () => { setLeft('tema', 'etiquetas'); if (phone()) setMobilePanel('izq'); };
  const status = dirty ? 'Sin publicar' : isView ? 'Se guarda solo' : 'Publicado';
  const statusTip = dirty ? 'Guardado como borrador: publica para que salga en la tienda' : isView ? 'La plantilla y los datos se aplican al instante. El encabezado y el pie, al publicar.' : 'Todo está publicado';
  const headS = sections.filter(s => HEAD_TYPES.includes(s.type)), footS = sections.filter(s => s.type === 'footer');

  const drawSection = s => (
    <div key={s.id} data-ed={s.id} className={'ed-sec' + (s.type === 'header' ? ' tag-down' : s === sections[headS.length] ? ' tag-in' : '') + (sel === s.id ? ' sel' : '') + (s.hidden ? ' is-hidden' : '')} onClick={e => { e.stopPropagation(); if (mode === 'editar') select(s.id); }}>
      {mode === 'editar' && <div className="ed-sec-tag" onClick={e => { e.stopPropagation(); select(s.id); }}>{SECTIONS[s.type]?.name}{s.ab?.enabled && ` · A/B: editando ${(abEdit[s.id] || 'a').toUpperCase()}`}
        <span className="ed-sec-tools" onClick={e => e.stopPropagation()}>
          <button onClick={() => ops.move(s.id, -1)} title="Subir"><ChevronUp size={14} /></button>
          <button onClick={() => ops.move(s.id, 1)} title="Bajar"><ChevronDown size={14} /></button>
          <button onClick={() => ops.dup(s.id)} title="Duplicar"><Copy size={13} /></button>
          <button onClick={() => ops.hide(s.id)} title="Ocultar"><EyeOff size={13} /></button>
          <button onClick={() => ops.del(s.id)} title="Eliminar"><Trash2 size={13} /></button>
        </span>
      </div>}
      <RenderSection section={s} variant={abEdit[s.id]} />
    </div>
  );

  return (
    <div className={'editor' + (focus ? ' focus' : '') + (selected || blk || product || isCol ? ' has-sel' : '') + ' m-' + mode}>
      <header className="ed-top">
        <div className="row">
          <a className="icon-btn" href="#/tienda-online/temas" title="Salir al panel" aria-label="Salir al panel"><LogOut size={18} style={{ transform: 'scaleX(-1)' }} /></a>
          <span className="ed-store">{state.settings.storeName}</span>
          <span className={'ed-status ' + (dirty ? 'dirty' : '')} title={statusTip}>{page.scheduled ? <>Programado: {fmtDate(page.scheduled.at)} · <button className="linkish" onClick={unschedule}>cancelar</button></> : status}</span>
        </div>
        <PagePicker label={label} sub={sub} go={go} onNew={() => { setLeft('nueva'); setMobilePanel('izq'); }} />
        <div className="row ed-top-r">
          <div className="ed-mode" role="group" aria-label="Modo">
            <button className={mode === 'editar' ? 'on' : ''} aria-pressed={mode === 'editar'} onClick={() => setMode('editar')} title="Clic para elegir secciones y escribir"><MousePointer2 size={15} /><span>Editar</span></button>
            <button className={mode === 'navegar' ? 'on' : ''} aria-pressed={mode === 'navegar'} onClick={() => setMode('navegar')} title="Clic para recorrer la tienda como un cliente"><Compass size={15} /><span>Navegar</span></button>
          </div>
          <div className="row ed-devices">
            {Object.entries(DEVICES).map(([k, d]) => <button key={k} className={'icon-btn' + (device === k ? ' on' : '')} onClick={() => setDevice(k)} title={k} aria-label={k}><d.icon size={17} /></button>)}
            <button className={'icon-btn' + (focus ? ' on' : '')} onClick={() => setFocus(!focus)} title="Pantalla completa (oculta paneles)" aria-label="Pantalla completa"><Maximize2 size={17} /></button>
          </div>
          <button className="icon-btn" onClick={undo} disabled={!past.current.length} title="Deshacer (Ctrl+Z)" aria-label="Deshacer"><Undo2 size={17} /></button>
          <button className="icon-btn" onClick={redo} disabled={!future.current.length} title="Rehacer (Ctrl+Shift+Z)" aria-label="Rehacer"><Redo2 size={17} /></button>
          <a className="icon-btn" href={'#/vista-previa' + storePath} target="_blank" rel="noreferrer" title="Ver el borrador en otra pestaña" aria-label="Vista previa"><Eye size={17} /></a>
          {!isView && <div className="sched-wrap">
            <button className="icon-btn" title="Programar publicación" aria-label="Programar publicación" onClick={() => setScheduling(!scheduling)}><Clock size={17} /></button>
            {scheduling && <SchedulePop onSave={schedule} close={() => setScheduling(false)} />}
          </div>}
          <button className="btn primary" onClick={publish} disabled={!dirty && !!pub}>{!dirty && pub ? <><Check size={16} />Publicado</> : 'Publicar'}</button>
        </div>
      </header>

      <div className="ed-body">
        <aside className={'ed-left' + (mobilePanel === 'izq' ? ' show' : '')}>
          <nav className="ed-tabs" aria-label="Paneles del editor">
            {PANELS.map(([k, I, l]) => <button key={k} className={(left === k ? 'on' : '') + (k === 'revision' ? ' push' : '')} onClick={() => setLeft(k)} aria-label={l} aria-pressed={left === k} data-tip={l}><I size={19} /></button>)}
          </nav>
          <div className="ed-left-body">
            <h2 className="ed-left-h">{left === 'nueva' ? 'Nueva página' : left === 'secciones' ? label : PANELS.find(p => p[0] === left)?.[2]}</h2>
            {['secciones', 'tema', 'ventanas'].includes(left) && <div className="ed-search"><Search size={15} /><input value={q} onChange={e => setQ(e.target.value)} placeholder={left === 'secciones' ? 'Buscar secciones o bloques' : left === 'tema' ? 'Buscar: color, logo, agotado' : 'Buscar ventanas o juegos'} aria-label="Buscar en el panel" />{q && <button className="icon-btn" onClick={() => setQ('')} aria-label="Borrar búsqueda"><X size={14} /></button>}</div>}
            {left === 'secciones' && <SectionList q={q} sections={sections} sel={sel} ops={ops}
              onSelect={id => { select(id); scrollTo(id); }}
              onAdd={(at, zone) => setAdding({ at, only: ['Encabezado', 'Pie'].includes(zone) ? zone : null })}
              onSet={(id, key, v) => updateSetting(id, [key], v)}
              onItem={(id, key, i) => { setFocusItem({ id, key, i, t: Date.now() }); select(id); scrollTo(id); }}
              tplName={product ? 'Plantilla: ' + templateFor(state, product).name : isCol ? 'Plantilla de colección' : label}
              middle={product ? <TemplateBlocks product={product} blk={blk} setBlk={id => selectBlk(id, true)} snap={snap} q={q} />
                : isCol ? <CollectionBlocks blk={blk} setBlk={id => selectBlk(id, true)} />
                : isView ? <p className="muted sm pad">Esta página se arma sola con los datos de la tienda.</p> : null} />}
            {left === 'tema' && <><p className="muted sm ed-note">Vale para toda la tienda y se aplica al instante, sin publicar.</p><ThemePanel q={q} snap={snap} focus={themeFocus} /></>}
            {left === 'ventanas' && <PopupsPanel q={q} preview={popPrev} setPreview={setPopPrev} />}
            {left === 'revision' && <AuditPanel page={page} onSelect={id => { select(id); scrollTo(id); }} />}
            {left === 'historial' && <Versions page={page} restore={v => { commit(structuredClone(v.sections)); setToast('Versión cargada en el borrador. Publica para aplicarla.'); }} />}
            {left === 'ia' && <AiDesign page={page} sections={sections} commit={commit} endIndex={endIndex} toast={setToast} />}
            {left === 'nueva' && <div className="pad"><NewPageForm onDone={() => setLeft('secciones')} /></div>}
          </div>
        </aside>

        <div className="ed-canvas-wrap" ref={wrapRef} onClick={() => { setSel(null); setBlk(null); setLinkAt(null); }} onScroll={() => linkAt && setLinkAt(null)}>
          <div className="ed-canvas" ref={canvasRef} style={{ width: DEVICES[device].w }} onClick={e => e.stopPropagation()} onClickCapture={onCanvasClick}
            onSubmitCapture={e => { e.preventDefault(); e.stopPropagation(); setToast('En el editor los formularios no envían nada.'); }}>
            <EditCtx.Provider value={editCtx}>
              <ShopCtx.Provider value={shopCtx}>
                {blk && <style>{`.ed-canvas [data-blk="${blk.replace(/[^a-z0-9:]/gi, '')}"]${blk.startsWith('col:') ? '' : ' > *'} { outline: 2px solid #005bd3; outline-offset: 3px; }`}</style>}
                <div className={'sf' + (state.theme.glass ? ' sf-glass' : '')} style={{ ...themeVars(state.theme), '--ed-inv': zoomed ? 1 / zoomK : 1, ...(zoomed ? { width: 1400, zoom: zoomK } : {}) }} {...themeAttrs(state.theme)}>
                  {isView ? <>
                    {headS.map(drawSection)}
                    <div className="sf-wrap ed-view" key={viewPath}>{(vp[0] === 'p' ? null : viewFor(vp, state, shopCtx.add)) || builtinPage(vp[1])}</div>
                    {footS.map(drawSection)}
                  </> : sections.map((s, i) => <React.Fragment key={s.id}>
                    {mode === 'editar' && i > 0 && <Gap className="ed-gap" onClick={() => setAdding({ at: i, only: i < headS.length ? 'Encabezado' : sections[i - 1].type === 'footer' ? 'Pie' : null })} />}
                    {drawSection(s)}
                  </React.Fragment>)}
                  {!isView && !sections.length && <div className="ed-empty"><h3>Página vacía</h3><button className="btn primary" onClick={() => setAdding({ at: 0 })}><Plus size={16} />Agregar la primera sección</button></div>}
                </div>
              </ShopCtx.Provider>
            </EditCtx.Provider>
          </div>
          {popPrev && <PopupPreview id={popPrev} close={() => setPopPrev(null)} />}
        </div>

        <aside className={'ed-right' + (mobilePanel === 'der' ? ' show' : '')}>
          {selected ? <Inspector key={selected.id} s={selected} variant={abEdit[selected.id] || 'a'} setVariant={v => setAbEdit({ ...abEdit, [selected.id]: v })}
              focus={focusItem?.id === selected.id ? focusItem : null} onChange={(path, v) => updateSetting(selected.id, path, v)} setSection={fn => setSection(selected.id, fn)} ops={ops} close={() => setSel(null)} />
            : product ? <ProductPanel key={product.id + (blk || '')} product={product} blk={blk} setBlk={setBlk} snap={snap} openLabels={openLabels} />
            : isCol ? <CollectionPanel id={vp[1]} search={vp[0] === 'buscar'} blk={blk} setBlk={setBlk} snap={snap} openLabels={openLabels} />
            : isView ? <GenericPanel title={label} /> : <PageSettings page={page} />}
        </aside>
      </div>

      <div className="ed-mobile-bar">
        <button className={mobilePanel === 'izq' ? 'on' : ''} onClick={() => setMobilePanel(mobilePanel === 'izq' ? null : 'izq')}><Layers size={18} />Secciones</button>
        <button onClick={() => (isView ? setMobilePanel('izq') : setAdding({ at: endIndex }))}><Plus size={18} />Agregar</button>
        <button className={mobilePanel === 'der' ? 'on' : ''} onClick={() => setMobilePanel(mobilePanel === 'der' ? null : 'der')}><Settings2 size={18} />Ajustes</button>
      </div>

      {linkAt && <button type="button" className="ed-link-pill" style={{ left: linkAt.x, top: linkAt.y }} onClick={() => openHref(linkAt.href)}>Abrir enlace <ExternalLink size={13} /></button>}
      {adding && <AddSection only={adding.only} onPick={(t, settings) => ops.add(t, adding.at, settings)} close={() => setAdding(null)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

export { OffBtn };
const toggleIn = (arr = [], k) => arr.includes(k) ? arr.filter(x => x !== k) : [...arr, k];

// Subir una foto desde el computador o el celular: se comprime y queda también en Contenido → Archivos.
export function UploadImage({ onDone, label = 'Subir imagen' }) {
  const { mutate, server } = useStore();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async file => {
    if (!file) return;
    setBusy(true); setErr('');
    try { const url = await storeImage(file, server); mutate(st => { st.files ||= []; st.files.unshift({ url, at: new Date().toISOString(), name: file.name }); }); onDone(url); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return <label className={'btn sm upload-btn' + (busy ? ' busy' : '')}>{busy ? 'Subiendo…' : '⬆ ' + label}<input type="file" accept="image/*" hidden onChange={e => pick(e.target.files[0])} />{err && <small className="ai-err">{err}</small>}</label>;
}

export function FieldInput({ f, value, onChange }) {
  const { state } = useStore();
  const list = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
  switch (f.type) {
    case 'links': return <TagPicker value={list(value)} options={[...new Set(footerOptions(state))]} onChange={v => onChange(v.join(', '))} placeholder="Elige páginas o colecciones" ariaLabel={f.label} />;
    case 'tags': return <TagPicker value={list(value)} options={f.options || []} onChange={v => onChange(v.join(', '))} placeholder="Escribe y pulsa Enter" ariaLabel={f.label} />;
    case 'combo': return <Combo value={value || ''} options={f.options || []} onChange={onChange} placeholder="Buscar o agregar" ariaLabel={f.label} />;
    case 'emoji': return <div className="emoji-pick">{EMOJIS.map(e => <button type="button" key={e} className={value === e ? 'on' : ''} onClick={() => onChange(e)} aria-label={'Icono ' + e}>{e}</button>)}<input className="input" value={value || ''} onChange={ev => onChange(ev.target.value)} aria-label="Otro icono" style={{ width: 56, textAlign: 'center' }} /></div>;
    case 'textarea': return <textarea className="input" rows={4} value={value || ''} onChange={e => onChange(e.target.value)} />;
    case 'color': return <div className="row"><input type="color" value={value || '#ffffff'} onChange={e => onChange(e.target.value)} /><input className="input" value={value || ''} placeholder="Por defecto del tema" onChange={e => onChange(e.target.value)} />{value && <button className="icon-btn" onClick={() => onChange('')} title="Quitar"><X size={14} /></button>}</div>;
    case 'select': return <select className="input" value={value} onChange={e => onChange(e.target.value)}>{f.options.map(o => <option key={o}>{o}</option>)}</select>;
    case 'range': return <div className="row range"><input type="range" min={f.min} max={f.max} value={value ?? f.min} onChange={e => onChange(Number(e.target.value))} /><b>{value ?? '—'}</b></div>;
    case 'toggle': return <Toggle checked={!!value} onChange={onChange} />;
    case 'date': return <input className="input" type="date" value={value || ''} onChange={e => onChange(e.target.value)} />;
    case 'datetime': return <input className="input" type="datetime-local" value={value || ''} onChange={e => onChange(e.target.value)} />;
    case 'product': return <select className="input" value={value || ''} onChange={e => onChange(e.target.value)}><option value="">Elige un producto</option>{state.products.filter(p => p.status === 'activo').map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>;
    case 'collection': return <select className="input" value={value} onChange={e => onChange(e.target.value)}><option value="todas">Todas</option>{state.collections.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select>;
    case 'link': {
      const links = [['#/tienda', 'Inicio'], ['#/tienda/coleccion/todo', 'Todos los productos'], ...state.collections.map(c => ['#/tienda/coleccion/' + c.id, 'Colección: ' + c.title]), ...state.pages.filter(p => p.slug).map(p => ['#/tienda/p/' + p.slug, 'Página: ' + p.title]), ...state.products.map(p => ['#/tienda/producto/' + p.slug, 'Producto: ' + p.title])];
      return <><select className="input" value={links.find(l => l[0] === value) ? value : '__custom'} onChange={e => e.target.value !== '__custom' && onChange(e.target.value)}>{links.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="__custom">Enlace externo…</option></select>{!links.find(l => l[0] === value) && <input className="input" style={{ marginTop: 6 }} value={value || ''} placeholder="https://" onChange={e => onChange(e.target.value)} />}</>;
    }
    case 'image': {
      const imgs = [...new Set([...state.files.map(x => x.url), ...state.products.map(p => p.image)])].slice(0, 8);
      return <div className="img-field">{value ? <img src={value} alt="" /> : <div className="img-ph">Sin imagen</div>}<UploadImage onDone={onChange} /><input className="input" value={value || ''} placeholder="URL de la imagen" onChange={e => onChange(e.target.value)} /><div className="img-pick">{imgs.map((u, i) => <button type="button" key={u} aria-label={`Usar la foto ${i + 1}`} onClick={() => onChange(u)}><img src={u} alt="" /></button>)}</div></div>;
    }
    case 'metafield': return <select className="input" value={value || 'todos'} onChange={e => onChange(e.target.value)}><option value="todos">Todos los que se muestran en la tienda</option>{metaDefs(state).filter(d => !['oferta', 'oferta_hasta'].includes(d.key)).map(d => <option key={d.key} value={d.key}>{d.name}</option>)}</select>;
    case 'code': return <textarea className="input code" rows={8} spellCheck={false} value={value || ''} onChange={e => onChange(e.target.value)} />;
    case 'form': return <><select className="input" value={value || ''} onChange={e => onChange(e.target.value)}>{(state.forms || []).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select><a className="link sm" href="#/apps/formularios" target="_blank" rel="noreferrer">Editar formularios →</a></>;
    case 'game': return <><select className="input" value={value || ''} onChange={e => onChange(e.target.value)}>{(state.games || []).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select><a className="link sm" href={'#/juegos/' + value} target="_blank" rel="noreferrer">Editar el juego →</a></>;
    default: return <input className="input" value={value || ''} onChange={e => onChange(e.target.value)} />;
  }
}

export function ItemsField({ f, items = [], onChange, focus }) {
  const [open, setOpen] = useState(focus?.i ?? 0);
  useEffect(() => { if (focus) setOpen(focus.i); }, [focus?.t]);
  const set = (i, k, v) => onChange(items.map((it, j) => j === i ? { ...it, [k]: v } : it));
  const mv = (i, d) => { const n = [...items]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  return (
    <div className="items">
      {items.map((it, i) => (
        <div key={i} className={'item' + (open === i ? ' open' : '') + (it?.hidden ? ' off' : '')}>
          <div className="item-h" onClick={() => setOpen(open === i ? -1 : i)}>
            <span>{it[f.sub[0].key]?.toString().slice(0, 28) || `Elemento ${i + 1}`}</span>
            <span className="row" onClick={e => e.stopPropagation()}><OffBtn off={it?.hidden} label="bloque" onClick={() => set(i, 'hidden', !it?.hidden)} /><button title="Subir" onClick={() => mv(i, -1)}><ChevronUp size={14} /></button><button title="Bajar" onClick={() => mv(i, 1)}><ChevronDown size={14} /></button><button title="Quitar" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={14} /></button></span>
          </div>
          {open === i && <div className="item-b">{f.sub.map(sf => <label key={sf.key} className={'field' + ((it._off || []).includes(sf.key) ? ' is-off' : '')}><span>{sf.label}{canHide(sf) && <OffBtn off={(it._off || []).includes(sf.key)} label={sf.label} onClick={() => set(i, '_off', toggleIn(it._off, sf.key))} />}</span><FieldInput f={sf.fromItems ? { ...sf, options: [...new Set(items.map(x => x[sf.key]).filter(Boolean))] } : sf} value={it[sf.key]} onChange={v => set(i, sf.key, v)} /></label>)}</div>}
        </div>
      ))}
      <button className="btn sm" onClick={() => { onChange([...items, structuredClone(f.blank)]); setOpen(items.length); }}><Plus size={14} />Agregar</button>
    </div>
  );
}

function Inspector({ s, variant, setVariant, onChange, setSection, ops, close, focus }) {
  const { state } = useStore();
  const def = SECTIONS[s.type];
  const [tab, setTab] = useState('contenido');
  const cur = sectionSettings(s, variant);
  const tabs = [['contenido', 'Contenido'], ['estilo', 'Estilo'], ['ab', 'A/B']];
  const com = s.type === 'community' ? (state.community || []).find(c => c.id === s.settings.codeId) : null;
  return (
    <div className="insp">
      <div className="insp-h"><div><span className="muted sm">Sección{s.ab?.enabled ? ` · editando variante ${variant.toUpperCase()}` : ''}</span><h3>{def.name}</h3></div><button className="icon-btn" title="Cerrar" onClick={close}><X size={18} /></button></div>
      <div className="seg three">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{k === 'ab' && s.ab?.enabled && ' ●'}</button>)}</div>
      <div className="insp-b">
        {tab !== 'ab' && s.ab?.enabled && (
          <div className="ab-switch"><span>Editando:</span>{['a', 'b'].map(v => <button key={v} className={variant === v ? 'on' : ''} onClick={() => setVariant(v)}>Variante {v.toUpperCase()}</button>)}</div>
        )}
        {tab !== 'ab' && (tab === 'contenido' ? def.fields : STYLE_FIELDS).map(f => (
          <div key={f.key} className={'field' + (f.type === 'toggle' ? ' inline' : '') + ((cur._off || []).includes(f.key) ? ' is-off' : '')}>
            <span>{f.label}{tab === 'contenido' && canHide(f) && <OffBtn off={(cur._off || []).includes(f.key)} label={f.label} onClick={() => onChange(['_off'], toggleIn(cur._off, f.key))} />}</span>
            {f.type === 'items' ? <ItemsField f={f} items={cur[f.key]} focus={focus?.key === f.key ? focus : null} onChange={v => onChange([f.key], v)} /> : <FieldInput f={f} value={cur[f.key]} onChange={v => onChange([f.key], v)} />}
          </div>
        ))}
        {tab === 'contenido' && s.type === 'custom-code' && <>
          <ScanReport scan={scanCode(cur)} compact />
          <p className="muted sm">Variables del tema: {CODE_VARS.join(', ')}. Corre aislado y sin JavaScript.</p>
        </>}
        {tab === 'contenido' && com && <div className="tip"><b>{com.name}</b> · por {com.author}<br />{com.status === 'aprobado' ? <span className="verified">✓ Verificado por {com.review?.by}</span> : `Estado: ${com.status}`}<br /><span className="muted sm">{com.description}</span></div>}
        {tab === 'estilo' && <p className="muted sm">Solo cambia esta sección. Los colores y letras de toda la tienda están en la tuerca (Configuración).</p>}
        {tab === 'ab' && <AbPanel s={s} variant={variant} setVariant={setVariant} setSection={setSection} />}
      </div>
      <div className="insp-f">
        <button className="btn" onClick={() => ops.dup(s.id)}><Copy size={15} />Duplicar</button>
        <button className="btn" onClick={() => ops.hide(s.id)}>{s.hidden ? <Eye size={15} /> : <EyeOff size={15} />}{s.hidden ? 'Mostrar' : 'Ocultar'}</button>
        <button className="btn danger" onClick={() => ops.del(s.id)}><Trash2 size={15} />Eliminar</button>
      </div>
    </div>
  );
}

function PageSettings({ page }) {
  const { mutate } = useStore();
  const set = (k, v) => mutate(st => { const p = st.pages.find(x => x.id === page.id); if (k === 'title' || k === 'slug') p[k] = v; else p.seo[k] = v; });
  return (
    <div className="insp">
      <div className="insp-h"><div><span className="muted sm">Página</span><h3>{page.title}</h3></div></div>
      <div className="insp-b">
        <label className="field"><span>Nombre</span><input className="input" value={page.title} onChange={e => set('title', e.target.value)} /></label>
        {page.kind !== 'inicio' && <label className="field"><span>Dirección (slug)</span><input className="input" value={page.slug} onChange={e => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} /></label>}
        <label className="field"><span>Título SEO</span><input className="input" value={page.seo?.title || ''} onChange={e => mutate(st => { st.pages.find(x => x.id === page.id).seo.title = e.target.value; })} /></label>
        <label className="field"><span>Descripción SEO</span><textarea className="input" rows={3} value={page.seo?.description || ''} onChange={e => set('description', e.target.value)} /></label>
        <div className="serp"><div className="serp-t">{page.seo?.title || page.title}</div><div className="serp-u">tutienda.com/{page.slug}</div><div className="serp-d">{page.seo?.description}</div></div>
        <div className="tip"><b>Consejo:</b> selecciona una sección en la vista previa para editarla, o haz clic directamente en un texto para cambiarlo.</div>
      </div>
    </div>
  );
}

function Versions({ page, restore }) {
  const all = [...(page.published ? [{ ...page.published, current: true }] : []), ...(page.versions || [])];
  return (
    <div className="pad stack">
      <h4>Historial de publicaciones</h4>
      {!all.length && <p className="muted sm">Aún no has publicado esta página.</p>}
      {all.map((v, i) => (
        <div key={i} className="ver"><div><b>{fmtDate(v.at)}</b><div className="muted sm">{v.sections.length} secciones {v.current && '· en vivo'}</div></div><button className="btn sm" onClick={() => restore(v)}>Restaurar</button></div>
      ))}
      <p className="muted sm">Se guardan las últimas 15 publicaciones. Restaurar carga la versión como borrador; nada cambia en vivo hasta que publiques.</p>
    </div>
  );
}
