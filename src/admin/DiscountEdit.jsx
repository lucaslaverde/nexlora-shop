// Crear y editar descuentos como en Shopify. Cuatro tipos (productos, compra X lleva Y, pedido y envío gratis),
// cada uno con código o automático, valor, a qué aplica, requisito mínimo, usos, combinaciones y fechas.
// El cálculo vive en commerce/pricing.js (priceCart) y su gemelo SQL nx_price: lo que se ve es lo que se cobra.
// Los descuentos guardados antes siguen funcionando igual: si no tienen `combinesWith`, se combinan con todo.
import React, { useState } from 'react';
import { Percent, Gift, ShoppingBag, Truck, Trash2, X } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { uid, } from '../seed.js';
import { DEPARTAMENTOS } from '../seed2.js';
import { isAuto } from '../commerce/collections.js';
import { norm, dClass, combosOf } from '../commerce/pricing.js';
import { Card, PageHead, Btn, Field, Toggle, Badge } from '../ui.jsx';

const KIND = {
  producto: { icon: Percent, title: 'Monto de descuento en productos', cls: 'producto' },
  bxgy: { icon: Gift, title: 'Compra X y lleva Y', cls: 'producto' },
  pedido: { icon: ShoppingBag, title: 'Monto de descuento en el pedido', cls: 'pedido' },
  envio: { icon: Truck, title: 'Envío gratis', cls: 'envio' },
};
const kindOf = d => d.type === 'bxgy' ? 'bxgy' : d.type === 'envio' ? 'envio' : (d.scope && d.scope !== 'todo') ? 'producto' : 'pedido';
const CLS = [['producto', 'Descuentos en productos'], ['pedido', 'Descuentos en el pedido'], ['envio', 'Descuentos de envío']];
const ALL = { producto: true, pedido: true, envio: true };

const toLocal = iso => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');
const fromLocal = v => (v ? new Date(v).toISOString() : null);
const randomCode = () => { const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const b = crypto.getRandomValues(new Uint8Array(8)); return [...b].map(x => L[x % L.length]).join(''); };

// Resumen en palabras, el mismo que se ve en la lista.
export function describe(d, state) {
  const S = state.settings;
  if (d.type === 'escalonado') return (d.tiers || []).map((t, i, a) => `${t.qty}${i === a.length - 1 ? '+' : ''} = ${t.pct} %`).join(' · ');
  const scope = d.scope === 'colecciones' ? ` en ${(d.targets || []).map(id => state.collections.find(c => c.id === id)?.title || id).join(', ') || '—'}`
    : d.scope === 'productos' ? ` en ${(d.targets || []).length} producto${(d.targets || []).length === 1 ? '' : 's'}` : '';
  const deps = (d.shipDepartments || []).length;
  const what = d.type === 'porcentaje' ? `${d.value} % menos${scope || ' en todo el pedido'}` : d.type === 'fijo' ? `${money(d.value, S)} menos${scope || ' en el pedido'}`
    : d.type === 'bxgy' ? `Lleva ${(Number(d.buyQty) || 1) + (Number(d.getQty) || 1)}, ${Number(d.value ?? 100) >= 100 ? `paga ${Number(d.buyQty) || 1}` : `${d.getQty || 1} con ${d.value} % menos`}${scope}`
    : `Envío gratis${deps ? ` en ${deps} departamento${deps === 1 ? '' : 's'}` : ''}`;
  const req = [d.minSubtotal ? `desde ${money(d.minSubtotal, S)}` : '', d.minQty ? `desde ${d.minQty} unidades` : ''].filter(Boolean).join(' y ');
  return what + (req ? ` · ${req}` : '');
}
export const dStatus = d => !d.active ? ['apagado', 'gray'] : d.startsAt && new Date(d.startsAt) > new Date() ? ['programado', 'blue'] : d.endsAt && new Date(d.endsAt) < new Date() ? ['vencido', 'orange'] : d.limit && d.uses >= d.limit ? ['agotado', 'orange'] : ['activo', 'green'];
export function combosText(d) {
  const c = combosOf(d) || ALL;
  const on = CLS.filter(([k]) => c[k]).map(([, l]) => l.replace('Descuentos ', '').replace('de envío', 'envío'));
  return on.length ? on.join(', ') : 'Ninguno';
}

function blank(kind) {
  const base = { id: uid('d'), code: '', title: '', auto: false, value: 10, scope: 'todo', targets: [], minSubtotal: 0, minQty: 0, limit: null, once: false, uses: 0, active: true, startsAt: new Date().toISOString(), endsAt: null, combinesWith: { producto: false, pedido: false, envio: true } };
  if (kind === 'producto') return { ...base, type: 'porcentaje', scope: 'colecciones' };
  if (kind === 'bxgy') return { ...base, type: 'bxgy', buyQty: 2, getQty: 1, value: 100 };
  if (kind === 'envio') return { ...base, type: 'envio', value: 0, shipDepartments: [], combinesWith: ALL };
  return { ...base, type: 'porcentaje' };
}

export default function DiscountEdit({ id }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const isNew = !id || id === 'nuevo';
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const orig = state.discounts.find(x => x.id === id);
  const [d, setD] = useState(() => {
    if (orig) return { scope: 'todo', targets: [], ...structuredClone(orig), combinesWith: orig.combinesWith ? { ...orig.combinesWith } : { ...ALL } };
    const k = params.get('clase') || (params.get('tipo') === 'auto' ? 'pedido' : 'pedido');
    return { ...blank(KIND[k] ? k : 'pedido'), auto: params.get('tipo') === 'auto' };
  });
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const set = patch => { setD(x => ({ ...x, ...patch })); setErr(''); };
  if (!isNew && !orig) return <div className="page"><p className="muted">Ese descuento no existe.</p><a className="btn" href="#/descuentos">Volver a descuentos</a></div>;
  const kind = kindOf(d);
  const K = KIND[kind];
  const req = d.minSubtotal ? 'monto' : d.minQty ? 'unidades' : 'ninguno';
  const back = '#/descuentos';
  const save = () => {
    const code = (d.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!d.auto && !code) return setErr('Escribe el código.');
    if (!d.auto && state.discounts.some(x => x.id !== d.id && x.code && x.code.toUpperCase() === code)) return setErr('Ya existe un descuento con ese código.');
    if (d.auto && !d.title.trim()) return setErr('Ponle un nombre: es lo que verá el cliente en el carrito.');
    if (d.type !== 'envio' && !(Number(d.value) > 0)) return setErr('El valor del descuento debe ser mayor que cero.');
    if ((d.type === 'porcentaje' || d.type === 'bxgy') && Number(d.value) > 100) return setErr('El porcentaje no puede pasar de 100.');
    if (kind === 'producto' && d.scope === 'todo') return setErr('Elige colecciones o productos. Para todo el carrito usa «Monto de descuento en el pedido».');
    if (d.scope !== 'todo' && !d.targets.length) return setErr(d.scope === 'productos' ? 'Elige al menos un producto.' : 'Elige al menos una colección.');
    if (d.endsAt && d.startsAt && new Date(d.endsAt) <= new Date(d.startsAt)) return setErr('La fecha de fin debe ser después del inicio.');
    const clean = { ...d, maxUses: Number(d.maxUses) > 0 ? Number(d.maxUses) : null, perItem: d.type === 'fijo' ? !!d.perItem : undefined, code: d.auto ? '' : code, title: d.title.trim(), value: Number(d.value) || 0, buyQty: Number(d.buyQty) || 1, getQty: Number(d.getQty) || 1,
      minSubtotal: Number(d.minSubtotal) || 0, minQty: Number(d.minQty) || 0, limit: d.limit ? Number(d.limit) : null };
    if (clean.type !== 'bxgy') { delete clean.buyQty; delete clean.getQty; }
    if (clean.type !== 'envio') delete clean.shipDepartments;
    if (clean.type === 'envio') { clean.scope = 'todo'; clean.targets = []; }
    if (clean.auto) clean.once = false;
    mutate(st => { const i = st.discounts.findIndex(x => x.id === d.id); if (i >= 0) st.discounts[i] = clean; else st.discounts.unshift(clean); });
    location.hash = back;
  };
  const del = () => { if (!confirm('¿Eliminar este descuento? Los pedidos que ya lo usaron no cambian.')) return; mutate(st => { st.discounts = st.discounts.filter(x => x.id !== d.id); }); location.hash = back; };
  const cols = state.collections.filter(c => !isAuto(c));
  const found = q.trim() ? state.products.filter(p => p.status !== 'archivado' && !d.targets.includes(p.id) && norm(p.title).includes(norm(q))).slice(0, 6) : [];
  const toggleT = t => set({ targets: d.targets.includes(t) ? d.targets.filter(x => x !== t) : [...d.targets, t] });
  const deps = d.shipDepartments || [];
  const myCls = dClass(d);
  return (
    <div className="page de-page">
      <PageHead back={back} title={isNew ? K.title : (d.auto ? (d.title || K.title) : d.code)}
        subtitle={isNew ? null : K.title}
        actions={<><a className="btn" href={back}>Cancelar</a><Btn variant="primary" onClick={save}>Guardar</Btn></>} />
      {err && <p className="ai-err" role="alert">⚠️ {err}</p>}
      <div className="grid-main">
        <div className="stack">
          <Card title={<span className="de-title"><K.icon size={16} />{K.title}<Badge tone="gray">{myCls === 'envio' ? 'Clase: envío' : myCls === 'pedido' ? 'Clase: pedido' : 'Clase: productos'}</Badge></span>}>
            <Field label="Método">
              <div className="seg-pick">
                <button className={!d.auto ? 'on' : ''} onClick={() => set({ auto: false })}><b>Código de descuento</b><span>El cliente lo escribe en el carrito</span></button>
                <button className={d.auto ? 'on' : ''} onClick={() => set({ auto: true })}><b>Descuento automático</b><span>Se aplica solo cuando se cumple</span></button>
              </div>
            </Field>
            {d.auto
              ? <Field label="Nombre (lo ve el cliente en el carrito y el checkout)"><input className="input" value={d.title} onChange={e => set({ title: e.target.value })} placeholder={kind === 'envio' ? 'Envío gratis desde $150.000' : kind === 'bxgy' ? '3x2 en cafés' : '10 % en tu pedido'} /></Field>
              : <Field label="Código" hint="Sin espacios. El cliente puede escribirlo en mayúsculas o minúsculas.">
                  <div className="row" style={{ flexWrap: 'nowrap' }}><input className="input mono" value={d.code} onChange={e => set({ code: e.target.value.toUpperCase() })} placeholder="VERANO20" aria-label="Código" /><Btn onClick={() => set({ code: randomCode() })}>Generar</Btn></div>
                </Field>}
          </Card>

          {(kind === 'producto' || kind === 'pedido') && <Card title="Valor del descuento">
            <div className="row" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div className="seg-pick">
                <button className={d.type === 'porcentaje' ? 'on' : ''} onClick={() => set({ type: 'porcentaje', value: 10 })}><b>Porcentaje</b></button>
                <button className={d.type === 'fijo' ? 'on' : ''} onClick={() => set({ type: 'fijo', value: 10000 })}><b>Monto fijo</b></button>
              </div>
              {d.type === 'porcentaje'
                ? <div className="input-affix"><input className="input" type="number" min="1" max="100" value={d.value} onChange={e => set({ value: e.target.value })} aria-label="Porcentaje" /><span>%</span></div>
                : <div className="input-affix"><span>$</span><input className="input" type="number" min="1" value={d.value} onChange={e => set({ value: e.target.value })} aria-label="Monto" /></div>}
            </div>
            {d.type === 'fijo' && <>
              <label className="check"><input type="checkbox" checked={!d.perItem} onChange={e => set({ perItem: !e.target.checked })} />Aplicar el descuento solo una vez por pedido</label>
              <p className="muted sm">{d.perItem ? `Se descuenta a cada artículo elegible: con 3 productos quita ${money((Number(d.value) || 0) * 3, S)}.` : 'Se descuenta una vez y se reparte entre los artículos elegibles. Nunca más de lo que valen.'}</p>
            </>}
            {kind === 'producto' && <Targets d={d} set={set} cols={cols} q={q} setQ={setQ} found={found} toggleT={toggleT} S={S} state={state} label="Aplica a" />}
            {kind === 'pedido' && <p className="muted sm" style={{ marginBottom: 0 }}>Aplica a todo el carrito. Para colecciones o productos concretos usa «Monto de descuento en productos».</p>}
          </Card>}

          {kind === 'bxgy' && <Card title="Compra X y lleva Y">
            <div className="grid-3">
              <Field label="El cliente compra (unidades)"><input className="input" type="number" min="1" value={d.buyQty} onChange={e => set({ buyQty: e.target.value })} aria-label="Unidades que compra" /></Field>
              <Field label="Y se lleva (unidades)"><input className="input" type="number" min="1" value={d.getQty} onChange={e => set({ getQty: e.target.value })} aria-label="Unidades con descuento" /></Field>
              <Field label="Con un descuento de"><div className="input-affix"><input className="input" type="number" min="1" max="100" value={d.value} onChange={e => set({ value: e.target.value })} aria-label="Porcentaje de las unidades de regalo" /><span>%</span></div></Field>
            </div>
            <div className="chips" style={{ margin: '4px 0 10px' }}>
              {[['2x1', 1, 1, 100], ['3x2', 2, 1, 100], ['2.ª a mitad', 1, 1, 50], ['4x3', 3, 1, 100]].map(([l, b, g, v]) => <button key={l} className={+d.buyQty === b && +d.getQty === g && +d.value === v ? 'on' : ''} onClick={() => set({ buyQty: b, getQty: g, value: v })}>{l}</button>)}
            </div>
            <label className="check"><input type="checkbox" checked={Number(d.maxUses) > 0} onChange={e => set({ maxUses: e.target.checked ? 1 : null })} />Establecer un número máximo de usos por pedido</label>
            {Number(d.maxUses) > 0 && <input className="input" type="number" min="1" value={d.maxUses} onChange={e => set({ maxUses: e.target.value })} aria-label="Usos máximos por pedido" style={{ maxWidth: 160, margin: '6px 0 10px' }} />}
            <p className="muted sm" style={{ marginTop: 0 }}>{Number(d.maxUses) > 0 ? `Solo se aplica ${d.maxUses} ${Number(d.maxUses) === 1 ? 'vez' : 'veces'} por pedido aunque lleven más.` : 'Se repite: un 2x1 con 4 en el carrito da 2 gratis.'} Las unidades con descuento son siempre las más baratas. 100 % = gratis (2x1, 3x2…); 50 % = la segunda a mitad de precio.</p>
            <Targets d={d} set={set} cols={cols} q={q} setQ={setQ} found={found} toggleT={toggleT} S={S} state={state} label="Productos que cuentan" allowAll />
          </Card>}

          {kind === 'envio' && <Card title="Dónde aplica el envío gratis">
            {d.auto ? <>
              <div className="seg-pick">
                <button className={!deps.length ? 'on' : ''} onClick={() => set({ shipDepartments: [] })}><b>Todo el país</b></button>
                <button className={deps.length ? 'on' : ''} onClick={() => set({ shipDepartments: deps.length ? deps : ['Antioquia'] })}><b>Solo algunos departamentos</b></button>
              </div>
              {deps.length > 0 && <div className="chips" style={{ marginBottom: 0 }}>{DEPARTAMENTOS.map(dep => <button key={dep} className={deps.includes(dep) ? 'on' : ''} onClick={() => set({ shipDepartments: deps.includes(dep) ? deps.filter(x => x !== dep) : [...deps, dep] })}>{dep}</button>)}</div>}
              <p className="muted sm" style={{ marginBottom: 0 }}>No aplica cuando el cliente elige recoger en tienda. Si solo quieres «envío gratis desde un monto» para siempre, también puedes ponerlo en Configuración › Envíos.</p>
            </> : <p className="muted sm" style={{ margin: 0 }}>Con el código, el envío sale gratis a cualquier departamento.</p>}
          </Card>}

          <Card title="Requisitos mínimos de compra">
            <div className="radio-list">
              {[['ninguno', 'Sin requisito'], ['monto', 'Monto mínimo de compra'], ['unidades', 'Cantidad mínima de productos']].filter(([k]) => !(k === 'unidades' && kind === 'envio')).map(([k, l]) => (
                <label key={k}><input type="radio" name="req" checked={req === k} onChange={() => set({ minSubtotal: k === 'monto' ? (d.minSubtotal || 100000) : 0, minQty: k === 'unidades' ? (d.minQty || 2) : 0 })} />{l}</label>
              ))}
            </div>
            {req === 'monto' && <Field label="Desde" hint="Se mide sobre el subtotal de los productos, antes de descuentos y envío."><div className="input-affix"><span>$</span><input className="input" type="number" value={d.minSubtotal} onChange={e => set({ minSubtotal: e.target.value })} aria-label="Monto mínimo" /></div></Field>}
            {req === 'unidades' && <Field label="Desde" hint={d.scope !== 'todo' ? 'Cuentan solo las unidades de lo elegido arriba.' : ''}><input className="input" type="number" min="1" value={d.minQty} onChange={e => set({ minQty: e.target.value })} aria-label="Unidades mínimas" /></Field>}
          </Card>

          <Card title="Usos máximos del descuento">
            <label className="check"><input type="checkbox" checked={!!d.limit} onChange={e => set({ limit: e.target.checked ? 100 : null })} />Limitar el número total de veces que se puede usar</label>
            {!!d.limit && <input className="input" type="number" min="1" value={d.limit} onChange={e => set({ limit: e.target.value })} aria-label="Usos máximos" style={{ maxWidth: 160, marginTop: 6 }} />}
            {!d.auto && <label className="check"><input type="checkbox" checked={!!d.once} onChange={e => set({ once: e.target.checked })} />Una sola vez por cliente (por celular o correo)</label>}
          </Card>

          <Card title="Combinaciones">
            <p className="muted sm" style={{ marginTop: 0 }}>Este descuento se puede sumar con:</p>
            {CLS.map(([k, l]) => (
              <label key={k} className="check"><input type="checkbox" checked={!!d.combinesWith?.[k]} onChange={e => set({ combinesWith: { ...d.combinesWith, [k]: e.target.checked } })} />{l}</label>
            ))}
            <p className="muted sm" style={{ marginBottom: 0 }}>Dos descuentos solo se suman si los dos lo permiten. Si no se combinan, el cliente recibe el que más le ahorra. Primero van los de productos (cada artículo se queda con el mejor), luego los del pedido sobre lo ya rebajado y al final el envío. En un pedido caben hasta 5 códigos y 1 de envío.</p>
          </Card>

          <Card title="Fechas activas">
            <div className="grid-2">
              <Field label="Empieza"><input className="input" type="datetime-local" value={toLocal(d.startsAt)} onChange={e => set({ startsAt: fromLocal(e.target.value) })} /></Field>
              <Field label="Termina (opcional)"><input className="input" type="datetime-local" value={toLocal(d.endsAt)} onChange={e => set({ endsAt: fromLocal(e.target.value) })} /></Field>
            </div>
          </Card>
        </div>

        <div className="stack de-side">
          <Card title="Resumen">
            <p style={{ marginTop: 0 }}><b className={d.auto ? '' : 'mono'}>{d.auto ? (d.title || 'Sin nombre') : (d.code || 'SIN-CÓDIGO')}</b> <Badge tone={dStatus(d)[1]}>{dStatus(d)[0]}</Badge></p>
            <p className="muted sm" style={{ margin: '0 0 6px' }}>{K.title}</p>
            <ul className="sum-list">
              <li>{d.auto ? 'Automático: se aplica solo' : 'Código que el cliente escribe'}</li>
              <li>{describe({ ...d, value: Number(d.value), minSubtotal: Number(d.minSubtotal), minQty: Number(d.minQty) }, state)}</li>
              <li>{d.limit ? `Máximo ${d.limit} usos` : 'Sin límite de usos'}{d.once && !d.auto ? ', una vez por cliente' : ''}</li>
              <li>Se combina con: {combosText(d).toLowerCase()}</li>
              <li>{d.endsAt ? `Hasta ${new Date(d.endsAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Sin fecha de fin'}</li>
            </ul>
            {!isNew && <p className="muted sm">Usado en {d.uses || 0} pedidos.</p>}
            <div className="row between setting-row"><b>Activo</b><Toggle checked={d.active} onChange={v => set({ active: v })} /></div>
            {d.preset && !orig?.active && <p className="muted sm" style={{ marginBottom: 0 }}>Viene de una plantilla y está apagado: revísalo, actívalo y guarda.</p>}
          </Card>
          {!isNew && <Btn icon={Trash2} onClick={del}>Eliminar descuento</Btn>}
        </div>
      </div>
    </div>
  );
}

function Targets({ d, set, cols, q, setQ, found, toggleT, S, state, label, allowAll }) {
  const opts = [...(allowAll ? [['todo', 'Cualquier producto']] : []), ['colecciones', 'Colecciones'], ['productos', 'Productos']];
  return <Field label={label}>
    <div className="seg-pick" style={{ marginBottom: 8 }}>
      {opts.map(([k, l]) => <button key={k} className={d.scope === k ? 'on' : ''} onClick={() => set({ scope: k, targets: [] })}><b>{l}</b></button>)}
    </div>
    {d.scope === 'colecciones' && <div className="chips" style={{ margin: 0 }}>{cols.map(c => <button key={c.id} className={d.targets.includes(c.id) ? 'on' : ''} onClick={() => toggleT(c.id)}>{c.title}</button>)}</div>}
    {d.scope === 'colecciones' && cols.length < state.collections.length && <p className="muted sm">Las colecciones automáticas no se pueden elegir aquí: usa una manual.</p>}
    {d.scope === 'productos' && <>
      <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar productos para agregar" aria-label="Buscar productos para el descuento" />
      {found.length > 0 && <div className="do-results">{found.map(p => <button key={p.id} onClick={() => { toggleT(p.id); setQ(''); }}>{p.image && <img src={p.image} alt="" />}<span>{p.title}</span><b>{money(p.price, S)}</b></button>)}</div>}
      <div className="row" style={{ marginTop: 8 }}>{d.targets.map(t => { const p = state.products.find(x => x.id === t); return <span key={t} className="tag-x">{p?.title || t}<button aria-label={'Quitar ' + (p?.title || t)} onClick={() => toggleT(t)}><X size={12} /></button></span>; })}</div>
    </>}
  </Field>;
}
