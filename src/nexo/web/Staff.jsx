// Nexo Web · lado del equipo: bandeja, conversación, ficha del cliente, tareas, equipo y difusiones.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Pin, PinOff, UserPlus, Trash2, Plus, Copy, QrCode, Megaphone, CheckCircle2, Circle, X, Tag, Store, Phone, Mail, ShieldCheck, ExternalLink, Clock } from 'lucide-react';
import * as D from './data.js';
import { qrSvg } from './qr.js';
import { Avatar, CH, Composer, MessageList, ChatHeader, shortWhen } from './Chat.jsx';
import { addressLabel, hiddenPhone, phoneOf, threadName } from '../who.js';

const STATUS = { abierto: 'Abierto', pendiente: 'Pendiente', cerrado: 'Cerrado' };
const WINDOW_CH = ['whatsapp', 'messenger', 'instagram'];
const base = () => location.origin + location.pathname;
export const storeChatLink = code => `${base()}#/tienda/${code}`;

export function Qr({ text, size = 200, label }) {
  const svg = useMemo(() => qrSvg(text), [text]);
  return <div className="nx-qr" style={{ width: size, height: size }} role="img" aria-label={label || 'Código QR'} dangerouslySetInnerHTML={{ __html: svg }} />;
}
function copy(t) { navigator.clipboard?.writeText(t).then(() => {}, () => {}); }

// ---------- Bandeja ----------
// sideExtra(th): contenido extra arriba de la ficha del cliente (Nexlora Business lo usa para «Ver contacto»).
export function Inbox({ me, shops, threads, setThreads, quick, tasks, setTasks, teamOf, openId, setOpenId, sideExtra }) {
  const [filter, setFilter] = useState('todos');
  const [shopF, setShopF] = useState('todas');
  const [chanF, setChanF] = useState('todos');
  const [qtext, setQtext] = useState('');
  const shopById = useMemo(() => Object.fromEntries(shops.map(s => [s.id, s])), [shops]);
  const list = useMemo(() => {
    const t = D.norm(qtext.trim()); const digits = /^[\d\s+()-]+$/.test(t) ? t.replace(/\D/g, '') : '';
    return threads.filter(th => (shopF === 'todas' || th.shop_id === shopF) && (chanF === 'todos' || th.channel === chanF)
      && (filter === 'todos' ? th.status !== 'cerrado' : filter === 'noleidos' ? th.unread > 0 : filter === 'mios' ? th.assignee === me.id && th.status !== 'cerrado' : filter === 'sinasignar' ? !th.assignee && th.status !== 'cerrado' : th.status === 'cerrado')
      && (!t || D.norm(`${th.name} ${addressLabel(th)} ${th.last_preview} ${(th.tags || []).join(' ')} ${th.contact?.email || ''} ${th.contact?.phone || ''}`).includes(t) || (digits.length >= 3 && `${phoneOf(th)} ${th.contact?.phone || ''}`.replace(/[^\d ]/g, '').includes(digits))))
      .sort((a, b) => (b.pinned - a.pinned) || (b.last_at > a.last_at ? 1 : -1));
  }, [threads, filter, shopF, chanF, qtext, me.id]);
  const open = threads.find(t => t.id === openId);
  const counts = { noleidos: threads.filter(t => t.unread > 0).length, mios: threads.filter(t => t.assignee === me.id && t.status !== 'cerrado').length };
  return (
    <div className={`nx-inbox ${open ? 'has-open' : ''}`}>
      <section className="nx-list" aria-label="Conversaciones">
        <div className="nx-list-top">
          <div className="nx-search"><Search size={16} /><input value={qtext} onChange={e => setQtext(e.target.value)} placeholder="Buscar nombre, número, etiqueta…" aria-label="Buscar" /></div>
          <div className="nx-filters">
            {[['todos', 'Abiertos'], ['noleidos', `No leídos${counts.noleidos ? ` ${counts.noleidos}` : ''}`], ['mios', `Míos${counts.mios ? ` ${counts.mios}` : ''}`], ['sinasignar', 'Sin asignar'], ['cerrados', 'Cerrados']].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
          </div>
          <div className="nx-selects">
            {shops.length > 1 && <select value={shopF} onChange={e => setShopF(e.target.value)} aria-label="Tienda"><option value="todas">Todas las tiendas</option>{shops.map(s => <option key={s.id} value={s.id}>{s.name} · {s.code}</option>)}</select>}
            <select value={chanF} onChange={e => setChanF(e.target.value)} aria-label="Canal"><option value="todos">Todos los canales</option>{Object.entries(CH).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          </div>
        </div>
        <div className="nx-items">
          {list.length === 0 && <div className="nx-empty">No hay conversaciones aquí.</div>}
          {list.map(th => (
            <button key={th.id} className={`nx-item ${th.id === openId ? 'on' : ''}`} onClick={() => setOpenId(th.id)}>
              <Avatar name={threadName(th)} account={th.contact?.account} />
              <span className="nx-item-b">
                <span className="nx-item-r1"><b>{threadName(th)}</b><small className={th.unread ? 'new' : ''}>{shortWhen(th.last_at)}</small></span>
                <span className="nx-item-r2"><i className="nx-dot" style={{ background: CH[th.channel]?.color }} title={CH[th.channel]?.label} />{th.pinned && <Pin size={12} />}<span className="nx-prev">{th.last_preview || '…'}</span>{th.unread > 0 && <em className="nx-badge">{th.unread}</em>}</span>
                {(shops.length > 1 || th.tags?.length > 0 || th.status === 'pendiente') && <span className="nx-item-r3">{shops.length > 1 && <span className="nx-chip">{shopById[th.shop_id]?.code}</span>}{th.status === 'pendiente' && <span className="nx-chip warn">Pendiente</span>}{th.tags?.slice(0, 3).map(t => <span key={t} className="nx-chip">{t}</span>)}</span>}
              </span>
            </button>
          ))}
        </div>
      </section>
      {open ? <Conversation key={open.id} me={me} th={open} shop={shopById[open.shop_id]} setThreads={setThreads} quick={quick.filter(q => q.shop_id === open.shop_id)} team={teamOf(open.shop_id)} tasks={tasks.filter(t => t.thread_id === open.id)} setTasks={setTasks} onBack={() => setOpenId(null)} sideExtra={sideExtra} multi={shops.length > 1} />
        : <section className="nx-blank"><div><span className="nx-logo-big">N</span><h2>Nexo Web</h2><p>Elige una conversación. Aquí llegan el chat de tu tienda, WhatsApp, Messenger, Instagram, SMS y correo, todo junto.</p></div></section>}
    </div>
  );
}

// ---------- Conversación del equipo ----------
function Conversation({ me, th, shop, setThreads, quick, team, tasks, setTasks, onBack, sideExtra, multi }) {
  const [msgs, setMsgs] = useState([]);
  const [more, setMore] = useState(false);
  const [reply, setReply] = useState(null);
  const [side, setSide] = useState(() => window.innerWidth > 1280);
  const [err, setErr] = useState('');
  const [tpl, setTpl] = useState(null);
  const myName = me.name || me.email.split('@')[0];
  useEffect(() => {
    let off = false;
    D.messages(th.id).then(m => { if (!off) { setMsgs(m); setMore(m.length >= 80); } }).catch(e => setErr(e.message));
    const markRead = () => { setThreads(ts => ts.map(t => t.id === th.id ? { ...t, unread: 0 } : t)); D.updateThread(th.id, { unread: 0 }).catch(() => {}); };
    if (th.unread) markRead();
    const onMsg = e => { if (e.detail.thread_id !== th.id) return; setMsgs(ms => { const i = ms.findIndex(x => x.id === e.detail.id); if (i >= 0) { const c = ms.slice(); c[i] = { ...c[i], ...e.detail }; return c; } return [...ms.filter(x => !(x.pending && x.body === e.detail.body)), e.detail]; }); if (e.detail.dir === 'in') markRead(); };
    addEventListener('nexo:msg', onMsg);
    return () => { off = true; removeEventListener('nexo:msg', onMsg); };
  }, [th.id]);
  const patch = p => { setThreads(ts => ts.map(t => t.id === th.id ? { ...t, ...p } : t)); D.updateThread(th.id, p).catch(e => setErr(e.message)); };
  const windowOpen = !WINDOW_CH.includes(th.channel) || (th.last_in_at && Date.now() - new Date(th.last_in_at) < 24 * 36e5);
  const hoursLeft = th.last_in_at ? Math.max(0, 24 - (Date.now() - new Date(th.last_in_at)) / 36e5) : 0;
  const optimistic = (body, extra = {}) => { const tmp = { id: 'tmp' + Date.now(), thread_id: th.id, dir: 'out', body, status: 'sending', created_at: new Date().toISOString(), meta: { by: myName }, pending: true, ...extra }; setMsgs(m => [...m, tmp]); return tmp.id; };
  const send = async (text, { note }) => {
    setErr('');
    if (note) { await D.addNote(th.shop_id, th.id, text, myName).catch(e => setErr(e.message)); return; }
    const tmp = optimistic(text, { reply_to: reply?.id });
    try { const r = await D.send(shop.slug, { thread: th.id, text, by: myName, replyTo: reply?.id || null }); setMsgs(m => m.map(x => x.id === tmp ? r.message : x)); setReply(null); }
    catch (e) { setMsgs(m => m.map(x => x.id === tmp ? { ...x, status: 'failed', meta: { ...x.meta, error: e.message } } : x)); setErr(e.message); }
  };
  const sendFile = async (file, caption = '') => {
    setErr('');
    try { const media = await D.uploadStaff(th.shop_id, th.id, file); const r = await D.send(shop.slug, { thread: th.id, text: caption, media, by: myName, replyTo: reply?.id || null }); setMsgs(m => m.some(x => x.id === r.message.id) ? m : [...m, r.message]); setReply(null); }
    catch (e) { setErr(e.message); }
  };
  const sendTpl = async () => {
    try { const params = tpl.params.split('|').map(s => s.trim()).filter(Boolean); const r = await D.send(shop.slug, { thread: th.id, template: { name: tpl.name.trim(), lang: tpl.lang || 'es', params }, by: myName }); setMsgs(m => [...m, r.message]); setTpl(null); }
    catch (e) { setErr(e.message); }
  };
  // Reaccionar solo donde el cliente lo ve: chat de la tienda con cuenta de Nexo. En WhatsApp e Instagram no le llegaría.
  const canReact = th.channel === 'web' && !!th.contact?.account && D.can(shop?.role, 2);
  const react = async (m, emoji) => {
    const set = v => setMsgs(ms => ms.map(x => x.id === m.id ? { ...x, reaction: v } : x));
    set(emoji); try { await D.react(m.id, emoji); } catch (e) { set(m.reaction || ''); setErr(e.message); }
  };
  const loadMore = async () => { const older = await D.messages(th.id, msgs[0]?.id); setMsgs(m => [...older, ...m]); setMore(older.length >= 80); };
  const who = threadName(th, 'Cliente');
  const banner = <>
    {err && <div className="nx-alert" role="alert">{err}<button onClick={() => setErr('')} aria-label="Cerrar"><X size={14} /></button></div>}
    {!windowOpen && <div className="nx-window">La ventana de 24 h está cerrada{th.channel === 'whatsapp' ? ': solo puedes enviar una plantilla aprobada por Meta.' : '. Meta no deja responder por aquí hasta que el cliente vuelva a escribir.'} {th.channel === 'whatsapp' && <button className="nx-link" onClick={() => setTpl({ name: '', lang: 'es', params: '' })}>Enviar plantilla</button>}</div>}
    {tpl && <div className="nx-tpl"><input placeholder="Nombre de la plantilla (ej. seguimiento_pedido)" value={tpl.name} onChange={e => setTpl({ ...tpl, name: e.target.value })} /><input placeholder="Idioma" value={tpl.lang} onChange={e => setTpl({ ...tpl, lang: e.target.value })} style={{ width: 70 }} /><input placeholder="Variables separadas por |" value={tpl.params} onChange={e => setTpl({ ...tpl, params: e.target.value })} /><button className="nx-btn" onClick={sendTpl} disabled={!tpl.name.trim()}>Enviar</button><button className="nx-ghost" onClick={() => setTpl(null)}>Cancelar</button></div>}
  </>;
  return (
    <>
      <section className="nx-conv">
        <ChatHeader onBack={onBack} title={who} avatar={<Avatar name={who} size={38} account={th.contact?.account} />} onInfo={() => setSide(s => !s)}
          subtitle={<><i className="nx-dot" style={{ background: CH[th.channel]?.color }} />{CH[th.channel]?.label}{th.channel !== 'web' && th.address ? ` · ${addressLabel(th)}` : ''}{multi && <> · {shop?.name} <span className="nx-chip">{shop?.code}</span></>}{WINDOW_CH.includes(th.channel) && windowOpen && <span className="nx-chip ok"><Clock size={10} /> {Math.floor(hoursLeft)} h para responder</span>}</>}>
          <select value={th.status} onChange={e => patch({ status: e.target.value })} aria-label="Estado" className="nx-mini" disabled={!D.can(shop?.role, 2)}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select value={th.assignee || ''} onChange={e => patch({ assignee: e.target.value || null })} aria-label="Asignar a" className="nx-mini" disabled={!D.can(shop?.role, 2)}><option value="">Sin asignar</option>{team.filter(u => u.role !== 'lector').map(u => <option key={u.user_id} value={u.user_id}>{u.user_id === me.id ? 'Yo' : u.name}</option>)}</select>
          <button className="nx-icon" onClick={() => patch({ pinned: !th.pinned })} aria-label={th.pinned ? 'Desfijar' : 'Fijar arriba'}>{th.pinned ? <PinOff size={18} /> : <Pin size={18} />}</button>
        </ChatHeader>
        <MessageList msgs={msgs} staff who={who} isMine={m => m.dir !== 'in'} onReply={setReply} onReact={canReact ? react : null} more={more} onMore={loadMore} />
        {!D.can(shop?.role, 2) ? <div className="nx-readonly">Tu nivel es <b>Solo lectura</b>: puedes ver este chat, pero no responder.</div> :
        <Composer allowNote quick={quick} onSend={send} onFile={windowOpen ? sendFile : null} disabled={!windowOpen && false} banner={banner} reply={reply} onCancelReply={() => setReply(null)}
          placeholder={windowOpen ? window.innerWidth < 480 ? 'Responder…' : `Responder por ${CH[th.channel]?.label}…` : 'Ventana cerrada: usa una plantilla o deja una nota'} />}
      </section>
      {side && <Side th={th} shop={shop} patch={patch} tasks={tasks} setTasks={setTasks} me={me} team={team} onClose={() => setSide(false)} extra={sideExtra} />}
    </>
  );
}

// ---------- Ficha del cliente + tareas del chat ----------
function Side({ th, shop, patch, tasks, setTasks, me, team, onClose, extra }) {
  const canEdit = D.can(shop?.role, 2); const [err, setErr] = useState('');
  const [tag, setTag] = useState('');
  const [task, setTask] = useState({ title: '', due: '' });
  const [name, setName] = useState(th.name);
  useEffect(() => setName(th.name), [th.id, th.name]);
  const addTag = () => { const t = tag.trim().toLowerCase().slice(0, 24); if (t && !(th.tags || []).includes(t)) patch({ tags: [...(th.tags || []), t].slice(0, 12) }); setTag(''); };
  const addTask = async () => {
    if (!task.title.trim()) return; setErr('');
    try {
      const t = await D.addTask({ shop_id: th.shop_id, thread_id: th.id, title: task.title.trim().slice(0, 200), due_at: task.due ? new Date(task.due).toISOString() : null, assignee: th.assignee || me.id });
      setTasks(ts => [t, ...ts.filter(x => x.id !== t.id)]); setTask({ title: '', due: '' });
    } catch (e) { setErr(e.message); }
  };
  const c = th.contact || {};
  return (
    <aside className="nx-side" aria-label="Datos del cliente">
      <div className="nx-side-h"><b>Datos del cliente</b><button className="nx-icon" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
      {extra?.(th)}
      <div className="nx-side-card center"><Avatar name={threadName(th)} size={64} account={c.account} />
        <input className="nx-name" value={name} onChange={e => setName(e.target.value)} onBlur={() => name !== th.name && patch({ name: name.slice(0, 80) })} aria-label="Nombre del cliente" disabled={!canEdit} />
        {c.account ? <span className="nx-chip ok" title="El correo es el de su cuenta de Nexo. Nombre y teléfono los escribió el cliente."><ShieldCheck size={11} /> Correo verificado</span> : th.channel === 'web' ? <span className="nx-chip warn">Datos sin verificar («dice ser»)</span> : null}
      </div>
      <div className="nx-side-card">
        {(th.channel === 'whatsapp' || th.channel === 'sms') && <div className="nx-kv"><Phone size={14} /> {addressLabel(th)}{hiddenPhone(th) && <small className="nx-sub">(WhatsApp no muestra su celular; puedes responderle igual)</small>}</div>}
        {c.phone && th.channel === 'web' && <div className="nx-kv"><Phone size={14} /> {c.phone} <small className="nx-sub">(lo escribió el cliente)</small></div>}
        {(th.channel === 'email' ? th.address : c.email) && <div className="nx-kv"><Mail size={14} /> {th.channel === 'email' ? th.address : c.email}</div>}
        <div className="nx-kv"><Store size={14} /> {shop?.name} · <b>{shop?.code}</b></div>
        {c.page && <div className="nx-kv small">Escribió desde: {c.page}</div>}
        {shop?.role === 'dueño' && <a className="nx-link" href={`./#/clientes`} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> Abrir el CRM en el panel</a>}
      </div>
      <div className="nx-side-card"><b className="nx-side-t"><Tag size={14} /> Etiquetas</b>
        <div className="nx-tags">{(th.tags || []).map(t => <span key={t} className="nx-chip">{t}{canEdit && <button onClick={() => patch({ tags: th.tags.filter(x => x !== t) })} aria-label={`Quitar ${t}`}><X size={10} /></button>}</span>)}</div>
        {canEdit && <div className="nx-inline"><input value={tag} onChange={e => setTag(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTag()} placeholder="vip, mayorista, reclamo…" /><button className="nx-ghost" onClick={addTag}>Agregar</button></div>}
      </div>
      <div className="nx-side-card"><b className="nx-side-t"><CheckCircle2 size={14} /> Tareas de este chat</b>
        {err && <div className="nx-alert" role="alert">{err}</div>}
        {tasks.map(t => <TaskRow key={t.id} t={t} setTasks={setTasks} team={team} me={me} role={shop?.role} />)}
        {D.can(shop?.role, 2) && <div className="nx-taskadd"><input value={task.title} onChange={e => setTask({ ...task, title: e.target.value })} placeholder="Ej. Llamar para confirmar el pago" onKeyDown={e => e.key === 'Enter' && addTask()} /><input type="datetime-local" value={task.due} onChange={e => setTask({ ...task, due: e.target.value })} aria-label="Fecha límite" /><button className="nx-btn" onClick={addTask}><Plus size={14} /> Tarea</button></div>}
      </div>
    </aside>
  );
}

function TaskRow({ t, setTasks, team, onOpen, shopCode, me, role }) {
  const canEdit = D.can(role, 2); const canDel = D.can(role, 3) || (canEdit && t.created_by === me?.id);
  const late = !t.done && t.due_at && new Date(t.due_at) < new Date();
  const toggle = async () => { const p = { done: !t.done, done_at: !t.done ? new Date().toISOString() : null }; setTasks(ts => ts.map(x => x.id === t.id ? { ...x, ...p } : x)); try { await D.setTask(t.id, p); } catch (e) { setTasks(ts => ts.map(x => x.id === t.id ? t : x)); alert('No se pudo guardar la tarea: ' + e.message); } };
  const del = async () => { if (!confirm('¿Borrar esta tarea?')) return; try { await D.delTask(t.id); setTasks(ts => ts.filter(x => x.id !== t.id)); } catch (e) { alert('No se pudo borrar la tarea: ' + e.message); } };
  const who = team?.find(u => u.user_id === t.assignee)?.name;
  return (
    <div className={`nx-task ${t.done ? 'done' : ''} ${late ? 'late' : ''}`}>
      <button className="nx-icon" onClick={toggle} disabled={!canEdit} aria-label={t.done ? 'Marcar pendiente' : 'Marcar hecha'}>{t.done ? <CheckCircle2 size={18} /> : <Circle size={18} />}</button>
      <span className="nx-task-b"><span>{t.title}</span><small>{t.due_at ? new Date(t.due_at).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : 'Sin fecha'}{late ? ' · atrasada' : ''}{who ? ` · ${who}` : ''}{shopCode ? ` · ${shopCode}` : ''}</small></span>
      {onOpen && t.thread_id && <button className="nx-link" onClick={() => onOpen(t.thread_id)}>Ver chat</button>}
      {canDel && <button className="nx-icon" onClick={del} aria-label="Borrar tarea"><Trash2 size={15} /></button>}
    </div>
  );
}

// ---------- Tareas (todas) ----------
export function Tasks({ me, shops, tasks, setTasks, teamOf, onOpen }) {
  const [f, setF] = useState('mias');
  const [n, setN] = useState({ title: '', due: '', shop: shops[0]?.id || '', who: me.id }); const [err, setErr] = useState('');
  const canAdd = D.can(shops.find(s => s.id === n.shop)?.role, 2); const mates = teamOf(n.shop).filter(u => u.role !== 'lector' && u.user_id !== me.id);
  const code = Object.fromEntries(shops.map(s => [s.id, s.code]));
  const by = k => tasks.filter(t => k === 'hechas' ? t.done : !t.done && (k === 'todas' || (k === 'mias' ? t.assignee === me.id || (!t.assignee && t.created_by === me.id) : t.due_at && new Date(t.due_at) < new Date())));
  const list = by(f);
  const add = async () => {
    if (!n.title.trim() || !n.shop) return; setErr('');
    const who = mates.some(u => u.user_id === n.who) ? n.who : me.id;
    try { const t = await D.addTask({ shop_id: n.shop, title: n.title.trim().slice(0, 200), due_at: n.due ? new Date(n.due).toISOString() : null, assignee: who }); setTasks(ts => [t, ...ts.filter(x => x.id !== t.id)]); setN({ ...n, title: '', due: '' }); if (who !== me.id && f === 'mias') setF('todas'); }
    catch (e) { setErr(e.message); }
  };
  return (
    <div className="nx-page">
      <h1>Tareas</h1><p className="nx-sub">Recordatorios del equipo, con fecha y responsable. Las que vienen de un chat te llevan a la conversación.</p>
      <div className="nx-filters">{[['mias', 'Mías'], ['todas', 'Todas'], ['atrasadas', 'Atrasadas'], ['hechas', 'Hechas']].map(([k, l]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}{k !== 'hechas' && by(k).length > 0 ? ` ${by(k).length}` : ''}</button>)}</div>
      {err && <div className="nx-alert" role="alert">{err}</div>}
      {canAdd && <div className="nx-taskadd wide"><input value={n.title} onChange={e => setN({ ...n, title: e.target.value })} placeholder="Nueva tarea" onKeyDown={e => e.key === 'Enter' && add()} /><input type="datetime-local" value={n.due} onChange={e => setN({ ...n, due: e.target.value })} aria-label="Fecha" />{mates.length > 0 && <select value={mates.some(u => u.user_id === n.who) ? n.who : me.id} onChange={e => setN({ ...n, who: e.target.value })} aria-label="Responsable"><option value={me.id}>Para mí</option>{mates.map(u => <option key={u.user_id} value={u.user_id}>{u.name || u.email}</option>)}</select>}{shops.length > 1 && <select value={n.shop} onChange={e => setN({ ...n, shop: e.target.value })} aria-label="Tienda">{shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}<button className="nx-btn" onClick={add}><Plus size={14} /> Agregar</button></div>}
      <div className="nx-card">{list.length ? list.map(t => <TaskRow key={t.id} t={t} setTasks={setTasks} team={teamOf(t.shop_id)} me={me} role={shops.find(s => s.id === t.shop_id)?.role} onOpen={onOpen} shopCode={shops.length > 1 ? code[t.shop_id] : ''} />) : <div className="nx-empty">Nada por aquí. 🎉</div>}</div>
    </div>
  );
}

// ---------- Equipo (invitaciones con enlace o QR) ----------
export function Team({ me, shops, reloadTeam }) {
  const [shopId, setShopId] = useState(shops[0]?.id);
  const shop = shops.find(s => s.id === shopId) || shops[0];
  const [data, setData] = useState({ members: [], invites: [] });
  const [inv, setInv] = useState({ role: 'agente', name: '' });
  const [link, setLink] = useState('');
  const [err, setErr] = useState('');
  const load = () => shop && D.team(shop.id).then(setData).catch(e => setErr(e.message));
  useEffect(() => { load(); setLink(''); }, [shop?.id]);
  if (!shop) return null;
  const canInvite = D.can(shop.role, 4);
  const canManage = u => u.role !== 'dueño' && u.user_id !== me.id && (shop.role === 'dueño' || (shop.role === 'admin' && D.RANK[u.role] < 4));
  const levels = shop.role === 'dueño' ? ['admin', 'supervisor', 'agente', 'lector'] : ['supervisor', 'agente', 'lector'];
  const setRole = async (u, role) => { setErr(''); try { await D.memberRole(shop.id, u.user_id, role); load(); reloadTeam?.(); } catch (e) { setErr(e.message); } };
  const create = async () => { setErr(''); try { const t = await D.inviteCreate(shop.id, inv.role, inv.name); setLink(`${base()}#/unirse?t=${t}`); setInv({ ...inv, name: '' }); load(); } catch (e) { setErr(e.message); } };
  const remove = async u => { if (!confirm(u.user_id === me.id ? '¿Salir de esta tienda?' : `¿Quitar a ${u.name} del equipo?`)) return; await D.memberRemove(shop.id, u.user_id).catch(e => setErr(e.message)); load(); reloadTeam?.(); };
  return (
    <div className="nx-page">
      <h1>Equipo y tienda</h1>
      {shops.length > 1 && <select value={shop.id} onChange={e => setShopId(e.target.value)} className="nx-mini">{shops.map(s => <option key={s.id} value={s.id}>{s.name} · {s.code}</option>)}</select>}
      {err && <div className="nx-alert">{err}</div>}
      <div className="nx-grid2">
        <div className="nx-card">
          <h3>Código de la tienda</h3>
          <div className="nx-code">{shop.code}</div>
          <p className="nx-sub">Con este código cualquier persona con cuenta Nexo encuentra tu tienda y te escribe. Imprime el QR en tu local, empaques o redes: al escanearlo abren el chat con <b>{shop.name}</b>.</p>
          <Qr text={storeChatLink(shop.code)} size={180} label={`QR para escribirle a ${shop.name}`} />
          <div className="nx-inline"><button className="nx-ghost" onClick={() => copy(storeChatLink(shop.code))}><Copy size={14} /> Copiar enlace</button></div>
        </div>
        <div className="nx-card">
          <h3>Personas</h3>
          {data.members.map(u => <div key={u.user_id} className="nx-member"><span className="nx-member-b"><b>{u.name}{u.user_id === me.id ? ' (tú)' : ''}</b><small>{u.email}{canManage(u) ? '' : ` · ${D.ROLE_LABEL[u.role] || u.role}`}</small></span>{canManage(u) && <select className="nx-mini" value={u.role} onChange={e => setRole(u, e.target.value)} aria-label={`Nivel de ${u.name}`}>{levels.map(l => <option key={l} value={l}>{D.ROLE_LABEL[l]}</option>)}</select>}{u.role !== 'dueño' && (canManage(u) || u.user_id === me.id) && <button className="nx-icon" onClick={() => remove(u)} aria-label="Quitar"><Trash2 size={15} /></button>}</div>)}
          {canInvite && <>
            <h3 style={{ marginTop: 18 }}><UserPlus size={16} /> Invitar</h3>
            <div className="nx-inline"><input placeholder="Nombre (opcional)" value={inv.name} onChange={e => setInv({ ...inv, name: e.target.value })} /><select value={inv.role} onChange={e => setInv({ ...inv, role: e.target.value })} aria-label="Nivel">{levels.map(l => <option key={l} value={l}>{D.ROLE_LABEL[l]}</option>)}</select><button className="nx-btn" onClick={create}>Crear invitación</button></div>
            <p className="nx-sub small">{D.ROLE_LABEL[inv.role]}: {D.ROLE_HELP[inv.role]}.</p>
            {link && <div className="nx-invite"><Qr text={link} size={150} label="QR de la invitación" /><div><p>Envíale este enlace o que escanee el QR. Sirve <b>una vez</b> y vence en 7 días.</p><code>{link.slice(0, 60)}…</code><button className="nx-ghost" onClick={() => copy(link)}><Copy size={14} /> Copiar</button></div></div>}
            {data.invites.length > 0 && <div className="nx-sub" style={{ marginTop: 10 }}>Invitaciones abiertas: {data.invites.map(i => <span key={i.id} className="nx-chip">{i.name || D.ROLE_LABEL[i.role]}<button onClick={async () => { await D.inviteRevoke(shop.id, i.id); load(); }} aria-label="Borrar invitación"><X size={10} /></button></span>)}</div>}
          </>}
        </div>
        <div className="nx-card nx-levels"><h3>Qué puede hacer cada nivel</h3>
          <table><thead><tr><th></th>{['admin', 'supervisor', 'agente', 'lector'].map(l => <th key={l}>{D.ROLE_LABEL[l]}</th>)}</tr></thead>
            <tbody>{[['Ver chats y tareas', 1], ['Responder, asignar y notas', 2], ['Crear y cerrar tareas', 2], ['Difusiones y respuestas rápidas', 3], ['Borrar tareas de otros', 3], ['Invitar, quitar y cambiar niveles', 4]].map(([t, n]) =>
              <tr key={t}><td>{t}</td>{[4, 3, 2, 1].map(r => <td key={r}>{r >= n ? '✓' : '—'}</td>)}</tr>)}</tbody></table>
          <p className="nx-sub small">El dueño puede todo y es el único que crea administradores. Borrar chats o mensajes no lo puede nadie del equipo: queda el historial completo.</p>
        </div>
      </div>
    </div>
  );
}

// ---------- Difusiones (envío masivo) ----------
export function Broadcast({ shops, picker }) {
  const admin = shops.filter(s => D.can(s.role, 3));
  const [f, setF] = useState({ shop: admin[0]?.id || '', channel: 'whatsapp', list: '', text: '', subject: '', tpl: '', lang: 'es', params: '' });
  const [res, setRes] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (!admin.length) return <div className="nx-page"><h1>Difusiones</h1><p className="nx-sub">Las difusiones las hacen el dueño, los administradores y los supervisores.</p></div>;
  // Una vez por persona, solo direcciones que sirven para el canal, y máximo 200 por envío.
  const mail = f.channel === 'email'; const lines = f.list.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => { const [address, ...n] = l.split(/[,;\t]/); return { address: address.trim(), name: n.join(' ').trim() }; });
  const good = lines.filter(x => mail ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.address) : !x.address.includes('@') && x.address.replace(/\D/g, '').length >= 7);
  const key = x => mail ? x.address.toLowerCase() : x.address.replace(/\D/g, '').slice(-10);
  const uniq = [...new Map([...good].reverse().map(x => [key(x), x])).values()].reverse(); const to = uniq.slice(0, 200);
  const notes = [lines.length - good.length > 0 && `${lines.length - good.length} sin ${mail ? 'un correo' : 'un celular'} válido`, good.length - uniq.length > 0 && `${good.length - uniq.length} ${good.length - uniq.length === 1 ? 'repetido' : 'repetidos'}`, uniq.length > 200 && `${uniq.length - 200} por encima del máximo de 200`].filter(Boolean);
  const go = async () => {
    setErr(''); setRes(null);
    if (!confirm(`¿Enviar a ${to.length} persona(s)? Esto no se puede deshacer.`)) return;
    setBusy(true);
    try { const shop = admin.find(s => s.id === f.shop); setRes(await D.broadcast(shop.slug, { channel: f.channel, to, text: f.text, subject: f.subject, ...(f.channel === 'whatsapp' ? { template: { name: f.tpl.trim(), lang: f.lang, params: f.params.split('|').map(s => s.trim()).filter(Boolean) } } : {}) })); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="nx-page">
      <h1><Megaphone size={22} /> Difusiones</h1>
      <p className="nx-sub">Un mensaje a muchas personas a la vez (máx. 200 por envío). Por WhatsApp, Meta solo permite <b>plantillas aprobadas</b> y cobra por conversación de marketing. Envía solo a quienes aceptaron recibir mensajes.</p>
      {err && <div className="nx-alert">{err}</div>}
      <div className="nx-card nx-form">
        {admin.length > 1 && <label>Tienda<select value={f.shop} onChange={e => setF({ ...f, shop: e.target.value })}>{admin.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
        <label>Canal<select value={f.channel} onChange={e => setF({ ...f, channel: e.target.value })}><option value="whatsapp">WhatsApp (plantilla)</option><option value="sms">SMS</option><option value="email">Correo</option></select></label>
        {picker && picker({ channel: f.channel, setList: list => setF(x => ({ ...x, list })) })}
        <label>Destinatarios (uno por línea: {f.channel === 'email' ? 'correo' : 'celular'}, nombre)<textarea rows={6} value={f.list} onChange={e => setF({ ...f, list: e.target.value })} placeholder={f.channel === 'email' ? 'ana@correo.com, Ana' : '3001234567, Ana Gómez'} /></label>
        {notes.length > 0 && <p className="nx-sub" role="status" style={{ margin: 0 }}>Se enviará a {to.length}. No se incluyen: {notes.join(' · ')}.</p>}
        {f.channel === 'whatsapp' ? <>
          <label>Plantilla aprobada<input value={f.tpl} onChange={e => setF({ ...f, tpl: e.target.value })} placeholder="ej. promo_navidad" /></label>
          <div className="nx-inline"><label>Idioma<input value={f.lang} onChange={e => setF({ ...f, lang: e.target.value })} style={{ width: 80 }} /></label><label style={{ flex: 1 }}>Variables (separadas por |, usa {'{{nombre}}'})<input value={f.params} onChange={e => setF({ ...f, params: e.target.value })} placeholder="{{nombre}} | 20%" /></label></div>
        </> : <>
          {f.channel === 'email' && <label>Asunto<input value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></label>}
          <label>Mensaje (usa {'{{nombre}}'})<textarea rows={4} value={f.text} onChange={e => setF({ ...f, text: e.target.value })} /></label>
        </>}
        <button className="nx-btn big" onClick={go} disabled={busy || !to.length || (f.channel === 'whatsapp' ? !f.tpl.trim() : !f.text.trim())}>{busy ? 'Enviando…' : `Enviar a ${to.length}`}</button>
        {res && <div className="nx-result">✅ Enviados: <b>{res.sent}</b> · Fallaron: <b>{res.failed}</b>{res.errors?.length > 0 && <ul>{res.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}</div>}
      </div>
    </div>
  );
}
