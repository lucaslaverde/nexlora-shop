// Una sola ventana de oferta por visita (ruleta o formulario, la que salga primero), nunca en el
// checkout, el pedido, la cuenta, la PQR, el contacto ni las páginas legales.
const VISIT = 'nx-offer-visit';
const get = k => { try { return sessionStorage.getItem(k); } catch { return null; } };

export const offerBlockedPath = path => /^\/?(checkout|gracias|pedido|cuenta|pqr|contacto|f\/|p\/(terminos|privacidad|envios|politica))/.test(String(path || '').split('?')[0]);
// ¿Puede abrirse esta oferta ahora? (si ya salió otra en esta visita, no)
export const offerAllowed = (id, path) => !offerBlockedPath(path) && (!get(VISIT) || get(VISIT) === id);
export const markOfferShown = id => { try { sessionStorage.setItem(VISIT, id); } catch { /* */ } };
