// Editar la página de producto y la de colección dentro del editor: bloques de la plantilla a la izquierda,
// y a la derecha los datos de ESTE producto (precio, inventario, oferta y demás metacampos).
import React, { useState } from 'react';
import { Plus, Copy, Trash2, Eye, EyeOff, GripVertical, ExternalLink, Heading, Star, Tag, SlidersHorizontal, AlignLeft, ShoppingCart, Table, PackageX, Truck, ShieldCheck, MessageCircle, Share2, List, Square, X, Filter, LayoutGrid, Settings2 } from 'lucide-react';
import { useStore } from '../store.jsx';
import { uid } from '../seed.js';
import { Toggle } from '../ui.jsx';
import ProductMeta, { MetaInput } from '../admin/ProductMeta.jsx';
import { metaDefs } from '../commerce/metafields.js';
import { PRODUCT_BLOCKS, BELOW_BLOCKS, LAYOUT, DEFAULT_TEMPLATE, PRESET_TEMPLATES, newBlock, templateFor } from '../storefront/productTemplates.js';
import { THEME_DEFAULTS, normalizeTheme } from '../theme/themes.js';
import { FieldInput, ItemsField } from './Editor.jsx';
import { norm } from './parts.jsx';

const BI = { title: Heading, eyebrow: Tag, rating: Star, price: Tag, options: SlidersHorizontal, tiers: Tag, description: AlignLeft, text: AlignLeft, buy: ShoppingCart, specs: Table, metas: Table, details: List, accordion: List, stock: PackageX, delivery: Truck, trust: ShieldCheck, whatsapp: MessageCircle, share: Share2, related: LayoutGrid, features: ShieldCheck, reviews: Star };
const DEFS = { blocks: PRODUCT_BLOCKS, below: BELOW_BLOCKS };
const ZONES = [['blocks', 'Información del producto'], ['below', 'Debajo del producto']];

export const findProduct = (state, slug) => state.products.find(p => p.slug === slug || p.slug === decodeURIComponent(slug || ''));
// Cambia la plantilla que usa este producto. Si la tienda aún no tiene plantillas, crea la predeterminada.
export function useTemplate(product, snap) {
  const { state, mutate } = useStore();
  const tpl = templateFor(state, product);
  const edit = (fn, key) => { snap(key); mutate(st => { if (!st.productTemplates?.length) st.productTemplates = [structuredClone(DEFAULT_TEMPLATE)]; const t = st.productTemplates.find(x => x.id === tpl.id); if (t) fn(t); }); };
  return { tpl, edit };
}

// ---------- Izquierda: bloques ----------
export function TemplateBlocks({ product, blk, setBlk, snap, q }) {
  const { tpl, edit } = useTemplate(product, snap);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const nq = norm(q).trim();
  const move = (zone, from, to) => { if (from === to) return; edit(t => { const [x] = t[zone].splice(from, 1); t[zone].splice(to > from ? to - 1 : to, 0, x); }); setBlk(null); };
  return ZONES.map(([zone, title]) => {
    const defs = DEFS[zone], list = tpl[zone] || [];
    const free = Object.keys(defs).filter(k => defs[k].fields || !list.some(x => x.type === k));
    return <div key={zone} className="tpl-zone"><h6>{title}</h6>
      {list.map((b, i) => {
        const d = defs[b.type]; if (!d || (nq && !norm(d.name).includes(nq))) return null;
        const id = zone + ':' + i, I = BI[b.type] || Square, off = b.on === false;
        return <div key={id} className={'sec-row' + (blk === id ? ' on' : '') + (off ? ' off' : '') + (over === id ? ' over' : '')} draggable={!nq}
          onDragStart={() => setDrag([zone, i])} onDragOver={e => { if (drag?.[0] !== zone) return; e.preventDefault(); setOver(id); }} onDragLeave={() => setOver(null)}
          onDrop={() => { if (drag?.[0] === zone) move(zone, drag[1], i); setDrag(null); setOver(null); }} onDragEnd={() => { setDrag(null); setOver(null); }} onClick={() => setBlk(id)}>
          <span className="sec-chev" /><span className="sec-lead"><I size={16} className="sec-ic" /><GripVertical size={16} className="grip" /></span>
          <button type="button" className="sec-name">{d.name}</button>
          <span className="sec-acts" onClick={e => e.stopPropagation()}>
            <button type="button" title="Quitar" aria-label="Quitar" onClick={() => { edit(t => { t[zone].splice(i, 1); }); setBlk(null); }}><Trash2 size={14} /></button>
            <button type="button" className={off ? 'keep' : ''} title={off ? 'Mostrar' : 'Ocultar'} aria-label={off ? 'Mostrar' : 'Ocultar'} onClick={() => edit(t => { t[zone][i].on = off; })}>{off ? <EyeOff size={14} /> : <Eye size={14} />}</button>
          </span>
        </div>;
      })}
      {!nq && free.length > 0 && <label className="add-sec add-blk" onDragOver={e => drag?.[0] === zone && e.preventDefault()} onDrop={() => { if (drag?.[0] === zone) move(zone, drag[1], list.length); setDrag(null); }}><Plus size={15} />Agregar bloque
        <select value="" aria-label={'Agregar bloque a ' + title} onChange={e => { const k = e.target.value; edit(t => { (t[zone] ||= []).push(newBlock(k)); }); setBlk(zone + ':' + list.length); }}><option value="">Agregar bloque</option>{free.map(k => <option key={k} value={k}>{defs[k].name}</option>)}</select></label>}
    </div>;
  });
}

const Head = ({ over, title, close }) => <div className="insp-h"><div><span className="muted sm">{over}</span><h3>{title}</h3></div>{close && <button className="icon-btn" title="Cerrar" aria-label="Cerrar" onClick={close}><X size={18} /></button>}</div>;
const Box = ({ title, open = true, children }) => <details className="insp-g" open={open}><summary>{title}</summary><div>{children}</div></details>;
const Num = ({ label, value, onChange }) => <label className="field"><span>{label}</span><input className="input" type="number" min="0" value={value ?? ''} onChange={e => onChange(e.target.value === '' ? null : Math.max(0, Number(e.target.value)))} /></label>;

// ---------- Derecha: datos del producto ----------
function useProductEdit(p, snap) {
  const { mutate } = useStore();
  return (fn, key) => { snap('prod' + key); mutate(st => { const x = st.products.find(y => y.id === p.id); if (x) fn(x); }); };
}
function Prices({ p, set }) {
  const vs = p.variants || [];
  if (!vs.length) return <><div className="two"><Num label="Precio" value={p.price} onChange={v => set(x => { x.price = v || 0; }, 'price')} /><Num label="Precio antes" value={p.compareAt} onChange={v => set(x => { x.compareAt = v; }, 'cmp')} /></div><p className="muted sm">Si «Precio antes» es mayor, sale tachado con la etiqueta de descuento.</p></>;
  return <><div className="var-t"><div><b>Opción</b><b>Precio</b><b>Antes</b></div>{vs.slice(0, 40).map((v, i) => { const n = Object.values(v.options || {}).join(' / '); return <div key={v.id}><span title={n}>{n}</span><input className="input" type="number" min="0" aria-label={'Precio de ' + n} value={v.price ?? ''} onChange={e => set(x => { x.variants[i].price = Number(e.target.value) || 0; }, 'vp' + i)} /><input className="input" type="number" min="0" aria-label={'Precio antes de ' + n} value={v.compareAt ?? ''} placeholder={p.compareAt || ''} onChange={e => set(x => { x.variants[i].compareAt = e.target.value === '' ? null : Number(e.target.value); }, 'vc' + i)} /></div>; })}</div>{vs.length > 40 && <p className="muted sm">Se muestran 40 de {vs.length}. El resto, en la ficha del producto.</p>}</>;
}
function Stock({ p, set }) {
  const vs = p.variants || [];
  const sum = x => { x.stock = x.variants.reduce((a, v) => a + (Number(v.stock) || 0), 0); };
  if (!vs.length) return <><Num label="Unidades disponibles" value={p.stock} onChange={v => set(x => { x.stock = v ?? 0; }, 'stock')} /><p className="muted sm">Con 0 unidades sale como agotado.</p></>;
  return <><div className="var-t two-c"><div><b>Opción</b><b>Unidades</b></div>{vs.slice(0, 40).map((v, i) => { const n = Object.values(v.options || {}).join(' / '); return <div key={v.id}><span title={n}>{n}</span><input className="input" type="number" min="0" aria-label={'Unidades de ' + n} value={v.stock ?? ''} onChange={e => set(x => { x.variants[i].stock = Math.max(0, Number(e.target.value) || 0); sum(x); }, 'vs' + i)} /></div>; })}</div><p className="muted sm">Una opción con 0 unidades sale como agotada.</p></>;
}
function Offer({ p, set, openLabels }) {
  const { state } = useStore();
  const setMeta = (k, v) => set(x => { const m = { ...(x.meta || {}) }; if (v === '' || v === null) delete m[k]; else m[k] = v; x.meta = m; }, 'm' + k);
  return <>{metaDefs(state).filter(d => ['oferta', 'oferta_hasta'].includes(d.key)).map(d => <label key={d.key} className="field"><span>{d.name}</span><MetaInput def={d} value={p.meta?.[d.key]} onChange={v => setMeta(d.key, v)} />{d.hint && <small className="muted">{d.hint}</small>}</label>)}<button type="button" className="linkish sm" onClick={openLabels}>Color, forma y lugar de las etiquetas</button></>;
}

export function ProductPanel({ product: p, blk, setBlk, snap, openLabels }) {
  const { state, mutate } = useStore();
  const { tpl, edit } = useTemplate(p, snap);
  const set = useProductEdit(p, snap);
  const [zone, i] = (blk || '').split(':');
  const b = blk && tpl[zone]?.[+i], d = b && DEFS[zone]?.[b.type];
  const link = <a className="link sm" href={'#/productos/' + p.id} target="_blank" rel="noreferrer">Abrir la ficha completa <ExternalLink size={12} /></a>;
  if (d) {
    const data = {
      title: <label className="field"><span>Título</span><input className="input" value={p.title} onChange={e => set(x => { x.title = e.target.value; }, 'title')} /></label>,
      price: <><Prices p={p} set={set} /><h5>Oferta</h5><Offer p={p} set={set} openLabels={openLabels} /></>,
      description: <label className="field"><span>Descripción</span><textarea className="input" rows={8} value={p.description || ''} onChange={e => set(x => { x.description = e.target.value; }, 'desc')} /></label>,
      stock: <><Stock p={p} set={set} /><button type="button" className="linkish sm" onClick={openLabels}>Cambiar el aviso de pocas unidades</button></>,
      buy: <><Stock p={p} set={set} /><button type="button" className="linkish sm" onClick={openLabels}>Texto y color de «Agotado»</button></>,
      options: <><Stock p={p} set={set} />{link}</>,
      metas: <ProductMeta p={p} setP={x => set(y => { y.meta = x.meta; }, 'meta')} />,
    }; data.details = <>{data.description}{data.metas}</>;
    return <div className="insp insp-tpl"><Head over={p.title} title={d.name} close={() => setBlk(null)} />
      <div className="insp-b">
        {d.fields && <Box title="Bloque (toda la plantilla)">{d.fields.map(f => <div key={f.key} className={'field' + (f.type === 'toggle' ? ' inline' : '')}><span>{f.label}</span>{f.type === 'items'
          ? <ItemsField f={{ ...f, blank: Object.fromEntries(f.sub.map(x => [x.key, ''])) }} items={b.settings?.[f.key] || []} onChange={v => edit(t => { (t[zone][i].settings ||= {})[f.key] = v; }, blk + f.key)} />
          : <FieldInput f={f} value={b.settings?.[f.key]} onChange={v => edit(t => { (t[zone][i].settings ||= {})[f.key] = v; }, blk + f.key)} />}</div>)}</Box>}
        {data[b.type] && <Box title="Datos de este producto">{data[b.type]}</Box>}
        {!d.fields && !data[b.type] && <p className="muted sm">Este bloque se llena solo con los datos del producto. Puedes moverlo u ocultarlo desde la lista. {link}</p>}
      </div></div>;
  }
  const list = state.productTemplates?.length ? state.productTemplates : [DEFAULT_TEMPLATE];
  const presets = PRESET_TEMPLATES.filter(x => x.id !== 'default' && !list.some(t => t.name.startsWith(x.name)));
  const useTpl = id => { snap(); mutate(st => { const x = st.products.find(y => y.id === p.id); if (id === 'default') delete x.template; else x.template = id; }); };
  const addTpl = base => { snap(); const id = uid('tp'); mutate(st => { if (!st.productTemplates?.length) st.productTemplates = [structuredClone(DEFAULT_TEMPLATE)]; st.productTemplates.push({ ...structuredClone(base), id, name: list.some(t => t.name === base.name) ? base.name + ' (copia)' : base.name }); st.products.find(y => y.id === p.id).template = id; }); };
  const uses = state.products.filter(x => (x.template || 'default') === tpl.id).length;
  return <div className="insp insp-tpl"><Head over="Producto" title={p.title} />
    <div className="insp-b">
      <Box title="Precio"><Prices p={p} set={set} /></Box>
      <Box title="Oferta"><Offer p={p} set={set} openLabels={openLabels} /></Box>
      <Box title="Inventario y agotado"><Stock p={p} set={set} /><button type="button" className="linkish sm" onClick={openLabels}>Texto y color de «Agotado»</button></Box>
      <Box title="Metacampos"><ProductMeta p={p} setP={x => set(y => { y.meta = x.meta; }, 'meta')} /></Box>
      <Box title="Plantilla" open={false}>
        <label className="field"><span>Este producto usa</span><select className="input" value={tpl.id} onChange={e => useTpl(e.target.value)}>{list.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <p className="muted sm">{uses === 1 ? 'La usa 1 producto.' : `La usan ${uses} productos: un cambio en sus bloques se ve en todos.`}</p>
        <button type="button" className="btn sm" onClick={() => addTpl(tpl)}><Copy size={14} />Copia solo para este producto</button>
        {presets.length > 0 && <label className="field"><span>Probar una plantilla lista</span><select className="input" value="" onChange={e => addTpl(PRESET_TEMPLATES.find(x => x.id === e.target.value))}><option value="">Elegir…</option>{presets.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
        <label className="field"><span>Galería</span><select className="input" value={tpl.gallery} onChange={e => edit(t => { t.gallery = e.target.value; })}>{LAYOUT.gallery.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="field"><span>Fotos</span><select className="input" value={tpl.thumbs} onChange={e => edit(t => { t.thumbs = e.target.value; })}>{LAYOUT.thumbs.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <div className="field inline"><span>La información acompaña al bajar</span><Toggle label="La información acompaña al bajar" checked={!!tpl.sticky} onChange={v => edit(t => { t.sticky = v; })} /></div>
        <div className="field inline"><span>Barra «Agregar» fija en el celular</span><Toggle label="Barra Agregar fija en el celular" checked={!!tpl.mobileBar} onChange={v => edit(t => { t.mobileBar = v; })} /></div>
      </Box>
      {link}
    </div></div>;
}

// ---------- Colección y buscador ----------
export const COL_PARTS = [['col:cab', 'Título y portada', Heading], ['col:filtros', 'Filtros y orden', Filter], ['col:cuadricula', 'Cuadrícula de productos', LayoutGrid]];
export function CollectionBlocks({ blk, setBlk }) {
  return COL_PARTS.map(([id, l, I]) => <div key={id} className={'sec-row' + (blk === id ? ' on' : '')} onClick={() => setBlk(id)}><span className="sec-chev" /><span className="sec-lead fixed"><I size={16} className="sec-ic" /></span><button type="button" className="sec-name">{l}</button></div>);
}
export function CollectionPanel({ id, search, blk, setBlk, snap, openLabels }) {
  const { state, mutate } = useStore();
  const c = state.collections.find(x => x.id === id);
  const t = { ...THEME_DEFAULTS, ...state.theme };
  const set = (k, v) => { snap('col' + k); mutate(st => { st.theme = { ...normalizeTheme(st.theme), [k]: v }; }); };
  const setC = (k, v) => mutate(st => { st.collections.find(x => x.id === id)[k] = v; });
  const Tog = (k, l) => <div className="field inline"><span>{l}</span><Toggle label={l} checked={!!t[k]} onChange={v => set(k, v)} /></div>;
  const Sel = (k, l, o) => <label className="field"><span>{l}</span><select className="input" value={t[k]} onChange={e => set(k, Number(e.target.value))}>{o.map(n => <option key={n}>{n}</option>)}</select></label>;
  const G = {
    'col:cab': <>{c && <><label className="field"><span>Título</span><input className="input" value={c.title} onChange={e => setC('title', e.target.value)} /></label><label className="field"><span>Descripción</span><textarea className="input" rows={3} value={c.description || ''} onChange={e => setC('description', e.target.value)} /></label></>}{Tog('colDesc', 'Mostrar la descripción')}{Tog('colBanner', 'Mostrar la foto como portada')}{c && t.colBanner && <div className="field"><span>Foto de la colección</span><FieldInput f={{ type: 'image' }} value={c.image} onChange={v => setC('image', v)} /></div>}</>,
    'col:filtros': <>{Tog('colSearch', 'Buscador')}{Tog('colFilters', 'Filtros (disponibilidad, precio, marca…)')}{Tog('colSort', 'Menú para ordenar')}</>,
    'col:cuadricula': <>{Sel('colCols', 'Columnas en computador', [2, 3, 4, 5, 6])}{Sel('colMobile', 'Columnas en celular', [1, 2])}{Sel('colPer', 'Productos antes de «Ver más»', [12, 16, 24, 36, 48])}<button type="button" className="linkish sm" onClick={openLabels}>Etiquetas de oferta y agotado</button></>,
  };
  const only = G[blk] ? COL_PARTS.filter(x => x[0] === blk) : COL_PARTS;
  return <div className="insp insp-tpl"><Head over={search ? 'Buscador' : 'Colección'} title={G[blk] ? only[0][1] : c?.title || (search ? 'Buscar' : 'Todos los productos')} close={G[blk] ? () => setBlk(null) : null} />
    <div className="insp-b">{only.map(([k, l]) => <Box key={k} title={l}>{G[k]}</Box>)}
      <p className="muted sm">La distribución vale para todas las colecciones. {c && <a className="link" href={'#/productos/colecciones/' + c.id} target="_blank" rel="noreferrer">Elegir los productos de esta <ExternalLink size={12} /></a>}</p>
    </div></div>;
}
export const GenericPanel = ({ title }) => <div className="insp"><Head over="Página de la tienda" title={title} /><div className="insp-b"><p className="muted sm">Esta página se arma sola con los datos de la tienda. Puedes cambiar aquí el encabezado, el pie y, en <Settings2 size={13} /> Configuración, los colores y letras.</p></div></div>;
