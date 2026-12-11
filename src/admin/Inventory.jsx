// Inventario como en Shopify: buscar, fijar la cantidad o sumar/restar, con motivo, e historial de ajustes.
import React, { useState } from 'react';
import { History, Search, Check } from 'lucide-react';
import { useStore, fmtDate } from '../store.jsx';
import { hasVariants, variantLabel } from '../commerce/pricing.js';
import { Card, Btn, LinkBtn } from '../ui.jsx';

export const REASONS = ['Conteo', 'Recibido', 'Devolución', 'Dañado', 'Robo o pérdida', 'Promoción o regalo', 'Corrección'];

// Registra un cambio de inventario (se llama dentro de mutate).
export function logStock(st, { productId, variantId = null, delta, after, reason, ref = '' }) {
  if (!delta) return;
  (st.inventoryLog ||= []).unshift({ at: new Date().toISOString(), productId, variantId, delta, after, reason, ref });
  if (st.inventoryLog.length > 500) st.inventoryLog.length = 500;
}

const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function Inventory() {
  const { state, mutate } = useStore();
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('todos');
  const [edit, setEdit] = useState({}); // key → cantidad nueva (texto)
  const [reason, setReason] = useState('Conteo');
  const [hist, setHist] = useState(false);
  const [flash, setFlash] = useState('');
  const rows = state.products.filter(p => p.status !== 'archivado').flatMap(p => (hasVariants(p) ? p.variants.map(v => ({ p, v })) : [{ p, v: null }]))
    .filter(({ p, v }) => !q || norm([p.title, p.sku, v?.sku, v && variantLabel(v)].join(' ')).includes(norm(q)))
    .filter(({ p, v }) => { const n = v ? v.stock : p.stock; return only === 'todos' || (only === 'bajo' ? n > 0 && n < 10 : n <= 0); });
  const key = (p, v) => p.id + (v ? '|' + v.id : '');
  const setQty = (p, v, next, why) => mutate(st => {
    const x = st.products.find(y => y.id === p.id); if (!x) return;
    const o = v ? x.variants.find(y => y.id === v.id) : x; if (!o) return;
    const before = Number(o.stock) || 0; const after = Math.max(0, Math.round(next));
    o.stock = after;
    if (v) x.stock = x.variants.reduce((a, y) => a + (Number(y.stock) || 0), 0);
    logStock(st, { productId: p.id, variantId: v?.id || null, delta: after - before, after, reason: why });
  });
  const pending = Object.entries(edit).filter(([, val]) => val !== '');
  const saveAll = () => {
    for (const [k, val] of pending) { const [pid, vid] = k.split('|'); const p = state.products.find(x => x.id === pid); const v = vid ? p?.variants.find(x => x.id === vid) : null; if (p) setQty(p, v, Number(val), reason); }
    setFlash(`Guardado: ${pending.length} ajuste${pending.length === 1 ? '' : 's'} (${reason.toLowerCase()}).`); setEdit({});
  };
  const name = e => { const p = state.products.find(x => x.id === e.productId); const v = e.variantId && p?.variants?.find(x => x.id === e.variantId); return (p?.title || 'Producto borrado') + (v ? ' · ' + variantLabel(v) : ''); };
  return (
    <div className="stack">
      <Card pad={false}>
        <div className="inv-tools">
          <div className="do-search"><Search size={16} /><input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar producto, variante o SKU" aria-label="Buscar en inventario" /></div>
          <div className="ios-seg">{[['todos', 'Todos'], ['bajo', 'Stock bajo'], ['agotado', 'Agotados']].map(([k, l]) => <button key={k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{l}</button>)}</div>
          <Btn icon={History} onClick={() => setHist(!hist)}>Historial</Btn>
        </div>
        {pending.length > 0 && <div className="bulk bulk2"><b>{pending.length} cambio{pending.length === 1 ? '' : 's'} sin guardar</b>
          <label className="row" style={{ gap: 6 }}>Motivo <select className="input" value={reason} onChange={e => setReason(e.target.value)} aria-label="Motivo">{REASONS.map(r => <option key={r}>{r}</option>)}</select></label>
          <Btn variant="primary" icon={Check} onClick={saveAll}>Guardar</Btn><Btn onClick={() => setEdit({})}>Descartar</Btn></div>}
        {flash && !pending.length && <p className="be-done pad" style={{ margin: 0 }}>✓ {flash}</p>}
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Producto</th><th>SKU</th><th className="r">Disponible</th><th>Ajustar</th><th style={{ width: 130 }}>Cantidad nueva</th></tr></thead>
          <tbody>{rows.map(({ p, v }) => { const n = v ? v.stock : p.stock; const k = key(p, v); return (
            <tr key={k} className={edit[k] !== undefined && edit[k] !== '' ? 'be-dirty' : ''}>
              <td><div className="prod"><img src={v?.image || p.image} alt="" loading="lazy" /><div><b>{p.title}</b>{v && <div className="muted sm">{variantLabel(v)}</div>}</div></div></td>
              <td className="muted">{v?.sku || p.sku}</td>
              <td className="r"><span className={'stock-pill ' + (n <= 0 ? 'agotado' : n < 10 ? 'bajo' : 'ok')}>{n}</span></td>
              <td><div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>{[-1, 1, 10].map(d => <Btn key={d} onClick={() => setQty(p, v, n + d, d > 0 ? 'Recibido' : 'Corrección')}>{d > 0 ? '+' + d : d}</Btn>)}</div></td>
              <td><input className="input num" type="number" min="0" value={edit[k] ?? ''} placeholder={String(n)} onChange={e => setEdit({ ...edit, [k]: e.target.value })} aria-label={'Cantidad nueva de ' + p.title + (v ? ' ' + variantLabel(v) : '')} /></td>
            </tr>
          ); })}</tbody></table></div>
        <div className="card-b row between"><span className="muted sm">¿Algo se está acabando? Pídeselo a tu proveedor con la cantidad sugerida.</span><LinkBtn href="#/proveedores/reponer">Ver qué reponer</LinkBtn></div>
      </Card>
      {hist && <Card title="Historial de inventario" pad={false}>
        {(state.inventoryLog || []).length ? <div className="table-wrap"><table className="table"><thead><tr><th>Fecha</th><th>Producto</th><th>Motivo</th><th className="r">Cambio</th><th className="r">Quedó en</th></tr></thead>
          <tbody>{state.inventoryLog.slice(0, 100).map((e, i) => <tr key={i}><td className="muted nowrap">{fmtDate(e.at)}</td><td>{name(e)}</td><td>{e.reason}{e.ref ? <span className="muted sm"> · {e.ref}</span> : ''}</td><td className={'r ' + (e.delta < 0 ? 'warn' : 'ok-txt')}><b>{e.delta > 0 ? '+' : ''}{e.delta}</b></td><td className="r">{e.after}</td></tr>)}</tbody></table></div>
          : <p className="muted pad">Todavía no hay ajustes. Cada cambio queda aquí con su motivo.</p>}
      </Card>}
    </div>
  );
}
