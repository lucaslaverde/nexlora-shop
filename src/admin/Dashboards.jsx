// Tableros personalizables (como los de GHL): varios tableros, widgets que se agregan, quitan
// y reordenan, período con comparación. Reglas de Lucas: prefijos Tienda · / CRM · / Anuncios · /
// Juntas · (mezcla de fuentes, siempre avisada), ventas reales = pagadas, anuncio = último clic 7 días.
import React, { useMemo, useState } from 'react';
import { Plus, X, ChevronUp, ChevronDown, Pencil, Check, LayoutDashboard, Trash2, Info } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { uid } from '../seed.js';
import { Card, Btn, Empty } from '../ui.jsx';
import { salesSummary, whatsappFunnel, responseTimes, inboxStats, fmtDuration, CHAT_CHANNELS, dailySeries, inRange } from '../crm/metrics.js';
import { rfmMap, RFM_GROUPS } from '../crm/fields.js';
import { formMetrics } from '../crm/forms.js';
import { attributedSource, sourceLabel } from '../commerce/pricing.js';

const fmtN = n => Math.round(n).toLocaleString('es-CO');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// ---------- Piezas de gráfica (un solo tono para magnitudes; detalle al pasar el mouse) ----------
function Delta({ now, prev, money: isMoney, S }) {
  if (!prev && !now) return null;
  if (!prev) return <span className="db-delta up">nuevo</span>;
  const d = ((now - prev) / prev) * 100;
  return <span className={'db-delta ' + (d >= 0 ? 'up' : 'down')} title={`Período anterior: ${isMoney ? money(prev, S) : fmtN(prev)}`}>{d >= 0 ? '▲' : '▼'} {Math.abs(Math.round(d))} %</span>;
}
function Stat({ value, sub, delta }) {
  return <div className="db-stat"><b>{value}</b>{delta}{sub && <small>{sub}</small>}</div>;
}
function HBars({ rows, fmt = fmtN, empty = 'Sin datos en el período.' }) {
  const max = Math.max(1, ...rows.map(r => r.value));
  if (!rows.length || rows.every(r => !r.value)) return <p className="muted sm db-empty">{empty}</p>;
  return (
    <div className="db-hbars" role="table">
      {rows.map(r => (
        <div key={r.label} className="db-hbar" role="row" title={`${r.label}: ${fmt(r.value)}${r.note ? ' · ' + r.note : ''}`}>
          <span role="cell" className="db-hl">{r.dot && <i style={{ background: r.dot }} />}{r.label}</span>
          <span className="db-track"><span style={{ width: Math.max(r.value ? 2 : 0, (r.value / max) * 100) + '%' }} /></span>
          <b role="cell">{fmt(r.value)}</b>
        </div>
      ))}
    </div>
  );
}
function DayBars({ series, S }) {
  const max = Math.max(1, ...series.map(d => d.value));
  const [hov, setHov] = useState(null);
  const step = Math.ceil(series.length / 8);
  return (
    <div className="db-days" onMouseLeave={() => setHov(null)}>
      <div className="db-days-plot">
        {series.map((d, i) => (
          <div key={i} className={'db-day' + (hov === i ? ' on' : '')} onMouseEnter={() => setHov(i)} onFocus={() => setHov(i)} tabIndex={0} aria-label={`${d.day.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}: ${money(d.value, S)}`}>
            <span style={{ height: d.value ? Math.max(2, (d.value / max) * 100) + '%' : 0 }} />
          </div>
        ))}
        {hov !== null && <div className="db-tip" style={{ left: `${((hov + .5) / series.length) * 100}%` }}><small>{series[hov].day.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' })}</small><b>{money(series[hov].value, S)}</b></div>}
      </div>
      <div className="db-days-x">{series.map((d, i) => <span key={i}>{i % step === 0 ? d.day.getDate() + '/' + (d.day.getMonth() + 1) : ''}</span>)}</div>
    </div>
  );
}
function Funnel({ steps }) {
  const top = Math.max(1, steps[0]?.value || 0);
  return (
    <div className="db-funnel">
      {steps.map((s, i) => (
        <div key={s.label} className="db-fstep" title={s.note || ''}>
          <div className="db-fbar"><span style={{ width: s.value === null ? 0 : Math.max(s.value ? 3 : 0, (s.value / top) * 100) + '%' }} /></div>
          <div className="db-flabel"><span>{s.label}</span><b>{s.value === null ? '—' : fmtN(s.value)}</b>{i > 0 && s.value !== null && steps[0].value > 0 && <em>{pct(s.value, steps[0].value)} %</em>}</div>
          {s.value === null && <small className="muted">{s.note}</small>}
        </div>
      ))}
    </div>
  );
}

// Gasto de anuncios prorrateado a los días del período (el gasto se carga por mes).
function adSpendIn(state, from, to) {
  let total = 0;
  for (const g of state.adSpend || []) {
    const [y, m] = g.month.split('-').map(Number);
    const m0 = new Date(y, m - 1, 1).getTime(), m1 = new Date(y, m, 1).getTime();
    const end = Math.min(m1, Date.now());
    const overlap = Math.max(0, Math.min(to, end) - Math.max(from, m0));
    const span = Math.max(864e5, end - m0);
    total += g.amount * Math.min(1, overlap / span);
  }
  return total;
}

// ---------- Catálogo de widgets ----------
export const WIDGETS = {
  'ventas-reales': { title: 'Tienda · Ventas reales (pagadas)', group: 'Tienda', render: c => <Stat value={money(c.now.real, c.S)} delta={<Delta now={c.now.real} prev={c.prev.real} money S={c.S} />} sub={`${c.now.paidN} pedidos pagados`} /> },
  pedidos: { title: 'Tienda · Pedidos', group: 'Tienda', render: c => <Stat value={fmtN(c.now.orders)} delta={<Delta now={c.now.orders} prev={c.prev.orders} />} sub={`${c.now.paidN} pagados · ${c.now.pendingN} sin pagar`} /> },
  ticket: { title: 'Tienda · Ticket promedio (pagados)', group: 'Tienda', render: c => <Stat value={money(c.now.aov, c.S)} delta={<Delta now={c.now.aov} prev={c.prev.aov} money S={c.S} />} /> },
  'por-cobrar': { title: 'Tienda · Por cobrar (sin pagar)', group: 'Tienda', help: 'Pedidos pendientes de pago. No se cancelan: quedan fuera de las ventas reales hasta que se paguen.', render: c => <Stat value={money(c.now.pending, c.S)} sub={`${c.now.pendingN} pedidos · no cuentan como venta real`} /> },
  'ventas-dia': { title: 'Tienda · Ventas reales por día', group: 'Tienda', wide: true, render: c => <DayBars S={c.S} series={dailySeries(c.state.orders.filter(o => o.payment === 'pagado'), o => o.createdAt, o => o.total, c.days)} /> },
  canales: { title: 'Tienda · Ventas reales por canal', group: 'Tienda', render: c => { const by = {}; for (const o of c.paid) by[o.channel || 'Tienda online'] = (by[o.channel || 'Tienda online'] || 0) + o.total; return <HBars fmt={v => money(v, c.S)} rows={Object.entries(by).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))} />; } },
  'top-productos': { title: 'Tienda · Productos más vendidos (pagados)', group: 'Tienda', render: c => { const by = {}; for (const o of c.paid) for (const i of o.items) { by[i.title] = (by[i.title] || 0) + i.qty; } return <HBars fmt={v => fmtN(v) + ' u.'} rows={Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value }))} />; } },
  'ventas-anuncio': { title: 'Tienda · Ventas por anuncio (UTM, último clic 7 días)', group: 'Anuncios', render: c => { const by = {}; for (const o of c.paid) { const u = attributedSource(o); if (u) { const k = sourceLabel(u.source) + (u.campaign ? ' · ' + u.campaign : ''); by[k] = (by[k] || 0) + o.total; } } return <HBars fmt={v => money(v, c.S)} empty="Ningún pedido pagado trae UTM de anuncio en el período. Usa el generador de enlaces con UTM." rows={Object.entries(by).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))} />; } },
  'anuncios-gasto': { title: 'Anuncios · Gasto del período', group: 'Anuncios', help: 'Lo que cargaste en Analíticas → Anuncios, repartido por días.', render: c => { const g = adSpendIn(c.state, c.from, c.to); return <Stat value={money(g, c.S)} sub={g ? 'según el gasto mensual cargado' : 'Carga el gasto en Analíticas → Anuncios'} />; } },
  roas: { title: 'Juntas · ROAS', group: 'Anuncios', help: 'Mezcla dos fuentes: ventas reales con UTM de anuncio (tienda) ÷ gasto de anuncios (cargado a mano).', render: c => { const g = adSpendIn(c.state, c.from, c.to); return <Stat value={g ? (c.now.ads / g).toFixed(2) + 'x' : '—'} sub={`${money(c.now.ads, c.S)} en ventas por anuncio ÷ ${money(g, c.S)} de gasto · mezcla tienda + anuncios`} />; } },
  'chat-ventas': { title: 'CRM · Ventas por chat (pagadas)', group: 'CRM', render: c => { const by = Object.fromEntries(CHAT_CHANNELS.map(k => [k, 0])); for (const o of c.paid) if (CHAT_CHANNELS.includes(o.channel)) by[o.channel] += o.total; return <><Stat value={money(c.now.chat, c.S)} delta={<Delta now={c.now.chat} prev={c.prev.chat} money S={c.S} />} sub={`${c.now.chatN} pedidos · ${pct(c.now.chat, c.now.real)} % de las ventas reales`} /><HBars fmt={v => money(v, c.S)} rows={Object.entries(by).map(([label, value]) => ({ label, value }))} empty="" /></>; } },
  conversaciones: { title: 'CRM · Conversaciones', group: 'CRM', render: c => { const s = inboxStats(c.state); const rt = responseTimes(c.state.conversations, c.from); return <div className="db-mini"><div><span>Abiertas</span><b>{s.open}</b></div><div className={s.waiting ? 'warn' : ''}><span>Esperan respuesta</span><b>{s.waiting}</b></div><div><span>1.ª respuesta (mediana)</span><b>{fmtDuration(rt.median)}</b></div><div><span>Responde el asistente</span><b>{rt.count ? Math.round(rt.botShare * 100) + ' %' : '—'}</b></div><div><span>Asesor (mediana)</span><b>{fmtDuration(rt.human)}</b></div><div><span>Sin asignar</span><b>{s.unassigned}</b></div></div>; } },
  'wa-embudo': { title: 'CRM · Embudo de WhatsApp (7 días tras el mensaje)', group: 'CRM', wide: true, help: 'Personas que recibieron un WhatsApp de la tienda (flujos, campañas o plantillas) → escribieron de vuelta → pagaron un pedido en los 7 días siguientes.', render: c => { const f = whatsappFunnel(c.state, c.from); return <><Funnel steps={[{ label: 'Recibieron un WhatsApp', value: f.people }, { label: 'Leyeron', value: f.reads, note: 'Requiere la API oficial de WhatsApp (Apps → Conexiones).' }, { label: 'Respondieron', value: f.replied }, { label: 'Compraron (pagado)', value: f.bought }]} /><p className="muted sm db-foot">{fmtN(f.messages)} mensajes enviados · {money(f.revenue, c.S)} en ventas reales de quienes compraron.</p></>; } },
  pipelines: { title: 'CRM · Pipelines (oportunidades abiertas por etapa)', group: 'CRM', wide: true, render: c => <div className="db-pipes">{(c.state.pipelines || []).map(p => { const ds = (c.state.deals || []).filter(d => d.pipelineId === p.id); return <div key={p.id}><b className="sm">{p.name}</b><HBars rows={p.stages.map(s => ({ label: s.name, value: ds.filter(d => d.stageId === s.id).length, note: money(ds.filter(d => d.stageId === s.id).reduce((a, d) => a + (d.value || 0), 0), c.S) }))} empty="Sin oportunidades." /></div>; })}</div> },
  tareas: { title: 'CRM · Tareas', group: 'CRM', render: c => { const t = c.state.tasks || []; const open = t.filter(x => !x.done); const late = open.filter(x => x.due && new Date(x.due) < Date.now()); const done = t.filter(x => x.done && x.doneAt && inRange(x.doneAt, c.from, c.to)); return <div className="db-mini"><div><span>Abiertas</span><b>{open.length}</b></div><div className={late.length ? 'warn' : ''}><span>Vencidas</span><b>{late.length}</b></div><div><span>Hechas en el período</span><b>{done.length}</b></div></div>; } },
  rfm: { title: 'Clientes · Grupos RFM (compradores con pedidos pagados)', group: 'Clientes', wide: true, help: 'Recencia, frecuencia y monto, por quintiles de tus compradores. Haz clic en Clientes → filtro «Grupo RFM» para ver quiénes son.', render: c => { const m = rfmMap(c.state); const by = {}; for (const v of Object.values(m)) { by[v.group] ||= { n: 0, spent: 0 }; by[v.group].n++; by[v.group].spent += v.spent; } return <HBars fmt={v => fmtN(v) + (v === 1 ? ' cliente' : ' clientes')} rows={Object.entries(RFM_GROUPS).map(([k, g]) => ({ label: g.label, value: by[k]?.n || 0, note: by[k] ? money(by[k].spent, c.S) + ' pagados · ' + g.tip : g.tip }))} empty="Aún no hay compradores con pedidos pagados." />; } },
  'nuevos-recurrentes': { title: 'Clientes · Nuevos y recurrentes en el período', group: 'Clientes', help: 'Primera compra = su primer pedido pagado cayó en el período. Volvió = hizo en el período un pedido pagado que no era el primero (una persona puede estar en los dos).', render: c => { const firstId = {}; for (const o of [...c.state.orders].filter(o => o.payment === 'pagado').sort((a, b) => a.createdAt.localeCompare(b.createdAt))) firstId[o.customerId] ||= o.id; const buyers = [...new Set(c.paid.map(o => o.customerId))]; const nuevos = buyers.filter(id => c.paid.some(o => o.id === firstId[id])).length; const volvieron = buyers.filter(id => c.paid.some(o => o.customerId === id && o.id !== firstId[id])).length; return <div className="db-mini"><div><span>Compradores</span><b>{buyers.length}</b></div><div><span>Primera compra</span><b>{nuevos}</b></div><div><span>Volvieron a comprar</span><b>{volvieron}</b></div></div>; } },
  recompra: { title: 'Clientes · Recompra (histórico)', group: 'Clientes', render: c => { const by = {}; for (const o of c.state.orders.filter(o => o.payment === 'pagado')) (by[o.customerId] ||= []).push(new Date(o.createdAt).getTime()); const vals = Object.values(by); const rep = vals.filter(v => v.length > 1); const gaps = rep.flatMap(v => v.sort((a, b) => a - b).slice(1).map((t, i) => (t - v[i]) / 864e5)); const avg = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null; return <Stat value={pct(rep.length, vals.length) + ' %'} sub={`${rep.length} de ${vals.length} compradores volvieron · ${avg === null ? 'sin datos de frecuencia' : 'cada ' + Math.round(avg) + ' días en promedio'}`} />; } },
  datos: { title: 'Clientes · Datos que tenemos', group: 'Clientes', help: 'Qué parte de tus contactos tiene cada dato. Para completarlos usa el formulario «Completa tus datos» o la receta de flujo «Pedir datos que faltan».', render: c => { const cs = c.state.customers; const n = cs.length; const row = (label, f) => ({ label, value: pct(cs.filter(f).length, n), note: `${cs.filter(f).length} de ${n}` }); return <HBars fmt={v => v + ' %'} rows={[row('Celular', x => x.phone), row('Correo', x => x.email), row('Documento', x => x.docNumber), row('Cumpleaños', x => x.birthday), row('Ciudad', x => x.city), row('Acepta WhatsApp', x => x.whatsappOk), row('Acepta correo', x => x.marketing)]} />; } },
  formularios: { title: 'Formularios · Conversión', group: 'Formularios y flows', wide: true, render: c => { const fs = c.state.forms || []; if (!fs.length) return <p className="muted sm">Sin formularios.</p>; return <table className="table db-table"><thead><tr><th>Formulario</th><th className="r">Vistas</th><th className="r">Envíos</th><th className="r">Conversión</th><th className="r">Nuevos</th><th className="r">Ventas (30 d)</th></tr></thead><tbody>{fs.map(f => { const m = formMetrics(c.state, f); return <tr key={f.id} onClick={() => (location.hash = '#/apps/formularios/' + f.id)}><td><b>{f.name}</b>{!f.active && <span className="muted sm"> · apagado</span>}</td><td className="r">{fmtN(m.views)}</td><td className="r">{m.submits}</td><td className="r">{m.views ? (Math.round(m.rate * 10) / 10) + ' %' : '—'}</td><td className="r">{m.newContacts}</td><td className="r">{money(m.revenue, c.S)}</td></tr>; })}</tbody></table>; } },
  flows: { title: 'Flows · Rendimiento', group: 'Formularios y flows', wide: true, render: c => { const ws = c.state.workflows || []; const runs = c.state.runs || []; return <table className="table db-table"><thead><tr><th>Flujo</th><th className="r">Entraron</th><th className="r">En curso</th><th className="r">Terminaron</th><th className="r">Salieron (compró)</th><th className="r">Mensajes</th></tr></thead><tbody>{ws.map(w => { const r = runs.filter(x => x.workflowId === w.id); return <tr key={w.id} onClick={() => (location.hash = '#/automatizaciones/' + w.id)}><td><b>{w.name}</b>{!w.active && <span className="muted sm"> · apagado</span>}</td><td className="r">{w.stats?.enrolled || 0}</td><td className="r">{r.filter(x => x.status === 'activa').length}</td><td className="r">{r.filter(x => x.status === 'completada').length}</td><td className="r">{r.filter(x => x.status === 'salió').length}</td><td className="r">{w.stats?.sent || 0}</td></tr>; })}</tbody></table>; } },
  juegos: { title: 'Juegos · Premios y ventas', group: 'Formularios y flows', render: c => <HBars fmt={v => money(v, c.S)} rows={(c.state.games || []).map(g => ({ label: g.name, value: g.stats?.revenue || 0, note: `${g.stats?.redeemed || 0} premios canjeados` }))} empty="Ningún premio canjeado todavía." /> },
};

export const DEFAULT_DASHBOARDS = [
  { id: 'principal', name: 'Principal', widgets: ['ventas-reales', 'pedidos', 'ticket', 'por-cobrar', 'ventas-dia', 'canales', 'top-productos', 'chat-ventas', 'roas'] },
  { id: 'crm', name: 'CRM Ventas', widgets: ['chat-ventas', 'conversaciones', 'tareas', 'wa-embudo', 'pipelines'] },
  { id: 'whatsapp', name: 'Campañas WhatsApp', widgets: ['wa-embudo', 'conversaciones', 'chat-ventas', 'flows'] },
  { id: 'clientes', name: 'Clientes (RFM)', widgets: ['nuevos-recurrentes', 'recompra', 'datos', 'rfm'] },
  { id: 'captacion', name: 'Formularios y flows', widgets: ['formularios', 'flows', 'datos', 'juegos'] },
  { id: 'anuncios', name: 'Anuncios', widgets: ['anuncios-gasto', 'roas', 'ventas-anuncio', 'ventas-dia'] },
];

export default function Dashboards({ id }) {
  const { state, mutate } = useStore();
  const [days, setDays] = useState(30);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const boards = state.dashboards?.length ? state.dashboards : DEFAULT_DASHBOARDS;
  const board = boards.find(b => b.id === id) || boards[0];
  const S = state.settings;
  const to = Date.now(), from = to - days * 864e5, prevFrom = from - days * 864e5;
  const ctx = useMemo(() => ({ state, S, days, from, to, now: salesSummary(state, from, to), prev: salesSummary(state, prevFrom, from), paid: state.orders.filter(o => o.payment === 'pagado' && inRange(o.createdAt, from, to)) }), [state, days]);
  const save = fn => mutate(st => { if (!st.dashboards?.length) st.dashboards = structuredClone(DEFAULT_DASHBOARDS); fn(st.dashboards.find(b => b.id === board.id), st); });
  const move = (i, d) => save(b => { const j = i + d; if (j < 0 || j >= b.widgets.length) return; [b.widgets[i], b.widgets[j]] = [b.widgets[j], b.widgets[i]]; });
  const newBoard = () => { const name = prompt('Nombre del tablero', 'Mi tablero'); if (!name?.trim()) return; const nid = uid('db'); mutate(st => { if (!st.dashboards?.length) st.dashboards = structuredClone(DEFAULT_DASHBOARDS); st.dashboards.push({ id: nid, name: name.trim(), widgets: ['ventas-reales', 'pedidos'] }); }); location.hash = '#/analiticas/tableros/' + nid; setEditing(true); };
  const delBoard = () => { if (boards.length < 2 || !confirm(`¿Eliminar el tablero «${board.name}»?`)) return; mutate(st => { if (!st.dashboards?.length) st.dashboards = structuredClone(DEFAULT_DASHBOARDS); st.dashboards = st.dashboards.filter(b => b.id !== board.id); }); location.hash = '#/analiticas/tableros'; };
  const groups = [...new Set(Object.values(WIDGETS).map(w => w.group))];
  return (
    <div className="stack">
      <div className="db-bar">
        <div className="db-tabs" role="tablist">{boards.map(b => <a key={b.id} role="tab" aria-selected={b.id === board.id} className={b.id === board.id ? 'on' : ''} href={'#/analiticas/tableros/' + b.id}>{b.name}</a>)}<button className="db-newb" onClick={newBoard} aria-label="Nuevo tablero"><Plus size={14} /></button></div>
        <div className="row" style={{ gap: 8 }}>
          <div className="ios-seg" role="group" aria-label="Período">{[7, 30, 90].map(d => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{d} días</button>)}</div>
          {editing ? <Btn variant="primary" icon={Check} onClick={() => { setEditing(false); setAdding(false); }}>Listo</Btn> : <Btn icon={Pencil} onClick={() => setEditing(true)}>Editar tablero</Btn>}
        </div>
      </div>
      <p className="muted sm db-rules"><Info size={13} /> Últimos {days} días contra los {days} anteriores. <b>Tienda ·</b> pedidos de la tienda · <b>CRM ·</b> chats y pipelines · <b>Anuncios ·</b> lo que cuestan los anuncios · <b>Juntas ·</b> mezcla de fuentes. Ventas reales = pagadas.</p>
      {editing && <div className="db-editbar">
        <input className="input" value={board.name} onChange={e => save(b => { b.name = e.target.value; })} aria-label="Nombre del tablero" />
        <Btn icon={Plus} variant="primary" onClick={() => setAdding(!adding)}>Agregar widget</Btn>
        {boards.length > 1 && <Btn icon={Trash2} onClick={delBoard}>Eliminar tablero</Btn>}
      </div>}
      {editing && adding && <Card title="Agregar widget">
        {groups.map(g => <div key={g} className="db-addg"><div className="muted sm">{g}</div><div className="chips">{Object.entries(WIDGETS).filter(([, w]) => w.group === g).map(([k, w]) => <button key={k} disabled={board.widgets.includes(k)} onClick={() => save(b => { b.widgets.push(k); })}>+ {w.title.replace(/^[^·]+· /, '')}</button>)}</div></div>)}
      </Card>}
      {board.widgets.length ? <div className="db-grid">
        {board.widgets.map((k, i) => {
          const w = WIDGETS[k]; if (!w) return null;
          return (
            <section key={k} className={'db-w' + (w.wide ? ' wide' : '') + (editing ? ' editing' : '')} aria-label={w.title}>
              <header className="db-wh"><h3>{w.title}</h3>{w.help && <span className="db-help" tabIndex={0} title={w.help}><Info size={13} /></span>}
                {editing && <span className="db-wtools"><button aria-label="Mover antes" onClick={() => move(i, -1)}><ChevronUp size={14} /></button><button aria-label="Mover después" onClick={() => move(i, 1)}><ChevronDown size={14} /></button><button aria-label="Quitar widget" onClick={() => save(b => { b.widgets.splice(i, 1); })}><X size={14} /></button></span>}
              </header>
              <div className="db-wb">{w.render(ctx)}</div>
            </section>
          );
        })}
      </div> : <Card><Empty icon={LayoutDashboard} title="Tablero vacío" text="Agrega widgets con «Editar tablero»." /></Card>}
    </div>
  );
}
