// Primera compra («colección inicial»): pocos productos para empezar a vender sin inventario grande.
// Por línea: proveedor, cantidad, costo de factura, precio de venta, envío y comisión → ganancia real.
// Mientras el costo no venga de una factura se marca «estimado». Desde aquí se guardan los costos reales
// en los productos y se crea una orden de compra (borrador) por proveedor.
import React from 'react';
import { ShoppingBag, Save, ClipboardList, Trash2, Plus } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { uid } from '../seed.js';
import { Card, Badge, PageHead, Btn, Field, Combo, Empty } from '../ui.jsx';

const num = v => (v === '' || v == null ? 0 : Number(v) || 0);
export const KIT_DEFAULTS = { items: [], feePct: 0, feeFixed: 0, shipPerUnit: 0, freight: 0, note: '' };

// Cálculo puro (lo usa la prueba): ganancia por unidad y totales.
export function kitMath(kit) {
  const k = { ...KIT_DEFAULTS, ...kit };
  const units = k.items.reduce((a, i) => a + num(i.qty), 0);
  const freightUnit = units ? num(k.freight) / units : 0;
  const lines = k.items.map(i => {
    const fee = Math.round(num(i.sell) * num(k.feePct) / 100 + num(k.feeFixed));
    const profit = num(i.sell) - num(i.cost) - num(k.shipPerUnit) - fee - freightUnit;
    return { ...i, fee, freightUnit, profit, margin: num(i.sell) ? profit / num(i.sell) : 0 };
  });
  const invest = k.items.reduce((a, i) => a + num(i.qty) * num(i.cost), 0) + num(k.freight);
  const sales = lines.reduce((a, l) => a + num(l.qty) * num(l.sell), 0);
  const profit = lines.reduce((a, l) => a + num(l.qty) * l.profit, 0);
  // Cuántas unidades (en el orden de la lista, la más rentable primero) hay que vender para recuperar lo invertido.
  let back = 0, got = 0;
  for (const l of [...lines].sort((a, b) => b.profit - a.profit)) for (let q = 0; q < num(l.qty) && got < invest; q++) { got += num(l.sell) - l.fee - num(k.shipPerUnit); back++; }
  return { lines, units, invest, sales, profit, margin: sales ? profit / sales : 0, breakEven: got >= invest ? back : null };
}

export default function StarterKit() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const kit = { ...KIT_DEFAULTS, ...(state.starterKit || {}) };
  const sups = state.suppliers || [];
  const P = id => state.products.find(p => p.id === id);
  const V = i => P(i.productId)?.variants?.find(v => v.id === i.variantId);
  const edit = fn => mutate(st => { st.starterKit = { ...KIT_DEFAULTS, ...(st.starterKit || {}) }; fn(st.starterKit); });
  const line = (k, fn) => edit(x => fn(x.items[k]));
  const m = kitMath(kit);
  const missingSup = kit.items.some(i => !i.supplierId);
  const estimated = kit.items.filter(i => !i.realCost).length;

  const addSupplier = name => { const id = uid('sup'); mutate(st => { (st.suppliers ||= []).push({ id, name, kind: 'nacional', contact: '', phone: '', email: '', leadDays: 3, minOrder: 0, payment: '', notes: 'Creado desde Primera compra' }); }); return id; };
  const saveCosts = () => {
    if (!confirm('¿Guardar estos costos en los productos? Úsalo cuando ya tengas la cotización o la factura.')) return;
    mutate(st => { for (const i of kit.items) { const p = st.products.find(x => x.id === i.productId); if (!p) continue; const v = p.variants?.find(x => x.id === i.variantId); if (v) v.cost = num(i.cost); else p.cost = num(i.cost); if (!v || v.id === p.variants?.[0]?.id) p.cost = num(i.cost); p.costEstimated = false; } st.starterKit.items.forEach(i => { i.realCost = true; }); });
  };
  const makeOrders = () => {
    if (missingSup) return alert('A cada perfume le falta elegir el proveedor.');
    const by = {}; for (const i of kit.items) (by[i.supplierId] ||= []).push(i);
    mutate(st => {
      let n = Math.max(1000, ...(st.purchaseOrders || []).map(p => p.number));
      for (const [supplierId, its] of Object.entries(by)) (st.purchaseOrders ||= []).unshift({ id: uid('po'), number: ++n, supplierId, status: 'borrador', createdAt: new Date().toISOString(), expectedAt: null, items: its.map(i => ({ productId: i.productId, variantId: i.variantId || null, qty: num(i.qty), received: 0, cost: num(i.cost) })), shipping: Object.keys(by).length === 1 ? num(kit.freight) : 0, notes: 'Primera compra' });
    });
    location.hash = '#/proveedores/ordenes';
  };
  const addable = state.products.filter(p => p.status !== 'archivado' && !kit.items.some(i => i.productId === p.id)).map(p => ({ value: p.id, label: p.title }));
  const add = pid => { const p = P(pid); if (!p) return; const v = p.variants?.find(x => /frasco/i.test(x.options?.Tamaño || '')) || p.variants?.[0]; edit(x => { x.items.push({ productId: p.id, variantId: v?.id || null, qty: 1, cost: v?.cost ?? p.cost ?? 0, sell: v?.price ?? p.price, supplierId: '', realCost: !p.costEstimated }); }); };

  return (
    <div className="page">
      <PageHead back="#/proveedores" title="Primera compra" subtitle="Pocos productos para empezar a vender: cuánto inviertes y cuánto ganas de verdad, después del envío y la comisión." actions={<><Btn icon={Save} onClick={saveCosts} disabled={!kit.items.length}>Guardar costos en los productos</Btn><Btn variant="primary" icon={ClipboardList} onClick={makeOrders} disabled={!kit.items.length}>Crear órdenes de compra</Btn></>} />
      {kit.note && <Card><p className="sm" style={{ margin: 0 }}>{kit.note}</p></Card>}
      <div className="kit-kpis">
        <Card><small className="muted">Inversión</small><b className="kit-big">{money(m.invest, S)}</b><small className="muted">{m.units} unidades{num(kit.freight) ? ' + flete' : ''}</small></Card>
        <Card><small className="muted">Si vendes todo</small><b className="kit-big">{money(m.sales, S)}</b></Card>
        <Card><small className="muted">Ganancia</small><b className={'kit-big ' + (m.profit >= 0 ? 'pos' : 'neg')}>{money(Math.round(m.profit), S)}</b><small className="muted">margen {Math.round(m.margin * 100)} %</small></Card>
        <Card><small className="muted">Recuperas la inversión</small><b className="kit-big">{m.breakEven ? m.breakEven + ' ventas' : '—'}</b><small className="muted">de {m.units}</small></Card>
      </div>
      {estimated > 0 && <p className="kit-warn">⚠ {estimated} {estimated === 1 ? 'costo es' : 'costos son'} <b>estimado{estimated === 1 ? '' : 's'}</b>: cámbialos por el precio de la cotización o la factura del distribuidor. Hasta entonces la ganancia no es real.</p>}
      <Card title="Productos" pad={false}>
        {!kit.items.length ? <Empty title="Aún no hay productos" text="Agrega los que vas a comprar primero." /> : (
          <div className="table-wrap"><table className="table kit-table">
            <thead><tr><th>Producto</th><th>Proveedor</th><th className="r">Cant.</th><th className="r">Costo c/u</th><th className="r">Venta c/u</th><th className="r">Ganancia c/u</th><th className="r">Margen</th><th /></tr></thead>
            <tbody>{m.lines.map((l, k) => { const p = P(l.productId); const v = V(l); return (
              <tr key={l.productId + k}>
                <td className="kit-p"><div className="kit-prod">{p?.image && <img src={p.image} alt="" />}<div><b>{p?.title || 'Producto eliminado'}</b><small className="muted">{v?.options?.Tamaño || ''}{l.why ? ' · ' + l.why : ''}</small></div></div></td>
                <td data-l="Proveedor"><Combo value={l.supplierId} options={sups.map(s => ({ value: s.id, label: s.name }))} onChange={x => line(k, i => { i.supplierId = x; })} onCreate={addSupplier} placeholder="Elegir o crear" ariaLabel={'Proveedor de ' + (p?.title || '')} /></td>
                <td className="r" data-l="Cantidad"><input className="input kit-n" type="number" min="0" value={l.qty} aria-label="Cantidad" onChange={e => line(k, i => { i.qty = e.target.value; })} /></td>
                <td className="r" data-l="Costo c/u"><input className="input kit-n" type="number" min="0" value={l.cost} aria-label="Costo de factura" onChange={e => line(k, i => { i.cost = e.target.value; i.realCost = true; })} />{!l.realCost && <div><Badge tone="yellow">estimado</Badge></div>}</td>
                <td className="r" data-l="Venta c/u"><input className="input kit-n" type="number" min="0" value={l.sell} aria-label="Precio de venta" onChange={e => line(k, i => { i.sell = e.target.value; })} /></td>
                <td data-l="Ganancia c/u" className={'r ' + (l.profit >= 0 ? 'pos' : 'neg')}><b>{money(Math.round(l.profit), S)}</b>{l.fee > 0 && <small className="muted kit-fee">−{money(l.fee, S)} comisión</small>}</td>
                <td className="r" data-l="Margen">{Math.round(l.margin * 100)} %</td>
                <td className="kit-x"><button className="icon-btn" aria-label="Quitar" onClick={() => edit(x => { x.items.splice(k, 1); })}><Trash2 size={15} /></button></td>
              </tr>); })}</tbody>
          </table></div>)}
        <div className="kit-add"><Plus size={15} /><Combo value="" options={addable} create={false} onChange={add} placeholder="Agregar otro producto" ariaLabel="Agregar producto" /></div>
      </Card>
      <Card title="Gastos que se restan de cada venta">
        <div className="kit-costs">
          <Field label="Comisión de pago (%)" hint="La de tu pasarela. Transferencia o contra entrega: 0."><input className="input" type="number" step="0.1" min="0" value={kit.feePct} onChange={e => edit(x => { x.feePct = e.target.value; })} /></Field>
          <Field label="Comisión fija por pago" hint="Si tu pasarela cobra un valor fijo."><input className="input" type="number" min="0" value={kit.feeFixed} onChange={e => edit(x => { x.feeFixed = e.target.value; })} /></Field>
          <Field label="Envío que pagas tú, por unidad" hint="Solo si das envío gratis o lo asumes."><input className="input" type="number" min="0" value={kit.shipPerUnit} onChange={e => edit(x => { x.shipPerUnit = e.target.value; })} /></Field>
          <Field label="Flete del proveedor (total)" hint="Se reparte entre las unidades."><input className="input" type="number" min="0" value={kit.freight} onChange={e => edit(x => { x.freight = e.target.value; })} /></Field>
        </div>
      </Card>
    </div>
  );
}

export const StarterIcon = ShoppingBag;
