// Editor masivo tipo hoja de cálculo (como el de Shopify): productos y variantes en filas,
// columnas a elección, flechas/Enter para moverse, cambios marcados y un solo «Guardar».
import React, { useMemo, useState } from 'react';
import { Save, Columns3, Percent, Undo2 } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { hasVariants, totalStock, variantLabel } from '../commerce/pricing.js';
import { Card, PageHead, Btn } from '../ui.jsx';
import { metaDefs } from '../commerce/metafields.js';

const COLS = [
  { key: 'title', label: 'Título', w: 240, product: true },
  { key: 'status', label: 'Estado', w: 120, product: true, type: 'select', options: [['activo', 'Activo'], ['borrador', 'Borrador'], ['archivado', 'Archivado']] },
  { key: 'price', label: 'Precio', w: 110, num: true, variant: true },
  { key: 'compareAt', label: 'Precio antes', w: 110, num: true, variant: true },
  { key: 'cost', label: 'Costo', w: 100, num: true, variant: true },
  { key: 'stock', label: 'Inventario', w: 95, num: true, variant: true },
  { key: 'sku', label: 'SKU', w: 130, variant: true },
  { key: 'type', label: 'Tipo', w: 130, product: true },
  { key: 'vendor', label: 'Marca', w: 110, product: true },
  { key: 'supplierId', label: 'Proveedor', w: 160, product: true, type: 'supplier' },
  { key: 'collection', label: 'Colección', w: 140, product: true, type: 'collection' },
  { key: 'tags', label: 'Etiquetas', w: 200, product: true },
  { key: 'weight', label: 'Peso (kg)', w: 100, num: true, product: true },
  { key: 'description', label: 'Descripción', w: 320, product: true },
  { key: 'seoTitle', label: 'Título SEO', w: 240, product: true },
  { key: 'seoDesc', label: 'Descripción SEO', w: 300, product: true },
];
const DEFAULT = ['title', 'status', 'price', 'compareAt', 'cost', 'stock', 'sku'];

export default function BulkEditor() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const ids = (new URLSearchParams(location.hash.split('?')[1] || '').get('ids') || '').split(',').filter(Boolean);
  const prods = state.products.filter(p => !ids.length || ids.includes(p.id));
  const [draft, setDraft] = useState({}); // "pid" o "pid|vid" → { campo: valor }
  const [cols, setCols] = useState(() => { try { return JSON.parse(localStorage.getItem('nx-bulk-cols')) || DEFAULT; } catch { return DEFAULT; } });
  const [pickCols, setPickCols] = useState(false);
  const [pct, setPct] = useState('');
  const [done, setDone] = useState('');
  const ALL = [...COLS, ...metaDefs(state).map(d => ({ key: 'meta.' + d.key, label: d.name, w: d.type === 'texto_largo' ? 260 : 150, product: true, meta: d, num: d.type === 'numero', type: d.type === 'si_no' ? 'select' : d.type === 'fecha' ? 'date' : undefined, options: d.type === 'si_no' ? [['', '—'], ['si', 'Sí'], ['no', 'No']] : undefined }))];
  const shown = ALL.filter(c => cols.includes(c.key));
  const saveCols = n => { setCols(n); localStorage.setItem('nx-bulk-cols', JSON.stringify(n)); };
  const rows = useMemo(() => prods.flatMap(p => hasVariants(p) ? [{ p, v: null, parent: true }, ...p.variants.map(v => ({ p, v }))] : [{ p, v: null }]), [prods]);
  const key = r => r.v ? r.p.id + '|' + r.v.id : r.p.id;
  const editable = (r, c) => (r.v ? c.variant : r.parent ? c.product : (c.product || c.variant));
  const orig = (r, c) => { const o = r.v || r.p; if (c.meta) { const x = r.p.meta?.[c.meta.key]; return c.meta.type === 'si_no' ? (x === true ? 'si' : x === false ? 'no' : '') : x ?? ''; } if (c.key === 'tags') return (o.tags || []).join(', '); if (c.key === 'stock' && r.parent) return totalStock(r.p); return o[c.key] ?? ''; };
  const val = (r, c) => { const d = draft[key(r)]; return d && c.key in d ? d[c.key] : orig(r, c); };
  const setVal = (r, c, x) => { setDone(''); setDraft(d => { const k = key(r); const n = { ...(d[k] || {}), [c.key]: x }; if (String(x) === String(orig(r, c))) delete n[c.key]; const out = { ...d, [k]: n }; if (!Object.keys(n).length) delete out[k]; return out; }); };
  const changed = Object.values(draft).reduce((a, d) => a + Object.keys(d).length, 0);
  const save = () => {
    mutate(st => {
      for (const [k, d] of Object.entries(draft)) {
        const [pid, vid] = k.split('|');
        const p = st.products.find(x => x.id === pid); if (!p) continue;
        const o = vid ? p.variants.find(x => x.id === vid) : p; if (!o) continue;
        for (const [f, x] of Object.entries(d)) {
          if (f.startsWith('meta.')) {
            const k = f.slice(5), def = metaDefs(st).find(z => z.key === k); o.meta = { ...(o.meta || {}) };
            const y = def?.type === 'si_no' ? (x === 'si' ? true : x === 'no' ? false : '') : def?.type === 'numero' && x !== '' ? Number(x) : x;
            if (y === '' || y === null) delete o.meta[k]; else o.meta[k] = y;
          }
          else if (f === 'weight') o.weight = x === '' ? null : Number(x) || 0;
          else if (f === 'tags') o.tags = String(x).split(',').map(t => t.trim()).filter(Boolean);
          else if (['price', 'cost', 'stock'].includes(f)) o[f] = Math.max(0, Number(x) || 0);
          else if (f === 'compareAt') o[f] = x === '' || x === null ? null : Number(x) || null;
          else if (f === 'supplierId') o[f] = x || undefined;
          else o[f] = x;
        }
        if (hasVariants(p)) { p.price = Math.min(...p.variants.map(v => Number(v.price) || 0)); p.stock = totalStock(p); }
      }
    });
    setDone(`Guardado: ${changed} cambio${changed === 1 ? '' : 's'}.`); setDraft({});
  };
  const applyPct = () => {
    const k = Number(pct); if (!k) return;
    for (const r of rows) { if (r.parent) continue; const c = COLS[2]; const base = Number(val(r, c)) || 0; setVal(r, c, Math.round(base * (1 + k / 100) / 100) * 100); }
    setPct('');
  };
  // Moverse como en una hoja de cálculo.
  const nav = (e, ri, ci) => {
    const go = (dr, dc) => { e.preventDefault(); let r = ri + dr, c = ci + dc; const el = () => document.querySelector(`[data-cell="${r}-${c}"]`); while (r >= 0 && r < rows.length && !el()) r += dr || 1; el()?.focus(); el()?.select?.(); };
    if (e.key === 'Enter' || (e.key === 'ArrowDown' && e.target.tagName !== 'SELECT')) go(e.shiftKey ? -1 : 1, 0);
    else if (e.key === 'ArrowUp' && e.target.tagName !== 'SELECT') go(-1, 0);
  };
  const cell = (r, c, ri, ci) => {
    if (!editable(r, c)) return <td key={c.key} className="be-off">{c.key === 'stock' && r.parent ? totalStock(r.p) : ''}</td>;
    const x = val(r, c); const dirty = draft[key(r)] && c.key in draft[key(r)];
    const common = { 'data-cell': `${ri}-${ci}`, className: 'be-in' + (c.num ? ' num' : ''), value: x ?? '', onKeyDown: e => nav(e, ri, ci), 'aria-label': `${c.label} de ${r.p.title}${r.v ? ' ' + variantLabel(r.v) : ''}` };
    let input;
    if (c.type === 'select') input = <select {...common} onChange={e => setVal(r, c, e.target.value)}>{c.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
    else if (c.type === 'supplier') input = <select {...common} onChange={e => setVal(r, c, e.target.value)}><option value="">—</option>{(state.suppliers || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>;
    else if (c.type === 'collection') input = <select {...common} onChange={e => setVal(r, c, e.target.value)}>{state.collections.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select>;
    else if (c.type === 'date') input = <input {...common} type="date" onChange={e => setVal(r, c, e.target.value)} />;
    else input = <input {...common} type={c.num ? 'number' : 'text'} min={c.num ? 0 : undefined} onChange={e => setVal(r, c, e.target.value)} onFocus={e => e.target.select()} />;
    return <td key={c.key} className={dirty ? 'be-dirty' : ''}>{input}</td>;
  };
  return (
    <div className="page wide">
      <PageHead back="#/productos" title="Editar productos en masa" subtitle={`${prods.length} productos · ${rows.filter(r => !r.parent).length} filas editables. Enter o flechas para moverte.`}
        actions={<>{changed > 0 && <Btn icon={Undo2} onClick={() => setDraft({})}>Descartar</Btn>}<Btn variant="primary" icon={Save} disabled={!changed} onClick={save}>{changed ? `Guardar ${changed} cambio${changed === 1 ? '' : 's'}` : 'Guardar'}</Btn></>} />
      <div className="be-tools">
        <div className="be-pop-wrap">
          <Btn icon={Columns3} onClick={() => setPickCols(!pickCols)}>Columnas ({shown.length})</Btn>
          {pickCols && <div className="be-pop">{ALL.map(c => <label key={c.key}><input type="checkbox" checked={cols.includes(c.key)} disabled={c.key === 'title'} onChange={e => saveCols(e.target.checked ? ALL.map(x => x.key).filter(k => k === c.key || cols.includes(k)) : cols.filter(k => k !== c.key))} /> {c.label}</label>)}<button className="linkish" onClick={() => saveCols(DEFAULT)}>Restablecer predeterminadas</button></div>}
        </div>
        <div className="row be-pct"><Percent size={15} className="muted" /><input className="input" type="number" value={pct} onChange={e => setPct(e.target.value)} placeholder="+10 o -15" aria-label="Porcentaje para cambiar precios" /><Btn onClick={applyPct} disabled={!Number(pct)}>Cambiar todos los precios</Btn></div>
        {done && <span className="be-done">✓ {done}</span>}
      </div>
      <Card pad={false}>
        <div className="be-wrap"><table className="be-table">
          <thead><tr>{shown.map(c => <th key={c.key} style={{ minWidth: c.w }}>{c.label}</th>)}</tr></thead>
          <tbody>{rows.map((r, ri) => (
            <tr key={key(r)} className={r.v ? 'be-var' : r.parent ? 'be-parent' : ''}>
              {shown.map((c, ci) => c.key === 'title' && r.v
                ? <td key="title" className="be-varname"><span>↳ {variantLabel(r.v)}</span></td>
                : c.key === 'title' ? <td key="title" className={'be-title' + (draft[key(r)]?.title !== undefined ? ' be-dirty' : '')}><div className="row" style={{ flexWrap: 'nowrap', gap: 8 }}><img src={r.p.image} alt="" />{cell(r, c, ri, ci).props.children}</div></td>
                : cell(r, c, ri, ci))}
            </tr>
          ))}</tbody>
        </table></div>
      </Card>
      <p className="muted sm">Precios en {S.currency}. Ejemplo: {money(100000, S)}. En productos con variantes, el precio y el inventario se editan en cada variante.</p>
    </div>
  );
}
