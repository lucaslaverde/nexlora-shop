// Configuración → Canales: WhatsApp (botón con tu número u oficial con la API de Meta), SMS (Twilio),
// correo (Brevo) y respuestas automáticas. Los tokens se guardan solo en el servidor (shop_secrets).
import React, { useEffect, useState } from 'react';
import { MessageCircle, MessageSquare, Mail, Bot, Copy, KeyRound, CheckCircle2, AlertTriangle, Plus, Trash2, Globe } from 'lucide-react';
import { useStore } from '../store.jsx';
import { rpc, errText } from '../server/client.js';
import { Card, Field, Toggle, Btn, Badge } from '../ui.jsx';
import { webhookUrl, channelStatus, NEXO } from './api.js';
import { DEFAULT_AUTO, autoReplies, isOpen } from '../../supabase/functions/_shared/auto.js';
import { uid } from '../seed.js';
import './nexo.css';

const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const Row = ({ title, text, checked, onChange }) => <div className="row between setting-row"><div><b>{title}</b>{text && <p className="muted sm">{text}</p>}</div><Toggle checked={checked} onChange={onChange} label={title} /></div>;
const DAYS = [[1, 'L'], [2, 'M'], [3, 'X'], [4, 'J'], [5, 'V'], [6, 'S'], [7, 'D']];

function CopyBox({ value, label }) {
  const [ok, setOk] = useState(false);
  return <div className="row" style={{ gap: 8 }}><input className="input mono" readOnly value={value} onFocus={e => e.target.select()} aria-label={label} /><Btn icon={Copy} onClick={() => navigator.clipboard?.writeText(value).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })}>{ok ? 'Copiado' : 'Copiar'}</Btn></div>;
}

function Secret({ shop, name, label, hint, placeholder, status, reload }) {
  const [v, setV] = useState(''); const [msg, setMsg] = useState('');
  const isSet = status?.[name]?.set;
  const save = async val => { setMsg('Guardando…'); try { await rpc('set_shop_secret', { p_shop: shop.id, p_name: name, p_value: val }); setV(''); setMsg(val ? 'Guardado en el servidor.' : 'Borrado.'); reload(); } catch (e) { setMsg(errText(e)); } };
  return (
    <Field label={<span className="row" style={{ gap: 6 }}><KeyRound size={14} /> {label} {isSet && <span className="badge green">guardado {status[name].hint}</span>}</span>} hint={msg || hint}>
      <div className="row" style={{ gap: 8 }}>
        <input className="input mono" type="password" autoComplete="off" value={v} onChange={e => setV(e.target.value)} placeholder={isSet ? 'Pega uno nuevo para cambiarlo' : placeholder} />
        <Btn variant="primary" disabled={!v.trim()} onClick={() => save(v.trim())}>Guardar</Btn>
        {isSet && <Btn onClick={() => save('')}>Borrar</Btn>}
      </div>
    </Field>
  );
}

export default function ChannelSettings() {
  const { state, mutate, server } = useStore();
  const S = state.settings; const N = S.nexo || {};
  const owner = server.mode === 'owner' && server.shop?.id ? server.shop : null;
  const [status, setStatus] = useState(null); const [ping, setPing] = useState(null);
  const set = fn => mutate(st => { st.settings.nexo = structuredClone(st.settings.nexo || {}); fn(st.settings.nexo); });
  const reload = () => owner && rpc('shop_secret_status', { p_shop: owner.id }).then(setStatus).catch(() => {});
  const check = () => owner && channelStatus(owner).then(setPing).catch(e => setPing({ error: e.message }));
  useEffect(() => { reload(); check(); }, [owner?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!N.whatsapp?.verify) set(n => { n.whatsapp = { ...(n.whatsapp || {}), verify: rand(24) }; }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const W = N.whatsapp || {}; const T = N.sms || {}; const E = N.email || {};
  const auto = N.auto || DEFAULT_AUTO;
  const setAuto = fn => set(n => { n.auto = structuredClone(n.auto || DEFAULT_AUTO); fn(n.auto); });
  const waNumber = String(S.checkout?.whatsapp || state.apps?.whatsapp?.phone || '');
  const A = S.assistant || {};
  const Ok = ({ on, text }) => on ? <Badge tone="green"><CheckCircle2 size={12} /> {text || 'Conectado'}</Badge> : <Badge tone="gray">Sin conectar</Badge>;
  const [probe, setProbe] = useState('Hola, ¿cuánto vale el envío?');
  const sim = autoReplies(auto, probe, { first: true, vars: { nombre: 'Ana', tienda: S.storeName, enlace: S.storeUrl || location.origin + location.pathname + '#/tienda' } });
  return (
    <>
      <Card title={<span className="row" style={{ gap: 6 }}><Globe size={16} /> {NEXO.name} · cómo te escriben tus clientes</span>}>
        <p className="muted sm">Todo llega a <a href="#/conversaciones">Conversaciones</a>: el chat de la tienda, WhatsApp, SMS y correo, con el historial del cliente, tareas y pipelines. Tú respondes desde un solo lugar y le llega por el canal donde escribió.</p>
        <Row title="Botón de chat en la tienda" text="La burbuja «¿Te ayudo?». Al tocarla, el cliente elige WhatsApp o el chat aquí mismo." checked={!!A.enabled} onChange={v => mutate(st => { st.settings.assistant = { ...st.settings.assistant, enabled: v }; })} />
        {A.enabled && <Field label="Al tocar la burbuja">
          <select className="input" value={A.launcher || 'elegir'} onChange={e => mutate(st => { st.settings.assistant = { ...st.settings.assistant, launcher: e.target.value }; })}>
            <option value="elegir">Que el cliente elija: WhatsApp o chat aquí</option>
            <option value="solo-chat">Abrir directo el chat aquí (WhatsApp como opción abajo)</option>
          </select>
        </Field>}
        <Field label="Número de WhatsApp de la tienda (para el botón)" hint="El que abre la conversación en WhatsApp. Es el mismo del checkout.">
          <input className="input" value={waNumber} onChange={e => mutate(st => { st.settings.checkout = { ...st.settings.checkout, whatsapp: e.target.value.replace(/[^\d+ ]/g, '') }; })} placeholder="57 300 123 4567" />
        </Field>
        {owner && <p className="muted sm">Estado del servidor de mensajes: {ping?.error ? <span className="warn-t"><AlertTriangle size={13} /> {ping.error}</span> : ping ? 'listo ✅' : 'revisando…'}</p>}
      </Card>

      <Card title={<span className="row" style={{ gap: 6 }}><MessageCircle size={16} /> WhatsApp oficial (API de Meta) <Ok on={ping?.whatsapp} /></span>}>
        <p className="muted sm">Con esto le respondes al cliente <b>desde tu número</b> sin abrir el celular: los mensajes entran y salen por {NEXO.name}, con vistos, plantillas y respuestas automáticas 24/7. Es la vía oficial de WhatsApp Business (la usan las empresas; no te bloquean el número).</p>
        <ol className="muted sm nx-steps">
          <li>Entra a <a className="link" href="https://business.facebook.com" target="_blank" rel="noopener">business.facebook.com</a> y crea (o usa) tu portafolio comercial. Verifica la empresa cuando te lo pida.</li>
          <li>En <a className="link" href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com</a> → <b>Crear app</b> → tipo <b>Empresa</b> → agrega el producto <b>WhatsApp</b>.</li>
          <li>En WhatsApp → <b>Configuración de la API</b>, agrega tu número y verifícalo con el código por SMS. <b>Ojo:</b> si hoy usas ese número en la app de WhatsApp Business, Meta te ofrece conectarlo sin perder la app («coexistencia»); con WhatsApp normal hay que pasar el número a la API.</li>
          <li>Copia el <b>Identificador del número de teléfono</b> y pégalo abajo.</li>
          <li>En Configuración del negocio → <b>Usuarios del sistema</b>, crea uno con permiso <span className="mono">whatsapp_business_messaging</span>, genera un <b>token permanente</b> y pégalo abajo.</li>
          <li>En la app → Configuración → Básica, copia la <b>Clave secreta de la app</b> y pégala abajo.</li>
          <li>En WhatsApp → <b>Configuración → Webhook</b>, pega la URL y el token de verificación de abajo, y suscríbete al campo <span className="mono">messages</span>.</li>
        </ol>
        <div className="grid-2">
          <Field label="Identificador del número de teléfono"><input className="input mono" value={W.phoneId || ''} onChange={e => set(n => { n.whatsapp = { ...n.whatsapp, phoneId: e.target.value.replace(/\D/g, '') }; })} placeholder="1234567890123456" /></Field>
          <Field label="Identificador de la cuenta de WhatsApp Business (opcional)"><input className="input mono" value={W.wabaId || ''} onChange={e => set(n => { n.whatsapp = { ...n.whatsapp, wabaId: e.target.value.replace(/\D/g, '') }; })} /></Field>
        </div>
        {owner ? <>
          <Secret shop={owner} name="wa_token" label="Token permanente" placeholder="EAAG…" hint="Se guarda solo en el servidor: nadie lo puede leer desde el navegador." status={status} reload={() => { reload(); check(); }} />
          <Secret shop={owner} name="wa_app_secret" label="Clave secreta de la app" placeholder="32 caracteres" hint="Con ella comprobamos que cada mensaje que entra viene de verdad de Meta." status={status} reload={reload} />
          <Field label="URL del webhook (pégala en Meta)"><CopyBox value={webhookUrl(owner.slug)} label="URL del webhook" /></Field>
          <Field label="Token de verificación (pégalo en Meta)"><CopyBox value={W.verify || ''} label="Token de verificación" /></Field>
        </> : <p className="muted sm">Para conectar WhatsApp oficial, primero conecta la tienda al servidor (Configuración → Servidor y cuenta).</p>}
        <p className="muted sm">Reglas de WhatsApp que {NEXO.name} ya respeta: texto libre solo hasta 24 h después del último mensaje del cliente; después, plantillas aprobadas (<a href="#/automatizaciones/plantillas">Plantillas de WhatsApp</a>; en cada una pon el nombre exacto que tiene en Meta). Las conversaciones que inicia el cliente son gratis; las plantillas de marketing tienen costo según Meta.</p>
      </Card>

      <Card title={<span className="row" style={{ gap: 6 }}><Bot size={16} /> Respuestas automáticas</span>}>
        <p className="muted sm">Funcionan aunque tengas el panel cerrado (WhatsApp y SMS las envía el servidor). Si un asesor respondió hace menos de 30 minutos, el robot no se mete. Además, el asistente con IA sigue respondiendo en el chat de la tienda (<a href="#/asistente">Asistente de chat</a>).</p>
        <Row title="Bienvenida" text="Al primer mensaje de alguien nuevo." checked={!!auto.welcome?.on} onChange={v => setAuto(a => { a.welcome.on = v; })} />
        {auto.welcome?.on && <textarea className="input" rows={2} value={auto.welcome.text} onChange={e => setAuto(a => { a.welcome.text = e.target.value; })} />}
        <Row title="Fuera de horario" text={`Ahora mismo: ${isOpen(auto.away) ? 'abiertos' : 'fuera de horario'}.`} checked={!!auto.away?.on} onChange={v => setAuto(a => { a.away.on = v; })} />
        {auto.away?.on && <>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {DAYS.map(([d, l]) => <button key={d} className={'nx-day' + ((auto.away.days || []).includes(d) ? ' on' : '')} onClick={() => setAuto(a => { const s = new Set(a.away.days || []); s.has(d) ? s.delete(d) : s.add(d); a.away.days = [...s].sort(); })} aria-pressed={(auto.away.days || []).includes(d)}>{l}</button>)}
            <input className="input sm" type="time" value={auto.away.from} onChange={e => setAuto(a => { a.away.from = e.target.value; })} aria-label="Abre" style={{ width: 110 }} /> a
            <input className="input sm" type="time" value={auto.away.to} onChange={e => setAuto(a => { a.away.to = e.target.value; })} aria-label="Cierra" style={{ width: 110 }} />
          </div>
          <textarea className="input" rows={2} value={auto.away.text} onChange={e => setAuto(a => { a.away.text = e.target.value; })} />
        </>}
        <div className="ib-ch" style={{ marginTop: 12 }}>Palabras clave</div>
        {(auto.keywords || []).map((k, i) => (
          <div key={k.id || i} className="nx-kw">
            <Toggle checked={k.on !== false} onChange={v => setAuto(a => { a.keywords[i].on = v; })} label="Activa" />
            <input className="input sm" value={(k.words || []).join(', ')} onChange={e => setAuto(a => { a.keywords[i].words = e.target.value.split(',').map(w => w.trim()).filter(Boolean); })} placeholder="precio, cuánto vale" aria-label="Palabras" />
            <textarea className="input sm" rows={2} value={k.reply} onChange={e => setAuto(a => { a.keywords[i].reply = e.target.value; })} aria-label="Respuesta" />
            <button className="icon-btn" aria-label="Quitar" onClick={() => setAuto(a => { a.keywords.splice(i, 1); })}><Trash2 size={14} /></button>
          </div>
        ))}
        <Btn icon={Plus} onClick={() => setAuto(a => { (a.keywords ||= []).push({ id: uid('kw'), on: true, words: [], reply: '' }); })}>Agregar palabra clave</Btn>
        <p className="muted sm">Variables: {'{{nombre}}'}, {'{{tienda}}'}, {'{{enlace}}'} (la dirección de tu tienda).</p>
        <Field label="Pruébalo: escribe como si fueras un cliente nuevo">
          <input className="input" value={probe} onChange={e => setProbe(e.target.value)} />
        </Field>
        <div className="nx-sim">{sim.length ? sim.map(r => <div key={r.key} className="bubble tienda"><div className="bubble-tag">{r.kind}</div>{r.text}</div>) : <p className="muted sm">Con ese mensaje no saldría ninguna respuesta automática.</p>}</div>
      </Card>

      <Card title={<span className="row" style={{ gap: 6 }}><MessageSquare size={16} /> SMS (Twilio) <Ok on={ping?.sms} /></span>}>
        <p className="muted sm">Para clientes sin WhatsApp o avisos importantes. Twilio cobra por mensaje (revisa su tarifa para Colombia).</p>
        <ol className="muted sm nx-steps">
          <li>Crea tu cuenta en <a className="link" href="https://www.twilio.com" target="_blank" rel="noopener">twilio.com</a> y compra un número con SMS.</li>
          <li>Copia el <b>Account SID</b> y el <b>Auth Token</b> de la consola y pégalos abajo.</li>
          <li>En el número → <b>Messaging → A message comes in</b>, pega la URL de abajo (método POST).</li>
        </ol>
        <div className="grid-2">
          <Field label="Account SID"><input className="input mono" value={T.sid || ''} onChange={e => set(n => { n.sms = { ...n.sms, sid: e.target.value.trim() }; })} placeholder="AC…" /></Field>
          <Field label="Número de Twilio"><input className="input mono" value={T.from || ''} onChange={e => set(n => { n.sms = { ...n.sms, from: e.target.value.replace(/[^\d+]/g, '') }; })} placeholder="+1…" /></Field>
        </div>
        {owner && <>
          <Secret shop={owner} name="twilio_token" label="Auth Token" placeholder="32 caracteres" hint="Con él enviamos y comprobamos la firma de cada SMS que entra." status={status} reload={() => { reload(); check(); }} />
          <Field label="URL para «A message comes in»"><CopyBox value={webhookUrl(owner.slug, 'sms')} label="URL de SMS" /></Field>
        </>}
      </Card>

      <Card title={<span className="row" style={{ gap: 6 }}><Mail size={16} /> Correo <Ok on={ping?.email} /></span>}>
        <p className="muted sm">Para responder correos desde la bandeja se usa la misma cuenta de Brevo de los correos automáticos (<a href="#/configuracion/notificaciones">Notificaciones</a>).</p>
        <Row title="Recibir correos en la bandeja" text="Los correos que te escriban los clientes entran como conversaciones." checked={!!E.inbound} onChange={v => set(n => { n.email = { ...n.email, inbound: v, inboundKey: n.email?.inboundKey || rand(32) }; })} />
        {E.inbound && owner && <>
          <ol className="muted sm nx-steps">
            <li>En Brevo → <b>Inbound parsing</b>, agrega tu dominio de respuestas (por ejemplo <span className="mono">respuestas.tutienda.com</span>) con el registro MX que te indica.</li>
            <li>Como URL del webhook pega esta (lleva una clave; no la compartas):</li>
          </ol>
          <CopyBox value={webhookUrl(owner.slug, 'correo') + '&k=' + E.inboundKey} label="URL de correo entrante" />
          <p className="muted sm">Luego pon esa dirección como «Responder a» en Notificaciones, y las respuestas de tus clientes llegarán aquí.</p>
        </>}
      </Card>
    </>
  );
}
