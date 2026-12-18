// Ficha de producto → Metacampos (como en Shopify): valores por producto y definiciones de la tienda.
import React, { useState } from 'react';
import { Plus, Trash2, Settings2 } from 'lucide-react';
import { useStore } from '../store.jsx';
import { Card, Field, Btn, Toggle } from '../ui.jsx';
import { META_TYPES, DEFAULT_META, metaDefs, metaKey } from '../commerce/metafields.js';

export function MetaInput({ def, value, onChange, compact }) {
  const cls = 'input' + (compact ? ' be-in' : '');
  if (def.type === 'si_no') return <select className={cls} value={value ? 'si' : value === false ? 'no' : ''} onChange={e => onChange(e.target.value === '' ? '' : e.target.value === 'si')} aria-label={def.name}><option value="">—</option><option value="si">Sí</option><option value="no">No</option></select>;
  if (def.type === 'texto_largo' && !compact) return <textarea className={cls} rows={3} value={value || ''} onChange={e => onChange(e.target.value)} aria-label={def.name} />;
  const type = def.type === 'numero' ? 'number' : def.type === 'fecha' ? 'date' : def.type === 'url' ? 'url' : 'text';
  return <input className={cls} type={type} value={value ?? ''} onChange={e => onChange(type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)} aria-label={def.name} placeholder={def.type === 'url' ? 'https://' : ''} />;
}

export default function ProductMeta({ p, setP }) {
  const { state, mutate } = useStore();
  const defs = metaDefs(state);
  const [manage, setManage] = useState(false);
  const [nw, setNw] = useState({ name: '', type: 'texto', show: true });
  const setDefs = fn => mutate(st => { st.metafieldDefs = fn(structuredClone(st.metafieldDefs || DEFAULT_META)); });
  const set = (k, v) => { const meta = { ...(p.meta || {}) }; if (v === '' || v === null) delete meta[k]; else meta[k] = v; setP({ ...p, meta }); };
  const add = () => {
    const key = metaKey(nw.name); if (!key || defs.some(d => d.key === key)) return;
    setDefs(d => [...d, { key, name: nw.name.trim(), type: nw.type, show: nw.show }]); setNw({ name: '', type: 'texto', show: true });
  };
  return (
    <Card title="Metacampos" actions={<Btn icon={Settings2} onClick={() => setManage(!manage)}>{manage ? 'Listo' : 'Administrar campos'}</Btn>}>
      {!manage && <div className="meta-grid">
        {defs.map(d => (
          <Field key={d.key} label={d.name} hint={d.hint}>
            <MetaInput def={d} value={p.meta?.[d.key]} onChange={v => set(d.key, v)} />
          </Field>
        ))}
      </div>}
      {manage && <div className="stack">
        <p className="muted sm" style={{ margin: 0 }}>Los campos son de toda la tienda: salen en cada producto, en la tabla de productos y en «Editar en masa». «Mostrar en la tienda» los pone en la ficha del producto.</p>
        {defs.map((d, i) => (
          <div key={d.key} className="meta-def">
            <input className="input" value={d.name} onChange={e => setDefs(x => { x[i].name = e.target.value; return x; })} aria-label="Nombre del campo" />
            <select className="input" value={d.type} onChange={e => setDefs(x => { x[i].type = e.target.value; return x; })} aria-label="Tipo">{META_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <label className="row sm" title="Mostrar en la ficha del producto"><Toggle checked={!!d.show} onChange={v => setDefs(x => { x[i].show = v; return x; })} /> Mostrar en la tienda</label>
            <button className="icon-btn" title="Quitar campo" onClick={() => confirm(`¿Quitar el campo «${d.name}»? Los valores guardados no se borran.`) && setDefs(x => x.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
          </div>
        ))}
        <div className="meta-def">
          <input className="input" value={nw.name} onChange={e => setNw({ ...nw, name: e.target.value })} placeholder="Nuevo campo, ej. «Tela»" aria-label="Nombre del nuevo campo" onKeyDown={e => e.key === 'Enter' && add()} />
          <select className="input" value={nw.type} onChange={e => setNw({ ...nw, type: e.target.value })} aria-label="Tipo del nuevo campo">{META_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <label className="row sm"><Toggle checked={nw.show} onChange={v => setNw({ ...nw, show: v })} /> Mostrar en la tienda</label>
          <Btn icon={Plus} onClick={add} disabled={!metaKey(nw.name)}>Agregar</Btn>
        </div>
      </div>}
    </Card>
  );
}
