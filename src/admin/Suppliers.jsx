// Proveedores y órdenes de compra.
// - Ficha de cada proveedor: contacto, tiempos de entrega, pedido mínimo, condiciones de pago.
// - "Por reponer": productos con stock bajo agrupados por proveedor, con cantidad sugerida.
// - Órdenes de compra: borrador → enviada (WhatsApp o correo con el pedido escrito) → recibida.
//   Al recibir, el inventario sube solo y el costo del producto se actualiza.
import React, { useState } from 'react';
import { Truck, Plus, MessageCircle, Mail, Phone, Clock, PackageCheck, Trash2, Printer, Send, ArrowRight, Star, MapPin, Boxes, ClipboardList } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { hasVariants, totalStock, variantLabel } from '../commerce/pricing.js';
import { useDirty, Card, Badge, PageHead, Tabs, Btn, LinkBtn, Field, Empty } from '../ui.jsx';
import IndexFilters from './IndexFilters.jsx';
import WaitList from './WaitList.jsx';
import { logStock } from './Inventory.jsx';
import Dropshipping from './Dropshipping.jsx';
import StarterKit from './StarterKit.jsx';

export const KIND = { nacional: 'Nacional', importacion: 'Importación', dropshipping: 'Dropshipping' };
const PO_STATUS = { borrador: ['Borrador', 'gray'], enviada: ['Enviada', 'blue'], parcial: ['Recibida en parte', 'yellow'], recibida: ['Recibida', 'green'], cancelada: ['Cancelada', 'gray'] };
const LOW = 10, TARGET = 30;
const short = n => (n || '').replace(/ \(ejemplo\)$/, '');

// Todas las líneas de inventario (producto o variante) con su proveedor.
function stockLines(state) {
  return state.products.filter(p => p.status !== 'archivado').flatMap(p => (hasVariants(p) ? p.variants.map(v => ({ p, v, stock: v.stock, sku: v.sku })) : [{ p, v: null, stock: p.stock, sku: p.sku }]));
}
const suggestQty = (stock, sup) => { const q = Math.max(0, TARGET - stock); return sup?.kind === 'importacion' ? Math.max(50, Math.ceil(q / 10) * 10) : q; };
const lineTitle = (state, it) => { const p = state.products.find(x => x.id === it.productId); const v = p?.variants?.find(x => x.id === it.variantId); return (p?.title || 'Producto eliminado') + (v ? ' · ' + variantLabel(v) : ''); };
const lineSku = (state, it) => { const p = state.products.find(x => x.id === it.productId); const v = p?.variants?.find(x => x.id === it.variantId); return v?.sku || p?.sku || ''; };
export const poTotal = po => po.items.reduce((a, i) => a + i.qty * i.cost, 0) + (Number(po.shipping) || 0);
const waUrl = (phone, text) => { const d = String(phone || '').replace(/\D/g, ''); return `https://wa.me/${d ? (d.length === 10 ? '57' + d : d) : ''}?text=${encodeURIComponent(text)}`; };

export function poMessage(state, po) {
  const sup = state.suppliers.find(x => x.id === po.supplierId);
  const lines = po.items.map(i => `• ${i.qty} × ${lineTitle(state, i)}${lineSku(state, i) ? ` (SKU ${lineSku(state, i)})` : ''}`).join('\n');
  return `Hola ${sup?.contact || ''}, te escribo de ${state.settings.storeName}.\nQuisiera hacer este pedido (orden OC-${po.number}):\n${lines}\n\n¿Me confirmas disponibilidad, precio y fecha de entrega? Gracias.`;
}

export default function Suppliers({ sub, id }) {
  if (sub === 'dropshipping') return <Dropshipping tab={id} />;
  if (sub === 'primera-compra') return <StarterKit />;
  if (sub === 'ordenes' && id) return <PurchaseOrder key={id} id={id} />;
  if (sub && sub !== 'ordenes' && sub !== 'reponer') return <SupplierDetail key={sub} id={sub} />;
  const tab = sub || 'proveedores';
  return (
    <div className="page">
      <PageHead title="Proveedores" subtitle="A quién le compras, qué te falta y qué viene en camino." actions={<><LinkBtn icon={Truck} href="#/proveedores/dropshipping">Dropshipping</LinkBtn><LinkBtn icon={ClipboardList} href="#/proveedores/ordenes/nueva">Crear orden de compra</LinkBtn><LinkBtn variant="primary" icon={Plus} href="#/proveedores/nuevo">Agregar proveedor</LinkBtn></>} />
      <SupplierStats />
      <Tabs className="subnav-tabs" value={tab} onChange={t => (location.hash = '#/proveedores' + (t === 'proveedores' ? '' : '/' + t))} tabs={[{ id: 'proveedores', label: 'Proveedores' }, { id: 'reponer', label: 'Por reponer' }, { id: 'ordenes', label: 'Órdenes de compra' }]} />
      {tab === 'proveedores' && <SupplierGrid />}
      {tab === 'reponer' && <Reorder />}
      {tab === 'ordenes' && <PoList />}
    </div>
  );
}

function SupplierStats() {
  const { state } = useStore();
  const S = state.settings;
  const pos = state.purchaseOrders || [];
  const open = pos.filter(p => ['enviada', 'parcial'].includes(p.status));
  const low = stockLines(state).filter(l => l.stock < LOW && l.p.status === 'activo');
  const stockValue = stockLines(state).reduce((a, l) => a + l.stock * (l.v?.cost ?? l.p.cost ?? 0), 0);
  return (
    <div className="stat-strip">
      <div><span>Proveedores</span><b>{(state.suppliers || []).length}</b></div>
      <div><span>Órdenes en camino</span><b>{open.length}</b><small>{money(open.reduce((a, p) => a + poTotal(p), 0), S)}</small></div>
      <div className={low.length ? 'warn' : ''}><span>Referencias por reponer</span><b>{low.length}</b><small>stock menor a {LOW}</small></div>
      <div><span>Inventario a costo</span><b>{money(stockValue, S)}</b></div>
    </div>
  );
}

function SupplierGrid() {
  const { state } = useStore();
  const list = state.suppliers || [];
  if (!list.length) return <Card><Empty icon={Truck} title="Agrega tu primer proveedor" text="Guarda su contacto, tiempos de entrega y condiciones. Después pídele por WhatsApp lo que te falta con un toque." action={<LinkBtn variant="primary" href="#/proveedores/nuevo">Agregar proveedor</LinkBtn>} /></Card>;
  const lines = stockLines(state);
  return (
    <div className="sup-grid">
      {list.map(s => {
        const prods = state.products.filter(p => p.supplierId === s.id);
        const low = lines.filter(l => l.p.supplierId === s.id && l.stock < LOW && l.p.status === 'activo');
        const onWay = (state.purchaseOrders || []).filter(p => p.supplierId === s.id && ['enviada', 'parcial'].includes(p.status));
        return (
          <a key={s.id} className="sup-card" href={'#/proveedores/' + s.id}>
            <div className="sup-card-h">
              <div className="sup-av" style={{ background: s.color || '#8e8e93' }}>{short(s.name)[0]}</div>
              <div className="sup-card-t"><b>{short(s.name)}</b><span><MapPin size={12} /> {[s.city, s.country].filter(Boolean).join(', ')}</span></div>
              <Badge tone={s.kind === 'importacion' ? 'purple' : s.kind === 'dropshipping' ? 'blue' : 'green'}>{KIND[s.kind] || s.kind}</Badge>
            </div>
            <div className="sup-card-stats">
              <div><b>{prods.length}</b><span>productos</span></div>
              <div><b>{s.leadDays} d</b><span>entrega</span></div>
              <div className={low.length ? 'warn' : ''}><b>{low.length}</b><span>por reponer</span></div>
              <div><b>{onWay.length}</b><span>en camino</span></div>
            </div>
            <div className="sup-card-imgs">{prods.slice(0, 5).map(p => <img key={p.id} src={p.image} alt="" loading="lazy" />)}</div>
            <div className="sup-card-f"><span className="muted sm">{s.contact} · {s.payTerms}</span>{s.rating ? <span className="sup-stars">{'★'.repeat(s.rating)}<i>{'★'.repeat(5 - s.rating)}</i></span> : null}</div>
          </a>
        );
      })}
    </div>
  );
}

// Crea una orden de compra en borrador con lo sugerido y abre su página.
function useNewPo() {
  const { state, mutate } = useStore();
  return (supplierId, items = []) => {
    const number = Math.max(1000, ...(state.purchaseOrders || []).map(p => p.number)) + 1;
    const id = uid('po');
    mutate(st => { (st.purchaseOrders ||= []).unshift({ id, number, supplierId, status: 'borrador', createdAt: new Date().toISOString(), expectedAt: null, items, shipping: 0, notes: '' }); });
    location.hash = '#/proveedores/ordenes/' + id;
  };
}

function Reorder() {
  const { state } = useStore();
  const S = state.settings;
  const newPo = useNewPo();
  const low = stockLines(state).filter(l => l.stock < LOW && l.p.status === 'activo');
  const groups = (state.suppliers || []).map(s => ({ s, lines: low.filter(l => l.p.supplierId === s.id) })).filter(g => g.lines.length);
  const orphan = low.filter(l => !l.p.supplierId || !state.suppliers.some(s => s.id === l.p.supplierId));
  const onWay = (pid, vid) => (state.purchaseOrders || []).filter(p => ['enviada', 'parcial', 'borrador'].includes(p.status)).flatMap(p => p.items).filter(i => i.productId === pid && (i.variantId || null) === (vid || null)).reduce((a, i) => a + i.qty - (i.received || 0), 0);
  if (!low.length) return <Card><Empty icon={PackageCheck} title="Todo tiene buen stock" text={`Cuando una referencia baje de ${LOW} unidades aparecerá aquí con la cantidad sugerida para pedir.`} /></Card>;
  return (
    <div className="stack">
      {groups.map(({ s, lines }) => {
        const items = lines.map(l => ({ productId: l.p.id, variantId: l.v?.id || null, qty: Math.max(0, suggestQty(l.stock, s) - onWay(l.p.id, l.v?.id)), received: 0, cost: l.v?.cost ?? l.p.cost ?? 0 })).filter(i => i.qty > 0);
        const total = items.reduce((a, i) => a + i.qty * i.cost, 0);
        return (
          <Card key={s.id} title={<span className="row"><span className="sup-av sm" style={{ background: s.color }}>{short(s.name)[0]}</span>{short(s.name)}</span>}
            actions={<><span className="muted sm">Llega en ~{s.leadDays} días · mínimo {money(s.minOrder || 0, S)}</span><Btn variant="primary" icon={ClipboardList} disabled={!items.length} onClick={() => newPo(s.id, items)}>Crear orden ({money(total, S)})</Btn></>}>
            <table className="table">
              <thead><tr><th>Producto</th><th>SKU</th><th>Stock</th><th>En camino</th><th className="r">Sugerido</th><th className="r">Costo</th></tr></thead>
              <tbody>{lines.map(l => { const w = onWay(l.p.id, l.v?.id); return (
                <tr key={l.p.id + (l.v?.id || '')} onClick={() => (location.hash = '#/productos/' + l.p.id)}>
                  <td><div className="prod"><img src={l.v?.image || l.p.image} alt="" /><div><b>{l.p.title}</b>{l.v && <div className="muted sm">{variantLabel(l.v)}</div>}</div></div></td>
                  <td className="muted">{l.sku}</td>
                  <td><span className={'stock-pill ' + (l.stock <= 0 ? 'agotado' : 'bajo')}>{l.stock <= 0 ? 'Agotado' : l.stock}</span></td>
                  <td className="muted">{w || '—'}</td>
                  <td className="r"><b>{Math.max(0, suggestQty(l.stock, s) - w)}</b></td>
                  <td className="r muted">{money(l.v?.cost ?? l.p.cost ?? 0, S)}</td>
                </tr>
              ); })}</tbody>
            </table>
            {s.minOrder > total && total > 0 && <p className="muted sm card-b">El pedido sugerido está por debajo del mínimo de este proveedor ({money(s.minOrder, S)}). Puedes agregar más unidades en la orden.</p>}
          </Card>
        );
      })}
      {orphan.length > 0 && <Card title="Sin proveedor asignado"><p className="muted sm">Asigna un proveedor en la ficha de cada producto para poder pedirlos desde aquí: {orphan.map(l => l.p.title).filter((x, i, a) => a.indexOf(x) === i).join(', ')}.</p></Card>}
    </div>
  );
}

function PoList() {
  const { state } = useStore();
  const S = state.settings;
  const pos = state.purchaseOrders || [];
  const sup = id => state.suppliers.find(x => x.id === id);
  if (!pos.length) return <Card><Empty icon={ClipboardList} title="Aún no hay órdenes de compra" text="Crea una desde «Por reponer» o desde la ficha de un proveedor." action={<LinkBtn variant="primary" href="#/proveedores/reponer">Ver qué falta</LinkBtn>} /></Card>;
  const filters = [
    { key: 'status', label: 'Estado', options: () => Object.entries(PO_STATUS).map(([k, v]) => ({ value: k, label: v[0] })), test: (p, v) => v.includes(p.status) },
    { key: 'supplier', label: 'Proveedor', options: () => state.suppliers.map(x => ({ value: x.id, label: x.name, dot: x.color })), test: (p, v) => v.includes(p.supplierId) },
  ];
  const sorts = [{ key: 'date', label: 'Fecha', get: p => p.createdAt, asc: 'Más antiguas', desc: 'Más recientes', dir: 'desc' }, { key: 'total', label: 'Total', get: poTotal, asc: 'Menor a mayor', desc: 'Mayor a menor', dir: 'desc' }];
  const views = [{ id: 'abiertas', label: 'En camino', applied: { status: ['enviada', 'parcial'] } }, { id: 'borradores', label: 'Borradores', applied: { status: ['borrador'] } }, { id: 'recibidas', label: 'Recibidas', applied: { status: ['recibida'] } }];
  return (
    <Card pad={false} className="ix-card">
      <IndexFilters entity="ordenes-compra" items={pos} filters={filters} sorts={sorts} views={views} search={p => ['OC-' + p.number, sup(p.supplierId)?.name, ...p.items.map(i => lineTitle(state, i))].join(' ')} placeholder="Buscar orden, proveedor o producto">
        {list => (
          <div className="table-wrap"><table className="table ix-table">
            <thead><tr><th>Orden</th><th>Proveedor</th><th>Estado</th><th>Creada</th><th>Llegada esperada</th><th>Recibido</th><th className="r">Total</th></tr></thead>
            <tbody>{list.map(p => { const s = sup(p.supplierId); const u = p.items.reduce((a, i) => a + i.qty, 0); const r = p.items.reduce((a, i) => a + (i.received || 0), 0); return (
              <tr key={p.id} onClick={() => (location.hash = '#/proveedores/ordenes/' + p.id)}>
                <td><a className="row-link" href={'#/proveedores/ordenes/' + p.id} onClick={e => e.stopPropagation()}><b>OC-{p.number}</b></a></td>
                <td>{s ? <span className="sup-pill"><i style={{ background: s.color }} />{short(s.name)}</span> : '—'}</td>
                <td><Badge tone={PO_STATUS[p.status]?.[1]}>{PO_STATUS[p.status]?.[0]}</Badge></td>
                <td className="muted">{fmtDate(p.createdAt)}</td>
                <td className="muted">{p.expectedAt ? fmtDate(p.expectedAt) : '—'}</td>
                <td><div className="mini-bar"><i style={{ width: `${u ? (r / u) * 100 : 0}%` }} /></div><span className="muted sm">{r} de {u}</span></td>
                <td className="r"><b>{money(poTotal(p), S)}</b></td>
              </tr>
            ); })}</tbody>
          </table></div>
        )}
      </IndexFilters>
    </Card>
  );
}

const BLANK = { name: '', kind: 'nacional', contact: '', phone: '', email: '', city: '', country: 'Colombia', leadDays: 3, minOrder: 0, payTerms: 'Contado', currency: 'COP', rating: 0, notes: '', color: '#007aff' };

function SupplierDetail({ id }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const isNew = id === 'nuevo';
  const existing = (state.suppliers || []).find(s => s.id === id);
  const [f, setF] = useState(() => (existing ? structuredClone(existing) : { ...BLANK, id: uid('sup') }));
  const [saved, setSaved] = useState(false);
  const newPo = useNewPo();
  const mark = useDirty(f);
  if (!isNew && !existing) return <div className="page"><Empty title="Proveedor no encontrado" action={<LinkBtn href="#/proveedores">Volver</LinkBtn>} /></div>;
  const set = (k, v) => { setF({ ...f, [k]: v }); setSaved(false); };
  const save = () => { mark(); mutate(st => { st.suppliers ||= []; const i = st.suppliers.findIndex(x => x.id === f.id); const c = { ...f, leadDays: +f.leadDays || 0, minOrder: +f.minOrder || 0 }; if (i >= 0) st.suppliers[i] = c; else st.suppliers.push(c); }); setSaved(true); if (isNew) location.hash = '#/proveedores/' + f.id; };
  const remove = () => { if (!confirm('¿Eliminar este proveedor? Sus productos quedan sin proveedor.')) return; mutate(st => { st.suppliers = st.suppliers.filter(x => x.id !== f.id); st.products.forEach(p => { if (p.supplierId === f.id) delete p.supplierId; }); }); location.hash = '#/proveedores'; };
  const prods = state.products.filter(p => p.supplierId === f.id);
  const pos = (state.purchaseOrders || []).filter(p => p.supplierId === f.id);
  const lowItems = stockLines(state).filter(l => l.p.supplierId === f.id && l.stock < LOW && l.p.status === 'activo').map(l => ({ productId: l.p.id, variantId: l.v?.id || null, qty: suggestQty(l.stock, f), received: 0, cost: l.v?.cost ?? l.p.cost ?? 0 }));
  const hello = `Hola ${f.contact || ''}, te escribo de ${S.storeName}. `;
  const spent = pos.filter(p => p.status !== 'cancelada').reduce((a, p) => a + poTotal(p), 0);
  return (
    <div className="page">
      <PageHead back="#/proveedores" title={isNew ? 'Agregar proveedor' : short(f.name)} subtitle={!isNew && [KIND[f.kind], f.city, f.country].filter(Boolean).join(' · ')}
        actions={<>{!isNew && <Btn icon={Trash2} variant="danger" onClick={remove}>Eliminar</Btn>}<Btn variant="primary" onClick={save} disabled={!f.name.trim()}>{saved ? 'Guardado ✓' : 'Guardar'}</Btn></>} />
      {!isNew && (
        <div className="contact-row">
          <a className="contact-btn wa" href={waUrl(f.phone, hello)} target="_blank" rel="noreferrer"><MessageCircle size={18} /><span>WhatsApp<small>{f.phone || 'elige el contacto'}</small></span></a>
          <a className="contact-btn" href={`mailto:${f.email}?subject=${encodeURIComponent('Pedido ' + S.storeName)}&body=${encodeURIComponent(hello)}`}><Mail size={18} /><span>Correo<small>{f.email || 'sin correo'}</small></span></a>
          {f.phone && <a className="contact-btn" href={'tel:' + f.phone}><Phone size={18} /><span>Llamar<small>{f.phone}</small></span></a>}
          <button className="contact-btn primary" disabled={!lowItems.length} onClick={() => newPo(f.id, lowItems)}><ClipboardList size={18} /><span>Pedir lo que falta<small>{lowItems.length ? `${lowItems.length} referencias` : 'todo con stock'}</small></span></button>
        </div>
      )}
      <div className="grid-main">
        <div className="stack">
          {!isNew && (
            <Card title={`Productos de este proveedor (${prods.length})`} actions={<LinkBtn href="#/productos">Asignar desde productos</LinkBtn>} pad={false}>
              {prods.length ? <table className="table">
                <thead><tr><th>Producto</th><th>Stock</th><th className="r">Costo</th><th className="r">Precio</th><th className="r">Margen</th></tr></thead>
                <tbody>{prods.map(p => { const st = totalStock(p); const m = p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : 0; return (
                  <tr key={p.id} onClick={() => (location.hash = '#/productos/' + p.id)}>
                    <td><div className="prod"><img src={p.image} alt="" /><div><b>{p.title}</b><div className="muted sm">{p.sku}</div></div></div></td>
                    <td><span className={'stock-pill ' + (st <= 0 ? 'agotado' : st < LOW ? 'bajo' : 'ok')}>{st <= 0 ? 'Agotado' : st}</span></td>
                    <td className="r muted">{money(p.cost || 0, S)}</td><td className="r">{money(p.price, S)}</td><td className={'r ' + (m < 40 ? 'warn' : '')}>{m}%</td>
                  </tr>
                ); })}</tbody>
              </table> : <div className="card-b"><p className="muted">Aún no hay productos con este proveedor. En la ficha de cada producto elige el proveedor en «Organización».</p></div>}
            </Card>
          )}
          {!isNew && (
            <Card title="Órdenes de compra" pad={false} actions={<Btn icon={Plus} onClick={() => newPo(f.id, [])}>Nueva orden</Btn>}>
              {pos.length ? <table className="table"><tbody>{pos.map(p => (
                <tr key={p.id} onClick={() => (location.hash = '#/proveedores/ordenes/' + p.id)}>
                  <td><b>OC-{p.number}</b></td><td className="muted">{fmtDate(p.createdAt)}</td><td><Badge tone={PO_STATUS[p.status]?.[1]}>{PO_STATUS[p.status]?.[0]}</Badge></td><td className="muted">{p.items.reduce((a, i) => a + i.qty, 0)} unidades</td><td className="r"><b>{money(poTotal(p), S)}</b></td>
                </tr>
              ))}</tbody></table> : <div className="card-b"><p className="muted">Sin órdenes todavía.</p></div>}
            </Card>
          )}
          <Card title="Datos del proveedor">
            <div className="grid-2">
              <Field label="Nombre"><input className="input" value={f.name} onChange={e => set('name', e.target.value)} placeholder="Distribuidora…" /></Field>
              <Field label="Tipo"><select className="input" value={f.kind} onChange={e => set('kind', e.target.value)}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              <Field label="Persona de contacto"><input className="input" value={f.contact} onChange={e => set('contact', e.target.value)} /></Field>
              <Field label="WhatsApp o teléfono" hint="Con indicativo si es de otro país (ej. 86…)"><input className="input" inputMode="tel" value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="300 123 4567" /></Field>
              <Field label="Correo"><input className="input" type="email" value={f.email} onChange={e => set('email', e.target.value)} /></Field>
              <Field label="Color"><input className="input" type="color" value={f.color} onChange={e => set('color', e.target.value)} style={{ padding: 4 }} /></Field>
              <Field label="Ciudad"><input className="input" value={f.city} onChange={e => set('city', e.target.value)} /></Field>
              <Field label="País"><input className="input" value={f.country} onChange={e => set('country', e.target.value)} /></Field>
            </div>
          </Card>
          <Card title="Condiciones">
            <div className="grid-2">
              <Field label="Tiempo de entrega (días)"><input className="input" type="number" min="0" value={f.leadDays} onChange={e => set('leadDays', e.target.value)} /></Field>
              <Field label="Pedido mínimo"><input className="input" type="number" min="0" value={f.minOrder} onChange={e => set('minOrder', e.target.value)} /></Field>
              <Field label="Condiciones de pago"><input className="input" value={f.payTerms} onChange={e => set('payTerms', e.target.value)} placeholder="Contado, crédito 30 días…" /></Field>
              <Field label="Moneda"><select className="input" value={f.currency} onChange={e => set('currency', e.target.value)}><option>COP</option><option>USD</option><option>EUR</option><option>CNY</option></select></Field>
            </div>
            <Field label="Notas"><textarea className="input" rows={3} value={f.notes} onChange={e => set('notes', e.target.value)} placeholder="Qué vende, horarios, cómo prefiere que le pidan…" /></Field>
          </Card>
        </div>
        <div className="stack">
          {!isNew && <Card title="Resumen">
            <div className="kv"><span><Clock size={14} /> Entrega</span><b>{f.leadDays} días</b></div>
            <div className="kv"><span><Boxes size={14} /> Productos</span><b>{prods.length}</b></div>
            <div className="kv"><span><ClipboardList size={14} /> Comprado</span><b>{money(spent, S)}</b></div>
            <div className="kv"><span><Star size={14} /> Calificación</span><span className="sup-stars">{[1, 2, 3, 4, 5].map(n => <button key={n} className={n <= f.rating ? '' : 'off'} onClick={() => set('rating', n)} aria-label={n + ' estrellas'}>★</button>)}</span></div>
          </Card>}
          <Card title="Consejo"><p className="muted sm">Pide con tiempo: si un producto se vende 1 por día y el proveedor tarda {f.leadDays || 'N'} días, haz el pedido cuando te queden al menos {Math.max(1, +f.leadDays || 1) + 3} unidades.</p></Card>
        </div>
      </div>
    </div>
  );
}

function PurchaseOrder({ id }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const newPo = useNewPo();
  const [pick, setPick] = useState('');
  const [rec, setRec] = useState({});
  if (id === 'nueva') {
    return (
      <div className="page">
        <PageHead back="#/proveedores/ordenes" title="Nueva orden de compra" subtitle="¿A qué proveedor le vas a pedir?" />
        <div className="sup-grid">{(state.suppliers || []).map(s => <button key={s.id} className="sup-card pick" onClick={() => newPo(s.id, [])}><div className="sup-card-h"><div className="sup-av" style={{ background: s.color }}>{short(s.name)[0]}</div><div className="sup-card-t"><b>{short(s.name)}</b><span>{KIND[s.kind]} · {s.leadDays} días</span></div><ArrowRight size={18} /></div></button>)}</div>
        {!(state.suppliers || []).length && <Card><Empty title="Primero agrega un proveedor" action={<LinkBtn variant="primary" href="#/proveedores/nuevo">Agregar proveedor</LinkBtn>} /></Card>}
      </div>
    );
  }
  const po = (state.purchaseOrders || []).find(p => p.id === id);
  if (!po) return <div className="page"><Empty title="Orden no encontrada" action={<LinkBtn href="#/proveedores/ordenes">Volver</LinkBtn>} /></div>;
  const sup = state.suppliers.find(s => s.id === po.supplierId);
  const edit = fn => mutate(st => fn(st.purchaseOrders.find(p => p.id === id)));
  const draft = po.status === 'borrador';
  const total = poTotal(po);
  const options = stockLines(state).filter(l => !po.items.some(i => i.productId === l.p.id && (i.variantId || null) === (l.v?.id || null)));
  const ownFirst = [...options].sort((a, b) => (b.p.supplierId === po.supplierId) - (a.p.supplierId === po.supplierId));
  const addLine = key => { const l = options.find(x => x.p.id + '|' + (x.v?.id || '') === key); if (!l) return; edit(p => p.items.push({ productId: l.p.id, variantId: l.v?.id || null, qty: suggestQty(l.stock, sup) || 10, received: 0, cost: l.v?.cost ?? l.p.cost ?? 0 })); setPick(''); };
  const markSent = via => {
    edit(p => { p.status = 'enviada'; p.sentAt = new Date().toISOString(); p.sentVia = via; if (!p.expectedAt) { const d = new Date(); d.setDate(d.getDate() + (sup?.leadDays || 3)); p.expectedAt = d.toISOString(); } });
  };
  const receive = all => {
    mutate(st => {
      const p = st.purchaseOrders.find(x => x.id === id);
      p.items.forEach((it, k) => {
        const pending = it.qty - (it.received || 0);
        const n = Math.max(0, Math.min(pending, all ? pending : Number(rec[k] ?? 0)));
        if (!n) return;
        it.received = (it.received || 0) + n;
        const prod = st.products.find(x => x.id === it.productId);
        if (!prod) return;
        if (it.variantId) { const v = prod.variants?.find(x => x.id === it.variantId); if (v) { v.stock = (v.stock || 0) + n; } prod.stock = totalStock(prod); } else prod.stock = (prod.stock || 0) + n;
        logStock(st, { productId: prod.id, variantId: it.variantId || null, delta: n, after: it.variantId ? prod.variants?.find(x => x.id === it.variantId)?.stock : prod.stock, reason: 'Recibido', ref: 'OC-' + p.number });
        if (it.cost) prod.cost = it.cost;
      });
      const done = p.items.every(i => (i.received || 0) >= i.qty);
      p.status = done ? 'recibida' : 'parcial';
      if (done) p.receivedAt = new Date().toISOString();
    });
    setRec({});
  };
  const msg = poMessage(state, po);
  const steps = ['borrador', 'enviada', 'recibida'];
  const at = po.status === 'parcial' ? 1.5 : steps.indexOf(po.status);
  return (
    <div className="page po-page">
      <PageHead back="#/proveedores/ordenes" title={`Orden OC-${po.number}`} subtitle={sup ? `${short(sup.name)} · creada el ${fmtDate(po.createdAt)}` : ''}
        actions={<><Btn icon={Printer} onClick={() => window.print()}>Imprimir</Btn>{draft && <Btn icon={Trash2} variant="danger" onClick={() => { if (confirm('¿Eliminar este borrador?')) { mutate(st => { st.purchaseOrders = st.purchaseOrders.filter(p => p.id !== id); }); location.hash = '#/proveedores/ordenes'; } }}>Eliminar</Btn>}{['enviada', 'parcial'].includes(po.status) && <Btn onClick={() => edit(p => { p.status = 'cancelada'; })}>Cancelar orden</Btn>}</>} />
      {po.status !== 'cancelada' && (
        <div className="po-steps">{['Borrador', 'Enviada al proveedor', 'Recibida'].map((t, i) => <div key={t} className={i < at ? 'done' : i === Math.floor(at) || (i === 1 && po.status === 'parcial') ? 'now' : ''}><i>{i < at ? '✓' : i + 1}</i><span>{t}{i === 2 && po.status === 'parcial' ? ' (en parte)' : ''}</span></div>)}</div>
      )}
      <div className="grid-main">
        <div className="stack">
          <Card title="Productos" pad={false}>
            <table className="table po-table">
              <thead><tr><th>Producto</th><th className="r">Cantidad</th><th className="r">Costo unitario</th>{!draft && <th className="r">Recibido</th>}<th className="r">Subtotal</th>{draft && <th />}</tr></thead>
              <tbody>{po.items.map((it, k) => { const p = state.products.find(x => x.id === it.productId); const v = p?.variants?.find(x => x.id === it.variantId); return (
                <tr key={k}>
                  <td><div className="prod"><img src={v?.image || p?.image} alt="" /><div><b>{p?.title}</b><div className="muted sm">{v ? variantLabel(v) + ' · ' : ''}{v?.sku || p?.sku} · stock {v ? v.stock : p?.stock}</div></div></div></td>
                  <td className="r">{draft ? <input className="input num" type="number" min="1" value={it.qty} onChange={e => edit(p => { p.items[k].qty = Math.max(1, +e.target.value || 1); })} /> : it.qty}</td>
                  <td className="r">{draft ? <input className="input num" type="number" min="0" value={it.cost} onChange={e => edit(p => { p.items[k].cost = Math.max(0, +e.target.value || 0); })} /> : money(it.cost, S)}</td>
                  {!draft && <td className="r">{it.received || 0} / {it.qty}{['enviada', 'parcial'].includes(po.status) && it.received < it.qty && <input className="input num" type="number" min="0" max={it.qty - (it.received || 0)} placeholder="+" value={rec[k] ?? ''} onChange={e => setRec({ ...rec, [k]: e.target.value })} aria-label="Unidades que llegaron" />}</td>}
                  <td className="r"><b>{money(it.qty * it.cost, S)}</b></td>
                  {draft && <td className="r"><button className="ios-mini" aria-label="Quitar" onClick={() => edit(p => { p.items.splice(k, 1); })}><Trash2 size={14} /></button></td>}
                </tr>
              ); })}</tbody>
            </table>
            {draft && <div className="card-b row"><select className="input" value={pick} onChange={e => addLine(e.target.value)} style={{ flex: 1 }}><option value="">+ Agregar producto…</option>{ownFirst.map(l => <option key={l.p.id + (l.v?.id || '')} value={l.p.id + '|' + (l.v?.id || '')}>{l.p.supplierId === po.supplierId ? '' : '(otro proveedor) '}{l.p.title}{l.v ? ' · ' + variantLabel(l.v) : ''} — stock {l.stock}</option>)}</select></div>}
            {!po.items.length && <div className="card-b"><p className="muted">Agrega los productos que le vas a pedir.</p></div>}
          </Card>
          {['enviada', 'parcial'].includes(po.status) && (
            <Card title="Recibir mercancía">
              <p className="muted sm">Cuando llegue el pedido, marca lo que recibiste. El inventario sube solo y el costo del producto se actualiza con el de esta orden.</p>
              <div className="row"><Btn variant="primary" icon={PackageCheck} onClick={() => receive(true)}>Recibí todo</Btn><Btn onClick={() => receive(false)} disabled={!Object.values(rec).some(x => +x > 0)}>Recibir lo marcado</Btn></div>
            </Card>
          )}
          {draft && po.items.length > 0 && (
            <Card title="Enviar al proveedor">
              <pre className="po-msg">{msg}</pre>
              <div className="row">
                <a className="btn primary" href={waUrl(sup?.phone, msg)} target="_blank" rel="noreferrer" onClick={() => markSent('whatsapp')}><MessageCircle size={16} />Enviar por WhatsApp</a>
                <a className="btn" href={`mailto:${sup?.email || ''}?subject=${encodeURIComponent(`Orden de compra OC-${po.number} · ${S.storeName}`)}&body=${encodeURIComponent(msg)}`} onClick={() => markSent('correo')}><Mail size={16} />Enviar por correo</a>
                <Btn icon={Send} onClick={() => markSent('manual')}>Ya la envié</Btn>
              </div>
            </Card>
          )}
          <WaitList productIds={po.items.map(i => i.productId)} title="Clientes esperando estos productos" compact />
        </div>
        <div className="stack">
          <Card title="Proveedor">{sup ? <a className="row" href={'#/proveedores/' + sup.id}><span className="sup-av sm" style={{ background: sup.color }}>{short(sup.name)[0]}</span><div><b>{short(sup.name)}</b><div className="muted sm">{sup.contact} · {sup.payTerms}</div></div></a> : <p className="muted">Proveedor eliminado</p>}</Card>
          <Card title="Total">
            <div className="kv"><span>Productos</span><b>{money(total - (Number(po.shipping) || 0), S)}</b></div>
            <div className="kv"><span>Envío o importación</span>{draft || po.status === 'enviada' ? <input className="input num" type="number" min="0" value={po.shipping} onChange={e => edit(p => { p.shipping = Math.max(0, +e.target.value || 0); })} /> : <b>{money(po.shipping || 0, S)}</b>}</div>
            <div className="kv total"><span>Total</span><b>{money(total, S)}</b></div>
            {sup?.minOrder > 0 && total < sup.minOrder && <p className="warn sm">Falta {money(sup.minOrder - total, S)} para el pedido mínimo.</p>}
          </Card>
          <Card title="Fechas">
            <Field label="Llegada esperada"><input className="input" type="date" value={po.expectedAt ? po.expectedAt.slice(0, 10) : ''} onChange={e => edit(p => { p.expectedAt = e.target.value ? new Date(e.target.value + 'T12:00').toISOString() : null; })} /></Field>
            {po.sentAt && <p className="muted sm">Enviada el {fmtDate(po.sentAt)}{po.sentVia ? ' por ' + po.sentVia : ''}.</p>}
            {po.receivedAt && <p className="muted sm">Recibida el {fmtDate(po.receivedAt)}</p>}
          </Card>
          <Card title="Notas"><textarea className="input" rows={3} value={po.notes || ''} onChange={e => edit(p => { p.notes = e.target.value; })} placeholder="Referencia de pago, guía de envío…" /></Card>
        </div>
      </div>
    </div>
  );
}
