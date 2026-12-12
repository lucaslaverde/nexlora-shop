import React, { useState } from 'react';
import { Plus, Trash2, Layers, Copy } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { Card, Badge, PageHead, Btn, Field, Toggle, Tabs, Empty } from '../ui.jsx';
import DiscountEdit, { describe, dStatus } from './DiscountEdit.jsx';

const label = (d, S) => d.type === 'escalonado' ? d.tiers.map(t => `${t.qty}${t === d.tiers[d.tiers.length - 1] ? '+' : ''} = ${t.pct}%`).join(' · ') : d.type === 'porcentaje' ? `${d.value}% de descuento` : d.type === 'fijo' ? `${money(d.value, S)} de descuento` : d.type === 'bxgy' ? `Lleva ${d.buyQty} y llévate ${d.getQty}` : 'Envío gratis';
const live = d => d.active && (!d.startsAt || new Date(d.startsAt) <= new Date()) && (!d.endsAt || new Date(d.endsAt) >= new Date());
const toLocal = iso => iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';

export default function Discounts({ sub, id }) {
  const { state } = useStore();
  if (sub === 'nuevo') return <DiscountEdit key={location.hash} />;
  if (sub === 'editar') return <DiscountEdit key={id} id={id} />;
  const tab = ['codigos', 'automaticos', 'personales'].includes(sub) ? sub : 'escalonados';
  const setTab = t => { location.hash = t === 'escalonados' ? '#/descuentos' : '#/descuentos/' + t; };
  const personal = state.discounts.filter(d => d.personal);
  return (
    <div className="page">
      <PageHead title="Descuentos" subtitle="Todo lo que se muestra en la tienda es lo mismo que se cobra: un solo cálculo para tienda, carrito, checkout y chat." />
      <Tabs className="subnav-tabs" value={tab} onChange={setTab} tabs={[{ id: 'escalonados', label: 'Escalonados (automáticos)', count: state.discounts.filter(d => d.type === 'escalonado').length }, { id: 'codigos', label: 'Códigos', count: state.discounts.filter(d => !d.personal && !d.auto && d.type !== 'escalonado').length }, { id: 'automaticos', label: 'Automáticos', count: state.discounts.filter(d => d.auto && d.type !== 'escalonado').length }, { id: 'personales', label: 'Códigos personales', count: personal.length }]} />
      {tab === 'escalonados' && <Tiered />}
      {tab === 'codigos' && <Codes />}
      {tab === 'automaticos' && <Codes auto />}
      {tab === 'personales' && <Personal />}
    </div>
  );
}

function Tiered() {
  const { state, mutate } = useStore();
  const list = state.discounts.filter(d => d.type === 'escalonado');
  const add = () => mutate(st => st.discounts.unshift({ id: uid('d'), code: '', title: 'Nuevo escalonado', type: 'escalonado', automatic: true, active: false, collections: [state.collections[0]?.id], tiers: [{ qty: 1, pct: 10 }, { qty: 2, pct: 15 }, { qty: 3, pct: 20 }], startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 7 * 864e5).toISOString(), combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 }));
  return (
    <div className="stack">
      <Card><p className="muted sm" style={{ margin: 0 }}><Layers size={14} /> Como una preventa: entre más unidades de las colecciones elegidas, más descuento en <b>todas</b>. La tienda muestra el precio con descuento, la tabla de escalones y la barra «agrega 1 más» en tarjetas, ficha y carrito, y el checkout lo cobra igual. No usa el precio de comparación, así nunca hay doble descuento. Al vencer, todo vuelve solo a la normalidad.</p></Card>
      <div className="row end"><Btn variant="primary" icon={Plus} onClick={add}>Crear escalonado</Btn></div>
      {list.map(d => {
        const edit = fn => mutate(st => fn(st.discounts.find(x => x.id === d.id)));
        return (
          <Card key={d.id} title={d.title} actions={<>{live(d) ? <Badge tone="green">en vivo</Badge> : d.active ? <Badge tone="yellow">programado / vencido</Badge> : <Badge>apagado</Badge>}<Toggle checked={d.active} onChange={v => edit(x => { x.active = v; })} /></>}>
            <div className="grid-2">
              <Field label="Nombre (se muestra en la tienda)"><input className="input" value={d.title} onChange={e => edit(x => { x.title = e.target.value; })} /></Field>
              <Field label="Colecciones incluidas">
                <div className="chips" style={{ margin: 0 }}>{state.collections.map(c => <button key={c.id} className={d.collections.includes(c.id) ? 'on' : ''} onClick={() => edit(x => { x.collections = x.collections.includes(c.id) ? x.collections.filter(y => y !== c.id) : [...x.collections, c.id]; })}>{c.title}</button>)}</div>
              </Field>
              <Field label="Empieza"><input className="input" type="datetime-local" value={toLocal(d.startsAt)} onChange={e => edit(x => { x.startsAt = new Date(e.target.value).toISOString(); })} /></Field>
              <Field label="Termina (se apaga solo)"><input className="input" type="datetime-local" value={toLocal(d.endsAt)} onChange={e => edit(x => { x.endsAt = new Date(e.target.value).toISOString(); })} /></Field>
            </div>
            <Field label="Escalones">
              <div className="tiers-edit">{d.tiers.map((t, i) => (
                <div key={i} className="tier-edit"><span>Desde</span><input className="input" type="number" min="1" value={t.qty} onChange={e => edit(x => { x.tiers[i].qty = Math.max(1, +e.target.value); x.tiers.sort((a, b) => a.qty - b.qty); })} aria-label="Unidades" /><span>unid. →</span><input className="input" type="number" min="1" max="90" value={t.pct} onChange={e => edit(x => { x.tiers[i].pct = +e.target.value; })} aria-label="Porcentaje" /><span>%</span><button className="icon-btn" onClick={() => edit(x => { x.tiers.splice(i, 1); })} aria-label="Quitar escalón"><Trash2 size={14} /></button></div>
              ))}<Btn icon={Plus} onClick={() => edit(x => { const last = x.tiers[x.tiers.length - 1]; x.tiers.push({ qty: (last?.qty || 0) + 1, pct: (last?.pct || 5) + 5 }); })}>Escalón</Btn></div>
            </Field>
            <div className="row between setting-row"><div><b>Se combina con códigos</b><p className="muted sm">Apagado (recomendado): un código no se suma encima de un producto que ya tiene escalonado.</p></div><Toggle checked={d.combinable} onChange={v => edit(x => { x.combinable = v; })} /></div>
            <p className="muted sm">Usado en {d.uses || 0} pedidos. <button className="linkish" onClick={() => mutate(st => { st.discounts = st.discounts.filter(x => x.id !== d.id); })}>Eliminar</button></p>
          </Card>
        );
      })}
    </div>
  );
}

function Codes({ auto = false }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const list = state.discounts.filter(d => !d.personal && d.type !== 'escalonado' && !!d.auto === auto);
  const withCode = d => state.orders.filter(o => o.payment !== 'cancelado' && (auto ? o.autoId === d.id : o.code && o.code.toUpperCase() === d.code.toUpperCase()));
  const used = state.orders.filter(o => auto ? o.autoId && list.some(d => d.id === o.autoId) : o.code && list.some(d => d.code && d.code.toUpperCase() === o.code.toUpperCase()));
  const given = used.reduce((a, o) => a + ((auto ? o.autoDiscount : o.codeDiscount) || 0), 0);
  const go = d => { location.hash = '#/descuentos/editar/' + d.id; };
  return (
    <div className="stack">
      <div className="stat-strip">
        <div><span>{auto ? 'Promociones activas' : 'Códigos activos'}</span><b>{list.filter(d => dStatus(d)[0] === 'activo').length}</b></div>
        <div><span>Pedidos con {auto ? 'promoción' : 'código'}</span><b>{used.length}</b><small>{state.orders.length ? Math.round(used.length / state.orders.length * 100) : 0} % de los pedidos</small></div>
        <div><span>Ventas</span><b>{money(used.reduce((a, o) => a + o.total, 0), S)}</b></div>
        <div><span>Descuento regalado</span><b>{money(given, S)}</b></div>
      </div>
      <div className="row between">
        <p className="muted sm" style={{ margin: 0 }}>{auto ? 'Se aplican solas en el carrito cuando se cumplen: 3x2, % en una colección, regalo desde cierta cantidad…' : 'Para campañas, influenciadores, clientes que vuelven. Pueden ser por colección o producto, con mínimo, 2x1, una vez por cliente…'}</p>
        <a className="btn primary" href={'#/descuentos/nuevo?tipo=' + (auto ? 'auto' : 'codigo')}><Plus size={16} />{auto ? 'Crear promoción' : 'Crear código'}</a>
      </div>
      <Card pad={false}>
        {list.length ? <div className="table-wrap"><table className="table"><thead><tr><th>{auto ? 'Promoción' : 'Código'}</th><th>Estado</th><th>Descuento</th><th>Usos</th><th className="r">Ventas</th><th>Activo</th><th /></tr></thead>
          <tbody>{list.map(d => (
            <tr key={d.id} onClick={() => go(d)}>
              <td>{auto ? <b>{d.title}</b> : <><b className="mono">{d.code}</b> <button className="icon-btn" aria-label={`Copiar ${d.code}`} title="Copiar" onClick={e => { e.stopPropagation(); navigator.clipboard?.writeText(d.code); }}><Copy size={14} /></button></>}</td>
              <td><Badge tone={dStatus(d)[1]}>{dStatus(d)[0]}</Badge></td>
              <td>{describe(d, state)}{d.endsAt ? <div className="muted sm">vence {fmtDate(d.endsAt)}</div> : null}</td>
              <td>{d.uses || 0}{d.limit ? <><span className="muted"> / {d.limit}</span><div className="mini-bar"><i style={{ width: Math.min(100, (d.uses || 0) / d.limit * 100) + '%' }} /></div></> : ''}</td>
              <td className="r">{(() => { const os = withCode(d); return os.length ? <><b>{money(os.reduce((a, o) => a + o.total, 0), S)}</b><div className="muted sm">{os.length} pedidos</div></> : <span className="muted">—</span>; })()}</td>
              <td onClick={e => e.stopPropagation()}><Toggle checked={d.active} onChange={v => mutate(st => { st.discounts.find(x => x.id === d.id).active = v; })} /></td>
              <td className="r" onClick={e => e.stopPropagation()}><button className="icon-btn" aria-label={'Eliminar ' + (d.code || d.title)} onClick={() => confirm('¿Eliminar este descuento?') && mutate(st => { st.discounts = st.discounts.filter(x => x.id !== d.id); })}><Trash2 size={16} /></button></td>
            </tr>
          ))}</tbody></table></div> : <Empty title={auto ? 'Todavía no hay promociones automáticas' : 'Todavía no hay códigos'} text={auto ? 'Crea un 3x2 o un % para una colección y se aplicará solo.' : 'Crea uno para campañas, influenciadores o clientes que vuelven.'} />}
      </Card>
    </div>
  );
}

function Personal() {
  const { state } = useStore();
  const S = state.settings;
  const list = state.discounts.filter(d => d.personal);
  if (!list.length) return <Card><Empty title="Sin códigos personales todavía" text="Se crean solos cuando alguien gana en un juego o pasa por un flujo con el paso «Crear código único». Cada uno es de un solo uso." /></Card>;
  const origin = o => o?.startsWith('juego:') ? `Juego: ${state.games.find(g => g.id === o.slice(6))?.name}` : o?.startsWith('flujo:') ? `Flujo: ${state.workflows.find(w => w.id === o.slice(6))?.name}` : '—';
  return (
    <Card pad={false}>
      <table className="table"><thead><tr><th>Código</th><th>Premio</th><th>De dónde salió</th><th>Para</th><th>Estado</th></tr></thead>
        <tbody>{list.map(d => (
          <tr key={d.id}><td><b className="mono">{d.code}</b></td><td>{label(d, S)}</td><td className="muted sm">{origin(d.origin)}</td><td>{state.customers.find(c => c.id === d.contactId)?.name || 'Sin contacto'}</td>
            <td>{d.uses ? <Badge tone="green">canjeado</Badge> : new Date(d.endsAt) < new Date() ? <Badge>vencido</Badge> : <Badge tone="blue">vigente hasta {new Date(d.endsAt).toLocaleDateString('es-CO')}</Badge>}</td></tr>
        ))}</tbody></table>
    </Card>
  );
}
