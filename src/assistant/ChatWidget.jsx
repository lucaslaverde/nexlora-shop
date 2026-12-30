import { safeLink } from '../blog.js';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { ShopCtx } from '../sections/registry.jsx';
import { ensureContact, conversationFor, pushMessage, log, moveDeal } from '../crm/engine.js';
import { think, assistantMode } from './brain.js';
import { uid } from '../seed.js';
import { visitorSession, saveVisitor, chatStart, chatPost, chatPoll, chatUpload, nexoClaimUrl } from '../nexo/api.js';
import { rpc, publicSlug } from '../server/client.js';
import { mineKey } from '../storefront/tools.js';
import { rememberOrder } from '../storefront/OrderPages.jsx';
import '../nexo/nexo.css';

const KEY = 'nx-chat-contact';

// Número de WhatsApp de la tienda (el del checkout o el de la app de WhatsApp). El de ejemplo no cuenta.
export function storeWhatsApp(state) {
  const n = String(state.settings.checkout?.whatsapp || state.apps?.whatsapp?.phone || '').replace(/\D/g, '');
  return n.length >= 10 && !/^(57)?30{9}$/.test(n) ? n : '';
}
// Resumen de la conversación para seguirla en WhatsApp (solo lo que escribió el cliente y lo que vio).
export function waSummary(state, msgs) {
  const mine = msgs.filter(m => m.from === 'cliente').slice(-6).map(m => '• ' + m.text.trim().slice(0, 160));
  const prods = [...new Set(msgs.flatMap(m => m.products || []))].map(id => state.products.find(p => p.id === id)?.title).filter(Boolean).slice(0, 4);
  let t = `Hola ${state.settings.storeName}, vengo del chat de la tienda.`;
  if (mine.length) t += `\nLo que pregunté:\n${mine.join('\n')}`;
  if (prods.length) t += `\nMe interesan: ${prods.join(', ')}`;
  return t.slice(0, 1200);
}

export const WaIcon = ({ size = 16 }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 13.9c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.8-1.1-4.6-4-4.8-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 1.9 1.1.9 2 1.2 2.3 1.4.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.1.1.7-.1 1.4z" /></svg>;

// ---------- Mensajes (modo demo: en este navegador · tienda publicada: en el servidor, en vivo) ----------
export function useDemoChat() {
  const { state, mutate } = useStore();
  const [cid, setCid] = useState(() => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } });
  const cv = cid && (state.conversations || []).find(c => c.contactId === cid && c.channel === 'web');
  const msgs = (cv?.messages || []).filter(m => m.from !== 'sugerencia' && m.from !== 'nota');
  const send = t => {
    let newId = cid;
    mutate(st => {
      let c = cid && st.customers.find(x => x.id === cid);
      if (!c) { c = ensureContact(st, { name: 'Visitante web ' + uid('').slice(-4), source: 'Chat web', lead: false }); newId = c.id; }
      const conv = conversationFor(st, c.id, 'web');
      pushMessage(st, conv, 'cliente', t);
      log(st, 'chat_recibido', c.id, { canal: 'web', texto: t });
      if (conv.messages.filter(m => m.from === 'cliente').length === 1) moveDeal(st, { pipelineId: 'chat', stageId: 'nuevo', contactId: c.id, title: 'Chat web' });
      if (conv.status === 'humano') return; // un asesor tomó el chat: el asistente no responde
      const replies = think(st, conv, t); const mode = assistantMode(st);
      for (const r of replies) pushMessage(st, conv, mode === 'sugerido' ? 'sugerencia' : 'asistente', r.text, { products: r.products, links: r.links });
      if (mode === 'sugerido' && replies.length && !conv.messages.some(m => m.from === 'aviso')) pushMessage(st, conv, 'aviso', 'Un asesor revisa tu mensaje y te responde en un momento 🙌');
    });
    if (newId !== cid) { setCid(newId); try { localStorage.setItem(KEY, newId); } catch { /* */ } }
  };
  const toWa = () => { if (cid) mutate(st => { log(st, 'chat_a_whatsapp', cid, { canal: 'web' }); }); };
  return { msgs, send, toWa, unread: 0, error: '' };
}

// Lo que el asistente recuerda de esta charla (qué equipo miró, datos del pedido): en este navegador, por tienda.
const SKEY = () => mineKey('nx-chat-memoria');
const loadSes = thread => { try { const s = JSON.parse(localStorage.getItem(SKEY()) || 'null'); return s?.thread === thread && Date.now() - s.at < 24 * 36e5 ? s.ses : undefined; } catch { return undefined; } };
const saveSes = (thread, ses) => { try { localStorage.setItem(SKEY(), JSON.stringify({ thread, ses, at: Date.now() })); } catch { /* */ } };
// Pedido armado en el chat: lo crea el servidor, igual que el checkout.
async function chatOrder(state, o) {
  const r = await rpc('place_order', { p_slug: publicSlug(), p_items: o.items, p_customer: { ...o.customer, whatsappOk: false, marketing: false },
    p_opts: { code: null, method: 'envio', pay: o.pay, notes: 'Pedido armado en el chat', terms: true, termsVersion: 'chat' } });
  rememberOrder(r.number, r.token);
  const S = state.settings; const bank = S.checkout?.bankInfo;
  return `✅ Pedido #${r.number} creado por ${money(r.total, S)}.\n${o.pay === 'transferencia' ? `Para la transferencia: ${bank || 'un asesor te envía los datos por aquí'}. Mándanos el comprobante por este chat y empezamos.` : 'Pagas al recibir. Antes de despachar te confirmamos.'}\nPuedes seguirlo en «Mis pedidos» de la tienda. ¡Gracias!`;
}

const FROM = { in: 'cliente', out: 'asesor', bot: 'asistente' };
export function useLiveChat(open) {
  const { state } = useStore();
  const [s, setS] = useState(() => visitorSession());
  const [rows, setRows] = useState([]);
  const [pending, setPending] = useState([]);
  const [error, setError] = useState('');
  const [seen, setSeen] = useState(() => Number(visitorSession()?.seen || 0));
  const after = rows.at(-1)?.id || 0;
  const poll = async () => {
    const cur = visitorSession(); if (!cur) return;
    try {
      const r = await chatPoll(cur, rows.at(-1)?.id || 0);
      if (r === null) { saveVisitor(null); setS(null); setRows([]); return; } // el chat ya no existe
      if (r.length) setRows(x => [...x, ...r.filter(m => !x.some(y => y.id === m.id))]);
    } catch { /* sin conexión: se reintenta */ }
  };
  useEffect(() => { if (!s) return; poll(); const t = setInterval(poll, open ? 4000 : 25000); return () => clearInterval(t); }, [s?.thread, open, after]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && after) { setSeen(after); saveVisitor({ ...visitorSession(), seen: after }); } }, [open, after]);
  const msgs = [...rows.map(m => ({ from: FROM[m.dir], text: m.body, at: m.at, products: m.products || [], media: m.media, status: m.status })), ...pending.map(t => ({ from: 'cliente', text: t, sending: true }))];
  // Un mensaje a la vez (también entre pestañas): dos envíos seguidos no pueden usar la misma confirmación.
  const cola = useRef(Promise.resolve());
  const send = t => {
    setError(''); setPending(p => [...p, t]);
    const turno = () => enviar.current(t);
    return cola.current = cola.current.then(() => navigator.locks ? navigator.locks.request(SKEY(), turno) : turno());
  };
  const enviar = useRef(null);
  enviar.current = async t => {
    try {
      const cur = visitorSession() || await chatStart('', {});
      if (!s) setS(cur);
      // Respuesta instantánea del asistente (si está en automático); queda guardada como «bot».
      let bot = [];
      if (!state.settings.nexoPublic?.ai && state.settings.assistant?.enabled && assistantMode(state) === 'automatico' && !rows.some(m => m.dir === 'out' && Date.now() - new Date(m.at) < 30 * 6e4)) {
        const st = structuredClone(state); const conv = { id: 'web', channel: 'web', status: 'abierta', server: true, session: loadSes(cur.thread), messages: msgs.map(m => ({ ...m })), updatedAt: new Date().toISOString() };
        bot = think(st, conv, t).slice(0, 3);
        const ord = bot.find(b => b.order);
        if (ord) {
          // Se guarda vacío ANTES de crear el pedido: ni otra pestaña ni recargar lo pueden repetir.
          const previa = conv.session; conv.session = { cart: [], data: {}, step: 'idle' }; saveSes(cur.thread, conv.session);
          try { ord.text = await chatOrder(state, ord.order); }
          catch (e) {
            // Sin respuesta del servidor no se sabe si quedó creado: no se reintenta solo.
            const duda = !navigator.onLine || /fetch|network|conexi|timeout|tiempo/i.test(e.message);
            if (!duda) { const { pay, ...data } = previa.data; conv.session = { ...previa, data, asked: null, step: 'idle' }; }
            ord.text = duda ? 'Se cortó la conexión y no sé si tu pedido alcanzó a quedar. Un asesor lo revisa contigo por aquí antes de volver a pedirlo.' : `No pude crear el pedido: ${e.message}. Un asesor lo revisa contigo por aquí.`;
          }
          delete ord.order;
        }
        saveSes(cur.thread, conv.session);
      }
      await chatPost(cur, t, bot);
      await poll();
    } catch (e) { setError(e.message); }
    finally { setPending(p => p.filter((x, i) => i !== p.indexOf(t))); }
  };
  const upload = async file => {
    setError(''); const label = file.type.startsWith('image/') ? '📷 Foto' : '📎 ' + file.name;
    setPending(p => [...p, label]);
    try { const cur = visitorSession() || await chatStart('', {}); if (!s) setS(cur); await chatUpload(cur, file); await poll(); }
    catch (e) { setError(e.message); }
    finally { setPending(p => p.filter((x, i) => i !== p.indexOf(label))); }
  };
  const unread = rows.filter(m => m.dir !== 'in' && m.id > seen).length;
  return { msgs, send, upload, toWa: () => {}, unread, error, session: s };
}

// Foto, audio, video o documento dentro del chat (la URL la firma el servidor).
export function ChatMedia({ m }) {
  const url = /^https:\/\//.test(m.url) ? m.url : '';
  if (!url) return null;
  if (m.kind === 'image') return <a href={url} target="_blank" rel="noopener noreferrer"><img className="ch-img" src={url} alt={m.name || 'Foto'} loading="lazy" /></a>;
  if (m.kind === 'audio') return <audio className="ch-audio" src={url} controls preload="none" />;
  if (m.kind === 'video') return <video className="ch-img" src={url} controls preload="metadata" />;
  return <a className="ch-doc" href={url} target="_blank" rel="noopener noreferrer">📄 {m.name || 'Documento'}</a>;
}

// Burbuja de chat en la tienda: el cliente elige WhatsApp o el chat aquí mismo.
// Cada conversación aparece en Conversaciones del panel (canal «web»).
export default function ChatWidget() {
  const { state, server } = useStore();
  const shop = useContext(ShopCtx);
  const A = state.settings.assistant;
  const side = (A.position || 'derecha') === 'izquierda' ? ' ch-left' : ' ch-right';
  const wa = A.waHandoff !== false ? storeWhatsApp(state) : '';
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const live = server?.mode === 'public';
  const demo = useDemoChat(); const lv = useLiveChat(open);
  const { msgs, send, upload, toWa, unread, error, session } = live ? lv : demo;
  const fileRef = useRef(null);
  const choose = wa && (A.launcher || 'elegir') === 'elegir';
  const [mode, setMode] = useState(''); // '' = elegir, 'chat'
  const boxRef = useRef(null);
  useEffect(() => { boxRef.current?.scrollTo(0, 1e9); }, [msgs.length, open, mode]);
  const submit = e => { e?.preventDefault(); const t = text.trim(); if (!t) return; setText(''); send(t); };
  const waHref = wa && `https://wa.me/${wa}?text=${encodeURIComponent(msgs.length ? waSummary(state, msgs) : (A.waText || `Hola ${state.settings.storeName}, quiero información.`))}`;

  if (!open) {
    return <button className={'ch-bubble' + side} onClick={() => setOpen(true)} aria-label={`Chatear con ${A.name}${unread ? ` (${unread} sin leer)` : ''}`}>💬<span>¿Te ayudo?</span>{unread > 0 && <i className="ch-unread">{unread}</i>}</button>;
  }
  const picking = choose && !mode && !msgs.length;
  return (
    <div className={'ch-panel' + side} role="dialog" aria-label={`Chat con ${A.name}`}>
      <header><div className="ch-ava">{A.name[0]}</div><div><b>{A.name}</b><small>{state.settings.storeName} · {A.status || 'responde al instante'}</small></div><button onClick={() => setOpen(false)} aria-label="Cerrar chat">×</button></header>
      {picking ? (
        <div className="nx-choose">
          <p className="nx-choose-h">¡Hola! 👋 ¿Por dónde prefieres hablar con nosotros?</p>
          <a className="nx-opt wa" href={waHref} target="_blank" rel="noopener noreferrer" onClick={toWa}><WaIcon size={22} /><span><b>WhatsApp</b><small>Te abrimos el chat con nuestro número</small></span></a>
          <button className="nx-opt app" onClick={() => setMode('chat')}><span className="nx-opt-i">💬</span><span><b>Chat aquí</b><small>Sin salir de la tienda · {A.name} te responde</small></span></button>
          <p className="nx-choose-f">Te respondemos por el canal que elijas.</p>
        </div>
      ) : <>
        <div className="ch-msgs" ref={boxRef}>
          <div className="ch-msg bot">{A.greeting}</div>
          {msgs.map((m, i) => (
            <div key={i} className={'ch-msg ' + (m.from === 'cliente' ? 'me' : m.from === 'aviso' ? 'note' : 'bot') + (m.sending ? ' sending' : '') + (m.from === 'asesor' ? ' human' : '')}>
              {m.media?.url && <ChatMedia m={m.media} />}
              {!(m.media?.url && /^(📷|🎤|🎬|📄)/.test(m.text || '')) && <span style={{ whiteSpace: 'pre-line' }}>{m.text}</span>}
              {m.at && <time className="ch-time">{new Date(m.at).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}{m.from === 'cliente' && <span className={'tick' + (m.status === 'read' ? ' read' : '')}>{m.status === 'read' || m.status === 'delivered' ? '✓✓' : '✓'}</span>}</time>}
              {!!m.links?.length && <div className="ch-links">{m.links.map(([label, href]) => <a key={href} href={safeLink(href, '#/tienda')} target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">{label}</a>)}</div>}
              {!!m.products?.length && <div className="ch-prods">{m.products.map(id => { const p = state.products.find(x => x.id === id); return p && (
                <div key={id} className="ch-prod"><img src={p.image} alt="" /><div><b>{p.title}</b><small>{money(p.price, state.settings)}</small></div>
                  <button disabled={p.stock <= 0} onClick={() => shop.add(p)}>{p.stock <= 0 ? 'Agotado' : 'Agregar'}</button></div>
              ); })}</div>}
            </div>
          ))}
          {error && <div className="ch-msg note">⚠️ {error}</div>}
        </div>
        {!msgs.length && <div className="ch-quick">{(A.quick || ['¿Qué me recomiendas?', '¿Cuánto vale el envío?', '¿Tienen promociones?']).map(q => <button key={q} onClick={() => setText(q)}>{q}</button>)}</div>}
        {wa && <a className={'ch-wa' + (msgs.length ? ' strong' : '')} href={waHref} target="_blank" rel="noopener noreferrer" onClick={toWa}>
          <WaIcon />{msgs.length ? 'Seguir esta conversación por WhatsApp' : '¿Prefieres WhatsApp? Escríbenos'}</a>}
        {live && session && nexoClaimUrl(session) && <a className="ch-nexo" href={nexoClaimUrl(session)} target="_blank" rel="noopener">Seguir este chat en <b>Nexo</b> (desde cualquier aparato)</a>}
        <form onSubmit={submit}>
          {live && upload && <><button type="button" className="ch-attach" onClick={() => fileRef.current?.click()} aria-label="Enviar foto o archivo">📎</button>
            <input ref={fileRef} type="file" hidden accept="image/*,application/pdf,audio/*,video/mp4" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} /></>}
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Escribe tu mensaje…" aria-label="Mensaje" maxLength={2000} /><button aria-label="Enviar">➤</button></form>
      </>}
    </div>
  );
}
