// Avisos en la página (como los de Devier y POP): tarjetitas tipo notificación arriba a la derecha.
// Uno a la vez, cada uno máximo una vez por visita, y solo con datos reales de esta visita y de la tienda.
// Esperan mientras hay un juego abierto (ruleta) o el carrito está abierto.
import React, { useEffect, useRef, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { adventDay } from '../sections/prestige.jsx';
import { sized } from '../commerce/colorMedia.js';

export const NUDGES = {
  vuelve: 'Vuelve con algo en el carrito',
  envio: 'Lleva 45 s con carrito: cuánto le falta para el envío gratis',
  envioListo: 'Ya alcanzó el envío gratis',
  visto: 'Lo último que miró (en el inicio o una colección)',
  agotado: 'Producto agotado: otro parecido disponible',
  pocas: 'Quedan pocas unidades del que está mirando',
  adviento: 'Regalo de hoy del calendario de adviento',
  codigo: 'Tiene un código ganado sin usar',
  nuevo: 'Lo más nuevo de la tienda (primera visita)',
};
const ss = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* */ } } };
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } } };

export default function PageNudges({ path, lines, openCart, drawer }) {
  const { state, server } = useStore();
  const cfg = state.apps?.avisos || {};
  const enabled = !!cfg.installed;
  const want = id => enabled && (cfg.off || []).indexOf(id) < 0;
  const max = cfg.max ?? 5;
  const [cur, setCur] = useState(null);
  const queue = useRef([]);
  const lastShown = useRef(0);
  const sid = state.settings.storeName || 'tienda';
  const parts = path.split('?')[0].split('/').filter(Boolean);
  const S = state.settings;
  const subtotal = lines.reduce((s, l) => s + (l.price ?? l.p?.price ?? 0) * l.qty, 0);
  const free = S.shipping?.freeFrom || 0;

  const push = (id, n) => {
    if (!want(id) || ss.get('nx-nudge-' + id) || +(ss.get('nx-nudge-count') || 0) >= max) return;
    if (queue.current.some(x => x.id === id) || cur?.id === id) return;
    queue.current.push({ id, ...n });
  };

  // Recordar el último producto visto (para «¿Sigues pensando en…?»).
  useEffect(() => {
    if (parts[0] !== 'producto') return;
    const p = state.products.find(x => x.slug === parts[1]);
    if (p) ls.set('nx-last-seen:' + sid, p.id);
  }, [path]);

  // Al entrar: vuelve con carrito, código sin usar, regalo del día, lo nuevo.
  useEffect(() => {
    if (!enabled) return;
    const prev = +(ls.get('nx-last-visit:' + sid) || 0);
    ls.set('nx-last-visit:' + sid, String(Date.now()));
    const t = [];
    if (lines.length && prev && Date.now() - prev > 30 * 60e3) push('vuelve', { icon: '🛍️', title: '¡Hola de nuevo!', text: `Tienes ${lines.reduce((s, l) => s + l.qty, 0)} ${lines.length === 1 && lines[0].qty === 1 ? 'producto' : 'productos'} esperándote en el carrito.`, cta: 'Ver carrito', act: 'cart' });
    const code = ss.get('nx-code');
    if (code) t.push(setTimeout(() => push('codigo', { icon: '🎟️', title: 'Tu código está listo', text: `Usa ${code} al pagar.`, cta: lines.length ? 'Ver carrito' : 'Ver productos', act: lines.length ? 'cart' : '#/tienda/coleccion/todo' }), 15000));
    const adv = (state.pages || []).flatMap(p => (p.published?.sections || p.sections || []).filter(x => x.type === 'advent-calendar').map(x => ({ p, x })))[0];
    const n = adv && adventDay(adv.x.settings, server);
    if (n) t.push(setTimeout(() => push('adviento', { icon: '🎁', title: `Hoy se abre el regalo ${n}`, text: adv.x.settings.title || 'Calendario de regalos', cta: 'Abrir mi regalo', act: '#/tienda/p/' + adv.p.slug }), 9000)); // después del momento de la ruleta (6 s)
    if (!prev) {
      const nuevo = [...state.products].filter(p => p.status === 'activo' && p.createdAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (nuevo) t.push(setTimeout(() => push('nuevo', { img: nuevo.image, title: 'Nuevo en la tienda', text: nuevo.title, cta: 'Verlo', act: '#/tienda/producto/' + nuevo.slug }), 20000));
    }
    return () => t.forEach(clearTimeout);
  }, [enabled]);

  // Según la página: lo último que vio, agotado, pocas unidades.
  useEffect(() => {
    if (!enabled) return;
    const t = [];
    if (!parts.length || parts[0] === 'coleccion') {
      const p = state.products.find(x => x.id === ls.get('nx-last-seen:' + sid));
      if (p && !lines.some(l => l.p?.id === p.id)) t.push(setTimeout(() => push('visto', { img: p.image, title: '¿Sigues pensando en él?', text: p.title, cta: 'Verlo otra vez', act: '#/tienda/producto/' + p.slug }), 12000));
    }
    if (parts[0] === 'producto') {
      const p = state.products.find(x => x.slug === parts[1]);
      const stock = p ? ((p.variants || []).length ? p.variants.reduce((s, v) => s + Math.max(0, v.stock || 0), 0) : p.stock) : null;
      if (p && stock <= 0) {
        const alt = state.products.find(x => x.id !== p.id && x.status === 'activo' && x.collection === p.collection && ((x.variants || []).length ? x.variants.some(v => v.stock > 0) : x.stock > 0));
        if (alt) t.push(setTimeout(() => push('agotado', { img: alt.image, title: 'Este se agotó, pero mira este', text: alt.title, cta: 'Verlo', act: '#/tienda/producto/' + alt.slug }), 5000));
      } else if (p && state.theme.lowStock !== false && stock > 0 && stock <= (state.theme.lowStockAt || 5)) t.push(setTimeout(() => push('pocas', { icon: '⏳', title: `¡Quedan ${stock}!`, text: `${p.title} se está acabando.` }), 8000));
    }
    return () => t.forEach(clearTimeout);
  }, [enabled, path]);

  // Carrito: a los 45 s cuánto falta para el envío gratis; y aviso cuando lo alcanza.
  useEffect(() => {
    if (!enabled || !lines.length || !free) return;
    if (subtotal >= free) { if (ss.get('nx-nudge-armed-envio')) push('envioListo', { icon: '🚚', title: '¡Ya tienes envío gratis!', text: 'Tu pedido supera ' + money(free, S) + '.', cta: 'Pagar', act: 'cart' }); return; }
    ss.set('nx-nudge-armed-envio', '1');
    const t = setTimeout(() => push('envio', { icon: '🚚', title: `Te faltan ${money(free - subtotal, S)}`, text: 'para tener envío gratis.', cta: 'Ver carrito', act: 'cart' }), 45000);
    return () => clearTimeout(t);
  }, [enabled, subtotal]);

  // Turnos: uno a la vez, 20 s entre avisos, y nunca encima de la ruleta o del carrito.
  useEffect(() => {
    if (!enabled) return;
    const tick = setInterval(() => {
      const game = document.documentElement.hasAttribute('data-nx-game');
      if (game && cur) { setCur(null); return; } // la ruleta manda: el aviso se quita
      if (cur || drawer || game || !queue.current.length) return;
      if (Date.now() - lastShown.current < 20000) return;
      const n = queue.current.shift();
      ss.set('nx-nudge-' + n.id, '1'); ss.set('nx-nudge-count', String(+(ss.get('nx-nudge-count') || 0) + 1));
      lastShown.current = Date.now(); setCur(n);
    }, 800);
    return () => clearInterval(tick);
  }, [enabled, cur, drawer]);
  useEffect(() => { if (!cur) return; const t = setTimeout(() => setCur(null), 8000); return () => clearTimeout(t); }, [cur]);

  if (!cur) return null;
  const go = () => { setCur(null); if (cur.act === 'cart') openCart(); else if (cur.act) location.hash = cur.act; };
  return (
    <div className="sf-nudge" role="status" aria-live="polite">
      <div className="sf-nudge-ic">{cur.img ? <img src={sized(cur.img, 120)} alt="" /> : <span>{cur.icon}</span>}</div>
      <div className="sf-nudge-tx">
        <small>{S.storeName} · ahora</small>
        <b>{cur.title}</b>
        {cur.text && <span>{cur.text}</span>}
        {cur.cta && <button type="button" onClick={go}>{cur.cta}</button>}
      </div>
      <button type="button" className="sf-nudge-x" aria-label="Cerrar aviso" onClick={() => setCur(null)}>×</button>
    </div>
  );
}
