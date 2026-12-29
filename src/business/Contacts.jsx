// Contactos: una persona por ficha, con todos sus chats, pedidos, oportunidades y notas.
import React, { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Users, ArrowLeft, ShieldCheck, MessageCircle, ShoppingBag, StickyNote, Trash2, GitMerge, BellRing, CheckSquare, Phone, Mail, Tag, Download, KanbanSquare, X, Check } from 'lucide-react';
import * as D from './data.js';
import { useBiz, Avatar, Sheet, Note, Empty, Err, toast, ago, CHANNEL, go } from './ui.jsx';

export default function Contacts({ id, q }) {
  const { contacts, setContacts, rank, shop, stages, me, ready } = useBiz();
  const preset = rank >= 2 ? q?.get('nuevo') : null; // viene del buscador: «Nuevo contacto …»
  const [qtext, setQ] = useState(''); const [stage, setStage] = useState(''); const [tag, setTag] = useState(''); const [adding, setAdding] = useState(false);
  const [own, setOwn] = useState(''); const [max, setMax] = useState(200);
  useEffect(() => setMax(200), [qtext, stage, tag, own]);
  const nMine = contacts.filter(c => c.owner === me.id).length; const nFree = contacts.filter(c => !c.owner).length;
  const tags = useMemo(() => [...new Set(contacts.flatMap(c => c.tags || []))].sort().slice(0, 30), [contacts]);
  const list = useMemo(() => {
    const t = D.norm(qtext.trim()); const digits = t.replace(/\D/g, '');
    return contacts.filter(c => (!stage || c.stage === stage) && (!own || (own === 'mios' ? c.owner === me.id : !c.owner)) && (!tag || c.tags?.includes(tag))
      && (!t || D.norm(`${c.name} ${(c.emails || []).join(' ')} ${(c.claimed?.emails || []).join(' ')} ${(c.tags || []).join(' ')} ${c.city}`).includes(t) || (digits.length >= 3 && [...(c.phones || []), ...(c.claimed?.phones || [])].some(p => p.includes(digits)))));
  }, [contacts, qtext, stage, tag, own, me.id]);
  const exportCsv = () => {
    const rows = [['Nombre', 'Celulares', 'Correos', 'Etiquetas', 'Etapa', 'Ciudad', 'Origen', 'Último contacto'], ...list.map(c => [c.name, c.phones.join(' '), c.emails.join(' '), c.tags.join(' '), stages.find(s => s.id === c.stage)?.name || c.stage, c.city, CHANNEL[c.source]?.label || c.source, c.last_at?.slice(0, 10)])];
    D.downloadCsv(`contactos-${shop.slug}.csv`, rows);
  };
  const open = id && contacts.find(c => c.id === id);
  return (
    <div className={`bz-split ${id ? 'has-open' : ''}`}>
      <section className="bz-split-list">
        <div className="bz-split-top">
          <h1>Contactos <span className="bz-chips">{rank >= 3 && <button className="bz-iconbtn" onClick={exportCsv} title="Descargar CSV" aria-label="Descargar CSV"><Download size={17} /></button>}{rank >= 2 && <button className="bz-btn sm" onClick={() => setAdding(true)}><Plus size={15} />Nuevo</button>}</span></h1>
          <div className="bz-search"><Search size={16} /><input value={qtext} onChange={e => setQ(e.target.value)} placeholder="Nombre, celular, correo o etiqueta" aria-label="Buscar contactos" /></div>
          <div className="bz-chips scroll">
            <button className={`bz-chipbtn ${!stage && !own ? 'on' : ''}`} onClick={() => { setStage(''); setOwn(''); }}>Todos · {contacts.length}</button>
            {nFree < contacts.length && [['mios', 'Míos', nMine], ['libres', 'Sin responsable', nFree]].map(([k, l, n]) => n > 0 && <button key={k} className={`bz-chipbtn ${own === k ? 'on' : ''}`} onClick={() => setOwn(own === k ? '' : k)}>{l} · {n}</button>)}
            {stages.map(s => { const n = contacts.filter(c => c.stage === s.id).length; return n && n < contacts.length ? <button key={s.id} className={`bz-chipbtn ${stage === s.id ? 'on' : ''}`} onClick={() => setStage(stage === s.id ? '' : s.id)}>{s.name} · {n}</button> : null; })}
            {tags.map(t => <button key={t} className={`bz-chipbtn ${tag === t ? 'on' : ''}`} onClick={() => setTag(tag === t ? '' : t)}><Tag size={11} /> {t}</button>)}
          </div>
        </div>
        <div className="bz-scroll">
          {!ready && !contacts.length ? <p className="bz-help" style={{ padding: 16 }}>Cargando contactos…</p> : list.length === 0 ? <Empty icon={Users} title={contacts.length ? 'Nadie coincide' : 'Aún no hay contactos'} action={contacts.length > 0 && <button className="bz-btn ghost sm" onClick={() => { setQ(''); setStage(''); setTag(''); setOwn(''); }}>Quitar filtros</button>}>{contacts.length ? 'Prueba con otra búsqueda o quita los filtros.' : 'Cada persona que escribe por cualquier canal se vuelve un contacto aquí, sola. También puedes agregarla con «Nuevo».'}</Empty>
            : <div className="bz-rows">{list.slice(0, max).map(c => (
              <a key={c.id} className={`bz-row ${c.id === id ? 'on' : ''}`} href={`#/contactos/${c.id}`}>
                <Avatar name={c.name} size={38} />
                <span className="bz-row-b"><b>{c.name || 'Sin nombre'}</b><small>{D.phoneOut(c.phones[0]) || c.emails[0] || ((c.claimed?.phones?.[0] || c.claimed?.emails?.[0]) ? `${D.phoneOut(c.claimed?.phones?.[0]) || c.claimed.emails[0]} · sin confirmar` : CHANNEL[c.source]?.label || '—')}</small></span>
                <span className="bz-row-r" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}><span>{ago(c.last_at)}</span>{c.stage !== 'nuevo' && <span className="bz-chip violet">{stages.find(s => s.id === c.stage)?.name || c.stage}</span>}</span>
              </a>))}
              {list.length > max && <button className="bz-btn ghost sm" style={{ margin: 14, justifySelf: 'center' }} onClick={() => setMax(max + 200)}>Mostrar más ({list.length - max})</button>}</div>}
        </div>
      </section>
      <section className="bz-split-detail">
        {open ? <Detail key={open.id} c={open} />
          : id && !ready ? <p className="bz-help" style={{ padding: 24 }}>Cargando…</p>
          : id ? <div className="bz-scroll"><Empty icon={Users} title="Este contacto ya no está">Puede que lo hayan unido con otro o borrado.</Empty></div>
          : <div className="bz-scroll" style={{ display: 'grid', placeItems: 'center' }}><Empty icon={Users} title="Elige un contacto">Verás todo lo de esa persona: chats de todos los canales, pedidos, oportunidades y notas.</Empty></div>}
      </section>
      {(adding || preset != null) && <NewContact preset={preset || ''} onClose={() => { setAdding(false); if (preset != null) go('/contactos'); }} onDone={c => { setContacts(cs => [c, ...cs.filter(x => x.id !== c.id)]); setAdding(false); go(`/contactos/${c.id}`); }} />}
    </div>
  );
}

function NewContact({ onClose, onDone, preset = '' }) {
  const { shop, contacts } = useBiz();
  const [f, setF] = useState(() => { const tel = /^[\d\s+()-]{7,}$/.test(preset), mail = preset.includes('@'); return { name: tel || mail ? '' : preset, phone: tel ? preset : '', email: mail ? preset : '', city: '' }; }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  // Aviso antes de repetir a alguien que ya está (por celular o correo, confirmado o no).
  const twin = useMemo(() => {
    const p = D.tail(f.phone), m = f.email.trim().toLowerCase();
    return contacts.find(c => (p.length >= 7 && [...(c.phones || []), ...(c.claimed?.phones || [])].some(x => D.tail(x) === p)) || (m.includes('@') && [...(c.emails || []), ...(c.claimed?.emails || [])].some(x => String(x).toLowerCase() === m)));
  }, [contacts, f.phone, f.email]);
  const save = async e => {
    e?.preventDefault(); setErr(''); if (busy) return;
    if (!f.name.trim()) return setErr('Escribe el nombre.');
    setBusy(true);
    try { onDone(await D.addContact({ shop_id: shop.id, name: f.name.trim().slice(0, 80), phones: f.phone ? [f.phone] : [], emails: f.email ? [f.email] : [], city: f.city.trim().slice(0, 60), source: 'manual' })); toast('Contacto creado'); }
    catch (e2) { setErr(e2.message); setBusy(false); }
  };
  return (
    <Sheet title="Nuevo contacto" onClose={onClose} dirty={!busy && Object.values(f).some(v => v.trim())} footer={<><button className="bz-btn ghost" onClick={onClose}>Cancelar</button><button className="bz-btn" onClick={save} disabled={busy}>{busy ? 'Guardando…' : 'Crear contacto'}</button></>}>
      <form className="bz-form" onSubmit={save}>
        <label className="bz-field">Nombre<input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={80} required /></label>
        <div className="bz-form-row">
          <label className="bz-field">Celular<input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} inputMode="tel" placeholder="300 123 4567" /></label>
          <label className="bz-field">Correo<input type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
        </div>
        <label className="bz-field">Ciudad<input value={f.city} onChange={e => setF({ ...f, city: e.target.value })} maxLength={60} /></label>
        {twin && <Note kind="info">Ya existe <b>{twin.name || 'un contacto'}</b> con ese dato. <a className="bz-link" href={`#/contactos/${twin.id}`} onClick={onClose}>Ver su ficha</a></Note>}
        <p className="bz-help">Si esta persona escribe luego por WhatsApp desde ese celular, su chat se une solo a este contacto.</p>
        <Err msg={err} />
        <button hidden />
      </form>
    </Sheet>
  );
}

function Detail({ c }) {
  const { rank, shop, team, threads, deals, setDeals, setContacts, stages, me, tasks, setTasks, contacts } = useBiz();
  const allTags = useMemo(() => [...new Set(contacts.flatMap(x => x.tags || []))].sort(), [contacts]);
  const [chats, setChats] = useState(null); const [orders, setOrders] = useState(null); const [notes, setNotes] = useState(null); const [dups, setDups] = useState([]);
  const [err, setErr] = useState(''); const [note, setNote] = useState(''); const [tagIn, setTagIn] = useState(''); const [edit, setEdit] = useState(false); const [dealNew, setDealNew] = useState(null);
  useEffect(() => {
    D.contactThreads(c.id).then(setChats).catch(e => setErr(e.message));
    if (rank >= 2) { D.contactOrders(c.id).then(setOrders).catch(() => setOrders([])); D.duplicates(c.id).then(setDups).catch(() => {}); } else setOrders([]);
    D.contactNotes(c.id).then(setNotes).catch(() => setNotes([]));
  }, [c.id, c.phones?.join(), c.emails?.join()]);
  const save = async patch => { setErr(''); try { const r = await D.saveContact(c.id, patch); setContacts(cs => cs.map(x => x.id === c.id ? { ...x, ...r } : x)); return r; } catch (e) { setErr(e.message); } };
  // Seguimiento: una tarea con fecha, unida al chat más reciente si lo hay.
  const chatIds = new Set((chats || []).map(t => t.id));
  const pend = tasks.filter(t => !t.done && chatIds.has(t.thread_id));
  const remind = async days => {
    const at = new Date(); at.setDate(at.getDate() + days); at.setHours(9, 0, 0, 0); setErr('');
    try {
      const t = await D.addTask({ shop_id: shop.id, thread_id: chats?.[0]?.id || null, title: `Escribirle a ${c.name || 'este contacto'}`.slice(0, 200), due_at: at.toISOString(), assignee: me.id });
      setTasks(ts => [t, ...ts.filter(x => x.id !== t.id)]); toast('Recordatorio para el ' + at.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short' }));
    } catch (e) { setErr(e.message); }
  };
  const addTag = () => { const t = tagIn.trim().toLowerCase().slice(0, 30); setTagIn(''); if (t && !c.tags.includes(t)) save({ tags: [...c.tags, t] }); };
  const addNote = async () => { const b = note.trim(); if (!b) return; setErr(''); try { const n = await D.addContactNote({ shop_id: shop.id, contact_id: c.id, body: b.slice(0, 4000) }); setNotes(ns => [n, ...(ns || [])]); setNote(''); } catch (e) { setErr(e.message); } };
  const merge = async other => {
    if (!confirm(`¿Unir «${other.name}» con «${c.name}»? Sus chats, notas y oportunidades pasan a este contacto. No se puede deshacer desde aquí.`)) return;
    try { await D.merge(c.id, other.id); setContacts(cs => cs.filter(x => x.id !== other.id)); setDups(ds => ds.filter(x => x.id !== other.id)); const fresh = await D.contact(c.id); setContacts(cs => cs.map(x => x.id === c.id ? fresh : x)); toast('Contactos unidos'); }
    catch (e) { setErr(e.message); }
  };
  const confirmData = async (kind, v) => { try { await D.confirmData(c.id, kind, v); const fresh = await D.contact(c.id); setContacts(cs => cs.map(x => x.id === c.id ? fresh : x)); toast('Dato confirmado'); } catch (e) { setErr(e.message); } };
  const remove = async () => { if (!confirm(`¿Borrar el contacto «${c.name}»? Sus chats siguen en la bandeja; se borran sus notas y oportunidades.`)) return; try { await D.delContact(c.id); setContacts(cs => cs.filter(x => x.id !== c.id)); go('/contactos'); toast('Contacto borrado'); } catch (e) { setErr(e.message); } };
  const myDeals = deals.filter(d => d.contact_id === c.id);
  const verified = new Set(c.verified || []);
  const vTel = p => verified.has('tel:' + p); const vMail = m => verified.has('mail:' + m);
  const claimedP = (c.claimed?.phones || []).filter(p => !c.phones.includes(p)); const claimedE = (c.claimed?.emails || []).filter(m => !c.emails.includes(m));
  const spent = (orders || []).reduce((n, o) => n + (Number(o.total) || 0), 0);
  const ownerName = id => team.find(m => m.user_id === id)?.name || (id === me.id ? 'Tú' : '');
  const timeline = useMemo(() => [
    ...(notes || []).map(n => ({ at: n.created_at, k: 'note', n })),
    ...(orders || []).map(o => ({ at: o.createdAt, k: 'order', o })),
    ...myDeals.map(d => ({ at: d.created_at, k: 'deal', d })),
    ...(chats || []).map(t => ({ at: t.last_at, k: 'chat', t })),
  ].sort((a, b) => (b.at || '') > (a.at || '') ? 1 : -1), [notes, orders, myDeals, chats]);

  return (
    <div className="bz-scroll"><div className="bz-page" style={{ maxWidth: 980 }}>
      <a className="bz-link" href="#/contactos" style={{ marginBottom: 12 }}><ArrowLeft size={15} />Contactos</a>
      <div className="bz-prof" style={{ marginBottom: 18 }}>
        <Avatar name={c.name} size={64} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <h2>{c.name || 'Sin nombre'}</h2>
          <div className="bz-chips" style={{ marginTop: 6 }}>
            <span className="bz-chip">{CHANNEL[c.source]?.label || c.source || 'Contacto'}</span>
            <span className="bz-help">desde {new Date(c.created_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            {orders?.length > 0 && <span className="bz-chip mint">{orders.length} {orders.length === 1 ? 'pedido' : 'pedidos'} · {D.money(spent)}</span>}
          </div>
        </div>
        <div className="bz-head-act">
          {c.phones[0] && <a className="bz-btn ghost sm" href={D.waLink(c.phones[0])} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} />WhatsApp</a>}
          {c.phones[0] && <a className="bz-btn ghost sm" href={`tel:${c.phones[0].replace(/[^\d+]/g, '')}`}><Phone size={14} />Llamar</a>}
          {c.emails[0] && <a className="bz-btn ghost sm" href={`mailto:${encodeURIComponent(c.emails[0]).replace(/%40/g, '@')}`}><Mail size={14} />Correo</a>}
          {chats?.[0] && <a className="bz-btn sm" href={`#/bandeja/${chats[0].id}`}><MessageCircle size={14} />Abrir chat</a>}
        </div>
      </div>
      <Err msg={err} onClose={() => setErr('')} />

      {rank >= 2 && dups.length > 0 && <div style={{ marginBottom: 14 }}><Note kind="info">
        <b>¿Es la misma persona?</b> Encontramos {dups.length === 1 ? 'otro contacto parecido' : `${dups.length} contactos parecidos`}:
        <div className="bz-rows" style={{ marginTop: 8, background: '#fff', borderRadius: 10 }}>{dups.map(o => (
          <div key={o.id} className="bz-row" style={{ cursor: 'default' }}><Avatar name={o.name} size={30} /><span className="bz-row-b"><b>{o.name}</b><small>{o.why} · {CHANNEL[o.source]?.label || o.source}</small></span>
            <a className="bz-btn ghost sm" href={`#/contactos/${o.id}`}>Ver</a>{rank >= 3 && <button className="bz-btn sm" onClick={() => merge(o)}><GitMerge size={14} />Unir aquí</button>}</div>))}</div>
        {rank < 3 && <small>Un supervisor puede unirlos.</small>}
      </Note></div>}

      <div className="bz-grid main-side">
        <div className="bz-grid">
          <div className="bz-card">
            <h3><span className="t">Datos</span>{rank >= 2 && <button className="bz-link" onClick={() => setEdit(true)}>Editar</button>}</h3>
            <dl className="bz-kv">
              <dt>Celular</dt><dd>{c.phones.length ? c.phones.map(p => <span key={p} className="bz-chip" title={vTel(p) ? 'Verificado por el canal' : 'Lo anotó el equipo'}>{vTel(p) && <ShieldCheck size={11} />}{D.phoneOut(p)}</span>) : <span className="bz-help">—</span>}</dd>
              <dt>Correo</dt><dd>{c.emails.length ? c.emails.map(m => <span key={m} className="bz-chip" title={vMail(m) ? 'Verificado (cuenta de Nexo)' : 'Lo anotó el equipo'}>{vMail(m) && <ShieldCheck size={11} />}{m}</span>) : <span className="bz-help">—</span>}</dd>
              {(claimedP.length > 0 || claimedE.length > 0) && <><dt>Dice ser</dt><dd style={{ display: 'grid', gap: 6 }}>
                {claimedP.map(p => <span key={p} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><span className="bz-chip amber">{D.phoneOut(p)}</span>{rank >= 3 && <button className="bz-link" onClick={() => confirmData('phone', p)}><Check size={13} />Confirmar</button>}</span>)}
                {claimedE.map(m => <span key={m} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><span className="bz-chip amber">{m}</span>{rank >= 3 && <button className="bz-link" onClick={() => confirmData('email', m)}><Check size={13} />Confirmar</button>}</span>)}
                <small className="bz-help">La persona escribió estos datos y nadie los ha comprobado. {rank >= 3 ? 'Confírmalos solo después de verificarlos (por ejemplo, llamando).' : 'Un supervisor puede confirmarlos.'}</small></dd></>}
              <dt>Ciudad</dt><dd>{c.city || <span className="bz-help">—</span>}</dd>
              <dt>Etapa</dt><dd>{rank >= 2 ? <select className="bz-input" style={{ width: 'auto', padding: '5px 8px' }} value={c.stage} onChange={e => save({ stage: e.target.value })} aria-label="Etapa">{stages.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}{!stages.some(s => s.id === c.stage) && <option value={c.stage}>{c.stage}</option>}</select> : stages.find(s => s.id === c.stage)?.name || c.stage}</dd>
              <dt>Responsable</dt><dd>{rank >= 2 ? <select className="bz-input" style={{ width: 'auto', padding: '5px 8px' }} value={c.owner || ''} onChange={e => save({ owner: e.target.value || null })} aria-label="Responsable"><option value="">Sin asignar</option>{team.map(m => <option key={m.user_id} value={m.user_id}>{m.name || m.email}</option>)}</select> : ownerName(c.owner) || 'Sin asignar'}</dd>
              <dt>Etiquetas</dt><dd>{c.tags.map(t => <span key={t} className="bz-chip violet">{t}{rank >= 2 && <button onClick={() => save({ tags: c.tags.filter(x => x !== t) })} aria-label={`Quitar ${t}`} style={{ border: 0, background: 'none', padding: 0, color: 'inherit', cursor: 'pointer', display: 'inline-flex' }}><X size={11} /></button>}</span>)}
                {rank >= 2 && <input className="bz-input" style={{ width: 130, padding: '4px 8px', fontSize: 13 }} value={tagIn} onChange={e => setTagIn(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} onBlur={addTag} placeholder="+ etiqueta" aria-label="Nueva etiqueta" list="bz-tags" />}<datalist id="bz-tags">{allTags.filter(t => !c.tags.includes(t)).map(t => <option key={t} value={t} />)}</datalist></dd>
            </dl>
          </div>

          <div className="bz-card">
            <h3><span className="t"><StickyNote size={16} />Notas e historial</span></h3>
            {rank >= 2 && <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
              <textarea className="bz-input" rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Escribe una nota interna (solo la ve el equipo)" aria-label="Nota interna" onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addNote(); }} />
              <div><button className="bz-btn sm" onClick={addNote} disabled={!note.trim()}>Guardar nota</button></div>
            </div>}
            {timeline.length === 0 ? <p className="bz-help">Aún no hay historial.</p> : <div className="bz-time">{timeline.slice(0, 60).map((x, i) => <TimeItem key={i} x={x} rank={rank} me={me} onDelNote={async id => { if (!confirm('¿Borrar esta nota? No se puede recuperar.')) return; try { await D.delContactNote(id); setNotes(ns => ns.filter(n => n.id !== id)); } catch (e) { setErr(e.message); } }} stages={stages} />)}</div>}
          </div>
        </div>

        <div className="bz-grid">
          <div className="bz-card flush">
            <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><MessageCircle size={16} />Chats</span><span className="bz-help">{chats?.length || 0}</span></h3></div>
            {chats === null ? <p className="bz-help" style={{ padding: '0 16px 16px' }}>Cargando…</p> : chats.length ? <div className="bz-rows">{chats.map(t => {
              const live = threads.find(x => x.id === t.id) || t;
              return <a key={t.id} className="bz-row" href={`#/bandeja/${t.id}`}><i className="nx-dot" style={{ background: CHANNEL[t.channel]?.color, width: 10, height: 10, borderRadius: 5, flex: 'none' }} /><span className="bz-row-b"><b>{CHANNEL[t.channel]?.label}</b><small>{live.last_preview || '…'}</small></span><span className="bz-row-r">{live.unread > 0 && <span className="bz-chip red">{live.unread}</span>}{ago(live.last_at)}</span></a>;
            })}</div> : <p className="bz-help" style={{ padding: '0 16px 16px' }}>Sin chats. Se unirán solos cuando escriba desde un dato verificado.</p>}
          </div>
          <div className="bz-card flush">
            <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><KanbanSquare size={16} />Oportunidades</span>{rank >= 2 && <button className="bz-link" onClick={() => setDealNew({})}><Plus size={14} />Nueva</button>}</h3></div>
            {myDeals.length ? <div className="bz-rows">{myDeals.map(d => <a key={d.id} className="bz-row" href="#/ventas" onClick={e => { if (rank >= 2) { e.preventDefault(); setDealNew({ deal: d }); } }}><span className="bz-row-b"><b>{d.title}</b><small>{stages.find(s => s.id === d.stage)?.name || d.stage}</small></span><span className="bz-row-r"><b style={{ color: 'var(--bz-text)' }}>{D.money(d.value)}</b></span></a>)}</div>
              : <p className="bz-help" style={{ padding: '0 16px 16px' }}>Sin oportunidades abiertas.</p>}
          </div>
          {rank >= 2 && <div className="bz-card">
            <h3><span className="t"><BellRing size={16} />Recordar seguimiento</span><a className="bz-link" href="#/tareas">Tareas</a></h3>
            <div className="bz-chips">{[[1, 'Mañana'], [3, 'En 3 días'], [7, 'En 1 semana']].map(([n, l]) => <button key={n} className="bz-chipbtn" onClick={() => remind(n)}>{l}</button>)}</div>
            {pend.map(t => <p key={t.id} className="bz-help" style={{ margin: '10px 0 0', display: 'flex', gap: 6, alignItems: 'center' }}><CheckSquare size={14} style={{ flex: 'none' }} /><span>{t.title}{t.due_at ? ` · ${new Date(t.due_at).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}</span></p>)}
          </div>}
          <div className="bz-card flush">
            <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><ShoppingBag size={16} />Pedidos de la tienda</span></h3></div>
            {rank < 2 ? <p className="bz-help" style={{ padding: '0 16px 16px' }}>Tu nivel no ve pedidos.</p> : orders === null ? <p className="bz-help" style={{ padding: '0 16px 16px' }}>Cargando…</p>
              : orders.length ? <div className="bz-rows">{orders.map(o => <div key={o.id} className="bz-row" style={{ cursor: 'default' }}><span className="bz-row-b"><b>Pedido #{o.number}</b><small>{o.title || `${o.items} productos`} · {o.createdAt && new Date(o.createdAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}</small></span><span className="bz-row-r" style={{ flexDirection: 'column', alignItems: 'flex-end' }}><b style={{ color: 'var(--bz-text)' }}>{D.money(o.total)}</b><span className={`bz-chip ${o.payment === 'pagado' ? 'mint' : 'amber'}`}>{o.payment || 'pendiente'}</span></span></div>)}</div>
              : <p className="bz-help" style={{ padding: '0 16px 16px' }}>{rank >= 3 ? 'Sin pedidos con estos celulares o correos.' : 'Sin pedidos con sus datos verificados.'}</p>}
          </div>
          {rank >= 4 && <button className="bz-btn danger" onClick={remove}><Trash2 size={15} />Borrar contacto</button>}
        </div>
      </div>
      {edit && <EditContact c={c} onClose={() => setEdit(false)} onSave={async p => { const r = await D.saveContact(c.id, p); setContacts(cs => cs.map(x => x.id === c.id ? { ...x, ...r } : x)); setEdit(false); toast('Guardado'); }} />}
      {dealNew && <DealForm contact={c} deal={dealNew.deal} onClose={() => setDealNew(null)} onDone={d => { setDeals(ds => [...ds.filter(x => x.id !== d.id), d]); toast(dealNew.deal ? 'Oportunidad guardada' : 'Oportunidad creada'); setDealNew(null); }} />}
    </div></div>
  );
}

function TimeItem({ x, rank, me, onDelNote, stages }) {
  if (x.k === 'note') return <div className="bz-time-i"><span className="bz-time-ic" style={{ background: '#fff6d6', color: '#8a6400' }}><StickyNote size={14} /></span><div><b>Nota de {x.n.by_name || 'el equipo'}</b><small>{ago(x.at)}{(rank >= 3 || x.n.by_user === me.id) && <> · <button className="bz-link" style={{ fontSize: 12 }} onClick={() => onDelNote(x.n.id)}>Borrar</button></>}</small><p>{x.n.body}</p></div></div>;
  if (x.k === 'order') return <div className="bz-time-i"><span className="bz-time-ic" style={{ background: 'var(--bz-green-l)', color: '#08765a' }}><ShoppingBag size={14} /></span><div><b>Compró · pedido #{x.o.number} por {D.money(x.o.total)}</b><small>{ago(x.at)} · {x.o.payment || 'pendiente'}</small></div></div>;
  if (x.k === 'deal') return <div className="bz-time-i"><span className="bz-time-ic" style={{ background: 'var(--bz-violet-l)', color: '#4b3ed6' }}><KanbanSquare size={14} /></span><div><b>Oportunidad «{x.d.title}»</b><small>{ago(x.at)} · {stages.find(s => s.id === x.d.stage)?.name || x.d.stage} · {D.money(x.d.value)}</small></div></div>;
  return <div className="bz-time-i"><span className="bz-time-ic"><MessageCircle size={14} /></span><div><b>Chat por {CHANNEL[x.t.channel]?.label}</b><small>{ago(x.at)}</small><p>{x.t.last_preview}</p></div></div>;
}

function EditContact({ c, onClose, onSave }) {
  const [f, setF] = useState({ name: c.name, phones: c.phones.map(D.phoneOut).join(', '), emails: c.emails.join(', '), city: c.city });
  const split = s => s.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean).slice(0, 10);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [f0] = useState(f);
  // El error se ve aquí mismo (antes quedaba tapado detrás de esta ventana).
  const submit = async () => {
    setErr(''); if (!f.name.trim()) return setErr('Escribe el nombre.');
    const bad = split(f.emails).find(m => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)); if (bad) return setErr(`«${bad}» no parece un correo.`);
    const tel = split(f.phones).find(p => p.replace(/\D/g, '').length < 7); if (tel) return setErr(`«${tel}» no parece un celular.`);
    setBusy(true);
    try { await onSave({ name: f.name.trim().slice(0, 80), phones: split(f.phones), emails: split(f.emails), city: f.city.trim().slice(0, 60) }); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Sheet title="Editar contacto" onClose={onClose} dirty={!busy && JSON.stringify(f) !== JSON.stringify(f0)} footer={<><button className="bz-btn ghost" onClick={onClose}>Cancelar</button><button className="bz-btn" onClick={submit} disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button></>}>
      <div className="bz-form">
        <label className="bz-field">Nombre<input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} maxLength={80} /></label>
        <label className="bz-field">Celulares (separados por coma)<input value={f.phones} onChange={e => setF({ ...f, phones: e.target.value })} inputMode="tel" /></label>
        <label className="bz-field">Correos (separados por coma)<input value={f.emails} onChange={e => setF({ ...f, emails: e.target.value })} /></label>
        <label className="bz-field">Ciudad<input value={f.city} onChange={e => setF({ ...f, city: e.target.value })} maxLength={60} /></label>
        <p className="bz-help">Los datos verificados por el canal (<ShieldCheck size={11} />) siguen verificados mientras no los quites.</p>
        <Err msg={err} />
      </div>
    </Sheet>
  );
}

export function DealForm({ contact, deal, onClose, onDone }) {
  const { shop, contacts, stages, team, me } = useBiz();
  const [f, setF] = useState({ title: deal?.title || (contact ? `Venta a ${contact.name}` : ''), value: deal?.value ? String(Math.round(deal.value)) : '', stage: deal?.stage || stages[0]?.id || 'nuevo', contact_id: deal?.contact_id || contact?.id || '', owner: deal ? deal.owner || '' : me.id, close_on: deal?.close_on || '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [cq, setCq] = useState(''); const [f0] = useState(f);
  // El contacto elegido siempre está en la lista, aunque no coincida con la búsqueda o pase de 50.
  const options = useMemo(() => { const t = D.norm(cq.trim()); const l = contacts.filter(x => !t || D.norm(x.name).includes(t)).slice(0, 50); const sel = contacts.find(x => x.id === f.contact_id); return sel && !l.includes(sel) ? [sel, ...l] : l; }, [contacts, cq, f.contact_id]);
  const save = async () => {
    setErr(''); if (!f.title.trim()) return setErr('Ponle un nombre a la oportunidad.');
    const value = Number(String(f.value).replace(/\D/g, '')) || 0;
    setBusy(true);
    try {
      const row = { title: f.title.trim().slice(0, 120), value, stage: f.stage, contact_id: f.contact_id || null, owner: f.owner || null, close_on: f.close_on || null };
      onDone(deal ? await D.saveDeal(deal.id, row) : await D.addDeal({ ...row, shop_id: shop.id, pos: Date.now() / 1000 }));
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Sheet title={deal ? 'Editar oportunidad' : 'Nueva oportunidad'} onClose={onClose} dirty={!busy && JSON.stringify(f) !== JSON.stringify(f0)} footer={<><button className="bz-btn ghost" onClick={onClose}>Cancelar</button><button className="bz-btn" onClick={save} disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button></>}>
      <div className="bz-form">
        <label className="bz-field">Qué se va a vender<input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} maxLength={120} placeholder="Ej.: 50 llaveros con logo" /></label>
        <div className="bz-form-row">
          <label className="bz-field">Valor (COP)<input value={f.value ? Number(f.value).toLocaleString('es-CO') : ''} onChange={e => setF({ ...f, value: e.target.value.replace(/\D/g, '').slice(0, 11) })} inputMode="numeric" placeholder="0" /></label>
          <label className="bz-field">Etapa<select value={f.stage} onChange={e => setF({ ...f, stage: e.target.value })}>{stages.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        </div>
        {!contact && <label className="bz-field">Contacto
          <input value={cq} onChange={e => setCq(e.target.value)} placeholder="Buscar contacto…" />
          <select value={f.contact_id} onChange={e => setF({ ...f, contact_id: e.target.value })} size={Math.min(5, options.length + 1)}><option value="">Sin contacto</option>{options.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
        <div className="bz-form-row">
          <label className="bz-field">Responsable<select value={f.owner || ''} onChange={e => setF({ ...f, owner: e.target.value })}><option value="">Sin asignar</option>{f.owner && !team.some(m => m.user_id === f.owner) && <option value={f.owner}>{f.owner === me.id ? 'Yo' : 'Ya no está en el equipo'}</option>}{team.map(m => <option key={m.user_id} value={m.user_id}>{m.name || m.email}</option>)}</select></label>
          <label className="bz-field">Cierre esperado<input type="date" value={f.close_on || ''} onChange={e => setF({ ...f, close_on: e.target.value })} /></label>
        </div>
        <Err msg={err} />
      </div>
    </Sheet>
  );
}
