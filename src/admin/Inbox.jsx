// Conversaciones: bandeja del CRM en tres columnas (lista · chat · ficha del cliente).
// Asignación, estados (abierta / pendiente / cerrada), notas internas, respuestas rápidas con «/»,
// enviar producto o formulario, plantillas cuando la ventana de 24 h de WhatsApp está cerrada.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Mail, PenSquare, MessageCircle, Instagram, Globe, Bot, UserCheck, Send, Check, Trash2, Sparkles, StickyNote, Package, FileText, Clock, CheckCircle2, RotateCcw, Zap, Plus, ShoppingBag, X } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { pushMessage, log, render, addTag, createTask } from '../crm/engine.js';
import { think, assistantMode } from '../assistant/brain.js';
import { Card, Badge, PageHead, Btn, Empty } from '../ui.jsx';
import { replyChat } from '../ai/features.js';
import { hasKey } from '../ai/claude.js';
import { useAi, AiButton } from '../ai/AiBits.jsx';
import { window24, inboxStats, responseTimes, fmtDuration } from '../crm/metrics.js';
import { rfmMap, RFM_GROUPS, profile, fmtDoc } from '../crm/fields.js';
import { ownerSend } from '../nexo/api.js';
import NewChat from '../nexo/NewChat.jsx';

const CH = { whatsapp: { icon: MessageCircle, label: 'WhatsApp', color: '#25d366' }, instagram: { icon: Instagram, label: 'Instagram', color: '#e1306c' }, messenger: { icon: MessageCircle, label: 'Messenger', color: '#0084ff' }, web: { icon: Globe, label: 'Chat web', color: '#0a84ff' }, sms: { icon: MessageSquare, label: 'SMS', color: '#ff9f0a' }, email: { icon: Mail, label: 'Correo', color: '#5e5ce6' } };
// Vistos como en WhatsApp: ✓ enviado, ✓✓ entregado, ✓✓ azul leído.
export function Ticks({ m }) {
  if (!m.srvId && !m.sending && !m.error) return null;
  if (m.sending) return <span className="tick wait" title="Enviando…">🕓</span>;
  if (m.status === 'failed' || m.error) return <span className="tick fail" title={m.error || 'No se entregó'}>⚠ no se entregó</span>;
  return <span className={'tick' + (m.status === 'read' ? ' read' : '')} title={{ sent: 'Enviado', delivered: 'Entregado', read: 'Leído', ok: 'Enviado' }[m.status] || ''}>{m.status === 'delivered' || m.status === 'read' ? '✓✓' : '✓'}</span>;
}
export const DEFAULT_AGENTS = ['Yo', 'Asesor', 'Ventas mayoristas', 'Soporte'];
export const DEFAULT_QUICK = [
  { key: 'hola', text: '¡Hola {{nombre}}! Gracias por escribirnos 😊 ¿En qué te ayudamos?' },
  { key: 'datos', text: 'Para despacharte necesito: nombre completo, cédula, ciudad y dirección.' },
  { key: 'transferencia', text: 'Puedes transferir a Bancolombia ahorros 000-000000-00 a nombre de {{tienda}}. Envíanos el comprobante por aquí.' },
  { key: 'envio', text: 'Despachamos en 24 h hábiles. A ciudades principales llega en 1 a 3 días.' },
  { key: 'gracias', text: '¡Gracias por tu compra, {{nombre}}! Cualquier cosa nos escribes por aquí.' },
];
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const ago = iso => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4); return m < 1 ? 'ahora' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`; };
const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const stageOf = c => c.stage || 'abierta';

export default function Inbox({ id }) {
  const { state, mutate, server } = useStore();
  const [newChat, setNewChat] = useState(false);
  const [view, setView] = useState('abiertas');
  const [chan, setChan] = useState('todos');
  const [q, setQ] = useState('');
  const me = 'Yo';
  const all = state.conversations || [];
  const views = {
    abiertas: c => stageOf(c) !== 'cerrada',
    mias: c => stageOf(c) !== 'cerrada' && c.assignee === me,
    sinasignar: c => stageOf(c) !== 'cerrada' && !c.assignee,
    sinleer: c => c.unread > 0,
    aprobar: c => c.messages.some(m => m.from === 'sugerencia'),
    pendientes: c => stageOf(c) === 'pendiente',
    cerradas: c => stageOf(c) === 'cerrada',
  };
  const VL = { abiertas: 'Abiertas', mias: 'Mías', sinasignar: 'Sin asignar', sinleer: 'Sin leer', aprobar: 'Por aprobar', pendientes: 'Pendientes', cerradas: 'Cerradas' };
  const convs = [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .filter(views[view]).filter(c => chan === 'todos' || c.channel === chan)
    .filter(c => !q || norm([state.customers.find(x => x.id === c.contactId)?.name, state.customers.find(x => x.id === c.contactId)?.phone, ...c.messages.map(m => m.text)].join(' ')).includes(norm(q)));
  const sel = all.find(c => c.id === id) || convs[0];
  const st = inboxStats(state);
  const rt = useMemo(() => responseTimes(all, Date.now() - 30 * 864e5), [all]);
  const mode = assistantMode(state);
  useEffect(() => { if (sel?.unread) mutate(s => { const x = s.conversations.find(y => y.id === sel.id); if (x) x.unread = 0; }); }, [sel?.id]);
  return (
    <div className="page wide">
      <PageHead title="Conversaciones" subtitle={`WhatsApp, Instagram y el chat de la tienda en un solo lugar. Asistente ${state.settings.assistant?.name || ''}: ${mode === 'automatico' ? 'responde solo' : 'sugiere y tú apruebas'}.`}
        actions={<>{server?.mode === 'owner' && <Btn icon={PenSquare} variant="primary" onClick={() => setNewChat(true)}>Nueva conversación</Btn>}<a className="btn" href="#/configuracion/canales">Canales</a><a className="btn" href="#/analiticas/crm">Métricas</a><a className="btn" href="#/asistente"><Bot size={16} />Asistente</a></>} />
      {newChat && <NewChat close={() => setNewChat(false)} />}
      <div className="ib-kpis">
        <div><span>Abiertas</span><b>{st.open}</b></div>
        <div className={st.waiting ? 'warn' : ''}><span>Esperan respuesta</span><b>{st.waiting}</b></div>
        <div><span>Sin asignar</span><b>{st.unassigned}</b></div>
        <div><span>Primera respuesta (mediana 30 d)</span><b>{fmtDuration(rt.median)}</b><small>{rt.count ? `${Math.round(rt.botShare * 100)} % la responde el asistente` : 'sin datos aún'}</small></div>
        <div><span>Ventana de 24 h abierta</span><b>{st.window}</b><small>puedes escribir texto libre</small></div>
      </div>
      <div className="inbox3">
        <div className="ib-list">
          <div className="ib-filters">
            <select className="input" value={view} onChange={e => setView(e.target.value)} aria-label="Vista">{Object.entries(VL).map(([k, l]) => <option key={k} value={k}>{l} ({all.filter(views[k]).length})</option>)}</select>
            <select className="input" value={chan} onChange={e => setChan(e.target.value)} aria-label="Canal"><option value="todos">Todos los canales</option>{Object.entries(CH).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          </div>
          <input className="input inbox-search" type="search" placeholder="Buscar nombre, celular o mensaje" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar conversaciones" />
          <div className="ib-items">
            {convs.map(c => {
              const ct = state.customers.find(x => x.id === c.contactId); const last = c.messages.filter(m => m.from !== 'nota').at(-1); const I = CH[c.channel]?.icon || MessageCircle;
              const w = c.channel === 'whatsapp' && window24(c);
              const waiting = last?.from === 'cliente' && stageOf(c) !== 'cerrada';
              return (
                <a key={c.id} href={'#/conversaciones/' + c.id} className={'ib-item' + (sel?.id === c.id ? ' on' : '') + (c.unread ? ' unread' : '')}>
                  <span className="ib-av" style={{ '--c': CH[c.channel]?.color }}>{ini(ct?.name)}<i><I size={10} /></i></span>
                  <div className="ib-main">
                    <div className="ib-top"><b>{ct?.name || 'Contacto'}</b><small>{ago(c.updatedAt)}</small></div>
                    <span className="ib-last">{last?.from !== 'cliente' && last ? '↩ ' : ''}{last?.text?.slice(0, 70) || '—'}</span>
                    <div className="ib-tags">
                      {waiting && <em className="t-wait">espera</em>}
                      {c.unread > 0 && <em className="t-unread">{c.unread}</em>}
                      {c.messages.some(m => m.from === 'sugerencia') && <em className="t-ai">aprobar</em>}
                      {stageOf(c) === 'pendiente' && <em className="t-pend">pendiente</em>}
                      {c.assignee && <em className="t-agent">{c.assignee}</em>}
                      {w && <em className={w.open ? 't-win' : 't-winx'} title={w.open ? 'Ventana de 24 h abierta' : 'Ventana cerrada: solo plantillas'}>{w.open ? '24 h' : 'plantilla'}</em>}
                      {(c.labels || []).map(l => <em key={l} className="t-label">{l}</em>)}
                    </div>
                  </div>
                </a>
              );
            })}
            {!convs.length && <p className="muted pad sm">No hay conversaciones en «{VL[view]}».</p>}
          </div>
        </div>
        {sel ? <Thread key={sel.id} cv={sel} /> : <div className="ib-empty"><Empty title="Sin conversaciones" /></div>}
        {sel ? <ContactPanel cv={sel} /> : <div />}
      </div>
    </div>
  );
}

function Thread({ cv }) {
  const { state, mutate, server } = useStore();
  const live = server?.mode === 'owner' && cv.serverThread && server.shop;
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [mode, setMode] = useState('responder'); // responder | nota
  const [pick, setPick] = useState(null); // 'producto' | 'formulario' | 'plantilla' | null
  const [pq, setPq] = useState('');
  const ai = useAi();
  const endRef = useRef(null);
  const ct = state.customers.find(x => x.id === cv.contactId);
  const S = state.settings;
  const agents = S.agents || DEFAULT_AGENTS;
  const quick = S.quickReplies || DEFAULT_QUICK;
  const w = window24(cv);
  const wa = cv.channel === 'whatsapp';
  const locked = wa && !w.open && mode === 'responder';
  const edit = fn => mutate(st => fn(st.conversations.find(x => x.id === cv.id), st));
  const vars = { nombre: (ct?.name || '').split(' ')[0] || '', tienda: S.storeName };
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [cv.messages.length]);
  const send = (t0 = text, extra = {}) => {
    const t = render(String(t0).trim(), vars); if (!t) return;
    const { force, ...ex } = extra;
    setText('');
    if (mode === 'nota' && !force) { edit(c => { c.messages.push({ from: 'nota', text: t, at: new Date().toISOString(), by: 'Yo' }); }); return; }
    edit((c, st) => { pushMessage(st, c, 'asesor', t, { ...ex, ...(live ? { sending: true, by: 'Yo' } : {}) }); c.status = 'humano'; if (!c.assignee) c.assignee = 'Yo'; if (stageOf(c) === 'cerrada') c.stage = 'abierta'; log(st, 'chat_respondido', c.contactId, { canal: c.channel }); });
    if (live) deliver(t, { text: t, subject: cv.channel === 'email' ? subject : undefined });
  };
  // Manda por el canal real y marca el mensaje con su id del servidor (o con el error).
  const deliver = (t, payload) => ownerSend(server.shop, { thread: cv.serverThread, channel: cv.channel, by: 'Yo', ...payload })
    .then(r => edit(c => { const m = [...c.messages].reverse().find(x => x.sending && x.text === t); if (m && r.message) { m.srvId = r.message.id; m.status = r.message.status; delete m.sending; } }))
    .catch(e => edit(c => { const m = [...c.messages].reverse().find(x => x.sending && x.text === t); if (m) { m.error = e.message; m.status = 'failed'; delete m.sending; } }));
  const suggest = () => edit((c, st) => {
    const lastClient = [...c.messages].reverse().find(m => m.from === 'cliente');
    if (!lastClient) return;
    for (const r of think(st, c, lastClient.text)) pushMessage(st, c, 'sugerencia', r.text, { products: r.products, links: r.links });
  });
  const slash = text.startsWith('/') ? quick.filter(r => norm(r.key).startsWith(norm(text.slice(1)))) : [];
  const ses = cv.session;
  const approved = state.templates.filter(t => t.status === 'aprobada');
  const link = id => location.href.split('#')[0] + '#/tienda/' + id;
  return (
    <div className="ib-thread">
      <div className="ib-th">
        <div className="ib-th-who">
          <b>{ct?.name}</b>
          <span className="muted sm">{CH[cv.channel]?.label}{ct?.phone ? ` · ${ct.phone}` : ''}{cv.channel === 'email' && cv.address ? ` · ${cv.address}` : ''}{ct?.handle ? ` · ${ct.handle}` : ''}{live ? ' · en vivo' : ''}</span>
          {cv.claimed && <span className="muted sm" title="Datos escritos por el visitante en el chat: no están verificados">Dice ser: {[cv.claimed.phone, cv.claimed.email].filter(Boolean).join(' · ')} (sin verificar)</span>}
          {wa && <span className={'ib-win ' + (w.open ? 'open' : 'closed')}><Clock size={12} />{w.open ? `Ventana abierta: quedan ${fmtDuration(w.left)}` : 'Ventana de 24 h cerrada: solo plantillas aprobadas'}</span>}
        </div>
        <div className="row ib-th-act">
          <select className="input sm" value={cv.assignee || ''} onChange={e => edit(c => { c.assignee = e.target.value || null; })} aria-label="Asignar a"><option value="">Sin asignar</option>{agents.map(a => <option key={a}>{a}</option>)}</select>
          {cv.status === 'humano' ? <Btn icon={Bot} onClick={() => edit(c => { c.status = 'abierta'; })}>Devolver al asistente</Btn> : <Btn icon={UserCheck} onClick={() => edit(c => { c.status = 'humano'; if (!c.assignee) c.assignee = 'Yo'; })}>Tomar el chat</Btn>}
          {stageOf(cv) !== 'pendiente' && stageOf(cv) !== 'cerrada' && <Btn icon={Clock} onClick={() => edit(c => { c.stage = 'pendiente'; })} title="Esperando al cliente">Pendiente</Btn>}
          {stageOf(cv) === 'cerrada' ? <Btn icon={RotateCcw} onClick={() => edit(c => { c.stage = 'abierta'; })}>Reabrir</Btn> : <Btn variant="primary" icon={CheckCircle2} onClick={() => edit((c, st) => { c.stage = 'cerrada'; c.closedAt = new Date().toISOString(); c.unread = 0; st.events.unshift({ id: 'e' + Date.now().toString(36), at: c.closedAt, type: 'chat_cerrado', contactId: c.contactId, data: { canal: c.channel } }); })}>Cerrar</Btn>}
        </div>
      </div>
      <div className="ib-msgs">
        {cv.messages.map((m, i) => (
          <div key={i} className={'bubble ' + m.from}>
            {m.from === 'sugerencia' && <div className="bubble-tag"><Sparkles size={12} /> Sugerencia del asistente</div>}
            {m.browserBot && <div className="bubble-tag" title="El navegador del visitante generó esta respuesta: alguien podría escribir aquí lo que quiera">Respuesta automática enviada desde el navegador del visitante (sin verificar)</div>}
            {m.from === 'nota' && <div className="bubble-tag"><StickyNote size={12} /> Nota interna{m.by ? ` · ${m.by}` : ''} (el cliente no la ve)</div>}
            {m.from === 'tienda' && m.template && <div className="bubble-tag">Plantilla {m.template}{m.workflow ? ` · ${m.workflow}` : ''}</div>}
            {m.from === 'tienda' && !m.template && m.workflow && <div className="bubble-tag"><Zap size={11} /> {m.workflow}</div>}
            <span style={{ whiteSpace: 'pre-line' }}>{m.text}</span>
            {!!m.products?.length && <div className="bubble-prods">{m.products.map(pid => { const p = state.products.find(x => x.id === pid); return p && <span key={pid}>{p.title} · {money(p.price, S)}</span>; })}</div>}
            {m.media && <div className="bubble-tag">Adjunto ({m.media}): ábrelo en el celular de la tienda</div>}
            <small>{fmtDate(m.at)}{m.from === 'asistente' ? ' · asistente' : m.from === 'asesor' ? ` · ${m.by || 'asesor'}` : ''} <Ticks m={m} /></small>
            {m.error && <div className="bubble-err">{m.error} {m.text && <button className="link" onClick={() => { edit(c => { const x = c.messages[i]; x.sending = true; delete x.error; x.status = ''; }); deliver(m.text, { text: m.text }); }}>Reintentar</button>}</div>}
            {m.from === 'sugerencia' && <div className="row"><Btn icon={Check} variant="primary" onClick={() => edit(c => { c.messages[i].from = 'asistente'; c.messages = c.messages.filter(x => x.from !== 'aviso'); })}>Enviar</Btn><Btn icon={Trash2} onClick={() => edit(c => { c.messages.splice(i, 1); })}>Descartar</Btn></div>}
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {ai.error && <p className="ai-err pad">⚠️ {ai.error}</p>}
      <div className={'ib-compose' + (mode === 'nota' ? ' note' : '')}>
        <div className="ib-modes" role="tablist">
          <button role="tab" aria-selected={mode === 'responder'} className={mode === 'responder' ? 'on' : ''} onClick={() => setMode('responder')}>Responder</button>
          <button role="tab" aria-selected={mode === 'nota'} className={mode === 'nota' ? 'on' : ''} onClick={() => setMode('nota')}><StickyNote size={13} /> Nota interna</button>
          <span className="ib-tools">
            <button title="Enviar un producto" aria-label="Enviar un producto" onClick={() => { setPick(pick === 'producto' ? null : 'producto'); setPq(''); }} disabled={locked}><Package size={16} /></button>
            <button title="Enviar un formulario" aria-label="Enviar un formulario" onClick={() => setPick(pick === 'formulario' ? null : 'formulario')} disabled={locked}><FileText size={16} /></button>
            {wa && <button title="Enviar una plantilla" aria-label="Enviar una plantilla" onClick={() => setPick(pick === 'plantilla' ? null : 'plantilla')}><MessageCircle size={16} /></button>}
          </span>
        </div>
        {pick && <div className="ib-pick">
          <div className="row between"><b className="sm">{{ producto: 'Enviar un producto', formulario: 'Enviar un formulario', plantilla: 'Plantillas aprobadas' }[pick]}</b><button className="icon-btn" aria-label="Cerrar" onClick={() => setPick(null)}><X size={14} /></button></div>
          {pick === 'producto' && <><input className="input sm" autoFocus placeholder="Buscar producto" value={pq} onChange={e => setPq(e.target.value)} />
            <div className="ib-pick-list">{state.products.filter(p => p.status === 'activo' && norm(p.title).includes(norm(pq))).slice(0, 6).map(p => <button key={p.id} onClick={() => { send(`${p.title} · ${money(p.price, S)}\n${link('producto/' + p.slug)}`, { products: [p.id], force: true }); setPick(null); }}><img src={p.image} alt="" />{p.title}<em>{money(p.price, S)}</em></button>)}</div></>}
          {pick === 'formulario' && <div className="ib-pick-list">{(state.forms || []).filter(f => f.active).map(f => <button key={f.id} onClick={() => { send(`${f.title}: ${link('f/' + f.id)}`, { form: f.id, force: true }); setPick(null); }}><FileText size={15} />{f.name}<em>{f.fields.length} campos</em></button>)}</div>}
          {pick === 'plantilla' && <div className="ib-pick-list">{approved.map(t => <button key={t.id} onClick={() => { const body = render(t.body, { ...vars, codigo: '', enlace: link('') }); if (live) deliver(body, { text: body, template: { name: t.metaName || t.name, lang: t.lang || 'es', params: (t.params || []).map(k => ({ ...vars, enlace: link('') })[k] || '') } }); edit((c, st) => { pushMessage(st, c, 'tienda', body, { template: t.name, ...(live ? { sending: true } : {}) }); st.events.unshift({ id: 'e' + Date.now().toString(36), at: new Date().toISOString(), type: 'whatsapp_enviado', contactId: c.contactId, data: { plantilla: t.name } }); }); setPick(null); }}><MessageCircle size={15} />{t.name}<em>{t.category}</em></button>)}{!approved.length && <p className="muted sm">No hay plantillas aprobadas por Meta.</p>}</div>}
        </div>}
        {slash.length > 0 && <div className="ib-pick ib-slash">{slash.map(r => <button key={r.key} onClick={() => setText(render(r.text, vars))}><b>/{r.key}</b><span>{render(r.text, vars)}</span></button>)}</div>}
        {locked ? (
          <div className="ib-locked"><Clock size={15} /> Pasaron más de 24 h desde el último mensaje del cliente. WhatsApp solo deja enviar una <button className="link" onClick={() => setPick('plantilla')}>plantilla aprobada</button>; cuando responda, se abre de nuevo. <button className="link" onClick={() => setMode('nota')}>Escribir una nota interna</button></div>
        ) : (
          <div className="ib-in">
            {cv.channel === 'email' && mode === 'responder' && <input className="input sm" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Asunto (opcional)" aria-label="Asunto del correo" />}
            <textarea className="input" rows={2} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (slash.length && text.length > 1 && slash[0]) { setText(render(slash[0].text, vars)); return; } send(); } }} placeholder={mode === 'nota' ? 'Nota para el equipo (el cliente no la ve)…' : 'Escribe… («/» para respuestas rápidas, Shift+Enter para otra línea)'} aria-label={mode === 'nota' ? 'Nota interna' : 'Respuesta'} />
            <div className="ib-send">
              <Btn icon={mode === 'nota' ? StickyNote : Send} variant="primary" onClick={() => send()}>{mode === 'nota' ? 'Guardar nota' : 'Enviar'}</Btn>
              {mode === 'responder' && (hasKey() ? <AiButton busy={ai.busy} onClick={async () => { const t = await ai.run(() => replyChat(state, cv)); if (t) edit((c, st) => pushMessage(st, c, 'sugerencia', t, { ai: true })); }}>Sugerir con IA</AiButton> : <Btn icon={Sparkles} onClick={suggest}>Sugerir</Btn>)}
            </div>
          </div>
        )}
        {ses?.cart?.length > 0 && <div className="tip sm"><b>Pedido en curso:</b> {ses.cart.map(i => `${i.qty} × ${state.products.find(p => p.id === i.productId)?.title}`).join(', ')}{ses.data?.city ? ` · ${ses.data.city}` : ''}</div>}
      </div>
    </div>
  );
}

function ContactPanel({ cv }) {
  const { state, mutate } = useStore();
  const [tag, setTag] = useState('');
  const [lab, setLab] = useState('');
  const ct = state.customers.find(x => x.id === cv.contactId);
  if (!ct) return <div className="ib-side" />;
  const S = state.settings;
  const os = state.orders.filter(o => o.customerId === ct.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const paid = os.filter(o => o.payment === 'pagado');
  const r = rfmMap(state)[ct.id];
  const pf = profile(ct);
  const tasks = (state.tasks || []).filter(t => t.contactId === ct.id && !t.done);
  const deals = (state.deals || []).filter(d => d.contactId === ct.id);
  const edit = fn => mutate(st => fn(st.conversations.find(x => x.id === cv.id), st));
  return (
    <aside className="ib-side">
      <div className="ib-card ib-who">
        <span className="ib-av lg" style={{ '--c': CH[cv.channel]?.color }}>{ini(ct.name)}</span>
        <b>{ct.name}</b>
        {r && <span className="rfm-pill" style={{ '--c': RFM_GROUPS[r.group].color }}>{RFM_GROUPS[r.group].label}</span>}
        <div className="ib-facts">
          <div><span>Pagado</span><b>{money(paid.reduce((s, o) => s + o.total, 0), S)}</b></div>
          <div><span>Pedidos</span><b>{os.length}</b></div>
          <div><span>Perfil</span><b>{pf.pct} %</b></div>
        </div>
        <div className="ib-kv">
          {ct.phone && <div><span>Celular</span>{ct.phone}</div>}
          {ct.email && <div><span>Correo</span>{ct.email}</div>}
          <div><span>Documento</span>{ct.docNumber ? fmtDoc(ct) : <em>Sin dato</em>}</div>
          <div><span>Ciudad</span>{ct.city || <em>Sin dato</em>}</div>
        </div>
        {pf.pct < 100 && (state.forms || []).some(f => f.id === 'fm-datos' && f.active) && <button className="link sm" onClick={() => edit((c, st) => { pushMessage(st, c, 'asesor', `Hola ${(ct.name || '').split(' ')[0]}, ¿nos ayudas a completar tus datos? Toma 30 segundos: ${location.href.split('#')[0]}#/tienda/f/fm-datos`, { form: 'fm-datos' }); })} disabled={cv.channel === 'whatsapp' && !window24(cv).open}>Pedirle los datos que faltan ({pf.missing.map(m => m.label.toLowerCase()).join(', ')})</button>}
        <div className="row" style={{ gap: 6 }}>
          <a className="btn sm" href={'#/clientes/' + ct.id}>Ver ficha</a>
          <a className="btn sm" href={'#/pedidos/nuevo?cliente=' + ct.id}><ShoppingBag size={14} />Crear pedido</a>
        </div>
      </div>
      <div className="ib-card">
        <div className="ib-ch">Últimos pedidos</div>
        {os.slice(0, 3).map(o => <a key={o.id} className="ib-order" href={'#/pedidos/' + o.id}><b>#{o.number}</b><Badge tone={o.payment === 'pagado' ? 'green' : 'orange'}>{o.payment}</Badge><span>{money(o.total, S)}</span></a>)}
        {!os.length && <p className="muted sm" style={{ margin: 0 }}>Todavía no compra.</p>}
      </div>
      <div className="ib-card">
        <div className="ib-ch">Tareas y oportunidades</div>
        {tasks.map(t => <div key={t.id} className="sm ib-line">📌 {t.title}</div>)}
        {deals.map(d => { const p = state.pipelines.find(x => x.id === d.pipelineId); return <div key={d.id} className="sm ib-line">🗂 {p?.name}: <b>{p?.stages.find(s => s.id === d.stageId)?.name}</b></div>; })}
        <button className="link sm" onClick={() => { const t = prompt('Tarea para este cliente', `Llamar a ${ct.name.split(' ')[0]}`); if (t) mutate(st => createTask(st, { title: t, contactId: ct.id, kind: 'general' })); }}><Plus size={12} /> Nueva tarea</button>
      </div>
      <div className="ib-card">
        <div className="ib-ch">Etiquetas del cliente</div>
        <div className="row" style={{ gap: 4 }}>{ct.tags.map(t => <Badge key={t}>{t}</Badge>)}</div>
        <input className="input sm" value={tag} onChange={e => setTag(e.target.value)} placeholder="Agregar etiqueta y Enter" onKeyDown={e => { if (e.key === 'Enter' && tag.trim()) { mutate(st => addTag(st, ct.id, tag.trim().toLowerCase().replace(/\s+/g, '-'))); setTag(''); } }} />
        <div className="ib-ch" style={{ marginTop: 10 }}>Etiquetas de la conversación</div>
        <div className="row" style={{ gap: 4 }}>{(cv.labels || []).map(l => <span key={l} className="tag-x">{l}<button aria-label={'Quitar ' + l} onClick={() => edit(c => { c.labels = c.labels.filter(x => x !== l); })}><X size={11} /></button></span>)}</div>
        <input className="input sm" value={lab} onChange={e => setLab(e.target.value)} placeholder="reclamo, cotización… y Enter" onKeyDown={e => { if (e.key === 'Enter' && lab.trim()) { edit(c => { c.labels = [...new Set([...(c.labels || []), lab.trim().toLowerCase()])]; }); setLab(''); } }} />
      </div>
    </aside>
  );
}
