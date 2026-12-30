// Simulador de WhatsApp: el cliente escribe como en su celular y responde el mismo asistente de la tienda.
// En la tienda publicada los mensajes son reales: quedan en el servidor y el equipo los ve en Nexo.
// Cuando la tienda tenga su número, esta página lleva al WhatsApp de verdad.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { ShopCtx } from '../sections/registry.jsx';
import { safeLink } from '../blog.js';
import { useDemoChat, useLiveChat, ChatMedia, storeWhatsApp, WaIcon } from '../assistant/ChatWidget.jsx';
import './phonechat.css';

export default function PhoneChat() {
  const { state, server } = useStore(); const shop = useContext(ShopCtx);
  const live = server?.mode === 'public'; const demo = useDemoChat(); const lv = useLiveChat(true);
  const { msgs, send, error } = live ? lv : demo;
  const A = state.settings.assistant || {}; const wa = storeWhatsApp(state);
  const [text, setText] = useState(''); const [typing, setTyping] = useState(false); const [shown, setShown] = useState(msgs.length);
  const box = useRef(null); const first = useRef(true);
  // Las respuestas aparecen con «escribiendo…», como en un chat de verdad.
  useEffect(() => {
    if (first.current || msgs.length <= shown) { first.current = false; setShown(msgs.length); return undefined; }
    const next = msgs[shown];
    if (next.from === 'cliente') { setShown(shown + 1); return undefined; }
    setTyping(true); const t = setTimeout(() => { setTyping(false); setShown(n => n + 1); }, Math.min(1600, 500 + (next.text || '').length * 6));
    return () => clearTimeout(t);
  }, [msgs.length, shown]);
  const view = msgs.slice(0, shown); const waiting = typing || msgs.some(m => m.sending);
  useEffect(() => { box.current?.scrollTo(0, 1e9); }, [view.length, waiting]);
  const submit = e => { e?.preventDefault(); const t = text.trim(); if (!t) return; setText(''); send(t); };
  const hora = at => new Date(at || Date.now()).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  return (
    <div className="pc-page">
      <div className="pc-info">
        <h1 className="sf-h2">Escríbenos y te respondemos ya</h1>
        <p>Dinos para qué quieres el computador y cuánto quieres gastar. {A.name || 'El asistente'} te recomienda uno, te dice cuánto vale el envío y te toma el pedido.</p>
        {wa ? <a className="sf-btn" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"><WaIcon /> Abrir en WhatsApp</a>
          : <p className="pc-nota">Este es un simulador del chat de WhatsApp de la tienda. Todavía no hay un número conectado, así que nada llega a tu celular.</p>}
      </div>
      <section className="pc-tel" aria-label="Chat de prueba">
        <header><span className="pc-ava">{(A.name || 'N')[0]}</span><div><b>{state.settings.storeName}</b><small aria-live="polite">{waiting ? 'escribiendo…' : 'en línea'}</small></div></header>
        <div className="pc-msgs" ref={box} role="log">
          <span className="pc-dia">Hoy</span>
          <div className="pc-b"><p>{A.greeting}</p></div>
          {view.map((m, i) => (
            <div key={i} className={'pc-b' + (m.from === 'cliente' ? ' yo' : '')}>
              {m.media?.url && <ChatMedia m={m.media} />}
              {(m.products || []).slice(0, 1).map(id => { const p = state.products.find(x => x.id === id); return p && <a key={id} className="pc-prod" href={'#/tienda/producto/' + p.slug}><img src={p.image} alt="" /><span><b>{p.title}</b><small>{money(p.price, state.settings)} · ver detalles</small></span></a>; })}
              {m.text && <p>{m.text}</p>}
              {(m.links || []).map(([l, h]) => <a key={h} className="pc-link" href={safeLink(h, '#/tienda')}>{l}</a>)}
              <time>{hora(m.at)}{m.from === 'cliente' && <i>{m.sending ? ' ◷' : ' ✓✓'}</i>}</time>
            </div>
          ))}
          {waiting && <div className="pc-b pc-esc" aria-hidden="true"><i /><i /><i /></div>}
          {error && <p className="pc-err" role="alert">{error}</p>}
        </div>
        {!msgs.length && <div className="pc-sug">{(A.quick || []).map(q => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}</div>}
        <form onSubmit={submit}><input value={text} onChange={e => setText(e.target.value)} placeholder="Mensaje" aria-label="Escribe tu mensaje" maxLength={2000} /><button aria-label="Enviar" disabled={!text.trim()}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M3 20.5 21 12 3 3.5l0 6.6L15 12 3 13.9z" /></svg></button></form>
      </section>
      {shop?.count > 0 && <button className="sf-btn pc-cart" onClick={shop.open}>Ver mi carrito ({shop.count})</button>}
    </div>
  );
}
