import React, { useState } from 'react';
import { ShoppingCart, FilePlus, Printer, MessageCircle, ShieldAlert, Check, X, Truck, RotateCcw, Ban, Copy, History, Download } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { orderRisk, orderProfit, attributedSource, sourceLabel } from '../commerce/pricing.js';
import { onOrderPaid, log, render } from '../crm/engine.js';
import { Card, Badge, PageHead, Tabs, Btn, Soon, Empty, statusTone, TagPicker } from '../ui.jsx';
import IndexFilters, { opt, daysAgo } from './IndexFilters.jsx';
import { CARRIERS, ship, deliver, cancel, refund, refundable, note } from './orderOps.js';
import { statusLink, trackUrl } from '../commerce/tracking.js';
import DraftOrder, { DraftList } from './DraftOrder.jsx';
import { toCsv, download } from './csv.js';
import PrintOrders from './PrintOrders.jsx';
import { InvoiceList } from './Invoices.jsx';

export default function Orders({ id, sub }) {
  if (id === 'nuevo') return <DraftOrder />;
  if (id === 'imprimir') return <PrintOrders />;
  if (id === 'borradores' && sub) return <DraftOrder key={sub} id={sub} />;
  if (id === 'borradores' || id === 'abandonados' || id === 'comprobantes') return <OrderList view={id} />;
  if (id) return <OrderDetail key={id} id={id} />;
  return <OrderList view="pedidos" />;
}

const riskTone = l => ({ bajo: 'green', medio: 'yellow', alto: 'red' }[l]);
export const PAY_NAMES = { wompi: 'En línea (Wompi)', contraentrega: 'Contra entrega', transferencia: 'Transferencia', whatsapp: 'Acordar por WhatsApp', tarjeta: 'Tarjeta', efectivo: 'Efectivo', 'tarjeta de regalo': 'Tarjeta de regalo' };

function waLink(state, o) {
  const c = state.customers.find(x => x.id === o.customerId);
  const S = state.settings;
  const text = render(S.cod?.confirmTemplate || 'Hola {{nombre}}, confirma tu pedido #{{pedido}}.', { nombre: (c?.name || '').split(' ')[0], tienda: S.storeName, pedido: o.number, total: money(o.total, S), ciudad: o.city || c?.city || '' });
  const phone = String(c?.phone || '').replace(/\D/g, '');
  return `https://wa.me/${phone.length === 10 ? '57' + phone : phone}?text=${encodeURIComponent(text)}`;
}

function OrderList({ view }) {
  const { state, mutate } = useStore();
  const [sel, setSel] = useState([]);
  const S = state.settings;
  const q0 = new URLSearchParams(location.hash.split('?')[1] || '').get('f');
  const setView = v => { location.hash = v === 'pedidos' ? '#/pedidos' : '#/pedidos/' + v; };
  const cust = id => state.customers.find(c => c.id === id);
  const prod = id => state.products.find(p => p.id === id);
  const codOf = o => (o.paymentMethod === 'contraentrega' ? o.codStatus || 'por-confirmar' : 'no');
  const riskOf = o => (o.paymentMethod === 'contraentrega' && o.codStatus === 'por-confirmar' ? orderRisk(state, o).level : 'ninguno');
  const units = o => o.items.reduce((a, i) => a + i.qty, 0);
  const filters = [
    { key: 'payment', label: 'Estado del pago', options: opt(() => state.orders.map(o => o.payment), v => ({ pagado: 'Pagado', pendiente: 'Pendiente', reembolsado: 'Reembolsado' }[v] || v)), test: (o, v) => v.includes(o.payment) },
    { key: 'fulfillment', label: 'Estado de preparación', options: opt(() => ['sin preparar', 'preparado', 'enviado', 'entregado'], v => v[0].toUpperCase() + v.slice(1)), test: (o, v) => v.includes(o.fulfillment) },
    { key: 'cod', label: 'Contra entrega', options: () => [{ value: 'por-confirmar', label: 'Por confirmar' }, { value: 'confirmado', label: 'Confirmado' }, { value: 'rechazado', label: 'Rechazado' }, { value: 'no', label: 'No es contra entrega' }], test: (o, v) => v.includes(codOf(o)) },
    { key: 'method', label: 'Método de pago', options: opt(() => state.orders.map(o => o.paymentMethod), v => PAY_NAMES[v] || v), test: (o, v) => v.includes(o.paymentMethod) },
    { key: 'channel', label: 'Canal de venta', options: opt(() => state.orders.map(o => o.channel)), test: (o, v) => v.includes(o.channel) },
    { key: 'date', label: 'Fecha', single: true, options: () => [{ value: 1, label: 'Hoy' }, { value: 7, label: 'Últimos 7 días' }, { value: 30, label: 'Últimos 30 días' }, { value: 90, label: 'Últimos 90 días' }], test: (o, v) => daysAgo(o.createdAt) <= (v[0] === 1 ? new Date().getHours() / 24 + 0.0001 : v[0]) },
    { key: 'product', label: 'Producto', options: () => state.products.map(p => ({ value: p.id, label: p.title })), test: (o, v) => o.items.some(i => v.includes(i.productId)) },
    { key: 'supplier', label: 'Proveedor', options: () => (state.suppliers || []).map(x => ({ value: x.id, label: x.name, dot: x.color })), test: (o, v) => o.items.some(i => v.includes(prod(i.productId)?.supplierId)) },
    { key: 'city', label: 'Ciudad', options: opt(() => state.orders.map(o => o.city || cust(o.customerId)?.city)), test: (o, v) => v.includes(o.city || cust(o.customerId)?.city) },
    { key: 'risk', label: 'Riesgo de devolución', options: () => [{ value: 'alto', label: 'Alto' }, { value: 'medio', label: 'Medio' }, { value: 'bajo', label: 'Bajo' }], test: (o, v) => v.includes(riskOf(o)) },
    { key: 'total', label: 'Total', range: true, get: o => o.total, fmt: x => money(x, S), presets: () => [{ label: `Menos de ${money(100000, S)}`, hi: 99999 }, { label: `${money(100000, S)} – ${money(300000, S)}`, lo: 100000, hi: 300000 }, { label: `Más de ${money(300000, S)}`, lo: 300001 }] },
    { key: 'tags', label: 'Etiquetas', options: opt(() => state.orders.flatMap(o => o.tags || [])), test: (o, v) => v.some(t => (o.tags || []).includes(t)) },
  ];
  const sorts = [
    { key: 'date', label: 'Fecha', get: o => o.createdAt, asc: 'Más antiguos', desc: 'Más recientes', dir: 'desc' },
    { key: 'number', label: 'Número de pedido', get: o => o.number, asc: 'Menor a mayor', desc: 'Mayor a menor', dir: 'desc' },
    { key: 'total', label: 'Total', get: o => o.total, asc: 'Menor a mayor', desc: 'Mayor a menor', dir: 'desc' },
    { key: 'customer', label: 'Cliente', get: o => cust(o.customerId)?.name || '', asc: 'A-Z', desc: 'Z-A', dir: 'asc' },
    { key: 'items', label: 'Artículos', get: units, asc: 'Menos', desc: 'Más', dir: 'desc' },
  ];
  const views = [
    { id: 'por-confirmar', label: 'Por confirmar', applied: { cod: ['por-confirmar'] } },
    { id: 'sin-preparar', label: 'Por preparar', applied: { fulfillment: ['sin preparar'] } },
    { id: 'sin-pagar', label: 'Sin pagar', applied: { payment: ['pendiente'] } },
    { id: 'preparados', label: 'Preparados', applied: { fulfillment: ['preparado'] } },
    { id: 'enviados', label: 'En camino', applied: { fulfillment: ['enviado'] } },
    { id: 'entregados', label: 'Entregados', applied: { fulfillment: ['entregado'] } },
  ];
  const paid = state.orders.filter(o => o.payment === 'pagado');
  const bulkOrders = what => {
    let skipped = 0;
    mutate(st => {
      for (const o of st.orders) {
        if (!sel.includes(o.id) || o.fulfillment === 'cancelado') continue;
        if (what === 'pagado' && o.payment === 'pendiente') { o.payment = 'pagado'; note(o, 'Pago registrado (acción masiva).'); onOrderPaid(st, o); }
        if (what === 'preparado' && o.fulfillment === 'sin preparar') { if (o.codStatus === 'por-confirmar') { skipped++; continue; } o.fulfillment = 'preparado'; note(o, 'Marcado como preparado.'); }
        if (what === 'enviado' && ['sin preparar', 'preparado'].includes(o.fulfillment)) { if (o.codStatus === 'por-confirmar') { skipped++; continue; } ship(st, o.id, { carrier: st.settings.lastCarrier || '', tracking: '' }); }
        if (what === 'entregado' && o.fulfillment === 'enviado') deliver(st, o.id);
      }
    });
    if (skipped) alert(`${skipped} pedido${skipped === 1 ? '' : 's'} contra entrega sin confirmar se dejaron igual: confírmalos primero.`);
    setSel([]);
  };
  const last30 = state.orders.filter(o => daysAgo(o.createdAt) <= 30);
  return (
    <div className="page">
      <PageHead title="Pedidos" actions={<><Btn icon={Download} onClick={() => exportOrders(state)}>Exportar</Btn><a className="btn primary" href="#/pedidos/nuevo"><FilePlus size={16} />Crear pedido</a></>} />
      <Tabs className="subnav-tabs" value={view} onChange={setView} tabs={[{ id: 'pedidos', label: 'Pedidos', count: state.orders.length }, { id: 'borradores', label: 'Borradores' }, { id: 'comprobantes', label: 'Comprobantes' }, { id: 'abandonados', label: 'Checkouts sin terminar', count: (state.events || []).filter(e => e.type === 'checkout_iniciado').length }]} />
      {view === 'pedidos' && <>
        <div className="stat-strip">
          <div><span>Pedidos (30 días)</span><b>{last30.length}</b></div>
          <div><span>Artículos pedidos</span><b>{last30.reduce((a, o) => a + units(o), 0)}</b></div>
          <div><span>Ventas pagadas</span><b>{money(paid.reduce((a, o) => a + o.total, 0), S)}</b></div>
          <div><span>Por preparar</span><b>{state.orders.filter(o => o.fulfillment === 'sin preparar').length}</b></div>
          <div><span>Por confirmar</span><b>{state.orders.filter(o => codOf(o) === 'por-confirmar').length}</b></div>
        </div>
        <Card pad={false} className="ix-card">
          <IndexFilters entity="pedidos" pinned={['payment', 'fulfillment', 'date', 'cod', 'channel']} items={state.orders} filters={filters} sorts={sorts} views={views} initialView={q0} placeholder="Buscar por número, cliente, producto o ciudad"
            search={o => ['#' + o.number, o.number, cust(o.customerId)?.name, cust(o.customerId)?.phone, o.city, o.channel, ...o.items.map(i => i.title), ...(o.tags || [])].join(' ')}>
            {list => list.length ? (<>
              {sel.length > 0 && <div className="bulk bulk2">
                <b>{sel.length} seleccionado{sel.length === 1 ? '' : 's'}</b>
                <Btn onClick={() => bulkOrders('pagado')}>Marcar pagados</Btn>
                <Btn onClick={() => bulkOrders('preparado')}>Marcar preparados</Btn>
                <Btn onClick={() => bulkOrders('enviado')}>Marcar enviados</Btn>
                <Btn onClick={() => bulkOrders('entregado')}>Marcar entregados</Btn>
                <a className="btn" href={'#/pedidos/imprimir?ids=' + sel.join(',')}><Printer size={15} />Lista de empaque</a>
                <a className="btn" href={'#/pedidos/imprimir?tipo=factura&ids=' + sel.join(',')}><Printer size={15} />Comprobantes</a>
                <Btn icon={Download} onClick={() => exportOrders(state, sel)}>Exportar</Btn>
                <Btn onClick={() => setSel([])}>Quitar selección</Btn>
              </div>}
              <div className="table-wrap"><table className="table ix-table">
                <thead><tr><th style={{ width: 32 }}><input type="checkbox" aria-label="Seleccionar todos" checked={sel.length > 0 && list.every(o => sel.includes(o.id))} onChange={e => setSel(e.target.checked ? list.map(o => o.id) : [])} /></th><th>Pedido</th><th>Fecha</th><th>Cliente</th><th>Artículos</th><th>Canal</th><th>Pago</th><th>Preparación</th><th className="r">Total</th></tr></thead>
                <tbody>{list.map(o => {
                  const r = riskOf(o) !== 'ninguno' ? riskOf(o) : null;
                  return (
                    <tr key={o.id} className={sel.includes(o.id) ? 'sel' : ''} onClick={() => (location.hash = '#/pedidos/' + o.id)}>
                      <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={'Seleccionar pedido ' + o.number} checked={sel.includes(o.id)} onChange={e => setSel(e.target.checked ? [...sel, o.id] : sel.filter(x => x !== o.id))} /></td>
                      <td className="nowrap"><a className="row-link" href={'#/pedidos/' + o.id} onClick={e => e.stopPropagation()}><b>#{o.number}</b></a>{(o.tags || []).length > 0 && <span className="tag-dot" title={o.tags.join(', ')}>★</span>}</td>
                      <td className="muted nowrap">{fmtDate(o.createdAt)}</td>
                      <td><div>{cust(o.customerId)?.name || '—'}</div><div className="muted sm">{o.city || cust(o.customerId)?.city}</div></td>
                      <td><div className="thumbs">{o.items.slice(0, 3).map((i, k) => <img key={k} src={i.image || prod(i.productId)?.image} alt="" title={i.title} loading="lazy" />)}<span className="muted sm">{units(o)} {units(o) === 1 ? 'artículo' : 'artículos'}</span></div></td>
                      <td className="muted nowrap">{o.channel}{attributedSource(o) && <div className="sm">vía {sourceLabel(o.utm.source)}</div>}</td>
                      <td>{o.paymentMethod === 'contraentrega' ? <Badge tone={o.codStatus === 'confirmado' ? 'green' : o.codStatus === 'rechazado' ? 'gray' : 'yellow'}>{o.codStatus === 'confirmado' ? 'contra entrega ✓' : o.codStatus === 'rechazado' ? 'rechazado' : 'por confirmar'}</Badge> : <Badge tone={statusTone(o.payment)}>{o.payment}</Badge>}<div className="muted sm">{PAY_NAMES[o.paymentMethod] || o.paymentMethod}</div></td>
                      <td>{r ? <Badge tone={riskTone(r)}>riesgo {r}</Badge> : <Badge tone={statusTone(o.fulfillment)}>{o.fulfillment}</Badge>}</td>
                      <td className="r"><b>{money(o.total, S)}</b></td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            </>) : <Empty title="Ningún pedido coincide" text="Prueba quitando un filtro o cambiando la búsqueda." />}
          </IndexFilters>
        </Card>
      </>}
      {view === 'borradores' && <DraftList />}
      {view === 'abandonados' && <Abandoned />}
      {view === 'comprobantes' && <InvoiceList />}
    </div>
  );
}

function Abandoned() {
  const { state } = useStore();
  const evs = (state.events || []).filter(e => e.type === 'checkout_iniciado');
  if (!evs.length) return <Card><Empty icon={ShoppingCart} title="Sin checkouts abandonados" text="Cuando alguien deja su correo o celular en el checkout y no compra, aparece aquí y entra al flujo «Carrito abandonado»." /></Card>;
  return (
    <Card pad={false}><table className="table"><thead><tr><th>Cuándo</th><th>Contacto</th><th>Productos</th><th>Compró después</th></tr></thead>
      <tbody>{evs.map(e => { const c = state.customers.find(x => x.id === e.contactId); const bought = state.orders.some(o => o.customerId === e.contactId && o.createdAt > e.at); return (
        <tr key={e.id} onClick={() => (location.hash = '#/clientes/' + e.contactId)}><td className="muted">{fmtDate(e.at)}</td><td>{c?.name}<div className="muted sm">{c?.phone || c?.email}</div></td><td>{e.data.productos}</td><td>{bought ? <Badge tone="green">sí</Badge> : <Badge tone="yellow">en el flujo</Badge>}</td></tr>
      ); })}</tbody></table></Card>
  );
}

function OrderDetail({ id }) {
  const { state, mutate } = useStore();
  const o = state.orders.find(x => x.id === id);
  if (!o) return <div className="page"><Empty title="Pedido no encontrado" action={<a href="#/pedidos" className="btn">Volver</a>} /></div>;
  const c = state.customers.find(x => x.id === o.customerId);
  const S = state.settings;
  const set = patch => mutate(st => Object.assign(st.orders.find(x => x.id === id), patch));
  const markPaid = () => mutate(st => { const x = st.orders.find(y => y.id === id); x.payment = 'pagado'; note(x, 'Pago registrado.'); onOrderPaid(st, x); });
  const [rf, setRf] = useState(false);
  const [msg, setMsg] = useState('');
  const cod = (status) => mutate(st => { const x = st.orders.find(y => y.id === id); x.codStatus = status; log(st, status === 'confirmado' ? 'contraentrega_confirmada' : 'contraentrega_rechazada', x.customerId, { pedido: x.number }); if (status === 'rechazado') x.fulfillment = 'cancelado'; });
  const risk = o.paymentMethod === 'contraentrega' ? orderRisk(state, o) : null;
  const pf = orderProfit(state, o);
  const att = attributedSource(o);
  const again = () => { location.hash = '#/pedidos/nuevo?de=' + o.id; };
  const doCancel = () => { const r = prompt('¿Por qué se cancela? (opcional)', o.paymentMethod === 'contraentrega' ? 'No contestó / rechazó' : ''); if (r === null) return; mutate(st => cancel(st, id, { reason: r })); };
  const tlist = [...(o.timeline || []), { at: o.createdAt, text: `Pedido creado por ${o.channel || 'la tienda'}.`, by: 'Sistema' }];
  return (
    <div className="page">
      <PageHead back="#/pedidos" title={`Pedido #${o.number}`} subtitle={`${fmtDate(o.createdAt)} · ${o.channel}${o.paymentMethod ? ' · ' + (PAY_NAMES[o.paymentMethod] || o.paymentMethod) : ''}`}
        actions={<>{!['cancelado', 'enviado', 'entregado'].includes(o.fulfillment) && <Btn icon={Ban} variant="danger" onClick={doCancel}>Cancelar</Btn>}<Btn icon={Copy} onClick={again}>Pedir de nuevo</Btn><a className="btn" href={'#/pedidos/imprimir?ids=' + o.id}><Printer size={16} />Imprimir</a>{c?.phone && <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${c.phone.replace(/\D/g, '').replace(/^3/, '573')}?text=${encodeURIComponent(`Hola ${c.name.split(' ')[0]}, tu pedido #${o.number} está ${o.fulfillment}.`)}`}><MessageCircle size={16} />WhatsApp</a>}</>} />
      <div className="grid-main">
        <div className="stack">
          {risk && o.codStatus === 'por-confirmar' && (
            <Card title="Confirmar antes de despachar" actions={<Badge tone={riskTone(risk.level)}>riesgo {risk.level} · {risk.score}/100</Badge>}>
              {risk.reasons.length ? <ul className="reasons">{risk.reasons.map(r => <li key={r.why}><b>+{r.pts}</b> {r.why}</li>)}</ul> : <p className="muted">Sin señales de riesgo.</p>}
              <div className="row">
                <a className="btn primary" href={waLink(state, o)} target="_blank" rel="noreferrer"><MessageCircle size={16} />Confirmar por WhatsApp</a>
                <Btn icon={Check} onClick={() => cod('confirmado')}>Confirmó</Btn>
                <Btn icon={X} variant="danger" onClick={() => cod('rechazado')}>Rechazó / no contesta</Btn>
              </div>
            </Card>
          )}
          <Card title="Productos" actions={<Badge tone={statusTone(o.fulfillment)}>{o.fulfillment}</Badge>}>
            {o.items.map((i, k) => <div key={k} className="line"><img src={i.image} alt="" /><div><b>{i.title}</b><div className="muted sm">{money(i.price, S)} × {i.qty}{i.tierOff ? ` · escalonado −${money(i.tierOff, S)}` : ''}</div></div><b>{money(i.price * i.qty - (i.tierOff || 0), S)}</b></div>)}
            <div className="row end" style={{ marginTop: 12 }}>
              {o.fulfillment === 'sin preparar' && o.codStatus !== 'por-confirmar' && <Btn variant="primary" onClick={() => set({ fulfillment: 'preparado' })}>Marcar como preparado</Btn>}
              {o.fulfillment === 'sin preparar' && o.codStatus === 'por-confirmar' && <span className="muted sm">Primero confirma el pedido contra entrega.</span>}
            </div>
          </Card>
          {o.fulfillment === 'preparado' && <ShipCard o={o} c={c} />}
          {['enviado', 'entregado'].includes(o.fulfillment) && <Card title={<><Truck size={15} /> Envío</>} actions={<Badge tone="green">{o.fulfillment === 'entregado' ? 'entregado' : 'en camino'}</Badge>}>
            <p style={{ margin: 0 }}>{o.carrier || 'Sin transportadora'}{o.tracking ? <> · guía <b className="mono">{o.tracking}</b> <button className="icon-btn" aria-label="Copiar guía" onClick={() => navigator.clipboard?.writeText(o.tracking)}><Copy size={14} /></button></> : ''}{trackUrl(o) && <> · <a className="link" href={trackUrl(o)} target="_blank" rel="noreferrer">Rastrear</a></>}</p>
            <p className="muted sm">{o.shippedAt && <>Enviado el {fmtDate(o.shippedAt)}</>}{o.deliveredAt && <> · entregado el {fmtDate(o.deliveredAt)}</>}</p>
            {o.fulfillment === 'enviado' && <div className="row end">
              <Btn onClick={() => mutate(st => deliver(st, id))}>Marcar como entregado</Btn>
              {o.paymentMethod === 'contraentrega' && o.payment !== 'pagado' && <Btn variant="primary" onClick={() => mutate(st => deliver(st, id, { collect: true }))}>Entregado y cobrado</Btn>}
            </div>}
          </Card>}
          <Card title="Pago" actions={<Badge tone={statusTone(o.payment)}>{o.payment}</Badge>}>
            <div className="sum"><span>Subtotal</span><span>{money(o.subtotal, S)}</span></div>
            {o.tierDiscount > 0 && <div className="sum"><span>Descuento escalonado</span><span>−{money(o.tierDiscount, S)}</span></div>}
            {o.autoDiscount > 0 && <div className="sum"><span>{o.autoTitle || 'Promoción automática'}</span><span>−{money(o.autoDiscount, S)}</span></div>}
            {(o.codeDiscount > 0 || (o.discount > 0 && !o.tierDiscount && !o.autoDiscount)) && <div className="sum"><span>Código {o.code}</span><span>−{money(o.codeDiscount ?? o.discount, S)}</span></div>}
            <div className="sum"><span>Envío{o.department ? ` (${o.department})` : ''}</span><span>{o.shipping ? money(o.shipping, S) : 'Gratis'}</span></div>
            <div className="sum total"><span>Total</span><span>{money(o.total, S)}</span></div>
            {o.giftCard && <div className="sum"><span>Pagado con tarjeta de regalo ••••{o.giftCard.last4}</span><span>−{money(o.giftCard.amount, S)}</span></div>}
            {o.giftCard && o.giftCard.amount < o.total && <div className="sum"><span>Por cobrar</span><span>{money(o.total - o.giftCard.amount, S)}</span></div>}
            {(o.refunds || []).map((r, k) => <div key={k} className="sum refund-row"><span>Reembolsado {fmtDate(r.at)}{r.reason ? ` · ${r.reason}` : ''}</span><span>−{money(r.amount, S)}</span></div>)}
            {o.refunded > 0 && <div className="sum total"><span>Neto</span><span>{money(o.total - o.refunded, S)}</span></div>}
            <div className="row end">{o.payment === 'pendiente' && <Btn variant="primary" onClick={markPaid}>{o.paymentMethod === 'contraentrega' ? 'Marcar como cobrado' : 'Marcar como pagado'}</Btn>}{['pagado', 'reembolso parcial'].includes(o.payment) && <Btn icon={RotateCcw} onClick={() => setRf(true)}>Reembolsar</Btn>}</div>
            {rf && <RefundBox o={o} onClose={() => setRf(false)} />}
          </Card>
          <Card title="Ganancia real estimada" actions={<Badge tone={pf.profit > 0 ? 'green' : 'red'}>{Math.round(pf.margin * 100)} % de margen</Badge>}>
            <div className="sum"><span>Venta (sin envío)</span><span>{money(pf.revenue, S)}</span></div>
            <div className="sum"><span>Costo de productos</span><span>−{money(pf.cost, S)}</span></div>
            {pf.shippingPaidByStore > 0 && <div className="sum"><span>Envío que asume la tienda</span><span>−{money(pf.shippingPaidByStore, S)}</span></div>}
            {pf.gateway > 0 && <div className="sum"><span>Comisión de la pasarela</span><span>−{money(pf.gateway, S)}</span></div>}
            {pf.codFee > 0 && <div className="sum"><span>Recaudo contra entrega</span><span>−{money(pf.codFee, S)}</span></div>}
            {pf.returns > 0 && <div className="sum"><span>Devoluciones esperadas ({S.profit?.returnRatePct} %)</span><span>−{money(pf.returns, S)}</span></div>}
            <div className="sum total"><span>Ganancia</span><span>{money(pf.profit, S)}</span></div>
            <p className="muted sm">Los supuestos (comisión, % de devoluciones) se cambian en Configuración → Rentabilidad.</p>
          </Card>
        </div>
        <div className="stack">
          <Card title="Cliente">{c ? <><a className="link" href={'#/clientes/' + c.id}><b>{c.name}</b></a><p className="muted sm">{c.email}<br />{c.phone}<br />{o.address}<br />{o.city}{o.department ? `, ${o.department}` : ''}</p></> : '—'}</Card>
          <TrackCard o={o} c={c} />
          <Card title="Origen">{att ? <p><Badge tone="blue">{sourceLabel(att.source)}</Badge> {att.campaign}<br /><span className="muted sm">Último clic en anuncio, {Math.round((new Date(o.createdAt) - new Date(att.at)) / 864e5)} días antes de comprar.</span></p> : <p className="muted sm">Sin anuncio en los 7 días previos (directo u orgánico).</p>}</Card>
          <Card title="Etiquetas"><TagPicker value={o.tags || []} options={[...new Set(state.orders.flatMap(x => x.tags || []))].sort()} onChange={v => set({ tags: v })} placeholder="regalo, mayorista…" ariaLabel="Etiquetas del pedido" /></Card>
          <Card title="Notas"><textarea className="input" rows={4} value={o.notes || ''} onChange={e => set({ notes: e.target.value })} placeholder="Notas internas del pedido" /></Card>
          <Card title={<><History size={15} /> Historial</>}>
            <div className="row" style={{ flexWrap: 'nowrap', gap: 6, marginBottom: 10 }}><input className="input" value={msg} onChange={e => setMsg(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && msg.trim()) { mutate(st => note(st.orders.find(x => x.id === id), msg.trim())); setMsg(''); } }} placeholder="Escribe un comentario…" aria-label="Comentario" /></div>
            <div className="timeline">{tlist.map((t, k) => <div key={k} className="tl-item"><i /><div><span>{t.text}</span><div className="muted sm">{t.by} · {fmtDate(t.at)}</div></div></div>)}</div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// Enlace de seguimiento que ve el cliente (estado, guía, productos), como en Shopify.
function TrackCard({ o, c }) {
  const { state } = useStore();
  const [copied, setCopied] = useState(false);
  const link = statusLink(o);
  if (!link) return null;
  const d = (c?.phone || '').replace(/\D/g, ''); const to = d.length === 10 ? '57' + d : d;
  const text = `Hola ${(c?.name || '').split(' ')[0]}, aquí puedes ver el estado de tu pedido #${o.number} de ${state.settings.storeName}: ${link}`;
  return (
    <Card title="Seguimiento para el cliente">
      <p className="muted sm" style={{ marginTop: 0 }}>Página privada donde el cliente ve el estado, la guía y sus productos.</p>
      <div className="row" style={{ gap: 6 }}>
        <Btn icon={Copy} onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copiado' : 'Copiar enlace'}</Btn>
        <a className="btn" href={link} target="_blank" rel="noreferrer">Ver</a>
        {to && <a className="btn" href={`https://wa.me/${to}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle size={15} />Enviar</a>}
      </div>
    </Card>
  );
}

// Enviar: transportadora + guía, y avisar al cliente por WhatsApp con la guía.
function ShipCard({ o, c }) {
  const { state, mutate } = useStore();
  const [f, setF] = useState({ carrier: o.carrier || state.settings.lastCarrier || 'Servientrega', tracking: '' });
  const go = notify => {
    mutate(st => { ship(st, o.id, f); st.settings.lastCarrier = f.carrier; });
    if (notify && c?.phone) {
      const d = c.phone.replace(/\D/g, ''); const to = d.length === 10 ? '57' + d : d;
      const text = `¡Hola ${c.name.split(' ')[0]}! Tu pedido #${o.number} de ${state.settings.storeName} ya va en camino 🚚${f.carrier ? ` con ${f.carrier}` : ''}.${f.tracking ? ` Número de guía: ${f.tracking}.` : ''}${o.token ? ` Síguelo aquí: ${statusLink(o)}` : ''} Cualquier duda nos escribes por aquí.`;
      window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    }
  };
  return (
    <Card title={<><Truck size={15} /> Enviar pedido</>}>
      <div className="grid-2">
        <label className="field"><span>Transportadora</span><select className="input" value={f.carrier} onChange={e => setF({ ...f, carrier: e.target.value })}>{CARRIERS.map(x => <option key={x}>{x}</option>)}</select></label>
        <label className="field"><span>Número de guía</span><input className="input" value={f.tracking} onChange={e => setF({ ...f, tracking: e.target.value })} placeholder="Opcional" /></label>
      </div>
      <div className="row end" style={{ marginTop: 10 }}>
        <Btn onClick={() => go(false)}>Marcar como enviado</Btn>
        {c?.phone && <Btn variant="primary" icon={MessageCircle} onClick={() => go(true)}>Enviar y avisar por WhatsApp</Btn>}
      </div>
    </Card>
  );
}

// Reembolso: qué unidades vuelven, cuánto dinero, y si regresan al inventario.
function RefundBox({ o, onClose }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const rows = refundable(o);
  const [qty, setQty] = useState(() => Object.fromEntries(rows.map(r => [r.index, 0])));
  const itemsValue = rows.reduce((a, r) => a + (qty[r.index] || 0) * r.it.price, 0);
  const left = o.total - (o.refunded || 0);
  const [amount, setAmount] = useState('');
  const [putBack, setPutBack] = useState(true);
  const [reason, setReason] = useState('');
  const amt = amount === '' ? Math.min(itemsValue, left) : Number(amount) || 0;
  const go = () => { mutate(st => refund(st, o.id, { lines: rows.map(r => ({ index: r.index, qty: qty[r.index] || 0 })), amount: amt, putBack, reason })); onClose(); };
  return (
    <div className="refund-box">
      <b>Reembolso</b>
      <table className="table"><tbody>{rows.map(r => <tr key={r.index}><td>{r.it.title}<div className="muted sm">{money(r.it.price, S)} · {r.max} por devolver</div></td><td className="r" style={{ width: 120 }}><input className="input num" type="number" min="0" max={r.max} value={qty[r.index]} onChange={e => setQty({ ...qty, [r.index]: Math.max(0, Math.min(r.max, Number(e.target.value) || 0)) })} aria-label={'Unidades de ' + r.it.title} /></td></tr>)}</tbody></table>
      <div className="grid-2">
        <label className="field"><span>Dinero a devolver (máx. {money(left, S)})</span><input className="input" type="number" min="0" max={left} value={amount === '' ? amt : amount} onChange={e => setAmount(e.target.value)} /></label>
        <label className="field"><span>Motivo</span><input className="input" value={reason} onChange={e => setReason(e.target.value)} placeholder="Talla equivocada, llegó dañado…" /></label>
      </div>
      <label className="row" style={{ gap: 8, margin: '8px 0' }}><input type="checkbox" checked={putBack} onChange={e => setPutBack(e.target.checked)} /> Devolver las unidades al inventario</label>
      <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" disabled={amt <= 0 && !Object.values(qty).some(Boolean)} onClick={go}>Reembolsar {money(amt, S)}</Btn></div>
    </div>
  );
}

function exportOrders(state, ids) {
  const cust = id => state.customers.find(c => c.id === id);
  const list = state.orders.filter(o => !ids || ids.includes(o.id)).sort((a, b) => b.number - a.number);
  const rows = [['pedido', 'fecha', 'cliente', 'celular', 'correo', 'ciudad', 'departamento', 'direccion', 'productos', 'unidades', 'subtotal', 'descuento', 'envio', 'total', 'reembolsado', 'pago', 'metodo', 'preparacion', 'transportadora', 'guia', 'canal', 'etiquetas'],
    ...list.map(o => { const c = cust(o.customerId) || {}; return [o.number, (o.createdAt || '').slice(0, 10), c.name, c.phone, c.email, o.city, o.department, o.address, o.items.map(i => `${i.qty} x ${i.title}`).join(' | '), o.items.reduce((a, i) => a + i.qty, 0), o.subtotal, o.discount, o.shipping, o.total, o.refunded || 0, o.payment, o.paymentMethod, o.fulfillment, o.carrier, o.tracking, o.channel, (o.tags || []).join(' ')]; })];
  download('pedidos.csv', toCsv(rows));
}
export { exportOrders };
