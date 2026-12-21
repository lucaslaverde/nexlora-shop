// Tienda online → Plantillas de producto: armar la página de producto con bloques (activar, ordenar,
// configurar), elegir cómo se ve la galería y qué va debajo, con vista previa en vivo sobre un producto real.
import React, { useMemo, useState } from 'react';
import { Plus, Copy, Trash2, ChevronUp, ChevronDown, Eye, EyeOff, Monitor, Smartphone, Star } from 'lucide-react';
import { useStore } from '../store.jsx';
import { uid } from '../seed.js';
import { Card, Btn, Badge, Toggle } from '../ui.jsx';
import { ShopCtx, themeVars, themeAttrs } from '../sections/registry.jsx';
import { ProductPage } from '../storefront/Storefront.jsx';
import { PRODUCT_BLOCKS, BELOW_BLOCKS, LAYOUT, PRESET_TEMPLATES, DEFAULT_TEMPLATE, newBlock } from '../storefront/productTemplates.js';
import { FieldInput, ItemsField } from '../editor/Editor.jsx';

const fakeShop = { add: () => {}, count: 0, open: () => {}, qtyOf: () => 0 };
const ensure = st => { if (!st.productTemplates?.length) st.productTemplates = [structuredClone(DEFAULT_TEMPLATE)]; return st.productTemplates; };

function BlockList({ title, list, defs, onChange }) {
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState('');
  const mv = (i, d) => { const n = [...list]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const free = Object.keys(defs).filter(k => defs[k].fields || !list.some(x => x.type === k));
  return (
    <div className="ptb">
      <h4>{title}</h4>
      {list.map((b, i) => {
        const d = defs[b.type]; if (!d) return null;
        return (
          <div key={b.type + i} className={'ptb-row' + (b.on === false ? ' off' : '')}>
            <div className="ptb-h">
              <button className="ptb-name" onClick={() => setOpen(open === i ? null : i)} disabled={!d.fields}>{d.name}{d.fields && <small>{open === i ? 'cerrar' : 'editar'}</small>}</button>
              <button className="icon-btn" title="Subir" onClick={() => mv(i, -1)}><ChevronUp size={15} /></button>
              <button className="icon-btn" title="Bajar" onClick={() => mv(i, 1)}><ChevronDown size={15} /></button>
              <button className="icon-btn" title={b.on === false ? 'Mostrar' : 'Ocultar'} onClick={() => onChange(list.map((x, j) => (j === i ? { ...x, on: x.on === false } : x)))}>{b.on === false ? <EyeOff size={15} /> : <Eye size={15} />}</button>
              <button className="icon-btn" title="Quitar" onClick={() => onChange(list.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
            </div>
            {open === i && d.fields && <div className="ptb-b">{d.fields.map(f => (
              <label key={f.key} className="field"><span>{f.label}</span>
                {f.type === 'items'
                  ? <ItemsField f={{ ...f, blank: Object.fromEntries(f.sub.map(x => [x.key, ''])) }} items={b.settings[f.key] || []} onChange={v => onChange(list.map((x, j) => (j === i ? { ...x, settings: { ...x.settings, [f.key]: v } } : x)))} />
                  : <FieldInput f={f} value={b.settings[f.key]} onChange={v => onChange(list.map((x, j) => (j === i ? { ...x, settings: { ...x.settings, [f.key]: v } } : x)))} />}
              </label>
            ))}</div>}
          </div>
        );
      })}
      {!!free.length && <div className="row" style={{ gap: 6 }}>
        <select className="input" value={adding} onChange={e => setAdding(e.target.value)} aria-label={'Agregar a ' + title}><option value="">Agregar bloque…</option>{free.map(k => <option key={k} value={k}>{defs[k].name}</option>)}</select>
        <Btn icon={Plus} disabled={!adding} onClick={() => { onChange([...list, newBlock(adding)]); setAdding(''); }}>Agregar</Btn>
      </div>}
    </div>
  );
}

export default function ProductTemplates() {
  const { state, mutate } = useStore();
  const list = state.productTemplates?.length ? state.productTemplates : [DEFAULT_TEMPLATE];
  const [id, setId] = useState(list[0].id);
  const tpl = list.find(t => t.id === id) || list[0];
  const prods = state.products.filter(p => p.status === 'activo');
  const [pid, setPid] = useState(() => (prods.find(p => p.variants?.length) || prods[0])?.id);
  const [device, setDevice] = useState('desktop');
  const edit = fn => mutate(st => { const l = ensure(st); const t = l.find(x => x.id === tpl.id); if (t) fn(t); });
  const uses = useMemo(() => state.products.filter(p => (p.template || 'default') === tpl.id).length, [state.products, tpl.id]);
  const add = base => {
    const nid = uid('tp');
    mutate(st => { ensure(st).push({ ...structuredClone(base), id: nid, name: base.id === 'default' || list.some(x => x.name === base.name) ? base.name + ' (copia)' : base.name }); });
    setId(nid);
  };
  const missing = PRESET_TEMPLATES.filter(p => p.id !== 'default' && !list.some(t => t.name.startsWith(p.name)));
  const t = state.theme;
  return (
    <div className="pt-wrap">
      <Card>
        <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {list.map(x => <button key={x.id} className={'chip' + (x.id === tpl.id ? ' on' : '')} onClick={() => setId(x.id)}>{x.id === 'default' && <Star size={12} />} {x.name}</button>)}
          </div>
          <div className="row" style={{ gap: 6 }}>
            <Btn icon={Copy} onClick={() => add(tpl)}>Duplicar</Btn>
            {missing.length > 0 && <select className="input" style={{ width: 210 }} value="" onChange={e => e.target.value && add(PRESET_TEMPLATES.find(p => p.id === e.target.value))} aria-label="Agregar plantilla lista"><option value="">+ Plantilla lista…</option>{missing.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
          </div>
        </div>
      </Card>
      <div className="pt-grid">
        <div className="stack">
          <Card title="Plantilla">
            <label className="field"><span>Nombre</span><input className="input" value={tpl.name} disabled={tpl.id === 'default'} onChange={e => edit(x => { x.name = e.target.value; })} /></label>
            <p className="muted sm">{tpl.id === 'default' ? 'La usan todos los productos que no tengan otra.' : `La usan ${uses} producto${uses === 1 ? '' : 's'}. Asígnala desde cada producto (campo «Plantilla»).`}</p>
            <label className="field"><span>Galería</span><select className="input" value={tpl.gallery} onChange={e => edit(x => { x.gallery = e.target.value; })}>{LAYOUT.gallery.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="field"><span>Fotos</span><select className="input" value={tpl.thumbs} onChange={e => edit(x => { x.thumbs = e.target.value; })}>{LAYOUT.thumbs.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <div className="row between"><span>La información acompaña al bajar</span><Toggle checked={!!tpl.sticky} onChange={v => edit(x => { x.sticky = v; })} /></div>
            <div className="row between"><span>Barra «Agregar» fija en el celular</span><Toggle checked={!!tpl.mobileBar} onChange={v => edit(x => { x.mobileBar = v; })} /></div>
            {tpl.id !== 'default' && <Btn icon={Trash2} onClick={() => { if (!confirm(`¿Eliminar «${tpl.name}»? Sus productos vuelven a la predeterminada.`)) return; mutate(st => { st.productTemplates = ensure(st).filter(x => x.id !== tpl.id); st.products.forEach(p => { if (p.template === tpl.id) delete p.template; }); }); setId('default'); }}>Eliminar plantilla</Btn>}
          </Card>
          <Card><BlockList title="Columna de compra" list={tpl.blocks} defs={PRODUCT_BLOCKS} onChange={v => edit(x => { x.blocks = v; })} /></Card>
          <Card><BlockList title="Debajo del producto" list={tpl.below} defs={BELOW_BLOCKS} onChange={v => edit(x => { x.below = v; })} /></Card>
        </div>
        <Card title="Vista previa" actions={<div className="row" style={{ gap: 6 }}>
          <select className="input" style={{ width: 220 }} value={pid || ''} onChange={e => setPid(e.target.value)} aria-label="Producto de ejemplo">{prods.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
          <div className="ios-seg"><button className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')} aria-label="Escritorio"><Monitor size={15} /></button><button className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')} aria-label="Celular"><Smartphone size={15} /></button></div>
        </div>}>
          <div className={'pt-stage ' + device} inert="">
            <ShopCtx.Provider value={fakeShop}>
              <div className={'sf' + (t.glass ? ' sf-glass' : '')} style={themeVars(t)} {...themeAttrs(t)}>
                <div className="sf-wrap">{pid ? <ProductPage key={pid + tpl.id} productId={pid} add={() => {}} template={tpl} /> : <p className="muted">Agrega un producto para ver la vista previa.</p>}</div>
              </div>
            </ShopCtx.Provider>
          </div>
          {uses > 0 && <p className="muted sm" style={{ marginTop: 8 }}><Badge tone="blue">En vivo</Badge> Los cambios llegan a la tienda al guardar (con servidor, al instante).</p>}
        </Card>
      </div>
    </div>
  );
}
