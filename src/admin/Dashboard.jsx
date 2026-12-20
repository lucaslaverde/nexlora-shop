import React, { useState } from 'react';
import { Paintbrush, Package, CreditCard, Truck, Globe, CheckCircle2, Circle, ChevronRight, MessageCircle, FileText, Bell, Printer, BarChart3, Mail, Camera } from 'lucide-react';
import { totalStock } from '../commerce/pricing.js';
import { useStore, money, fmtDate } from '../store.jsx';
import { readyToNotify } from './WaitList.jsx';
import { Card, Badge, PageHead, LinkBtn, statusTone } from '../ui.jsx';

export function salesByDay(orders, days = 14) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = d.toDateString();
    const total = orders.filter(o => new Date(o.createdAt).toDateString() === key).reduce((s, o) => s + o.total, 0);
    out.push({ label: d.getDate() + '/' + (d.getMonth() + 1), total });
  }
  return out;
}

export function BarChart({ data, settings, height = 180 }) {
  const max = Math.max(1, ...data.map(d => d.total));
  return (
    <div className="bars" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="bar-col" title={`${d.label}: ${money(d.total, settings)}`}>
          <div className="bar" style={{ height: `${(d.total / max) * 100}%` }} />
          <span>{i % 2 === 0 || data.length <= 8 ? d.label : ''}</span>
        </div>
      ))}
    </div>
  );
}

const DAY = 864e5;
const inRange = (o, from, to) => { const t = new Date(o.createdAt).getTime(); return t > from && t <= to; };
function Spark({ values, color = '#007aff' }) {
  const max = Math.max(1, ...values); const w = 100, h = 28;
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - (v / max) * (h - 3) - 1.5}`).join(' ');
  return <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true"><polyline points={`0,${h} ${pts} ${w},${h}`} fill={color} opacity=".12" stroke="none" /><polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
function Delta({ now, before }) {
  if (!before) return now ? <em className="delta up">nuevo</em> : null;
  const pct = Math.round(((now - before) / before) * 100);
  return <em className={'delta ' + (pct >= 0 ? 'up' : 'down')}>{pct >= 0 ? '↑' : '↓'} {Math.abs(pct)}%</em>;
}

export default function Dashboard() {
  const { state } = useStore();
  const { orders, settings } = state;
  const [days, setDays] = useState(30);
  const now = Date.now();
  const cur = orders.filter(o => inRange(o, now - days * DAY, now));
  const prev = orders.filter(o => inRange(o, now - 2 * days * DAY, now - days * DAY));
  // Ventas reales = pagadas (misma regla que Medición y que los tableros de GHL).
  const paidOf = l => l.filter(o => o.payment === 'pagado');
  const sum = l => l.reduce((s, o) => s + o.total, 0);
  const paid = paidOf(cur), paidPrev = paidOf(prev);
  const total = sum(paid), totalPrev = sum(paidPrev);
  const avg = paid.length ? total / paid.length : 0, avgPrev = paidPrev.length ? totalPrev / paidPrev.length : 0;
  const units = l => l.reduce((a, o) => a + o.items.reduce((b, i) => b + i.qty, 0), 0);
  const series = salesByDay(paidOf(orders), Math.min(days, 30));
  const countSeries = salesByDay(orders.map(o => ({ ...o, total: 1 })), Math.min(days, 30)).map(d => d.total);
  const toConfirm = orders.filter(o => o.codStatus === 'por-confirmar');
  const toShip = orders.filter(o => o.fulfillment === 'sin preparar' && o.codStatus !== 'por-confirmar' && o.codStatus !== 'rechazado');
  const toPay = orders.filter(o => o.payment === 'pendiente' && o.paymentMethod !== 'contraentrega');
  const tasks = (state.tasks || []).filter(t => !t.done);
  const toApprove = (state.conversations || []).filter(c => c.messages.some(m => m.from === 'sugerencia') || c.status === 'humano').length;
  const lowStock = state.products.filter(p => p.status === 'activo' && p.physical !== false && totalStock(p) < (settings.print3d && p.print ? 1 : 10)).sort((a, b) => totalStock(a) - totalStock(b));
  const incoming = (state.purchaseOrders || []).filter(p => ['enviada', 'parcial'].includes(p.status));
  const reviews = (state.reviews || []).filter(r => r.status === 'pendiente').length;
  const home = state.pages.find(p => p.kind === 'inicio');
  // Productos más vendidos y canales en el periodo.
  const top = {}; paid.forEach(o => o.items.forEach(i => { const k = i.productId; top[k] = top[k] || { units: 0, revenue: 0 }; top[k].units += i.qty; top[k].revenue += i.price * i.qty; }));
  const topList = Object.entries(top).map(([id, v]) => ({ p: state.products.find(x => x.id === id), ...v })).filter(x => x.p).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  const ch = {}; paid.forEach(o => { ch[o.channel] = (ch[o.channel] || 0) + o.total; });
  const chList = Object.entries(ch).sort((a, b) => b[1] - a[1]); const chMax = Math.max(1, ...chList.map(c => c[1]));

  // Lo que falta para lanzar (lo opcional va al final y no bloquea).
  const p3 = state.products.filter(p => p.print && p.physical !== false);
  const withPhotos = state.products.filter(p => p.status === 'activo' && p.physical !== false && p.image);
  // Piezas del catálogo de MakerWorld: cuántas ya tienen una foto tuya como principal.
  const refPhotos = { total: withPhotos.filter(p => p.mw).length, own: withPhotos.filter(p => p.mw && !/makerworld|bblmw\.com/.test(p.image)).length };
  const steps = [
    { done: state.products.some(p => p.status === 'activo'), label: 'Agrega tus productos', to: '#/productos/nuevo', icon: Package },
    { done: (settings.shipping?.zones?.length || 0) > 0, label: 'Configura tus envíos', to: '#/configuracion/envios', icon: Truck },
    { done: String(settings.checkout?.whatsapp || '').replace(/\D/g, '').length >= 10 && settings.checkout.whatsapp !== '573000000000', label: 'Pon el WhatsApp de la tienda (botón, pie y Contacto)', to: '#/configuracion/politicas', icon: MessageCircle },
    { done: !!(settings.legal?.name && settings.legal?.doc), label: 'Llena tus datos legales: nombre, CC/NIT y dirección (Privacidad punto 1)', to: '#/configuracion/politicas', icon: FileText },
    { done: !!settings.checkout?.bankInfo, label: 'Pon los datos para transferencias', to: '#/configuracion/pagos', icon: CreditCard },
    { done: !!(settings.notify?.enabled && settings.notify?.ntfyTopic), label: 'Activa los avisos al celular', to: '#/configuracion/notificaciones', icon: Bell },
    ...(p3.length ? [{ done: p3.filter(p => p.tested).length >= 10, label: `Prueba tus piezas (${p3.filter(p => p.tested).length}/10 probadas)`, to: '#/productos', icon: Printer }] : []),
    { done: /^\S+@\S+\.\S+$/.test(settings.legal?.email || settings.email || ''), label: 'Pon un correo para clientes (Contacto y Privacidad)', to: '#/configuracion/politicas', icon: Mail },
    { done: !!(settings.mail?.enabled && settings.mail?.fromEmail), label: 'Activa los correos del pedido con Brevo', to: '#/configuracion/notificaciones', icon: Mail },
    { done: !!(settings.payments?.wompi?.enabled && /^pub_(test|prod)_/.test(settings.payments?.wompi?.publicKey || '')), label: 'Activa pagos en línea con Wompi (tarjeta, PSE, Nequi)', to: '#/configuracion/pagos', icon: CreditCard },
    ...(refPhotos.total ? [{ done: refPhotos.own >= Math.min(5, refPhotos.total), label: `Sube fotos tuyas de los más vendidos (${refPhotos.own} con foto propia)`, to: '#/productos', icon: Camera }] : []),
    { done: !!(settings.tracking?.metaPixel || settings.tracking?.ga4), optional: true, label: 'Conecta Meta Pixel o Google Analytics (opcional)', to: '#/configuracion/general', icon: BarChart3 },
    { done: false, optional: true, label: 'Conecta tu dominio (opcional, más confianza y seguridad)', to: '#/configuracion/dominios', icon: Globe },
  ];
  const todos = [
    [(state.pqrs || []).filter(q => q.status === 'radicada' || q.status === 'tramite').length, 'PQR por responder (plazo legal)', '#/pqr', '#d70015'],
    [toConfirm.length, 'contra entrega por confirmar', '#/pedidos?f=por-confirmar', '#ff9500'],
    [toShip.length, 'pedidos por preparar', '#/pedidos?f=sin-preparar', '#007aff'],
    [toPay.length, 'pagos pendientes', '#/pedidos?f=sin-pagar', '#ff3b30'],
    [tasks.length, 'tareas abiertas', '#/pipelines/tareas', '#5856d6'],
    [toApprove, 'chats esperan a un asesor', '#/conversaciones', '#34c759'],
    [lowStock.length, settings.print3d ? 'piezas agotadas' : 'productos con poco stock', '#/proveedores/reponer', '#ff9f0a'],
    [incoming.length, 'órdenes de compra en camino', '#/proveedores/ordenes', '#a2845e'],
    [reviews, 'reseñas por aprobar', '#/apps', '#af52de'],
    ...(readyToNotify(state) ? [[readyToNotify(state), 'clientes esperan un producto que ya volvió', '#/productos', '#30b0c7']] : []),
  ];
  const S = settings;
  return (
    <div className="page dash">
      <PageHead title={`Hola 👋 Así va ${settings.storeName}`} subtitle={`Últimos ${days} días comparados con los ${days} anteriores`} actions={<><div className="ios-seg">{[[7, '7 días'], [30, '30 días'], [90, '90 días']].map(([d, t]) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{t}</button>)}</div><LinkBtn href="#/tienda" target="_blank">Ver tienda</LinkBtn></>} />
      {steps.some(s => !s.done && !s.optional) && (
        <Card title="Antes de lanzar" actions={<Badge tone="blue">{steps.filter(s => s.done && !s.optional).length}/{steps.filter(s => !s.optional).length}</Badge>}>
          <div className="steps-row">{steps.map((s, i) => <a key={i} href={s.to} className={'step' + (s.done ? ' done' : '')}>{s.done ? <CheckCircle2 size={18} /> : <Circle size={18} />}<s.icon size={16} />{s.label}</a>)}</div>
        </Card>
      )}
      <div className="kpis">
        <div className="kpi"><span>Ventas reales (pagadas)</span><b>{money(total, S)}</b><small><Delta now={total} before={totalPrev} /> {paid.length} pedidos pagados</small><Spark values={series.map(d => d.total)} /></div>
        <div className="kpi"><span>Pedidos</span><b>{cur.length}</b><small><Delta now={cur.length} before={prev.length} /> {units(cur)} artículos</small><Spark values={countSeries} color="#34c759" /></div>
        <div className="kpi"><span>Ticket promedio</span><b>{money(avg, S)}</b><small><Delta now={avg} before={avgPrev} /> de los pagados</small></div>
        <div className="kpi"><span>Por cobrar</span><b>{money(sum(orders.filter(o => o.payment === 'pendiente' && o.codStatus !== 'rechazado')), S)}</b><small>contra entrega y transferencias</small></div>
      </div>
      <div className="grid-2 dash-main">
        <Card title="Ventas reales por día" actions={<a className="link" href="#/analiticas">Ver analíticas</a>}><BarChart data={series} settings={S} height={200} /></Card>
        <Card title="Para hoy">
          <div className="todo-grid">{todos.map(([n, t, href, c]) => <a key={t} className={'todo2' + (n ? '' : ' zero')} href={href}><i style={{ background: c }}>{n}</i><span>{t}</span><ChevronRight size={16} /></a>)}</div>
        </Card>
      </div>
      <div className="grid-2">
        <Card title="Lo más vendido" pad={false} actions={<a className="link" href="#/productos">Productos</a>}>
          {topList.length ? <table className="table"><tbody>{topList.map(({ p, units: u, revenue }, i) => (
            <tr key={p.id} onClick={() => (location.hash = '#/productos/' + p.id)}><td style={{ width: 28 }} className="muted">{i + 1}</td><td><div className="prod"><img src={p.image} alt="" /><div><b>{p.title}</b><div className="muted sm">{u} vendidos · stock {totalStock(p)}</div></div></div></td><td className="r"><b>{money(revenue, S)}</b></td></tr>
          ))}</tbody></table> : <div className="card-b"><p className="muted">Aún no hay ventas pagadas en este periodo.</p></div>}
        </Card>
        <Card title="Ventas por canal">
          {chList.length ? chList.map(([c, v]) => <div key={c} className="hbar2"><span>{c}</span><div><i style={{ width: `${(v / chMax) * 100}%` }} /></div><b>{money(v, S)}</b></div>) : <p className="muted">Sin ventas pagadas en este periodo.</p>}
        </Card>
      </div>
      <div className="grid-2">
        <Card title="Últimos pedidos" pad={false} actions={<a href="#/pedidos" className="link">Ver todos</a>}>
          <table className="table"><tbody>
            {[...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6).map(o => (
              <tr key={o.id} onClick={() => (location.hash = '#/pedidos/' + o.id)}>
                <td><b>#{o.number}</b><div className="muted sm">{fmtDate(o.createdAt)}</div></td>
                <td><div className="thumbs">{o.items.slice(0, 3).map((i, k) => <img key={k} src={i.image} alt="" />)}</div></td>
                <td>{state.customers.find(c => c.id === o.customerId)?.name}</td>
                <td><Badge tone={statusTone(o.payment)}>{o.payment}</Badge></td>
                <td className="r"><b>{money(o.total, S)}</b></td>
              </tr>
            ))}
          </tbody></table>
        </Card>
        <Card title="Inventario y proveedores" pad={false} actions={<a className="link" href="#/proveedores/reponer">Reponer</a>}>
          {lowStock.length ? <table className="table"><tbody>{lowStock.slice(0, 5).map(p => { const n = totalStock(p); return (
            <tr key={p.id} onClick={() => (location.hash = '#/productos/' + p.id)}><td><div className="prod"><img src={p.image} alt="" /><div><b>{p.title}</b><div className="muted sm">{(state.suppliers || []).find(x => x.id === p.supplierId)?.name || 'Sin proveedor'}</div></div></div></td><td className="r"><span className={'stock-pill ' + (n <= 0 ? 'agotado' : 'bajo')}>{n <= 0 ? 'Agotado' : n + ' en stock'}</span></td></tr>
          ); })}</tbody></table> : <div className="card-b"><p className="muted">Todo tiene buen stock.</p></div>}
          {incoming.length > 0 && <div className="card-b dash-incoming">{incoming.map(po => <a key={po.id} href={'#/proveedores/ordenes/' + po.id}><Truck size={15} /> OC-{po.number} · {po.items.reduce((a, i) => a + i.qty - (i.received || 0), 0)} unidades en camino{po.expectedAt ? ' · llega ' + fmtDate(po.expectedAt).split(',')[0] : ''}</a>)}</div>}
        </Card>
      </div>
      <details className="card diff-card">
        <summary><b>Lo que Nexlora tiene y Shopify no</b><Badge tone="purple">12 funciones</Badge></summary>
        <div className="diff">
          <a href="#/conversaciones"><b>🤖 Asistente que vende por chat</b><span>Arma el pedido en la conversación y crea la tarea «Validar pago».</span></a>
          <a href="#/proveedores"><b>🚚 Proveedores y órdenes de compra</b><span>Pide por WhatsApp lo que falta y al recibir sube el inventario.</span></a>
          <a href="#/pipelines"><b>📊 CRM con pipelines que se mueven solos</b><span>Chats, pagos, juegos y postventa, sin integraciones.</span></a>
          <a href="#/automatizaciones"><b>⚡ Automatizaciones aquí mismo</b><span>Bienvenida, carrito abandonado, contra entrega y recompra.</span></a>
          <a href="#/juegos"><b>🎡 Juegos con premio que miden ventas</b><span>Ruleta, raspa y gana, caja y cuestionario con códigos únicos.</span></a>
          <a href="#/descuentos"><b>🔥 Descuento escalonado sin código</b><span>1, 2, 3+ unidades: se muestra y se cobra con el mismo cálculo.</span></a>
          <a href="#/pedidos?f=por-confirmar"><b>🛵 Contra entrega con riesgo</b><span>Confirmación por WhatsApp y ganancia real por pedido.</span></a>
          <a href="#/comunidad"><b>🧩 Comunidad de código verificado</b><span>Cualquiera crea secciones, nosotros las revisamos y corren aisladas.</span></a>
          <a href="#/editor/home"><b>🧪 Pruebas A/B por sección</b><span>Sin programar un tema entero: pestaña A/B en cualquier sección.</span></a>
          <a href="#/editor/home"><b>⏰ Publicación programada</b><span>Deja lista la oferta y sale sola a la hora exacta. Sin apps.</span></a>
          <a href="#/configuracion/checkout"><b>💬 Checkout libre y pedido por WhatsApp</b><span>Incluido en todos los planes.</span></a>
          <a href="#/tienda-online/secciones"><b>🏪 Varias tiendas en una cuenta</b><span>Cambia entre tiendas desde el menú, sin cerrar sesión.</span></a>
        </div>
      </details>
    </div>
  );
}
