// Descuentos como en Shopify: una sola lista (códigos, automáticos y escalonados), filtros, buscador,
// «Crear descuento» con los 4 tipos de Shopify + escalonado, y plantillas listas que se agregan apagadas.
import React, { useState } from 'react';
import { Plus, Trash2, Layers, Copy, Percent, Gift, ShoppingBag, Truck, X, Search, Sparkles, Check } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { dClass, CLASS_LABEL } from '../commerce/pricing.js';
import { Card, Badge, PageHead, Btn, Field, Toggle, Tabs, Empty } from '../ui.jsx';
import DiscountEdit, { describe, dStatus, combosText } from './DiscountEdit.jsx';
import { PRESETS, presetExists, buildPreset } from './discountPresets.js';
import './discounts.css';

export const label = (d, S) => d.type === 'escalonado' ? d.tiers.map(t => `${t.qty}${t === d.tiers[d.tiers.length - 1] ? '+' : ''} = ${t.pct}%`).join(' · ') : d.type === 'porcentaje' ? `${d.value}% de descuento` : d.type === 'fijo' ? `${money(d.value, S)} de descuento` : d.type === 'bxgy' ? `Lleva ${d.buyQty} y llévate ${d.getQty}` : 'Envío gratis';
const live = d => d.active && (!d.startsAt || new Date(d.startsAt) <= new Date()) && (!d.endsAt || new Date(d.endsAt) >= new Date());
const toLocal = iso => iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';

// Los 4 tipos de Shopify, más el escalonado de Nexlora.
export const KINDS = [
  { id: 'producto', icon: Percent, title: 'Monto de descuento en productos', text: 'Un % o un valor menos en colecciones o productos que elijas.', cls: 'producto' },
  { id: 'bxgy', icon: Gift, title: 'Compra X y lleva Y', text: '2x1, 3x2 o la segunda unidad con descuento.', cls: 'producto' },
  { id: 'pedido', icon: ShoppingBag, title: 'Monto de descuento en el pedido', text: 'Un % o un valor menos en todo el carrito.', cls: 'pedido' },
  { id: 'envio', icon: Truck, title: 'Envío gratis', text: 'Con código o automático desde un monto, por departamento.', cls: 'envio' },
  { id: 'escalonado', icon: Layers, title: 'Escalonado por cantidad', text: 'Entre más unidades, más % en todas (preventas, combos).', cls: 'producto' },
];
export const kindOf = d => d.type === 'escalonado' ? 'escalonado' : d.type === 'bxgy' ? 'bxgy' : d.type === 'envio' ? 'envio' : (d.scope && d.scope !== 'todo') ? 'producto' : 'pedido';

export default function Discounts({ sub, id }) {
  if (sub === 'nuevo') return <DiscountEdit key={location.hash} />;
  if (sub === 'editar') return <DiscountEdit key={id} id={id} />;
  if (sub === 'escalonados') return <TieredPage focus={id} />;
  if (sub === 'personales') return <PersonalPage />;
  // Las direcciones viejas (#/descuentos/codigos y /automaticos) siguen funcionando como filtros.
  return <DiscountList initial={sub === 'codigos' ? 'codigo' : sub === 'automaticos' ? 'auto' : 'todos'} />;
}

function DiscountList({ initial }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const [filter, setFilter] = useState(initial);
  const [q, setQ] = useState('');
  const [picker, setPicker] = useState(false);
  const all = state.discounts.filter(d => !d.personal);
  const status = d => dStatus(d)[0];
  const FILTERS = [
    { id: 'todos', label: 'Todos', test: () => true },
    { id: 'activo', label: 'Activos', test: d => status(d) === 'activo' },
    { id: 'programado', label: 'Programados', test: d => status(d) === 'programado' },
    { id: 'apagado', label: 'Apagados', test: d => status(d) === 'apagado' },
    { id: 'vencido', label: 'Vencidos o agotados', test: d => ['vencido', 'agotado'].includes(status(d)) },
    { id: 'codigo', label: 'Con código', test: d => !!d.code },
    { id: 'auto', label: 'Automáticos', test: d => !d.code },
  ];
  const f = FILTERS.find(x => x.id === filter) || FILTERS[0];
  const nq = q.trim().toLowerCase();
  const list = all.filter(f.test).filter(d => !nq || `${d.code || ''} ${d.title || ''} ${describe(d, state)}`.toLowerCase().includes(nq));
  const ordersWith = d => state.orders.filter(o => o.payment !== 'cancelado' && (d.code ? o.code && o.code.toUpperCase() === d.code.toUpperCase() : o.autoId === d.id || o.autoShipId === d.id || (d.type === 'escalonado' && (o.tierDiscount || 0) > 0)));
  const usedOrders = state.orders.filter(o => o.payment !== 'cancelado' && (o.discount || 0) > 0);
  const given = usedOrders.reduce((a, o) => a + (o.discount || 0), 0);
  const open = d => { location.hash = d.type === 'escalonado' ? '#/descuentos/escalonados/' + d.id : '#/descuentos/editar/' + d.id; };
  const missing = PRESETS.filter(p => !presetExists(state, p));
  const addAll = () => mutate(st => { for (const p of PRESETS) if (!presetExists(st, p)) st.discounts.unshift(buildPreset(st, p)); });
  return (
    <div className="page">
      <PageHead title="Descuentos" subtitle="Lo que ve el cliente es lo que se cobra: el mismo cálculo en tienda, carrito, checkout y chat."
        actions={<><a className="btn" href="#/descuentos/personales">Códigos personales</a><Btn variant="primary" icon={Plus} onClick={() => setPicker(true)}>Crear descuento</Btn></>} />
      <div className="stat-strip">
        <div><span>Activos ahora</span><b>{all.filter(d => status(d) === 'activo').length}</b><small>de {all.length} descuentos</small></div>
        <div><span>Pedidos con descuento</span><b>{usedOrders.length}</b><small>{state.orders.length ? Math.round(usedOrders.length / state.orders.length * 100) : 0} % de los pedidos</small></div>
        <div><span>Ventas con descuento</span><b>{money(usedOrders.reduce((a, o) => a + o.total, 0), S)}</b></div>
        <div><span>Descuento regalado</span><b>{money(given, S)}</b></div>
      </div>

      {missing.length > 0 && <Presets missing={missing} addAll={addAll} />}

      <Card pad={false}>
        <div className="dl-tools">
          <div className="dl-filters" role="tablist">{FILTERS.map(x => <button key={x.id} role="tab" aria-selected={filter === x.id} className={filter === x.id ? 'on' : ''} onClick={() => setFilter(x.id)}>{x.label} <span>{all.filter(x.test).length}</span></button>)}</div>
          <label className="dl-search"><Search size={15} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por código o nombre" aria-label="Buscar descuentos" /></label>
        </div>
        {list.length ? <div className="table-wrap"><table className="table dl-table"><thead><tr><th>Descuento</th><th>Estado</th><th>Tipo</th><th>Se combina con</th><th>Usos</th><th className="r">Ventas</th><th>Activo</th><th /></tr></thead>
          <tbody>{list.map(d => {
            const os = ordersWith(d);
            const K = KINDS.find(k => k.id === kindOf(d));
            return (
              <tr key={d.id} onClick={() => open(d)}>
                <td>
                  {d.code ? <><b className="mono">{d.code}</b> <button className="icon-btn" aria-label={`Copiar ${d.code}`} title="Copiar" onClick={e => { e.stopPropagation(); navigator.clipboard?.writeText(d.code); }}><Copy size={13} /></button></> : <b>{d.title || 'Sin nombre'}</b>}
                  <div className="muted sm">{d.code ? 'Código' : 'Automático'} · {describe(d, state)}</div>
                </td>
                <td><Badge tone={dStatus(d)[1]}>{status(d)}</Badge>{d.endsAt && status(d) !== 'vencido' ? <div className="muted sm">hasta {fmtDate(d.endsAt)}</div> : null}</td>
                <td><span className="dl-kind"><K.icon size={14} />{K.title}</span></td>
                <td className="muted sm">{d.type === 'escalonado' ? (d.combinable ? 'Códigos' : 'Ninguno (recomendado)') : combosText(d)}</td>
                <td>{d.uses || 0}{d.limit ? <><span className="muted"> / {d.limit}</span><div className="mini-bar"><i style={{ width: Math.min(100, (d.uses || 0) / d.limit * 100) + '%' }} /></div></> : ''}</td>
                <td className="r">{os.length ? <><b>{money(os.reduce((a, o) => a + o.total, 0), S)}</b><div className="muted sm">{os.length} pedidos</div></> : <span className="muted">—</span>}</td>
                <td onClick={e => e.stopPropagation()}><Toggle checked={d.active} onChange={v => mutate(st => { st.discounts.find(x => x.id === d.id).active = v; })} /></td>
                <td className="r" onClick={e => e.stopPropagation()}><button className="icon-btn" aria-label={'Eliminar ' + (d.code || d.title)} onClick={() => confirm('¿Eliminar este descuento? Los pedidos que ya lo usaron no cambian.') && mutate(st => { st.discounts = st.discounts.filter(x => x.id !== d.id); })}><Trash2 size={16} /></button></td>
              </tr>
            );
          })}</tbody></table></div>
          : <Empty title={all.length ? 'Ningún descuento con ese filtro' : 'Todavía no hay descuentos'} text={all.length ? 'Prueba con otro filtro o borra la búsqueda.' : 'Agrega las plantillas de arriba o crea uno nuevo.'} />}
      </Card>
      <p className="muted sm">Si hay varias promociones automáticas de productos o del pedido, se aplica la que más le ahorra al cliente. Un código se suma a la automática solo si los dos se combinan; si no, queda el que más ahorra.</p>
      {picker && <KindPicker onClose={() => setPicker(false)} />}
    </div>
  );
}

function Presets({ missing, addAll }) {
  const { state, mutate } = useStore();
  const [open, setOpen] = useState(state.discounts.filter(d => !d.personal).length < 4);
  const use = p => { const d = buildPreset(state, p); mutate(st => { st.discounts.unshift(d); }); location.hash = d.type === 'escalonado' ? '#/descuentos/escalonados/' + d.id : '#/descuentos/editar/' + d.id; };
  return (
    <Card className="dl-presets" title={<span className="row" style={{ gap: 8 }}><Sparkles size={16} /> Plantillas listas para usar</span>}
      actions={<><Btn onClick={() => setOpen(!open)}>{open ? 'Ocultar' : `Ver ${missing.length}`}</Btn><Btn variant="primary" icon={Plus} onClick={addAll}>Agregar todas (apagadas)</Btn></>}>
      <p className="muted sm" style={{ marginTop: 0 }}>Los descuentos que más se usan en Shopify, ya armados. Entran <b>apagados</b>: no cambian ningún precio hasta que revises cada uno y lo actives.</p>
      {open && <div className="dl-preset-grid">{missing.map(p => (
        <div key={p.id} className="dl-preset">
          <Badge tone={p.group === 'Código' ? 'blue' : 'green'}>{p.group}</Badge>
          <b>{p.title}</b><span>{p.text}</span>
          <Btn onClick={() => use(p)}>Usar y revisar</Btn>
        </div>
      ))}</div>}
    </Card>
  );
}

export function KindPicker({ onClose }) {
  const { state, mutate } = useStore();
  const pick = k => {
    if (k.id === 'escalonado') {
      const d = { id: uid('d'), code: '', title: 'Nuevo escalonado', type: 'escalonado', automatic: true, active: false, collections: [state.collections[0]?.id].filter(Boolean), tiers: [{ qty: 1, pct: 10 }, { qty: 2, pct: 15 }, { qty: 3, pct: 20 }], startsAt: new Date().toISOString(), endsAt: null, combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 };
      mutate(st => { st.discounts.unshift(d); });
      location.hash = '#/descuentos/escalonados/' + d.id;
    } else location.hash = '#/descuentos/nuevo?clase=' + k.id;
    onClose();
  };
  return (
    <div className="modal-bg" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal dl-picker" role="dialog" aria-label="Elegir tipo de descuento">
        <div className="modal-h"><h3>Elige el tipo de descuento</h3><button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
        <div className="dl-kinds">{KINDS.map(k => (
          <button key={k.id} onClick={() => pick(k)}>
            <k.icon size={20} /><span><b>{k.title}</b><small>{k.text}</small></span><em>{k.id === 'escalonado' ? 'Automático' : k.id === 'envio' ? 'Código o automático' : 'Código o automático'}</em>
          </button>
        ))}</div>
        <p className="muted sm" style={{ marginBottom: 0 }}><Check size={13} /> Cada uno trae combinaciones, mínimo de compra, límite de usos y fechas, como en Shopify.</p>
      </div>
    </div>
  );
}

// ---------- Escalonados (automáticos por colección) ----------
function TieredPage({ focus }) {
  const { state, mutate } = useStore();
  const list = state.discounts.filter(d => d.type === 'escalonado').sort((a, b) => (b.id === focus) - (a.id === focus));
  const add = () => mutate(st => st.discounts.unshift({ id: uid('d'), code: '', title: 'Nuevo escalonado', type: 'escalonado', automatic: true, active: false, collections: [state.collections[0]?.id].filter(Boolean), tiers: [{ qty: 1, pct: 10 }, { qty: 2, pct: 15 }, { qty: 3, pct: 20 }], startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 7 * 864e5).toISOString(), combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 }));
  return (
    <div className="page">
      <PageHead back="#/descuentos" title="Escalonados por cantidad" subtitle="Entre más unidades de las colecciones elegidas, más descuento en todas." actions={<Btn variant="primary" icon={Plus} onClick={add}>Crear escalonado</Btn>} />
      <div className="stack">
        <Card><p className="muted sm" style={{ margin: 0 }}><Layers size={14} /> Como una preventa: la tienda muestra el precio con descuento, la tabla de escalones y la barra «agrega 1 más» en tarjetas, ficha y carrito, y el checkout lo cobra igual. No usa el precio de comparación, así nunca hay doble descuento. Al vencer, todo vuelve solo a la normalidad.</p></Card>
        {!list.length && <Card><Empty title="Sin escalonados" text="Crea uno para una preventa o un combo." /></Card>}
        {list.map(d => {
          const edit = fn => mutate(st => fn(st.discounts.find(x => x.id === d.id)));
          return (
            <Card key={d.id} className={d.id === focus ? 'dl-focus' : ''} title={d.title} actions={<>{live(d) ? <Badge tone="green">en vivo</Badge> : d.active ? <Badge tone="yellow">programado / vencido</Badge> : <Badge>apagado</Badge>}<Toggle checked={d.active} onChange={v => edit(x => { x.active = v; })} /></>}>
              <div className="grid-2">
                <Field label="Nombre (se muestra en la tienda)"><input className="input" value={d.title} onChange={e => edit(x => { x.title = e.target.value; })} /></Field>
                <Field label="Colecciones incluidas">
                  <div className="chips" style={{ margin: 0 }}>{state.collections.map(c => <button key={c.id} className={(d.collections || []).includes(c.id) ? 'on' : ''} onClick={() => edit(x => { x.collections = (x.collections || []).includes(c.id) ? x.collections.filter(y => y !== c.id) : [...(x.collections || []), c.id]; })}>{c.title}</button>)}</div>
                </Field>
                <Field label="Empieza"><input className="input" type="datetime-local" value={toLocal(d.startsAt)} onChange={e => edit(x => { x.startsAt = e.target.value ? new Date(e.target.value).toISOString() : null; })} /></Field>
                <Field label="Termina (opcional, se apaga solo)"><input className="input" type="datetime-local" value={toLocal(d.endsAt)} onChange={e => edit(x => { x.endsAt = e.target.value ? new Date(e.target.value).toISOString() : null; })} /></Field>
              </div>
              <Field label="Escalones">
                <div className="tiers-edit">{(d.tiers || []).map((t, i) => (
                  <div key={i} className="tier-edit"><span>Desde</span><input className="input" type="number" min="1" value={t.qty} onChange={e => edit(x => { x.tiers[i].qty = Math.max(1, +e.target.value); x.tiers.sort((a, b) => a.qty - b.qty); })} aria-label="Unidades" /><span>unid. →</span><input className="input" type="number" min="1" max="90" value={t.pct} onChange={e => edit(x => { x.tiers[i].pct = +e.target.value; })} aria-label="Porcentaje" /><span>%</span><button className="icon-btn" onClick={() => edit(x => { x.tiers.splice(i, 1); })} aria-label="Quitar escalón"><Trash2 size={14} /></button></div>
                ))}<Btn icon={Plus} onClick={() => edit(x => { const last = x.tiers[x.tiers.length - 1]; x.tiers.push({ qty: (last?.qty || 0) + 1, pct: (last?.pct || 5) + 5 }); })}>Escalón</Btn></div>
              </Field>
              <div className="row between setting-row"><div><b>Se combina con códigos</b><p className="muted sm">Apagado (recomendado): un código no se suma encima de un producto que ya tiene escalonado.</p></div><Toggle checked={!!d.combinable} onChange={v => edit(x => { x.combinable = v; })} /></div>
              <p className="muted sm">Usado en {d.uses || 0} pedidos. <button className="linkish" onClick={() => confirm('¿Eliminar este escalonado?') && mutate(st => { st.discounts = st.discounts.filter(x => x.id !== d.id); })}>Eliminar</button></p>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function PersonalPage() {
  const { state } = useStore();
  const S = state.settings;
  const list = state.discounts.filter(d => d.personal);
  const origin = o => o?.startsWith('juego:') ? `Juego: ${state.games.find(g => g.id === o.slice(6))?.name}` : o?.startsWith('flujo:') ? `Flujo: ${state.workflows.find(w => w.id === o.slice(6))?.name}` : '—';
  return (
    <div className="page">
      <PageHead back="#/descuentos" title="Códigos personales" subtitle="Se crean solos cuando alguien gana en un juego o pasa por un flujo con el paso «Crear código único». Cada uno es de un solo uso." />
      {!list.length ? <Card><Empty title="Sin códigos personales todavía" text="Aparecerán aquí cuando un juego o un flujo los cree." /></Card> : (
        <Card pad={false}>
          <div className="table-wrap"><table className="table"><thead><tr><th>Código</th><th>Premio</th><th>De dónde salió</th><th>Para</th><th>Estado</th></tr></thead>
            <tbody>{list.map(d => (
              <tr key={d.id}><td><b className="mono">{d.code}</b></td><td>{label(d, S)}</td><td className="muted sm">{origin(d.origin)}</td><td>{state.customers.find(c => c.id === d.contactId)?.name || 'Sin contacto'}</td>
                <td>{d.uses ? <Badge tone="green">canjeado</Badge> : d.endsAt && new Date(d.endsAt) < new Date() ? <Badge>vencido</Badge> : <Badge tone="blue">vigente{d.endsAt ? ` hasta ${new Date(d.endsAt).toLocaleDateString('es-CO')}` : ''}</Badge>}</td></tr>
            ))}</tbody></table></div>
        </Card>
      )}
    </div>
  );
}

export { CLASS_LABEL, dClass };
