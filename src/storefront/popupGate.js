// Reglas comunes de las ventanas que se abren solas (juegos y formularios):
//  · nunca en páginas donde el cliente está haciendo algo (pagar, ver su pedido o su cuenta, reclamar, leer políticas);
//  · como mucho UNA ventana automática por visita: no se encadenan (la otra puede salir en otra visita).
const QUIET = /^\/?(checkout|gracias|pedido|cuenta|pqr|p\/|f\/)/;
export const quietPage = path => QUIET.test(String(path || '').split('?')[0]);
const KEY = 'nx-auto-popup';
export function claimAutoPopup(id) {
  try {
    const cur = sessionStorage.getItem(KEY);
    if (cur && cur !== id) return false;
    sessionStorage.setItem(KEY, id);
  } catch { /* sin almacenamiento: se permite */ }
  return true;
}
