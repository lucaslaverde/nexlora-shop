// Imprimir listas de empaque (para preparar) o comprobantes de venta, uno o varios pedidos a la vez.
// Cada pedido sale en su propia hoja.
import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { PageHead, Btn } from '../ui.jsx';
import { PAY_NAMES } from './Orders.jsx';
import { billingOf, invoiceNo, REGIMES } from '../commerce/billing.js';

export default function PrintOrders() {
  const { state } = useStore();
  const S = state.settings;
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const ids = (qs.get('ids') || '').split(',').filter(Boolean);
  const [kind, setKind] = useState(qs.get('tipo') === 'factura' ? 'factura' : 'empaque');
  const orders = state.orders.filter(o => ids.includes(o.id)).sort((a, b) => a.number - b.number);
  const sku = it => { const p = state.products.find(x => x.id === it.productId); const v = it.variantId && p?.variants?.find(x => x.id === it.variantId); return v?.sku || p?.sku || ''; };
  return (
    <div className="page print-page">
      <PageHead back="#/pedidos" title={`Imprimir ${orders.length} pedido${orders.length === 1 ? '' : 's'}`}
        actions={<><div className="ios-seg no-print"><button className={kind === 'empaque' ? 'on' : ''} onClick={() => setKind('empaque')}>Lista de empaque</button><button className={kind === 'factura' ? 'on' : ''} onClick={() => setKind('factura')}>Comprobante de venta</button></div><Btn variant="primary" icon={Printer} onClick={() => window.print()}>Imprimir</Btn></>} />
      {orders.map(o => {
        const c = state.customers.find(x => x.id === o.customerId) || {};
        return (
          <section key={o.id} className="slip">
            <header>
              <div><h2>{S.storeName}</h2>{kind === 'factura' && S.legal?.name ? <p>{S.legal.name}{S.legal.doc ? ` · ${S.legal.docType || 'CC'} ${S.legal.doc}` : ''}<br />{[S.legal.address, S.legal.city].filter(Boolean).join(', ')}<br />{S.legal.email || S.email}{S.checkout?.whatsapp ? ' · +' + S.checkout.whatsapp : ''}</p> : <p>{S.email}</p>}</div>
              <div className="r"><h3>{kind === 'factura' ? 'Comprobante de venta' : 'Lista de empaque'}</h3><p>{kind === 'factura' && <>N.º <b>{invoiceNo(o, S)}</b><br /></>}Pedido <b>#{o.number}</b><br />{fmtDate(o.createdAt)}</p></div>
            </header>
            <div className="slip-to">
              <div><small>Enviar a</small><b>{c.name || '—'}</b><span>{o.address}</span><span>{[o.city, o.department].filter(Boolean).join(', ')}</span><span>{c.phone}</span></div>
              <div><small>Pago</small><b>{PAY_NAMES[o.paymentMethod] || o.paymentMethod || '—'}</b><span>{o.payment}{o.paymentMethod === 'contraentrega' && o.payment !== 'pagado' ? ` · cobrar ${money(o.total - (o.refunded || 0), S)}` : ''}</span>{o.carrier && <span>{o.carrier}{o.tracking ? ' · guía ' + o.tracking : ''}</span>}</div>
            </div>
            <table>
              <thead><tr><th>{kind === 'empaque' ? '✓' : ''}</th><th>Producto</th><th>SKU</th><th className="r">Cant.</th>{kind === 'factura' && <><th className="r">Precio</th><th className="r">Total</th></>}</tr></thead>
              <tbody>{o.items.map((it, k) => <tr key={k}><td>{kind === 'empaque' ? '☐' : ''}</td><td>{it.title}</td><td>{sku(it)}</td><td className="r"><b>{it.qty}</b></td>{kind === 'factura' && <><td className="r">{money(it.price, S)}</td><td className="r">{money(it.price * it.qty - (it.tierOff || 0), S)}</td></>}</tr>)}</tbody>
            </table>
            {kind === 'factura' ? (
              <div className="slip-sum">
                <div><span>Subtotal</span><span>{money(o.subtotal, S)}</span></div>
                {o.discount > 0 && <div><span>Descuentos</span><span>−{money(o.discount, S)}</span></div>}
                <div><span>Envío</span><span>{o.shipping ? money(o.shipping, S) : 'Gratis'}</span></div>
                {o.refunded > 0 && <div><span>Reembolsado</span><span>−{money(o.refunded, S)}</span></div>}
                <div className="t"><span>Total</span><span>{money(o.total - (o.refunded || 0), S)}</span></div>
              </div>
            ) : <p className="slip-units">{o.items.reduce((a, i) => a + i.qty, 0)} unidades en total{o.notes ? ` · Nota: ${o.notes}` : ''}</p>}
            <footer>Gracias por tu compra en {S.storeName}.{kind === 'factura' ? ' ' + REGIMES[billingOf(S).regime].note + ' Garantía y retracto según la Ley 1480 de 2011; PQR en la tienda.' : ''}</footer>
          </section>
        );
      })}
      {!orders.length && <p className="muted">No hay pedidos para imprimir. Selecciónalos en la lista de pedidos.</p>}
    </div>
  );
}
