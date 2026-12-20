// Páginas fijas de la tienda que no dependen de que el dueño las arme en el editor:
// Contacto (con los canales de Configuración) y Quiénes somos (para tiendas de impresión 3D).
import React from 'react';
import { useStore } from '../store.jsx';
import { contactInfo } from '../commerce/storeFixes.js';
import { MATERIALS } from '../commerce/print3d.js';
import { legalVars } from '../sections/registry.jsx';

const waLink = (wa, text) => `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;

export function ContactPage() {
  const { state } = useStore();
  const S = state.settings;
  const c = contactInfo(S, state.apps);
  const L = S.legal || {};
  const city = L.city || (S.print3d ? 'Medellín' : '');
  const hasQuote = !!S.print3d;
  return (
    <div className="sf-info sf-narrow">
      <p className="sf-eyebrow">Contacto</p>
      <h1 className="sf-h2">Hablemos</h1>
      <p className="sf-lead">Te respondemos lo antes posible en horario de atención. Si tu mensaje es sobre un pedido, ten a mano su número.</p>
      <div className="sf-info-cards">
        {c.wa && <a className="sf-info-card" href={waLink(c.wa, `Hola ${S.storeName}, tengo una pregunta.`)} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">💬</span><b>WhatsApp</b><small>+{c.wa}</small><em>Escribir ahora</em></a>}
        {c.email && <a className="sf-info-card" href={`mailto:${c.email}`}><span aria-hidden="true">✉️</span><b>Correo</b><small>{c.email}</small><em>Enviar correo</em></a>}
        <a className="sf-info-card" href="#/tienda/pedido"><span aria-hidden="true">📦</span><b>Mi pedido</b><small>Mira en qué va con el número del pedido.</small><em>Consultar</em></a>
        <a className="sf-info-card" href="#/tienda/pqr"><span aria-hidden="true">📝</span><b>Peticiones, quejas y reclamos</b><small>Garantías, retracto y reclamos con radicado.</small><em>Radicar</em></a>
        {hasQuote && <a className="sf-info-card" href="#/tienda/cotizar"><span aria-hidden="true">🖨️</span><b>Cotizar una pieza</b><small>Precio aproximado al instante.</small><em>Cotizar</em></a>}
      </div>
      {!c.any && <p className="sf-muted sf-small">Para dudas sobre un pedido, una garantía o un reclamo, usa la página de PQR: te damos un radicado con fecha y hora.</p>}
      {(L.address || city) && <p className="sf-muted sf-small">{S.print3d ? 'Taller' : 'Dirección'}: {[L.address, city].filter(Boolean).join(', ')}, Colombia.{S.shipping?.pickup?.enabled ? ` Puedes recoger tu pedido sin costo (${S.shipping.pickup.name}).` : ''}</p>}
    </div>
  );
}

export function AboutPage() {
  const { state } = useStore();
  const S = state.settings;
  const L = S.legal || {};
  const city = L.city || 'Medellín';
  const c = contactInfo(S, state.apps);
  const photos = (S.aboutPhotos || []).filter(Boolean).slice(0, 3);
  const mats = Object.values(MATERIALS);
  const vars = legalVars(S);
  return (
    <div className="sf-info sf-narrow">
      <p className="sf-eyebrow">Quiénes somos</p>
      <h1 className="sf-h2">{S.storeName}: impresión 3D hecha en {city}</h1>
      <p className="sf-lead">Somos un taller pequeño de impresión 3D en {city}, Colombia. No revendemos: cada pieza sale de nuestra impresora cuando haces tu pedido, en el color que elijas, y la revisamos y empacamos a mano antes de enviarla.</p>
      {photos.length > 0 && <div className="sf-about-photos">{photos.map((src, i) => <img key={i} src={src} alt={`Taller de ${S.storeName}`} loading="lazy" />)}</div>}
      <h2 className="sf-h3">Cómo trabajamos</h2>
      <ol className="sf-about-steps">
        <li><b>Imprimimos bajo pedido.</b> Por eso ves la fecha estimada de entrega en cada producto y en el checkout, según los pedidos que tengamos en cola.</li>
        <li><b>Revisamos cada pieza.</b> Quitamos soportes, limpiamos y probamos que las partes móviles funcionen.</li>
        <li><b>Enviamos a toda Colombia</b> desde {city}{S.shipping?.pickup?.enabled ? ', o la recoges sin costo en el taller' : ''}.</li>
      </ol>
      <h2 className="sf-h3">Materiales</h2>
      <ul className="sf-about-mats">{mats.map(m => <li key={m.label}><b>{m.label}</b>: {m.hint}</li>)}</ul>
      <p className="sf-muted">Muchas de las piezas del catálogo son diseños de la comunidad con licencia libre; en cada ficha damos el crédito al diseñador original.</p>
      <div className="sf-row" style={{ gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
        <a className="sf-btn" href="#/tienda/coleccion/todo">Ver catálogo</a>
        <a className="sf-btn ghost" href="#/tienda/cotizar">Cotizar mi idea</a>
        {c.any && <a className="sf-btn ghost" href="#/tienda/contacto">Contacto</a>}
      </div>
      {L.name && <p className="sf-muted sf-small" style={{ marginTop: 24 }}>{vars.responsable}</p>}
    </div>
  );
}
