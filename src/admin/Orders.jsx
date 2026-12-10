import React, { useState } from 'react';
import { ShoppingCart, FilePlus, Printer, MessageCircle, ShieldAlert, Check, X } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { orderRisk, orderProfit, attributedSource, sourceLabel } from '../commerce/pricing.js';
import { onOrderPaid, log, render } from '../crm/engine.js';
import { Card, Badge, PageHead, Tabs, Btn, Soon, Empty, statusTone } from '../ui.jsx';
import IndexFilters, { opt, daysAgo } from './IndexFilters.jsx';

export default function Orders({ id }) {
  if (id === 'borradores' || id === 'abandonados') return <OrderList view={id} />;
  if (id) return <OrderDetail id={id} />;
  return <OrderList view="pedidos" />;
}

const riskTone = l => ({ bajo: 'green', medio: 'yellow', alto: 'red' }[l]);
export const PAY_NAMES = { contraentrega: 'Contra entrega', transferencia: 'Transferencia', whatsapp: 'Acordar por WhatsApp', tarjeta: 'Tarjeta' };

function waLink(state, o) {
  const c = state.customers.find(x => x.id === o.customerId);
  const S = state.settings;
  const text = render(S.cod?.confirmTemplate || 'Hola {{nombre}}, confirma tu pedido #{{pedido}}.', { nombre: (c?.name || '').split(' ')[0], tienda: S.storeName, pedido: o.number, total: money(o.total, S), ciudad: o.city || c?.city || '' });
  const phone = String(c?.phone || '').replace(/\D/g, '');
  return `https://wa.me/${phone.length === 10 ? '57' + phone : phone}?text=${encodeURIComponent(text)}`;
}

function OrderList({ view }) {
  const { state } = useStore();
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
    { key: 'fulfillment', label: 'Estado de preparación', options: opt(() => ['sin preparar', 'preparado', 'enviado'], v => v[0].toUpperCase() + v.slice(1)), test: (o, v) => v.includes(o.fulfillment) },
    { key: 'cod', label: 'Contra entrega', options: () => [{ value: 'por-confirmar', label: 'Por confirmar' }, { value: 'confirmado', label: 'Confirmado' }, { value: 'rechazado', label: 'Rechazado' }, { value: 'no', label: 'No es contra entrega' }], test: (o, v) => v.includes(codOf(o)) },
    { key: 'method', label: 'Método de pago', options: opt(() => state.orders.map(o => o.paymentMethod), v => PAY_NAMES[v] || v), test: (o, v) => v.includes(o.paymentMethod) },
    { key: 'channel', label: 'Canal de venta', options: opt(() => state.orders.map(o => o.channel)), test: (o, v) => v.includes(o.channel) },
    { key: 'date', label: 'Fecha', single: true, options: () => [{ value: 1, label: 'Hoy' }, { value: 7, label: 'Últimos 7 días' }, { value: 30, label: 'Últimos 30 días' }, { value: 90, label: 'Últimos 90 días' }], test: (o, v) => daysAgo(o.createdAt) <= (v[0] === 1 ? new Date().getHours() / 24 + 0.0001 : v[0]) },
    { key: 'product', label: 'Producto', options: () => state.products.map(p => ({ value: p.id, label: p.title })), test: (o, v) => o.items.some(i => v.includes(i.productId)) },
    { key: 'supplier', label: 'Proveedor', options: () => (state.suppliers || []).map(x => ({ value: x.id, label: x.name, dot: x.color })), test: (o, v) => o.items.some(i => v.includes(prod(i.productId)?.supplierId)) },
    { key: 'city', label: 'Ciudad', options: opt(() => state.orders.map(o => o.city || cust(o.customerId)?.city)), test: (o, v) => v.includes(o.city || cust(o.customerId)?.city) },
    { key: 'risk', label: 'Riesgo de devolución', options: () => [{ value: 'alto', label: 'Alto' }, { value: 'medio', label: 'Medio' }, { value: 'bajo', label: 'Bajo' }], test: (o, v) => v.includes(riskOf(o)) },
    { key: 'total', label: 'Total', single: true, options: () => [{ value: 'a', label: `Menos de ${money(100000, S)}` }, { value: 'b', label: `${money(100000, S)} – ${money(300000, S)}` }, { value: 'c', label: `Más de ${money(300000, S)}` }], test: (o, v) => v.includes(o.total < 100000 ? 'a' : o.total <= 300000 ? 'b' : 'c') },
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
    { id: 'enviados', label: 'Enviados', applied: { fulfillment: ['enviado'] } },
  ];
  const paid = state.orders.filter(o => o.payment === 'pagado');
  const last30 = state.orders.filter(o => daysAgo(o.createdAt) <= 30);
  return (
    <div className="page">
      <PageHead title="Pedidos" actions={<Btn icon={FilePlus} onClick={() => setView('borradores')}>Crear pedido</Btn>} />
      <Tabs className="subnav-tabs" value={view} onChange={setView} tabs={[{ id: 'pedidos', label: 'Pedidos', count: state.orders.length }, { id: 'borradores', label: 'Borradores' }, { id: 'abandonados', label: 'Checkouts sin terminar', count: (state.events || []).filter(e => e.type === 'checkout_iniciado').length }]} />
      {view === 'pedidos' && <>
        <div className="stat-strip">
          <div><span>Pedidos (30 días)</span><b>{last30.length}</b></div>
          <div><span>Artículos pedidos</span><b>{last30.reduce((a, o) => a + units(o), 0)}</b></div>
          <div><span>Ventas pagadas</span><b>{money(paid.reduce((a, o) => a + o.total, 0), S)}</b></div>
          <div><span>Por preparar</span><b>{state.orders.filter(o => o.fulfillment === 'sin preparar').length}</b></div>
          <div><span>Por confirmar</span><b>{state.orders.filter(o => codOf(o) === 'por-confirmar').length}</b></div>
        </div>
        <Card pad={false} className="ix-card">
          <IndexFilters entity="pedidos" items={state.orders} filters={filters} sorts={sorts} views={views} initialView={q0} placeholder="Buscar por número, cliente, producto o ciudad"
            search={o => ['#' + o.number, o.number, cust(o.customerId)?.name, cust(o.customerId)?.phone, o.city, o.channel, ...o.items.map(i => i.title), ...(o.tags || [])].join(' ')}>
            {list => list.length ? (
              <div className="table-wrap"><table className="table ix-table">
                <thead><tr><th>Pedido</th><th>Fecha</th><th>Cliente</th><th>Artículos</th><th>Canal</th><th>Pago</th><th>Preparación</th><th className="r">Total</th></tr></thead>
                <tbody>{list.map(o => {
                  const r = riskOf(o) !== 'ninguno' ? riskOf(o) : null;
                  return (
                    <tr key={o.id} onClick={() => (location.hash = '#/pedidos/' + o.id)}>
                      <td className="nowrap"><b>#{o.number}</b>{(o.tags || []).length > 0 && <span className="tag-dot" title={o.tags.join(', ')}>★</span>}</td>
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
            ) : <Empty title="Ningún pedido coincide" text="Prueba quitando un filtro o cambiando la búsqueda." />}
          </IndexFilters>
        </Card>
      </>}
      {view === 'borradores' && <Card><Soon icon={FilePlus} title="Pedidos manuales" text="Mientras tanto: los pedidos por chat se crean desde Conversaciones y la tarea «Validar pago»." /></Card>}
      {view === 'abandonados' && <Abandoned />}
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
  const markPaid = () => mutate(st => { const x = st.orders.find(y => y.id === id); x.payment = 'pagado'; onOrderPaid(st, x); });
  const cod = (status) => mutate(st => { const x = st.orders.find(y => y.id === id); x.codStatus = status; log(st, status === 'confirmado' ? 'contraentrega_confirmada' : 'contraentrega_rechazada', x.customerId, { pedido: x.number }); if (status === 'rechazado') x.fulfillment = 'cancelado'; });
  const risk = o.paymentMethod === 'contraentrega' ? orderRisk(state, o) : null;
  const pf = orderProfit(state, o);
  const att = attributedSource(o);
  return (
    <div className="page">
      <PageHead back="#/pedidos" title={`Pedido #${o.number}`} subtitle={`${fmtDate(o.createdAt)} · ${o.channel}${o.paymentMethod ? ' · ' + (PAY_NAMES[o.paymentMethod] || o.paymentMethod) : ''}`}
        actions={<><Btn icon={Printer} onClick={() => window.print()}>Imprimir</Btn>{c?.phone && <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${c.phone.replace(/\D/g, '').replace(/^3/, '573')}?text=${encodeURIComponent(`Hola ${c.name.split(' ')[0]}, tu pedido #${o.number} está ${o.fulfillment}.`)}`}><MessageCircle size={16} />WhatsApp</a>}</>} />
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
              {o.fulfillment === 'preparado' && <Btn variant="primary" onClick={() => set({ fulfillment: 'enviado' })}>Marcar como enviado</Btn>}
            </div>
          </Card>
          <Card title="Pago" actions={<Badge tone={statusTone(o.payment)}>{o.payment}</Badge>}>
            <div className="sum"><span>Subtotal</span><span>{money(o.subtotal, S)}</span></div>
            {o.tierDiscount > 0 && <div className="sum"><span>Descuento escalonado</span><span>−{money(o.tierDiscount, S)}</span></div>}
            {(o.codeDiscount > 0 || (o.discount > 0 && !o.tierDiscount)) && <div className="sum"><span>Código {o.code}</span><span>−{money(o.codeDiscount ?? o.discount, S)}</span></div>}
            <div className="sum"><span>Envío{o.department ? ` (${o.department})` : ''}</span><span>{o.shipping ? money(o.shipping, S) : 'Gratis'}</span></div>
            <div className="sum total"><span>Total</span><span>{money(o.total, S)}</span></div>
            <div className="row end">{o.payment === 'pendiente' && <Btn variant="primary" onClick={markPaid}>{o.paymentMethod === 'contraentrega' ? 'Marcar como cobrado' : 'Marcar como pagado'}</Btn>}{o.payment === 'pagado' && <Btn onClick={() => set({ payment: 'reembolsado' })}>Reembolsar</Btn>}</div>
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
          <Card title="Origen">{att ? <p><Badge tone="blue">{sourceLabel(att.source)}</Badge> {att.campaign}<br /><span className="muted sm">Último clic en anuncio, {Math.round((new Date(o.createdAt) - new Date(att.at)) / 864e5)} días antes de comprar.</span></p> : <p className="muted sm">Sin anuncio en los 7 días previos (directo u orgánico).</p>}</Card>
          <Card title="Notas"><textarea className="input" rows={4} value={o.notes || ''} onChange={e => set({ notes: e.target.value })} placeholder="Notas internas del pedido" /></Card>
        </div>
      </div>
    </div>
  );
}
