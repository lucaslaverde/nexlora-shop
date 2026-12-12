// Crear y editar descuentos como en Shopify: código o automático, monto en productos o en el pedido,
// «lleva X y llévate Y», envío gratis, alcance, requisitos, límites y fechas.
// El cálculo vive en commerce/pricing.js (ruleAmount) y su gemelo SQL nx_rule: lo que se ve es lo que se cobra.
import React, { useState } from 'react';
import { Percent, DollarSign, Truck, Gift, Trash2, X } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { uid } from '../seed.js';
import { isAuto } from '../commerce/collections.js';
import { norm } from '../commerce/pricing.js';
import { Card, PageHead, Btn, Field, Toggle, Badge } from '../ui.jsx';

export const TYPES = [
  { id: 'porcentaje', label: 'Porcentaje', icon: Percent, text: 'Un % menos en productos o en todo el pedido' },
  { id: 'fijo', label: 'Monto fijo', icon: DollarSign, text: 'Un valor menos, una sola vez por pedido' },
  { id: 'bxgy', label: 'Lleva X, llévate Y', icon: Gift, text: '2x1, 3x2 o «el segundo a mitad de precio»' },
  { id: 'envio', label: 'Envío gratis', icon: Truck, text: 'Solo como código' },
];
const toLocal = iso => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');
const fromLocal = v => (v ? new Date(v).toISOString() : null);
const randomCode = () => { const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const b = crypto.getRandomValues(new Uint8Array(8)); return [...b].map(x => L[x % L.length]).join(''); };

// Resumen en palabras, el mismo que se ve en la lista.
export function describe(d, state) {
  const S = state.settings;
  const scope = d.scope === 'colecciones' ? ` en ${(d.targets || []).map(id => state.collections.find(c => c.id === id)?.title || id).join(', ') || '—'}`
    : d.scope === 'productos' ? ` en ${(d.targets || []).length} producto${(d.targets || []).length === 1 ? '' : 's'}` : '';
  let what = d.type === 'porcentaje' ? `${d.value} % menos${scope || ' en todo'}` : d.type === 'fijo' ? `${money(d.value, S)} menos${scope}`
    : d.type === 'bxgy' ? `Lleva ${d.buyQty || 1} y llévate ${d.getQty || 1} ${Number(d.value ?? 100) >= 100 ? 'gratis' : `con ${d.value} % menos`}${scope}` : 'Envío gratis';
  const req = [d.minSubtotal ? `desde ${money(d.minSubtotal, S)}` : '', d.minQty ? `desde ${d.minQty} unidades` : ''].filter(Boolean).join(' y ');
  return what + (req ? ` · ${req}` : '');
}
export const dStatus = d => !d.active ? ['apagado', 'gray'] : d.startsAt && new Date(d.startsAt) > new Date() ? ['programado', 'blue'] : d.endsAt && new Date(d.endsAt) < new Date() ? ['vencido', 'orange'] : d.limit && d.uses >= d.limit ? ['agotado', 'orange'] : ['activo', 'green'];

export default function DiscountEdit({ id }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const isNew = !id || id === 'nuevo';
  const kind = new URLSearchParams(location.hash.split('?')[1] || '').get('tipo');
  const orig = state.discounts.find(x => x.id === id);
  const [d, setD] = useState(() => orig ? { scope: 'todo', targets: [], ...structuredClone(orig) } : {
    id: uid('d'), code: kind === 'auto' ? '' : '', title: '', auto: kind === 'auto', type: 'porcentaje', value: 10, buyQty: 2, getQty: 1,
    scope: 'todo', targets: [], minSubtotal: 0, minQty: 0, limit: null, once: false, uses: 0, active: true, startsAt: new Date().toISOString(), endsAt: null,
  });
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const set = patch => { setD(x => ({ ...x, ...patch })); setErr(''); };
  const req = d.minSubtotal ? 'monto' : d.minQty ? 'unidades' : 'ninguno';
  if (!isNew && !orig) return <div className="page"><p className="muted">Ese descuento no existe.</p></div>;
  const back = d.auto ? '#/descuentos/automaticos' : '#/descuentos/codigos';
  const save = () => {
    const code = (d.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!d.auto && !code) return setErr('Escribe el código.');
    if (!d.auto && state.discounts.some(x => x.id !== d.id && x.code && x.code.toUpperCase() === code)) return setErr('Ya existe un descuento con ese código.');
    if (d.auto && !d.title.trim()) return setErr('Ponle un nombre: es lo que verá el cliente en el carrito.');
    if (d.auto && d.type === 'envio') return setErr('El envío gratis automático se configura en Envíos (envío gratis desde un monto).');
    if (d.type !== 'envio' && !(Number(d.value) > 0)) return setErr('El valor del descuento debe ser mayor que cero.');
    if (d.type === 'porcentaje' && Number(d.value) > 100) return setErr('El porcentaje no puede pasar de 100.');
    if (d.scope !== 'todo' && !d.targets.length) return setErr(d.scope === 'productos' ? 'Elige al menos un producto.' : 'Elige al menos una colección.');
    if (d.endsAt && d.startsAt && new Date(d.endsAt) <= new Date(d.startsAt)) return setErr('La fecha de fin debe ser después del inicio.');
    const clean = { ...d, code: d.auto ? '' : code, title: d.title.trim(), value: Number(d.value) || 0, buyQty: Number(d.buyQty) || 1, getQty: Number(d.getQty) || 1,
      minSubtotal: Number(d.minSubtotal) || 0, minQty: Number(d.minQty) || 0, limit: d.limit ? Number(d.limit) : null };
    if (clean.type !== 'bxgy') { delete clean.buyQty; delete clean.getQty; }
    mutate(st => { const i = st.discounts.findIndex(x => x.id === d.id); if (i >= 0) st.discounts[i] = clean; else st.discounts.unshift(clean); });
    location.hash = back;
  };
  const del = () => { if (!confirm('¿Eliminar este descuento? Los pedidos que ya lo usaron no cambian.')) return; mutate(st => { st.discounts = st.discounts.filter(x => x.id !== d.id); }); location.hash = back; };
  const cols = state.collections.filter(c => !isAuto(c));
  const found = q.trim() ? state.products.filter(p => p.status !== 'archivado' && !d.targets.includes(p.id) && norm(p.title).includes(norm(q))).slice(0, 6) : [];
  const toggleT = t => set({ targets: d.targets.includes(t) ? d.targets.filter(x => x !== t) : [...d.targets, t] });
  return (
    <div className="page">
      <PageHead back={back} title={isNew ? (d.auto ? 'Nueva promoción automática' : 'Nuevo código de descuento') : (d.auto ? d.title : d.code)}
        actions={<><a className="btn" href={back}>Cancelar</a><Btn variant="primary" onClick={save}>Guardar</Btn></>} />
      {err && <p className="ai-err">⚠️ {err}</p>}
      <div className="grid-main">
        <div className="stack">
          <Card title="Método">
            <div className="seg-pick">
              <button className={!d.auto ? 'on' : ''} onClick={() => set({ auto: false })}><b>Código</b><span>El cliente lo escribe en el carrito</span></button>
              <button className={d.auto ? 'on' : ''} onClick={() => set({ auto: true, type: d.type === 'envio' ? 'porcentaje' : d.type })}><b>Automático</b><span>Se aplica solo cuando se cumple</span></button>
            </div>
            {d.auto
              ? <Field label="Nombre (lo ve el cliente en el carrito)"><input className="input" value={d.title} onChange={e => set({ title: e.target.value })} placeholder="3x2 en cafés" /></Field>
              : <Field label="Código" hint="Sin espacios. El cliente puede escribirlo en mayúsculas o minúsculas.">
                  <div className="row" style={{ flexWrap: 'nowrap' }}><input className="input mono" value={d.code} onChange={e => set({ code: e.target.value.toUpperCase() })} placeholder="VERANO20" aria-label="Código" /><Btn onClick={() => set({ code: randomCode() })}>Generar</Btn></div>
                </Field>}
          </Card>
          <Card title="Tipo de descuento">
            <div className="type-pick">{TYPES.filter(t => !(d.auto && t.id === 'envio')).map(t => (
              <button key={t.id} className={d.type === t.id ? 'on' : ''} onClick={() => set({ type: t.id, value: t.id === 'bxgy' ? 100 : t.id === 'fijo' ? 10000 : t.id === 'porcentaje' ? 10 : 0 })}>
                <t.icon size={18} /><b>{t.label}</b><span>{t.text}</span>
              </button>
            ))}</div>
            {d.type === 'porcentaje' && <Field label="Porcentaje"><div className="input-affix"><input className="input" type="number" min="1" max="100" value={d.value} onChange={e => set({ value: e.target.value })} aria-label="Porcentaje" /><span>%</span></div></Field>}
            {d.type === 'fijo' && <Field label="Monto" hint="Se descuenta una vez por pedido, nunca más que lo que vale lo elegible."><div className="input-affix"><span>$</span><input className="input" type="number" min="1" value={d.value} onChange={e => set({ value: e.target.value })} aria-label="Monto" /></div></Field>}
            {d.type === 'bxgy' && <div className="grid-3">
              <Field label="El cliente lleva"><input className="input" type="number" min="1" value={d.buyQty} onChange={e => set({ buyQty: e.target.value })} aria-label="Unidades que lleva" /></Field>
              <Field label="Y se lleva"><input className="input" type="number" min="1" value={d.getQty} onChange={e => set({ getQty: e.target.value })} aria-label="Unidades con descuento" /></Field>
              <Field label="Con descuento de"><div className="input-affix"><input className="input" type="number" min="1" max="100" value={d.value} onChange={e => set({ value: e.target.value })} aria-label="Porcentaje de las unidades de regalo" /><span>%</span></div></Field>
            </div>}
            {d.type === 'bxgy' && <p className="muted sm" style={{ margin: 0 }}>Las unidades con descuento son siempre las más baratas del grupo. 100 % = gratis (2x1, 3x2…); 50 % = la segunda a mitad de precio.</p>}
          </Card>
          {d.type !== 'envio' && <Card title="Aplica a">
            <div className="seg-pick three">
              {[['todo', 'Todo el pedido'], ['colecciones', 'Colecciones'], ['productos', 'Productos']].map(([k, l]) => <button key={k} className={d.scope === k ? 'on' : ''} onClick={() => set({ scope: k, targets: [] })}><b>{l}</b></button>)}
            </div>
            {d.scope === 'colecciones' && <div className="chips" style={{ margin: 0 }}>{cols.map(c => <button key={c.id} className={d.targets.includes(c.id) ? 'on' : ''} onClick={() => toggleT(c.id)}>{c.title}</button>)}</div>}
            {d.scope === 'colecciones' && cols.length < state.collections.length && <p className="muted sm">Las colecciones automáticas no se pueden elegir aquí: usa una manual.</p>}
            {d.scope === 'productos' && <>
              <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar productos para agregar" aria-label="Buscar productos para el descuento" />
              {found.length > 0 && <div className="do-results">{found.map(p => <button key={p.id} onClick={() => { toggleT(p.id); setQ(''); }}>{p.image && <img src={p.image} alt="" />}<span>{p.title}</span><b>{money(p.price, S)}</b></button>)}</div>}
              <div className="row" style={{ marginTop: 8 }}>{d.targets.map(t => { const p = state.products.find(x => x.id === t); return <span key={t} className="tag-x">{p?.title || t}<button aria-label={'Quitar ' + (p?.title || t)} onClick={() => toggleT(t)}><X size={12} /></button></span>; })}</div>
            </>}
          </Card>}
          <Card title="Requisito mínimo">
            <div className="radio-list">
              {[['ninguno', 'Sin requisito'], ['monto', 'Monto mínimo de compra'], ['unidades', 'Cantidad mínima de productos']].map(([k, l]) => (
                <label key={k}><input type="radio" name="req" checked={req === k} onChange={() => set({ minSubtotal: k === 'monto' ? (d.minSubtotal || 100000) : 0, minQty: k === 'unidades' ? (d.minQty || 2) : 0 })} />{l}</label>
              ))}
            </div>
            {req === 'monto' && <Field label="Desde"><div className="input-affix"><span>$</span><input className="input" type="number" value={d.minSubtotal} onChange={e => set({ minSubtotal: e.target.value })} aria-label="Monto mínimo" /></div></Field>}
            {req === 'unidades' && <Field label="Desde" hint={d.scope !== 'todo' ? 'Cuentan solo las unidades de lo elegido arriba.' : ''}><input className="input" type="number" min="1" value={d.minQty} onChange={e => set({ minQty: e.target.value })} aria-label="Unidades mínimas" /></Field>}
          </Card>
          <Card title="Límites">
            <label className="check"><input type="checkbox" checked={!!d.limit} onChange={e => set({ limit: e.target.checked ? 100 : null })} />Limitar el número total de usos</label>
            {!!d.limit && <input className="input" type="number" min="1" value={d.limit} onChange={e => set({ limit: e.target.value })} aria-label="Usos máximos" style={{ maxWidth: 160, marginTop: 6 }} />}
            {!d.auto && <label className="check"><input type="checkbox" checked={!!d.once} onChange={e => set({ once: e.target.checked })} />Una sola vez por cliente (por celular o correo)</label>}
          </Card>
          <Card title="Fechas">
            <div className="grid-2">
              <Field label="Empieza"><input className="input" type="datetime-local" value={toLocal(d.startsAt)} onChange={e => set({ startsAt: fromLocal(e.target.value) })} /></Field>
              <Field label="Termina (opcional)"><input className="input" type="datetime-local" value={toLocal(d.endsAt)} onChange={e => set({ endsAt: fromLocal(e.target.value) })} /></Field>
            </div>
          </Card>
        </div>
        <div className="stack">
          <Card title="Resumen">
            <p style={{ marginTop: 0 }}><b className={d.auto ? '' : 'mono'}>{d.auto ? (d.title || 'Sin nombre') : (d.code || 'SIN-CODIGO')}</b> <Badge tone={dStatus(d)[1]}>{dStatus(d)[0]}</Badge></p>
            <ul className="sum-list">
              <li>{d.auto ? 'Automático: se aplica solo' : 'Código que el cliente escribe'}</li>
              <li>{describe({ ...d, value: Number(d.value), minSubtotal: Number(d.minSubtotal), minQty: Number(d.minQty) }, state)}</li>
              {d.limit ? <li>Máximo {d.limit} usos</li> : <li>Sin límite de usos</li>}
              {d.once && !d.auto && <li>Una vez por cliente</li>}
              {d.auto && <li>Se suma con códigos y escalonados combinables; si hay varias, gana la que más descuenta.</li>}
            </ul>
            {!isNew && <p className="muted sm">Usado en {d.uses || 0} pedidos.</p>}
            <div className="row between setting-row"><b>Activo</b><Toggle checked={d.active} onChange={v => set({ active: v })} /></div>
          </Card>
          {!isNew && <Btn icon={Trash2} onClick={del}>Eliminar descuento</Btn>}
        </div>
      </div>
    </div>
  );
}
