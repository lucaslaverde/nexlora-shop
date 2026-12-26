// Social: redes conectadas (solo por vías oficiales) y lo que la comunidad escribe en ellas.
import React, { useEffect, useState } from 'react';
import { Share2, MessageCircle, ExternalLink, CheckCircle2, Circle, CalendarDays, Users, Copy, Link2 } from 'lucide-react';
import { useBiz, Avatar, Note, Empty, ago, CHANNEL, toast } from './ui.jsx';
import * as D from './data.js';

const NEXSOCIAL_URL = 'https://nexsocial-sigma.vercel.app';
const SOCIAL = ['nexsocial', 'instagram', 'messenger'];

export default function Social() {
  const { threads, settings, rank, shop, meta } = useBiz();
  const social = settings?.social || {};
  const feed = threads.filter(t => SOCIAL.includes(t.channel)).slice(0, 30);
  const seen = ch => threads.some(t => t.channel === ch);
  const cards = [
    { k: 'nexsocial', name: 'NexSocial', desc: 'La red social de Nexlora. Etiqueta tus productos en publicaciones: quien las vea abre el producto en tu tienda o te escribe por Nexo.', on: social.nexsocial?.connected,
      steps: rank >= 5 ? ['Toca «Generar código».', 'En NexSocial ve a Configuración › Tienda de Nexlora Shop y escríbelo.', 'El código sirve una vez y vence en 10 minutos.'] : ['El dueño de la tienda la conecta desde aquí con un código de un solo uso.'],
      soon: 'Publicar desde este calendario en NexSocial llega cuando NexSocial lo permita; por ahora conecta la tienda para etiquetar productos.', link: NEXSOCIAL_URL, connect: rank >= 5 },
    { k: 'instagram', name: 'Instagram', desc: 'Mensajes directos a la bandeja y publicaciones programadas, con la API oficial de Meta.', on: meta?.instagram || social.instagram?.connected, msgs: seen('instagram'),
      steps: ['Tu cuenta de Instagram debe ser profesional y estar unida a una página de Facebook.', 'En la app de Meta de tu tienda (la misma de WhatsApp) agrega Instagram y los permisos de mensajes y de publicar contenido.', 'Pega el identificador y el token en el panel: Configuración → Canales.'] },
    { k: 'facebook', name: 'Facebook (página y Messenger)', desc: 'Mensajes de Messenger a la bandeja y publicaciones en tu página.', on: meta?.facebook || social.facebook?.connected, msgs: seen('messenger'),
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
            {c.connect && <NexSocialCode shop={shop} />}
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

function NexSocialCode({ shop }) {
  const [link, setLink] = useState(null); const [busy, setBusy] = useState(false); const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!link) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [link]);
  const left = link ? Math.max(0, Math.round((new Date(link.expires_at).getTime() - now) / 1000)) : 0;
  const make = async () => { setBusy(true); try { setLink(await D.nexsocialCode(shop.id)); } catch (e) { toast('No se pudo: ' + e.message, 'err'); } setBusy(false); };
  if (link && left > 0) return (
    <div className="bz-code" role="status" aria-live="polite">
      <b className="bz-code-v">{link.code.slice(0, 5)}-{link.code.slice(5)}</b>
      <button className="bz-btn ghost sm" onClick={() => navigator.clipboard?.writeText(link.code).then(() => toast('Código copiado'))}><Copy size={14} />Copiar</button>
      <span className="bz-help">Vence en {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
    </div>);
  return <button className="bz-btn sm" onClick={make} disabled={busy} style={{ justifySelf: 'start' }}><Link2 size={14} />{busy ? 'Generando…' : link ? 'Generar otro código' : 'Generar código'}</button>;
}
