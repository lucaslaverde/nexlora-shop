// Facturación: régimen tributario, comprobantes de venta numerados y control del tope de 3.500 UVT
// a partir del cual una persona natural queda obligada a facturar electrónicamente ante la DIAN.
import React, { useState } from 'react';
import { Printer, Download, Receipt } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { Card, Field, Badge, Empty, Btn } from '../ui.jsx';

import { UVT_2026, REGIMES, billingOf, invoiceNo, yearSales } from '../commerce/billing.js';
export { REGIMES, billingOf, invoiceNo };

export function BillingSettings() {
  const { state, mutate } = useStore();
  const S = state.settings; const b = billingOf(S);
  const set = patch => mutate(st => { st.settings.billing = { ...billingOf(st.settings), ...patch }; });
  const cap = 3500 * UVT_2026; const sold = yearSales(state); const pct = Math.min(100, (sold / cap) * 100);
  return (
    <Card title="Facturación">
      <div className="grid-2">
        <Field label="Tu régimen" hint="Lo dice tu RUT (casilla 53, responsabilidades). Si no tienes RUT, sácalo gratis en dian.gov.co."><select className="input" value={b.regime} onChange={e => set({ regime: e.target.value })}>{Object.entries(REGIMES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select></Field>
        <Field label="Prefijo de tus comprobantes" hint={`Así se numeran: ${b.prefix}-00001, ${b.prefix}-00002…`}><input className="input" maxLength={6} value={b.prefix} onChange={e => set({ prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CV' })} /></Field>
      </div>
      {b.regime === 'no_iva' ? (
        <>
          <p className="muted sm">Como persona natural <b>no responsable de IVA</b> normalmente <b>no estás obligado a facturar electrónicamente</b> mientras tus ingresos del año sean menores a 3.500 UVT ({money(cap, S)} en 2026) y no estés en el Régimen Simple. Tus clientes reciben un comprobante de venta numerado y tus precios no llevan IVA.</p>
          <div className="row between sm"><span>Ventas pagadas en {new Date().getFullYear()}</span><b>{money(sold, S)} de {money(cap, S)}</b></div>
          <div className="bar" style={{ height: 8, background: 'var(--panel-2)', borderRadius: 99, overflow: 'hidden', margin: '6px 0' }}><i style={{ display: 'block', height: '100%', width: pct + '%', background: pct > 80 ? '#ff3b30' : 'var(--brand)' }} /></div>
          {pct > 80 && <p className="ai-err">⚠️ Te acercas al tope: habla con un contador para pasarte a factura electrónica a tiempo.</p>}
        </>
      ) : (
        <p className="muted sm">Debes emitir <b>factura electrónica</b> por cada venta. Hazlo con un proveedor (la DIAN tiene uno gratuito; Alegra o Siigo cobran pero se conectan fácil). Desde Pedidos → Comprobantes puedes exportar el mes para facturar o pasárselo a tu contador.</p>
      )}
      <p className="muted sm">Esto es orientación general, no asesoría tributaria: confírmalo con un contador.</p>
    </Card>
  );
}

// Pedidos → Comprobantes: todas las ventas con su número, para imprimir o exportar al contador.
export function InvoiceList() {
  const { state } = useStore();
  const S = state.settings;
  const months = [...new Set(state.orders.map(o => o.createdAt.slice(0, 7)))].sort().reverse();
  const [month, setMonth] = useState(months[0] || new Date().toISOString().slice(0, 7));
  const list = state.orders.filter(o => o.createdAt.startsWith(month) && o.status !== 'cancelado').sort((a, b) => a.number - b.number);
  const name = o => state.customers.find(c => c.id === o.customerId)?.name || '';
  const csv = () => {
    const rows = [['Comprobante', 'Fecha', 'Cliente', 'Documento', 'Correo', 'Ciudad', 'Subtotal', 'Descuento', 'Envío', 'Reembolsado', 'Total', 'Pago', 'Estado del pago']]
      .concat(list.map(o => { const c = state.customers.find(x => x.id === o.customerId) || {}; return [invoiceNo(o, S), o.createdAt.slice(0, 10), c.name || '', c.doc || '', c.email || '', o.city || '', o.subtotal, o.discount || 0, o.shipping || 0, o.refunded || 0, o.total - (o.refunded || 0), o.paymentMethod || '', o.payment]; }));
    const blob = new Blob(['﻿' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `comprobantes-${month}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  const total = list.filter(o => o.payment === 'pagado').reduce((a, o) => a + o.total - (o.refunded || 0), 0);
  return (
    <>
      <div className="row between" style={{ margin: '8px 0 12px' }}>
        <div className="row" style={{ gap: 8 }}>
          <select className="input" style={{ width: 160 }} value={month} onChange={e => setMonth(e.target.value)} aria-label="Mes">{(months.length ? months : [month]).map(m => <option key={m} value={m}>{new Date(m + '-15').toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })}</option>)}</select>
          <Badge tone="green">Pagado: {money(total, S)}</Badge>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Btn icon={Download} disabled={!list.length} onClick={csv}>Exportar para el contador</Btn>
          <a className="btn primary" href={'#/pedidos/imprimir?tipo=factura&ids=' + list.map(o => o.id).join(',')}><Printer size={15} />Imprimir todos</a>
        </div>
      </div>
      {!list.length ? <Card><Empty icon={Receipt} title="Sin ventas este mes" text="Cada pedido genera su comprobante de venta numerado automáticamente." /></Card> : (
        <Card pad={false}><table className="table"><thead><tr><th>Comprobante</th><th>Fecha</th><th>Cliente</th><th>Total</th><th>Pago</th><th /></tr></thead>
          <tbody>{list.map(o => (
            <tr key={o.id}><td className="mono"><b>{invoiceNo(o, S)}</b></td><td>{fmtDate(o.createdAt)}</td><td>{name(o)}</td><td>{money(o.total - (o.refunded || 0), S)}</td><td><Badge tone={o.payment === 'pagado' ? 'green' : 'yellow'}>{o.payment}</Badge></td>
              <td><a className="link" href={'#/pedidos/imprimir?tipo=factura&ids=' + o.id}>Ver</a></td></tr>
          ))}</tbody></table></Card>
      )}
      <p className="muted sm">{REGIMES[billingOf(S).regime].note}</p>
    </>
  );
}
