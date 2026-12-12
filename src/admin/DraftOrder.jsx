// Pedidos manuales y borradores (como «Draft orders» de Shopify): para ventas por WhatsApp, Instagram,
// teléfono o tienda física. Mismo motor de precios que la tienda (escalonados, códigos, envío).
import React, { useMemo, useState } from 'react';
import { Search, Plus, Minus, Trash2, Save, MessageCircle, CheckCircle2, FilePlus } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { DEPARTAMENTOS } from '../seed2.js';
import { priceCart, resolveLine, hasVariants, variantLabel } from '../commerce/pricing.js';
import { createOrder, ensureContact } from '../crm/engine.js';
import { Card, PageHead, Btn, Empty, Badge } from '../ui.jsx';
import { note } from './orderOps.js';
import { findGift, giftStatus, chargeGift } from './GiftCards.jsx';

const CHANNELS = ['WhatsApp', 'Instagram', 'Teléfono', 'Tienda física', 'TikTok', 'Otro'];
const METHODS = [['contraentrega', 'Contra entrega'], ['transferencia', 'Transferencia'], ['tarjeta', 'Tarjeta / datáfono'], ['efectivo', 'Efectivo']];
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function emptyDraft(state) {
  return { id: uid('dr'), items: [], contactId: '', newContact: { name: '', phone: '', email: '' }, department: '', city: '', address: '', paymentMethod: 'contraentrega', paid: false, channel: 'WhatsApp', code: '', notes: '', createdAt: new Date().toISOString(), number: 'B' + (1001 + (state.draftOrders || []).length) };
}

export default function DraftOrder({ id }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const qs = new URLSearchParams(location.hash.split('?')[1] || '');
  const from = qs.get('de'), forC = qs.get('cliente');
  const [d, setD] = useState(() => {
    const saved = (state.draftOrders || []).find(x => x.id === id);
    if (saved) return structuredClone(saved);
    const base = emptyDraft(state);
    const o = from && state.orders.find(x => x.id === from);
    if (o) Object.assign(base, { items: o.items.filter(i => state.products.some(p => p.id === i.productId)).map(i => ({ productId: i.productId, variantId: i.variantId || null, qty: i.qty })), contactId: o.customerId || '', department: o.department || '', city: o.city || '', address: o.address || '', paymentMethod: o.paymentMethod || 'contraentrega', channel: o.channel || 'WhatsApp', notes: `Repite el pedido #${o.number}` });
    const fc = !o && forC && state.customers.find(x => x.id === forC);
    if (fc) { const a0 = (fc.addresses || [])[0] || {}; Object.assign(base, { contactId: fc.id, city: a0.city || fc.city || '', department: a0.department || fc.department || '', address: a0.address || base.address || '' }); }
    return base;
  });
  const [q, setQ] = useState('');
  const [cq, setCq] = useState('');
  const [done, setDone] = useState(null);
  const [err, setErr] = useState('');
  const set = patch => { setD(x => ({ ...x, ...patch })); setErr(''); };
  const lines = d.items.map(i => resolveLine(state, i)).filter(Boolean);
  const pr = priceCart(state, lines, { code: d.code, department: d.department, contactId: d.contactId });
  const contact = state.customers.find(c => c.id === d.contactId);
  const gift = d.gift ? findGift(state, d.gift) : null;
  const giftOk = gift && giftStatus(gift)[0] === 'activa';
  const giftUse = giftOk ? Math.min(gift.balance, pr.total) : 0;
  // Buscador de productos y variantes.
  const results = useMemo(() => {
    if (!q.trim()) return [];
    const k = norm(q);
    return state.products.filter(p => p.status !== 'archivado').flatMap(p => hasVariants(p) ? p.variants.map(v => ({ p, v })) : [{ p, v: null }])
      .filter(({ p, v }) => norm([p.title, p.sku, v && variantLabel(v), v?.sku].join(' ')).includes(k)).slice(0, 8);
  }, [q, state.products]);
  const add = (p, v) => {
    const ex = d.items.find(i => i.productId === p.id && (i.variantId || null) === (v?.id || null));
    set({ items: ex ? d.items.map(i => (i === ex ? { ...i, qty: i.qty + 1 } : i)) : [...d.items, { productId: p.id, variantId: v?.id || null, qty: 1 }] });
    setQ('');
  };
  const qty = (k, n) => set({ items: d.items.map((i, j) => (j === k ? { ...i, qty: Math.max(1, n) } : i)) });
  const cResults = cq.trim() ? state.customers.filter(c => norm([c.name, c.phone, c.email].join(' ')).includes(norm(cq))).slice(0, 6) : [];
  const pickContact = c => { const a0 = (c.addresses || [])[0] || {}; set({ contactId: c.id, city: d.city || a0.city || c.city || '', department: d.department || a0.department || c.department || '', address: d.address || a0.address || '' }); setCq(''); };
  const save = () => { mutate(st => { st.draftOrders ||= []; const i = st.draftOrders.findIndex(x => x.id === d.id); const v = { ...d, updatedAt: new Date().toISOString(), total: pr.total }; if (i >= 0) st.draftOrders[i] = v; else st.draftOrders.unshift(v); }); setDone({ draft: true }); };
  const phoneOf = () => (contact?.phone || d.newContact.phone || '').replace(/\D/g, '');
  const summary = () => `Hola ${(contact?.name || d.newContact.name || '').split(' ')[0]}, este es tu pedido en ${S.storeName}:\n${lines.map(l => `• ${l.qty} × ${l.p.title} — ${money(l.p.price * l.qty, S)}`).join('\n')}\n${pr.discount ? `Descuento: −${money(pr.discount, S)}\n` : ''}Envío: ${pr.shipping ? money(pr.shipping, S) : 'gratis'}\n*Total: ${money(pr.total, S)}*\nPago: ${METHODS.find(m => m[0] === d.paymentMethod)?.[1]}.\n¿Me confirmas para despacharlo?`;
  const sendWa = () => { const ph = phoneOf(); const to = ph.length === 10 ? '57' + ph : ph; window.open(`https://wa.me/${to}?text=${encodeURIComponent(summary())}`, '_blank', 'noopener'); save(); };
  const create = () => {
    if (!lines.length) return setErr('Agrega al menos un producto.');
    if (!d.contactId && !d.newContact.name.trim()) return setErr('Elige un cliente o escribe el nombre del nuevo.');
    const short = lines.find(l => l.qty > l.p.stock);
    if (short && !confirm(`Solo hay ${short.p.stock} de «${short.p.title}». ¿Crear el pedido igual?`)) return;
    let order;
    mutate(st => {
      const cid = d.contactId || ensureContact(st, { ...d.newContact, city: d.city, source: 'Pedido manual · ' + d.channel, lead: false }).id;
      const coveredByGift = giftOk && giftUse >= pr.total;
      order = createOrder(st, { contactId: cid, items: d.items, department: d.department, city: d.city, address: d.address, paymentMethod: coveredByGift ? 'tarjeta de regalo' : d.paymentMethod, channel: d.channel, code: d.code, notes: d.notes, paid: d.paid || coveredByGift });
      const o = st.orders.find(x => x.id === order.id); note(o, `Pedido creado a mano (${d.channel}).`);
      if (giftOk) { const used = chargeGift(st, d.gift, giftUse, 'Pedido #' + o.number); o.giftCard = { last4: gift.code.slice(-4), amount: used }; note(o, `Pagó ${money(used, S)} con tarjeta de regalo ••••${gift.code.slice(-4)}.`); }
      st.draftOrders = (st.draftOrders || []).filter(x => x.id !== d.id);
    });
    location.hash = '#/pedidos/' + order.id;
  };
  if (done?.draft) return <div className="page"><Card><Empty icon={CheckCircle2} title={`Borrador ${d.number} guardado`} text="Lo encuentras en Pedidos → Borradores. Cuando el cliente confirme, ábrelo y créalo." action={<div className="row"><a className="btn" href="#/pedidos/borradores">Ver borradores</a><Btn variant="primary" onClick={() => setDone(null)}>Seguir editando</Btn></div>} /></Card></div>;
  return (
    <div className="page">
      <PageHead back="#/pedidos" title={id ? `Borrador ${d.number}` : 'Crear pedido'} subtitle="Para ventas por chat, teléfono o en persona. Descuenta inventario y entra al CRM como cualquier pedido."
        actions={<><Btn icon={Save} onClick={save} disabled={!lines.length}>Guardar borrador</Btn>{phoneOf().length >= 10 && <Btn icon={MessageCircle} onClick={sendWa} disabled={!lines.length}>Enviar por WhatsApp</Btn>}<Btn variant="primary" icon={FilePlus} onClick={create}>Crear pedido</Btn></>} />
      {err && <p className="ai-err">⚠️ {err}</p>}
      <div className="grid-main">
        <div className="stack">
          <Card title="Productos">
            <div className="do-search"><Search size={16} /><input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar producto, variante o SKU" aria-label="Buscar producto" />
              {results.length > 0 && <div className="do-results">{results.map(({ p, v }) => <button key={p.id + (v?.id || '')} onClick={() => add(p, v)}><img src={v?.image || p.image} alt="" /><span><b>{p.title}</b>{v && <small>{variantLabel(v)}</small>}</span><span className="muted sm">{(v ? v.stock : p.stock)} disp.</span><b>{money(v ? v.price : p.price, S)}</b></button>)}</div>}
            </div>
            {lines.length ? lines.map((l, k) => (
              <div key={l.key} className="line do-line"><img src={l.p.image} alt="" /><div><b>{l.p.title}</b><div className="muted sm">{money(l.p.price, S)} c/u · {l.p.stock} disponibles{pr.tierLines[l.key] ? ` · escalonado −${money(pr.tierLines[l.key], S)}` : ''}</div></div>
                <div className="do-qty"><button onClick={() => qty(k, l.qty - 1)} aria-label="Menos"><Minus size={14} /></button><input className="input num" type="number" min="1" value={l.qty} onChange={e => qty(k, Number(e.target.value) || 1)} aria-label={'Cantidad de ' + l.p.title} /><button onClick={() => qty(k, l.qty + 1)} aria-label="Más"><Plus size={14} /></button></div>
                <b>{money(l.p.price * l.qty, S)}</b><button className="icon-btn" aria-label={'Quitar ' + l.p.title} onClick={() => set({ items: d.items.filter((_, j) => j !== k) })}><Trash2 size={15} /></button></div>
            )) : <p className="muted sm">Busca arriba y toca un producto para agregarlo.</p>}
          </Card>
          <Card title="Pago">
            <div className="sum"><span>Subtotal</span><span>{money(pr.subtotal, S)}</span></div>
            {pr.tierDiscount > 0 && <div className="sum"><span>Descuento escalonado</span><span>−{money(pr.tierDiscount, S)}</span></div>}
            {pr.autoDiscount > 0 && <div className="sum"><span>{pr.auto.title}</span><span>−{money(pr.autoDiscount, S)}</span></div>}
            <div className="sum"><span><input className="input do-code" value={d.code} onChange={e => set({ code: e.target.value.toUpperCase() })} placeholder="Código de descuento" aria-label="Código de descuento" /></span><span>{pr.codeDiscount ? '−' + money(pr.codeDiscount, S) : ''}</span></div>
            {d.code && pr.codeError && <p className="ai-err sm">{pr.codeError}</p>}
            <div className="sum"><span>Envío{d.department ? ` (${d.department})` : ''}</span><span>{pr.shipping ? money(pr.shipping, S) : d.department ? 'Gratis' : 'Elige el departamento'}</span></div>
            <div className="sum total"><span>Total</span><span>{money(pr.total, S)}</span></div>
            <div className="sum"><span><input className="input do-code" value={d.gift || ''} onChange={e => set({ gift: e.target.value.toUpperCase() })} placeholder="Tarjeta de regalo" aria-label="Tarjeta de regalo" /></span><span>{giftUse ? '−' + money(giftUse, S) : ''}</span></div>
            {d.gift && !giftOk && <p className="ai-err sm">{gift ? `Esta tarjeta está ${giftStatus(gift)[0]}.` : 'No existe una tarjeta con ese código.'}</p>}
            {giftOk && <p className="muted sm" style={{ margin: 0 }}>Saldo de la tarjeta: {money(gift.balance, S)}{giftUse >= pr.total ? ' · cubre todo el pedido' : ` · faltan ${money(pr.total - giftUse, S)} por cobrar`}</p>}
            <div className="grid-2" style={{ marginTop: 10 }}>
              <label className="field"><span>Método de pago</span><select className="input" value={d.paymentMethod} onChange={e => set({ paymentMethod: e.target.value })}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label className="field"><span>Canal de venta</span><select className="input" value={d.channel} onChange={e => set({ channel: e.target.value })}>{CHANNELS.map(c => <option key={c}>{c}</option>)}</select></label>
            </div>
            <label className="row" style={{ gap: 8, marginTop: 10 }}><input type="checkbox" checked={d.paid} onChange={e => set({ paid: e.target.checked })} /> Ya me pagó (se registra como pagado)</label>
          </Card>
        </div>
        <div className="stack">
          <Card title="Cliente">
            {contact ? <div className="row between"><div><b>{contact.name}</b><div className="muted sm">{contact.phone || contact.email}</div></div><Btn onClick={() => set({ contactId: '' })}>Cambiar</Btn></div> : <>
              <div className="do-search"><Search size={16} /><input className="input" value={cq} onChange={e => setCq(e.target.value)} placeholder="Buscar cliente existente" aria-label="Buscar cliente" />
                {cResults.length > 0 && <div className="do-results">{cResults.map(c => <button key={c.id} onClick={() => pickContact(c)}><span><b>{c.name}</b><small>{c.phone || c.email}</small></span></button>)}</div>}
              </div>
              <p className="muted sm" style={{ margin: '10px 0 6px' }}>…o cliente nuevo:</p>
              <input className="input" value={d.newContact.name} onChange={e => set({ newContact: { ...d.newContact, name: e.target.value } })} placeholder="Nombre" aria-label="Nombre del cliente nuevo" />
              <input className="input" style={{ marginTop: 6 }} value={d.newContact.phone} onChange={e => set({ newContact: { ...d.newContact, phone: e.target.value } })} placeholder="Celular / WhatsApp" aria-label="Celular del cliente nuevo" />
              <input className="input" style={{ marginTop: 6 }} value={d.newContact.email} onChange={e => set({ newContact: { ...d.newContact, email: e.target.value } })} placeholder="Correo (opcional)" aria-label="Correo del cliente nuevo" />
            </>}
          </Card>
          <Card title="Entrega">
            <label className="field"><span>Departamento</span><select className="input" value={d.department} onChange={e => set({ department: e.target.value })}><option value="">Elige…</option>{DEPARTAMENTOS.map(x => <option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>Ciudad</span><input className="input" value={d.city} onChange={e => set({ city: e.target.value })} /></label>
            <label className="field"><span>Dirección</span><input className="input" value={d.address} onChange={e => set({ address: e.target.value })} placeholder="Calle, número, barrio, apto" /></label>
          </Card>
          <Card title="Notas"><textarea className="input" rows={3} value={d.notes} onChange={e => set({ notes: e.target.value })} placeholder="Notas internas" /></Card>
        </div>
      </div>
    </div>
  );
}

export function DraftList() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const list = state.draftOrders || [];
  if (!list.length) return <Card><Empty icon={FilePlus} title="Sin borradores" text="Arma un pedido para un cliente de WhatsApp o Instagram, envíaselo y créalo cuando confirme." action={<a className="btn primary" href="#/pedidos/nuevo">Crear pedido</a>} /></Card>;
  return (
    <Card pad={false}><div className="table-wrap"><table className="table">
      <thead><tr><th>Borrador</th><th>Fecha</th><th>Cliente</th><th>Canal</th><th className="r">Total</th><th /></tr></thead>
      <tbody>{list.map(d => { const c = state.customers.find(x => x.id === d.contactId); return (
        <tr key={d.id} onClick={() => (location.hash = '#/pedidos/borradores/' + d.id)}>
          <td><b>{d.number}</b> <Badge tone="gray">borrador</Badge></td><td className="muted">{fmtDate(d.updatedAt || d.createdAt)}</td>
          <td>{c?.name || d.newContact?.name || '—'}</td><td className="muted">{d.channel}</td><td className="r"><b>{money(d.total || 0, S)}</b></td>
          <td className="r"><button className="icon-btn" aria-label="Borrar borrador" onClick={e => { e.stopPropagation(); if (confirm('¿Borrar este borrador?')) mutate(st => { st.draftOrders = st.draftOrders.filter(x => x.id !== d.id); }); }}><Trash2 size={15} /></button></td>
        </tr>
      ); })}</tbody>
    </table></div></Card>
  );
}
