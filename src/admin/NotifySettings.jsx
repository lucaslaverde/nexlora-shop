// Avisos al celular del dueño con ntfy (app gratis, sin cuenta): cada pedido o cotización
// que entra por la tienda publicada llega como notificación, aunque el panel esté cerrado.
// El servidor (trigger nx_notify en Supabase) envía el aviso; aquí solo se elige el tema.
import React, { useState } from 'react';
import { Bell, Copy, Send } from 'lucide-react';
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
      <Card title="Correos al cliente"><Soon icon={Bell} title="Confirmación de pedido por correo" text="Necesita tu dominio propio y una cuenta de correo transaccional (Resend o Brevo) para que los correos no lleguen a spam." /></Card>
    </>
  );
}
