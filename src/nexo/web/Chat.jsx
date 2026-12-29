// Nexo Web · conversación (equipo y clientes): burbujas, archivos, respuestas citadas, notas, «/», voz.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCheck, AlertCircle, Paperclip, Send, Mic, Square, StickyNote, Reply, X, FileText, Smile, Info, Clock, Bot, Sparkles, Download } from 'lucide-react';

export const CH = {
  web: { label: 'Chat web', color: '#6d5efc' }, whatsapp: { label: 'WhatsApp', color: '#1fa855' }, sms: { label: 'SMS', color: '#0e8fd6' },
  email: { label: 'Correo', color: '#d9822b' }, messenger: { label: 'Messenger', color: '#2b6cff' }, instagram: { label: 'Instagram', color: '#d6249f' },
};
export const initials = n => (String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('') || '?').toUpperCase();
const hue = s => [...String(s || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 210);
export function Avatar({ name, size = 40, account }) {
  return <span className="nx-av" style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${hue(name)} 55% 46%)` }}>{initials(name)}{account && <i className="nx-av-ok" title="Cliente con cuenta verificada" />}</span>;
}
export const timeOf = d => new Date(d).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
export function dayLabel(d) {
  const x = new Date(d), t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  if (x.toDateString() === t.toDateString()) return 'Hoy';
  if (x.toDateString() === y.toDateString()) return 'Ayer';
  return x.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
}
export function shortWhen(d) {
  const x = new Date(d), t = new Date();
  if (x.toDateString() === t.toDateString()) return timeOf(d);
  if (t - x < 6 * 864e5) return x.toLocaleDateString('es-CO', { weekday: 'short' });
  return x.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}

function Ticks({ status }) {
  if (status === 'failed') return <AlertCircle size={14} className="nx-tick fail" aria-label="No se entregó" />;
  if (status === 'read') return <CheckCheck size={15} className="nx-tick read" aria-label="Leído" />;
  if (status === 'delivered') return <CheckCheck size={15} className="nx-tick" aria-label="Entregado" />;
  if (status === 'sending') return <Clock size={13} className="nx-tick" aria-label="Enviando" />;
  return <Check size={15} className="nx-tick" aria-label="Enviado" />;
}

// Enlaces clicables sin HTML (seguro: solo texto y <a> creados por React).
function Linky({ text }) {
  const parts = String(text || '').split(/(https?:\/\/[^\s<]+)/g);
  return parts.map((p, i) => /^https?:\/\//.test(p) ? <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow">{p}</a> : <React.Fragment key={i}>{p}</React.Fragment>);
}

function Media({ m, onOpen }) {
  const md = m.meta?.media; if (!md?.url) return null;
  const url = /^https:\/\//.test(md.url) ? md.url : null; if (!url) return null;
  const k = md.kind || (md.mime || '').split('/')[0];
  if (k === 'image') return <button className="nx-media-img" onClick={() => onOpen?.(url)} aria-label="Ver foto"><img src={url} alt="" loading="lazy" /></button>;
  if (k === 'audio') return <audio className="nx-media-audio" controls preload="none" src={url} />;
  if (k === 'video') return <video className="nx-media-video" controls preload="metadata" src={url} />;
  return <a className="nx-media-doc" href={url} target="_blank" rel="noopener noreferrer"><FileText size={22} /><span>{md.name || 'Documento'}</span><Download size={16} /></a>;
}

export const REACTIONS = ['👍', '❤️', '😂', '🙏', '🎉'];
export function Bubble({ m, mine, quoted, onReply, onReact, onOpenMedia, staff, who }) {
  const [pick, setPick] = useState(false);
  if (m.dir === 'note') return (
    <div className="nx-note" id={'m' + m.id}><StickyNote size={13} /> <b>Nota interna{m.meta?.by ? ` · ${m.meta.by}` : ''}</b> <span className="nx-note-hint">(el cliente no la ve)</span><div><Linky text={m.body} /></div><small>{timeOf(m.created_at)}</small></div>
  );
  const isBot = m.dir === 'bot' || m.meta?.auto;
  const showBody = !(m.meta?.media && /^(📷 Foto|🎤 Nota de voz|🎥 Video|🎵 Audio)$/.test(m.body));
  return (
    <div className={`nx-row ${mine ? 'out' : 'in'}`} id={'m' + m.id}>
      <div className={`nx-bubble ${mine ? 'out' : 'in'} ${isBot ? 'bot' : ''} ${m.status === 'failed' ? 'failed' : ''}`}>
        {isBot && staff && <div className="nx-bubble-tag">{m.meta?.ai ? <><Sparkles size={11} /> Asistente IA</> : m.meta?.browser ? <><Bot size={11} /> Asistente de la tienda (navegador)</> : <><Bot size={11} /> Respuesta automática</>}</div>}
        {!isBot && mine && staff && m.meta?.by && <div className="nx-bubble-by">{m.meta.by}</div>}
        {quoted && <a className="nx-quote" href={'#m' + quoted.id} onClick={e => { e.preventDefault(); document.getElementById('m' + quoted.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}><b>{quoted.dir === 'in' ? (who || 'Cliente') : 'Tienda'}</b><span>{quoted.body.slice(0, 120)}</span></a>}
        <Media m={m} onOpen={onOpenMedia} />
        {showBody && <div className="nx-text"><Linky text={m.body} /></div>}
        {m.meta?.template && <div className="nx-bubble-tag">Plantilla «{m.meta.template}»</div>}
        <div className="nx-meta">{timeOf(m.created_at)}{mine && (m.dir === 'out' || m.dir === 'bot') && staff && <Ticks status={m.status} />}</div>
        {m.status === 'failed' && m.meta?.error && <div className="nx-err">{m.meta.error}</div>}
        {onReply && <button className="nx-reply-btn" onClick={() => onReply(m)} aria-label="Responder citando"><Reply size={14} /></button>}
        {onReact && !mine && !m.pending && <button className="nx-reply-btn nx-react-btn" onClick={() => setPick(v => !v)} aria-label="Reaccionar" aria-expanded={pick}><Smile size={14} /></button>}
        {pick && <div className="nx-reactpick" role="group" aria-label="Elige una reacción" onKeyDown={e => e.key === 'Escape' && setPick(false)}>{REACTIONS.map(x => <button key={x} aria-pressed={m.reaction === x} aria-label={'Reaccionar con ' + x} onClick={() => { setPick(false); onReact(m, m.reaction === x ? '' : x); }}>{x}</button>)}</div>}
        {m.reaction && <span className="nx-reaction" title={staff ? 'Reacción del equipo' : 'Reacción de la tienda'}>{m.reaction}</span>}
      </div>
    </div>
  );
}

const EMOJI = ['😀', '😂', '😍', '🙏', '👍', '🎉', '❤️', '🔥', '✅', '📦', '🚚', '💳', '🙌', '😉', '🤝', '⭐'];
function pickMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const t of ['audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']) if (MediaRecorder.isTypeSupported(t)) return t;
  return '';
}

// Caja para escribir: Enter envía, Shift+Enter salto, «/» respuestas rápidas, adjuntos, voz, notas internas.
export function Composer({ onSend, onFile, quick = [], allowNote, placeholder = 'Escribe un mensaje', disabled, banner, reply, onCancelReply }) {
  const [text, setText] = useState('');
  const [note, setNote] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [rec, setRec] = useState(null);
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(); const taRef = useRef();
  const slash = text.startsWith('/') ? text.slice(1).toLowerCase() : null;
  const matches = slash !== null ? quick.filter(q => q.shortcut.includes(slash) || q.body.toLowerCase().includes(slash)).slice(0, 6) : [];
  useEffect(() => { if (!rec) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t); }, [rec]);
  useEffect(() => { if (reply) taRef.current?.focus(); }, [reply]);
  const go = async () => {
    const t = text.trim(); if (!t || busy) return;
    setBusy(true);
    try { await onSend(t, { note }); setText(''); } finally { setBusy(false); taRef.current?.focus(); }
  };
  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = pickMime(); const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined); const chunks = [];
      r.ondataavailable = e => e.data.size && chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        if (r._cancel) return;
        const mime = (r.mimeType || type || 'audio/webm').split(';')[0];
        const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
        const file = new File(chunks, `nota-de-voz.${ext}`, { type: mime });
        setBusy(true); try { await onFile(file); } finally { setBusy(false); }
      };
      r.start(); setSecs(0); setRec(r);
    } catch { alert('No se pudo usar el micrófono. Revisa el permiso del navegador.'); }
  };
  const stopRec = (cancel = false) => { if (!rec) return; rec._cancel = cancel; rec.stop(); setRec(null); };
  return (
    <div className={`nx-composer ${note ? 'note' : ''}`}>
      {banner}
      {reply && <div className="nx-replying"><Reply size={14} /><span><b>Respondiendo:</b> {reply.body.slice(0, 90)}</span><button onClick={onCancelReply} aria-label="Quitar cita"><X size={14} /></button></div>}
      {matches.length > 0 && <div className="nx-slash" role="listbox">{matches.map(q => <button key={q.id} role="option" onClick={() => { setText(q.body); taRef.current?.focus(); }}><b>/{q.shortcut}</b><span>{q.body.slice(0, 80)}</span></button>)}</div>}
      {emoji && <div className="nx-emoji">{EMOJI.map(e => <button key={e} onClick={() => { setText(t => t + e); setEmoji(false); taRef.current?.focus(); }}>{e}</button>)}</div>}
      {allowNote && <div className="nx-modes"><button className={!note ? 'on' : ''} onClick={() => setNote(false)}>Responder</button><button className={note ? 'on' : ''} onClick={() => setNote(true)}><StickyNote size={13} /> Nota interna</button></div>}
      {rec ? (
        <div className="nx-recbar"><span className="nx-recdot" /> Grabando {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
          <button className="nx-ghost" onClick={() => stopRec(true)}>Cancelar</button><button className="nx-send" onClick={() => stopRec(false)} aria-label="Enviar nota de voz"><Send size={18} /></button></div>
      ) : (
        <div className="nx-inputrow">
          <button className="nx-icon" onClick={() => setEmoji(v => !v)} aria-label="Emojis" disabled={disabled}><Smile size={20} /></button>
          {onFile && !note && <button className="nx-icon" onClick={() => fileRef.current?.click()} aria-label="Adjuntar foto o archivo" disabled={disabled || busy}><Paperclip size={20} /></button>}
          <input ref={fileRef} type="file" hidden accept="image/*,audio/*,video/mp4,application/pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setBusy(true); try { await onFile(f, text.trim()); setText(''); } finally { setBusy(false); } } }} />
          <textarea ref={taRef} rows={1} value={text} disabled={disabled} placeholder={note ? 'Nota para el equipo (el cliente no la ve)' : placeholder}
            onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); } }} aria-label="Mensaje" />
          {text.trim() || !onFile || note ? <button className="nx-send" onClick={go} disabled={!text.trim() || busy || disabled} aria-label="Enviar"><Send size={18} /></button>
            : <button className="nx-send" onClick={startRec} disabled={disabled || busy || !pickMime()} aria-label="Grabar nota de voz"><Mic size={18} /></button>}
        </div>
      )}
    </div>
  );
}

// Lista de mensajes con separadores por día; baja sola al final cuando llega algo nuevo.
export function MessageList({ msgs, isMine, staff, onReply, onReact, who, onMore, more }) {
  const ref = useRef(); const [lightbox, setLightbox] = useState(null);
  const byId = useMemo(() => Object.fromEntries(msgs.map(m => [m.id, m])), [msgs]);
  const lastId = msgs.at(-1)?.id;
  useEffect(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }, [lastId]);
  let day = '';
  return (
    <div className="nx-msgs" ref={ref}>
      {more && <button className="nx-more" onClick={onMore}>Ver mensajes anteriores</button>}
      {msgs.map(m => {
        const d = dayLabel(m.created_at); const sep = d !== day; day = d;
        return <React.Fragment key={m.id}>{sep && <div className="nx-day"><span>{d}</span></div>}
          <Bubble m={m} mine={isMine(m)} staff={staff} who={who} quoted={m.reply_to ? byId[m.reply_to] : null} onReply={onReply} onReact={onReact} onOpenMedia={setLightbox} /></React.Fragment>;
      })}
      {lightbox && <div className="nx-lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label="Foto"><img src={lightbox} alt="" /><button aria-label="Cerrar"><X size={22} /></button></div>}
    </div>
  );
}

export function ChatHeader({ title, subtitle, onBack, children, avatar, onInfo }) {
  return (
    <header className="nx-chathead">
      {onBack && <button className="nx-icon nx-back" onClick={onBack} aria-label="Volver"><ArrowLeft size={20} /></button>}
      {avatar}
      <div className="nx-chathead-t"><b>{title}</b>{subtitle && <small>{subtitle}</small>}</div>
      <div className="nx-chathead-a">{children}{onInfo && <button className="nx-icon" onClick={onInfo} aria-label="Datos del cliente"><Info size={20} /></button>}</div>
    </header>
  );
}
