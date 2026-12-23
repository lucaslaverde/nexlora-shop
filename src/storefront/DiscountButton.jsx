// Botón flotante de descuento, abajo a la izquierda. No se abre solo: el cliente lo toca cuando quiere.
// Muestra el descuento elegido en Descuentos → «Botón flotante», con su código para copiar o usar.
import React, { useEffect, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { buttonFor } from '../commerce/discountButton.js';
import { quietPage } from './popupGate.js';

const HIDE = 'nx-dbtn-hide';
const when = iso => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });

export default function DiscountButton({ path }) {
  const { state } = useStore();
  const S = state.settings;
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState('');
  const [hidden, setHidden] = useState(() => { try { return !!sessionStorage.getItem(HIDE); } catch { return false; } });
  useEffect(() => { setOpen(false); setDone(''); }, [path]); // al cambiar de página se cierra la tarjeta
  const b = buttonFor(S, state.discounts, v => money(v, S));
  if (!b || hidden || quietPage(path)) return null;
  const use = () => {
    // Se suma a un código que ya tuviera (por ejemplo, el de la ruleta); el checkout revisa si se combinan.
    try { const cur = (sessionStorage.getItem('nx-code') || '').split(',').filter(Boolean); if (!cur.includes(b.code)) cur.push(b.code); sessionStorage.setItem('nx-code', cur.join(',')); } catch { /* */ }
    setDone('Listo: el código queda puesto en tu checkout.');
  };
  const copy = () => { try { navigator.clipboard?.writeText(b.code); } catch { /* */ } setDone('Código copiado.'); };
  const hide = () => { try { sessionStorage.setItem(HIDE, '1'); } catch { /* */ } setHidden(true); };
  return (
    <div className={'sf-dbtn' + (open ? ' open' : '')}>
      {open && (
        <div className="sf-dbtn-card" role="dialog" aria-label={b.title}>
          <button className="sf-dbtn-close" onClick={() => setOpen(false)} aria-label="Cerrar el descuento">×</button>
          <b className="sf-dbtn-title">{b.title}</b>
          {b.text && <p>{b.text}</p>}
          {b.code ? <>
            <div className="sf-dbtn-code"><span>{b.code}</span><button type="button" onClick={copy}>Copiar</button></div>
            <button type="button" className="sf-btn sf-dbtn-use" onClick={use}>Usar en mi compra</button>
          </> : <p className="sf-dbtn-auto">Se aplica solo en el carrito, sin código.</p>}
          {b.endsAt && <small className="sf-dbtn-end">Válido hasta el {when(b.endsAt)}</small>}
          {done && <small className="sf-dbtn-ok" role="status">{done}</small>}
        </div>
      )}
      <div className="sf-dbtn-row">
        <button className="sf-dbtn-tab" onClick={() => { setOpen(!open); setDone(''); }} aria-expanded={open} aria-label={'Ver descuento: ' + b.label}>
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></svg>
          <span>{b.label}</span>
        </button>
        {!open && <button className="sf-dbtn-x" onClick={hide} aria-label="Esconder el descuento">×</button>}
      </div>
    </div>
  );
}
