// Escribirle primero a un cliente por WhatsApp, SMS o correo (desde la bandeja).
// WhatsApp solo deja iniciar con una plantilla aprobada por Meta; SMS y correo, texto libre.
import React, { useMemo, useState } from 'react';
import { X, Send } from 'lucide-react';
import { useStore } from '../store.jsx';
import { render } from '../crm/engine.js';
import { Btn, Field } from '../ui.jsx';
import { ownerSend } from './api.js';
import './nexo.css';

const fold = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export default function NewChat({ close, contactId }) {
  const { state, server } = useStore();
  const [channel, setChannel] = useState('whatsapp');
  const [q, setQ] = useState('');
  const [pick, setPick] = useState(() => state.customers.find(c => c.id === contactId) || null);
  const [address, setAddress] = useState('');
  const [text, setText] = useState('');
  const [subject, setSubject] = useState('');
  const [tpl, setTpl] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const approved = (state.templates || []).filter(t => t.status === 'aprobada');
  const found = useMemo(() => (q.length < 2 ? [] : state.customers.filter(c => fold([c.name, c.phone, c.email].join(' ')).includes(fold(q))).slice(0, 6)), [q, state.customers]);
  const to = channel === 'email' ? (address || pick?.email || '') : (address || pick?.phone || '');
  const vars = { nombre: (pick?.name || '').split(' ')[0], tienda: state.settings.storeName, enlace: state.settings.storeUrl || '' };
  const t = approved.find(x => x.id === tpl);
  const valid = channel === 'email' ? /^\S+@\S+\.\S+$/.test(to) : to.replace(/\D/g, '').length >= 10;
  const ready = valid && (channel === 'whatsapp' ? !!t : text.trim().length > 0);
  const go = async () => {
    setBusy(true); setMsg('Enviando…');
    try {
      const body = channel === 'whatsapp' ? render(t.body, vars) : text.trim();
      await ownerSend(server.shop, { to: { channel, address: to, name: pick?.name || '' }, text: body, subject, by: 'Yo', ...(channel === 'whatsapp' ? { template: { name: t.metaName || t.name, lang: t.lang || 'es', params: (t.params || []).map(k => vars[k] || '') } } : {}) });
      setMsg('Enviado ✅ La conversación aparece en la bandeja en unos segundos.'); setTimeout(close, 1400);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="modal-bg" onClick={e => e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-label="Nueva conversación" style={{ maxWidth: 520 }}>
        <div className="row between"><h3 style={{ margin: 0 }}>Nueva conversación</h3><button className="icon-btn" onClick={close} aria-label="Cerrar"><X size={16} /></button></div>
        <div className="seg" role="tablist" style={{ margin: '12px 0' }}>
          {[['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['email', 'Correo']].map(([k, l]) => <button key={k} role="tab" aria-selected={channel === k} className={channel === k ? 'on' : ''} onClick={() => setChannel(k)}>{l}</button>)}
        </div>
        <Field label="Cliente">
          {pick ? <div className="row between"><span><b>{pick.name}</b> <span className="muted sm">{pick.phone} {pick.email}</span></span><button className="link sm" onClick={() => setPick(null)}>Cambiar</button></div>
            : <><input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nombre, celular o correo" autoFocus />
              {found.map(c => <button key={c.id} className="link sm" style={{ display: 'block' }} onClick={() => { setPick(c); setQ(''); }}>{c.name} · {c.phone || c.email}</button>)}</>}
        </Field>
        <Field label={channel === 'email' ? 'Correo' : 'Celular (con indicativo si no es de Colombia)'}>
          <input className="input" value={address || (channel === 'email' ? pick?.email : pick?.phone) || ''} onChange={e => setAddress(e.target.value)} placeholder={channel === 'email' ? 'cliente@correo.com' : '300 123 4567'} />
        </Field>
        {channel === 'whatsapp' ? <Field label="Plantilla aprobada" hint="WhatsApp solo deja escribir primero con una plantilla aprobada por Meta. Cuando el cliente responda, se abre la ventana de 24 h para texto libre.">
          <select className="input" value={tpl} onChange={e => setTpl(e.target.value)}><option value="">Elige una plantilla…</option>{approved.map(x => <option key={x.id} value={x.id}>{x.name} · {x.category}</option>)}</select>
          {t && <p className="muted sm" style={{ whiteSpace: 'pre-line' }}>{render(t.body, vars)}</p>}
          {!approved.length && <p className="muted sm">No tienes plantillas aprobadas. Créalas en <a href="#/automatizaciones/plantillas">Plantillas de WhatsApp</a>.</p>}
        </Field> : <>
          {channel === 'email' && <Field label="Asunto"><input className="input" value={subject} onChange={e => setSubject(e.target.value)} /></Field>}
          <Field label="Mensaje"><textarea className="input" rows={4} value={text} onChange={e => setText(e.target.value)} /></Field>
        </>}
        {msg && <p className="muted sm" role="status">{msg}</p>}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}><Btn onClick={close}>Cancelar</Btn><Btn variant="primary" icon={Send} disabled={!ready || busy} onClick={go}>Enviar</Btn></div>
      </div>
    </div>
  );
}
