// Tarjeta de sellos en el carrito y en el pago (como la tarjeta roja de Devier, pero digital).
import React from 'react';
import { useStore, fmtDate } from '../store.jsx';
import { loyaltyCfg, loyaltyFor, claimLoyalty, rewardText } from '../commerce/loyalty.js';

export default function LoyaltyCard({ email, onCode, compact = false }) {
  const { state, mutate, server } = useStore();
  if (!state.apps?.sellos?.installed) return null;
  const cfg = loyaltyCfg(state);
  // En la tienda publicada los pedidos no están en el navegador: se muestran las reglas, sin datos de nadie.
  const L = server?.mode === 'public' ? null : loyaltyFor(state, email);
  const n = L?.count || 0;
  const mark = state.settings.favicon || state.settings.logoImage;
  const use = () => { let code = ''; mutate(st => { code = claimLoyalty(st, email); }); setTimeout(() => code && onCode?.(code), 0); };
  return (
    <div className={'sf-loyal' + (compact ? ' compact' : '')} style={{ '--loyal': cfg.color }}>
      <div className="sf-loyal-h"><b>{cfg.name}</b>{L?.customer ? <span>{n} de {cfg.total}</span> : <span>1 sello por compra</span>}</div>
      <ol className="sf-loyal-stamps" aria-label={`${n} de ${cfg.total} sellos`}>
        {Array.from({ length: cfg.total }, (_, i) => {
          const k = i + 1; // el premio se marca en la compra siguiente a la que lo desbloquea
          const prize = cfg.rewards.find(x => x.after + 1 === k);
          return <li key={k} className={(k <= n ? 'on' : '') + (prize ? ' prize' : '')} title={prize ? 'Compra ' + k + ': ' + rewardText(prize) : 'Compra ' + k}>
            {k <= n ? (mark ? <img src={mark} alt="" /> : '✓') : prize ? <small>{prize.type === 'regalo' ? '🎁' : prize.value + '%'}</small> : <em>{k}</em>}
          </li>;
        })}
      </ol>
      {L?.customer ? (
        L.reward ? <div className="sf-loyal-win">
          <p>🎉 En esta compra tienes <b>{rewardText(L.reward)}</b>.</p>
          {L.code ? <p className="sf-loyal-code">Tu código: <b>{L.code}</b>{onCode && <button type="button" onClick={() => onCode(L.code)}>Usar</button>}</p>
            : onCode ? <button type="button" className="sf-loyal-btn" onClick={use}>Usar mi premio</button> : <p className="sf-loyal-note">Lo activas al pagar con este correo.</p>}
        </div> : <p className="sf-loyal-note">{L.next ? `Te ${L.next.after - n === 1 ? 'falta 1 compra' : `faltan ${L.next.after - n} compras`} para ${rewardText(L.next)} en la siguiente.` : '¡Completaste tu tarjeta!'}{L.expires ? ` Tus sellos valen hasta el ${fmtDate(L.expires)}.` : ''}</p>
      ) : <p className="sf-loyal-note">{cfg.rewards.map(r => `${r.after} compras: ${rewardText(r)}`).join(' · ')}{email && server?.mode !== 'public' ? '' : '. Paga con tu correo y se suman solos.'}</p>}
    </div>
  );
}
