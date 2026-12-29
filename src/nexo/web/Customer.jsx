// Nexo Web · lado del cliente: todos sus chats con todas las tiendas en un solo lugar.
import React, { useEffect, useState } from 'react';
import { Plus, Store, X } from 'lucide-react';
import * as D from './data.js';
import { Avatar, Composer, MessageList, ChatHeader, shortWhen } from './Chat.jsx';

export function MyChats({ me, list, reload, openId, setOpenId }) {
  const [code, setCode] = useState('');
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState('');
  const start = async () => {
    setErr('');
    try { const id = await D.meStart(code.trim()); setCode(''); setAdding(false); await reload(); setOpenId(id); }
    catch (e) { setErr(e.message); }
  };
  const open = list.find(t => t.id === openId);
  return (
    <div className={`nx-inbox ${open ? 'has-open' : ''}`}>
      <section className="nx-list" aria-label="Mis chats">
        <div className="nx-list-top">
          <div className="nx-list-title"><b>Mis chats</b><button className="nx-btn small" onClick={() => setAdding(a => !a)}><Plus size={14} /> Nueva</button></div>
          {adding && <div className="nx-newcode"><p>Escribe el <b>código de la tienda</b> (6 letras, lo ves en su página o en su QR).</p>
            <div className="nx-inline"><input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Ej. N3D7KQ" maxLength={40} onKeyDown={e => e.key === 'Enter' && start()} aria-label="Código de la tienda" /><button className="nx-btn" onClick={start} disabled={code.trim().length < 3}>Abrir chat</button></div>
            {err && <div className="nx-alert">{err}</div>}</div>}
        </div>
        <div className="nx-items">
          {list.length === 0 && <div className="nx-empty">Aún no tienes chats. Escanea el QR de una tienda o escribe su código para hablar con ella.</div>}
          {list.map(t => (
            <button key={t.id} className={`nx-item ${t.id === openId ? 'on' : ''}`} onClick={() => setOpenId(t.id)}>
              <Avatar name={t.shop} />
              <span className="nx-item-b"><span className="nx-item-r1"><b>{t.shop}</b><small className={t.unread ? 'new' : ''}>{shortWhen(t.at)}</small></span>
                <span className="nx-item-r2"><span className="nx-prev">{t.preview || 'Escribe tu primer mensaje'}</span>{t.unread > 0 && <em className="nx-badge">{t.unread}</em>}</span></span>
            </button>
          ))}
        </div>
      </section>
      {open ? <CustomerChat key={open.id} t={open} me={me} onBack={() => setOpenId(null)} onRead={reload} />
        : <section className="nx-blank"><div><span className="nx-logo-big">N</span><h2>Tus tiendas, en un solo chat</h2><p>Aquí te llegan las respuestas de todas las tiendas a las que les escribes con Nexo. Activa los avisos en Ajustes para enterarte al instante.</p></div></section>}
    </div>
  );
}

function CustomerChat({ t, me, onBack, onRead }) {
  const [msgs, setMsgs] = useState([]);
  const [reply, setReply] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let off = false;
    D.messages(t.id).then(m => !off && setMsgs(m)).catch(e => setErr(e.message));
    D.meRead(t.id).then(onRead).catch(() => {});
    const onMsg = e => { if (e.detail.thread_id !== t.id || e.detail.dir === 'note') return; setMsgs(ms => ms.some(x => x.id === e.detail.id) ? ms.map(x => x.id === e.detail.id ? { ...x, ...e.detail } : x) : [...ms.filter(x => !(x.pending && x.body === e.detail.body)), e.detail]); if (e.detail.dir !== 'in') D.meRead(t.id).catch(() => {}); };
    addEventListener('nexo:msg', onMsg);
    return () => { off = true; removeEventListener('nexo:msg', onMsg); };
  }, [t.id]);
  const send = async text => {
    setErr('');
    const tmp = { id: 'tmp' + Date.now(), thread_id: t.id, dir: 'in', body: text, created_at: new Date().toISOString(), meta: {}, pending: true, reply_to: reply?.id };
    setMsgs(m => [...m, tmp]);
    try { await D.mePost(t.id, text, reply?.id || null); setReply(null); } catch (e) { setErr(e.message); setMsgs(m => m.filter(x => x.id !== tmp.id)); }
  };
  const file = async (f, caption) => { setErr(''); try { await D.uploadCustomer(t.id, f, caption); } catch (e) { setErr(e.message); } };
  return (
    <section className="nx-conv">
      <ChatHeader onBack={onBack} title={t.shop} avatar={<Avatar name={t.shop} size={38} />} subtitle={<><Store size={12} /> Código {t.code}</>} />
      <MessageList msgs={msgs} who={me.name || 'Tú'} isMine={m => m.dir === 'in'} onReply={setReply} />
      <Composer onSend={send} onFile={file} reply={reply} onCancelReply={() => setReply(null)} placeholder={`Escríbele a ${t.shop}…`}
        banner={err && <div className="nx-alert" role="alert">{err}<button onClick={() => setErr('')} aria-label="Cerrar"><X size={14} /></button></div>} />
    </section>
  );
}
