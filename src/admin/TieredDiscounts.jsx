// Descuentos escalonados (entre más unidades, más % en todas): lista clara, aviso y limpieza de repetidos,
// aviso cuando dos escalonados se pisan, y un editor con ejemplo en vivo de lo que paga el cliente.
// Un escalonado nuevo no se guarda hasta tocar «Guardar» (antes cada clic creaba uno y se repetían).
import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Layers, Copy, Pencil, AlertTriangle, Sparkles } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { Card, Badge, PageHead, Btn, Field, Toggle, Empty } from '../ui.jsx';
import './discounts.css';
import { combosOf } from '../commerce/pricing.js';
import { combosText } from './DiscountEdit.jsx';

const toLocal = iso => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');
const fromLocal = v => (v ? new Date(v).toISOString() : null);
const status = d => !d.active ? ['apagado', 'gray'] : d.startsAt && new Date(d.startsAt) > new Date() ? ['programado', 'blue'] : d.endsAt && new Date(d.endsAt) < new Date() ? ['vencido', 'orange'] : ['en vivo', 'green'];
const isLive = d => status(d)[0] === 'en vivo';
const sortT = t => [...(t || [])].sort((a, b) => a.qty - b.qty);
// Firma para encontrar repetidos: mismas colecciones y mismos escalones.
const sig = d => JSON.stringify([[...(d.collections || [])].sort(), sortT(d.tiers).map(t => [+t.qty, +t.pct])]);
export const tierText = d => sortT(d.tiers).map((t, i, a) => `${t.qty}${i === a.length - 1 ? '+' : ''} → ${t.pct} %`).join(' · ');

// Grupos de repetidos: se queda el que está en vivo, si no el más usado, si no el primero.
export function duplicateGroups(list) {
  const by = new Map();
  for (const d of list) by.set(sig(d), [...(by.get(sig(d)) || []), d]);
  return [...by.values()].filter(g => g.length > 1).map(g => {
    const keep = [...g].sort((a, b) => (isLive(b) - isLive(a)) || ((b.uses || 0) - (a.uses || 0)))[0];
    return { keep, drop: g.filter(x => x !== keep) };
  });
}

export default function TieredDiscounts({ id }) {
  if (id) return <TierEditor key={id} id={id} />;
  return <TierList />;
}

function TierList() {
  const { state, mutate } = useStore();
  const list = state.discounts.filter(d => d.type === 'escalonado');
  const dups = duplicateGroups(list);
  const dropIds = new Set(dups.flatMap(g => g.drop.map(x => x.id)));
  const colName = id => state.collections.find(c => c.id === id)?.title || id;
  // Dos escalonados en vivo sobre la misma colección: en cada producto gana el que más descuenta.
  const live = list.filter(isLive);
  const clashes = [];
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const shared = (live[i].collections || []).filter(c => (live[j].collections || []).includes(c));
    if (shared.length && !dropIds.has(live[i].id) && !dropIds.has(live[j].id)) clashes.push([live[i], live[j], shared]);
  }
  const clean = () => {
    if (!confirm(`¿Quitar ${dropIds.size} escalonado(s) repetido(s)? Se queda uno de cada grupo (el que está en vivo o el más usado). Los pedidos que ya los usaron no cambian.`)) return;
    mutate(st => { st.discounts = st.discounts.filter(d => !dropIds.has(d.id)); });
  };
  const dup = d => { const n = { ...structuredClone(d), id: uid('d'), title: d.title + ' (copia)', active: false, uses: 0 }; mutate(st => { st.discounts.unshift(n); }); location.hash = '#/descuentos/escalonados/' + n.id; };
  return (
    <div className="page">
      <PageHead back="#/descuentos" title="Escalonados por cantidad" subtitle="Entre más unidades de las colecciones elegidas, más descuento en todas. Se ve igual en tarjetas, ficha, carrito y checkout."
        actions={<a className="btn primary" href="#/descuentos/escalonados/nuevo"><Plus size={16} />Crear escalonado</a>} />
      {dups.length > 0 && <div className="es-alert"><AlertTriangle size={16} /><div><b>Hay {dropIds.size} escalonado{dropIds.size === 1 ? '' : 's'} repetido{dropIds.size === 1 ? '' : 's'}</b> (mismas colecciones y mismos escalones).<br /><span className="muted sm">Se quedaría: {dups.map(g => `«${g.keep.title}»`).join(', ')}.</span></div><Btn variant="primary" onClick={clean}>Quitar repetidos</Btn></div>}
      {clashes.map(([a, b, shared]) => <div key={a.id + b.id} className="es-alert soft"><AlertTriangle size={16} /><div>«{a.title}» y «{b.title}» están en vivo en {shared.map(colName).join(', ')}. En cada producto se aplica solo el que más descuenta; si es una sola promo, apaga uno.</div></div>)}
      {!list.length ? <Card><Empty icon={Layers} title="Sin escalonados" text="Crea uno para una preventa o un combo: 1 unidad 5 %, 2 unidades 10 %, 3 o más 15 %." action={<a className="btn primary" href="#/descuentos/escalonados/nuevo">Crear escalonado</a>} /></Card> : (
        <div className="es-list">{list.map(d => {
          const [st, tone] = status(d);
          const top = Math.max(0, ...(d.tiers || []).map(t => +t.pct));
          return (
            <Card key={d.id} className={'es-card' + (dropIds.has(d.id) ? ' dup' : '')}>
              <div className="es-head">
                <div>
                  <b className="es-title">{d.title || 'Sin nombre'}</b> <Badge tone={tone}>{st}</Badge>{dropIds.has(d.id) && <Badge tone="orange">repetido</Badge>}
                  <div className="muted sm">{(d.collections || []).map(colName).join(', ') || 'Sin colecciones'} · {d.startsAt ? `desde ${fmtDate(d.startsAt)}` : 'sin inicio'}{d.endsAt ? ` hasta ${fmtDate(d.endsAt)}` : ', sin fecha de fin'} · usado en {d.uses || 0} pedidos</div>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                  <Toggle checked={!!d.active} onChange={v => mutate(s => { s.discounts.find(x => x.id === d.id).active = v; })} />
                  <a className="btn" href={'#/descuentos/escalonados/' + d.id}><Pencil size={14} />Editar</a>
                  <button className="icon-btn" title="Duplicar" aria-label={'Duplicar ' + d.title} onClick={() => dup(d)}><Copy size={15} /></button>
                  <button className="icon-btn" title="Eliminar" aria-label={'Eliminar ' + d.title} onClick={() => confirm(`¿Eliminar «${d.title}»?`) && mutate(s => { s.discounts = s.discounts.filter(x => x.id !== d.id); })}><Trash2 size={15} /></button>
                </div>
              </div>
              <div className="es-steps">{sortT(d.tiers).map((t, i, a) => (
                <div key={i} className="es-step" style={{ '--w': top ? (t.pct / top) : 0 }}><span>{t.qty}{i === a.length - 1 ? '+' : ''} unid.</span><b>−{t.pct} %</b><i /></div>
              ))}</div>
              <p className="muted sm" style={{ margin: '8px 0 0' }}>Se combina con: {combosText(d)}.</p>
            </Card>
          );
        })}</div>
      )}
    </div>
  );
}

function TierEditor({ id }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const isNew = id === 'nuevo';
  const orig = state.discounts.find(x => x.id === id && x.type === 'escalonado');
  const [d, setD] = useState(() => orig ? structuredClone(orig) : {
    id: uid('d'), code: '', title: '', type: 'escalonado', automatic: true, active: true, collections: [], tiers: [{ qty: 1, pct: 5 }, { qty: 2, pct: 10 }, { qty: 3, pct: 15 }],
    startsAt: new Date().toISOString(), endsAt: null, combinesWith: { producto: false, pedido: false, envio: true }, uses: 0, limit: null, minSubtotal: 0, value: 0,
  });
  const [err, setErr] = useState('');
  const [qty, setQty] = useState(2);
  const set = patch => { setD(x => ({ ...x, ...patch })); setErr(''); };
  const setTier = (i, k, v) => setD(x => { const t = structuredClone(x.tiers); t[i][k] = v; return { ...x, tiers: t }; });
  const sample = useMemo(() => state.products.find(p => p.status !== 'archivado' && (d.collections || []).includes(p.collection)), [state.products, d.collections]);
  if (!isNew && !orig) return <div className="page"><p className="muted">Ese escalonado no existe.</p><a className="btn" href="#/descuentos/escalonados">Volver</a></div>;
  const tiers = sortT(d.tiers).filter(t => +t.qty > 0);
  const at = q => tiers.filter(t => q >= +t.qty).pop();
  const twin = state.discounts.find(x => x.id !== d.id && x.type === 'escalonado' && sig(x) === sig(d));
  const save = () => {
    if (!d.title.trim()) return setErr('Ponle un nombre: el cliente lo ve en el carrito.');
    if (!d.collections.length) return setErr('Elige al menos una colección.');
    const qs = d.tiers.map(t => +t.qty);
    if (d.tiers.some(t => !(+t.qty >= 1) || !(+t.pct >= 1 && +t.pct <= 90))) return setErr('Cada escalón necesita unidades (1 o más) y un % entre 1 y 90.');
    if (new Set(qs).size !== qs.length) return setErr('Hay dos escalones con las mismas unidades.');
    const s2 = sortT(d.tiers); if (s2.some((t, i) => i && +t.pct <= +s2[i - 1].pct)) return setErr('Cada escalón debe dar más % que el anterior.');
    if (d.endsAt && d.startsAt && new Date(d.endsAt) <= new Date(d.startsAt)) return setErr('La fecha de fin debe ser después del inicio.');
    if (twin && !confirm(`Ya existe «${twin.title}» con las mismas colecciones y escalones. ¿Guardar de todas formas?`)) return;
    const clean = { ...d, title: d.title.trim(), tiers: s2.map(t => ({ qty: +t.qty, pct: +t.pct })) };
    mutate(st => { const i = st.discounts.findIndex(x => x.id === d.id); if (i >= 0) st.discounts[i] = clean; else st.discounts.unshift(clean); });
    location.hash = '#/descuentos/escalonados';
  };
  const t = at(qty);
  return (
    <div className="page">
      <PageHead back="#/descuentos/escalonados" title={isNew ? 'Nuevo escalonado' : d.title || 'Escalonado'} actions={<><a className="btn" href="#/descuentos/escalonados">Cancelar</a><Btn variant="primary" onClick={save}>Guardar</Btn></>} />
      {err && <p className="ai-err" role="alert">⚠️ {err}</p>}
      {twin && <div className="es-alert soft"><AlertTriangle size={16} /><div>Igual a «{twin.title}» (mismas colecciones y escalones). Cambia algo o edita ese.</div></div>}
      <div className="grid-main">
        <div className="stack">
          <Card title="Nombre y productos">
            <Field label="Nombre (lo ve el cliente)"><input className="input" value={d.title} onChange={e => set({ title: e.target.value })} placeholder="Preventa: entre más llevas, más ahorras" /></Field>
            <Field label="Colecciones que cuentan" hint="Las unidades de todas estas colecciones se suman para subir de escalón.">
              <div className="chips" style={{ margin: 0 }}>{state.collections.map(c => <button key={c.id} className={d.collections.includes(c.id) ? 'on' : ''} onClick={() => set({ collections: d.collections.includes(c.id) ? d.collections.filter(y => y !== c.id) : [...d.collections, c.id] })}>{c.title}</button>)}</div>
            </Field>
          </Card>
          <Card title="Escalones">
            <table className="table es-table"><thead><tr><th>Desde (unidades)</th><th>Descuento</th><th /></tr></thead>
              <tbody>{d.tiers.map((x, i) => (
                <tr key={i}>
                  <td><input className="input" type="number" min="1" value={x.qty} onChange={e => setTier(i, 'qty', e.target.value)} aria-label={`Unidades del escalón ${i + 1}`} /></td>
                  <td><div className="input-affix"><input className="input" type="number" min="1" max="90" value={x.pct} onChange={e => setTier(i, 'pct', e.target.value)} aria-label={`Porcentaje del escalón ${i + 1}`} /><span>%</span></div></td>
                  <td className="r"><button className="icon-btn" disabled={d.tiers.length < 2} onClick={() => set({ tiers: d.tiers.filter((_, k) => k !== i) })} aria-label={`Quitar escalón ${i + 1}`}><Trash2 size={14} /></button></td>
                </tr>
              ))}</tbody></table>
            <div className="row" style={{ gap: 6, marginTop: 8 }}>
              <Btn icon={Plus} onClick={() => { const last = sortT(d.tiers).pop(); set({ tiers: [...d.tiers, { qty: (+last?.qty || 0) + 1, pct: Math.min(90, (+last?.pct || 5) + 5) }] }); }}>Agregar escalón</Btn>
              <span className="muted sm">Atajos:</span>
              {[['5 · 10 · 15', [[1, 5], [2, 10], [3, 15]]], ['10 · 15 · 20', [[1, 10], [2, 15], [3, 20]]], ['2+ 8 · 3+ 12 · 5+ 15', [[2, 8], [3, 12], [5, 15]]]].map(([l, v]) => <button key={l} className="linkish" onClick={() => set({ tiers: v.map(([q, p]) => ({ qty: q, pct: p })) })}>{l}</button>)}
            </div>
          </Card>
          <Card title="Fechas y combinación">
            <div className="grid-2">
              <Field label="Empieza"><input className="input" type="datetime-local" value={toLocal(d.startsAt)} onChange={e => set({ startsAt: fromLocal(e.target.value) })} /></Field>
              <Field label="Termina (opcional, se apaga solo)"><input className="input" type="datetime-local" value={toLocal(d.endsAt)} onChange={e => set({ endsAt: fromLocal(e.target.value) })} /></Field>
            </div>
            <div className="setting-row"><b>Combinaciones</b><p className="muted sm" style={{ marginTop: 2 }}>Como en Shopify: el escalonado es un descuento de productos. Marca con qué se puede sumar; el otro descuento también tiene que permitirlo.</p>
              {[['producto', 'Descuentos de productos (en artículos distintos)'], ['pedido', 'Descuentos del pedido (por ejemplo BIENVENIDA10)'], ['envio', 'Envío gratis']].map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={!!combosOf(d)?.[k]} onChange={e => set({ combinesWith: { ...(combosOf(d) || {}), [k]: e.target.checked }, combinable: undefined })} />{l}</label>)}</div>
          </Card>
        </div>
        <div className="stack de-side">
          <Card title={<span className="row" style={{ gap: 6 }}><Sparkles size={15} /> Así le queda al cliente</span>}>
            {!sample ? <p className="muted sm" style={{ margin: 0 }}>Elige una colección con productos para ver el ejemplo.</p> : <>
              <Field label={`Si lleva unidades de «${sample.title}»`}><input className="input" type="range" min="1" max={Math.max(5, (+sortT(d.tiers).pop()?.qty || 3) + 2)} value={qty} onChange={e => setQty(+e.target.value)} aria-label="Unidades del ejemplo" /></Field>
              <p style={{ margin: '0 0 4px' }}><b>{qty} unidad{qty === 1 ? '' : 'es'}</b> · {t ? `−${t.pct} %` : 'sin descuento todavía'}</p>
              <p style={{ margin: 0 }}>Paga <b>{money(Math.round(sample.price * qty * (1 - (t ? t.pct : 0) / 100)), S)}</b>{t ? <> en vez de <s>{money(sample.price * qty, S)}</s> · ahorra {money(Math.round(sample.price * qty * t.pct / 100), S)}</> : null}</p>
              {(() => { const n = tiers.find(x => +x.qty > qty); return n ? <p className="muted sm" style={{ marginBottom: 0 }}>En el carrito verá: «Agrega {n.qty - qty} más y ahorra {n.pct} %».</p> : null; })()}
            </>}
          </Card>
          <Card title="Resumen">
            <ul className="sum-list">
              <li>{tierText(d) || 'Sin escalones'}</li>
              <li>{d.collections.length ? d.collections.map(c => state.collections.find(x => x.id === c)?.title || c).join(', ') : 'Sin colecciones'}</li>
              <li>{d.endsAt ? `Hasta ${fmtDate(d.endsAt)}` : 'Sin fecha de fin'}</li>
            </ul>
            <div className="row between setting-row"><b>Activo</b><Toggle checked={!!d.active} onChange={v => set({ active: v })} /></div>
          </Card>
        </div>
      </div>
    </div>
  );
}
