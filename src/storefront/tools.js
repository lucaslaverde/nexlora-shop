// Utilidades de la tienda: carrito por tienda, enlace para recuperar el carrito, correos y ventanas accesibles.
import { useEffect, useRef } from 'react';
import { publicSlug, initialMode, getConfig, rpc } from '../server/client.js';
import { currentStore, currentShopId } from '../stores/registry.js';
import { ensureContact, log } from '../crm/engine.js';

// ---------- Carrito (uno por tienda: antes todas compartían el mismo) ----------
const CART = 'nexlora-shop-cart';
export function cartKey() {
  const m = initialMode();
  const id = m === 'public' ? 'pub-' + publicSlug() : m === 'owner' ? 'srv-' + (currentShopId() || '') : currentStore().id;
  return id === 'aurora' ? CART : CART + ':' + id;
}
// Datos personales que se recuerdan en el checkout: separados por servidor Y por tienda. Todas las tiendas
// comparten dominio: sin esto, un enlace a otra tienda leería el nombre, celular y dirección del cliente.
export const mineKey = k => [k, initialMode() === 'demo' ? 'demo' : getConfig()?.url || '', cartKey()].join('|');
const cleanCart = l => (Array.isArray(l) ? l : []).filter(i => i && typeof i.productId === 'string' && i.qty > 0).slice(0, 60).map(i => ({ productId: i.productId, variantId: i.variantId || undefined, qty: Math.min(999, Math.floor(i.qty)) }));
export function readCart() {
  try { const own = localStorage.getItem(cartKey()); return cleanCart(JSON.parse(own ?? localStorage.getItem(CART))); } catch { return []; }
}
export const writeCart = c => { try { localStorage.setItem(cartKey(), JSON.stringify(c)); } catch { /* */ } };

// Enlace que lleva el carrito adentro: abre igual en otro teléfono (recuperar carritos, compartir).
export const cartLink = items => location.href.split('#')[0] + '#/tienda/checkout?carrito=' + items.map(i => encodeURIComponent(i.productId + (i.variantId ? '::' + i.variantId : '')) + '*' + i.qty).join(',');
export function cartFromLink() {
  const raw = new URLSearchParams(location.hash.split('?')[1] || '').get('carrito');
  if (!raw) return null;
  return cleanCart(raw.split(',').slice(0, 30).map(x => { const [k, q] = x.split('*'); const [productId, variantId] = k.split('::'); return { productId, variantId, qty: Math.min(99, +q || 1) }; }));
}

// ---------- Boletín ----------
export async function subscribe({ email, source, server, mutate }) {
  const mail = String(email || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S{2,}$/.test(mail)) throw new Error('Revisa el correo: parece incompleto.');
  if (server?.mode === 'public') {
    const ok = await rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'contacto', p_data: { email: mail, name: mail.split('@')[0], marketing: true, source, message: 'Se suscribió al boletín' } });
    if (ok === false) throw new Error('Hay muchas solicitudes ahora. Intenta en un rato.');
    return;
  }
  mutate(st => { const c = ensureContact(st, { email: mail, name: mail.split('@')[0], source, marketing: true, tags: ['boletin'] }); log(st, 'contacto_web', c.id, { mensaje: 'Se suscribió al boletín' }); });
}

// ---------- Datos del cliente ----------
const DOMAINS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'yahoo.es', 'outlook.es', 'live.com'];
const dist = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 0; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
// «ana@gmial.com» → «ana@gmail.com» (el correo mal escrito es la causa n.º 1 de «no me llegó nada»).
export function mailHint(email) {
  const [u, d] = String(email || '').trim().toLowerCase().split('@');
  if (!u || !d || DOMAINS.includes(d)) return '';
  const best = DOMAINS.map(x => [x, dist(d, x)]).sort((a, b) => a[1] - b[1])[0];
  return best[1] <= 2 && d.length > 4 ? u + '@' + best[0] : '';
}
// Celular colombiano (3xx…) o internacional con +.
export function phoneError(v) {
  const s = String(v || '').trim(); if (!s) return '';
  const d = s.replace(/\D/g, '');
  if (s.startsWith('+') && !d.startsWith('57')) return d.length >= 8 && d.length <= 15 ? '' : 'Revisa el número internacional.';
  return /^(57)?3\d{9}$/.test(d) ? '' : 'El celular debe tener 10 dígitos y empezar por 3. Si es de otro país, escríbelo con +.';
}

// ---------- Ventanas (carrito, foto ampliada) ----------
// Escape cierra, el foco queda adentro, el fondo no se mueve y al cerrar el foco vuelve a donde estaba.
export function useDialog(close, active = true) {
  const ref = useRef(null); const fn = useRef(close); fn.current = close;
  useEffect(() => {
    if (!active) return;
    const back = document.activeElement; const el = ref.current;
    const old = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const list = () => [...(el?.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea') || [])].filter(x => x.offsetParent !== null);
    (el?.querySelector('[data-autofocus]') || el)?.focus({ preventScroll: true });
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); fn.current(); return; }
      if (e.key !== 'Tab') return;
      const l = list(); if (!l.length) return;
      const first = l[0], last = l[l.length - 1];
      if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = old; back?.focus?.({ preventScroll: true }); };
  }, [active]);
  return ref;
}

// ---------- Volver atrás sin perder el lugar ----------
const spots = {}; let spot = 0;
export function useScrollMemory(path) {
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const on = () => { spots[spot] = window.scrollY; };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    const seen = history.state?.nx;
    if (seen) {
      spot = seen; const y = spots[seen] || 0;
      window.scrollTo(0, y);
      // Las fotos aún pueden estar entrando: se corrige una vez más cuando la página ya tiene su alto.
      const t = setTimeout(() => { if (Math.abs(window.scrollY - y) > 4 && spot === seen) window.scrollTo(0, y); }, 60);
      return () => clearTimeout(t);
    }
    spot = Date.now() + Math.random(); history.replaceState({ ...(history.state || {}), nx: spot }, '');
    window.scrollTo(0, 0);
  }, [path]);
}

// Contraseña de «Próximamente»: se guarda solo la huella, nunca el texto.
// La huella viaja con la tienda publicada, por eso lleva sal al azar y un cálculo lento (PBKDF2).
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export async function passHash(text, salt = hex(crypto.getRandomValues(new Uint8Array(16)))) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(String(text).trim()), 'PBKDF2', false, ['deriveBits']);
  return salt + ':' + hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 310000 }, key, 256));
}
export const passMatches = async (text, saved) => (await passHash(text, String(saved).split(':')[0])) === saved;
