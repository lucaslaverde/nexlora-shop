// Calculadora de costo de impresión 3D dentro de la ficha del producto.
// Gramos + horas + material → costo real (filamento, luz, desgaste, acabado) y precio sugerido.
// Los ajustes del taller (precio del filamento, kWh, margen…) son de toda la tienda.
import React, { useState } from 'react';
import { Printer, Settings2 } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { Card, Field, Btn, Toggle } from '../ui.jsx';
import { MATERIALS, printCost, suggestPrice, cfg, queueHours, workshopDays } from '../commerce/print3d.js';

export default function PrintCost({ p, setP }) {
  const { state, mutate } = useStore();
  const S = state.settings; const c = cfg(S);
  const [open, setOpen] = useState(false);
  const pr = { material: 'PLA', grams: '', hours: '', labor: '', ...(p.print || {}) };
  const setPr = (k, v) => setP({ ...p, print: { ...pr, [k]: v === '' ? '' : (k === 'material' ? v : Number(v)) } });
  const cost = printCost(S, pr);
  const sug = suggestPrice(cost.total, c.margin);
  const price = Number(p.price) || 0;
  const realMargin = price > 0 ? Math.round((price - cost.total) / price * 100) : 0;
  const setCfg = (k, v) => mutate(st => { st.settings.print3d = { ...cfg(st.settings), [k]: Number(v) || 0 }; });
  const setKg = (m, v) => mutate(st => { const x = cfg(st.settings); st.settings.print3d = { ...x, prices: { ...x.prices, [m]: Number(v) || 0 } }; });
  const applyVariants = () => setP({ ...p, cost: cost.total, variants: (p.variants || []).map(v => ({ ...v, cost: printCost(S, { ...pr, ...(v.print || {}) }).total })) });

  return (
    <Card title={<span className="row" style={{ gap: 6 }}><Printer size={16} /> Costo de impresión 3D</span>} actions={<Btn icon={Settings2} onClick={() => setOpen(!open)}>{open ? 'Cerrar ajustes' : 'Ajustes del taller'}</Btn>}>
      <div className="grid-3">
        <Field label="Material"><select className="input" value={pr.material} onChange={e => setPr('material', e.target.value)}>{Object.keys(MATERIALS).map(m => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Gramos (del laminador)"><input className="input" type="number" min="0" value={pr.grams} onChange={e => setPr('grams', e.target.value)} placeholder="80" /></Field>
        <Field label="Horas de impresión" hint={pr.hours === '' ? `Si lo dejas vacío: ~${cost.hours} h` : null}><input className="input" type="number" min="0" step="0.5" value={pr.hours} onChange={e => setPr('hours', e.target.value)} placeholder="auto" /></Field>
      </div>
      <div className="row between setting-row" style={{ marginBottom: 10 }}>
        <div><b>Ya la imprimí y quedó bien</b><p className="muted sm">{p.tested ? 'Probada en tu impresora.' : c.onlyTested ? 'No se ve en la tienda hasta que la pruebes.' : 'Sin probar: imprímela antes de vender muchas.'}</p></div>
        <Toggle checked={!!p.tested} onChange={v => setP({ ...p, tested: v })} />
      </div>
      <Field label="Acabado y empaque (mano de obra)" hint={`Vacío = ${money(c.laborMin, S)} (mínimo del taller). Súbelo si lleva pintura, bombillo o ensamble.`}><input className="input" type="number" min="0" value={pr.labor} onChange={e => setPr('labor', e.target.value)} placeholder={String(c.laborMin)} /></Field>
      <div className="pc-break">
        <div><span>Filamento (+{c.failPct}% fallos)</span><b>{money(cost.material, S)}</b></div>
        <div><span>Luz ({c.watts} W)</span><b>{money(cost.power, S)}</b></div>
        <div><span>Desgaste de la máquina</span><b>{money(cost.wear, S)}</b></div>
        <div><span>Acabado</span><b>{money(cost.labor, S)}</b></div>
        <div className="pc-total"><span>Costo real por pieza</span><b>{money(cost.total, S)}</b></div>
      </div>
      <div className="pc-sug">
        <div><span className="muted sm">Precio sugerido para ganar {c.margin}%</span><b>{money(sug, S)}</b></div>
        <div><span className="muted sm">Con tu precio actual ganas</span><b className={realMargin < 30 ? 'pc-low' : ''}>{realMargin}% · {money(price - cost.total, S)}</b></div>
      </div>
      <div className="row">
        <Btn variant="primary" onClick={applyVariants}>Usar como costo</Btn>
        {!(p.variants || []).length && <Btn onClick={() => setP({ ...p, price: sug, cost: cost.total })}>Usar precio sugerido</Btn>}
        <span className="muted sm">Los gramos y horas salen del laminador (Bambu Studio, Orca, Cura o PrusaSlicer).</span>
      </div>
      {open && (
        <div className="pc-cfg">
          <p className="muted sm" style={{ margin: '0 0 8px' }}>Ajustes de tu taller: se usan en todos los productos y en el cotizador de la tienda.</p>
          <div className="grid-4">
            {Object.keys(MATERIALS).map(m => <Field key={m} label={`${m} (por kilo)`}><input className="input" type="number" value={c.prices[m]} onChange={e => setKg(m, e.target.value)} /></Field>)}
          </div>
          <div className="grid-4">
            <Field label="Consumo de la impresora (W)"><input className="input" type="number" value={c.watts} onChange={e => setCfg('watts', e.target.value)} /></Field>
            <Field label="Precio del kWh"><input className="input" type="number" value={c.kwh} onChange={e => setCfg('kwh', e.target.value)} /></Field>
            <Field label="Desgaste por hora"><input className="input" type="number" value={c.wearHour} onChange={e => setCfg('wearHour', e.target.value)} /></Field>
            <Field label="% de fallos y soportes"><input className="input" type="number" value={c.failPct} onChange={e => setCfg('failPct', e.target.value)} /></Field>
            <Field label="Acabado mínimo por pieza"><input className="input" type="number" value={c.laborMin} onChange={e => setCfg('laborMin', e.target.value)} /></Field>
            <Field label="Margen que quieres (%)"><input className="input" type="number" value={c.margin} onChange={e => setCfg('margin', e.target.value)} /></Field>
            <Field label="Pedido mínimo a medida"><input className="input" type="number" value={c.minOrder} onChange={e => setCfg('minOrder', e.target.value)} /></Field>
            <Field label="Gramos por hora (velocidad)"><input className="input" type="number" value={c.gramsPerHour} onChange={e => setCfg('gramsPerHour', e.target.value)} /></Field>
          </div>
          <p className="muted sm" style={{ margin: '12px 0 8px' }}><b>Capacidad.</b> La tienda calcula la fecha de entrega con lo que falta por imprimir. Hoy tienes <b>{Math.round(queueHours(state) * 10) / 10} h</b> en cola: un pedido nuevo sale del taller en <b>{workshopDays(state)} {workshopDays(state) === 1 ? 'día hábil' : 'días hábiles'}</b>.</p>
          <div className="grid-4">
            <Field label="Impresoras"><input className="input" type="number" min="1" value={c.printers} onChange={e => setCfg('printers', e.target.value)} /></Field>
            <Field label="Horas al día por impresora"><input className="input" type="number" min="1" max="24" value={c.hoursPerDay} onChange={e => setCfg('hoursPerDay', e.target.value)} /></Field>
            <Field label="Días extra de acabado"><input className="input" type="number" min="0" value={c.finishDays} onChange={e => setCfg('finishDays', e.target.value)} /></Field>
          </div>
          <div className="row between setting-row"><div><b>Mostrar solo piezas probadas</b><p className="muted sm">{state.products.filter(x => x.print && x.physical !== false && x.tested).length} de {state.products.filter(x => x.print && x.physical !== false).length} piezas probadas. Las demás se esconden de la tienda hasta que marques «Ya la imprimí».</p></div><Toggle checked={!!c.onlyTested} onChange={v => mutate(st => { st.settings.print3d = { ...cfg(st.settings), onlyTested: v }; })} /></div>
        </div>
      )}
    </Card>
  );
}
