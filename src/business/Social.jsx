// Social: redes conectadas (solo por vías oficiales) y lo que la comunidad escribe en ellas.
import React, { useEffect, useRef, useState } from 'react';
import { Share2, MessageCircle, ExternalLink, CheckCircle2, Circle, CalendarDays, Users, Copy, Link2 } from 'lucide-react';
import { useBiz, Avatar, Note, Empty, ago, CHANNEL, toast } from './ui.jsx';
import * as D from './data.js';
import { threadName } from '../nexo/who.js';

const NEXSOCIAL_URL = 'https://nexsocial-sigma.vercel.app';
const SOCIAL = ['nexsocial', 'instagram', 'messenger'];

export default function Social() {
  const { threads, rank, shop, meta, reloadMeta } = useBiz();
  const [linked, setLinked] = useState(null);
  const look = () => D.nexsocialStatus(shop.id).then(r => setLinked(r?.linked_at || null));
  // Al entrar y al volver de la otra pestaña (donde se conecta) se mira de nuevo el estado real.
  useEffect(() => { look(); reloadMeta(); const back = () => { if (!document.hidden) { look(); reloadMeta(); } }; document.addEventListener('visibilitychange', back); return () => document.removeEventListener('visibilitychange', back); }, [shop.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const when = linked && new Date(linked).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
  const feed = threads.filter(t => SOCIAL.includes(t.channel)).slice(0, 30);
  const seen = ch => threads.some(t => t.channel === ch);
  const cards = [
    { k: 'nexsocial', name: 'NexSocial', desc: 'La red social de Nexlora. Etiqueta tus productos en publicaciones: quien las vea abre el producto en tu tienda o te escribe por Nexo.', on: !!linked, onText: 'Código aceptado', ok: linked && `NexSocial aceptó tu código el ${when}. Si la desconectas allá, este aviso no cambia: revísalo en NexSocial.`,
      steps: rank >= 5 ? ['Toca «Abrir NexSocial» y entra con la cuenta de tu negocio.', 'Aquí toca «Generar código» y escríbelo allá en «Código de conexión».', 'Toca «Conectar» en NexSocial. El código sirve una vez y vence en 10 minutos.'] : ['El dueño de la tienda la conecta desde aquí con un código de un solo uso.'],
      soon: 'Publicar desde este calendario en NexSocial llega cuando NexSocial lo permita; por ahora conecta la tienda para etiquetar productos.', link: NEXSOCIAL_URL + '/settings?section=shop', connect: rank >= 5 },
    { k: 'instagram', name: 'Instagram', desc: 'Mensajes directos a la bandeja y publicaciones programadas, con la API oficial de Meta.', on: meta?.instagram === true, why: meta?.why?.instagram, unsure: meta?.instagram === null, msgs: seen('instagram'),
      steps: ['Tu cuenta de Instagram debe ser profesional y estar unida a una página de Facebook.', 'En el panel abre Configuración → Canales y sigue la tarjeta «Tu app de Meta».', 'Pega el token de la página y toca «Comprobar conexión»: te dice qué falta.'] },
    { k: 'facebook', name: 'Facebook (página y Messenger)', desc: 'Mensajes de Messenger a la bandeja y publicaciones en tu página.', on: meta?.facebook === true, why: meta?.why?.facebook, unsure: meta?.facebook === null, msgs: seen('messenger'),
      steps: ['Necesitas una página de Facebook de tu tienda.', 'En el panel abre Configuración → Canales y sigue la tarjeta «Tu app de Meta».', 'Pega el token de la página y toca «Comprobar conexión»: te dice qué falta.'] },
  ];
  return (
    <div className="bz-scroll"><div className="bz-page">
      <div className="bz-head"><div><h1>Social</h1><p>Tus redes en un solo lugar. Solo usamos las conexiones oficiales de cada red: nada que ponga en riesgo tus cuentas.</p></div>
        {rank >= 3 && <a className="bz-btn" href="#/publicar"><CalendarDays size={16} />Ir al calendario</a>}</div>
      <div className="bz-grid k3 stack" style={{ marginBottom: 18 }}>
        {cards.map(c => (
          <div key={c.k} className="bz-card" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <h3 style={{ margin: 0 }}><span className="t"><Share2 size={16} />{c.name}</span>{c.on ? <span className="bz-chip mint"><CheckCircle2 size={11} /> {c.onText || 'Conectada'}</span> : c.unsure ? <span className="bz-chip">Sin comprobar</span> : c.why ? <span className="bz-chip amber">Falta algo</span> : c.msgs ? <span className="bz-chip violet">Mensajes activos</span> : <span className="bz-chip"><Circle size={10} /> Sin conectar</span>}</h3>
            <p className="bz-help" style={{ fontSize: 13.5 }}>{c.desc}</p>
            {c.ok && <p className="bz-help">{c.ok}</p>}
            {!c.on && c.why && <Note kind="warn">{c.why}</Note>}
            {!c.on && !c.why && <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13.5, color: '#353b5c' }}>{c.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
            {c.connect && <NexSocialCode shop={shop} linked={linked} look={look} />}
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
          <a key={t.id} className="bz-row" href={`#/bandeja/${t.id}`}><Avatar name={threadName(t)} size={36} />
            <span className="bz-row-b"><b>{t.name || 'Sin nombre'}</b><small>{t.last_preview}</small></span>
            <span className="bz-row-r"><span style={{ color: CHANNEL[t.channel]?.color, fontWeight: 700 }}>{CHANNEL[t.channel]?.label}</span>{ago(t.last_at)}</span></a>))}</div>
          : <Empty icon={Users} title="Aún no hay mensajes de redes">Cuando conectes Instagram, Facebook o NexSocial, sus mensajes y comentarios llegan aquí y a la bandeja.</Empty>}
      </div>
    </div></div>
  );
}

function NexSocialCode({ shop, linked, look }) {
  const [link, setLink] = useState(null); const [busy, setBusy] = useState(false); const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!link) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [link]);
  const left = link ? Math.max(0, Math.round((new Date(link.expires_at).getTime() - now) / 1000)) : 0;
  // Mientras el código está vivo, se pregunta cada 4 s si NexSocial ya lo usó.
  const live = !!link && left > 0; const lookRef = useRef(look); lookRef.current = look;
  useEffect(() => { if (!live) return; const t = setInterval(() => lookRef.current(), 4000); return () => clearInterval(t); }, [live]);
  useEffect(() => { if (link && linked && linked > link.since) { setLink(null); toast('NexSocial aceptó el código'); } }, [linked, link]);
  const make = async () => { setBusy(true); try { const l = await D.nexsocialCode(shop.id); setLink({ ...l, since: linked || '' }); } catch (e) { toast('No se pudo: ' + e.message, 'err'); } setBusy(false); };
  if (link && left > 0) return (
    <div className="bz-code" role="status" aria-live="polite">
      <b className="bz-code-v">{link.code.slice(0, 5)}-{link.code.slice(5)}</b>
      <button className="bz-btn ghost sm" onClick={() => navigator.clipboard?.writeText(link.code).then(() => toast('Código copiado'))}><Copy size={14} />Copiar</button>
      <span className="bz-help">Vence en {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
    </div>);
  return <button className="bz-btn sm" onClick={make} disabled={busy} style={{ justifySelf: 'start' }}><Link2 size={14} />{busy ? 'Generando…' : link ? 'Venció: generar otro código' : linked ? 'Conectar otra cuenta' : 'Generar código'}</button>;
}
