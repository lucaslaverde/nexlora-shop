// Inicio: lo que necesita atención hoy, en una mirada.
import React, { useEffect, useState } from 'react';
import { MessageCircle, Clock, CheckSquare, UserPlus, CalendarDays, ArrowRight, ShoppingBag, Zap, Smartphone, X, Plus, KanbanSquare, Circle } from 'lucide-react';
import * as D from './data.js';
import { useBiz, Avatar, Note, Empty, ago, CHANNEL, useInstall, toast } from './ui.jsx';
import { threadName } from '../nexo/who.js';

export default function Home() {
  const { me, shop, rank, ready, threads, tasks, setTasks, contacts, links, deals, stages } = useBiz();
  const [t, setT] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { let on = true; const load = () => D.today(shop.id).then(r => on && setT(r)).catch(e => on && setErr(e.message)); load(); const id = setInterval(load, 60000); return () => { on = false; clearInterval(id); }; }, [shop.id]);
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const first = (me.name || '').split(' ')[0];
  // Igual que el número de arriba: el último mensaje del chat es del cliente (nadie respondió después).
  const waitingList = threads.filter(th => th.status !== 'cerrado' && th.last_in_at && (!th.last_at || new Date(th.last_at) - new Date(th.last_in_at) < 1000)).sort((a, b) => a.last_in_at > b.last_in_at ? 1 : -1).slice(0, 6);
  const myTasks = tasks.filter(x => !x.done && (x.assignee === me.id || rank >= 3)).sort((a, b) => (a.due_at || '9') > (b.due_at || '9') ? 1 : -1).slice(0, 5);
  const nTasks = tasks.filter(x => !x.done && (x.assignee === me.id || rank >= 3)).length;
  const finish = async x => {
    const p = { done: true, done_at: new Date().toISOString() }; setTasks(ts => ts.map(y => y.id === x.id ? { ...y, ...p } : y));
    try { await D.setTask(x.id, p); toast('Tarea hecha'); } catch (e) { setTasks(ts => ts.map(y => y.id === x.id ? x : y)); setErr(e.message); }
  };
  const wa = t?.whatsapp; const pct = wa ? Math.min(100, Math.round((wa.used / wa.limit) * 100)) : 0;

  return (
    <div className="bz-scroll"><div className="bz-page">
      <div className="bz-head">
        <div><h1>{hello}{first ? `, ${first}` : ''}</h1><p>Esto es lo que pasa hoy en {shop.name}.</p></div>
        <div className="bz-head-act">
          {rank >= 3 && <a className="bz-btn ghost" href="#/publicar?nueva=1"><Plus size={16} />Publicación</a>}
          <a className="bz-btn" href="#/bandeja"><MessageCircle size={16} />Abrir bandeja</a>
        </div>
      </div>
      <InstallTip />
      {err && <Note>{err}</Note>}

      <div className="bz-grid k4" style={{ marginBottom: 16 }}>
        <a className={`bz-card bz-kpi ${t?.waiting ? 'alert' : 'good'}`} href="#/bandeja"><small><Clock size={14} />Esperando respuesta</small><b>{t ? t.waiting : '…'}</b><span>{t?.waiting ? 'clientes escribieron y nadie ha respondido' : 'todos tienen respuesta'}</span></a>
        <a className="bz-card bz-kpi" href="#/bandeja"><small><MessageCircle size={14} />Asignados a ti</small><b>{t ? t.mine : '…'}</b><span>chats abiertos a tu nombre</span></a>
        {t?.sales ? <a className="bz-card bz-kpi" href={rank >= 3 ? '#/estadisticas' : '#/inicio'}><small><ShoppingBag size={14} />Ventas de hoy</small><b>{D.moneyShort(t.sales.total)}</b><span>{t.sales.orders} {t.sales.orders === 1 ? 'pedido' : 'pedidos'}</span></a>
          : <a className="bz-card bz-kpi" href="#/tareas"><small><CheckSquare size={14} />Tareas para hoy</small><b>{t ? t.tasksDue : '…'}</b><span>vencen en las próximas 24 h</span></a>}
        <a className="bz-card bz-kpi" href="#/contactos"><small><UserPlus size={14} />Contactos nuevos</small><b>{t ? t.newContacts : '…'}</b><span>hoy · {contacts.length} en total</span></a>
      </div>

      <div className="bz-grid main-side">
        <div className="bz-grid">
          <div className="bz-card flush">
            <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><Clock size={16} />Por responder</span><a className="bz-link" href="#/bandeja">Ver todo <ArrowRight size={14} /></a></h3></div>
            {waitingList.length ? <div className="bz-rows">{waitingList.map(th => (
              <a key={th.id} className="bz-row" href={`#/bandeja/${th.id}`}>
                <Avatar name={threadName(th)} size={38} />
                <span className="bz-row-b"><b>{threadName(th)}</b><small>{th.last_preview || '…'}</small></span>
                <span className="bz-row-r"><span className="bz-chip" style={{ background: 'transparent', color: CHANNEL[th.channel]?.color, padding: 0 }}>{CHANNEL[th.channel]?.label}</span><span style={Date.now() - new Date(th.last_in_at) > 36e5 ? { color: 'var(--bz-red)', fontWeight: 600 } : undefined}>{ago(th.last_in_at)}</span></span>
              </a>))}</div>
              : !ready ? <p className="bz-help" style={{ padding: '2px 16px 16px' }}>Cargando…</p> : <Empty icon={MessageCircle} title="Bandeja al día">Cuando un cliente escriba por cualquier canal, aparece aquí.</Empty>}
          </div>
          <div className="bz-card flush">
            <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><CheckSquare size={16} />Tareas</span><a className="bz-link" href="#/tareas">{rank >= 3 ? 'Del equipo' : 'Tuyas'}{myTasks.length ? ` · ${nTasks} ${nTasks === 1 ? 'pendiente' : 'pendientes'}` : ''} <ArrowRight size={14} /></a></h3></div>
            {myTasks.length ? <div className="bz-rows">{myTasks.map(x => {
              const late = x.due_at && new Date(x.due_at) < new Date();
              return <div key={x.id} className="bz-row" style={{ cursor: 'default' }}><button className="bz-iconbtn" style={{ margin: '-6px -6px -6px -8px', color: late ? 'var(--bz-red)' : undefined }} disabled={rank < 2} onClick={() => finish(x)} aria-label={`Marcar hecha: ${x.title}`} title="Marcar hecha"><Circle size={18} /></button>
                <a className="bz-row-b" style={{ color: 'inherit', textDecoration: 'none' }} href={x.thread_id ? `#/bandeja/${x.thread_id}` : '#/tareas'}><b>{x.title}</b><small>{x.due_at ? (late ? 'Venció ' : 'Vence ') + new Date(x.due_at).toLocaleString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Sin fecha'}</small></a></div>;
            })}</div> : <p className="bz-help" style={{ padding: '2px 16px 16px', margin: 0 }}>Sin tareas pendientes. Créalas en Tareas, en un chat o en la ficha de un contacto.</p>}
          </div>
        </div>

        <div className="bz-grid">
          {wa && <div className="bz-card">
            <h3><span className="t"><Zap size={16} />WhatsApp este mes</span>{wa.replyOnly && <span className="bz-chip mint">Solo responder · gratis</span>}</h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 8 }}><b style={{ font: "700 26px 'Space Grotesk', Inter", fontVariantNumeric: 'tabular-nums' }}>{wa.used.toLocaleString('es-CO')}</b><span className="bz-help">de {wa.limit.toLocaleString('es-CO')} respuestas gratis</span></div>
            <div className={`bz-meter ${pct >= 100 ? 'full' : pct >= 80 ? 'warn' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={wa.limit} aria-valuenow={wa.used} aria-label="Cupo gratis de WhatsApp"><i style={{ width: `${pct}%` }} /></div>
            <p className="bz-help" style={{ marginTop: 8 }}>{pct >= 100 ? 'Llegaste al tope: Nexo pausó las respuestas para que Meta no cobre. Se reanudan el día 1.' : wa.replyOnly ? 'Responder dentro de las 24 h del mensaje del cliente no cuesta. Nexo se detiene antes del tope.' : 'Las plantillas y difusiones por WhatsApp tienen costo en Meta.'}</p>
          </div>}
          <div className="bz-card flush">
            <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><CalendarDays size={16} />Próximas publicaciones</span><a className="bz-link" href="#/publicar">Calendario <ArrowRight size={14} /></a></h3></div>
            {t?.nextPosts?.length ? <div className="bz-rows">{t.nextPosts.map(p => (
              <a key={p.id} className="bz-row" href={`#/publicar?ver=${p.id}`}><CalendarDays size={18} style={{ color: p.status === 'fallida' ? 'var(--bz-red)' : 'var(--bz-violet)' }} />
                <span className="bz-row-b"><b>{p.body || 'Solo foto'}</b><small>{p.status === 'fallida' ? 'No se pudo publicar · ' : ''}{new Date(p.at).toLocaleString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></span></a>))}</div>
              : <Empty icon={CalendarDays} title="Nada programado">{rank >= 3 ? 'Programa tus publicaciones de la semana en un solo rato.' : 'Aquí verás lo que el equipo va a publicar.'}</Empty>}
          </div>
          <FollowUps deals={deals} stages={stages} contacts={contacts} me={me} rank={rank} />
          <RecentContacts contacts={contacts} links={links} />
        </div>
      </div>
    </div></div>
  );
}

// Ventas por seguir: oportunidades abiertas con el cierre vencido o quietas hace más de 7 días.
function FollowUps({ deals, stages, contacts, me, rank }) {
  const done = id => { const s = stages.find(x => x.id === id); return s?.won || s?.lost; };
  const now = Date.now();
  const list = deals.filter(d => !done(d.stage) && (rank >= 3 || d.owner === me.id || d.created_by === me.id)).map(d => {
    const late = d.close_on && new Date(d.close_on + 'T23:59') < now;
    const idle = d.updated_at ? Math.floor((now - new Date(d.updated_at)) / 864e5) : 0;
    return { d, late, idle, why: late ? 'Cierre vencido' : idle >= 7 ? `Sin moverse hace ${idle} días` : '' };
  }).filter(x => x.why).sort((a, b) => (b.late - a.late) || (b.idle - a.idle)).slice(0, 4);
  if (!list.length) return null;
  const who = id => contacts.find(c => c.id === id)?.name;
  return (
    <div className="bz-card flush">
      <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><KanbanSquare size={16} />Ventas por seguir</span><a className="bz-link" href="#/ventas">Ventas <ArrowRight size={14} /></a></h3></div>
      <div className="bz-rows">{list.map(({ d, late, why }) => (
        <a key={d.id} className="bz-row" href={d.contact_id && who(d.contact_id) ? `#/contactos/${d.contact_id}` : '#/ventas'}><KanbanSquare size={18} style={{ color: late ? 'var(--bz-red)' : 'var(--bz-amber)' }} />
          <span className="bz-row-b"><b>{d.title}</b><small>{why} · {D.money(d.value)}{who(d.contact_id) ? ` · ${who(d.contact_id)}` : ''}</small></span></a>))}</div>
    </div>
  );
}

function RecentContacts({ contacts }) {
  const list = contacts.slice(0, 5);
  if (!list.length) return null;
  return (
    <div className="bz-card flush">
      <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><UserPlus size={16} />Contactos recientes</span><a className="bz-link" href="#/contactos">Todos <ArrowRight size={14} /></a></h3></div>
      <div className="bz-rows">{list.map(c => <a key={c.id} className="bz-row" href={`#/contactos/${c.id}`}><Avatar name={c.name} size={34} /><span className="bz-row-b"><b>{c.name || 'Sin nombre'}</b><small>{CHANNEL[c.source]?.label || c.source || 'Contacto'} · {ago(c.last_at)}</small></span></a>)}</div>
    </div>
  );
}

function InstallTip() {
  const { installed, canPrompt, ios, install } = useInstall();
  const [hide, setHide] = useState(() => { try { return localStorage.getItem('bz-install-hide') === '1'; } catch { return false; } });
  if (installed || hide || (!canPrompt && !ios)) return null;
  const close = () => { setHide(true); try { localStorage.setItem('bz-install-hide', '1'); } catch { /* */ } };
  return (
    <div className="bz-card" style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16, background: 'linear-gradient(120deg, #efedff, #e3f8f0)', borderColor: '#dcd8ff' }}>
      <Smartphone size={22} style={{ color: 'var(--bz-violet)', flex: 'none' }} />
      <div style={{ flex: 1, fontSize: 14 }}><b>Instala Nexlora Business</b><div className="bz-help">{ios ? 'En Safari toca Compartir y luego «Agregar a inicio».' : 'Ábrela como una app, con su propio ícono.'}</div></div>
      {canPrompt && <button className="bz-btn sm" onClick={install}>Instalar</button>}
      <button className="bz-iconbtn" onClick={close} aria-label="Ahora no"><X size={16} /></button>
    </div>
  );
}
