import React, { useState } from 'react';
import { Plus, Trash2, Megaphone, Users } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { uid } from '../seed.js';
import { FIELDS, segmentMembers, describeRule, contactFacts } from '../crm/segments.js';
import { DEPARTAMENTOS } from '../seed2.js';
import { segmentFromText } from '../ai/features.js';
import { useAi, AiButton, AiGate, AiError } from '../ai/AiBits.jsx';
import { Card, PageHead, Btn, Badge, Empty } from '../ui.jsx';

export default function Segments() {
  const { state, mutate } = useStore();
  const [sel, setSel] = useState(state.segments?.[0]?.id);
  const seg = state.segments.find(s => s.id === sel);
  const add = (data = {}) => { const id = uid('sg'); mutate(st => st.segments.unshift({ id, name: 'Nuevo segmento', match: 'todas', rules: [{ field: 'pedidos', op: '>=', value: 1 }], ...data })); setSel(id); };
  return (
    <div className="page wide">
      <PageHead back="#/clientes" title="Segmentos" subtitle="Grupos de clientes que se actualizan solos. Úsalos en campañas y para entender a tu clientela." actions={<Btn variant="primary" icon={Plus} onClick={() => add()}>Crear segmento</Btn>} />
      <AiSegment onCreate={add} />
      <div className="seg-layout">
        <Card pad={false} title="Tus segmentos">
          <div className="seg-list">
            {state.segments.map(s => (
              <button key={s.id} className={'seg-item' + (s.id === sel ? ' on' : '')} onClick={() => setSel(s.id)}>
                <b>{s.name}</b><span>{(n => `${n} ${n === 1 ? "cliente" : "clientes"}`)(segmentMembers(state, s).length)}</span>
              </button>
            ))}
          </div>
        </Card>
        {seg ? <SegmentEditor key={seg.id} seg={seg} onDelete={() => { mutate(st => { st.segments = st.segments.filter(x => x.id !== seg.id); }); setSel(state.segments.find(x => x.id !== seg.id)?.id); }} /> : <Card><Empty icon={Users} title="Crea tu primer segmento" /></Card>}
      </div>
    </div>
  );
}

function AiSegment({ onCreate }) {
  const { state } = useStore();
  const [t, setT] = useState('');
  const ai = useAi();
  return (
    <Card>
      <AiGate compact>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input" value={t} onChange={e => setT(e.target.value)} placeholder="Descríbelo: «clientes de Antioquia que gastaron más de 150 mil y no compran hace un mes»" aria-label="Describe el segmento" />
          <AiButton busy={ai.busy} disabled={!t.trim()} onClick={async () => { const r = await ai.run(() => segmentFromText(state, t)); if (r) { onCreate(r); setT(''); } }}>Crear con IA</AiButton>
        </div>
        <AiError error={ai.error} />
      </AiGate>
    </Card>
  );
}

function RuleValue({ r, onChange }) {
  const { state } = useStore();
  const F = FIELDS[r.field];
  if (F.type === 'bool') return <select className="input" value={String(r.value === true || r.value === 'true')} onChange={e => onChange(e.target.value === 'true')} aria-label="Valor"><option value="true">sí</option><option value="false">no</option></select>;
  if (F.type === 'product') return <select className="input" value={r.value} onChange={e => onChange(e.target.value)} aria-label="Producto">{state.products.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>;
  if (r.field === 'departamento') return <select className="input" value={r.value} onChange={e => onChange(e.target.value)} aria-label="Departamento">{DEPARTAMENTOS.map(d => <option key={d}>{d}</option>)}</select>;
  if (r.field === 'etiqueta') return <><input className="input" list="tags-list" value={r.value} onChange={e => onChange(e.target.value)} aria-label="Etiqueta" /><datalist id="tags-list">{[...new Set(state.customers.flatMap(c => c.tags))].map(t => <option key={t} value={t} />)}</datalist></>;
  if (r.field === 'canal') return <select className="input" value={r.value} onChange={e => onChange(e.target.value)} aria-label="Canal">{[...new Set(state.orders.map(o => o.channel))].map(c => <option key={c}>{c}</option>)}</select>;
  return <input className="input" type={F.type === 'number' ? 'number' : 'text'} value={r.value} onChange={e => onChange(F.type === 'number' ? Number(e.target.value) : e.target.value)} aria-label="Valor" />;
}

function SegmentEditor({ seg, onDelete }) {
  const { state, mutate } = useStore();
  const edit = fn => mutate(st => fn(st.segments.find(x => x.id === seg.id)));
  const members = segmentMembers(state, seg);
  const S = state.settings;
  const total = members.reduce((s, c) => s + contactFacts(state, c).total_pagado, 0);
  return (
    <div className="stack">
      <Card>
        <div className="row between" style={{ flexWrap: 'wrap' }}>
          <input className="input seg-name" value={seg.name} onChange={e => edit(x => { x.name = e.target.value; })} aria-label="Nombre del segmento" />
          <div className="row"><a className="btn" href={'#/marketing?seg=' + seg.id}><Megaphone size={16} />Crear campaña</a><Btn icon={Trash2} variant="danger" onClick={onDelete}>Eliminar</Btn></div>
        </div>
        <div className="rule-match">Clientes que cumplen <select className="input" value={seg.match} onChange={e => edit(x => { x.match = e.target.value; })} aria-label="Combinar reglas"><option value="todas">todas</option><option value="alguna">alguna</option></select> estas condiciones:</div>
        {seg.rules.map((r, i) => (
          <div key={i} className="rule-row">
            <select className="input" value={r.field} onChange={e => edit(x => { const f = FIELDS[e.target.value]; x.rules[i] = { field: e.target.value, op: f.ops[0], value: f.type === 'bool' ? true : f.type === 'number' ? 0 : f.type === 'product' ? state.products[0].id : e.target.value === 'departamento' ? 'Antioquia' : '' }; })} aria-label="Campo">
              {Object.entries(FIELDS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
            </select>
            <select className="input" value={r.op} onChange={e => edit(x => { x.rules[i].op = e.target.value; })} aria-label="Condición">{FIELDS[r.field].ops.map(o => <option key={o}>{o}</option>)}</select>
            <RuleValue r={r} onChange={v => edit(x => { x.rules[i].value = v; })} />
            <button className="icon-btn" onClick={() => edit(x => { x.rules.splice(i, 1); })} aria-label="Quitar condición"><Trash2 size={15} /></button>
          </div>
        ))}
        <Btn icon={Plus} onClick={() => edit(x => { x.rules.push({ field: 'etiqueta', op: 'tiene', value: '' }); })}>Agregar condición</Btn>
        <p className="muted sm">{seg.rules.map(r => describeRule(state, r)).join(seg.match === 'todas' ? ' · y · ' : ' · o · ')}</p>
      </Card>
      <div className="kpis three">
        <div className="kpi"><span>Clientes en el segmento</span><b>{members.length}</b><small>de {state.customers.length} contactos</small></div>
        <div className="kpi"><span>Aceptan marketing</span><b>{members.filter(c => c.marketing).length}</b><small>se les puede escribir</small></div>
        <div className="kpi"><span>Han pagado en total</span><b>{money(total, S)}</b></div>
      </div>
      <Card pad={false} title="Quiénes están">
        {members.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Cliente</th><th>Ciudad</th><th>Pedidos</th><th className="r">Pagado</th></tr></thead>
          <tbody>{members.map(c => { const f = contactFacts(state, c); return <tr key={c.id} onClick={() => (location.hash = '#/clientes/' + c.id)}><td><b>{c.name}</b><div className="muted sm">{c.phone || c.email}</div></td><td>{f.ciudad || '—'}</td><td>{f.pedidos}</td><td className="r">{money(f.total_pagado, S)}</td></tr>; })}</tbody></table></div>
          : <p className="muted pad">Nadie cumple estas condiciones todavía.</p>}
      </Card>
    </div>
  );
}
