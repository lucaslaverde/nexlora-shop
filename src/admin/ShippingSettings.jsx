// Envíos por departamento y contra entrega, ordenados como las zonas de envío de Shopify.
// Usa exactamente los mismos datos de siempre (settings.shipping y settings.cod): nada se migra,
// solo cambia cómo se ve y se edita. La tienda, el checkout y el chat leen estas mismas reglas.
import React, { useState } from 'react';
import { Plus, Trash2, Truck, Pencil, Check, Calculator, MapPin, ChevronDown, ChevronUp } from 'lucide-react';
import { DEPARTAMENTOS } from '../seed2.js';
import { useStore, money } from '../store.jsx';
import { uid } from '../seed.js';
import { shippingQuote, codAvailability } from '../commerce/pricing.js';
import { Card, Field, Toggle, Btn, Badge, Combo } from '../ui.jsx';
import './discounts.css';

const DAYS = ['1 día hábil', '1-2 días hábiles', '2-3 días hábiles', '2-4 días hábiles', '3-4 días hábiles', '3-5 días hábiles', '4-6 días hábiles', '5-8 días hábiles', '6-10 días hábiles'];
const HOURS = Array.from({ length: 24 }, (_, h) => [h, `${h % 12 || 12}:00 ${h < 12 ? 'a. m.' : 'p. m.'}`]);
const CARRIERS = ['Coordinadora', 'Servientrega', 'Interrapidísimo', 'TCC', 'Deprisa', 'Envía (la más barata)', '99 Minutos', 'FedEx'];
const REST = 'rest';

// Precio al cliente = lo que cobra la transportadora + tu manejo (empaque, ir a la oficina…).
const reprice = x => { const h = Number(x.handling ?? 0); for (const z of x.zones) if (z.carrierCost != null && z.carrierCost !== '') z.price = Number(z.carrierCost) + h; if (x.restCarrierCost != null && x.restCarrierCost !== '') x.restPrice = Number(x.restCarrierCost) + h; };
const restDeps = sh => DEPARTAMENTOS.filter(d => !sh.zones.some(z => z.departments.includes(d)));
const nDeps = n => `${n} departamento${n === 1 ? '' : 's'}`;
const list = (deps, n = 4) => deps.length ? deps.slice(0, n).join(', ') + (deps.length > n ? ` y ${deps.length - n} más` : '') : 'Ninguno';
const codState = (c, deps) => { const b = deps.filter(d => (c?.blockedDepartments || []).includes(d)).length; return !c?.enabled || (deps.length && b === deps.length) ? 'no' : b ? 'mixto' : 'si'; };
const CodBadge = ({ s }) => s === 'si' ? <Badge tone="green">Sí</Badge> : s === 'mixto' ? <Badge tone="yellow">En parte</Badge> : <Badge>No</Badge>;

export function ShippingTab() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const sh = S.shipping;
  const [editing, setEditing] = useState(null);
  const setSh = fn => mutate(st => fn(st.settings.shipping));
  const rest = restDeps(sh);
  const covered = DEPARTAMENTOS.length - rest.length;
  const addZone = () => { const id = uid('z'); setSh(x => { x.zones.push({ id, name: 'Nueva zona', departments: [], price: 15000, days: '2-4 días hábiles' }); }); setEditing(id); };
  return (
    <>
      <Card title="Así está tu envío hoy">
        <div className="sh-summary">
          <div><span>Zonas con tarifa propia</span><b>{sh.zones.length}</b><small className="muted sm"> · {covered} de {DEPARTAMENTOS.length} departamentos</small></div>
          <div><span>Resto del país</span><b>{money(sh.restPrice || 0, S)}</b><small className="muted sm"> · {rest.length} departamentos</small></div>
          <div><span>Envío gratis desde</span><b>{sh.freeFrom ? money(sh.freeFrom, S) : 'Apagado'}</b></div>
          <div><span>Recoger en tienda</span><b>{sh.pickup?.enabled ? 'Sí' : 'No'}</b></div>
          <div><span>Pedidos antes de</span><b>{HOURS.find(([h]) => h === (sh.cutoffHour ?? 14))?.[1]}</b><small className="muted sm"> salen hoy</small></div>
        </div>
        <p className="muted sm" style={{ marginBottom: 0 }}>La tienda, el carrito, el checkout y el asistente de chat cobran exactamente esto. Para promociones de envío gratis con fechas o solo en algunos departamentos, crea un descuento «Envío gratis» en <a className="link" href="#/descuentos">Descuentos</a>.</p>
      </Card>

      <Card title="Zonas de envío" actions={<Btn variant="primary" icon={Plus} onClick={addZone}>Agregar zona</Btn>}>
        <p className="muted sm" style={{ marginTop: 0 }}>Cada departamento está en una sola zona. Los que no estén en ninguna usan la tarifa de «Resto del país».</p>
        <div className="table-wrap"><table className="table sh-table">
          <thead><tr><th>Zona</th><th>Departamentos</th><th className="r">Cobras al cliente</th><th>Entrega</th><th>Transportadora</th><th>Envío gratis</th><th>Contra entrega</th><th /></tr></thead>
          <tbody>
            {sh.zones.map(z => (
              <tr key={z.id} onClick={() => setEditing(editing === z.id ? null : z.id)} style={{ cursor: 'pointer' }}>
                <td><b>{z.name}</b></td>
                <td className="sh-deps">{z.departments.length} · {list(z.departments)}</td>
                <td className="r"><b>{money(z.price || 0, S)}</b>{z.carrierCost != null && z.carrierCost !== '' ? <div className="muted sm">te cuesta {money(z.carrierCost, S)}</div> : null}</td>
                <td>{z.days || '—'}</td>
                <td>{z.carrier ? z.carrier.replace(/ \(.*\)$/, '') : <span className="muted">—</span>}</td>
                <td>{!sh.freeFrom ? <span className="muted">—</span> : z.noFree ? <Badge>No</Badge> : <Badge tone="green">Sí</Badge>}</td>
                <td><CodBadge s={codState(S.cod, z.departments)} /></td>
                <td className="r"><button className="icon-btn" aria-label={'Editar ' + z.name}>{editing === z.id ? <ChevronUp size={16} /> : <Pencil size={15} />}</button></td>
              </tr>
            ))}
            <tr onClick={() => setEditing(editing === REST ? null : REST)} style={{ cursor: 'pointer' }}>
              <td><b>Resto del país</b></td>
              <td className="sh-deps">{rest.length} · {list(rest)}</td>
              <td className="r"><b>{money(sh.restPrice || 0, S)}</b>{sh.restCarrierCost != null && sh.restCarrierCost !== '' ? <div className="muted sm">te cuesta {money(sh.restCarrierCost, S)}</div> : null}</td>
              <td>{sh.restDays || '—'}</td>
              <td>{sh.restCarrier ? sh.restCarrier.replace(/ \(.*\)$/, '') : <span className="muted">—</span>}</td>
              <td>{sh.freeFrom ? <Badge tone="green">Sí</Badge> : <span className="muted">—</span>}</td>
              <td><CodBadge s={codState(S.cod, rest)} /></td>
              <td className="r"><button className="icon-btn" aria-label="Editar resto del país">{editing === REST ? <ChevronUp size={16} /> : <Pencil size={15} />}</button></td>
            </tr>
          </tbody>
        </table></div>
        {editing && editing !== REST && sh.zones.some(z => z.id === editing) && <ZoneEditor key={editing} zid={editing} onClose={() => setEditing(null)} />}
        {editing === REST && <RestEditor onClose={() => setEditing(null)} />}
      </Card>

      <Card title="Reglas para todos los envíos">
        <div className="grid-2">
          <Field label="Envío gratis desde" hint="Vacío = nunca. Se mide después de los descuentos. Puedes excluir zonas caras en su editor.">
            <div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={sh.freeFrom || ''} placeholder="Apagado" onChange={e => setSh(x => { x.freeFrom = e.target.value ? +e.target.value : null; })} aria-label="Envío gratis desde" /></div>
          </Field>
          <Field label="Tu manejo por envío" hint="Empaque, cinta, ir a la oficina. Se suma a lo que cobra la transportadora en las zonas donde lo pusiste.">
            <div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={sh.handling ?? ''} placeholder="0" onChange={e => setSh(x => { x.handling = e.target.value === '' ? 0 : +e.target.value; reprice(x); })} aria-label="Manejo por envío" /></div>
          </Field>
          <Field label="Hora de corte (los pedidos antes de esta hora salen hoy)"><select className="input" value={sh.cutoffHour ?? 14} onChange={e => setSh(x => { x.cutoffHour = +e.target.value; })}>{HOURS.map(([h, l]) => <option key={h} value={h}>{l}</option>)}</select></Field>
          <Field label="Días hábiles para tenerlo (por encargo)"><input className="input" type="number" min="0" max="60" value={sh.prepDays ?? ''} placeholder="0: lo tienes en bodega" onChange={e => setSh(x => { x.prepDays = Math.min(60, Math.max(0, Math.round(+e.target.value || 0))); })} /></Field>
          <Field label="Recoger en tienda">
            <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
              <Toggle checked={!!sh.pickup?.enabled} onChange={v => setSh(x => { x.pickup = { name: 'Recoger en tienda', ...(x.pickup || {}), enabled: v }; })} />
              <input className="input" value={sh.pickup?.name || ''} placeholder="Recoger en tienda (dirección)" onChange={e => setSh(x => { x.pickup = { enabled: false, ...(x.pickup || {}), name: e.target.value }; })} aria-label="Nombre del punto de recogida" />
            </div>
          </Field>
        </div>
        <p className="muted sm" style={{ marginBottom: 0 }}>Cotiza lo que te cobra cada transportadora en <a className="link" href="https://envia.com/es-CO/cotizador" target="_blank" rel="noreferrer">envia.com</a> y ponlo en cada zona como «Le cuesta a la tienda».</p>
      </Card>

      <Simulator />
    </>
  );
}

function ZoneEditor({ zid, onClose }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const sh = S.shipping;
  const i = sh.zones.findIndex(z => z.id === zid);
  const z = sh.zones[i];
  const [q, setQ] = useState('');
  const setZ = fn => mutate(st => { const zz = st.settings.shipping.zones.find(x => x.id === zid); if (zz) fn(zz, st.settings.shipping); });
  const owner = d => sh.zones.find(x => x.id !== zid && x.departments.includes(d));
  const nq = q.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const deps = DEPARTAMENTOS.filter(d => !nq || d.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(nq));
  const toggle = d => setZ((zz, x) => {
    if (zz.departments.includes(d)) zz.departments = zz.departments.filter(y => y !== d);
    else { for (const o of x.zones) if (o.id !== zid) o.departments = o.departments.filter(y => y !== d); zz.departments = [...zz.departments, d]; }
  });
  const hasCost = z.carrierCost != null && z.carrierCost !== '';
  return (
    <div className="sh-edit">
      <div className="row between" style={{ marginBottom: 8 }}><b><MapPin size={15} /> Editar zona</b><div className="row"><Btn icon={Trash2} onClick={() => { if (confirm(`¿Quitar la zona «${z.name}»? Sus departamentos pasan a «Resto del país».`)) { mutate(st => { st.settings.shipping.zones.splice(i, 1); }); onClose(); } }}>Quitar zona</Btn><Btn variant="primary" icon={Check} onClick={onClose}>Listo</Btn></div></div>
      <div className="grid-3">
        <Field label="Nombre de la zona"><input className="input" value={z.name} onChange={e => setZ(zz => { zz.name = e.target.value; })} /></Field>
        <Field label="Transportadora recomendada"><select className="input" value={z.carrier || ''} onChange={e => setZ(zz => { zz.carrier = e.target.value; })}><option value="">—</option>{CARRIERS.map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Tiempo de entrega"><Combo value={z.days} options={DAYS} onChange={v => setZ(zz => { zz.days = v; })} placeholder="Elige o escribe" ariaLabel="Tiempo de entrega" /></Field>
        <Field label="Le cuesta a la tienda (opcional)" hint="Si lo llenas, el precio al cliente se calcula solo: costo + tu manejo.">
          <div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={z.carrierCost ?? ''} placeholder="Tarifa" onChange={e => mutate(st => { const x = st.settings.shipping; const zz = x.zones.find(y => y.id === zid); zz.carrierCost = e.target.value === '' ? null : +e.target.value; reprice(x); })} aria-label="Lo que cobra la transportadora" /></div>
        </Field>
        <Field label="Cobras al cliente" hint={hasCost ? `${money(z.carrierCost, S)} + manejo ${money(sh.handling || 0, S)}` : ''}>
          <div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={z.price} disabled={hasCost} onChange={e => setZ(zz => { zz.price = +e.target.value; })} aria-label="Precio al cliente" /></div>
        </Field>
        <Field label="Envío gratis en esta zona">
          <label className="check"><input type="checkbox" checked={!z.noFree} disabled={!sh.freeFrom} onChange={e => setZ(zz => { zz.noFree = !e.target.checked; })} />{sh.freeFrom ? `Sí, desde ${money(sh.freeFrom, S)}` : 'Primero pon «Envío gratis desde» abajo'}</label>
        </Field>
      </div>
      <Field label={`Departamentos de la zona (${z.departments.length})`} hint="Si eliges uno que está en otra zona, se mueve a esta.">
        <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar departamento" aria-label="Buscar departamento" style={{ marginBottom: 6, maxWidth: 280 }} />
        <div className="sh-deplist">{deps.map(d => { const o = owner(d); return (
          <label key={d}><input type="checkbox" checked={z.departments.includes(d)} onChange={() => toggle(d)} />{d}{o && <small>· en {o.name}</small>}</label>
        ); })}</div>
      </Field>
    </div>
  );
}

function RestEditor({ onClose }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const sh = S.shipping;
  const setSh = fn => mutate(st => fn(st.settings.shipping));
  const hasCost = sh.restCarrierCost != null && sh.restCarrierCost !== '';
  return (
    <div className="sh-edit">
      <div className="row between" style={{ marginBottom: 8 }}><b><MapPin size={15} /> Resto del país</b><Btn variant="primary" icon={Check} onClick={onClose}>Listo</Btn></div>
      <p className="muted sm" style={{ marginTop: 0 }}>Aplica a los {restDeps(sh).length} departamentos que no están en ninguna zona: {list(restDeps(sh), 8)}.</p>
      <div className="grid-3">
        <Field label="Transportadora recomendada"><select className="input" value={sh.restCarrier || ''} onChange={e => setSh(x => { x.restCarrier = e.target.value; })}><option value="">—</option>{CARRIERS.map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Le cuesta a la tienda (opcional)"><div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={sh.restCarrierCost ?? ''} placeholder="Tarifa" onChange={e => setSh(x => { x.restCarrierCost = e.target.value === '' ? null : +e.target.value; reprice(x); })} aria-label="Tarifa resto del país" /></div></Field>
        <Field label="Cobras al cliente" hint={hasCost ? `${money(sh.restCarrierCost, S)} + manejo ${money(sh.handling || 0, S)}` : ''}><div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={sh.restPrice} disabled={hasCost} onChange={e => setSh(x => { x.restPrice = +e.target.value; })} aria-label="Precio resto del país" /></div></Field>
        <Field label="Tiempo de entrega"><Combo value={sh.restDays} options={DAYS} onChange={v => setSh(x => { x.restDays = v; })} ariaLabel="Tiempo resto del país" /></Field>
      </div>
    </div>
  );
}

function Simulator() {
  const { state } = useStore();
  const S = state.settings;
  const [dep, setDep] = useState('Antioquia');
  const [sub, setSub] = useState(100000);
  const [method, setMethod] = useState('envio');
  const q = shippingQuote(state, dep, Number(sub) || 0, method);
  const total = (Number(sub) || 0) + (q.price || 0);
  const cod = codAvailability(state, dep, total);
  return (
    <Card title={<span className="row" style={{ gap: 8 }}><Calculator size={16} /> Prueba cuánto paga un cliente</span>}>
      <div className="sh-sim">
        <Field label="Departamento"><select className="input" value={dep} onChange={e => setDep(e.target.value)}>{DEPARTAMENTOS.map(d => <option key={d}>{d}</option>)}</select></Field>
        <Field label="Valor de los productos"><div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={sub} onChange={e => setSub(e.target.value)} aria-label="Valor de los productos" /></div></Field>
        <Field label="Entrega"><select className="input" value={method} onChange={e => setMethod(e.target.value)}><option value="envio">Envío a domicilio</option>{S.shipping.pickup?.enabled && <option value="recoger">{S.shipping.pickup.name}</option>}</select></Field>
      </div>
      <div className="sh-sim-out" aria-live="polite">
        <b>{q.price ? money(q.price, S) : 'Envío gratis'}</b> · {q.label}{q.days ? ` · ${q.days}` : ''}{q.carrier ? ` · ${q.carrier.replace(/ \(.*\)$/, '')}` : ''}{q.free ? ' · ya pasó el monto de envío gratis' : ''}<br />
        Contra entrega: {cod.ok ? `disponible${cod.fee ? ` (recargo ${money(cod.fee, S)})` : ''}` : cod.why}
      </div>
      <p className="muted sm" style={{ marginBottom: 0 }}>Sin descuentos ni códigos: es la tarifa base de la tabla de arriba.</p>
    </Card>
  );
}

export function CodTab() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const c = S.cod;
  const sh = S.shipping;
  const [open, setOpen] = useState(null);
  const setC = fn => mutate(st => fn(st.settings.cod));
  const groups = [...sh.zones.map(z => ({ id: z.id, name: z.name, deps: z.departments })), { id: REST, name: 'Resto del país', deps: restDeps(sh) }];
  const blocked = c.blockedDepartments || [];
  const setGroup = (deps, on) => setC(x => { const b = new Set(x.blockedDepartments || []); for (const d of deps) on ? b.delete(d) : b.add(d); x.blockedDepartments = DEPARTAMENTOS.filter(d => b.has(d)); });
  const toggleDep = d => setC(x => { const b = x.blockedDepartments || []; x.blockedDepartments = b.includes(d) ? b.filter(y => y !== d) : [...b, d]; });
  const available = DEPARTAMENTOS.filter(d => !blocked.includes(d)).length;
  return (
    <>
      <Card title="Pago contra entrega">
        <div className="row between setting-row"><div><b>Ofrecer contra entrega</b><p className="muted sm">Cada pedido entra como «por confirmar», con su nivel de riesgo, y el flujo le manda la plantilla de confirmación.</p></div><Toggle checked={!!c.enabled} onChange={v => setC(x => { x.enabled = v; })} /></div>
        <div className="sh-summary" style={{ marginTop: 8 }}>
          <div><span>Disponible en</span><b>{c.enabled ? `${available} de ${DEPARTAMENTOS.length}` : 'Apagado'}</b><small className="muted sm"> departamentos</small></div>
          <div><span>Pedidos desde</span><b>{c.minTotal ? money(c.minTotal, S) : 'Cualquier valor'}</b></div>
          <div><span>Pedidos hasta</span><b>{c.maxTotal ? money(c.maxTotal, S) : 'Sin tope'}</b></div>
          <div><span>Recargo al cliente</span><b>{c.fee ? money(c.fee, S) : 'Ninguno'}</b></div>
        </div>
      </Card>

      <Card title="¿Dónde se ofrece?">
        <p className="muted sm" style={{ marginTop: 0 }}>Por zona de envío. Abre una zona para apagarla solo en algunos departamentos.</p>
        {groups.map(g => {
          const s = codState({ ...c, enabled: true }, g.deps);
          return (
            <div key={g.id}>
              <div className="cod-zone">
                <div><b>{g.name}</b> {s === 'mixto' && <Badge tone="yellow">En parte</Badge>}<div className="sh-deps">{nDeps(g.deps.length)} · {list(g.deps)}</div></div>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  {g.deps.length > 0 && <button className="icon-btn" aria-label={`Ver departamentos de ${g.name}`} onClick={() => setOpen(open === g.id ? null : g.id)}>{open === g.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button>}
                  <Toggle checked={s !== 'no'} disabled={!c.enabled || !g.deps.length} onChange={v => setGroup(g.deps, v)} />
                </div>
              </div>
              {open === g.id && <div className="chips" style={{ margin: '0 0 10px' }}>{g.deps.map(d => <button key={d} className={blocked.includes(d) ? '' : 'on'} aria-pressed={!blocked.includes(d)} onClick={() => toggleDep(d)}>{d}</button>)}</div>}
            </div>
          );
        })}
        <p className="muted sm" style={{ marginBottom: 0 }}>Departamento resaltado = se ofrece contra entrega. Los departamentos sin contra entrega también suben el riesgo de los pedidos que vienen de allá.</p>
      </Card>

      <Card title="Montos">
        <div className="grid-2">
          <Field label="Pedido mínimo para contra entrega" hint="Vacío = cualquier valor."><div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={c.minTotal || ''} placeholder="Sin mínimo" onChange={e => setC(x => { x.minTotal = +e.target.value || null; })} aria-label="Pedido mínimo" /></div></Field>
          <Field label="Pedido máximo para contra entrega" hint="Vacío = sin tope. Ayuda a no arriesgar pedidos grandes."><div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={c.maxTotal || ''} placeholder="Sin tope" onChange={e => setC(x => { x.maxTotal = +e.target.value || null; })} aria-label="Pedido máximo" /></div></Field>
          <Field label="Recargo que paga el cliente" hint="Se suma al total solo si elige pagar al recibir, y se le muestra antes de confirmar. Vacío = sin recargo."><div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={c.fee || ''} placeholder="0" onChange={e => setC(x => { x.fee = +e.target.value || 0; })} aria-label="Recargo al cliente" /></div></Field>
          <Field label="Lo que te cobra la transportadora por recaudar" hint="Solo para calcular tu ganancia real; el cliente no lo ve."><div className="input-affix"><span>$</span><input className="input" type="number" min="0" value={c.feeToStore || ''} placeholder="0" onChange={e => setC(x => { x.feeToStore = +e.target.value || 0; })} aria-label="Costo de recaudo" /></div></Field>
        </div>
      </Card>

      <Card title="Confirmación por WhatsApp">
        <Field label="Mensaje para confirmar el pedido" hint="Variables: {{nombre}} {{tienda}} {{pedido}} {{total}} {{ciudad}}"><textarea className="input" rows={3} value={c.confirmTemplate || ''} onChange={e => setC(x => { x.confirmTemplate = e.target.value; })} /></Field>
        <p className="muted sm" style={{ marginBottom: 0 }}>Confirmar antes de despachar es lo que más baja las devoluciones. El riesgo de cada pedido sale de señales simples: cliente nuevo, rechazos anteriores, celular o dirección incompletos, monto muy alto y hora del pedido.</p>
      </Card>
      <Simulator />
    </>
  );
}

export { Truck };
