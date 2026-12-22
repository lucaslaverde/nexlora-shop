import React, { useContext, useEffect, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { rpc, publicSlug } from '../server/client.js';
import { ShopCtx } from '../sections/registry.jsx';
import { uid } from '../seed.js';

const on = (state, id) => !!state.apps?.[id]?.installed;

// ---------- Reseñas ----------
export function Stars({ productId, small }) {
  const { state } = useStore();
  if (!on(state, 'reviews')) return null;
  const rs = (state.reviews || []).filter(r => r.productId === productId && r.status === 'aprobada');
  if (!rs.length) return null;
  const avg = rs.reduce((s, r) => s + r.stars, 0) / rs.length;
  return <div className={'sf-stars-row' + (small ? ' small' : '')} aria-label={`${avg.toFixed(1)} de 5 estrellas`}><span className="sf-stars-on">{'★'.repeat(Math.round(avg))}</span><span className="sf-stars-off">{'★'.repeat(5 - Math.round(avg))}</span> <span className="sf-muted">{avg.toFixed(1)} ({rs.length})</span></div>;
}

export function Reviews({ product }) {
  const { state, mutate, server } = useStore();
  const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', stars: 5, text: '' });
  const [sent, setSent] = useState(false);
  if (!on(state, 'reviews')) return null;
  const moderate = state.apps.reviews.moderate !== false;
  const rs = (state.reviews || []).filter(r => r.productId === product.id && r.status === 'aprobada');
  const submit = e => {
    e.preventDefault();
    if (!f.name.trim() || f.text.trim().length < 5) return;
    if (server.mode === 'public') { rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'resena', p_data: { productId: product.id, name: f.name.trim().slice(0, 40), stars: f.stars, text: f.text.trim().slice(0, 600) } }).then(() => setSent(true)).catch(e => setErr(e.message)); return; }
    mutate(st => { (st.reviews ||= []).unshift({ id: uid('rv'), productId: product.id, name: f.name.trim().slice(0, 40), stars: f.stars, text: f.text.trim().slice(0, 600), at: new Date().toISOString(), status: moderate ? 'pendiente' : 'aprobada' }); });
    setSent(true);
  };
  return (
    <section className="sf-reviews">
      <h2 className="sf-h2">Opiniones</h2>
      {rs.length ? rs.map(r => <div key={r.id} className="sf-review"><div className="sf-stars-on">{'★'.repeat(r.stars)}<span className="sf-stars-off">{'★'.repeat(5 - r.stars)}</span></div><p>{r.text}</p><small className="sf-muted">{r.name}</small></div>) : <p className="sf-muted">Todavía no hay opiniones de este producto. ¡Sé el primero!</p>}
      {sent ? <p className="sf-ok">¡Gracias! {moderate ? 'Tu opinión se publica cuando la tienda la revise.' : 'Ya está publicada.'}</p> : (
        <form className="sf-review-form" onSubmit={submit}>
          <div className="sf-star-pick" role="radiogroup" aria-label="Calificación">{[1, 2, 3, 4, 5].map(n => <button type="button" key={n} aria-label={`${n} estrellas`} className={n <= f.stars ? 'on' : ''} onClick={() => setF({ ...f, stars: n })}>★</button>)}</div>
          <input required maxLength={40} placeholder="Tu nombre" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
          <textarea required minLength={5} maxLength={600} rows={3} placeholder="¿Qué te pareció?" value={f.text} onChange={e => setF({ ...f, text: e.target.value })} />
          {err && <p className="sf-err">{err}</p>}
          <button className="sf-btn">Enviar opinión</button>
        </form>
      )}
    </section>
  );
}

// ---------- Botón de WhatsApp ----------
export function WhatsAppFab({ path }) {
  const { state } = useStore();
  if (!on(state, 'whatsapp')) return null;
  const cfg = state.apps.whatsapp;
  const phone = String(cfg.phone ?? state.settings.checkout?.whatsapp ?? '').replace(/\D/g, '');
  if (!phone) return null;
  const slug = path.startsWith('/producto/') ? path.split('/')[2] : null;
  const p = slug && state.products.find(x => x.slug === slug);
  const text = (cfg.text ?? 'Hola, quiero información sobre {{producto}}').replace('{{producto}}', p ? p.title : 'sus productos');
  return <a className="sf-wa-fab" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" aria-label="Escribir por WhatsApp"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 .9c.3.2.5.2.6.4.1.1.1.7-.1 1.3z" /></svg></a>;
}

// ---------- Prueba social (solo compras reales: nombre y ciudad) ----------
export function SocialProof() {
  const { state } = useStore();
  const [i, setI] = useState(-1);
  const [visible, setVisible] = useState(false);
  const cfg = state.apps?.social || {};
  const days = cfg.days ?? 14; const every = Math.max(10, cfg.every ?? 25);
  const enabled = on(state, 'social');
  const recent = state.orders.filter(o => o.payment === 'pagado' && Date.now() - new Date(o.createdAt) <= days * 864e5).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  useEffect(() => {
    if (!enabled || !recent.length) return;
    const next = () => { setI(x => (x + 1) % recent.length); setVisible(true); };
    const first = setTimeout(next, 9000);
    const t = setInterval(next, every * 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [enabled, recent.length, every]);
  // Cada aviso se ve 6 segundos y se oculta hasta el siguiente.
  useEffect(() => { if (!visible) return; const t = setTimeout(() => setVisible(false), 6000); return () => clearTimeout(t); }, [visible, i]);
  if (!enabled || !visible || !recent[i]) return null;
  const o = recent[i]; const c = state.customers.find(x => x.id === o.customerId);
  const ago = Math.max(1, Math.round((Date.now() - new Date(o.createdAt)) / 36e5));
  return <div className="sf-social" role="status"><img src={o.items[0]?.image} alt="" /><div><b>{(c?.name || 'Alguien').split(' ')[0]}{o.city || c?.city ? ` de ${o.city || c.city}` : ''}</b> compró {o.items[0]?.title}<small>{ago < 48 ? `hace ${ago} h` : `hace ${Math.round(ago / 24)} días`}</small></div></div>;
}

// ---------- Venta cruzada en el carrito ----------
export function Upsell({ lines }) {
  const { state } = useStore();
  const shop = useContext(ShopCtx);
  if (!on(state, 'upsell') || !lines.length) return null;
  const cfg = state.apps.upsell;
  const p = state.products.find(x => x.id === (cfg.productId ?? 'p4'));
  if (!p || p.status !== 'activo' || p.stock <= 0 || lines.some(l => l.p.id === p.id)) return null;
  return <div className="sf-upsell"><img src={p.image} alt="" /><div><small>{cfg.text ?? 'Complétalo con'}</small><b>{p.title}</b><span>{money(p.price, state.settings)}</span></div><button onClick={() => shop.add(p)}>Agregar</button></div>;
}

// ======================= Apps nuevas =======================
// Una app de pago funciona durante su prueba gratis (14 días). El cobro del plan todavía no está conectado:
// al terminar la prueba deja de mostrarse en la tienda y el panel lo explica.
export const TRIAL_DAYS = 14;
export const trialLeft = cfg => cfg?.trialStart ? Math.ceil((new Date(cfg.trialStart).getTime() + TRIAL_DAYS * 864e5 - Date.now()) / 864e5) : 0;
export const PAID = ['together', 'badges'];
export const appOn = (state, id) => on(state, id) && (!PAID.includes(id) || state.apps[id]?.paid || trialLeft(state.apps[id]) > 0);

// ---------- Lista de deseos (gratis) ----------
const favKey = state => 'nx-fav:' + String(state.settings.storeName || 'tienda').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const readFav = state => { try { return JSON.parse(localStorage.getItem(favKey(state)) || '[]'); } catch { return []; } };
export function useFavorites() {
  const { state } = useStore();
  const [ids, setIds] = useState(() => readFav(state));
  useEffect(() => { const f = () => setIds(readFav(state)); addEventListener('nx-fav', f); addEventListener('storage', f); return () => { removeEventListener('nx-fav', f); removeEventListener('storage', f); }; }, [state.settings.storeName]);
  const toggle = id => { const next = ids.includes(id) ? ids.filter(x => x !== id) : [id, ...ids].slice(0, 60); try { localStorage.setItem(favKey(state), JSON.stringify(next)); } catch { /* */ } setIds(next); dispatchEvent(new Event('nx-fav')); };
  return { ids, toggle, has: id => ids.includes(id) };
}
export function FavHeart({ p, big }) {
  const { state } = useStore();
  const fav = useFavorites();
  if (!appOn(state, 'wishlist')) return null;
  const onIt = fav.has(p.id);
  return <button type="button" className={'sf-fav' + (onIt ? ' on' : '') + (big ? ' big' : '')} aria-pressed={onIt} aria-label={onIt ? `Quitar ${p.title} de favoritos` : `Guardar ${p.title} en favoritos`} onClick={e => { e.preventDefault(); e.stopPropagation(); fav.toggle(p.id); }}>
    <svg viewBox="0 0 24 24" width={big ? 22 : 18} height={big ? 22 : 18} aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5c3.4 0 5.7 3.4 4.2 6.8C19.5 16.4 12 21 12 21z" fill={onIt ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" /></svg>
  </button>;
}
export function FavLink() {
  const { state } = useStore();
  const fav = useFavorites();
  if (!appOn(state, 'wishlist')) return null;
  return <a className="sf-fav-link" href="#/tienda/favoritos" aria-label={`Favoritos (${fav.ids.length})`} title="Favoritos">♡{fav.ids.length > 0 && <b>{fav.ids.length}</b>}</a>;
}
export function FavoritesPage({ Card }) {
  const { state } = useStore();
  const fav = useFavorites();
  const list = fav.ids.map(id => state.products.find(p => p.id === id && p.status === 'activo')).filter(Boolean);
  if (!appOn(state, 'wishlist')) return <div className="sf-empty"><h1 className="sf-h2">Favoritos</h1><p className="sf-muted">Esta tienda no tiene lista de favoritos.</p><a className="sf-btn" href="#/tienda/coleccion/todo">Ver productos</a></div>;
  return <div style={{ padding: '40px 0 80px' }}>
    <h1 className="sf-h2">Mis favoritos</h1>
    {list.length ? <div className="sf-grid" style={{ '--cols': 4 }}>{list.map(p => <Card key={p.id} p={p} />)}</div> : <p className="sf-muted">Toca el corazón ♡ de un producto para guardarlo aquí. Se guarda en este dispositivo.</p>}
  </div>;
}

// ---------- Vistos recientemente (gratis) ----------
const seenKey = state => 'nx-seen:' + String(state.settings.storeName || 'tienda').toLowerCase().replace(/[^a-z0-9]+/g, '-');
export function RecentlyViewed({ p, Card }) {
  const { state } = useStore();
  const [ids, setIds] = useState([]);
  const enabled = appOn(state, 'recent');
  useEffect(() => {
    if (!enabled) return;
    let prev = []; try { prev = JSON.parse(localStorage.getItem(seenKey(state)) || '[]'); } catch { /* */ }
    setIds(prev.filter(x => x !== p.id));
    try { localStorage.setItem(seenKey(state), JSON.stringify([p.id, ...prev.filter(x => x !== p.id)].slice(0, 12))); } catch { /* */ }
  }, [p.id, enabled]);
  if (!enabled) return null;
  const list = ids.map(id => state.products.find(x => x.id === id && x.status === 'activo')).filter(Boolean).slice(0, 4);
  if (!list.length) return null;
  return <section className="sf-recent"><h2 className="sf-h2 sf-related-h">{state.apps.recent.title || 'Vistos recientemente'}</h2><div className="sf-grid" style={{ '--cols': 4, paddingBottom: 60 }}>{list.map(x => <Card key={x.id} p={x} />)}</div></section>;
}

// ---------- Pedido mínimo (gratis) ----------
export function minOrderMissing(state, subtotalAfterDiscounts) {
  if (!appOn(state, 'minorder')) return 0;
  const min = Number(state.apps.minorder.min) || 0;
  return min > 0 && subtotalAfterDiscounts < min ? min - subtotalAfterDiscounts : 0;
}

// ---------- Empaque y mensaje de regalo (gratis) ----------
export function GiftOption({ value, onChange }) {
  const { state } = useStore();
  if (!appOn(state, 'gift')) return null;
  const cfg = state.apps.gift;
  return <div className="sf-gift">
    <label><input type="checkbox" checked={!!value.on} onChange={e => onChange({ ...value, on: e.target.checked })} /> 🎁 {cfg.label || 'Es para regalo'}</label>
    {value.on && <textarea rows={2} maxLength={200} placeholder={cfg.placeholder || 'Mensaje para la tarjeta (opcional)'} value={value.text || ''} onChange={e => onChange({ ...value, text: e.target.value })} />}
    {value.on && cfg.note && <small className="sf-muted">{cfg.note}</small>}
  </div>;
}
export const giftNote = g => (g?.on ? `🎁 Para regalo${g.text?.trim() ? `. Mensaje: «${g.text.trim().slice(0, 200)}»` : ''}` : '');

// ---------- Comprados juntos (de pago) ----------
export function togetherFor(state, p) {
  const cfg = state.apps?.together || {};
  const manual = (cfg.pairs || []).find(x => x.a === p.id)?.b;
  const ok = id => { const x = state.products.find(y => y.id === id); return x && x.id !== p.id && x.status === 'activo' && totalStockOf(x) > 0 && !(x.variants || []).length ? x : null; };
  if (manual && ok(manual)) return ok(manual);
  const count = {};
  for (const o of state.orders || []) if (o.items?.some(i => i.productId === p.id)) for (const i of o.items) if (i.productId !== p.id) count[i.productId] = (count[i.productId] || 0) + i.qty;
  const best = Object.entries(count).sort((a, b) => b[1] - a[1]).map(([id]) => ok(id)).find(Boolean);
  return best || state.products.find(x => x.id !== p.id && x.collection !== p.collection && x.status === 'activo' && totalStockOf(x) > 0 && !(x.variants || []).length) || null;
}
const totalStockOf = p => ((p.variants || []).length ? p.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0) : Number(p.stock) || 0);
export function BoughtTogether({ p, add }) {
  const { state } = useStore();
  if (!appOn(state, 'together') || (p.variants || []).length) return null;
  const o = togetherFor(state, p);
  if (!o || (o.variants || []).length) return null;
  const S = state.settings;
  return <section className="sf-together">
    <h3>{state.apps.together.title || 'Se compran juntos'}</h3>
    <div className="sf-together-row">
      <img src={p.image} alt="" /><span>+</span><a href={'#/tienda/producto/' + o.slug}><img src={o.image} alt="" /></a>
      <div><div>{p.title} + <a href={'#/tienda/producto/' + o.slug}>{o.title}</a></div><b>{money(p.price + o.price, S)}</b></div>
      <button className="sf-btn sm" onClick={() => { add(p, 1, undefined, { silent: true }); add(o, 1); }}>Agregar los dos</button>
    </div>
  </section>;
}

// ---------- Etiquetas inteligentes (de pago) ----------
export function SmartBadge({ p }) {
  const { state } = useStore();
  if (!appOn(state, 'badges')) return null;
  const cfg = state.apps.badges;
  const tags = (p.tags || []).map(t => String(t).toLowerCase());
  const freeFrom = state.settings.shipping?.freeFrom;
  const b = tags.includes('mas-vendido') && cfg.best !== false ? ['Más vendido', 'best']
    : tags.includes('nuevo') && cfg.fresh !== false ? ['Nuevo', 'new']
    : cfg.ship && freeFrom && p.price >= freeFrom ? ['Envío gratis', 'ship'] : null;
  return b ? <span className={'sf-smart ' + b[1]}>{b[0]}</span> : null;
}

// ---------- Pago a cuotas (aviso tipo Addi) ----------
export function cuotaText(state, price) {
  if (!on(state, 'cuotas')) return '';
  const cfg = state.apps.cuotas || {};
  const n = Math.min(24, Math.max(2, Number(cfg.n) || 4));
  if (!(price > 0) || price < (Number(cfg.min) || 0)) return '';
  const valor = money(Math.ceil(price / n), state.settings);
  return (cfg.text || 'O págalo en {{n}} cuotas de {{valor}} con {{entidad}}')
    .replaceAll('{{n}}', String(n)).replaceAll('{{valor}}', valor).replaceAll('{{entidad}}', cfg.provider || 'Addi');
}
export function Cuotas({ price }) {
  const { state } = useStore();
  const t = cuotaText(state, price);
  return t ? <p className="sf-cuotas">{t}</p> : null;
}
