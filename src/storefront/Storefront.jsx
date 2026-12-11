import React, { useEffect, useRef, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { RenderSection, ShopCtx, ProductCard, themeVars } from '../sections/registry.jsx';
import { priceCart, productTier, shippingQuote, resolveLine, lineKey, hasVariants, firstAvailable, totalStock } from '../commerce/pricing.js';
import { ensureContact, createOrder, log } from '../crm/engine.js';
import { rpc, publicSlug } from '../server/client.js';
import { restockAt, restockText } from '../commerce/restock.js';
import { productImages } from '../admin/media.js';
import { DEPARTAMENTOS } from '../seed2.js';
import GameHost from '../games/GameHost.jsx';
import ChatWidget from '../assistant/ChatWidget.jsx';
import { inCollection } from '../commerce/collections.js';
import { Reviews, WhatsAppFab, SocialProof, Upsell, Stars } from './StoreApps.jsx';

const CART_KEY = 'nexlora-shop-cart';
const UTM_KEY = 'nx-utm';
const readCart = () => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; } };

// Guarda las UTM del último clic en anuncio (?utm_source=meta…). Se atribuye si compra en 7 días.
function captureUtm() {
  try {
    const q = new URLSearchParams(location.search + '&' + (location.hash.split('?')[1] || ''));
    if (!q.get('utm_source')) return;
    localStorage.setItem(UTM_KEY, JSON.stringify({ source: q.get('utm_source'), medium: q.get('utm_medium') || '', campaign: q.get('utm_campaign') || '', content: q.get('utm_content') || '', at: new Date().toISOString() }));
  } catch { /* sin almacenamiento */ }
}
export function readUtm() {
  try { const u = JSON.parse(localStorage.getItem(UTM_KEY)); if (u && Date.now() - new Date(u.at).getTime() <= 7 * 864e5) return u; } catch { /* */ }
  return null;
}

export default function Storefront({ path, preview }) {
  const { state } = useStore();
  const [cart, setCart] = useState(readCart);
  const [drawer, setDrawer] = useState(false);
  const [toast, setToast] = useState('');
  useEffect(() => { captureUtm(); }, []);
  useEffect(() => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* */ } }, [cart]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2200); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { window.scrollTo(0, 0); }, [path]);

  const sectionsOf = page => (preview ? page.sections : page.published?.sections) || [];
  const home = state.pages.find(p => p.kind === 'inicio');
  const chrome = sectionsOf(home);
  const header = chrome.filter(s => ['announcement', 'header'].includes(s.type) && !s.hidden);
  const footer = chrome.filter(s => s.type === 'footer' && !s.hidden);

  const add = (p, qty = 1, variantId) => {
    // Un producto con variantes que se agrega desde una tarjeta usa la primera variante disponible.
    const vid = variantId || (hasVariants(p) ? firstAvailable(p)?.id : undefined);
    const k = lineKey(p.id, vid);
    setCart(c => { const ex = c.find(i => lineKey(i.productId, i.variantId) === k); return ex ? c.map(i => lineKey(i.productId, i.variantId) === k ? { ...i, qty: i.qty + qty } : i) : [...c, { productId: p.id, variantId: vid, qty }]; });
    setToast(`Agregado: ${p.title}`);
    setDrawer(true);
  };
  const lines = cart.map(i => resolveLine(state, i)).filter(Boolean);
  const count = lines.reduce((s, i) => s + i.qty, 0);
  const qtyOf = id => lines.filter(l => l.p.collection === state.products.find(p => p.id === id)?.collection).reduce((s, l) => s + l.qty, 0);
  const shop = { add, count, open: () => setDrawer(true), qtyOf, lines, clear: () => setCart([]) };

  const parts = path.split('/').filter(Boolean);
  let body;
  if (!parts.length) body = sectionsOf(home).filter(s => !s.hidden).map(s => <LiveSection key={s.id} section={s} />);
  else if (parts[0] === 'p') {
    const page = state.pages.find(p => p.slug === parts[1]);
    body = page ? sectionsOf(page).filter(s => !s.hidden).map(s => <LiveSection key={s.id} section={s} />) : <NotFound />;
  } else {
    let inner;
    if (parts[0] === 'producto') inner = <ProductPage key={parts[1]} slug={parts[1]} add={add} />;
    else if (parts[0] === 'coleccion') inner = <CollectionPage id={parts[1]} />;
    else if (parts[0] === 'buscar') inner = <CollectionPage search />;
    else if (parts[0] === 'checkout') inner = <Checkout lines={lines} onDone={() => setCart([])} />;
    else if (parts[0] === 'gracias') inner = <Thanks number={parts[1]} />;
    else inner = <NotFound />;
    body = <>{header.map(s => <RenderSection key={s.id} section={s} />)}<div className="sf-wrap">{inner}</div>{footer.map(s => <RenderSection key={s.id} section={s} />)}</>;
  }

  if (state.settings.password && !preview && !sessionStorage.getItem('nx-pass')) return <PasswordPage />;
  const inCheckout = parts[0] === 'checkout';

  return (
    <ShopCtx.Provider value={shop}>
      <div className={'sf' + (state.theme.glass ? ' sf-glass' : '')} style={themeVars(state.theme)}>
        {body}
        {drawer && <CartDrawer lines={lines} setCart={setCart} close={() => setDrawer(false)} />}
        {toast && <div className="sf-toast">{toast}</div>}
        {state.theme.glass && !inCheckout && <TabBar path={path} count={count} openCart={() => setDrawer(true)} />}
        {!preview && !inCheckout && <GameHost path={path} />}
        {!preview && state.settings.assistant?.enabled && <ChatWidget />}
        {!preview && <WhatsAppFab path={path} />}
        {!preview && !inCheckout && <SocialProof />}
        <div className="sf-preview-bar">{preview ? 'Vista previa del borrador' : 'Tienda en vivo'} <a href="#/">Volver al panel</a></div>
      </div>
    </ShopCtx.Provider>
  );
}

function NotFound() { return <div className="sf-wrap center" style={{ padding: '120px 0' }}><h1 className="sf-h2">Página no encontrada</h1><a className="sf-btn" href="#/tienda">Ir al inicio</a></div>; }

function PasswordPage() {
  const [v, setV] = useState('');
  return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'Inter' }}><form onSubmit={e => { e.preventDefault(); sessionStorage.setItem('nx-pass', '1'); location.reload(); }} style={{ textAlign: 'center' }}><h2>Muy pronto abrimos</h2><p>Esta tienda está protegida con contraseña.</p><input value={v} onChange={e => setV(e.target.value)} placeholder="Contraseña" style={{ padding: 10 }} /> <button>Entrar</button></form></div>;
}

// Tabla de escalones como la de Black Days de Devier: precio por unidad en cada escalón,
// el escalón alcanzado marcado y el aviso «Ya tienes N en el carrito».
function TierTable({ d, units, price, inCart, S }) {
  const current = [...d.tiers].reverse().find(t => units >= t.qty);
  return (
    <div className="sf-tierbox">
      <div className="sf-tierbox-h">{d.title} · entre más llevas, más descuento</div>
      {d.tiers.map((t, i) => (
        <div key={t.qty} className={'sf-tierrow' + (current?.qty === t.qty ? ' on' : '')}>
          <span>{i === d.tiers.length - 1 ? `${t.qty} o más` : `${t.qty} ${t.qty === 1 ? 'unidad' : 'unidades'}`}</span>
          <span><em>-{t.pct}%</em> <b>{money(Math.round(price * (1 - t.pct / 100)), S)}</b> c/u</span>
        </div>
      ))}
      {inCart > 0 && <p className="sf-tierbox-note">Ya tienes {inCart} en el carrito: con {inCart + 1 === units ? 'este' : 'estos'} quedas en {current?.pct || 0}% OFF.</p>}
    </div>
  );
}

// Fecha estimada de entrega: hora de corte + días de la zona, sin contar domingos.
function addBusinessDays(d, n) { const x = new Date(d); let k = 0; while (k < n) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0) k++; } return x; }
function DeliveryEstimate() {
  const { state } = useStore();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const sh = state.settings.shipping;
  if (!sh) return null;
  const cutoff = sh.cutoffHour ?? 14;
  const days = (sh.zones[0]?.days || '1-3').match(/\d+/g)?.map(Number) || [1, 3];
  const d0 = new Date(now); const cut = new Date(now); cut.setHours(cutoff, 0, 0, 0);
  const shipDay = d0 < cut && d0.getDay() !== 0 ? d0 : addBusinessDays(d0, 1);
  const from = addBusinessDays(shipDay, days[0]); const to = addBusinessDays(shipDay, days[1] ?? days[0]);
  const left = cut - d0; const h = Math.floor(left / 36e5); const m = Math.floor(left / 6e4) % 60;
  const f = x => x.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  return (
    <div className="sf-eta">
      <p>🕑 {left > 0 && d0.getDay() !== 0 ? <>Pide en las próximas <b>{h} h {m} min</b> y</> : 'Si pides hoy,'} lo recibes entre <b>{f(from)}</b> y <b>{f(to)}</b> ({sh.zones[0]?.name}).</p>
      <div className="sf-eta-line"><div><span>🛍️</span><small>{f(d0)}</small>Pedido</div><i /><div><span>📦</span><small>{f(shipDay)}</small>Preparación</div><i /><div><span>📍</span><small>{f(from)}–{f(to)}</small>Entrega</div></div>
    </div>
  );
}

// Edición limitada numerada (como la «Exclusive member N.º 001 / 500» de Devier).
function LimitedEdition({ p }) {
  const { state } = useStore();
  if (!p.limited?.enabled || !p.limited.total) return null;
  const sold = p.limited.sold ?? state.orders.filter(o => o.payment === 'pagado' || o.codStatus === 'confirmado').reduce((s, o) => s + o.items.filter(i => i.productId === p.id).reduce((a, i) => a + i.qty, 0), 0);
  const left = Math.max(0, p.limited.total - sold);
  const n = String(Math.min(sold + 1, p.limited.total)).padStart(3, '0');
  return (
    <div className="sf-limited">
      <div className="sf-limited-k">{p.limited.label || 'Edición limitada'}</div>
      <div className="sf-limited-s">Tu unidad sería la</div>
      <div className="sf-limited-n">N.º {n} / {p.limited.total}</div>
      <div className="sf-limited-bar"><i style={{ width: `${(left / p.limited.total) * 100}%` }} /></div>
      <div className="sf-limited-s">Quedan <b>{left}</b> de {p.limited.total}</div>
    </div>
  );
}

// Galería de la ficha: foto grande + miniaturas; al elegir una variante con foto, salta a esa foto.
function Gallery({ p0, v, title }) {
  const base = productImages(p0);
  const imgs = [...base, ...(p0.variants || []).map(x => x.image).filter(src => src && !base.some(b => b.src === src)).map(src => ({ src, alt: '' }))];
  const [i, setI] = useState(0);
  React.useEffect(() => { if (v?.image) { const k = imgs.findIndex(x => x.src === v.image); if (k >= 0) setI(k); } }, [v?.id]);
  const cur = imgs[i] || imgs[0];
  if (!cur) return <div className="sf-gal"><div className="sf-gal-ph" /></div>;
  return (
    <div className="sf-gal">
      <div className="sf-gal-main">
        <img src={cur.src} alt={cur.alt || title} />
        {imgs.length > 1 && <><button className="sf-gal-nav prev" aria-label="Foto anterior" onClick={() => setI((i - 1 + imgs.length) % imgs.length)}>‹</button><button className="sf-gal-nav next" aria-label="Foto siguiente" onClick={() => setI((i + 1) % imgs.length)}>›</button><span className="sf-gal-count">{i + 1} / {imgs.length}</span></>}
      </div>
      {imgs.length > 1 && <div className="sf-gal-thumbs">{imgs.map((im, k) => <button key={im.src + k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Ver foto ${k + 1}`}><img src={im.src} alt="" loading="lazy" /></button>)}</div>}
    </div>
  );
}

// Agotado: dice cuándo vuelve (si hay una orden de compra en camino) y guarda a quien quiere que le avisen.
function BackInStock({ p0, v }) {
  const { state, mutate, server } = useStore();
  const [f, setF] = useState({ name: '', phone: '' });
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const when = restockAt(state, p0.id, v?.id);
  const what = p0.title + (v ? ' · ' + Object.values(v.options || {}).join(' / ') : '');
  const tag = 'espera-' + p0.slug;
  const send = e => {
    e.preventDefault(); setErr('');
    const phone = f.phone.trim();
    const isMail = phone.includes('@');
    if (!isMail && phone.replace(/\D/g, '').length < 10) return setErr('Escribe un celular de 10 dígitos o un correo.');
    const ct = { name: f.name.trim() || 'Cliente', ...(isMail ? { email: phone } : { phone }) };
    const message = `Quiere que le avisen cuando vuelva ${what}`;
    if (server?.mode === 'public') { rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'contacto', p_data: { ...ct, source: 'Avísame cuando vuelva', message, tag } }).then(() => setSent(true)).catch(x => setErr(x.message)); return; }
    mutate(st => { const c = ensureContact(st, { ...ct, source: 'Avísame cuando vuelva' }); if (!c.tags.includes(tag)) c.tags.push(tag); log(st, 'contacto_web', c.id, { mensaje: message }); });
    setSent(true);
  };
  return (
    <div className="sf-restock">
      <b>{when ? `Vuelve ${restockText(when)}` : 'Agotado por ahora'}</b>
      <span>{when ? 'Ya viene en camino. Déjanos tu WhatsApp y te escribimos apenas llegue.' : 'Déjanos tu WhatsApp y te escribimos apenas vuelva.'}</span>
      {sent ? <p className="sf-ok">Listo, te avisamos. 🙌</p> : (
        <form onSubmit={send}>
          <input className="sf-input" placeholder="Tu nombre" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} aria-label="Tu nombre" />
          <input className="sf-input" placeholder="Celular o correo" required value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} aria-label="Celular o correo" />
          <button className="sf-btn">Avísame</button>
        </form>
      )}
      {err && <p className="sf-err">{err}</p>}
    </div>
  );
}

function ProductPage({ slug, add }) {
  const { state } = useStore();
  const shop = React.useContext(ShopCtx);
  const p0 = state.products.find(x => x.slug === slug);
  const [qty, setQty] = useState(1);
  const [vid, setVid] = useState(() => (p0 ? firstAvailable(p0)?.id : null));
  if (!p0) return <NotFound />;
  const v = hasVariants(p0) ? p0.variants.find(x => x.id === vid) || p0.variants[0] : null;
  // La variante elegida define precio, stock e imagen (como «fotos por color»).
  const p = v ? { ...p0, price: v.price, compareAt: v.compareAt ?? p0.compareAt, stock: v.stock, image: v.image || p0.image } : p0;
  const inCart = shop.qtyOf(p.id);
  const tier = productTier(state, p, inCart + qty);
  const pick = (name, value) => {
    const want = { ...(v?.options || {}), [name]: value };
    const match = p0.variants.find(x => Object.entries(want).every(([k, val]) => x.options[k] === val)) || p0.variants.find(x => x.options[name] === value);
    if (match) setVid(match.id);
  };
  const related = state.products.filter(x => x.collection === p.collection && x.id !== p.id && x.status === 'activo').slice(0, 4);
  const sub = state.products.find(x => x.collection === p.collection && x.id !== p.id && x.status === 'activo' && totalStock(x) > 0);
  return (
    <>
      <div className="sf-product">
        <Gallery p0={p0} v={v} title={p.title} />
        <div>
          <p className="sf-eyebrow">{state.collections.find(c => c.id === p.collection)?.title}</p>
          <h1 className="sf-h2">{p.title}</h1>
          <Stars productId={p.id} />
          <div className="sf-price" style={{ fontSize: 24, margin: '8px 0 12px' }}>
            {tier?.tier ? <>{money(tier.price, state.settings)} <s>{money(p.price, state.settings)}</s></> : <>{money(p.price, state.settings)} {p.compareAt > p.price && <s>{money(p.compareAt, state.settings)}</s>}</>}
          </div>
          {(p0.options || []).filter(o => o.values.length).map(o => (
            <div key={o.name} className="sf-opt">
              <span>{o.name}: <b>{v?.options[o.name]}</b></span>
              <div>{o.values.map(val => {
                // Agotada = la combinación con lo demás que ya elegiste no tiene stock.
                const want = { ...(v?.options || {}), [o.name]: val };
                const exact = p0.variants.find(x => Object.entries(want).every(([k, w]) => x.options[k] === w));
                const out = exact ? exact.stock <= 0 : p0.variants.filter(x => x.options[o.name] === val).every(x => x.stock <= 0);
                return <button key={val} className={(v?.options[o.name] === val ? 'on' : '') + (out ? ' out' : '')} onClick={() => pick(o.name, val)} aria-pressed={v?.options[o.name] === val}>{val}</button>;
              })}</div>
            </div>
          ))}
          {tier && p.stock > 0 && <TierTable d={tier.discount} units={inCart + qty} price={p.price} inCart={inCart} S={state.settings} />}
          {tier?.next && p.stock > 0 && <p className="sf-tier-next">Lleva {tier.next.qty - (inCart + qty)} más y pagas {tier.next.pct}% menos en todos.</p>}
          <LimitedEdition p={p0} />
          <p className="sf-lead" style={{ marginTop: 16 }}>{p.description}</p>
          <div className="sf-row" style={{ alignItems: 'center', marginBottom: 16 }}>
            {p.stock > 0 && <div className="sf-qty"><button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Menos">−</button><span>{qty}</span><button onClick={() => setQty(qty + 1)} aria-label="Más">+</button></div>}
            <button className="sf-btn" disabled={p.stock <= 0} onClick={() => add(p0, qty, v?.id)}>{p.stock <= 0 ? 'Agotado' : 'Agregar al carrito'}</button>
          </div>
          {p.stock > 0 && p.stock < 10 && <div className="sf-stockbar"><span>¡Quedan solo {p.stock}!</span><i style={{ width: `${Math.max(8, p.stock * 10)}%` }} /></div>}
          {p.stock > 0 && <DeliveryEstimate />}
          {p.stock <= 0 && <BackInStock p0={p0} v={v} />}
          {p.stock <= 0 && sub && <p className="sf-muted">{v ? 'Esta opción se agotó.' : 'Este se agotó.'} Te puede gustar <a className="sf-link" href={'#/tienda/producto/' + sub.slug}>{sub.title}</a>.</p>}
        </div>
      </div>
      <Reviews product={p} />
      {!!related.length && <><h2 className="sf-h2 sf-related-h">También te puede gustar</h2><div className="sf-grid" style={{ '--cols': 4, paddingBottom: 80 }}>{related.map(r => <ProductCard key={r.id} p={r} />)}</div></>}
    </>
  );
}

const minPrice = p => (p.variants?.length ? Math.min(...p.variants.map(v => v.price)) : p.price);
const niceRound = n => { const m = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / m) * m; };
const SORTS = [['destacados', 'Destacados'], ['nuevos', 'Lo más nuevo'], ['precio-asc', 'Precio: menor a mayor'], ['precio-desc', 'Precio: mayor a menor'], ['nombre', 'Nombre A-Z']];

// Catálogo con filtros: buscador, categoría, disponibilidad, rango de precio, opciones (talla,
// tamaño…) y orden. Todo se combina y se puede limpiar con un toque.
function CollectionPage({ id, search }) {
  const { state } = useStore();
  const S = state.settings;
  const c = state.collections.find(x => x.id === id);
  const [sort, setSort] = useState('destacados');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [avail, setAvail] = useState(false);
  const [price, setPrice] = useState('');
  const [opts, setOpts] = useState({});
  const qRef = useRef(null);
  useEffect(() => { if (search) qRef.current?.focus(); }, [search]);
  useEffect(() => { setCat(''); setPrice(''); setOpts({}); setQ(''); setAvail(false); }, [id]);

  const base = state.products.filter(p => p.status === 'activo' && (!c || inCollection(state, p, id)));
  const cats = c ? [] : state.collections.filter(col => base.some(p => inCollection(state, p, col.id)));
  // Tres rangos de precio a partir de los precios reales, redondeados.
  const prices = base.map(minPrice).sort((x, y) => x - y);
  const t1 = prices.length > 2 ? niceRound(prices[Math.floor(prices.length / 3)]) : 0;
  const t2 = prices.length > 2 ? niceRound(prices[Math.floor(prices.length * 2 / 3)]) : 0;
  const ranges = t1 && t2 > t1 ? [['a', `Hasta ${money(t1, S)}`, x => x <= t1], ['b', `${money(t1, S)} – ${money(t2, S)}`, x => x > t1 && x <= t2], ['c', `Más de ${money(t2, S)}`, x => x > t2]] : [];
  // Opciones presentes en los productos (por ejemplo Talla: 2, 4, 6).
  const optMap = {};
  base.forEach(p => (p.options || []).forEach(o => { optMap[o.name] = optMap[o.name] || []; o.values.forEach(v => { if (!optMap[o.name].includes(v)) optMap[o.name].push(v); }); }));
  const toggleOpt = (n, v) => setOpts(o => { const cur = o[n] || []; const nx = cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v]; return { ...o, [n]: nx }; });

  const norm = t => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const words = norm(q).split(/\s+/).filter(Boolean);
  let list = base.filter(p => {
    if (cat && !inCollection(state, p, cat)) return false;
    if (words.length) { const hay = norm([p.title, p.description, (p.tags || []).join(' '), state.collections.find(x => x.id === p.collection)?.title].join(' ')); if (!words.every(w => hay.includes(w))) return false; }
    if (price) { const r = ranges.find(x => x[0] === price); if (r && !r[2](minPrice(p))) return false; }
    const want = Object.entries(opts).filter(([, v]) => v.length);
    if (want.length) {
      if (!p.variants?.length) return false;
      return p.variants.some(v => want.every(([n, vals]) => vals.includes(v.options?.[n])) && (!avail || v.stock > 0));
    }
    if (avail && totalStock(p) <= 0) return false;
    return true;
  });
  if (sort === 'precio-asc') list = [...list].sort((a, b) => minPrice(a) - minPrice(b));
  if (sort === 'precio-desc') list = [...list].sort((a, b) => minPrice(b) - minPrice(a));
  if (sort === 'nombre') list = [...list].sort((a, b) => a.title.localeCompare(b.title));
  if (sort === 'nuevos') list = [...list].reverse();
  const active = !!(q || cat || avail || price || Object.values(opts).some(v => v.length));
  const clear = () => { setQ(''); setCat(''); setAvail(false); setPrice(''); setOpts({}); };

  return (
    <div className="sf-catalog" style={{ padding: '40px 0 80px' }}>
      <div className="sf-row" style={{ justifyContent: 'space-between', alignItems: 'end', marginBottom: 18 }}>
        <div><h1 className="sf-h2">{search ? 'Buscar' : c?.title || 'Todos los productos'}</h1>{c?.description && <p className="sf-muted">{c.description}</p>}</div>
      </div>
      <div className="sf-filters">
        <label className="sf-search">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15zm5.3-2.2L21 21" /></svg>
          <input ref={qRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar productos" aria-label="Buscar productos" />
          {q && <button onClick={() => setQ('')} aria-label="Borrar búsqueda">×</button>}
        </label>
        <div className="sf-chips" role="group" aria-label="Filtros">
          {cats.map(col => <button key={col.id} className={'sf-chip' + (cat === col.id ? ' on' : '')} aria-pressed={cat === col.id} onClick={() => setCat(cat === col.id ? '' : col.id)}>{col.title}</button>)}
          {!!cats.length && <i className="sf-chip-sep" />}
          <button className={'sf-chip' + (avail ? ' on' : '')} aria-pressed={avail} onClick={() => setAvail(!avail)}>Disponible</button>
          {ranges.map(r => <button key={r[0]} className={'sf-chip' + (price === r[0] ? ' on' : '')} aria-pressed={price === r[0]} onClick={() => setPrice(price === r[0] ? '' : r[0])}>{r[1]}</button>)}
          {Object.entries(optMap).map(([n, vals]) => <React.Fragment key={n}><i className="sf-chip-sep" />{vals.map(v => { const on = (opts[n] || []).includes(v); return <button key={v} className={'sf-chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggleOpt(n, v)}><small>{n}</small> {v}</button>; })}</React.Fragment>)}
        </div>
        <div className="sf-filters-end">
          <span className="sf-count">{list.length} {list.length === 1 ? 'producto' : 'productos'}</span>
          {active && <button className="sf-clear" onClick={clear}>Limpiar</button>}
          <select value={sort} onChange={e => setSort(e.target.value)} className="sf-sort" aria-label="Ordenar">{SORTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        </div>
      </div>
      {list.length
        ? <div className="sf-grid" style={{ '--cols': 4 }}>{list.map(p => <ProductCard key={p.id} p={p} />)}</div>
        : <div className="sf-empty"><b>No encontramos productos con esos filtros.</b><p className="sf-muted">Prueba quitando alguno.</p>{active && <button className="sf-btn" onClick={clear}>Limpiar filtros</button>}</div>}
    </div>
  );
}

// Barra de pestañas flotante de vidrio (solo en el teléfono y con el tema de vidrio).
// Se encoge al bajar y vuelve al subir, como en iOS.
function TabBar({ path, count, openCart }) {
  const at = path.split('/').filter(Boolean)[0] || '';
  const ic = d => <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>;
  return (
    <nav className="sf-tabbar" aria-label="Navegación">
      <a href="#/tienda" className={!at ? 'on' : ''}>{ic('M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z')}<span>Inicio</span></a>
      <a href="#/tienda/coleccion/todo" className={at === 'coleccion' || at === 'producto' ? 'on' : ''}>{ic('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z')}<span>Tienda</span></a>
      <a href="#/tienda/buscar" className={at === 'buscar' ? 'on' : ''}>{ic('M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15zm5.3-2.2L21 21')}<span>Buscar</span></a>
      <button onClick={openCart}>{ic('M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0')}{!!count && <em>{count}</em>}<span>Carrito</span></button>
    </nav>
  );
}

function CartDrawer({ lines, setCart, close }) {
  const { state } = useStore();
  const S = state.settings;
  const setQty = (k, q) => setCart(c => q <= 0 ? c.filter(i => lineKey(i.productId, i.variantId) !== k) : c.map(i => lineKey(i.productId, i.variantId) === k ? { ...i, qty: q } : i));
  const pr = priceCart(state, lines, {});
  const after = pr.subtotal - pr.discount;
  const free = S.shipping?.freeFrom;
  return (
    <>
      <div className="sf-drawer-bg" onClick={close} />
      <aside className="sf-drawer">
        <header><b>Tu carrito</b><button onClick={close} aria-label="Cerrar">×</button></header>
        {pr.tierInfo.map(t => (
          <div key={t.discount.id} className="sf-cart-tier">
            <div>{t.tier ? <>🎉 <b>{t.tier.pct}% de descuento</b> en {t.units} {t.units === 1 ? 'producto' : 'productos'} de la promo.</> : null} {t.next ? <>Agrega <b>{t.missing}</b> más y sube a <b>{t.next.pct}%</b>.</> : <b>¡Tienes el máximo descuento!</b>}</div>
            <div className="sf-progress"><i style={{ width: `${Math.min(100, (t.units / t.discount.tiers[t.discount.tiers.length - 1].qty) * 100)}%` }} /></div>
          </div>
        ))}
        {free && lines.length > 0 && <div className="sf-cart-ship">{after >= free ? '🚚 Tienes envío gratis' : `Te faltan ${money(free - after, S)} para envío gratis`}<div className="sf-progress"><i style={{ width: `${Math.min(100, (after / free) * 100)}%` }} /></div></div>}
        <div className="sf-drawer-items">
          {!lines.length && <p className="sf-muted" style={{ padding: '40px 0', textAlign: 'center' }}>Tu carrito está vacío.</p>}
          {lines.map(l => {
            const off = pr.tierLines[l.key] || 0;
            return (
              <div key={l.key} className="sf-line">
                <img src={l.p.image} alt="" />
                <div><div style={{ fontWeight: 600, fontSize: 14 }}>{l.p.title}</div><div className="sf-qty" style={{ marginTop: 6 }}><button onClick={() => setQty(l.key, l.qty - 1)} aria-label="Quitar uno">−</button><span>{l.qty}</span><button onClick={() => setQty(l.key, l.qty + 1)} aria-label="Agregar uno">+</button></div></div>
                <div className="r"><b>{money(l.p.price * l.qty - off, S)}</b>{off > 0 && <div><s className="sf-muted" style={{ fontSize: 12 }}>{money(l.p.price * l.qty, S)}</s></div>}</div>
              </div>
            );
          })}
        </div>
        <Upsell lines={lines} />
        <footer>
          {pr.discount > 0 && <div className="sf-sumrow"><span>Ahorras</span><b style={{ color: 'var(--sf-primary)' }}>−{money(pr.discount, S)}</b></div>}
          <div className="sf-sumrow"><span>Subtotal</span><b>{money(after, S)}</b></div>
          <a className="sf-btn" href="#/tienda/checkout" onClick={close} style={lines.length ? {} : { pointerEvents: 'none', opacity: .5 }}>Finalizar compra</a>
        </footer>
      </aside>
    </>
  );
}

const PAY_LABEL = { contraentrega: 'Pago contra entrega', transferencia: 'Transferencia bancaria', whatsapp: 'Acordar por WhatsApp' };

function Checkout({ lines, onDone }) {
  const { state, mutate, server } = useStore();
  const pub = server.mode === 'public';
  const S = state.settings;
  const ck = S.checkout || {};
  const [busy, setBusy] = useState(false); const [sendErr, setSendErr] = useState('');
  // Si ganó un código en un juego, ya viene puesto.
  const won = (() => { try { return sessionStorage.getItem('nx-code') || ''; } catch { return ''; } })();
  const [f, setF] = useState({ name: '', email: '', phone: '', department: 'Antioquia', city: '', address: '', method: 'envio', code: won, pay: 'contraentrega', notes: '' });
  const [code, setCode] = useState(won);
  const started = useRef(false);
  const pr0 = priceCart(state, lines, { code, department: f.department, method: f.method });
  // Tienda real: el total lo confirma el servidor (los códigos no son públicos y es lo que se cobrará).
  const [sq, setSq] = useState(null);
  const itemsKey = JSON.stringify(lines.map(l => [l.p.id, l.p.variantId || null, l.qty]));
  useEffect(() => {
    if (!pub || !lines.length) return;
    const t = setTimeout(() => rpc('quote_cart', { p_slug: publicSlug(), p_items: lines.map(l => ({ productId: l.p.id, variantId: l.p.variantId || null, qty: l.qty })), p_opts: { code, department: f.department, method: f.method } }).then(setSq).catch(() => setSq(null)), 350);
    return () => clearTimeout(t);
  }, [pub, itemsKey, code, f.department, f.method]);
  const pr = pub && sq ? { ...pr0, ...sq, code: !sq.codeError && code ? { code: code.toUpperCase() } : null } : pr0;
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const payOptions = [{ id: 'contraentrega', ok: pr.cod.ok, why: pr.cod.why }, { id: 'transferencia', ok: true }];
  const pay = payOptions.find(o => o.id === f.pay)?.ok ? f.pay : 'transferencia';

  // Cuando ya dejó correo Y celular (o solo correo si el celular es opcional), el CRM lo conoce:
  // si no termina, entra al flujo de carrito abandonado. Se espera a tener ambos datos para no
  // crear dos contactos de la misma persona (uno con correo y otro con celular).
  const emailOk = /^\S+@\S+\.\S+$/.test(f.email);
  const phoneOk = f.phone.replace(/\D/g, '').length >= 10;
  const ready = emailOk && (phoneOk || !ck.requirePhone);
  useEffect(() => {
    if (started.current || !ready) return;
    const t = setTimeout(() => {
      if (started.current) return;
      started.current = true;
      const info = { name: f.name, email: f.email, phone: f.phone, city: f.city, productos: lines.map(l => l.p.title).join(', '), total: pr.total, producto: lines[0]?.p.title, enlace: location.href.split('#')[0] + '#/tienda/checkout' };
      if (pub) { rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'checkout', p_data: info }).catch(() => {}); return; }
      mutate(st => {
        const c = ensureContact(st, { name: f.name, email: f.email, phone: f.phone, city: f.city, source: 'Checkout', lead: false });
        log(st, 'checkout_iniciado', c.id, { productos: info.productos, total: info.total });
        log(st, 'carrito_abandonado', c.id, { producto: info.producto, enlace: info.enlace });
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [ready, f.email, f.phone]);
  const captureContact = () => {};

  const submit = e => {
    e.preventDefault();
    if (!lines.length) return;
    const viaWa = e.nativeEvent?.submitter?.dataset?.wa === '1';
    const number = Math.max(1000, ...state.orders.map(o => o.number)) + 1; // createOrder usa la misma regla
    const utm = readUtm();
    if (pub) return submitServer(viaWa, utm);
    if (viaWa) {
      // Se abre dentro del clic (si no, el navegador bloquea la ventana).
      const msg = [`Hola ${S.storeName}, quiero hacer el pedido #${number}:`, ...lines.map(l => `• ${l.qty} × ${l.p.title}`), pr.discount ? `Descuento: −${money(pr.discount, S)}` : '',
        `Envío: ${pr.shipping ? money(pr.shipping, S) : 'gratis'}`, `Total: ${money(pr.total, S)}`, `A nombre de ${f.name}, ${f.address}, ${f.city} (${f.department}).`, f.notes ? `Nota: ${f.notes}` : ''].filter(Boolean).join('\n');
      window.open(`https://wa.me/${(ck.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    }
    mutate(st => {
      const c = ensureContact(st, { name: f.name, email: f.email, phone: f.phone, city: f.city, source: utm ? `Anuncio ${utm.source}` : 'Tienda online', lead: false });
      createOrder(st, {
        contactId: c.id, items: lines.map(l => ({ productId: l.p.id, variantId: l.p.variantId, qty: l.qty })), department: f.department, city: f.city, address: f.address,
        paymentMethod: viaWa ? 'whatsapp' : pay, channel: viaWa ? 'WhatsApp' : 'Tienda online', code: pr.code?.code, notes: f.notes, utm,
      });
    });
    onDone();
    location.hash = '#/tienda/gracias/' + number;
  };

  // Tienda real: el pedido lo crea el servidor (precio, stock y código verificados allá).
  const submitServer = async (viaWa, utm) => {
    if (busy) return;
    setBusy(true); setSendErr('');
    const w = viaWa ? window.open('', '_blank') : null; // dentro del clic, para que no lo bloqueen
    try {
      const r = await rpc('place_order', {
        p_slug: publicSlug(), p_items: lines.map(l => ({ productId: l.p.id, variantId: l.p.variantId || null, qty: l.qty })),
        p_customer: { name: f.name, email: f.email, phone: f.phone, department: f.department, city: f.city, address: f.address },
        p_opts: { code: code || null, method: f.method, pay: viaWa ? 'whatsapp' : pay, notes: f.notes, utm },
      });
      if (w) {
        const msg = [`Hola ${S.storeName}, hice el pedido #${r.number}:`, ...lines.map(l => `• ${l.qty} × ${l.p.title}`), `Total: ${money(r.total, S)}`, `A nombre de ${f.name}, ${f.address}, ${f.city} (${f.department}).`, f.notes ? `Nota: ${f.notes}` : ''].filter(Boolean).join('\n');
        w.opener = null; w.location.href = `https://wa.me/${(ck.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
      }
      try { sessionStorage.setItem('nx-last-order', JSON.stringify({ number: r.number, total: r.total, paymentMethod: viaWa ? 'whatsapp' : pay })); sessionStorage.removeItem('nx-code'); } catch { /* */ }
      onDone();
      location.hash = '#/tienda/gracias/' + r.number;
    } catch (e) { if (w) w.close(); setSendErr(e.message); }
    setBusy(false);
  };

  if (!lines.length) return <div style={{ padding: '100px 0' }} className="center"><h1 className="sf-h2">Tu carrito está vacío</h1><a href="#/tienda" className="sf-btn">Seguir comprando</a></div>;
  return (
    <form className="sf-checkout" onSubmit={submit}>
      <div className="sf-form">
        <h1 className="sf-h2">Finalizar compra</h1>
        <h3>Contacto</h3>
        <input required placeholder="Nombre completo" value={f.name} onChange={set('name')} autoComplete="name" />
        <input required type="email" placeholder="Correo" value={f.email} onChange={set('email')} onBlur={captureContact} autoComplete="email" />
        <input required={!!ck.requirePhone} type="tel" placeholder={'Celular / WhatsApp' + (ck.requirePhone ? '' : ' (opcional)')} value={f.phone} onChange={set('phone')} onBlur={captureContact} autoComplete="tel" />
        <h3>Entrega</h3>
        <div className="sf-seg">
          <label className={f.method === 'envio' ? 'on' : ''}><input type="radio" name="m" checked={f.method === 'envio'} onChange={() => setF({ ...f, method: 'envio' })} />Envío a domicilio</label>
          {S.shipping?.pickup?.enabled && <label className={f.method === 'recoger' ? 'on' : ''}><input type="radio" name="m" checked={f.method === 'recoger'} onChange={() => setF({ ...f, method: 'recoger' })} />{S.shipping.pickup.name}</label>}
        </div>
        <select aria-label="Departamento" value={f.department} onChange={set('department')}>{DEPARTAMENTOS.map(d => <option key={d}>{d}</option>)}</select>
        <input required placeholder="Ciudad o municipio" value={f.city} onChange={set('city')} autoComplete="address-level2" />
        <input required={f.method === 'envio'} placeholder="Dirección (calle, número, barrio, apto)" value={f.address} onChange={set('address')} autoComplete="street-address" />
        <p className="sf-muted sf-small">{pr.ship.label} · {pr.ship.days}{pr.ship.free ? ' · envío gratis' : ''}</p>
        <h3>Pago</h3>
        {payOptions.map(o => (
          <label key={o.id} className={'sf-pay' + (pay === o.id ? ' on' : '') + (o.ok ? '' : ' off')}>
            <input type="radio" name="pay" disabled={!o.ok} checked={pay === o.id} onChange={() => setF({ ...f, pay: o.id })} />
            <span><b>{PAY_LABEL[o.id]}</b>{o.id === 'contraentrega' && (o.ok ? <small>Pagas al recibir. Te escribimos por WhatsApp para confirmar antes de despachar.</small> : <small>{o.why}</small>)}{o.id === 'transferencia' && <small>Te enviamos los datos y confirmamos el pago.</small>}</span>
          </label>
        ))}
        <label className="sf-pay off"><input type="radio" disabled /><span><b>Tarjeta, PSE, Nequi</b><small>Se activa al conectar una pasarela en Apps.</small></span></label>
        {ck.orderNotes && <textarea placeholder="Notas para el pedido (opcional)" value={f.notes} onChange={set('notes')} rows={2} className="sf-textarea" />}
        {sendErr && <p className="sf-err" role="alert">{sendErr}</p>}
        <button className="sf-btn" disabled={busy}>{busy ? 'Enviando tu pedido…' : `Confirmar pedido · ${money(pr.total, S)}`}</button>
        {ck.whatsappOrder && ck.whatsapp && <button type="submit" data-wa="1" className="sf-btn sf-wa">Pedir por WhatsApp</button>}
        {ck.trustText && <p className="sf-trust">{ck.trustText}</p>}
      </div>
      <div className="sf-box">
        {lines.map(l => <div key={l.key} className="sf-line"><img src={l.p.image} alt="" /><div style={{ fontSize: 14 }}>{l.p.title} × {l.qty}</div><b>{money(l.p.price * l.qty - (pr.tierLines[l.key] || 0), S)}</b></div>)}
        <div className="sf-row" style={{ margin: '16px 0 4px', flexWrap: 'nowrap' }}><input className="sf-input" placeholder="Código de descuento" value={f.code} onChange={set('code')} /><button type="button" className="sf-btn ghost" style={{ padding: '8px 14px' }} onClick={() => setCode(f.code.trim())}>Aplicar</button></div>
        {code && pr.codeError && <p className="sf-err">{pr.codeError}</p>}
        {code && pr.code && <p className="sf-ok" style={{ fontSize: 13 }}>Código {pr.code.code} aplicado</p>}
        {code && pr.codeNote && <p className="sf-muted sf-small">{pr.codeNote}</p>}
        <div className="sf-sumrow"><span>Subtotal</span><span>{money(pr.subtotal, S)}</span></div>
        {pr.tierDiscount > 0 && <div className="sf-sumrow"><span>{pr.tierInfo.find(t => t.tier)?.discount.title} ({pr.tierInfo.find(t => t.tier)?.tier.pct}%)</span><span>−{money(pr.tierDiscount, S)}</span></div>}
        {pr.codeDiscount > 0 && <div className="sf-sumrow"><span>Código {pr.code.code}</span><span>−{money(pr.codeDiscount, S)}</span></div>}
        <div className="sf-sumrow"><span>Envío</span><span>{pr.shipping ? money(pr.shipping, S) : 'Gratis'}</span></div>
        <div className="sf-sumrow" style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}><span>Total</span><span>{money(pr.total, S)}</span></div>
        {S.taxIncluded && <p className="sf-muted" style={{ fontSize: 12 }}>Incluye IVA ({S.taxRate}%)</p>}
      </div>
    </form>
  );
}

function Thanks({ number }) {
  const { state } = useStore();
  const last = (() => { try { return JSON.parse(sessionStorage.getItem('nx-last-order') || 'null'); } catch { return null; } })();
  const o = state.orders.find(x => String(x.number) === String(number)) || (String(last?.number) === String(number) ? last : null);
  const extra = state.settings.checkout?.thanksText;
  return (
    <div className="center" style={{ padding: '100px 0' }}>
      <div style={{ fontSize: 56 }}>✓</div>
      <h1 className="sf-h2">¡Gracias por tu compra!</h1>
      <p className="sf-muted">Tu pedido #{number} fue recibido. Ya aparece en el panel, en Pedidos.{extra ? ' ' + extra : ''}</p>
      {o?.paymentMethod === 'contraentrega' && <p className="sf-muted">Pagas al recibir. Te escribiremos por WhatsApp para confirmar antes de despachar.</p>}
      {o?.paymentMethod === 'transferencia' && <p className="sf-muted">Te enviamos los datos de la transferencia por WhatsApp y correo.</p>}
      <a className="sf-btn" href="#/tienda">Seguir comprando</a>
    </div>
  );
}

// Sección en vivo: si tiene prueba A/B, cada visitante ve siempre la misma variante
// y se cuentan vistas y clics de cada una.
const abBucket = id => {
  try {
    const k = 'nx-ab-' + id;
    let v = localStorage.getItem(k);
    if (v !== 'a' && v !== 'b') { v = Math.random() < 0.5 ? 'a' : 'b'; localStorage.setItem(k, v); }
    return v;
  } catch { return 'a'; }
};
function LiveSection({ section }) {
  const { mutate } = useStore();
  const testing = !!section.ab?.enabled;
  const [variant] = useState(() => (testing ? abBucket(section.id) : 'a'));
  const count = kind => mutate(st => {
    const x = (st.abStats ||= {})[section.id] ||= { a: { v: 0, c: 0 }, b: { v: 0, c: 0 } };
    x[variant][kind]++;
  });
  useEffect(() => {
    if (!testing) return;
    try { const k = 'nx-ab-seen-' + section.id; if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch { /* */ }
    count('v');
  }, [testing, section.id]);
  if (!testing) return <RenderSection section={section} />;
  return <div style={{ display: 'contents' }} onClickCapture={e => { if (e.target.closest('a,button')) count('c'); }}><RenderSection section={section} variant={variant} /></div>;
}
