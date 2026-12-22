import React, { useState } from 'react';
import { CheckCircle2, Circle, Plus, Download, BellRing } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { moveDeal, completeTask, createTask } from '../crm/engine.js';
import { Card, Badge, PageHead, Tabs, Btn, Empty } from '../ui.jsx';
import { uid } from '../seed.js';
import { crmWorkbook, downloadXls } from './excel.js';

// Fecha local (no UTC) en formato AAAA-MM-DD
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dueState = t => { if (t.done || !t.due) return ''; const d = localDay(new Date(t.due)), h = localDay(); return d < h ? 'atrasada' : d === h ? 'hoy' : ''; };

export default function Pipelines({ sub }) {
  const { state } = useStore();
  const tab = sub || state.pipelines?.[0]?.id || 'tareas';
  const open = (state.tasks || []).filter(t => !t.done).length;
  const urgent = (state.tasks || []).filter(t => dueState(t)).length;
  const exportXls = () => downloadXls(`crm-${localDay()}.xls`, crmWorkbook(state));
  return (
    <div className="page wide">
      <PageHead title="Pipelines y tareas" subtitle="Las oportunidades se mueven solas con lo que pasa (chats, pedidos, pagos, juegos). También puedes arrastrarlas o crearlas a mano." actions={<Btn icon={Download} onClick={exportXls}>Exportar a Excel</Btn>} />
      {urgent > 0 && tab !== 'tareas' && <div className="crm-alert" role="status"><BellRing size={16} /> Tienes <b>{urgent}</b> recordatorio{urgent > 1 ? 's' : ''} para hoy o atrasado{urgent > 1 ? 's' : ''}. <a className="link" href="#/pipelines/tareas">Ver tareas</a></div>}
      <Tabs className="subnav-tabs" value={tab} onChange={t => (location.hash = '#/pipelines/' + t)} tabs={[...(state.pipelines || []).map(p => ({ id: p.id, label: p.name, count: state.deals.filter(d => d.pipelineId === p.id).length })), { id: 'tareas', label: 'Tareas', count: open }]} />
      {tab === 'tareas' ? <Tasks /> : <Board pipelineId={tab} />}
    </div>
  );
}

function Board({ pipelineId }) {
  const { state, mutate } = useStore();
  const p = state.pipelines.find(x => x.id === pipelineId);
  const [drag, setDrag] = useState(null);
  const [form, setForm] = useState(null);
  if (!p) return <Empty title="Pipeline no encontrado" />;
  const S = state.settings;
  const add = () => {
    if (!form.contactId || !form.title.trim()) return;
    mutate(st => {
      const now = new Date().toISOString();
      st.deals ||= [];
      st.deals.unshift({ id: uid('dl'), pipelineId: p.id, stageId: form.stageId, contactId: form.contactId, title: form.title.trim(), value: Number(form.value) || 0, orderId: null, createdAt: now, updatedAt: now, manual: true });
      st.events.unshift({ id: uid('e'), at: now, type: 'etapa', contactId: form.contactId, data: { pipeline: p.name, etapa: p.stages.find(s => s.id === form.stageId)?.name } });
    });
    setForm(null);
  };
  return (
    <>
    <div className="row" style={{ marginBottom: 12 }}>
      {form ? (
        <Card>
          <div className="crm-form">
            <select className="input" aria-label="Contacto" value={form.contactId} onChange={e => setForm({ ...form, contactId: e.target.value })}><option value="">Elige el contacto</option>{state.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <input className="input" aria-label="Qué se vende" placeholder="Qué se vende" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            <input className="input" aria-label="Valor" type="number" min="0" step="1000" placeholder={`Valor (${S.currency})`} value={form.value} onChange={e => setForm({ ...form, value: e.target.value })} />
            <select className="input" aria-label="Etapa" value={form.stageId} onChange={e => setForm({ ...form, stageId: e.target.value })}>{p.stages.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <Btn variant="primary" onClick={add} disabled={!form.contactId || !form.title.trim()}>Guardar</Btn>
            <Btn onClick={() => setForm(null)}>Cancelar</Btn>
          </div>
        </Card>
      ) : <Btn icon={Plus} onClick={() => setForm({ contactId: '', title: '', value: '', stageId: p.stages[0].id })}>Nueva oportunidad</Btn>}
    </div>
    <div className="kanban">
      {p.stages.map(s => {
        const deals = state.deals.filter(d => d.pipelineId === p.id && d.stageId === s.id);
        const total = deals.reduce((a, d) => a + (d.value || 0), 0);
        return (
          <div key={s.id} className="kan-col" onDragOver={e => e.preventDefault()} onDrop={() => { if (drag) mutate(st => { const d = st.deals.find(x => x.id === drag); moveDeal(st, { pipelineId: p.id, stageId: s.id, contactId: d.contactId, orderId: d.orderId }); }); setDrag(null); }}>
            <div className="kan-h"><b>{s.name}</b><span className="muted sm">{deals.length} · {money(total, S)}</span></div>
            {deals.map(d => { const c = state.customers.find(x => x.id === d.contactId); return (
              <div key={d.id} className="kan-card" draggable onDragStart={() => setDrag(d.id)} onDragEnd={() => setDrag(null)}>
                <a className="link" href={'#/clientes/' + d.contactId}><b>{c?.name}</b></a>
                <div className="sm">{d.title}</div>
                <div className="row between"><span className="muted sm">{fmtDate(d.updatedAt)}</span>{d.value > 0 && <b className="sm">{money(d.value, S)}</b>}</div>
                <select className="input kan-move" aria-label="Mover a etapa" value={d.stageId} onChange={e => mutate(st => moveDeal(st, { pipelineId: p.id, stageId: e.target.value, contactId: d.contactId, orderId: d.orderId }))}>{p.stages.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              </div>
            ); })}
            {!deals.length && <p className="muted sm pad">Vacío</p>}
          </div>
        );
      })}
    </div>
    </>
  );
}

function Tasks() {
  const { state, mutate } = useStore();
  const [show, setShow] = useState('abiertas');
  const [title, setTitle] = useState('');
  const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return localDay(d); };
  const [due, setDue] = useState(tomorrow);
  const [contactId, setContactId] = useState('');
  const addTask = () => {
    if (!title.trim()) return;
    mutate(st => createTask(st, { title: title.trim(), kind: 'general', contactId: contactId || undefined, due: new Date(due + 'T23:59:00').toISOString() }));
    setTitle(''); setContactId(''); setDue(tomorrow());
  };
  const S = state.settings;
  const list = (state.tasks || []).filter(t => (show === 'abiertas' ? !t.done : t.done)).sort((a, b) => (show === 'abiertas' ? String(a.due).localeCompare(String(b.due)) : String(b.doneAt).localeCompare(String(a.doneAt))));
  const done = id => mutate(st => completeTask(st, id));
  return (
    <div className="stack">
      <Card>
        <p className="muted sm" style={{ marginTop: 0 }}>Solo se crean tareas que piden una acción humana: validar un pago de chat o llamar a un pedido contra entrega de riesgo alto. Nada de tareas de ruido.</p>
        <div className="crm-form">
          <input className="input" aria-label="Qué hay que hacer" placeholder="Recordatorio: ej. llamar a Laura por la cotización" value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTask()} />
          <input className="input" aria-label="Fecha" type="date" value={due} onChange={e => setDue(e.target.value)} />
          <select className="input" aria-label="Contacto" value={contactId} onChange={e => setContactId(e.target.value)}><option value="">Sin contacto</option>{state.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <Btn icon={Plus} onClick={addTask}>Agregar</Btn>
        </div>
      </Card>
      <Tabs value={show} onChange={setShow} tabs={[{ id: 'abiertas', label: 'Pendientes', count: (state.tasks || []).filter(t => !t.done).length }, { id: 'hechas', label: 'Hechas' }]} />
      {list.length ? list.map(t => {
        const c = state.customers.find(x => x.id === t.contactId);
        const items = t.draft?.items?.map(i => ({ ...i, p: state.products.find(p => p.id === i.productId) })) || [];
        return (
          <Card key={t.id}>
            <div className="task">
              <button className="icon-btn" disabled={t.done} onClick={() => done(t.id)} aria-label="Completar">{t.done ? <CheckCircle2 size={20} color="var(--ok)" /> : <Circle size={20} />}</button>
              <div style={{ flex: 1 }}>
                <b>{t.title}</b>
                <div className="muted sm">{c ? <a className="link" href={'#/clientes/' + c.id}>{c.name}</a> : 'Sin contacto'} · <span className={'due ' + dueState(t)}>vence {fmtDate(t.due)}{dueState(t) === 'atrasada' ? ' · atrasada' : dueState(t) === 'hoy' ? ' · hoy' : ''}</span>{t.done ? ` · hecha ${fmtDate(t.doneAt)}` : ''}</div>
                {t.kind === 'validar-pago' && t.draft && (
                  <div className="task-draft">
                    {items.map(i => <div key={i.productId}>{i.qty} × {i.p?.title}</div>)}
                    <div className="muted sm">{t.draft.city}{t.draft.department ? `, ${t.draft.department}` : ''} · {t.draft.paymentMethod} · {t.draft.channel}</div>
                  </div>
                )}
              </div>
              {!t.done && t.kind === 'validar-pago' && <Btn variant="primary" onClick={() => done(t.id)}>Pago recibido: crear pedido</Btn>}
              {!t.done && t.orderId && <a className="btn" href={'#/pedidos/' + t.orderId}>Ver pedido</a>}
              {t.done && t.kind === 'validar-pago' && <Badge tone="green">pedido creado</Badge>}
            </div>
          </Card>
        );
      }) : <Card><Empty icon={CheckCircle2} title={show === 'abiertas' ? 'Nada pendiente' : 'Aún no hay tareas hechas'} /></Card>}
      <p className="muted sm">Al completar «Validar pago», el pedido se crea pagado con los precios y descuentos de la tienda, el cliente recibe la confirmación en su chat y la oportunidad pasa a «Pagado». Moneda: {S.currency}.</p>
    </div>
  );
}
