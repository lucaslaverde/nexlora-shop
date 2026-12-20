// Avisos al celular del dueño con ntfy (app gratis, sin cuenta): cada pedido o cotización
// que entra por la tienda publicada llega como notificación, aunque el panel esté cerrado.
// El servidor (trigger nx_notify en Supabase) envía el aviso; aquí solo se elige el tema.
import { orderMailPreview, sampleOrder } from '../commerce/mailPreview.js';
import React, { useState, useEffect } from 'react';
import { Bell, Copy, Send, Mail, KeyRound } from 'lucide-react';
import { rpc, errText } from '../server/client.js';
import { useStore } from '../store.jsx';
import { Card, Field, Toggle, Btn, Soon } from '../ui.jsx';

const newTopic = () => 'nexlora-' + Array.from(crypto.getRandomValues(new Uint8Array(18)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

export async function sendTest(topic, storeName) {
  const r = await fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic, title: `Prueba de ${storeName}`, message: 'Así te llegará cada pedido nuevo. ✅', tags: ['bell'] }) });
  if (!r.ok) throw new Error('ntfy respondió ' + r.status);
}

export default function NotifySettings() {
  const { state, mutate, server } = useStore();
  const n = state.settings.notify || {};
  const [msg, setMsg] = useState('');
  const set = fn => mutate(st => { st.settings.notify = { ...(st.settings.notify || {}) }; fn(st.settings.notify); });
  const enable = v => set(x => { x.enabled = v; if (v && !x.ntfyTopic) x.ntfyTopic = newTopic(); x.clickUrl = location.href.split('#')[0] + '#/pedidos'; });
  const test = async () => { setMsg('Enviando…'); try { await sendTest(n.ntfyTopic, state.settings.storeName); setMsg('Enviado. Si no te llegó, revisa que estés suscrito al tema exacto.'); } catch (e) { setMsg('No se pudo enviar: ' + e.message); } };
  return (
    <>
      <Card title={<span className="row" style={{ gap: 6 }}><Bell size={16} /> Avisos al celular</span>}>
        <div className="row between setting-row">
          <div><b>Avisarme de cada pedido y cotización</b><p className="muted sm">Te llega una notificación al celular apenas alguien compra o pide una cotización, aunque no tengas el panel abierto. Gratis, sin crear cuenta.</p></div>
          <Toggle checked={!!n.enabled} onChange={enable} />
        </div>
        {n.enabled && n.ntfyTopic && (
          <>
            <ol className="muted sm" style={{ lineHeight: 1.7, paddingLeft: 18 }}>
              <li>Instala la app <b>ntfy</b> (Play Store o App Store).</li>
              <li>Toca <b>+</b> («Suscribirse a un tema») y pega este nombre exacto:</li>
            </ol>
            <div className="row" style={{ gap: 8 }}>
              <input className="input mono" readOnly value={n.ntfyTopic} onFocus={e => e.target.select()} aria-label="Tema de avisos" />
              <Btn icon={Copy} onClick={() => navigator.clipboard?.writeText(n.ntfyTopic).then(() => setMsg('Copiado.'))}>Copiar</Btn>
              <Btn icon={Send} variant="primary" onClick={test}>Enviar prueba</Btn>
            </div>
            {msg && <p className="muted sm">{msg}</p>}
            <p className="muted sm">El nombre funciona como una clave: quien lo tenga puede leer los avisos. Por eso el aviso solo dice el número del pedido, el total, el nombre de pila, la ciudad y qué compró (nunca celular ni dirección). Si crees que alguien más lo vio, <a href="#/configuracion/notificaciones" onClick={e => { e.preventDefault(); set(x => { x.ntfyTopic = newTopic(); }); setMsg('Tema nuevo: vuelve a suscribirte en la app.'); }}>cambia el tema</a>.</p>
            {server.mode !== 'owner' && <p className="muted sm">Los avisos automáticos funcionan cuando la tienda está conectada al servidor (Configuración → Servidor y cuenta). La prueba sí funciona ya.</p>}
          </>
        )}
      </Card>
      <MailSettings />
    </>
  );
}

// Correos automáticos al cliente con Brevo (gratis hasta 300 al día): constancia del pedido,
// aviso de envío con la guía y acuse de cada PQR con su radicado. La clave de Brevo se guarda
// solo en el servidor (nunca viaja al navegador ni queda en el panel).
function MailSettings() {
  const { state, mutate, server } = useStore();
  const m = state.settings.mail || {};
  const owner = server.mode === 'owner' && server.shop?.id;
  const [key, setKey] = useState('');
  const [status, setStatus] = useState(null);
  const [msg, setMsg] = useState('');
  const [to, setTo] = useState(m.fromEmail || '');
  const set = patch => mutate(st => { st.settings.mail = { ...(st.settings.mail || {}), ...patch }; });
  useEffect(() => { if (owner) rpc('shop_secret_status', { p_shop: server.shop.id }).then(setStatus).catch(() => {}); }, [owner]);
  useEffect(() => { // la tienda pública que va en el botón «Ver mi pedido»
    if (owner && server.shop.slug && !state.settings.storeUrl) mutate(st => { st.settings.storeUrl = location.origin + location.pathname + '?tienda=' + server.shop.slug; });
  }, [owner]);
  const saveKey = async v => {
    setMsg('Guardando…');
    try { await rpc('set_shop_secret', { p_shop: server.shop.id, p_name: 'brevo_key', p_value: v }); setKey(''); setStatus(await rpc('shop_secret_status', { p_shop: server.shop.id })); setMsg(v ? 'Clave guardada en el servidor.' : 'Clave borrada.'); }
    catch (e) { setMsg('No se pudo: ' + errText(e)); }
  };
  const test = async () => {
    setMsg('Enviando prueba…');
    try {
      const id = await rpc('send_test_email', { p_shop: server.shop.id, p_to: to });
      if (!id) { setMsg('No se envió: revisa que esté activado, que el remitente sea un correo válido y que la clave esté guardada (guarda los cambios y espera unos segundos).'); return; }
      for (let i = 0; i < 8; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const r = await rpc('mail_status', { p_shop: server.shop.id, p_req: id });
        if (r?.status) { setMsg(r.status < 300 ? `Brevo lo aceptó ✅ Revisa ${to} (y la carpeta de spam la primera vez).` : `Brevo respondió ${r.status}: ${r.body}. Si dice «sender» falta verificar el remitente; si dice «key», la clave está mal.`); return; }
      }
      setMsg('Enviado a la cola; Brevo aún no responde. Revisa tu correo en un minuto.');
    } catch (e) { setMsg('No se pudo: ' + errText(e)); }
  };
  const keySet = status?.brevo_key?.set;
  return (
    <Card title={<span className="row" style={{ gap: 6 }}><Mail size={16} /> Correos al cliente</span>}>
      <div className="row between setting-row">
        <div><b>Enviar correos automáticos</b><p className="muted sm">Constancia del pedido (la ley exige darla), aviso cuando sale con la guía y acuse de cada PQR con su número de radicado. Usa Brevo: gratis hasta 300 correos al día.</p></div>
        <Toggle checked={!!m.enabled} onChange={v => set({ enabled: v })} />
      </div>
      {m.enabled && <>
        <ol className="muted sm" style={{ lineHeight: 1.7, paddingLeft: 18 }}>
          <li>Crea tu cuenta gratis en <a className="link" href="https://www.brevo.com/es/" target="_blank" rel="noopener">brevo.com</a> (tú mismo: pide tu correo y celular).</li>
          <li>En Brevo: <b>Remitentes, dominios e IP dedicadas → Remitentes → Añadir</b> y verifica el correo que usarás (te llega un código).</li>
          <li>En Brevo: <b>SMTP y API → Claves API → Generar</b>. Copia la clave (empieza por <span className="mono">xkeysib-</span>) y pégala abajo.</li>
          <li>Con dominio propio (opcional), autentícalo en Brevo para que nunca caiga en spam.</li>
        </ol>
        <div className="grid-2">
          <Field label="Correo remitente (verificado en Brevo)"><input className="input" type="email" value={m.fromEmail || ''} onChange={e => set({ fromEmail: e.target.value.trim() })} placeholder="pedidos@tutienda.com" /></Field>
          <Field label="Nombre del remitente"><input className="input" value={m.fromName || ''} onChange={e => set({ fromName: e.target.value })} placeholder={state.settings.storeName} /></Field>
          <Field label="Responder a (opcional)" hint="Donde te llegan las respuestas de los clientes."><input className="input" type="email" value={m.replyTo || ''} onChange={e => set({ replyTo: e.target.value.trim() })} /></Field>
          <Field label="Dirección pública de la tienda" hint="Para el botón «Ver mi pedido» del correo."><input className="input" value={state.settings.storeUrl || ''} onChange={e => mutate(st => { st.settings.storeUrl = e.target.value.trim(); })} placeholder="https://…/?tienda=mi-tienda" /></Field>
        </div>
        {!owner ? <p className="muted sm">Para guardar la clave y enviar correos, conecta la tienda al servidor (Configuración → Servidor y cuenta).</p> : <>
          <Field label={<span className="row" style={{ gap: 6 }}><KeyRound size={14} /> Clave API de Brevo {keySet && <span className="badge green">guardada {status.brevo_key.hint}</span>}</span>} hint="Se guarda solo en el servidor: nadie la puede leer desde el navegador, ni siquiera tú desde el panel.">
            <div className="row" style={{ gap: 8 }}>
              <input className="input mono" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder={keySet ? 'Pega una clave nueva para cambiarla' : 'xkeysib-…'} />
              <Btn variant="primary" disabled={!key.trim()} onClick={() => saveKey(key.trim())}>Guardar clave</Btn>
              {keySet && <Btn onClick={() => saveKey('')}>Borrar</Btn>}
            </div>
          </Field>
          <div className="row" style={{ gap: 8 }}>
            <input className="input" type="email" value={to} onChange={e => setTo(e.target.value)} placeholder="tu correo para la prueba" aria-label="Correo de prueba" />
            <Btn icon={Send} disabled={!keySet || !/\S+@\S+\.\S+/.test(to)} onClick={test}>Enviar prueba</Btn>
          </div>
        </>}
        {msg && <p className="muted sm">{msg}</p>}
        <details className="mail-preview"><summary>Ver cómo llega el correo «Recibimos tu pedido» (ejemplo, no se envía)</summary>
          <iframe title="Vista previa del correo" sandbox="" srcDoc={orderMailPreview(state.settings, sampleOrder(state))} style={{ width: '100%', height: 520, border: '1px solid var(--line, #e5e5ea)', borderRadius: 12, background: '#fff', marginTop: 8 }} />
        </details>
      </>}
    </Card>
  );
}
