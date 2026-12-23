// Configuración → Canales: WhatsApp (botón con tu número u oficial con la API de Meta), SMS (Twilio),
// correo (Brevo) y respuestas automáticas. Los tokens se guardan solo en el servidor (shop_secrets).
import React, { useEffect, useState } from 'react';
import { MessageCircle, MessageSquare, Mail, Bot, Copy, KeyRound, CheckCircle2, AlertTriangle, Plus, Trash2, Globe, Users, Sparkles, MessagesSquare, ExternalLink, Phone, Search } from 'lucide-react';
import { useStore } from '../store.jsx';
import { rpc, errText } from '../server/client.js';
import { Card, Field, Toggle, Btn, Badge } from '../ui.jsx';
import { webhookUrl, channelStatus, twilioNumbers, NEXO } from './api.js';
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

// Conseguir número: busca líneas reales disponibles en Twilio, muestra el precio por mes y compra con
// doble confirmación. El número comprado queda apuntando a Nexo (sus SMS entran a Conversaciones).
const COUNTRIES = [['US', 'Estados Unidos'], ['CA', 'Canadá'], ['MX', 'México'], ['CO', 'Colombia'], ['CL', 'Chile'], ['PE', 'Perú'], ['AR', 'Argentina'], ['BR', 'Brasil'], ['ES', 'España'], ['GB', 'Reino Unido'], ['PR', 'Puerto Rico']];
const KINDS = [['local', 'Local'], ['mobile', 'Móvil'], ['tollfree', 'Gratuito (800)']];
const money = p => p ? `${p.unit === 'USD' ? 'US$' : p.unit + ' '}${p.month.toFixed(2)} al mes` : '';
export function NumberShop({ shop, current, onUse }) {
  const [q, setQ] = useState({ country: 'US', kind: 'local', contains: '' });
  const [found, setFound] = useState(null); const [mine, setMine] = useState(null);
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [sure, setSure] = useState('');
  const run = async (key, fn) => { setBusy(key); setMsg(''); try { await fn(); } catch (e) { setMsg(e.message); } finally { setBusy(''); } };
  const loadMine = () => run('mine', async () => setMine((await twilioNumbers(shop, 'numbers-mine')).numbers));
  useEffect(() => { loadMine(); }, [shop.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const search = () => run('search', async () => { setSure(''); setFound(await twilioNumbers(shop, 'numbers-search', q)); });
  const buy = n => run('buy:' + n.phone, async () => {
    const out = await twilioNumbers(shop, 'numbers-buy', { phone: n.phone, confirm: n.phone });
    onUse(out.number.phone); setSure(''); setFound(f => f && { ...f, numbers: f.numbers.filter(x => x.phone !== n.phone) });
    setMsg(`Listo: ${out.number.phone} es tuyo y ya quedó conectado a Nexo.`); setMine((await twilioNumbers(shop, 'numbers-mine')).numbers);
  });
  const link = n => run('link:' + n.sid, async () => { await twilioNumbers(shop, 'numbers-link', { sid: n.sid }); onUse(n.phone); setMine((await twilioNumbers(shop, 'numbers-mine')).numbers); });
  const caps = n => [n.sms && 'SMS', n.mms && 'MMS', n.voice && 'Llamadas'].filter(Boolean).join(' · ');
  return (
    <div className="nx-numbers">
      <h4 className="row" style={{ gap: 6 }}><Phone size={15} /> Conseguir número</h4>
      <p className="muted sm">Números reales que Twilio te alquila por mes, a tu nombre. Nexo no inventa números: cada uno es una línea de verdad y queda conectado solo, sin pegar URLs.</p>
      {mine?.length > 0 && <>
        <b className="sm">Tus números en Twilio</b>
        {mine.map(n => (
          <div key={n.sid} className="nx-num">
            <div><span className="mono">{n.phone}</span> <span className="muted sm">{n.name} · {caps(n)}</span></div>
            <div className="row" style={{ gap: 6 }}>
              {n.phone === current ? <Badge tone="green"><CheckCircle2 size={12} /> En uso</Badge> : <Btn disabled={!!busy} onClick={() => n.linked ? onUse(n.phone) : link(n)}>{busy === 'link:' + n.sid ? 'Conectando…' : 'Usar este'}</Btn>}
              {n.linked === false && n.phone === current && <Btn disabled={!!busy} onClick={() => link(n)}>Conectar a Nexo</Btn>}
            </div>
          </div>
        ))}
      </>}
      <div className="grid-3" style={{ marginTop: 8 }}>
        <Field label="País"><select className="input" value={q.country} onChange={e => setQ({ ...q, country: e.target.value })}>{COUNTRIES.map(([c, l]) => <option key={c} value={c}>{l}</option>)}</select></Field>
        <Field label="Tipo"><select className="input" value={q.kind} onChange={e => setQ({ ...q, kind: e.target.value })}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Que contenga (opcional)"><input className="input mono" value={q.contains} onChange={e => setQ({ ...q, contains: e.target.value.replace(/[^\d*]/g, '') })} placeholder="ej. 305" /></Field>
      </div>
      <Btn icon={Search} variant="primary" disabled={!!busy} onClick={search}>{busy === 'search' ? 'Buscando…' : 'Buscar números'}</Btn>
      {msg && <p className="sm nx-num-msg" role="status">{msg}</p>}
      {found && (found.numbers.length ? <>
        {found.price && <p className="muted sm">Precio de Twilio para este tipo: <b>{money(found.price)}</b>, más lo que cobra cada SMS.</p>}
        {found.numbers.map(n => (
          <div key={n.phone} className="nx-num">
            <div><span className="mono">{n.phone}</span> <span className="muted sm">{n.place || n.country} · {caps(n)}{n.address !== 'none' ? ' · pide dirección registrada' : ''}</span></div>
            {sure === n.phone
              ? <div className="row" style={{ gap: 6 }}><Btn variant="primary" disabled={!!busy} onClick={() => buy(n)}>{busy === 'buy:' + n.phone ? 'Comprando…' : `Sí, comprar${found.price ? ' por ' + money(found.price) : ''}`}</Btn><Btn onClick={() => setSure('')}>Cancelar</Btn></div>
              : <Btn disabled={!!busy} onClick={() => setSure(n.phone)}>Comprar</Btn>}
          </div>
        ))}
      </> : <p className="muted sm">No hay números con SMS de ese tipo ahí. Prueba otro tipo u otro país (Colombia casi siempre pide documentos en Twilio).</p>)}
      <p className="muted sm">¿También para WhatsApp oficial? En Meta → WhatsApp Manager → <b>Agregar número</b>, escribe este número y elige recibir el código por SMS: el código te llegará aquí, a Conversaciones. Con la API oficial de Meta no te bloquean por usar Nexo (sí si mandas spam).</p>
    </div>
  );
}

// Modo solo responder (gratis): sin plantillas ni difusiones por WhatsApp y con tope mensual para no pasar
// del cupo gratis de Meta. El servidor es quien lo hace cumplir (también a la IA y las respuestas automáticas).
export function FreeMode({ W, ping, set }) {
  const on = !!W.replyOnly; const cap = W.freeCap !== false;
  const limit = Math.min(100000, Math.max(1, Math.floor(Number(W.freeLimit) || 1000)));
  const used = ping?.waMonth; const pct = used == null ? 0 : Math.min(100, Math.round(used / limit * 100));
  const upd = patch => set(n => { n.whatsapp = { ...n.whatsapp, ...patch }; });
  return (
    <div className={'nx-free' + (on ? ' on' : '')}>
      <Row title="Modo solo responder (gratis)" text="Solo contestas a quien te escribe. Se apagan las plantillas y las difusiones por WhatsApp, que son lo que Meta cobra." checked={on} onChange={v => upd({ replyOnly: v })} />
      {on && <>
        <ol className="muted sm nx-steps">
          <li><b>Número:</b> usa tu WhatsApp Business actual con «coexistencia» (sigue funcionando en tu celular) o una <b>SIM prepago</b> nueva: cuesta unos pocos miles de pesos y Meta confía en ella. Evita números de apps gratis: Meta los bloquea.</li>
          <li>Conéctalo arriba con los pasos de WhatsApp oficial. Registrar el número en la API no cuesta nada.</li>
          <li>Listo: lo que te escriban entra a Conversaciones y tus respuestas, las automáticas y las de la IA salen gratis hasta el tope del mes.</li>
        </ol>
        <Row title="Pausar al llegar al tope" text="Si se acaba el cupo gratis del mes, Nexo deja de enviar por WhatsApp hasta el día 1 (los mensajes siguen entrando). Así nunca te llega un cobro sorpresa." checked={cap} onChange={v => upd({ freeCap: v })} />
        {cap && <Field label="Respuestas gratis al mes" hint="Meta regala unas 1.000 por número al mes (puede cambiar: revisa su página de precios).">
          <input className="input" type="number" min="1" value={W.freeLimit ?? 1000} onChange={e => upd({ freeLimit: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} style={{ maxWidth: 140 }} />
        </Field>}
      </>}
      {used != null && <div className="nx-meter" role="status">
        <div className="row between sm"><span>Respuestas por WhatsApp este mes</span><b>{used.toLocaleString('es-CO')} de {limit.toLocaleString('es-CO')}</b></div>
        <div className="nx-bar"><i style={{ width: pct + '%' }} className={pct >= 90 ? 'hot' : pct >= 70 ? 'warm' : ''} /></div>
        {pct >= 100 ? <p className="sm warn-t">Llegaste al tope{on && cap ? ': WhatsApp quedó en pausa hasta el día 1.' : '.'}</p> : pct >= 80 && <p className="sm warn-t">Vas en el {pct} % del cupo gratis.</p>}
      </div>}
    </div>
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
  const W = N.whatsapp || {}; const T = N.sms || {}; const E = N.email || {}; const FB = N.messenger || {}; const IG = N.instagram || {};
  const AI = N.ai || {}; const setAI = fn => set(n => { n.ai = { ...(n.ai || {}) }; fn(n.ai); });
  const AI_CH = [['web', 'Chat de la tienda'], ['whatsapp', 'WhatsApp'], ['messenger', 'Messenger'], ['instagram', 'Instagram']];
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
        <FreeMode W={W} ping={ping} set={set} />
        <p className="muted sm">Reglas de WhatsApp que {NEXO.name} ya respeta: texto libre solo hasta 24 h después del último mensaje del cliente; después, plantillas aprobadas (<a href="#/automatizaciones/plantillas">Plantillas de WhatsApp</a>; en cada una pon el nombre exacto que tiene en Meta). Los mensajes que te llegan son gratis; las plantillas y difusiones tienen costo según Meta.</p>
      </Card>

      <Card title={<span className="row" style={{ gap: 6 }}><Users size={16} /> Nexo Web · tu equipo y tus clientes</span>}>
        <p className="muted sm">Nexo Web es la app tipo WhatsApp Web: tú y tu equipo atienden todos los chats juntos (asignar, notas internas, etiquetas, tareas, difusiones), y tus clientes ven ahí todas sus conversaciones con tu tienda. Funciona en el computador y en el celular (se puede instalar como app) y avisa cada mensaje nuevo.</p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <a className="btn primary" href="./nexo.html" target="_blank" rel="noopener"><ExternalLink size={15} /> Abrir Nexo Web</a>
          {owner?.code && <span className="badge">Código de tu tienda: <b className="mono">{owner.code}</b></span>}
        </div>
        {owner?.code && <Field label="Enlace para que los clientes te escriban (también como QR en Nexo Web → Equipo)"><CopyBox value={`${location.origin}${location.pathname.replace(/[^/]*$/, '')}nexo.html#/tienda/${owner.code}`} label="Enlace al chat de la tienda" /></Field>}
        <p className="muted sm">Para sumar asesores: Nexo Web → <b>Equipo y tienda</b> → crear invitación (enlace o QR de un solo uso, vence en 7 días). En el computador puedes entrar escaneando un QR con tu celular, sin escribir la clave.</p>
      </Card>

      <Card title={<span className="row" style={{ gap: 6 }}><MessagesSquare size={16} /> Messenger e Instagram <Ok on={ping?.messenger} /></span>}>
        <p className="muted sm">Los mensajes de tu página de Facebook y de tu Instagram profesional entran a la misma bandeja y respondes desde {NEXO.name}. Usa la misma app de Meta que WhatsApp.</p>
        <ol className="muted sm nx-steps">
          <li>En tu app de Meta agrega los productos <b>Messenger</b> e <b>Instagram</b> (la cuenta de Instagram debe ser profesional y estar unida a tu página).</li>
          <li>Genera un <b>token de página</b> (permisos <span className="mono">pages_messaging</span> e <span className="mono">instagram_manage_messages</span>) y pégalo abajo.</li>
          <li>En Webhooks de Messenger e Instagram usa la <b>misma URL y token de verificación</b> de WhatsApp y suscríbete a <span className="mono">messages</span>.</li>
        </ol>
        <div className="grid-2">
          <Field label="Identificador de la página de Facebook"><input className="input mono" value={FB.pageId || ''} onChange={e => set(n => { n.messenger = { ...n.messenger, pageId: e.target.value.replace(/\D/g, '') }; })} placeholder="1234567890" /></Field>
          <Field label="Identificador de la cuenta de Instagram"><input className="input mono" value={IG.igId || ''} onChange={e => set(n => { n.instagram = { ...n.instagram, igId: e.target.value.replace(/\D/g, '') }; })} placeholder="17841400000000000" /></Field>
        </div>
        {owner ? <Secret shop={owner} name="fb_page_token" label="Token de la página" placeholder="EAAG…" hint="Se guarda solo en el servidor." status={status} reload={() => { reload(); check(); }} />
          : <p className="muted sm">Primero conecta la tienda al servidor (Configuración → Servidor y cuenta).</p>}
      </Card>

      <Card title={<span className="row" style={{ gap: 6 }}><Sparkles size={16} /> IA de {NEXO.name} (Claude) <Ok on={ping?.ai} text="Activa" /></span>}>
        <p className="muted sm">Contesta sola cuando nadie del equipo está atendiendo, con tu catálogo publicado (precios y existencias). Si el cliente pide una persona o la IA no sabe, marca el chat como <b>pendiente</b> con la etiqueta «asesor» y te avisa. Cuando alguien del equipo responde, la IA se calla en ese chat.</p>
        <Row title="Activar la IA" text="Necesita una clave de Claude (console.anthropic.com → API keys). Cuesta poco por mensaje y tú pones los límites." checked={!!AI.on} onChange={v => setAI(a => { a.on = v; })} />
        {AI.on && <>
          <Field label="En qué canales contesta"><div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>{AI_CH.map(([k, l]) => { const cur = AI.channels?.length ? AI.channels : AI_CH.map(x => x[0]); return <label key={k} className="row" style={{ gap: 6 }}><input type="checkbox" checked={cur.includes(k)} onChange={e => setAI(a => { const c = new Set(cur); e.target.checked ? c.add(k) : c.delete(k); a.channels = [...c]; })} /> {l}</label>; })}</div></Field>
          <Field label="Instrucciones para la IA" hint="Cómo hablar, qué ofrecer, qué no prometer. Ej.: «Tutea, sé breve, ofrece envío gratis desde $150.000, no des descuentos».">
            <textarea className="input" rows={4} maxLength={2000} value={AI.instructions || ''} onChange={e => setAI(a => { a.instructions = e.target.value; })} />
          </Field>
          <div className="grid-2">
            <Field label="Máximo de respuestas por chat al día"><input className="input" type="number" min={1} max={100} value={AI.maxPerThread ?? 15} onChange={e => setAI(a => { a.maxPerThread = Math.max(1, Math.min(100, Number(e.target.value) || 15)); })} /></Field>
            <Field label="Máximo de respuestas de la tienda al día"><input className="input" type="number" min={10} max={5000} value={AI.maxPerDay ?? 500} onChange={e => setAI(a => { a.maxPerDay = Math.max(10, Math.min(5000, Number(e.target.value) || 500)); })} /></Field>
          </div>
          {owner ? <Secret shop={owner} name="ai_key" label="Clave de Claude" placeholder="sk-ant-…" hint="Se guarda solo en el servidor: ni tu equipo la puede ver." status={status} reload={() => { reload(); check(); }} />
            : <p className="muted sm">Primero conecta la tienda al servidor (Configuración → Servidor y cuenta).</p>}
          <p className="muted sm">Con la IA activa en el chat de la tienda, el asistente del navegador deja de responder para no contestar dos veces.</p>
        </>}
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
          <Field label="URL para «A message comes in»" hint="Los números que compres desde aquí ya quedan con esta URL."><CopyBox value={webhookUrl(owner.slug, 'sms')} label="URL de SMS" /></Field>
          {/^AC[0-9a-fA-F]{32}$/.test(T.sid || '') && status?.twilio_token?.set
            ? <NumberShop shop={owner} current={T.from || ''} onUse={phone => set(n => { n.sms = { ...n.sms, from: phone }; })} />
            : <p className="muted sm"><Phone size={13} /> Cuando guardes el Account SID y el Auth Token podrás <b>buscar y comprar números</b> aquí mismo.</p>}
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
