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
  // Sale con el WhatsApp de Configuración aunque la app no esté «instalada»; solo se oculta si el dueño la apaga.
  const cfg = state.apps?.whatsapp || {};
  if (cfg.installed === false) return null;
  if (/^\/(checkout)/.test(path)) return null;
  const phone = String(cfg.phone || state.settings.checkout?.whatsapp || '').replace(/\D/g, '');
  if (phone.length < 10 || phone === '573000000000') return null;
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
