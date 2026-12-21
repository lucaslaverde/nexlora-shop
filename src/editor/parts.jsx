// Piezas del editor: selector de página, lista de secciones por grupos y biblioteca de secciones con vista previa.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, GripVertical, EyeOff, Eye, Copy, Trash2, ChevronDown, ChevronRight, X, Search, Sparkles, House, ShoppingBag, LayoutGrid, FileText, Newspaper, User, Megaphone, PanelTop, PanelBottom, Image, Images, Play, BadgeCheck, CircleHelp, Quote, Mail, Code, Type, ShieldCheck, LayoutTemplate, Timer, Heart, Truck, MessageCircle } from 'lucide-react';
import { useStore } from '../store.jsx';
import { SECTIONS, RenderSection, ShopCtx, EditCtx, themeVars, themeAttrs } from '../sections/registry.jsx';
import { scanCode, CodeFrame } from '../community/code.jsx';
import { newSection } from '../admin/OnlineStore.jsx';

export const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const HEAD_TYPES = ['announcement', 'header'];
export const isChrome = s => HEAD_TYPES.includes(s.type) || s.type === 'footer';

const ICONS = { announcement: Megaphone, header: PanelTop, footer: PanelBottom, hero: Image, gallery: Images, video: Play, logos: BadgeCheck, faq: CircleHelp, testimonials: Quote, newsletter: Mail, 'custom-code': Code, countdown: Timer, featured: ShoppingBag, 'collection-tiles': LayoutGrid };
const CAT_ICONS = { Productos: ShoppingBag, Marketing: Megaphone, Contenido: Type, Confianza: ShieldCheck, Encabezado: PanelTop, Pie: PanelBottom };
export function SecIcon({ type, size = 16 }) { const I = ICONS[type] || CAT_ICONS[SECTIONS[type]?.cat] || LayoutTemplate; return <I size={size} className="sec-ic" aria-hidden="true" />; }

// ---------- Selector de página: toda la tienda, como en Shopify ----------
export function PagePicker({ label, sub, go, onNew }) {
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = e => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const groups = [
    ['Páginas', state.pages.map(p => [p.kind === 'inicio' ? House : FileText, p.title, p.kind === 'inicio' ? '' : '/p/' + p.slug])],
    ['Productos', state.products.filter(p => p.status === 'activo').map(p => [ShoppingBag, p.title, '/producto/' + p.slug, p.image])],
    ['Colecciones', [[LayoutGrid, 'Todos los productos', '/coleccion/todo'], ...state.collections.map(c => [LayoutGrid, c.title, '/coleccion/' + c.id])]],
    ['Otras páginas', [[Search, 'Buscador', '/buscar'], [User, 'Cuenta del cliente', '/cuenta'], [Heart, 'Favoritos', '/favoritos'], [Newspaper, 'Blog', '/blog'], [Truck, 'Rastrear pedido', '/pedido'], [MessageCircle, 'PQR', '/pqr']]],
  ];
  const nq = norm(q).trim();
  const pick = path => { setOpen(false); setQ(''); go(path); };
  const shown = groups.map(([g, l]) => { const hit = l.filter(x => !nq || norm(g + ' ' + x[1]).includes(nq)); return [g, hit.slice(0, nq ? 12 : 6), hit.length]; }).filter(g => g[1].length);
  return (
    <div className="ed-picker" ref={box}>
      <button type="button" className="ed-picker-btn" onClick={() => setOpen(!open)} aria-expanded={open} title="Ir a otra página de la tienda"><b>{label}</b>{sub && <span>{sub}</span>}<ChevronDown size={15} /></button>
      {open && <div className="ed-pop" role="dialog" aria-label="Páginas de la tienda">
        <div className="ed-pop-s"><Search size={15} /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar página, producto o colección" aria-label="Buscar en la tienda" /></div>
        <div className="ed-pop-l">
          {shown.map(([g, l, n]) => <div key={g}><h5>{g}</h5>{l.map(([I, t, path, img]) => <button type="button" key={path + t} onClick={() => pick(path)}>{img ? <img src={img} alt="" loading="lazy" /> : <I size={16} />}<span>{t}</span></button>)}{n > l.length && <p>{n - l.length} más: escribe para buscar</p>}</div>)}
          {!shown.length && <p>Nada con «{q}».</p>}
        </div>
        <button type="button" className="ed-pop-new" onClick={() => { setOpen(false); onNew(); }}><Plus size={15} />Nueva página</button>
      </div>}
    </div>
  );
}

// ---------- Lista de secciones ----------
export const blockField = s => SECTIONS[s.type]?.fields?.find(f => f.type === 'items');
export const blockName = (f, it, i) => String(it?.[f.sub[0].key] || it?.title || it?.text || '').slice(0, 30) || `${f.label.replace(/s$/, '')} ${i + 1}`;
export function OffBtn({ off, onClick, label }) {
  const t = (off ? 'Mostrar ' : 'Esconder ') + (label || '');
  return <button type="button" className={'off-btn' + (off ? ' is-off' : '')} title={t} aria-label={t} onClick={e => { e.preventDefault(); e.stopPropagation(); onClick(); }}>{off ? <EyeOff size={14} /> : <Eye size={14} />}</button>;
}
// Raya con «+» que aparece al pasar el mouse entre dos filas o dos secciones.
export const Gap = ({ onClick, className = 'sec-gap', label = 'Agregar sección aquí' }) => <div className={className} onClick={e => { e.stopPropagation(); onClick(); }}><button type="button" title={label} aria-label={label}><Plus size={14} /></button></div>;

// `middle`: en productos y colecciones el grupo del centro son los bloques de la plantilla, no secciones.
export function SectionList({ q = '', sections, sel, onSelect, ops, onAdd, onSet, onItem, middle, tplName }) {
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [open, setOpen] = useState({});
  let h = 0; while (h < sections.length && HEAD_TYPES.includes(sections[h].type)) h++;
  let f = sections.length; while (f > h && sections[f - 1].type === 'footer') f--;
  const nq = norm(q).trim();
  const hay = x => norm(x).includes(nq);
  const match = s => { if (!nq) return true; const bf = blockField(s); return hay(SECTIONS[s.type]?.name || s.type) || hay(s.settings?.title) || (bf && (s.settings[bf.key] || []).some((it, j) => hay(blockName(bf, it, j)))); };
  const drop = i => { if (drag != null) ops.moveTo(drag, i); setDrag(null); setOver(null); };
  const row = (s, i) => {
    if (!match(s)) return null;
    const bf = blockField(s), items = bf ? s.settings[bf.key] || [] : [], isOpen = open[s.id] || (nq && items.some((it, j) => hay(blockName(bf, it, j))));
    const sub = s.settings?.title || (s.type === 'announcement' ? s.settings?.text : '');
    return <React.Fragment key={s.id}>
      <div className={'sec-row' + (sel === s.id ? ' on' : '') + (s.hidden ? ' off' : '') + (over === i ? ' over' : '')}
        draggable={!nq} onDragStart={() => setDrag(i)} onDragOver={e => { e.preventDefault(); setOver(i); }} onDragLeave={() => setOver(null)} onDrop={() => drop(i)} onDragEnd={() => { setDrag(null); setOver(null); }}
        onClick={() => onSelect(s.id)}>
        {bf ? <button type="button" className="sec-chev" aria-expanded={!!isOpen} title={isOpen ? 'Cerrar bloques' : 'Ver bloques'} onClick={e => { e.stopPropagation(); setOpen({ ...open, [s.id]: !open[s.id] }); }}>{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button> : <span className="sec-chev" />}
        <span className="sec-lead"><SecIcon type={s.type} /><GripVertical size={16} className="grip" /></span>
        <button type="button" className="sec-name" title={SECTIONS[s.type]?.name}>{SECTIONS[s.type]?.name || s.type}{sub && <small>{String(sub).slice(0, 60)}</small>}</button>
        <span className="sec-acts" onClick={e => e.stopPropagation()}>
          <button type="button" onClick={() => ops.dup(s.id)} title="Duplicar" aria-label="Duplicar"><Copy size={14} /></button>
          <button type="button" onClick={() => ops.del(s.id)} title="Eliminar" aria-label="Eliminar"><Trash2 size={14} /></button>
          <button type="button" className={s.hidden ? 'keep' : ''} onClick={() => ops.hide(s.id)} title={s.hidden ? 'Mostrar' : 'Ocultar'} aria-label={s.hidden ? 'Mostrar' : 'Ocultar'}>{s.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
        </span>
      </div>
      {bf && isOpen && <div className="sec-blocks">
        {items.map((it, j) => (
          <div key={j} className={'blk-row' + (it?.hidden ? ' off' : '')} onClick={() => onItem(s.id, bf.key, j)}>
            {it?.image ? <img src={it.image} alt="" /> : <span className="blk-dot" />}
            <span className="sec-name">{blockName(bf, it, j)}</span>
            <OffBtn off={it?.hidden} label="bloque" onClick={() => onSet(s.id, bf.key, items.map((x, k) => k === j ? { ...x, hidden: !x.hidden } : x))} />
          </div>
        ))}
        <button type="button" className="blk-add" onClick={() => { onSet(s.id, bf.key, [...items, structuredClone(bf.blank)]); onItem(s.id, bf.key, items.length); }}><Plus size={14} />Agregar bloque</button>
      </div>}
    </React.Fragment>;
  };
  const group = (title, a, b, zone) => <div className="sec-grp" key={title}>
    <h5>{title}</h5>
    {sections.slice(a, b).map((s, k) => <React.Fragment key={s.id}>{!nq && k > 0 && <Gap onClick={() => onAdd(a + k, zone)} />}{row(s, a + k)}</React.Fragment>)}
    {!nq && <button type="button" className="add-sec" onClick={() => onAdd(b, zone)} onDragOver={e => e.preventDefault()} onDrop={() => drop(b)}><Plus size={15} />Agregar sección</button>}
  </div>;
  return (
    <div className="sec-list">
      {nq && !middle && !sections.some(match) && <p className="muted sm pad">No hay secciones ni bloques con «{q}». <button className="linkish" onClick={() => onAdd(f)}>Agregar una sección</button></p>}
      {group('Encabezado', 0, h, 'Encabezado')}
      {middle ? <div className="sec-grp"><h5>{tplName || 'Plantilla'}</h5>{middle}</div> : group('Plantilla', h, f)}
      {group('Pie de página', f, sections.length, 'Pie')}
    </div>
  );
}

// ---------- Agregar sección: lista a la izquierda, vista previa real a la derecha ----------
const fakeShop = { add: () => {}, count: 0, open: () => {} };
function SectionPreview({ type }) {
  const { state } = useStore();
  const s = useMemo(() => newSection(type), [type]);
  return <div className="add-prev-stage" inert=""><EditCtx.Provider value={{ editing: false, onEdit: () => {} }}><ShopCtx.Provider value={fakeShop}>
    <div className={'sf' + (state.theme.glass ? ' sf-glass' : '')} style={{ ...themeVars(state.theme), width: 1350, zoom: 0.4 }} {...themeAttrs(state.theme)}><RenderSection section={s} /></div>
  </ShopCtx.Provider></EditCtx.Provider></div>;
}
// `only`: en los grupos de encabezado y pie solo se ofrecen las secciones que van ahí.
export function AddSection({ onPick, close, only }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [hover, setHover] = useState('');
  const nq = norm(q).trim();
  const entries = Object.entries(SECTIONS).filter(([, d]) => !d.hidden && (only ? d.cat === only : !['Encabezado', 'Pie'].includes(d.cat)) && (!nq || norm(d.name + ' ' + d.cat).includes(nq)));
  const cats = [...new Set(entries.map(([, d]) => d.cat))];
  const verified = only ? [] : (state.community || []).filter(c => c.status === 'aprobado' && scanCode(c).ok && (!nq || norm(c.name).includes(nq)));
  const code = verified.find(c => 'c:' + c.id === hover);
  const type = entries.some(([k]) => k === hover) ? hover : entries[0]?.[0];
  return (
    <div className="modal-bg" onClick={close}>
      <div className="modal add-modal" role="dialog" aria-label="Agregar sección" onClick={e => e.stopPropagation()}>
        <div className="add-list">
          <div className="add-search"><Search size={16} /><input autoFocus placeholder="Buscar secciones" aria-label="Buscar secciones" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && type) onPick(type); if (e.key === 'Escape') close(); }} /><button type="button" className="icon-btn" title="Cerrar" aria-label="Cerrar" onClick={close}><X size={18} /></button></div>
          <div className="add-scroll">
            {cats.map(c => <div key={c}><h5>{c}</h5>{entries.filter(([, d]) => d.cat === c).map(([k, d]) => <button type="button" key={k} className={type === k && !code ? 'on' : ''} onMouseEnter={() => setHover(k)} onFocus={() => setHover(k)} onClick={() => onPick(k)}><SecIcon type={k} /><span>{d.name}</span></button>)}</div>)}
            {verified.length > 0 && <div><h5>Comunidad (verificadas)</h5>{verified.map(c => <button type="button" key={c.id} className={code?.id === c.id ? 'on' : ''} onMouseEnter={() => setHover('c:' + c.id)} onFocus={() => setHover('c:' + c.id)} onClick={() => onPick('community', { codeId: c.id, height: c.height })}><BadgeCheck size={16} className="sec-ic" /><span>{c.name}</span></button>)}</div>}
            {!entries.length && !verified.length && <p className="muted sm pad">Nada con «{q}».</p>}
          </div>
        </div>
        <div className="add-prev"><b>{code ? code.name : SECTIONS[type]?.name || ''}</b>
          {code ? <CodeFrame code={code} theme={state.theme} height={320} fixed /> : type && <SectionPreview key={type} type={type} />}
          <p className="muted sm"><Sparkles size={13} /> Así se ve con los colores y letras de tu tienda. Clic para agregarla.</p>
        </div>
      </div>
    </div>
  );
}
