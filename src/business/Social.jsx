// Social: redes conectadas (solo por vías oficiales) y lo que la comunidad escribe en ellas.
import React from 'react';
import { Share2, MessageCircle, ExternalLink, CheckCircle2, Circle, CalendarDays, Users } from 'lucide-react';
import { useBiz, Avatar, Note, Empty, ago, CHANNEL } from './ui.jsx';

const NEXSOCIAL_URL = 'https://nexsocial-sigma.vercel.app';
const SOCIAL = ['nexsocial', 'instagram', 'messenger'];

export default function Social() {
  const { threads, settings, rank, shop } = useBiz();
  const social = settings?.social || {};
  const feed = threads.filter(t => SOCIAL.includes(t.channel)).slice(0, 30);
  const seen = ch => threads.some(t => t.channel === ch);
  const cards = [
    { k: 'nexsocial', name: 'NexSocial', desc: 'La red social de Nexlora. Publicaciones del calendario, comentarios y mensajes directos a tu bandeja.', on: social.nexsocial?.connected,
      steps: ['Crea la cuenta de tu tienda en NexSocial (gratis).', 'Aquí aparecerá el botón «Conectar»: genera un código de un solo uso que pegas en NexSocial › Configuración › Tienda.', 'Listo: lo que programes sale solo y los comentarios llegan a la bandeja.'],
      soon: 'La conexión de tiendas se activa cuando NexSocial la publique (está en preparación). Mientras tanto puedes planear tus publicaciones.', link: NEXSOCIAL_URL },
    { k: 'instagram', name: 'Instagram', desc: 'Mensajes directos a la bandeja y publicaciones programadas, con la API oficial de Meta.', on: social.instagram?.connected, msgs: seen('instagram'),
      steps: ['Tu cuenta de Instagram debe ser profesional y estar unida a una página de Facebook.', 'En la app de Meta de tu tienda (la misma de WhatsApp) agrega Instagram y los permisos de mensajes y de publicar contenido.', 'Pega el identificador y el token en el panel: Configuración → Canales.'] },
    { k: 'facebook', name: 'Facebook (página y Messenger)', desc: 'Mensajes de Messenger a la bandeja y publicaciones en tu página.', on: social.facebook?.connected, msgs: seen('messenger'),
      steps: ['Necesitas una página de Facebook de tu tienda.', 'En la app de Meta agrega Messenger y el permiso para publicar en la página.', 'Pega el token de la página en el panel: Configuración → Canales.'] },
  ];
  return (
    <div className="bz-scroll"><div className="bz-page">
      <div className="bz-head"><div><h1>Social</h1><p>Tus redes en un solo lugar. Solo usamos las conexiones oficiales de cada red: nada que ponga en riesgo tus cuentas.</p></div>
        {rank >= 3 && <a className="bz-btn" href="#/publicar"><CalendarDays size={16} />Ir al calendario</a>}</div>
      <div className="bz-grid k3 stack" style={{ marginBottom: 18 }}>
        {cards.map(c => (
          <div key={c.k} className="bz-card" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <h3 style={{ margin: 0 }}><span className="t"><Share2 size={16} />{c.name}</span>{c.on ? <span className="bz-chip mint"><CheckCircle2 size={11} /> Conectada</span> : c.msgs ? <span className="bz-chip violet">Mensajes activos</span> : <span className="bz-chip"><Circle size={10} /> Sin conectar</span>}</h3>
            <p className="bz-help" style={{ fontSize: 13.5 }}>{c.desc}</p>
            {!c.on && <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13.5, color: '#353b5c' }}>{c.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
            {c.soon && !c.on && <Note kind="info">{c.soon}</Note>}
            <div className="bz-chips">
              {c.link && <a className="bz-btn ghost sm" href={c.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />Abrir NexSocial</a>}
              {c.k !== 'nexsocial' && rank >= 5 && <a className="bz-btn ghost sm" href="./#/configuracion/canales" target="_blank" rel="noopener noreferrer">Configuración → Canales</a>}
            </div>
          </div>
        ))}
      </div>
      <div className="bz-card flush">
        <div style={{ padding: '16px 16px 6px' }}><h3><span className="t"><MessageCircle size={16} />Comunidad: mensajes de redes</span><a className="bz-link" href="#/bandeja">Abrir bandeja</a></h3></div>
        {feed.length ? <div className="bz-rows">{feed.map(t => (
          <a key={t.id} className="bz-row" href={`#/bandeja/${t.id}`}><Avatar name={t.name || t.address} size={36} />
            <span className="bz-row-b"><b>{t.name || 'Sin nombre'}</b><small>{t.last_preview}</small></span>
            <span className="bz-row-r"><span style={{ color: CHANNEL[t.channel]?.color, fontWeight: 700 }}>{CHANNEL[t.channel]?.label}</span>{ago(t.last_at)}</span></a>))}</div>
          : <Empty icon={Users} title="Aún no hay mensajes de redes">Cuando conectes Instagram, Facebook o NexSocial, sus mensajes y comentarios llegan aquí y a la bandeja.</Empty>}
      </div>
    </div></div>
  );
}
