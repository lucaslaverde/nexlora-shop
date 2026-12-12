// Filtros de listas como los de Shopify: vistas guardadas (pestañas), buscador, "Agregar filtro"
// con opciones y conteos, chips de filtros aplicados, orden y "Guardar vista".
// Uso: <IndexFilters entity="productos" items={...} filters={[...]} sorts={[...]} views={[...]} search={fn}>{list => ...}</IndexFilters>
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, ArrowUpDown, Plus, X, ChevronDown, Check, Bookmark } from 'lucide-react';
import { useStore } from '../store.jsx';

const norm = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clean = ap => Object.fromEntries(Object.entries(ap).filter(([, v]) => v?.length));

function usePop() {
  const [open, setOpen] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const f = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(null); };
    const k = e => e.key === 'Escape' && setOpen(null);
    document.addEventListener('mousedown', f); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('keydown', k); };
  }, [open]);
  return [open, setOpen, ref];
}

export default function IndexFilters({ entity, items, filters, sorts, views = [], search, placeholder = 'Buscar', initialView, children, actions, pinned }) {
  const { state, mutate } = useStore();
  const saved = state.views?.[entity] || [];
  const allViews = [{ id: 'todos', label: 'Todos', applied: {} }, ...views, ...saved.map(v => ({ ...v, custom: true }))];
  const start = allViews.find(v => v.id === initialView) || allViews[0];
  const [viewId, setViewId] = useState(start.id);
  const view = allViews.find(v => v.id === viewId) || allViews[0];
  const [applied, setApplied] = useState(() => clean(start.applied || {}));
  const [q, setQ] = useState(start.q || '');
  const [searching, setSearching] = useState(!!start.q);
  const [sort, setSort] = useState(start.sort || { key: sorts[0]?.key, dir: sorts[0]?.dir || 'desc' });
  const [pop, setPop, popRef] = usePop();
  const [optQ, setOptQ] = useState('');
  const searchRef = useRef(null);
  // Si el menú se sale por la derecha de la pantalla, se alinea al borde derecho del botón.
  useEffect(() => { if (!pop) return; const el = popRef.current?.querySelector('.ix-chips .ix-pop'); if (!el) return; el.style.left = ''; el.style.right = ''; const r = el.getBoundingClientRect(); if (r.right > window.innerWidth - 8) { el.style.left = 'auto'; el.style.right = '0'; } }, [pop]);
  // Al cerrar un menú, un filtro que se agregó sin elegir opción desaparece.
  useEffect(() => { if (!pop) setApplied(ap => (Object.values(ap).some(v => !v.length) ? clean(ap) : ap)); }, [pop]);

  const pickView = v => { setViewId(v.id); setApplied(clean(v.applied || {})); setQ(v.q || ''); setSearching(!!v.q); if (v.sort) setSort(v.sort); setPop(null); };
  const modified = !same(clean(applied), clean(view.applied || {})) || q !== (view.q || '');

  // Filtros de rango (mín – máx): el valor guardado es [mín, máx] como texto ('' = sin límite).
  const asRange = f => (f.range ? { ...f, test: (it, v) => { const x = f.get(it); const lo = v[0] === '' || v[0] === undefined ? -Infinity : +v[0]; const hi = v[1] === '' || v[1] === undefined ? Infinity : +v[1]; return x >= lo && x <= hi; }, options: () => [] } : f);
  const fmap = Object.fromEntries(filters.map(f => [f.key, asRange(f)]));
  const pins = pinned || filters.slice(0, 4).map(f => f.key);
  const passes = (it, ap, skip) => Object.entries(ap).every(([k, vals]) => k === skip || !vals.length || !fmap[k] || fmap[k].test(it, vals));
  const words = norm(q).split(/\s+/).filter(Boolean);
  const bySearch = useMemo(() => (words.length ? items.filter(it => { const h = norm(search(it)); return words.every(w => h.includes(w)); }) : items), [items, q]);
  const s = sorts.find(x => x.key === sort.key) || sorts[0];
  const list = useMemo(() => {
    const l = bySearch.filter(it => passes(it, applied));
    if (!s) return l;
    const m = sort.dir === 'asc' ? 1 : -1;
    return [...l].sort((a, b) => { const x = s.get(a), y = s.get(b); return (typeof x === 'string' ? x.localeCompare(y) : (x > y) - (x < y)) * m; });
  }, [bySearch, applied, sort]);

  const toggle = (k, val) => setApplied(ap => { const cur = ap[k] || []; const single = fmap[k].single; const nx = cur.includes(val) ? cur.filter(x => x !== val) : single ? [val] : [...cur, val]; return clean({ ...ap, [k]: nx }); });
  const remove = k => setApplied(ap => clean({ ...ap, [k]: [] }));
  const saveView = () => {
    const label = prompt('Nombre de la vista', view.custom ? view.label : '');
    if (!label?.trim()) return;
    const nv = { id: view.custom && label === view.label ? view.id : 'v' + Date.now().toString(36), label: label.trim(), applied: clean(applied), q, sort };
    mutate(st => { st.views = st.views || {}; const arr = (st.views[entity] = st.views[entity] || []); const i = arr.findIndex(x => x.id === nv.id); if (i >= 0) arr[i] = nv; else arr.push(nv); });
    setViewId(nv.id);
  };
  const delView = v => { if (!confirm(`¿Eliminar la vista «${v.label}»?`)) return; mutate(st => { st.views[entity] = (st.views[entity] || []).filter(x => x.id !== v.id); }); pickView(allViews[0]); };
  const count = v => items.filter(it => passes(it, clean(v.applied || {}))).length;
  const fLabel = (f, vals) => {
    if (f.range) { const fm = f.fmt || (x => x); const [lo, hi] = vals; return lo !== '' && hi !== '' && lo !== undefined && hi !== undefined ? `${fm(+lo)} – ${fm(+hi)}` : lo !== '' && lo !== undefined ? `desde ${fm(+lo)}` : `hasta ${fm(+hi)}`; } const names = vals.map(v => f.options(items).find(o => o.value === v)?.label ?? v); return names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', '); };

  const RangePop = ({ f }) => {
    const cur = applied[f.key] || ['', ''];
    const [lo, setLo] = useState(cur[0] ?? ''); const [hi, setHi] = useState(cur[1] ?? '');
    const vals = items.map(f.get).filter(x => Number.isFinite(x));
    const mn = vals.length ? Math.min(...vals) : 0, mx = vals.length ? Math.max(...vals) : 0;
    const apply = (a = lo, b = hi) => { setApplied(ap => clean({ ...ap, [f.key]: a === '' && b === '' ? [] : [String(a), String(b)] })); setPop(null); };
    return (
      <div className="ix-pop ix-range">
        <div className="ix-pop-h">{f.label}{f.unit ? ` (${f.unit})` : ''}</div>
        <div className="ix-range-in">
          <label><span>Mínimo</span><input className="input" type="number" inputMode="numeric" value={lo} placeholder={String(mn)} onChange={e => setLo(e.target.value)} onKeyDown={e => e.key === 'Enter' && apply()} autoFocus /></label>
          <i>–</i>
          <label><span>Máximo</span><input className="input" type="number" inputMode="numeric" value={hi} placeholder={String(mx)} onChange={e => setHi(e.target.value)} onKeyDown={e => e.key === 'Enter' && apply()} /></label>
        </div>
        {f.presets && <div className="ix-presets">{f.presets(items).map(pr => <button key={pr.label} onClick={() => apply(pr.lo ?? '', pr.hi ?? '')}>{pr.label}</button>)}</div>}
        <div className="row between" style={{ marginTop: 8 }}>{applied[f.key]?.length ? <button className="ix-pop-clear" onClick={() => { remove(f.key); setPop(null); }}>Quitar filtro</button> : <span />}<button className="btn primary sm" onClick={() => apply()}>Aplicar</button></div>
      </div>
    );
  };

  const OptionList = ({ f }) => {
    if (f.range) return <RangePop f={f} />;
    const base = bySearch.filter(it => passes(it, applied, f.key));
    const opts = f.options(items).map(o => ({ ...o, n: base.filter(it => f.test(it, [o.value])).length }));
    const shown = opts.length > 8 && optQ ? opts.filter(o => norm(o.label).includes(norm(optQ))) : opts;
    return (
      <div className="ix-pop">
        <div className="ix-pop-h">{f.label}</div>
        {opts.length > 8 && <input className="input ix-pop-q" autoFocus placeholder={'Buscar ' + f.label.toLowerCase()} value={optQ} onChange={e => setOptQ(e.target.value)} />}
        <div className="ix-opts">
          {shown.map(o => { const on = (applied[f.key] || []).includes(o.value); return (
            <button key={String(o.value)} className={'ix-opt' + (on ? ' on' : '')} onClick={() => toggle(f.key, o.value)}>
              <i className={f.single ? 'radio' : ''}>{on && <Check size={12} strokeWidth={3} />}</i>
              {o.dot && <b className="ix-dot" style={{ background: o.dot }} />}<span>{o.label}</span><em>{o.n}</em>
            </button>
          ); })}
          {!shown.length && <p className="muted sm" style={{ padding: 8 }}>Sin opciones.</p>}
        </div>
        {!!applied[f.key]?.length && <button className="ix-pop-clear" onClick={() => remove(f.key)}>Quitar filtro</button>}
      </div>
    );
  };

  const appliedKeys = Object.keys(applied);
  return (
    <div className="ix" ref={popRef}>
      <div className="ix-top">
        <div className="ix-views" role="tablist">
          {allViews.map(v => (
            <button key={v.id} role="tab" aria-selected={v.id === viewId} className={'ix-view' + (v.id === viewId ? ' on' : '')} onClick={() => pickView(v)}>
              {v.custom && <Bookmark size={12} />}{v.label}{v.id !== 'todos' && !v.q && <em>{count(v)}</em>}
              {v.custom && v.id === viewId && <span className="ix-view-x" role="button" aria-label="Eliminar vista" onClick={e => { e.stopPropagation(); delView(v); }}><X size={12} /></span>}
            </button>
          ))}
        </div>
        <div className="ix-tools">
          {actions}
          <div className="ix-anchor">
            <button className={'ix-tool' + (pop === 'sort' ? ' on' : '')} onClick={() => setPop(pop === 'sort' ? null : 'sort')} aria-label="Ordenar"><ArrowUpDown size={16} /></button>
            {pop === 'sort' && (
              <div className="ix-pop right">
                <div className="ix-pop-h">Ordenar por</div>
                <div className="ix-opts">{sorts.map(x => <button key={x.key} className={'ix-opt' + (sort.key === x.key ? ' on' : '')} onClick={() => setSort({ key: x.key, dir: sort.key === x.key ? sort.dir : x.dir || 'asc' })}><i className="radio">{sort.key === x.key && <Check size={12} strokeWidth={3} />}</i><span>{x.label}</span></button>)}</div>
                <div className="ix-dir">
                  <button className={sort.dir === 'asc' ? 'on' : ''} onClick={() => setSort({ ...sort, dir: 'asc' })}>{s?.asc || 'Ascendente'}</button>
                  <button className={sort.dir === 'desc' ? 'on' : ''} onClick={() => setSort({ ...sort, dir: 'desc' })}>{s?.desc || 'Descendente'}</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {(
        <div className="ix-bar">
          <label className="ix-search"><Search size={16} /><input ref={searchRef} value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />{q && <button onClick={() => setQ('')} aria-label="Borrar"><X size={14} /></button>}</label>
          <div className="ix-chips">
            {[...pins.filter(k => fmap[k]), ...appliedKeys.filter(k => !pins.includes(k))].map(k => { const on = !!applied[k]?.length; return (
              <div key={k} className="ix-anchor">
                <button className={'ix-chip' + (on ? ' on' : ' pin')} aria-expanded={pop === 'f:' + k} onClick={() => { setOptQ(''); setPop(pop === 'f:' + k ? null : 'f:' + k); }}>{on ? <><b>{fmap[k].label}:</b> {fLabel(fmap[k], applied[k])}</> : fmap[k].label}<ChevronDown size={14} />{on && <span role="button" aria-label={'Quitar ' + fmap[k].label} className="ix-chip-x" onClick={e => { e.stopPropagation(); remove(k); setPop(null); }}><X size={13} /></span>}</button>
                {pop === 'f:' + k && <OptionList f={fmap[k]} />}
              </div>
            ); })}
            {filters.some(f => !pins.includes(f.key) && !applied[f.key]) && <div className="ix-anchor">
              <button className="ix-chip add" onClick={() => setPop(pop === 'add' ? null : 'add')}>Más filtros <Plus size={14} /></button>
              {pop === 'add' && (
                <div className="ix-pop">
                  <div className="ix-opts">{filters.filter(f => !pins.includes(f.key) && !applied[f.key]).map(f => <button key={f.key} className="ix-opt" onClick={() => { setOptQ(''); setPop('f:' + f.key); setApplied(ap => ({ ...ap, [f.key]: ap[f.key] || [] })); }}><span>{f.label}</span><ChevronDown size={14} style={{ transform: 'rotate(-90deg)' }} /></button>)}</div>
                </div>
              )}
            </div>}
            {(appliedKeys.length > 0 || q) && <button className="ix-clear" onClick={() => { setApplied({}); setQ(''); }}>Limpiar todo</button>}
          </div>
          <div className="ix-bar-end">
            {modified && <button className="btn primary sm" onClick={saveView}>Guardar vista</button>}
            {modified && <button className="btn sm" onClick={() => { setQ(''); setApplied(clean(view.applied || {})); }}>Descartar</button>}
          </div>
        </div>
      )}
      <div className="ix-meta">{list.length} {list.length === 1 ? 'resultado' : 'resultados'}{s && <> · ordenado por {s.label.toLowerCase()}</>}</div>
      {children(list)}
    </div>
  );
}

// Utilidades para armar filtros rápido.
export const opt = (values, label = x => x) => () => [...new Set(values())].filter(v => v !== undefined && v !== null && v !== '').map(v => ({ value: v, label: label(v) }));
export const daysAgo = iso => (Date.now() - new Date(iso).getTime()) / 864e5;
