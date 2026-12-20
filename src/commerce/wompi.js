// Pagos en línea con Wompi (tarjeta, PSE, Nequi, Bancolombia). El servidor firma cada intento
// (wompi_checkout) y solo el evento firmado de Wompi marca el pedido como pagado (wompi_event).
import { rpc, publicSlug } from '../server/client.js';
import { BASE } from '../router.js';

export const WOMPI_CHECKOUT = 'https://checkout.wompi.co/p/';
export const WOMPI_LABEL = 'Tarjeta, PSE, Nequi o Bancolombia';

// pub_test_ → pruebas (sandbox), pub_prod_ → producción.
export const wompiMode = k => (/^pub_test_/.test(k || '') ? 'test' : /^pub_prod_/.test(k || '') ? 'prod' : null);
export const wompiOn = S => !!(S.payments?.wompi?.enabled && wompiMode(S.payments.wompi.publicKey));

export const WOMPI_STATUS = { APPROVED: 'aprobado', DECLINED: 'rechazado', VOIDED: 'anulado', ERROR: 'con error', PENDING: 'en proceso' };
export const WOMPI_METHOD = { CARD: 'tarjeta', PSE: 'PSE', NEQUI: 'Nequi', BANCOLOMBIA_TRANSFER: 'Bancolombia', BANCOLOMBIA_QR: 'QR Bancolombia', BANCOLOMBIA_COLLECT: 'corresponsal Bancolombia', DAVIPLATA: 'Daviplata', PCOL: 'Puntos Colombia', SU_PLUS: 'SU+ Pay', BNPL: 'pago a cuotas' };

// Dirección de vuelta: la página del pedido en esta misma tienda (Wompi le agrega ?id=<transacción>).
// Sin el ?id= de un intento anterior (si no, al volver de este se leería el viejo).
export function payRedirect(number, token) {
  const q = new URLSearchParams(location.search); q.delete('id');
  const s = q.toString();
  return `${location.origin}${BASE}${s ? '?' + s : ''}#/tienda/pedido/${number}/${token}`;
}

// Transacción con la que vuelve de Wompi (el ?id= puede quedar antes o después del #, según cómo lo agregue).
export const returnedTxId = () => (location.search + '&' + location.hash).match(/[?&]id=([\w-]+)/)?.[1] || '';

export function wompiUrl(w, redirect) {
  const q = new URLSearchParams({ 'public-key': w.publicKey, currency: w.currency, 'amount-in-cents': String(w.amountInCents), reference: w.reference, 'signature:integrity': w.signature });
  if (redirect) q.set('redirect-url', redirect);
  if (w.email) q.set('customer-data:email', w.email);
  if (w.name) q.set('customer-data:full-name', w.name);
  return `${WOMPI_CHECKOUT}?${q}`;
}

// Pide la firma al servidor y lleva al cliente a pagar. Lanza el error con texto claro si no se puede.
export async function goPay(number, token) {
  const w = await rpc('wompi_checkout', { p_slug: publicSlug(), p_number: +number, p_token: token });
  location.href = wompiUrl(w, payRedirect(number, token));
}
