// Informes (como "Informes" de Shopify, con las reglas de Lucas): cada informe es una tabla que se
// puede ordenar, buscar y exportar a CSV, con periodo y comparación con el periodo anterior.
// Ventas reales = pedidos pagados (por defecto). Se puede ver "todos sin cancelados" para planear.
// Las ventas de cada producto restan su parte de los descuentos del pedido y de los reembolsos.
import React, { useMemo, useState } from 'react';
import { Download, Search, ChevronRight, ArrowUp, ArrowDown, FileBarChart } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { Card, PageHead, Btn } from '../ui.jsx';
import { orderProfit, attributedSource, sourceLabel, variantLabel, totalStock } from '../commerce/pricing.js';
import { toCsv, download } from './csv.js';

const DAY = 864e5;
const PERIODS = [[7, '7 días'], [30, '30 días'], [90, '90 días'], [365, '12 meses'], [0, 'Todo']];
const PAY = { wompi: 'En línea (Wompi)', contraentrega: 'Contra entrega', transferencia: 'Transferencia', whatsapp: 'Acordado por WhatsApp', tarjeta: 'Tarjeta', efectivo: 'Efectivo', datafono: 'Datáfono' };

// Ventas netas por línea: precio × cantidad − escalonado − su parte de los descuentos del pedido y reembolsos.
export function orderLines(st, o) {
  const gross = o.items.map(i => i.price * i.qty);
  const sumG = gross.reduce((a, b) => a + b, 0) || 1;
  const orderDisc = Math.max(0, (o.discount || 0) - (o.tierDiscount || 0));
  return o.items.map((i, k) => {
    const share = gross[k] / sumG;
    const p = st.products.find(x => x.id === i.productId);
    const v = i.variantId ? p?.variants?.find(x => x.id === i.variantId) : null;
    const disc = (i.tierOff || 0) + orderDisc * share;
    const refund = (o.refunded || 0) * share;
    const cost = (v?.cost ?? p?.cost ?? 0) * i.qty;
    return { i, p, v, gross: gross[k], disc, refund, net: gross[k] - disc - refund, cost };
  });
}

const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
function group(rows, keyOf, init, add) {
  const m = new Map();
  for (const r of rows) { const k = keyOf(r); if (k === null || k === undefined) continue; if (!m.has(k)) m.set(k, init(r, k)); add(m.get(k), r); }
  return [...m.values()];
}
const salesCols = [
  { k: 'orders', label: 'Pedidos', t: 'int' }, { k: 'units', label: 'Unidades', t: 'int' }, { k: 'gross', label: 'Ventas brutas', t: 'money' },
  { k: 'disc', label: 'Descuentos', t: 'money', neg: true }, { k: 'net', label: 'Ventas netas', t: 'money', main: true }, { k: 'pct', label: '% del total', t: 'pct', calc: true },
];
// Agrupa líneas de pedido por una clave (producto, tipo, proveedor…).
function byLine(st, orders, keyOf, labelOf, extra = []) {
  const lines = orders.flatMap(o => orderLines(st, o).map(l => ({ ...l, o })));
  const rows = group(lines, keyOf, (l, k) => ({ key: k, label: labelOf(l, k), orders: new Set(), units: 0, gross: 0, disc: 0, net: 0, cost: 0 }), (a, l) => { a.orders.add(l.o.id); a.units += l.i.qty; a.gross += l.gross; a.disc += l.disc + l.refund; a.net += l.net; a.cost += l.cost; });
  return rows.map(r => ({ ...r, orders: r.orders.size, profit: r.net - r.cost, margin: r.net ? (r.net - r.cost) / r.net : 0 }));
}
// Agrupa pedidos completos por una clave (canal, ciudad, método…).
function byOrder(orders, keyOf, labelOf = k => k) {
  return group(orders, keyOf, (o, k) => ({ key: k, label: labelOf(k, o), orders: 0, units: 0, gross: 0, disc: 0, net: 0 }), (a, o) => {
    a.orders++; a.units += sum(o.items, i => i.qty); a.gross += o.subtotal || 0; a.disc += (o.discount || 0) + (o.refunded || 0); a.net += (o.total || 0) - (o.shipping || 0) - (o.refunded || 0);
  }).map(r => ({ ...r, aov: r.orders ? r.net / r.orders : 0 }));
}
const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

export const REPORTS = [
  // ── Ventas
  { id: 'ventas-tiempo', cat: 'Ventas', title: 'Ventas en el tiempo', desc: 'Pedidos, descuentos, envíos y total por día, semana o mes.', grain: true,
    cols: [{ k: 'label', label: 'Periodo', t: 'text', sortKey: 'key' }, { k: 'orders', label: 'Pedidos', t: 'int' }, { k: 'units', label: 'Unidades', t: 'int' }, { k: 'gross', label: 'Ventas brutas', t: 'money' }, { k: 'disc', label: 'Descuentos y reembolsos', t: 'money', neg: true }, { k: 'ship', label: 'Envíos', t: 'money' }, { k: 'total', label: 'Total cobrado', t: 'money', main: true }, { k: 'aov', label: 'Ticket promedio', t: 'money', avg: true }],
    run: (st, orders, { grain }) => {
      const keyOf = o => { const d = new Date(o.createdAt); if (grain === 'mes') return d.toISOString().slice(0, 7); if (grain === 'semana') return weekStart(d).toISOString().slice(0, 10); return d.toISOString().slice(0, 10); };
      const lab = k => (grain === 'mes' ? new Date(k + '-15').toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }) : grain === 'semana' ? 'Semana del ' + new Date(k + 'T12:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) : new Date(k + 'T12:00').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }));
      return group(orders, keyOf, (o, k) => ({ key: k, label: lab(k), orders: 0, units: 0, gross: 0, disc: 0, ship: 0, total: 0 }), (a, o) => { a.orders++; a.units += sum(o.items, i => i.qty); a.gross += o.subtotal || 0; a.disc += (o.discount || 0) + (o.refunded || 0); a.ship += o.shipping || 0; a.total += (o.total || 0) - (o.refunded || 0); })
        .map(r => ({ ...r, aov: r.orders ? r.total / r.orders : 0 })).sort((a, b) => a.key.localeCompare(b.key));
    }, sort: { k: 'label', dir: 'asc' } },
  { id: 'ventas-producto', cat: 'Ventas', title: 'Ventas por producto', desc: 'Unidades, ventas netas, costo y ganancia de cada producto.',
    cols: [{ k: 'label', label: 'Producto', t: 'text' }, ...salesCols.slice(0, 5), { k: 'cost', label: 'Costo', t: 'money' }, { k: 'profit', label: 'Ganancia bruta', t: 'money' }, { k: 'margin', label: 'Margen', t: 'pct' }, salesCols[5]],
    run: (st, orders) => byLine(st, orders, l => l.i.productId, l => l.p?.title || l.i.title) },
  { id: 'ventas-variante', cat: 'Ventas', title: 'Ventas por variante', desc: 'Qué talla, presentación o color se vende más.',
    cols: [{ k: 'label', label: 'Variante', t: 'text' }, ...salesCols],
    run: (st, orders) => byLine(st, orders, l => l.i.productId + '::' + (l.i.variantId || ''), l => (l.p?.title || l.i.title.split(' · ')[0]) + (l.v ? ' · ' + variantLabel(l.v) : '')) },
  { id: 'ventas-tipo', cat: 'Ventas', title: 'Ventas por tipo de producto', desc: 'Café, accesorios, tazas… cuánto deja cada tipo.',
    cols: [{ k: 'label', label: 'Tipo', t: 'text' }, ...salesCols, { k: 'profit', label: 'Ganancia bruta', t: 'money' }],
    run: (st, orders) => byLine(st, orders, l => l.p?.type || 'Sin tipo', (l, k) => k) },
  { id: 'ventas-proveedor', cat: 'Ventas', title: 'Ventas por proveedor', desc: 'Cuánto vendes de lo que te trae cada proveedor.',
    cols: [{ k: 'label', label: 'Proveedor', t: 'text' }, ...salesCols, { k: 'cost', label: 'Costo', t: 'money' }, { k: 'profit', label: 'Ganancia bruta', t: 'money' }],
    run: (st, orders) => byLine(st, orders, l => l.p?.supplierId || '_', (l, k) => (k === '_' ? 'Sin proveedor' : (st.suppliers || []).find(s => s.id === k)?.name || 'Proveedor borrado')) },
  { id: 'ventas-canal', cat: 'Ventas', title: 'Ventas por canal', desc: 'Tienda online, WhatsApp, Instagram, tienda física…',
    cols: [{ k: 'label', label: 'Canal', t: 'text' }, ...salesCols, { k: 'aov', label: 'Ticket promedio', t: 'money', avg: true }],
    run: (st, orders) => byOrder(orders, o => o.channel || 'Sin canal') },
  { id: 'ventas-ciudad', cat: 'Ventas', title: 'Ventas por ciudad', desc: 'Dónde están tus compradores (departamento y ciudad).',
    cols: [{ k: 'label', label: 'Ciudad', t: 'text' }, { k: 'dep', label: 'Departamento', t: 'text' }, ...salesCols, { k: 'aov', label: 'Ticket promedio', t: 'money', avg: true }],
    run: (st, orders) => byOrder(orders, o => (o.city || 'Sin ciudad') + '|' + (o.department || ''), k => k.split('|')[0]).map(r => ({ ...r, dep: r.key.split('|')[1] || '—' })) },
  { id: 'ventas-pago', cat: 'Ventas', title: 'Ventas por método de pago', desc: 'Contra entrega, transferencia, tarjeta…',
    cols: [{ k: 'label', label: 'Método', t: 'text' }, ...salesCols, { k: 'aov', label: 'Ticket promedio', t: 'money', avg: true }],
    run: (st, orders) => byOrder(orders, o => o.paymentMethod || 'otro', k => PAY[k] || k) },
  { id: 'ventas-codigo', cat: 'Marketing', title: 'Ventas por código de descuento', desc: 'Cuánto vendió y cuánto costó cada código o promoción.',
    cols: [{ k: 'label', label: 'Código o promoción', t: 'text' }, { k: 'orders', label: 'Usos', t: 'int' }, { k: 'disc', label: 'Descuento dado', t: 'money', neg: true }, { k: 'net', label: 'Ventas netas', t: 'money', main: true }, { k: 'aov', label: 'Ticket promedio', t: 'money', avg: true }, { k: 'roi', label: 'Ventas por cada $1 de descuento', t: 'num' }],
    run: (st, orders) => group(orders.filter(o => o.code || o.autoTitle), o => o.code || o.autoTitle, (o, k) => ({ key: k, label: o.code ? k : k + ' (automática)', orders: 0, disc: 0, net: 0 }), (a, o) => { a.orders++; a.disc += Math.max(0, (o.discount || 0) - (o.tierDiscount || 0)); a.net += (o.total || 0) - (o.shipping || 0) - (o.refunded || 0); })
      .map(r => ({ ...r, aov: r.orders ? r.net / r.orders : 0, roi: r.disc ? Math.round((r.net / r.disc) * 10) / 10 : 0 })) },
  { id: 'ventas-anuncio', cat: 'Marketing', title: 'Ventas por anuncio (último clic, 7 días)', desc: 'Tienda · ventas que llegaron de un anuncio con UTM, por fuente y campaña.',
    cols: [{ k: 'label', label: 'Fuente', t: 'text' }, { k: 'campaign', label: 'Campaña', t: 'text' }, { k: 'orders', label: 'Pedidos', t: 'int' }, { k: 'net', label: 'Ventas netas', t: 'money', main: true }, { k: 'aov', label: 'Ticket promedio', t: 'money', avg: true }, { k: 'pct', label: '% del total', t: 'pct', calc: true }],
    run: (st, orders) => byOrder(orders, o => { const a = attributedSource(o); return a ? sourceLabel(a.source) + '|' + (a.campaign || '—') : 'Directo u orgánico|—'; }, k => k.split('|')[0]).map(r => ({ ...r, campaign: r.key.split('|')[1] })) },
  // ── Clientes
  { id: 'clientes-top', cat: 'Clientes', title: 'Mejores clientes', desc: 'Quién más te compra en el periodo, con su última compra.',
    cols: [{ k: 'label', label: 'Cliente', t: 'text', link: r => '#/clientes/' + r.key }, { k: 'city', label: 'Ciudad', t: 'text' }, { k: 'orders', label: 'Pedidos', t: 'int' }, { k: 'net', label: 'Gastado', t: 'money', main: true }, { k: 'aov', label: 'Ticket promedio', t: 'money', avg: true }, { k: 'last', label: 'Última compra', t: 'date' }],
    run: (st, orders) => byOrder(orders, o => o.customerId, k => st.customers.find(c => c.id === k)?.name || 'Cliente').map(r => { const c = st.customers.find(x => x.id === r.key); return { ...r, city: c?.city || '', last: orders.filter(o => o.customerId === r.key).map(o => o.createdAt).sort().pop() }; }) },
  { id: 'clientes-nuevos', cat: 'Clientes', title: 'Clientes nuevos y recurrentes', desc: 'Por mes: cuántos compraron por primera vez y cuántos volvieron.',
    cols: [{ k: 'label', label: 'Mes', t: 'text', sortKey: 'key' }, { k: 'first', label: 'Primera compra', t: 'int' }, { k: 'back', label: 'Volvieron a comprar', t: 'int' }, { k: 'rate', label: '% recurrentes', t: 'pct' }, { k: 'net', label: 'Ventas netas', t: 'money', main: true }],
    run: (st, orders, { all }) => {
      const firstOf = {};
      for (const o of [...all].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) if (!firstOf[o.customerId]) firstOf[o.customerId] = o.id;
      return group(orders, o => o.createdAt.slice(0, 7), (o, k) => ({ key: k, label: new Date(k + '-15').toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }), f: new Set(), b: new Set(), net: 0 }), (a, o) => { (firstOf[o.customerId] === o.id ? a.f : a.b).add(o.customerId); a.net += (o.total || 0) - (o.shipping || 0) - (o.refunded || 0); })
        .map(r => ({ key: r.key, label: r.label, first: r.f.size, back: r.b.size, rate: r.f.size + r.b.size ? r.b.size / (r.f.size + r.b.size) : 0, net: r.net }));
    }, sort: { k: 'label', dir: 'asc' } },
  // ── Inventario
  { id: 'inventario-valor', cat: 'Inventario', title: 'Valor del inventario y cobertura', desc: 'Plata quieta en bodega y para cuántos días te alcanza según lo que vendes.', noPeriod: true,
    cols: [{ k: 'label', label: 'Producto', t: 'text' }, { k: 'sku', label: 'SKU', t: 'text' }, { k: 'stock', label: 'Unidades', t: 'int' }, { k: 'costValue', label: 'Valor a costo', t: 'money', main: true }, { k: 'priceValue', label: 'Valor a precio de venta', t: 'money' }, { k: 'sold30', label: 'Vendidas en 30 días', t: 'int' }, { k: 'cover', label: 'Días de cobertura', t: 'days' }],
    run: (st, orders, { all }) => {
      const recent = all.filter(o => Date.now() - new Date(o.createdAt) <= 30 * DAY);
      const soldOf = (pid, vid) => sum(recent, o => sum(o.items.filter(i => i.productId === pid && (!vid || i.variantId === vid)), i => i.qty));
      return st.products.filter(p => p.status !== 'archivado').flatMap(p => (p.variants?.length ? p.variants.map(v => ({ p, v })) : [{ p, v: null }])).map(({ p, v }) => {
        const stock = Number(v ? v.stock : p.stock) || 0; const cost = v?.cost ?? p.cost ?? 0; const price = v?.price ?? p.price; const sold = soldOf(p.id, v?.id);
        return { key: p.id + (v ? '::' + v.id : ''), label: p.title + (v ? ' · ' + variantLabel(v) : ''), sku: v?.sku || p.sku || '', stock, costValue: stock * cost, priceValue: stock * price, sold30: sold, cover: sold ? Math.round(stock / (sold / 30)) : stock ? Infinity : 0 };
      });
    }, sort: { k: 'costValue', dir: 'desc' } },
  { id: 'sin-ventas', cat: 'Inventario', title: 'Productos sin ventas', desc: 'Productos activos que no se vendieron en el periodo (candidatos a promoción).',
    cols: [{ k: 'label', label: 'Producto', t: 'text', link: r => '#/productos/' + r.key }, { k: 'type', label: 'Tipo', t: 'text' }, { k: 'stock', label: 'Unidades', t: 'int' }, { k: 'costValue', label: 'Valor a costo', t: 'money', main: true }, { k: 'last', label: 'Última venta', t: 'date' }],
    run: (st, orders, { all }) => {
      const sold = new Set(orders.flatMap(o => o.items.map(i => i.productId)));
      return st.products.filter(p => p.status === 'activo' && !sold.has(p.id)).map(p => ({ key: p.id, label: p.title, type: p.type || '', stock: totalStock(p), costValue: totalStock(p) * (p.cost || 0), last: all.filter(o => o.items.some(i => i.productId === p.id)).map(o => o.createdAt).sort().pop() || '' }));
    } },
  // ── Pedidos
  { id: 'contraentrega', cat: 'Pedidos', title: 'Contra entrega por departamento', desc: 'Cuántos confirman, cuántos rechazan y cuánta plata queda por cobrar.', allStatus: true,
    cols: [{ k: 'label', label: 'Departamento', t: 'text' }, { k: 'orders', label: 'Pedidos', t: 'int' }, { k: 'ok', label: 'Confirmados', t: 'int' }, { k: 'bad', label: 'Rechazados', t: 'int' }, { k: 'badRate', label: '% rechazo', t: 'pct', warn: 0.2 }, { k: 'paid', label: 'Cobrado', t: 'money', main: true }, { k: 'pending', label: 'Por cobrar', t: 'money' }],
    run: (st, orders) => group(orders.filter(o => o.paymentMethod === 'contraentrega'), o => o.department || 'Sin departamento', (o, k) => ({ key: k, label: k, orders: 0, ok: 0, bad: 0, paid: 0, pending: 0 }), (a, o) => {
      a.orders++; if (o.codStatus === 'confirmado' || o.payment === 'pagado') a.ok++; if (o.codStatus === 'rechazado') a.bad++;
      if (o.payment === 'pagado') a.paid += o.total - (o.refunded || 0); else if (o.codStatus !== 'rechazado' && o.fulfillment !== 'cancelado') a.pending += o.total;
    }).map(r => ({ ...r, badRate: r.orders ? r.bad / r.orders : 0 })) },
  { id: 'cancelados', cat: 'Pedidos', title: 'Cancelaciones y reembolsos', desc: 'Por qué se caen los pedidos y cuánta plata se devolvió.', allStatus: true,
    cols: [{ k: 'label', label: 'Motivo', t: 'text' }, { k: 'orders', label: 'Pedidos', t: 'int' }, { k: 'amount', label: 'Monto', t: 'money', main: true }, { k: 'pct', label: '% del total', t: 'pct', calc: true }],
    run: (st, orders) => [
      ...group(orders.filter(o => o.fulfillment === 'cancelado'), o => 'Cancelado: ' + (o.cancelReason || o.codStatus === 'rechazado' && 'Rechazó contra entrega' || 'sin motivo'), (o, k) => ({ key: k, label: k, orders: 0, amount: 0 }), (a, o) => { a.orders++; a.amount += o.total; }),
      ...group(orders.filter(o => (o.refunded || 0) > 0), o => 'Reembolso: ' + ((o.refunds || [])[0]?.reason || 'sin motivo'), (o, k) => ({ key: k, label: k, orders: 0, amount: 0 }), (a, o) => { a.orders++; a.amount += o.refunded; }),
    ] },
  { id: 'ganancia-pedido', cat: 'Pedidos', title: 'Ganancia real por pedido', desc: 'Venta, costo, envío que asume la tienda, comisiones y devoluciones esperadas.',
    cols: [{ k: 'label', label: 'Pedido', t: 'text', link: r => '#/pedidos/' + r.key, sortKey: 'num' }, { k: 'date', label: 'Fecha', t: 'date' }, { k: 'customer', label: 'Cliente', t: 'text' }, { k: 'revenue', label: 'Venta sin envío', t: 'money' }, { k: 'cost', label: 'Costo', t: 'money', neg: true }, { k: 'fees', label: 'Envío, comisiones y devoluciones', t: 'money', neg: true }, { k: 'profit', label: 'Ganancia', t: 'money', main: true }, { k: 'margin', label: 'Margen', t: 'pct' }],
    run: (st, orders) => orders.map(o => { const pf = orderProfit(st, o); return { key: o.id, num: o.number, label: '#' + o.number, date: o.createdAt, customer: st.customers.find(c => c.id === o.customerId)?.name || '', revenue: pf.revenue, cost: pf.cost, fees: pf.shippingPaidByStore + pf.gateway + pf.codFee + pf.returns, profit: pf.profit, margin: pf.margin }; }),
    sort: { k: 'date', dir: 'desc' } },
];
export const REPORT_CATS = ['Ventas', 'Clientes', 'Inventario', 'Pedidos', 'Marketing'];

// Pedidos del periodo según el estado elegido.
export function periodOrders(st, days, status, offset = 0) {
  const to = Date.now() - offset * days * DAY, from = days ? to - days * DAY : 0;
  return st.orders.filter(o => { const t = new Date(o.createdAt).getTime(); if (days && (t < from || t > to)) return false; return status === 'pagadas' ? o.payment === 'pagado' : status === 'todas' ? true : o.fulfillment !== 'cancelado' && o.codStatus !== 'rechazado'; });
}

export default function Reports({ id }) {
  return id && REPORTS.some(r => r.id === id) ? <ReportView key={id} r={REPORTS.find(x => x.id === id)} /> : <ReportList />;
}

function ReportList() {
  const [q, setQ] = useState('');
  const n = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const list = REPORTS.filter(r => !q || n(r.title + ' ' + r.desc).includes(n(q)));
  return (
    <div className="rp-list">
      <label className="rp-search"><Search size={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar informe" aria-label="Buscar informe" /></label>
      {REPORT_CATS.map(cat => { const rs = list.filter(r => r.cat === cat); return rs.length ? (
        <Card key={cat} title={cat} pad={false}>
          {rs.map(r => <a key={r.id} className="rp-item" href={'#/analiticas/informes/' + r.id}><FileBarChart size={18} /><div><b>{r.title}</b><span>{r.desc}</span></div><ChevronRight size={16} /></a>)}
        </Card>
      ) : null; })}
      {!list.length && <p className="muted">No hay informes con ese nombre.</p>}
    </div>
  );
}

const fmtCell = (c, v, S) => {
  if (v === undefined || v === null || v === '') return '—';
  if (c.t === 'money') return money(Math.round(v), S);
  if (c.t === 'int') return Math.round(v).toLocaleString('es-CO');
  if (c.t === 'pct') return Math.round(v * 1000) / 10 + ' %';
  if (c.t === 'num') return String(v).replace('.', ',');
  if (c.t === 'days') return v === Infinity ? 'sin ventas' : v + ' días';
  if (c.t === 'date') return fmtDate(v);
  return v;
};
const rawCell = (c, v) => (c.t === 'days' && v === Infinity ? '' : c.t === 'pct' ? Math.round(v * 1000) / 10 : c.t === 'money' ? Math.round(v || 0) : c.t === 'date' ? (v || '').slice(0, 10) : v ?? '');

function ReportView({ r }) {
  const { state } = useStore();
  const S = state.settings;
  const [days, setDays] = useState(30);
  const [status, setStatus] = useState(r.allStatus ? 'todas' : 'pagadas');
  const [grain, setGrain] = useState('dia');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(r.sort || { k: (r.cols.find(c => c.main) || r.cols[1]).k, dir: 'desc' });
  const g = r.grain && grain === 'dia' && (days === 0 || days > 90) ? 'mes' : grain;
  const { rows, prevMain, mainCol } = useMemo(() => {
    const all = state.orders.filter(o => o.payment === 'pagado');
    const opts = { grain: g, all: status === 'pagadas' ? all : state.orders.filter(o => o.fulfillment !== 'cancelado') };
    const cur = r.run(state, periodOrders(state, r.noPeriod ? 0 : days, status), opts);
    const mainCol = r.cols.find(c => c.main);
    const prev = !r.noPeriod && days && mainCol ? sum(r.run(state, periodOrders(state, days, status, 1), opts), x => x[mainCol.k]) : null;
    return { rows: cur, prevMain: prev, mainCol };
  }, [state, days, status, g, r]);
  const total = mainCol ? sum(rows, x => x[mainCol.k]) : 0;
  const withPct = rows.map(x => ({ ...x, pct: mainCol && total ? x[mainCol.k] / total : 0 }));
  const n = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const shown = withPct.filter(x => !q || n(x.label).includes(n(q)));
  const sc = r.cols.find(c => c.k === sort.k);
  const sk = sc?.sortKey || sort.k;
  shown.sort((a, b) => { const x = a[sk], y = b[sk]; const m = sort.dir === 'asc' ? 1 : -1; return (typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y) : ((x ?? -Infinity) > (y ?? -Infinity)) - ((x ?? -Infinity) < (y ?? -Infinity))) * m; });
  const max = mainCol ? Math.max(1, ...shown.map(x => Math.abs(x[mainCol.k] || 0))) : 1;
  const totals = Object.fromEntries(r.cols.filter(c => ['money', 'int'].includes(c.t) && !c.avg).map(c => [c.k, sum(shown, x => x[c.k])]));
  const delta = prevMain ? (total - prevMain) / prevMain : null;
  const exportCsv = () => download(`${r.id}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([r.cols.map(c => c.label), ...shown.map(x => r.cols.map(c => rawCell(c, x[c.k])))]));
  const head = c => <th key={c.k} className={c.t === 'text' || c.t === 'date' ? '' : 'num'} aria-sort={sort.k === c.k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button onClick={() => setSort({ k: c.k, dir: sort.k === c.k && sort.dir === 'desc' ? 'asc' : 'desc' })}>{c.label}{sort.k === c.k && (sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button></th>;
  return (
    <div className="rp">
      <PageHead back="#/analiticas/informes" title={r.title} subtitle={r.desc} actions={<Btn icon={Download} onClick={exportCsv}>Exportar CSV</Btn>} />
      <div className="rp-bar">
        {!r.noPeriod && <div className="ios-seg" role="group" aria-label="Periodo">{PERIODS.map(([d, l]) => <button key={d} className={days === d ? 'on' : ''} aria-pressed={days === d} onClick={() => setDays(d)}>{l}</button>)}</div>}
        {!r.noPeriod && <select className="input rp-sel" value={status} onChange={e => setStatus(e.target.value)} aria-label="Qué pedidos cuentan">
          <option value="pagadas">Solo pagados (ventas reales)</option><option value="activas">Todos menos cancelados</option><option value="todas">Todos, incluso cancelados</option>
        </select>}
        {r.grain && <div className="ios-seg" role="group" aria-label="Agrupar por">{[['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']].map(([k, l]) => <button key={k} className={g === k ? 'on' : ''} onClick={() => setGrain(k)}>{l}</button>)}</div>}
        <label className="rp-search sm"><Search size={15} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Filtrar filas" aria-label="Filtrar filas" /></label>
      </div>
      {mainCol && <div className="rp-kpi">
        <div><span>{mainCol.label}{r.noPeriod ? '' : days ? ` · últimos ${PERIODS.find(p => p[0] === days)[1]}` : ' · todo'}</span><b>{fmtCell(mainCol, total, S)}</b>
          {delta !== null && isFinite(delta) && <small className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 100))} % vs. los {days} días anteriores ({fmtCell(mainCol, prevMain, S)})</small>}
        </div>
        <div><span>Filas</span><b>{shown.length}</b></div>
        {status === 'pagadas' && !r.noPeriod && <p className="muted sm">Cuenta solo pedidos pagados. Los pendientes no se cancelan, pero no son ventas reales todavía.</p>}
      </div>}
      <Card pad={false}>
        {shown.length ? <div className="rp-scroll"><table className="tbl rp-tbl">
          <thead><tr>{r.cols.map(head)}</tr></thead>
          <tbody>{shown.map(x => <tr key={x.key}>{r.cols.map(c => <td key={c.k} className={(c.t === 'text' || c.t === 'date' ? '' : 'num') + (c.warn && x[c.k] >= c.warn ? ' warn' : '')}>
            {c.main ? <span className="rp-bar-cell"><i style={{ width: Math.max(2, (Math.abs(x[c.k] || 0) / max) * 100) + '%' }} />{fmtCell(c, x[c.k], S)}</span>
              : c.link ? <a className="link" href={c.link(x)}>{fmtCell(c, x[c.k], S)}</a> : <>{c.neg && x[c.k] > 0 ? '−' : ''}{fmtCell(c, x[c.k], S)}</>}
          </td>)}</tr>)}</tbody>
          <tfoot><tr>{r.cols.map((c, i) => <td key={c.k} className={c.t === 'text' || c.t === 'date' ? '' : 'num'}>{i === 0 ? 'Total' : c.k in totals ? (c.neg && totals[c.k] > 0 ? '−' : '') + fmtCell(c, totals[c.k], S) : c.calc ? '100 %' : ''}</td>)}</tr></tfoot>
        </table></div> : <p className="muted" style={{ padding: 20 }}>No hay datos en este periodo. Prueba con un periodo más largo o incluye los pedidos pendientes.</p>}
      </Card>
    </div>
  );
}
