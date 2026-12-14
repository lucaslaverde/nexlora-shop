// Aviso de cookies: solo aparece si la tienda usa Meta Pixel o Google Analytics, y esas
// herramientas no cargan hasta que la persona acepta (Ley 1581: autorización previa e informada).
import React, { useState } from 'react';
import { useStore } from '../store.jsx';
import { initTracking, track, cookieChoice, setCookieChoice } from './tracking.js';

export default function CookieBar() {
  const { state } = useStore();
  const t = state.settings.tracking || {};
  const [choice, setChoice] = useState(cookieChoice);
  if (!(t.metaPixel || t.ga4) || choice) return null;
  const pick = v => { setCookieChoice(v); setChoice(v); if (v === 'si') { initTracking(state.settings); track('page'); } };
  return (
    <div className="sf-cookies" role="dialog" aria-label="Aviso de cookies">
      <p>Usamos cookies propias para el carrito y, si aceptas, de Meta y Google para medir visitas y mostrarte anuncios relevantes. <a href="#/tienda/p/privacidad">Más información</a></p>
      <div><button className="sf-btn sf-btn-ghost" onClick={() => pick('no')}>Solo necesarias</button><button className="sf-btn" onClick={() => pick('si')}>Aceptar</button></div>
    </div>
  );
}
