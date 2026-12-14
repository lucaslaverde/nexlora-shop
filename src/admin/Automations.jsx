import React, { useState } from 'react';
import { Zap, Plus, Trash2, Play, Clock, GitBranch, MessageCircle, Mail, Tag, KanbanSquare, ListTodo, Bell, UserCheck, FileText, Percent, ShieldAlert, Square, Copy, X, Sparkles } from 'lucide-react';
import { useStore, fmtDate, money } from '../store.jsx';
import { uid } from '../seed.js';
import { TRIGGERS, STEP_LABELS, CONDITIONS, enroll, advance, render, walkSteps, condText } from '../crm/engine.js';
import { RFM_GROUPS } from '../crm/fields.js';
import { Card, Badge, PageHead, Tabs, Btn, Field, Toggle, Empty, TagPicker } from '../ui.jsx';

export default function Automations({ sub }) {
  const tab = sub || 'flujos';
  return (
    <div className="page">
      {!tab.startsWith('wf') && <PageHead title="Automatizaciones" subtitle="Flows que trabajan solos: con condiciones Sí / No, esperas, WhatsApp, correo, etiquetas, tareas y pipelines." />}
      {!tab.startsWith('wf') && <Tabs className="subnav-tabs" value={tab} onChange={t => (location.hash = '#/automatizaciones/' + t)} tabs={[{ id: 'flujos', label: 'Flujos' }, { id: 'plantillas', label: 'Plantillas de WhatsApp' }, { id: 'registro', label: 'Registro' }]} />}
      {tab === 'plantillas' ? <Templates /> : tab === 'registro' ? <RunLog /> : tab.startsWith('wf') ? <Editor id={tab} /> : <List />}
    </div>
  );
}

const ICONS = { esperar: Clock, condicion: GitBranch, whatsapp: MessageCircle, email: Mail, descuento: Percent, etiqueta: Tag, quitar_etiqueta: Tag, etapa: KanbanSquare, tarea: ListTodo, tarea_si_riesgo: ShieldAlert, pedir_datos: FileText, notificar: Bell, asignar: UserCheck, salir: Square };
const TONE = { esperar: 'wait', condicion: 'cond', salir: 'end' };
const NEW_STEP = {
  esperar: { hours: 24 }, condicion: { cond: { kind: 'compro' }, yes: [], no: [] }, whatsapp: { template: 'wt1' }, email: { subject: 'Asunto', body: '' }, descuento: { pct: 10, days: 7 },
  etiqueta: { tag: 'nueva-etiqueta' }, quitar_etiqueta: { tag: 'lead' }, etapa: { pipelineId: 'post', stageId: 'entregado' }, tarea: { title: 'Llamar a {{nombre}}' },
  pedir_datos: { formId: 'fm-datos', text: 'Hola {{nombre}}, ¿nos ayudas a completar tus datos? Toma 30 segundos: {{enlace}}' }, notificar: { text: '{{nombre}} necesita atención' }, asignar: { agent: 'Asesor' }, salir: {},
};
const s = (type, extra = {}) => ({ id: uid('s'), type, ...structuredClone(NEW_STEP[type]), ...extra });

// Recetas listas (salen de lo que se hace a mano en Devier y POP KIDS con GHL).
const RECIPES = [
  { name: 'Cumpleaños con regalo', trigger: 'cumpleanos', why: 'El día de su cumpleaños: código de 15 % por WhatsApp si lo aceptó, si no por correo.',
    steps: () => [s('descuento', { pct: 15, days: 7 }), s('condicion', { cond: { kind: 'whatsapp_ok' }, yes: [s('whatsapp', { template: 'wt1' })], no: [s('email', { subject: '🎂 Feliz cumpleaños, {{nombre}}', body: 'Tu regalo: {{codigo}} (15 %, 7 días).' })] })] },
  { name: 'Pedir datos que faltan tras la compra', trigger: 'pedido_pagado', why: 'Si no tiene documento, a los 2 días le manda el formulario «Completa tus datos».',
    steps: () => [s('esperar', { hours: 48 }), s('condicion', { cond: { kind: 'documento' }, yes: [], no: [s('pedir_datos'), s('etiqueta', { tag: 'datos-pedidos' })] })] },
  { name: 'Recuperar clientes en riesgo (RFM)', trigger: 'inactivo', why: 'A los 60 días sin comprar: si gastó mucho, tarea para llamarlo; si no, código de 10 %.',
    steps: () => [s('condicion', { cond: { kind: 'gasto', value: 300000 }, yes: [s('tarea', { title: '📞 Llamar a {{nombre}}: cliente valioso inactivo' }), s('notificar', { text: '{{nombre}} (cliente valioso) lleva 60 días sin comprar' })], no: [s('descuento', { pct: 10, days: 10 }), s('whatsapp', { template: 'wt5' })] })] },
  { name: 'Lead mayorista → asesor', trigger: 'formulario_enviado', triggerValue: 'fm-mayoristas', why: 'Quien llena «Mayoristas» entra al pipeline de Leads, se asigna y el equipo recibe aviso.',
    steps: () => [s('etiqueta', { tag: 'mayorista-lead' }), s('etapa', { pipelineId: 'leads', stageId: 'nuevo' }), s('asignar', { agent: 'Ventas mayoristas' }), s('notificar', { text: 'Nuevo lead mayorista: {{nombre}}' }), s('tarea', { title: 'Cotizar precios mayoristas a {{nombre}}' })] },
  { name: 'Reseña cuando llega el pedido', trigger: 'pedido_enviado', why: '3 días después de despachar pide la reseña; a los clientes recurrentes, además, una etiqueta VIP.',
    steps: () => [s('esperar', { hours: 72 }), s('whatsapp', { template: 'wt4' }), s('condicion', { cond: { kind: 'gasto', value: 200000 }, yes: [s('etiqueta', { tag: 'vip' })], no: [] })] },
  { name: 'Contra entrega de alto valor', trigger: 'pedido_contraentrega', why: 'Pedidos contra entrega de más de $250.000: tarea para confirmar por llamada antes de despachar.',
    steps: () => [s('whatsapp', { template: 'wt3' }), s('condicion', { cond: { kind: 'pedido_total', value: 250000 }, yes: [s('tarea', { title: '📞 Confirmar por llamada (contra entrega alto)' })], no: [s('tarea_si_riesgo', { title: '📞 Llamar para confirmar (riesgo alto)' })] })] },
];

function countSteps(steps) { let n = 0; walkSteps(steps, () => n++); return n; }

function List() {
  const { state, mutate } = useStore();
  const create = (r) => {
    const id = uid('wf');
    mutate(st => st.workflows.unshift({ id, name: r ? r.name : 'Nuevo flujo', active: false, trigger: r ? r.trigger : 'pedido_pagado', triggerValue: r?.triggerValue || '', exitOn: null, description: r ? r.why : '', steps: r ? r.steps() : [], stats: { enrolled: 0, sent: 0, completed: 0 }, stepStats: {} }));
    location.hash = '#/automatizaciones/' + id;
  };
  const runs = state.runs || [];
  const tot = { active: state.workflows.filter(w => w.active).length, inRun: runs.filter(r => r.status === 'activa').length, sent: state.workflows.reduce((a, w) => a + (w.stats?.sent || 0), 0), done: runs.filter(r => r.status === 'completada').length };
  return (
    <div className="stack">
      <div className="stat-strip">
        <div><span>Flujos activos</span><b>{tot.active}</b><small>de {state.workflows.length}</small></div>
        <div><span>Personas en curso</span><b>{tot.inRun}</b></div>
        <div><span>Mensajes enviados</span><b>{tot.sent}</b></div>
        <div><span>Recorridos terminados</span><b>{tot.done}</b></div>
      </div>
      <div className="row between"><b>Tus flujos</b><Btn variant="primary" icon={Plus} onClick={() => create(null)}>Crear flujo</Btn></div>
      {state.workflows.map(w => {
        const active = runs.filter(r => r.workflowId === w.id && r.status === 'activa').length;
        const chips = []; walkSteps(w.steps, (x, d) => chips.length < 9 && chips.push({ x, d }));
        return (
          <Card key={w.id}>
            <div className="wf-row">
              <div className="soon-ic"><Zap size={18} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <a className="link" href={'#/automatizaciones/' + w.id}><b>{w.name}</b></a>
                <div className="muted sm">Cuando: {TRIGGERS[w.trigger]}{w.triggerValue ? ` («${w.triggerValue}»)` : ''} · {countSteps(w.steps)} pasos{w.exitOn === 'compra' ? ' · sale al comprar' : ''}</div>
                <div className="wf-chips">{chips.map(({ x, d }) => <span key={x.id} className={d ? 'in-branch' : ''}>{x.type === 'condicion' ? '◇ ' + condText(x.cond) : STEP_LABELS[x.type] + (x.type === 'esperar' ? ` ${x.hours} h` : '')}</span>)}</div>
              </div>
              <div className="wf-stats"><div><b>{w.stats?.enrolled || 0}</b><span>entraron</span></div><div><b>{active}</b><span>en curso</span></div><div><b>{w.stats?.sent || 0}</b><span>mensajes</span></div></div>
              <Toggle checked={w.active} onChange={v => mutate(st => { st.workflows.find(x => x.id === w.id).active = v; })} />
            </div>
          </Card>
        );
      })}
      <div className="row" style={{ marginTop: 10 }}><Sparkles size={16} /><b>Recetas listas</b><span className="muted sm">Un clic las crea apagadas para que las revises antes de activarlas.</span></div>
      <div className="recipes">{RECIPES.map(r => (
        <button key={r.name} className="recipe" onClick={() => create(r)}>
          <b>{r.name}</b><span className="muted sm">{r.why}</span><em>Cuando: {TRIGGERS[r.trigger]}</em>
        </button>
      ))}</div>
    </div>
  );
}

// ---------- Editor visual ----------
// Edición inmutable por ruta: [i] o [i, 'yes', j, ...]
const getList = (steps, path) => { let l = steps; for (let i = 0; i < path.length; i += 2) l = l[path[i]][path[i + 1]]; return l; };

function Editor({ id }) {
  const { state, mutate } = useStore();
  const [sel, setSel] = useState(null); // ruta del paso seleccionado (array)
  const [testC, setTestC] = useState(state.customers.find(c => c.phone)?.id);
  const [msg, setMsg] = useState('');
  const w = state.workflows.find(x => x.id === id);
  if (!w) return <Empty title="Flujo no encontrado" />;
  const edit = fn => mutate(st => fn(st.workflows.find(x => x.id === id), st));
  const insert = (listPath, at, type) => { const nid = uid('s'); edit(x => { getList(x.steps, listPath).splice(at, 0, { ...s(type), id: nid }); }); setSel([...listPath, at]); };
  const remove = path => { edit(x => { getList(x.steps, path.slice(0, -1)).splice(path.at(-1), 1); }); setSel(null); };
  const update = (path, patch) => edit(x => { const l = getList(x.steps, path.slice(0, -1)); l[path.at(-1)] = { ...l[path.at(-1)], ...patch }; });
  const selStep = sel && (() => { try { return getList(w.steps, sel.slice(0, -1))[sel.at(-1)]; } catch { return null; } })();
  const runs = (state.runs || []).filter(r => r.workflowId === id).slice(0, 10);
  const enrolled = w.stats?.enrolled || 0;
  const test = () => {
    mutate(st => { const wf = st.workflows.find(x => x.id === id); const r = enroll(st, wf, testC, { prueba: true }); advance(st, r, true); });
    setMsg('Prueba hecha (sin esperas). Mira el recorrido abajo y la conversación del contacto.');
  };
  const duplicate = () => { const nid = uid('wf'); mutate(st => { const c = structuredClone(st.workflows.find(x => x.id === id)); st.workflows.unshift({ ...c, id: nid, name: c.name + ' (copia)', active: false, stats: { enrolled: 0, sent: 0, completed: 0 }, stepStats: {} }); }); location.hash = '#/automatizaciones/' + nid; };
  const del = () => { if (!confirm(`¿Eliminar el flujo «${w.name}»?`)) return; mutate(st => { st.workflows = st.workflows.filter(x => x.id !== id); st.runs = (st.runs || []).filter(r => r.workflowId !== id); }); location.hash = '#/automatizaciones'; };

  const Adder = ({ listPath, at }) => {
    const [open, setOpen] = useState(false);
    return (
      <div className="fl-add">
        <button className="fl-plus" aria-label="Agregar paso" onClick={() => setOpen(!open)}>{open ? <X size={13} /> : <Plus size={13} />}</button>
        {open && <div className="fl-menu">{Object.keys(NEW_STEP).map(t => { const I = ICONS[t]; return <button key={t} onClick={() => { insert(listPath, at, t); setOpen(false); }}><I size={14} />{STEP_LABELS[t]}</button>; })}</div>}
      </div>
    );
  };
  const Lane = ({ steps, listPath }) => (
    <div className="fl-lane">
      <Adder listPath={listPath} at={0} />
      {steps.map((x, i) => {
        const path = [...listPath, i];
        const on = sel && sel.join() === path.join();
        const I = ICONS[x.type] || Zap;
        const st = w.stepStats?.[x.id];
        return (
          <React.Fragment key={x.id}>
            <div className={'fl-node ' + (TONE[x.type] || '') + (on ? ' on' : '')} onClick={() => setSel(path)} role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setSel(path)}>
              <span className="fl-ic"><I size={15} /></span>
              <div className="fl-txt"><b>{x.type === 'condicion' ? condText(x.cond) + '?' : STEP_LABELS[x.type]}</b><small>{summary(x, state)}</small></div>
              {st?.n > 0 && <em className="fl-count" title="Personas que pasaron por aquí">{x.type === 'condicion' ? `${st.yes} sí · ${st.no} no` : st.n}</em>}
            </div>
            {x.type === 'condicion' ? (
              <div className="fl-branches">
                <div className="fl-branch yes"><div className="fl-bl">Sí</div><Lane steps={x.yes || []} listPath={[...path, 'yes']} /></div>
                <div className="fl-branch no"><div className="fl-bl">No</div><Lane steps={x.no || []} listPath={[...path, 'no']} /></div>
              </div>
            ) : null}
            <Adder listPath={listPath} at={i + 1} />
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <div className="stack">
      <div className="fl-head">
        <a className="back" href="#/automatizaciones">← Todos los flujos</a>
        <div className="row between" style={{ alignItems: 'flex-end' }}>
          <input className="fl-title" value={w.name} onChange={e => edit(x => { x.name = e.target.value; })} aria-label="Nombre del flujo" />
          <div className="row"><Btn icon={Copy} onClick={duplicate}>Duplicar</Btn><Btn icon={Trash2} onClick={del}>Eliminar</Btn><span className="row" style={{ gap: 8 }}><span className="muted sm">{w.active ? 'Activo' : 'Apagado'}</span><Toggle checked={w.active} onChange={v => edit(x => { x.active = v; })} /></span></div>
        </div>
        <div className="kpis sm4">
          <div className="kpi"><span>Entraron</span><b>{enrolled}</b></div>
          <div className="kpi"><span>En curso</span><b>{(state.runs || []).filter(r => r.workflowId === id && r.status === 'activa').length}</b></div>
          <div className="kpi"><span>Terminaron</span><b>{w.stats?.completed || 0}</b><small>{enrolled ? Math.round((w.stats.completed || 0) / enrolled * 100) : 0} %</small></div>
          <div className="kpi"><span>Mensajes</span><b>{w.stats?.sent || 0}</b></div>
        </div>
      </div>
      <div className="fl-wrap">
        <div className="fl-canvas">
          <div className="fl-node trigger" onClick={() => setSel(['trigger'])} role="button" tabIndex={0}>
            <span className="fl-ic"><Zap size={15} /></span>
            <div className="fl-txt"><small>Cuando</small><b>{TRIGGERS[w.trigger]}{w.triggerValue ? ` · ${triggerValueLabel(w, state)}` : ''}</b></div>
          </div>
          <Lane steps={w.steps} listPath={[]} />
          <div className="fl-end">Fin</div>
        </div>
        <div className="fl-side">
          {sel?.[0] === 'trigger' || !selStep ? (
            <Card title="Disparador">
              <Field label="Cuando pase esto"><select className="input" value={w.trigger} onChange={e => edit(x => { x.trigger = e.target.value; x.triggerValue = ''; })}>{Object.entries(TRIGGERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              {w.trigger === 'formulario_enviado' && <Field label="¿Qué formulario?"><select className="input" value={w.triggerValue || ''} onChange={e => edit(x => { x.triggerValue = e.target.value; })}><option value="">Cualquiera</option>{(state.forms || []).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>}
              {w.trigger === 'etiqueta' && <Field label="¿Qué etiqueta?"><input className="input" value={w.triggerValue || ''} onChange={e => edit(x => { x.triggerValue = e.target.value.trim().toLowerCase(); })} placeholder="vip" /></Field>}
              <Field label="Descripción"><textarea className="input" rows={2} value={w.description || ''} onChange={e => edit(x => { x.description = e.target.value; })} /></Field>
              <div className="row between setting-row"><div><b>Sale del flujo cuando compra</b><p className="muted sm">Recomendado en bienvenida y carrito abandonado.</p></div><Toggle checked={w.exitOn === 'compra'} onChange={v => edit(x => { x.exitOn = v ? 'compra' : null; })} /></div>
              <p className="muted sm" style={{ margin: 0 }}>Toca un paso del lienzo para editarlo, o un <b>+</b> para agregar uno (incluida una condición Sí / No).</p>
            </Card>
          ) : (
            <Card title={STEP_LABELS[selStep.type]} actions={<button className="icon-btn" aria-label="Eliminar paso" onClick={() => remove(sel)}><Trash2 size={15} /></button>}>
              <StepEditor s={selStep} state={state} onChange={patch => update(sel, patch)} />
              {selStep.type === 'condicion' && <p className="muted sm">Si borras la condición, también se borran los pasos de sus ramas.</p>}
              {w.stepStats?.[selStep.id]?.n > 0 && <p className="muted sm">Pasaron {w.stepStats[selStep.id].n}{w.stepStats[selStep.id].skip ? ` · ${w.stepStats[selStep.id].skip} no se pudieron hacer (ver registro)` : ''}.</p>}
              <Btn onClick={() => setSel(['trigger'])}>Listo</Btn>
            </Card>
          )}
          <Card title="Probar el flujo">
            <select className="input" value={testC} onChange={e => setTestC(e.target.value)} aria-label="Contacto de prueba">{state.customers.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? '' : ' (sin WhatsApp)'}</option>)}</select>
            <div style={{ marginTop: 8 }}><Btn icon={Play} variant="primary" onClick={test}>Probar ahora (sin esperas)</Btn></div>
            {msg && <p className="muted sm">{msg}</p>}
          </Card>
        </div>
      </div>
      <Card title="Últimos recorridos" pad={false}>
        {runs.length ? <table className="table"><tbody>{runs.map(r => <tr key={r.id}><td className="nowrap">{state.customers.find(c => c.id === r.contactId)?.name}</td><td><Badge tone={r.status === 'activa' ? 'blue' : r.status === 'completada' ? 'green' : 'gray'}>{r.status}</Badge></td><td className="sm">{r.log.map(l => l.text).join(' → ')}</td></tr>)}</tbody></table> : <p className="muted pad">Todavía nadie ha pasado por este flujo.</p>}
      </Card>
    </div>
  );
}

function triggerValueLabel(w, state) { return w.trigger === 'formulario_enviado' ? (state.forms || []).find(f => f.id === w.triggerValue)?.name || w.triggerValue : w.triggerValue; }

function summary(x, state) {
  switch (x.type) {
    case 'esperar': return x.hours % 24 === 0 ? `${x.hours / 24} ${x.hours === 24 ? 'día' : 'días'}` : `${x.hours} horas`;
    case 'whatsapp': { const t = state.templates.find(y => y.id === x.template); return t ? `${t.name}${t.status !== 'aprobada' ? ' · sin aprobar' : ''}` : 'Elige plantilla'; }
    case 'email': return x.subject;
    case 'descuento': return `${x.pct} % por ${x.days} días`;
    case 'etiqueta': case 'quitar_etiqueta': return x.tag;
    case 'etapa': { const p = state.pipelines.find(y => y.id === x.pipelineId); return `${p?.name || ''} → ${p?.stages.find(y => y.id === x.stageId)?.name || ''}`; }
    case 'tarea': case 'tarea_si_riesgo': return x.title;
    case 'pedir_datos': return (state.forms || []).find(f => f.id === x.formId)?.name || 'Elige formulario';
    case 'notificar': return x.text;
    case 'asignar': return x.agent;
    case 'condicion': return 'Toca para cambiar la condición';
    case 'salir': return 'La persona sale aquí';
    default: return '';
  }
}

function StepEditor({ s: x, state, onChange }) {
  const set = (k, v) => onChange({ [k]: v });
  switch (x.type) {
    case 'esperar': return <Field label="Esperar"><div className="row" style={{ flexWrap: 'nowrap' }}><input className="input" type="number" min="1" value={x.hours % 24 === 0 ? x.hours / 24 : x.hours} onChange={e => set('hours', Math.max(1, +e.target.value) * (x.hours % 24 === 0 ? 24 : 1))} /><select className="input" value={x.hours % 24 === 0 ? 'd' : 'h'} onChange={e => set('hours', e.target.value === 'd' ? Math.max(1, Math.round(x.hours / 24)) * 24 : Math.max(1, x.hours / 24))}><option value="h">horas</option><option value="d">días</option></select></div></Field>;
    case 'condicion': {
      const c = x.cond || {}; const C = CONDITIONS[c.kind] || {};
      return <>
        <Field label="Si…"><select className="input" value={c.kind} onChange={e => set('cond', { kind: e.target.value, value: e.target.value === 'rfm' ? 'en_riesgo' : '' })}>{Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
        {C.input === 'money' && <Field label="Valor (COP)"><input className="input" type="number" value={c.value || ''} onChange={e => set('cond', { ...c, value: +e.target.value })} placeholder="200000" /></Field>}
        {C.input === 'number' && <Field label="Porcentaje"><input className="input" type="number" min="0" max="100" value={c.value || ''} onChange={e => set('cond', { ...c, value: +e.target.value })} placeholder="80" /></Field>}
        {C.input === 'text' && <Field label="Valor"><input className="input" value={c.value || ''} onChange={e => set('cond', { ...c, value: e.target.value })} /></Field>}
        {C.input === 'rfm' && <Field label="Grupo"><select className="input" value={c.value} onChange={e => set('cond', { ...c, value: e.target.value })}>{Object.entries(RFM_GROUPS).map(([k, g]) => <option key={k} value={k}>{g.label}</option>)}</select></Field>}
        <p className="muted sm">Los pasos de la rama «Sí» corren si se cumple; los de «No», si no. Después, las dos ramas siguen con lo que viene abajo.</p>
      </>;
    }
    case 'whatsapp': {
      const t = state.templates.find(y => y.id === x.template);
      return <>
        <Field label="Plantilla"><select className="input" value={x.template} onChange={e => set('template', e.target.value)}>{state.templates.map(y => <option key={y.id} value={y.id}>{y.name} {y.status !== 'aprobada' ? '(sin aprobar)' : ''}</option>)}</select></Field>
        {t && <div className="wa-phone sm"><div className="wa-bubble"><p>{render(t.body, { nombre: 'Laura', tienda: state.settings.storeName, codigo: 'NX-AB12C', producto: 'Café Huila', enlace: 'tutienda.com/c', pedido: 1012, total: '$84.000' })}</p><small>11:46 a. m.</small></div></div>}
        <p className="muted sm">Fuera de la ventana de 24 h, WhatsApp solo deja enviar plantillas aprobadas por Meta.</p>
      </>;
    }
    case 'email': return <><Field label="Asunto"><input className="input" value={x.subject} onChange={e => set('subject', e.target.value)} /></Field><Field label="Texto"><textarea className="input" rows={3} value={x.body} onChange={e => set('body', e.target.value)} /></Field></>;
    case 'descuento': return <div className="grid-2"><Field label="% de descuento"><input className="input" type="number" value={x.pct} onChange={e => set('pct', +e.target.value)} /></Field><Field label="Válido (días)"><input className="input" type="number" value={x.days} onChange={e => set('days', +e.target.value)} /></Field></div>;
    case 'etiqueta': case 'quitar_etiqueta': return <Field label="Etiqueta"><input className="input" value={x.tag} onChange={e => set('tag', e.target.value.trim().toLowerCase().replace(/\s+/g, '-'))} /></Field>;
    case 'etapa': return <Field label="Pipeline y etapa"><select className="input" value={`${x.pipelineId}|${x.stageId}`} onChange={e => { const [a, b] = e.target.value.split('|'); onChange({ pipelineId: a, stageId: b }); }}>{state.pipelines.flatMap(p => p.stages.map(y => <option key={p.id + y.id} value={`${p.id}|${y.id}`}>{p.name} → {y.name}</option>))}</select></Field>;
    case 'tarea': case 'tarea_si_riesgo': return <Field label="Título de la tarea"><input className="input" value={x.title} onChange={e => set('title', e.target.value)} /></Field>;
    case 'pedir_datos': return <><Field label="Formulario"><select className="input" value={x.formId} onChange={e => set('formId', e.target.value)}>{(state.forms || []).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field><Field label="Mensaje"><textarea className="input" rows={3} value={x.text} onChange={e => set('text', e.target.value)} /></Field><p className="muted sm">{'{{enlace}}'} se reemplaza por el enlace del formulario.</p></>;
    case 'notificar': return <Field label="Aviso para el equipo"><input className="input" value={x.text} onChange={e => set('text', e.target.value)} /><small className="muted">Aparece en la campana de arriba.</small></Field>;
    case 'asignar': return <Field label="Asignar a"><input className="input" value={x.agent} onChange={e => set('agent', e.target.value)} list="nx-agents" /><datalist id="nx-agents">{(state.settings.agents || ['Asesor', 'Ventas mayoristas', 'Soporte']).map(a => <option key={a} value={a} />)}</datalist></Field>;
    case 'salir': return <p className="muted" style={{ margin: 0 }}>La persona sale del flujo en este punto.</p>;
    default: return null;
  }
}

function Templates() {
  const { state, mutate } = useStore();
  const add = () => mutate(st => st.templates.push({ id: uid('wt'), name: 'nueva_plantilla', category: 'Marketing', status: 'pendiente', body: 'Hola {{nombre}}, …' }));
  return (
    <div className="stack">
      <Card><p className="muted sm" style={{ margin: 0 }}>Las plantillas de marketing las aprueba Meta antes de usarlas. Si el negocio no está verificado, WhatsApp limita a <b>250 conversaciones iniciadas por la empresa cada 24 h</b>. Variables: {'{{nombre}} {{codigo}} {{pedido}} {{total}} {{ciudad}} {{producto}} {{enlace}} {{tienda}}'}.</p></Card>
      <div className="row end"><Btn icon={Plus} onClick={add}>Nueva plantilla</Btn></div>
      {state.templates.map((t, i) => (
        <Card key={t.id}>
          <div className="grid-3">
            <Field label="Nombre"><input className="input mono" value={t.name} onChange={e => mutate(st => { st.templates[i].name = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'); })} /></Field>
            <Field label="Categoría"><select className="input" value={t.category} onChange={e => mutate(st => { st.templates[i].category = e.target.value; })}><option>Marketing</option><option>Utilidad</option></select></Field>
            <Field label="Estado en Meta"><select className="input" value={t.status} onChange={e => mutate(st => { st.templates[i].status = e.target.value; })}><option value="aprobada">Aprobada</option><option value="pendiente">Pendiente</option><option value="rechazada">Rechazada</option></select></Field>
          </div>
          <Field label="Texto"><textarea className="input" rows={2} value={t.body} onChange={e => mutate(st => { st.templates[i].body = e.target.value; })} /></Field>
          <div className="grid-2">
            <Field label="Imagen de encabezado (opcional)"><input className="input" value={t.image || ''} placeholder="https://…" onChange={e => mutate(st => { st.templates[i].image = e.target.value; })} /></Field>
            <Field label="Botones (máx. 3)"><TagPicker value={t.buttons || []} options={['Comprar ahora', 'Ver producto', 'Hablar con un asesor', 'Llamar', 'Rastrear pedido']} onChange={v => mutate(st => { st.templates[i].buttons = v.slice(0, 3); })} placeholder="Elige o escribe un botón" ariaLabel="Botones" /></Field>
          </div>
          <div className="wa-phone">
            <div className="wa-bubble">
              {t.image && <img src={t.image} alt="" />}
              <p>{render(t.body, { nombre: 'Laura', tienda: state.settings.storeName, codigo: 'NX-AB12C', producto: 'Café Huila 500 g', enlace: 'tutienda.com/c', pedido: 1012, total: '$84.000', ciudad: 'Medellín' })}</p>
              <small>11:46 a. m.</small>
              {(t.buttons || []).map(b => <div key={b} className="wa-btn">{b}</div>)}
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function RunLog() {
  const { state } = useStore();
  const runs = (state.runs || []).slice(0, 40);
  if (!runs.length) return <Card><Empty icon={Zap} title="Aún no corre ningún flujo" text="Cuando alguien entre a un flujo (por ejemplo, al ganar en la ruleta o dejar el checkout) aparece aquí paso a paso." /></Card>;
  return (
    <Card pad={false}><table className="table"><thead><tr><th>Flujo</th><th>Contacto</th><th>Estado</th><th>Próximo paso</th><th>Recorrido</th></tr></thead>
      <tbody>{runs.map(r => <tr key={r.id}><td>{state.workflows.find(w => w.id === r.workflowId)?.name}</td><td>{state.customers.find(c => c.id === r.contactId)?.name}</td><td><Badge tone={r.status === 'activa' ? 'blue' : r.status === 'completada' ? 'green' : 'gray'}>{r.status}</Badge></td><td className="muted sm">{r.status === 'activa' ? fmtDate(r.nextAt) : '—'}</td><td className="sm">{r.log.map(l => l.text).join(' → ')}</td></tr>)}</tbody></table></Card>
  );
}
