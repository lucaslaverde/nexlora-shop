import { Quote3D } from './Quote3D.jsx';
import { activeOffer, metaDefs, metaText } from '../commerce/metafields.js';
import React, { useEffect, useRef, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { RenderSection, ShopCtx, ProductCard, themeVars, themeAttrs } from '../sections/registry.jsx';
import { useThemeFonts } from '../theme/fonts.js';
import { templateFor } from './productTemplates.js';
import { itemHours, workshopDays } from '../commerce/print3d.js';
import { initTracking, track } from './tracking.js';
import PqrPage from './Pqr.jsx';
import { BlogIndex, BlogPost } from './Blog.jsx';
import { publishedPosts } from '../blog.js';
import CookieBar from './CookieBar.jsx';
import { priceCart, productTier, shippingQuote, resolveLine, lineKey, hasVariants, firstAvailable, totalStock, freeShipProgress, tierStatus, liveTierDiscounts } from '../commerce/pricing.js';
import { ensureContact, createOrder, log } from '../crm/engine.js';
import { rpc, publicSlug } from '../server/client.js';
import { DOC_TYPES, checkDoc, cleanDoc } from '../crm/fields.js';
import { FormHost, FormPage } from './FormView.jsx';
import { OrderStatus, OrderLookup, Account, rememberOrder } from './OrderPages.jsx';
import { newToken } from '../commerce/tracking.js';
import { wompiOn, goPay, WOMPI_LABEL } from '../commerce/wompi.js';
import { restockAt, restockText } from '../commerce/restock.js';
import { productImages } from '../admin/media.js';
import { colorOptionName, hasColorMedia, imagesForColor, swatchImage, sized, variantFromParams } from '../commerce/colorMedia.js';
import { DEPARTAMENTOS } from '../seed2.js';
// Ruleta y chat se descargan aparte (no frenan la primera carga de la tienda).
const GameHost = React.lazy(() => import('../games/GameHost.jsx'));
const ChatWidget = React.lazy(() => import('../assistant/ChatWidget.jsx'));
import { inCollection } from '../commerce/collections.js';
import { Reviews, WhatsAppFab, SocialProof, Upsell, Stars } from './StoreApps.jsx';
import { ContactPage, AboutPage } from './InfoPages.jsx';
import { routeQuery, cleanRoutes, cleanUrl, go } from '../router.js';
import { trustShown, contactInfo } from '../commerce/storeFixes.js';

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
  const { state, server } = useStore();
  const live = !preview && server?.mode === 'public';
  useThemeFonts(state.theme);
  const [cart, setCart] = useState(readCart);
  const [drawer, setDrawer] = useState(false);
  const [toast, setToast] = useState('');
  useEffect(() => { captureUtm(); }, []);
  useEffect(() => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* */ } }, [cart]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2200); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  // Título y descripción de cada página (Google y al compartir el enlace) + medición.
  useEffect(() => {
    if (preview) return;
    const S = state.settings; const [kind, slug] = path.split('/').filter(Boolean);
    const p = kind === 'producto' && state.products.find(x => x.slug === slug);
    const c = kind === 'coleccion' && state.collections.find(x => x.id === slug);
    const pg = kind === 'p' && state.pages.find(x => x.slug === slug);
    const home = state.pages.find(x => x.kind === 'inicio');
    const post = kind === 'blog' && slug && publishedPosts(state).find(x => x.slug === slug);
    if (kind === 'blog') {
      document.title = post ? (post.seo?.title || `${post.title} · ${S.storeName}`) : `Blog · ${S.storeName}`;
      let m = document.querySelector('meta[name="description"]'); if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); }
      m.content = String((post ? (post.seo?.description || post.excerpt) : S.blogIntro) || '').slice(0, 160);
      if (live) { initTracking(S); track('page'); }
      return;
    }
    const title = p ? (p.seoTitle || `${p.title} · ${S.storeName}`) : c ? `${c.title} · ${S.storeName}` : pg ? (pg.seo?.title || `${pg.title} · ${S.storeName}`) : kind === 'cotizar' ? `Cotiza tu impresión · ${S.storeName}` : (home?.seo?.title || S.storeName);
    const desc = (p ? (p.seoDesc || p.description) : c ? c.description : pg ? pg.seo?.description : home?.seo?.description) || '';
    document.title = title;
    let m = document.querySelector('meta[name="description"]'); if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); }
    m.content = String(desc).replace(/\s+/g, ' ').slice(0, 160);
    // Dirección canónica y datos para compartir de la página que se está viendo.
    const tag = (sel, make) => { let el = document.head.querySelector(sel); if (!el) { el = make(); document.head.appendChild(el); } return el; };
    if (cleanRoutes()) tag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' })).href = location.origin + location.pathname;
    const og = (k, v) => { if (v) tag(`meta[property="${k}"]`, () => { const e = document.createElement('meta'); e.setAttribute('property', k); return e; }).content = v; };
    og('og:title', title); og('og:description', m.content); og('og:url', location.href.split('#')[0]);
    if (p?.image) og('og:image', p.image);
    if (live) { initTracking(S); track('page'); if (p) track('view', { id: p.id, title: p.title, value: p.variants?.[0]?.price ?? p.price }); if (kind === 'checkout') track('checkout', { value: lines.reduce((a, l) => a + l.p.price * l.qty, 0) }); }
  }, [path, preview, live]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ícono de la pestaña y título con la marca de la tienda.
  useEffect(() => {
    const ic = state.settings.favicon; if (preview || !ic) return;
    let l = document.querySelector('link[rel="icon"]'); if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); }
    const prev = l.href; l.href = ic; return () => { l.href = prev; };
  }, [state.settings.favicon, preview]);

  const sectionsOf = page => (preview ? page.sections : page.published?.sections) || [];
  const home = state.pages.find(p => p.kind === 'inicio');
  const chrome = sectionsOf(home);
  const header = chrome.filter(s => ['announcement', 'header'].includes(s.type) && !s.hidden);
  const footer = chrome.filter(s => s.type === 'footer' && !s.hidden);

  const add = (p, qty = 1, variantId, opt = {}) => {
    // Un producto con variantes que se agrega desde una tarjeta usa la primera variante disponible.
    const vid = variantId || (hasVariants(p) ? firstAvailable(p)?.id : undefined);
    const k = lineKey(p.id, vid);
    setCart(c => { const ex = c.find(i => lineKey(i.productId, i.variantId) === k); return ex ? c.map(i => lineKey(i.productId, i.variantId) === k ? { ...i, qty: i.qty + qty } : i) : [...c, { productId: p.id, variantId: vid, qty }]; });
    setToast(`Agregado: ${p.title}`);
    if (live) track('add', { id: p.id, title: p.title, value: (p.variants?.find(v => v.id === vid)?.price ?? p.price) * qty, qty });
    if (!opt.silent) setDrawer(true);
  };
  const lines = cart.map(i => resolveLine(state, i)).filter(Boolean);
  const count = lines.reduce((s, i) => s + i.qty, 0);
  // Unidades del carrito que cuentan para el mismo descuento escalonado que este producto
  // (el escalonado suma TODAS sus colecciones, igual que el carrito y el servidor).
  const qtyOf = id => {
    const p = state.products.find(x => x.id === id); if (!p) return 0;
    const d = liveTierDiscounts(state).find(x => (x.collections || []).includes(p.collection));
    return lines.filter(l => (d ? (d.collections || []).includes(l.p.collection) : l.p.collection === p.collection)).reduce((s, l) => s + l.qty, 0);
  };
  // Código aplicado en el checkout y su descuento (el que confirmó el servidor): la barra de anuncio,
  // el carrito y el checkout miden el envío gratis con la misma base que el cobro.
  const [codeInfo, setCodeInfo] = useState(() => { try { return JSON.parse(sessionStorage.getItem('nx-code-info') || 'null') || { code: '', discount: 0 }; } catch { return { code: '', discount: 0 }; } });
  const setCodeInfoSaved = v => { setCodeInfo(v); try { sessionStorage.setItem('nx-code-info', JSON.stringify(v)); } catch { /* */ } };
  const freeShip = freeShipProgress(state, lines, codeInfo.code ? codeInfo.discount : 0);
  const shop = { add, count, open: () => setDrawer(true), qtyOf, lines, clear: () => setCart([]), freeShip, codeInfo, setCodeInfo: setCodeInfoSaved };

  const parts = path.split('/').filter(Boolean);
  let body;
  if (!parts.length) body = sectionsOf(home).filter(s => !s.hidden).map(s => <LiveSection key={s.id} section={s} />);
  else if (parts[0] === 'p' || (parts[0] === 'cotizar' && state.pages.some(p => p.slug === 'cotizar'))) {
    const page = state.pages.find(p => p.slug === (parts[0] === 'cotizar' ? 'cotizar' : parts[1]));
    body = page ? sectionsOf(page).filter(s => !s.hidden).map(s => <LiveSection key={s.id} section={s} />) : <NotFound />;
  } else {
    let inner;
    if (parts[0] === 'producto') inner = <ProductPage key={parts[1]} slug={parts[1]} add={add} />;
    else if (parts[0] === 'coleccion') inner = <CollectionPage id={parts[1]} />;
    else if (parts[0] === 'buscar') inner = <CollectionPage search />;
    else if (parts[0] === 'checkout') inner = <Checkout lines={lines} onDone={() => { setCart([]); setCodeInfoSaved({ code: '', discount: 0 }); }} onQuote={setCodeInfoSaved} />;
    else if (parts[0] === 'gracias') inner = <Thanks number={parts[1]} />;
    else if (parts[0] === 'f') inner = <FormPage id={parts[1]} />;
    else if (parts[0] === 'pedido') inner = parts[2] ? <OrderStatus key={parts[1]} number={parts[1]} token={parts[2]} /> : <OrderLookup />;
    else if (parts[0] === 'cuenta') inner = <Account />;
    else if (parts[0] === 'blog') inner = parts[1] ? <BlogPost key={parts[1]} slug={parts[1]} /> : <BlogIndex />;
    else if (parts[0].split('?')[0] === 'pqr') inner = <PqrPage />;
    else if (parts[0] === 'contacto') inner = <ContactPage />;
    else if (parts[0] === 'nosotros' && state.settings.print3d) inner = <AboutPage />;
    else if (parts[0] === 'cotizar') inner = <Quote3D title="Cotiza tu impresión 3D" text="Precio aproximado al instante." />;
    else inner = <NotFound />;
    body = <>{header.map(s => <RenderSection key={s.id} section={s} />)}<div className="sf-wrap">{inner}</div>{footer.map(s => <RenderSection key={s.id} section={s} />)}</>;
  }

  if (state.settings.password && !preview && !sessionStorage.getItem('nx-pass')) return <PasswordPage />;
  const inCheckout = parts[0] === 'checkout';

  return (
    <ShopCtx.Provider value={shop}>
      <div className={'sf' + (state.theme.glass ? ' sf-glass' : '')} style={themeVars(state.theme)} {...themeAttrs(state.theme)}>
        {body}
        {drawer && <CartDrawer lines={lines} setCart={setCart} close={() => setDrawer(false)} />}
        {toast && <div className="sf-toast">{toast}</div>}
        {state.theme.glass && !inCheckout && <TabBar path={path} count={count} openCart={() => setDrawer(true)} />}
        {!preview && !inCheckout && <React.Suspense fallback={null}><GameHost path={path} /></React.Suspense>}
        {!preview && !inCheckout && parts[0] !== 'f' && <FormHost path={path} />}
        {!preview && state.settings.assistant?.enabled && <React.Suspense fallback={null}><ChatWidget /></React.Suspense>}
        {!preview && <WhatsAppFab path={path} />}
        {!preview && !inCheckout && <SocialProof />}
        {live && <CookieBar />}
        {!live && window.self === window.top && <div className="sf-preview-bar">{preview ? 'Vista previa del borrador' : 'Tienda en vivo'} <a href="#/">Volver al panel</a></div>}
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

// El mismo mensaje que el carrito, contado con lo que ya hay en el carrito (todas las colecciones de la promo).
function TierHint({ d, inCart }) {
  const st = tierStatus(d, inCart);
  const first = [...(d.tiers || [])].sort((a, b) => a.qty - b.qty)[0];
  if (!inCart) return first ? <p className="sf-tier-next">Lleva {first.qty} o más productos de la promo y pagas {first.pct}% menos en todos.</p> : null;
  return <p className="sf-tier-next">En tu carrito: {inCart} {inCart === 1 ? 'producto' : 'productos'} de la promo{st.tier ? ` con ${st.tier.pct}% de descuento` : ''}. {st.next ? `Agrega ${st.missing} más y sube a ${st.next.pct}%.` : '¡Tienes el máximo descuento!'}</p>;
}

// Fecha estimada de entrega: hora de corte + días de la zona, sin contar domingos.
function addBusinessDays(d, n) { const x = new Date(d); let k = 0; while (k < n) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0) k++; } return x; }
// Día en que el pedido sale del taller. En impresión 3D se imprime bajo pedido: depende de la cola.
function shipDayFor(state, now, hours = 0) {
  const sh = state.settings.shipping || {};
  const d0 = new Date(now); const cut = new Date(now); cut.setHours(sh.cutoffHour ?? 14, 0, 0, 0);
  const sameDay = d0 < cut && d0.getDay() !== 0;
  if (!state.settings.print3d) return sameDay ? d0 : addBusinessDays(d0, 1);
  return addBusinessDays(sameDay ? d0 : addBusinessDays(d0, 1), workshopDays(state, hours));
}

function DeliveryEstimate({ hours = 0 }) {
  const { state } = useStore();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const sh = state.settings.shipping;
  if (!sh) return null;
  const cutoff = sh.cutoffHour ?? 14;
  const days = (sh.zones[0]?.days || '1-3').match(/\d+/g)?.map(Number) || [1, 3];
  const d0 = new Date(now); const cut = new Date(now); cut.setHours(cutoff, 0, 0, 0);
  const shipDay = shipDayFor(state, now, hours);
  const p3 = !!state.settings.print3d;
  const from = addBusinessDays(shipDay, days[0]); const to = addBusinessDays(shipDay, days[1] ?? days[0]);
  const left = cut - d0; const h = Math.floor(left / 36e5); const m = Math.floor(left / 6e4) % 60;
  const f = x => x.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  return (
    <div className="sf-eta">
      <p>🕑 {left > 0 && d0.getDay() !== 0 ? <>Pide en las próximas <b>{h} h {m} min</b> y</> : 'Si pides hoy,'} lo recibes entre <b>{f(from)}</b> y <b>{f(to)}</b> ({sh.zones[0]?.name}).</p>
      <div className="sf-eta-line"><div><span>🛍️</span><small>{f(d0)}</small>Pedido</div><i /><div><span>{p3 ? '🖨️' : '📦'}</span><small>{f(shipDay)}</small>{p3 ? 'Impresión y despacho' : 'Preparación'}</div><i /><div><span>📍</span><small>{f(from)}–{f(to)}</small>Entrega</div></div>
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
function Gallery({ p0, v, title, mode = 'abajo' }) {
  const base = productImages(p0);
  const all = [...base, ...(p0.variants || []).map(x => x.image).filter(src => src && !base.some(b => b.src === src)).map(src => ({ src, alt: '' }))];
  // Con fotos por color: solo las del color elegido (como Shopify); si no, todas y salta a la de la variante.
  const cname = hasColorMedia(p0) ? colorOptionName(p0) : null;
  const color = cname ? v?.options?.[cname] : null;
  const imgs = cname ? imagesForColor(p0, color, all) : all;
  const [i, setI] = useState(0);
  React.useEffect(() => { if (cname) { setI(0); return; } if (v?.image) { const k = imgs.findIndex(x => x.src === v.image); if (k >= 0) setI(k); } }, [cname ? color : v?.id]);
  const cur = imgs[i] || imgs[0];
  if (!cur) return <div className="sf-gal"><div className="sf-gal-ph" /></div>;
  if (mode === 'cuadricula' && imgs.length > 1) return <div className="sf-gal sf-gal-grid">{imgs.map((im, k) => <img key={im.src + k} src={sized(im.src, 1100)} alt={im.alt || (k ? '' : title)} loading={k > 1 ? 'lazy' : undefined} />)}</div>;
  return (
    <div className={'sf-gal' + (mode === 'lado' ? ' sf-gal-side' : '')}>
      <div className="sf-gal-main">
        <img src={sized(cur.src, 1400)} alt={cur.alt || title} />
        {imgs.length > 1 && <><button className="sf-gal-nav prev" aria-label="Foto anterior" onClick={() => setI((i - 1 + imgs.length) % imgs.length)}>‹</button><button className="sf-gal-nav next" aria-label="Foto siguiente" onClick={() => setI((i + 1) % imgs.length)}>›</button><span className="sf-gal-count">{i + 1} / {imgs.length}</span></>}
      </div>
      {imgs.length > 1 && <div className="sf-gal-thumbs">{imgs.map((im, k) => <button key={im.src + k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Ver foto ${k + 1}`}><img src={sized(im.src, 200)} alt="" loading="lazy" /></button>)}</div>}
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

export function ProductPage({ slug: rawSlug, add, template: tplOverride, productId }) {
  const { state } = useStore();
  const shop = React.useContext(ShopCtx);
  const [slug, q0] = String(rawSlug || '').split('?');
  // Enlaces cortos de anuncios (?color=lila&talla=6): App quita el «?…» de la ruta, así que se lee del enlace.
  const query = q0 || routeQuery();
  const p0 = productId ? state.products.find(x => x.id === productId) : state.products.find(x => x.slug === slug || x.slug === decodeURIComponent(slug));
  const [qty, setQty] = useState(1);
  const [vid, setVid] = useState(() => (p0 ? (variantFromParams(p0, query) || firstAvailable(p0))?.id : null));
  useEffect(() => {
    const on = () => { const m = p0 && variantFromParams(p0, routeQuery()); if (m) setVid(m.id); };
    window.addEventListener('hashchange', on); window.addEventListener('nx-route', on); return () => { window.removeEventListener('hashchange', on); window.removeEventListener('nx-route', on); };
  }, [p0?.id]);
  if (!p0) return <NotFound />;
  const tpl = tplOverride || templateFor(state, p0);
  const v = hasVariants(p0) ? p0.variants.find(x => x.id === vid) || p0.variants[0] : null;
  // La variante elegida define precio, stock e imagen (como «fotos por color»).
  const p = v ? { ...p0, price: v.price, compareAt: v.compareAt ?? p0.compareAt, stock: v.stock, image: v.image || p0.image } : p0;
  const inCart = shop.qtyOf ? shop.qtyOf(p.id) : 0;
  const tier = productTier(state, p, inCart + qty);
  const S = state.settings;
  const wa = String(S.checkout?.whatsapp || '').replace(/\D/g, '');
  const pick = (name, value) => {
    const want = { ...(v?.options || {}), [name]: value };
    const match = p0.variants.find(x => Object.entries(want).every(([k, val]) => x.options[k] === val)) || p0.variants.find(x => x.options[name] === value);
    if (match) setVid(match.id);
  };
  const related = state.products.filter(x => x.collection === p.collection && x.id !== p.id && x.status === 'activo').slice(0, 4);
  const sub = state.products.find(x => x.collection === p.collection && x.id !== p.id && x.status === 'activo' && totalStock(x) > 0);
  const metaShown = metaDefs(state).filter(d => d.show && !['oferta', 'oferta_hasta'].includes(d.key)).map(d => [d, metaText(d, p0.meta?.[d.key])]).filter(([, v]) => v);
  const priceEl = tier?.tier ? <>{money(tier.price, S)} <s>{money(p.price, S)}</s></> : <>{money(p.price, S)} {p.compareAt > p.price && <s>{money(p.compareAt, S)}</s>}</>;
  const buy = () => add(p0, qty, v?.id);
  const buyNow = () => { add(p0, qty, v?.id, { silent: true }); location.hash = '#/tienda/checkout'; };
  const cname = colorOptionName(p0);
  const R = {
    eyebrow: () => <p className="sf-eyebrow">{state.collections.find(c => c.id === p.collection)?.title}</p>,
    title: () => <h1 className="sf-h2">{p.title}</h1>,
    rating: () => <Stars productId={p.id} />,
    price: () => <div className="sf-price" style={{ fontSize: 24, margin: '8px 0 12px' }}>{priceEl}{activeOffer(p0) && <span className="sf-offer inline">{activeOffer(p0)}</span>}</div>,
    photoNote: () => /makerworld|bblmw\.com/.test(p.image || '') && <p className="sf-photo-note">📷 Foto de referencia del diseñador. Tu pieza se imprime en un solo color{hasVariants(p0) ? ', el que elijas abajo' : ''}; el acabado puede variar un poco.</p>,
    options: () => (p0.options || []).filter(o => o.values.length).map(o => (
      <div key={o.name} className="sf-opt">
        <span>{o.name}: <b>{v?.options[o.name]}</b></span>
        <div className={o.name === cname && hasColorMedia(p0) ? 'sf-swatches' : undefined}>{o.values.map(val => {
          // Agotada = la combinación con lo demás que ya elegiste no tiene stock.
          const want = { ...(v?.options || {}), [o.name]: val };
          const exact = p0.variants.find(x => Object.entries(want).every(([k, w]) => x.options[k] === w));
          const out = exact ? exact.stock <= 0 : p0.variants.filter(x => x.options[o.name] === val).every(x => x.stock <= 0);
          const sw = o.name === cname && hasColorMedia(p0) && swatchImage(p0, val);
          if (sw) return <button key={val} className={'sf-swatch' + (v?.options[o.name] === val ? ' on' : '') + (out ? ' out' : '')} onClick={() => pick(o.name, val)} aria-pressed={v?.options[o.name] === val} aria-label={val + (out ? ' (agotado)' : '')} title={val}><img src={sized(sw, 160)} alt="" loading="lazy" /></button>;
          return <button key={val} className={(v?.options[o.name] === val ? 'on' : '') + (out ? ' out' : '')} onClick={() => pick(o.name, val)} aria-pressed={v?.options[o.name] === val}>{val}</button>;
        })}</div>
      </div>
    )),
    tiers: () => <>{tier && p.stock > 0 && <TierTable d={tier.discount} units={inCart + qty} price={p.price} inCart={inCart} S={S} />}{tier && p.stock > 0 && <TierHint d={tier.discount} inCart={inCart} />}</>,
    limited: () => <LimitedEdition p={p0} />,
    description: () => <p className="sf-lead sf-rich" style={{ marginTop: 16 }}>{p.description}</p>,
    specs: () => p.specs?.length > 0 && <dl className="sf-specs">{p.specs.map(([k, val]) => <React.Fragment key={k}><dt>{k}</dt><dd>{val}</dd></React.Fragment>)}</dl>,
    credit: () => p.credit?.author && <p className="sf-credit">Diseño: <a href={p.credit.url} target="_blank" rel="noopener noreferrer">{p.credit.author}</a> en {p.credit.source || 'MakerWorld'} · licencia {p.credit.license}. Impreso por {S.storeName}.</p>,
    buy: b => <>
      <div className="sf-row sf-buy" style={{ alignItems: 'center', marginBottom: 16 }}>
        {p.stock > 0 && <div className="sf-qty"><button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Menos">−</button><span>{qty}</span><button onClick={() => setQty(qty + 1)} aria-label="Más">+</button></div>}
        <button className="sf-btn" disabled={p.stock <= 0} onClick={buy}>{p.stock <= 0 ? 'Agotado' : 'Agregar al carrito'}</button>
      </div>
      {b.settings?.buyNow && p.stock > 0 && <button className="sf-btn ghost sf-buynow" onClick={buyNow}>Comprar ahora</button>}
      {p.stock <= 0 && <BackInStock p0={p0} v={v} />}
      {p.stock <= 0 && sub && <p className="sf-muted">{v ? 'Esta opción se agotó.' : 'Este se agotó.'} Te puede gustar <a className="sf-link" href={'#/tienda/producto/' + sub.slug}>{sub.title}</a>.</p>}
    </>,
    stock: () => p.stock > 0 && p.stock < 10 && !S.print3d && <div className="sf-stockbar"><span>¡Quedan solo {p.stock}!</span><i style={{ width: `${Math.max(8, p.stock * 10)}%` }} /></div>,
    delivery: () => p.stock > 0 && <DeliveryEstimate hours={itemHours(S, p0, v?.id) * qty} />,
    trust: b => <ul className="sf-trust">{(b.settings.items || []).map((x, k) => <li key={k}><span aria-hidden="true">{x.icon}</span>{x.text}</li>)}</ul>,
    details: b => <div className="sf-acc sf-pdetails">{p.description && <details open={!!b.settings?.open}><summary>Descripción</summary><p className="sf-rich">{p.description}</p></details>}{(p0.details || []).map((x, k) => <details key={k}><summary>{x.q}</summary><p className="sf-rich">{x.a}</p></details>)}{metaShown.length > 0 && <details><summary>Detalles del producto</summary><dl className="sf-meta">{metaShown.map(([d, v]) => <React.Fragment key={d.key}><dt>{d.name}</dt><dd>{v}</dd></React.Fragment>)}</dl></details>}</div>,
    accordion: b => <div className="sf-acc">{(b.settings.items || []).map((x, k) => <details key={k}><summary>{x.q}</summary><p>{x.a}</p></details>)}</div>,
    text: b => <p className="sf-ptext">{b.settings.text}</p>,
    whatsapp: b => wa.length >= 10 && <a className="sf-btn ghost sf-wa-btn" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hola ${S.storeName}, tengo una pregunta sobre «${p.title}»${v ? ' (' + Object.values(v.options).join(' / ') + ')' : ''}.`)}`} target="_blank" rel="noopener noreferrer">💬 {b.settings.label || 'Pregúntanos por WhatsApp'}</a>,
    share: () => <div className="sf-share">Compartir: <a href={`https://wa.me/?text=${encodeURIComponent(p.title + ' ' + location.href)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a> · <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.href)}`} target="_blank" rel="noopener noreferrer">Facebook</a> · <button className="sf-linkbtn" onClick={() => navigator.clipboard?.writeText(location.href)}>Copiar enlace</button></div>,
  };
  const B = {
    reviews: () => <Reviews product={p} />,
    related: b => !!related.length && <><h2 className="sf-h2 sf-related-h">{b.settings.title || 'También te puede gustar'}</h2><div className="sf-grid" style={{ '--cols': 4, paddingBottom: 80 }}>{related.map(r => <ProductCard key={r.id} p={r} />)}</div></>,
    features: b => <div className="sf-wrap sf-pfeat">{(b.settings.items || []).map((x, k) => <div key={k}><span aria-hidden="true">{x.icon}</span><h3>{x.title}</h3><p className="sf-muted">{x.text}</p></div>)}</div>,
  };
  const draw = (list, map) => (list || []).filter(x => x.on !== false && map[x.type]).map((x, k) => <React.Fragment key={x.type + k}>{map[x.type](x)}</React.Fragment>);
  return (
    <>
      <div className={`sf-product g-${tpl.gallery || 'izquierda'}${tpl.sticky ? ' sticky-info' : ''}`}>
        <Gallery p0={p0} v={v} title={p.title} mode={tpl.thumbs || 'abajo'} />
        <div className="sf-pinfo">{draw(tpl.blocks, R)}</div>
      </div>
      {draw(tpl.below, B)}
      {tpl.mobileBar && p.stock > 0 && <div className="sf-mbar"><span><b>{p.title}</b><em>{priceEl}</em></span><button className="sf-btn" onClick={buy}>Agregar</button></div>}
    </>
  );
}

const minPrice = p => (p.variants?.length ? Math.min(...p.variants.map(v => v.price)) : p.price);
const niceRound = n => { const m = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / m) * m; };
const SORTS = [['destacados', 'Destacados'], ['nuevos', 'Lo más nuevo'], ['precio-asc', 'Precio: menor a mayor'], ['precio-desc', 'Precio: mayor a menor'], ['nombre', 'Nombre A-Z']];

// Catálogo con filtros: buscador, categoría, disponibilidad, rango de precio, opciones (talla,
// tamaño…) y orden. Todo se combina y se puede limpiar con un toque.
// Filtros de la tienda como los de Shopify: botones con menú (Disponibilidad, Precio, Categoría, Tipo,
// Marca y opciones como Talla), conteos que se ajustan a lo demás que eligió, chips de lo aplicado
// y en el celular un panel "Filtrar" que sube desde abajo.
const EMPTY_F = { cat: [], avail: [], lo: '', hi: '', type: [], vendor: [], opts: {} };
function CollectionPage({ id, search }) {
  const { state } = useStore();
  const S = state.settings;
  const c = state.collections.find(x => x.id === id);
  const [sort, setSort] = useState('destacados');
  // #/tienda/buscar?q=lampara llena el buscador (enlaces compartidos y el buscador del encabezado).
  const hashQ = () => new URLSearchParams(routeQuery()).get('q') || '';
  const [q, setQ] = useState(() => (search ? hashQ() : ''));
  const [f, setF] = useState(EMPTY_F);
  const [pop, setPop] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const qRef = useRef(null), barRef = useRef(null);
  useEffect(() => { if (search) qRef.current?.focus(); }, [search]);
  const firstId = useRef(true);
  useEffect(() => { if (firstId.current) { firstId.current = false; return; } setF(EMPTY_F); setQ(search ? hashQ() : ''); setPop(null); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!search) return;
    const on = () => setQ(hashQ());
    window.addEventListener('hashchange', on); window.addEventListener('nx-route', on); return () => { window.removeEventListener('hashchange', on); window.removeEventListener('nx-route', on); };
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lo que escribe queda en el enlace (se puede compartir o volver atrás sin perderlo).
  useEffect(() => {
    if (!search) return;
    const t = setTimeout(() => { const next = '#/tienda/buscar' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : ''); if (cleanRoutes()) { const u = cleanUrl(next); if (u !== location.pathname + location.search) history.replaceState(null, '', u); } else if (next !== location.hash) history.replaceState(null, '', next); }, 400);
    return () => clearTimeout(t);
  }, [q, search]);
  useEffect(() => {
    if (!pop) return;
    const out = e => { if (barRef.current && !barRef.current.contains(e.target)) setPop(null); };
    const esc = e => e.key === 'Escape' && setPop(null);
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [pop]);
  useEffect(() => { document.body.style.overflow = drawer ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [drawer]);

  const base = state.products.filter(p => p.status === 'activo' && (!c || inCollection(state, p, id)));
  const cats = c ? [] : state.collections.filter(col => base.some(p => inCollection(state, p, col.id)));
  const prices = base.map(minPrice);
  const pMin = prices.length ? Math.min(...prices) : 0, pMax = prices.length ? Math.max(...prices) : 0;
  const sorted = [...prices].sort((x, y) => x - y);
  const t1 = sorted.length > 2 ? niceRound(sorted[Math.floor(sorted.length / 3)]) : 0;
  const t2 = sorted.length > 2 ? niceRound(sorted[Math.floor(sorted.length * 2 / 3)]) : 0;
  const uniq = arr => [...new Set(arr.filter(Boolean))];
  const types = uniq(base.map(p => p.type)), vendors = uniq(base.map(p => p.vendor));
  const optMap = {};
  base.forEach(p => (p.options || []).forEach(o => { optMap[o.name] = optMap[o.name] || []; o.values.forEach(v => { if (!optMap[o.name].includes(v)) optMap[o.name].push(v); }); }));

  const norm = t => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const words = norm(q).split(/\s+/).filter(Boolean);
  const inStock = p => totalStock(p) > 0;
  // ¿Pasa el producto los filtros? skip = faceta que no se mira (para contar sus opciones).
  const passes = (p, F, skip) => {
    if (words.length) { const hay = norm([p.title, p.description, p.type, p.vendor, (p.tags || []).join(' '), state.collections.find(x => x.id === p.collection)?.title].join(' ')); if (!words.every(w => hay.includes(w))) return false; }
    if (skip !== 'cat' && F.cat.length && !F.cat.some(k => inCollection(state, p, k))) return false;
    if (skip !== 'type' && F.type.length && !F.type.includes(p.type)) return false;
    if (skip !== 'vendor' && F.vendor.length && !F.vendor.includes(p.vendor)) return false;
    if (skip !== 'price') { const x = minPrice(p); if (F.lo !== '' && x < +F.lo) return false; if (F.hi !== '' && x > +F.hi) return false; }
    const want = Object.entries(F.opts).filter(([n, v]) => v.length && skip !== 'o:' + n);
    const needStock = skip !== 'avail' && F.avail.length === 1 ? F.avail[0] : '';
    if (want.length) {
      if (!p.variants?.length) return false;
      const ok = p.variants.filter(v => want.every(([n, vals]) => vals.includes(v.options?.[n])));
      if (!ok.length) return false;
      if (needStock === 'in' && !ok.some(v => v.stock > 0)) return false;
      if (needStock === 'out' && ok.some(v => v.stock > 0)) return false;
      return true;
    }
    if (needStock === 'in' && !inStock(p)) return false;
    if (needStock === 'out' && inStock(p)) return false;
    return true;
  };
  let list = base.filter(p => passes(p, f));
  if (sort === 'precio-asc') list = [...list].sort((a, b) => minPrice(a) - minPrice(b));
  if (sort === 'precio-desc') list = [...list].sort((a, b) => minPrice(b) - minPrice(a));
  if (sort === 'nombre') list = [...list].sort((a, b) => a.title.localeCompare(b.title));
  if (sort === 'nuevos') list = [...list].reverse();
  if (sort === 'destacados') list = [...list].sort((a, b) => inStock(b) - inStock(a));

  const count = (skip, test) => base.filter(p => passes(p, f, skip) && test(p)).length;
  const optStock = (p, n, v) => p.variants?.some(x => x.options?.[n] === v);
  const facets = [
    cats.length > 1 && { key: 'cat', label: 'Categoría', values: cats.map(col => ({ v: col.id, label: col.title, n: count('cat', p => inCollection(state, p, col.id)) })), sel: f.cat },
    { key: 'avail', label: 'Disponibilidad', values: [{ v: 'in', label: 'En existencia', n: count('avail', inStock) }, { v: 'out', label: 'Agotado', n: count('avail', p => !inStock(p)) }], sel: f.avail },
    pMax > pMin && { key: 'price', label: 'Precio' },
    types.length > 1 && { key: 'type', label: 'Tipo de producto', values: types.map(t => ({ v: t, label: t, n: count('type', p => p.type === t) })), sel: f.type },
    vendors.length > 1 && { key: 'vendor', label: 'Marca', values: vendors.map(t => ({ v: t, label: t, n: count('vendor', p => p.vendor === t) })), sel: f.vendor },
    ...Object.entries(optMap).map(([n, vals]) => ({ key: 'o:' + n, label: n, opt: n, values: vals.map(v => ({ v, label: v, n: count('o:' + n, p => optStock(p, n, v)) })), sel: f.opts[n] || [] })),
  ].filter(Boolean);

  const toggle = (fc, v) => setF(F => {
    const cur = fc.opt ? F.opts[fc.opt] || [] : F[fc.key];
    const nx = cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v];
    return fc.opt ? { ...F, opts: { ...F.opts, [fc.opt]: nx } } : { ...F, [fc.key]: nx };
  });
  const clearFacet = fc => setF(F => (fc.key === 'price' ? { ...F, lo: '', hi: '' } : fc.opt ? { ...F, opts: { ...F.opts, [fc.opt]: [] } } : { ...F, [fc.key]: [] }));
  const nOn = fc => (fc.key === 'price' ? +(f.lo !== '' || f.hi !== '') : fc.sel.length);
  const priceLabel = f.lo !== '' && f.hi !== '' ? `${money(+f.lo, S)} – ${money(+f.hi, S)}` : f.lo !== '' ? `Desde ${money(+f.lo, S)}` : `Hasta ${money(+f.hi, S)}`;
  const chips = [
    ...facets.filter(fc => fc.values).flatMap(fc => fc.sel.map(v => ({ k: fc.key + v, label: (fc.opt ? fc.label + ': ' : '') + (fc.values.find(x => x.v === v)?.label || v), off: () => toggle(fc, v) }))),
    ...(f.lo !== '' || f.hi !== '' ? [{ k: 'price', label: priceLabel, off: () => setF(F => ({ ...F, lo: '', hi: '' })) }] : []),
  ];
  const active = !!(q || chips.length);
  const clear = () => { setQ(''); setF(EMPTY_F); };

  const PriceBody = () => {
    const [lo, setLo] = useState(f.lo), [hi, setHi] = useState(f.hi);
    const go = (a = lo, b = hi) => { setF(F => ({ ...F, lo: a === '' ? '' : String(Math.max(0, +a)), hi: b === '' ? '' : String(+b) })); setPop(null); };
    return (
      <div className="sf-price">
        <p className="sf-muted sm">El precio más alto es {money(pMax, S)}</p>
        <div className="sf-price-in">
          <label><span>Desde</span><input inputMode="numeric" type="number" min="0" value={lo} placeholder={String(pMin)} onChange={e => setLo(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} aria-label="Precio desde" /></label>
          <label><span>Hasta</span><input inputMode="numeric" type="number" min="0" value={hi} placeholder={String(pMax)} onChange={e => setHi(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} aria-label="Precio hasta" /></label>
        </div>
        {t1 > 0 && t2 > t1 && <div className="sf-price-quick">
          <button onClick={() => go('', t1)}>Hasta {money(t1, S)}</button>
          <button onClick={() => go(t1, t2)}>{money(t1, S)} – {money(t2, S)}</button>
          <button onClick={() => go(t2, '')}>Más de {money(t2, S)}</button>
        </div>}
        <button className="sf-btn sf-price-go" onClick={() => go()}>Aplicar</button>
      </div>
    );
  };
  const Body = ({ fc }) => (fc.key === 'price' ? <PriceBody /> : (
    <div className="sf-fopts" role="group" aria-label={fc.label}>
      {fc.values.map(o => { const on = fc.sel.includes(o.v); return (
        <label key={o.v} className={'sf-fopt' + (on ? ' on' : '') + (!o.n && !on ? ' off' : '')}>
          <input type="checkbox" checked={on} disabled={!o.n && !on} onChange={() => toggle(fc, o.v)} />
          <i aria-hidden="true">{on && <svg viewBox="0 0 12 12" width="11" height="11"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</i>
          <span>{o.label}</span><em>{o.n}</em>
        </label>
      ); })}
    </div>
  ));
  const chev = <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

  return (
    <div className="sf-catalog" style={{ padding: '40px 0 80px' }}>
      <div className="sf-row" style={{ justifyContent: 'space-between', alignItems: 'end', marginBottom: 18 }}>
        <div><h1 className="sf-h2">{search ? (q.trim() ? `Resultados para «${q.trim()}»` : 'Buscar') : c?.title || 'Todos los productos'}</h1>{c?.description && <p className="sf-muted">{c.description}</p>}</div>
      </div>
      <div className="sf-filters" ref={barRef}>
        <label className="sf-search">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15zm5.3-2.2L21 21" /></svg>
          <input ref={qRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar productos" aria-label="Buscar productos" />
          {q && <button onClick={() => setQ('')} aria-label="Borrar búsqueda">×</button>}
        </label>
        <div className="sf-fbtns" role="group" aria-label="Filtros">
          {facets.map(fc => (
            <div key={fc.key} className="sf-fanchor">
              <button className={'sf-fbtn' + (nOn(fc) ? ' on' : '')} aria-expanded={pop === fc.key} onClick={() => setPop(pop === fc.key ? null : fc.key)}>
                {fc.label}{nOn(fc) > 0 && fc.key !== 'price' && <b>{nOn(fc)}</b>}{chev}
              </button>
              {pop === fc.key && (
                <div className="sf-fpop" role="dialog" aria-label={fc.label}>
                  <div className="sf-fpop-h"><span>{nOn(fc) ? (fc.key === 'price' ? priceLabel : `${nOn(fc)} seleccionado${nOn(fc) > 1 ? 's' : ''}`) : fc.label}</span>{nOn(fc) > 0 && <button onClick={() => clearFacet(fc)}>Restablecer</button>}</div>
                  <Body fc={fc} />
                </div>
              )}
            </div>
          ))}
        </div>
        <button className="sf-fmobile" onClick={() => setDrawer(true)}>
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
          Filtrar{chips.length > 0 && <b>{chips.length}</b>}
        </button>
        <div className="sf-filters-end">
          <span className="sf-count">{list.length} {list.length === 1 ? 'producto' : 'productos'}</span>
          <select value={sort} onChange={e => setSort(e.target.value)} className="sf-sort" aria-label="Ordenar">{SORTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        </div>
        {chips.length > 0 && <div className="sf-active" aria-label="Filtros aplicados">
          {chips.map(ch => <button key={ch.k} className="sf-achip" onClick={ch.off} aria-label={'Quitar ' + ch.label}>{ch.label}<span aria-hidden="true">×</span></button>)}
          <button className="sf-clear" onClick={clear}>Quitar todo</button>
        </div>}
      </div>
      {drawer && (
        <div className="sf-fdrawer-layer" onClick={() => setDrawer(false)}>
          <div className="sf-fdrawer" role="dialog" aria-label="Filtrar y ordenar" onClick={e => e.stopPropagation()}>
            <div className="sf-fdrawer-h"><b>Filtrar y ordenar</b><span className="sf-muted">{list.length} {list.length === 1 ? 'producto' : 'productos'}</span><button onClick={() => setDrawer(false)} aria-label="Cerrar">×</button></div>
            <div className="sf-fdrawer-body">
              <details open className="sf-fsec"><summary>Ordenar por</summary><div className="sf-fopts">{SORTS.map(([k, t]) => <label key={k} className={'sf-fopt radio' + (sort === k ? ' on' : '')}><input type="radio" name="sf-sort" checked={sort === k} onChange={() => setSort(k)} /><i aria-hidden="true" /><span>{t}</span></label>)}</div></details>
              {facets.map(fc => <details key={fc.key} className="sf-fsec" open={nOn(fc) > 0 || fc.key === 'avail'}><summary>{fc.label}{nOn(fc) > 0 && <b>{fc.key === 'price' ? '1' : nOn(fc)}</b>}</summary><Body fc={fc} /></details>)}
            </div>
            <div className="sf-fdrawer-f"><button className="sf-btn ghost" onClick={clear} disabled={!active}>Quitar todo</button><button className="sf-btn" onClick={() => setDrawer(false)}>Ver {list.length} {list.length === 1 ? 'producto' : 'productos'}</button></div>
          </div>
        </div>
      )}
      {list.length
        ? <div className="sf-grid" style={{ '--cols': 4 }}>{list.map(p => <ProductCard key={p.id} p={p} />)}</div>
        : <div className="sf-empty"><b>No encontramos productos con esos filtros.</b><p className="sf-muted">Prueba quitando alguno.</p>{active && <button className="sf-btn" onClick={clear}>Quitar filtros</button>}</div>}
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
      <a href="#/tienda/cuenta" className={at === 'cuenta' || at === 'pedido' ? 'on' : ''}>{ic('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0')}<span>Cuenta</span></a>
      <button onClick={openCart}>{ic('M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0')}{!!count && <em>{count}</em>}<span>Carrito</span></button>
    </nav>
  );
}

// La pieza más barata que alcanza para el envío gratis (que el envío no pese más que la compra).
function FreeShipFiller({ lines, missing }) {
  const { state } = useStore();
  const shop = React.useContext(ShopCtx);
  if (missing > 45000) return null;
  const inCart = new Set(lines.map(l => l.p.id));
  const fit = state.products.filter(p => p.status === 'activo' && p.physical !== false && !inCart.has(p.id) && totalStock(p) > 0 && p.price >= missing)
    .sort((a, b) => a.price - b.price)[0];
  if (!fit) return null;
  return <div className="sf-upsell"><img src={fit.image} alt="" /><div><small>Agrégalo y te llega gratis</small><b>{fit.title}</b><span>{money(fit.price, state.settings)}</span></div><button onClick={() => shop.add(fit)}>Agregar</button></div>;
}

function CartDrawer({ lines, setCart, close }) {
  const { state } = useStore();
  const S = state.settings;
  const setQty = (k, q) => setCart(c => q <= 0 ? c.filter(i => lineKey(i.productId, i.variantId) !== k) : c.map(i => lineKey(i.productId, i.variantId) === k ? { ...i, qty: q } : i));
  const shop = React.useContext(ShopCtx);
  const pr = priceCart(state, lines, {});
  const after = pr.subtotal - pr.discount;
  const fs = shop.freeShip;
  const codeOff = shop.codeInfo?.code ? shop.codeInfo.discount || 0 : 0;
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
        {pr.auto && <div className="sf-cart-tier">🎉 <b>{pr.auto.title}</b>: ahorras {money(pr.autoDiscount, S)}.</div>}
        {pr.autoHint && <div className="sf-cart-tier">Agrega <b>{pr.autoHint.missing}</b> más y activa <b>{pr.autoHint.discount.title}</b>.</div>}
        {fs && <div className="sf-cart-ship">{fs.qualifies ? '🚚 Tienes envío gratis' : `Te faltan ${money(fs.missing, S)} para envío gratis`}{codeOff > 0 && <small className="sf-cart-ship-note">Ya cuenta el código {shop.codeInfo.code}.</small>}<div className="sf-progress"><i style={{ width: `${fs.pct}%` }} /></div></div>}
        {fs && !fs.qualifies && <FreeShipFiller lines={lines} missing={fs.missing} />}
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
          {lines.length > 0 && <p className="sf-muted sf-small sf-cart-note">{codeOff > 0 ? `El código ${shop.codeInfo.code} (−${money(codeOff, S)}) se ve en el checkout.` : 'El envío y los códigos de descuento se calculan en el checkout.'}</p>}
          <a className="sf-btn" href="#/tienda/checkout" onClick={close} style={lines.length ? {} : { pointerEvents: 'none', opacity: .5 }}>Finalizar compra</a>
        </footer>
      </aside>
    </>
  );
}

// Validación del checkout: mensajes junto a cada campo, en palabras claras.
const onlyDigits = t => String(t || '').replace(/\D/g, '');
export const coMobile = t => { const d = onlyDigits(t); const n = d.length === 12 && d.startsWith('57') ? d.slice(2) : d; return /^3\d{9}$/.test(n) ? n : ''; };
export function checkoutErrors(f, { needPhone, docErr }) {
  const e = {};
  if (String(f.name).trim().length < 3 || !/[a-záéíóúñ]/i.test(f.name)) e.name = 'Escribe tu nombre y apellido.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(f.email).trim())) e.email = 'Escribe un correo válido, por ejemplo nombre@gmail.com.';
  if (f.phone.trim() ? !coMobile(f.phone) : needPhone) e.phone = 'Escribe un celular colombiano de 10 dígitos que empiece por 3 (por ejemplo 3001234567).';
  if (docErr) e.docNumber = docErr;
  if (String(f.city).trim().length < 3) e.city = 'Escribe la ciudad o el municipio.';
  if (f.method === 'envio' && (String(f.address).trim().length < 6 || !/\d/.test(f.address))) e.address = 'Escribe la dirección completa con número (por ejemplo: Calle 10 # 43-21, apto 301).';
  return e;
}

// Versión de los textos legales aceptados (cambia cuando se reescriben los términos).
export const TERMS_VERSION = '2026-12-14';

const PAY_LABEL = { wompi: WOMPI_LABEL, contraentrega: 'Pago contra entrega', transferencia: 'Transferencia bancaria', whatsapp: 'Acordar por WhatsApp' };

function Checkout({ lines, onDone, onQuote }) {
  const { state, mutate, server } = useStore();
  const pub = server.mode === 'public';
  const S = state.settings;
  const ck = S.checkout || {};
  const [busy, setBusy] = useState(false); const [sendErr, setSendErr] = useState('');
  // Si ganó un código en un juego, ya viene puesto.
  const won = (() => { try { return sessionStorage.getItem('nx-code') || ''; } catch { return ''; } })();
  const [f, setF] = useState({ name: '', email: '', phone: '', docType: 'CC', docNumber: '', birthday: '', mktWa: false, mktEmail: false, terms: false, department: 'Antioquia', city: '', address: '', method: 'envio', code: won, pay: pub && wompiOn(S) ? 'wompi' : 'contraentrega', notes: '' });
  const docMode = ck.document || 'no';
  const [touched, setTouched] = useState({});
  const touch = k => () => setTouched(t => ({ ...t, [k]: true }));
  const docErr = docMode !== 'no' && (f.docNumber || docMode === 'obligatorio') ? checkDoc(f.docType, f.docNumber) : '';
  const extra = () => ({ docType: f.docNumber ? f.docType : undefined, docNumber: f.docNumber ? cleanDoc(f.docType, f.docNumber) : undefined, birthday: f.birthday || undefined, department: f.department, address: f.address, marketing: f.mktEmail, whatsappOk: f.mktWa });
  const [code, setCode] = useState(won);
  const started = useRef(false);
  const pr0 = priceCart(state, lines, { code, department: f.department, method: f.method });
  // Tienda real: el total lo confirma el servidor (los códigos no son públicos y es lo que se cobrará).
  // Cada respuesta se guarda con la pregunta que la produjo: si el código, el carrito o la zona
  // cambiaron, la respuesta vieja NO se muestra (antes el resumen iba un clic atrás).
  const [sq, setSq] = useState(null);
  const [quoteErr, setQuoteErr] = useState('');
  const [retry, setRetry] = useState(0);
  const itemsKey = JSON.stringify(lines.map(l => [l.p.id, l.p.variantId || null, l.qty]));
  const quoteKey = JSON.stringify([itemsKey, code.toUpperCase(), f.department, f.method]);
  useEffect(() => {
    if (!pub || !lines.length) return;
    let off = false; setQuoteErr('');
    const t = setTimeout(() => rpc('quote_cart', { p_slug: publicSlug(), p_items: lines.map(l => ({ productId: l.p.id, variantId: l.p.variantId || null, qty: l.qty })), p_opts: { code, department: f.department, method: f.method } })
      .then(r => { if (!off) setSq({ key: quoteKey, data: r }); })
      .catch(e => { if (!off) { setSq(null); setQuoteErr(e.message || 'No pudimos calcular el total.'); } }), code ? 0 : 250);
    return () => { off = true; clearTimeout(t); };
  }, [pub, quoteKey, retry]); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = pub && sq?.key === quoteKey ? sq.data : null;
  const quoting = pub && !fresh;
  const pr = fresh ? { ...pr0, ...fresh, code: !fresh.codeError && code ? { code: code.toUpperCase() } : null } : pr0;
  // El código que quedó (y su descuento) lo ven también la barra de envío gratis y el carrito.
  useEffect(() => {
    if (quoting || !onQuote) return;
    onQuote(code && pr.code ? { code: pr.code.code, discount: pr.codeDiscount || 0 } : { code: '', discount: 0 });
  }, [quoting, code, pr.codeDiscount, !!pr.code]); // eslint-disable-line react-hooks/exhaustive-deps
  const applyCode = () => { const c = f.code.trim().toUpperCase(); setCode(c); setF(x => ({ ...x, code: c })); };
  const removeCode = () => { setCode(''); setF(x => ({ ...x, code: '' })); try { sessionStorage.removeItem('nx-code'); } catch { /* */ } };
  const set = k => e => setF({ ...f, [k]: e.target.value });
  // Wompi solo en la tienda publicada (el servidor firma el pago y recibe la confirmación).
  const online = pub && wompiOn(S);
  const payOptions = [...(online ? [{ id: 'wompi', ok: true }] : []), { id: 'contraentrega', ok: pr.cod.ok, why: pr.cod.why }, { id: 'transferencia', ok: true }];
  const pay = payOptions.find(o => o.id === f.pay)?.ok ? f.pay : online ? 'wompi' : 'transferencia';
  const needPhone = ck.requirePhone !== false || pay === 'contraentrega' || pay === 'whatsapp';
  const errs = checkoutErrors(f, { needPhone, docErr: docMode !== 'no' && (f.docNumber || docMode === 'obligatorio') ? docErr : '' });
  const showErr = k => (touched[k] || touched.all) && errs[k];
  const errEl = k => showErr(k) && <small id={'err-' + k} className="sf-field-err" role="alert">{errs[k]}</small>;
  const inv = k => (showErr(k) ? { 'aria-invalid': true, 'aria-describedby': 'err-' + k } : {});
  // Lo que ve la página de gracias (también con servidor, donde el pedido no está en este navegador).
  const etaText = () => {
    const hours = lines.reduce((a, l) => a + itemHours(S, state.products.find(x => x.id === l.productId) || l.p, l.variantId) * l.qty, 0);
    const out = shipDayFor(state, Date.now(), hours);
    if (f.method === 'recoger') return `Listo para recoger desde el ${out.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}`;
    const d = String(pr.ship?.days || '').match(/\d+/g)?.map(Number) || [];
    if (!d.length) return '';
    const f2 = x => x.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
    return `Entre el ${f2(addBusinessDays(out, d[0]))} y el ${f2(addBusinessDays(out, d[1] ?? d[0]))}`;
  };
  const snapshot = (number, token, totals, method) => ({ number, token, paymentMethod: method, method: f.method, city: f.city, department: f.department, eta: etaText(),
    items: lines.map(l => ({ title: l.p.title, qty: l.qty, image: l.p.image, line: l.p.price * l.qty - (pr.tierLines?.[l.key] || 0) })),
    subtotal: totals.subtotal ?? pr.subtotal, discount: totals.discount ?? pr.discount, shipping: totals.shipping ?? pr.shipping, total: totals.total ?? pr.total, code: pr.code?.code || '' });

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
    if (quoting) { setSendErr(quoteErr ? 'No pudimos confirmar el total. Revisa tu conexión e intenta de nuevo.' : 'Estamos calculando el total, intenta en un segundo.'); return; }
    if (code && pr.codeError) { setSendErr(`El código ${code} no se puede usar: ${pr.codeError}. Quítalo o cambia el código.`); return; }
    if (f.code.trim() && f.code.trim().toUpperCase() !== code) { setSendErr('Escribiste un código y no lo aplicaste. Oprime «Aplicar» o bórralo.'); return; }
    const bad = Object.keys(errs);
    if (bad.length) { setTouched(t => ({ ...t, all: true })); setSendErr('Revisa los datos marcados en rojo.'); setTimeout(() => document.querySelector('.sf-checkout [aria-invalid="true"]')?.focus(), 30); return; }
    if (!f.terms) { setSendErr('Para comprar debes aceptar los términos y la política de datos.'); return; }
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
    const token = newToken();
    rememberOrder(number, token);
    try { sessionStorage.setItem('nx-last-order', JSON.stringify(snapshot(number, token, {}, viaWa ? 'whatsapp' : pay))); } catch { /* */ }
    mutate(st => {
      const c = ensureContact(st, { name: f.name, email: f.email, phone: f.phone, city: f.city, ...extra(), source: utm ? `Anuncio ${utm.source}` : 'Tienda online', lead: false });
      createOrder(st, {
        contactId: c.id, items: lines.map(l => ({ productId: l.p.id, variantId: l.p.variantId, qty: l.qty })), department: f.department, city: f.city, address: f.address,
        paymentMethod: viaWa ? 'whatsapp' : pay, channel: viaWa ? 'WhatsApp' : 'Tienda online', code: pr.code?.code, notes: f.notes, utm, token,
        consent: { terms: true, termsVersion: TERMS_VERSION, marketingWa: f.mktWa, marketingEmail: f.mktEmail, at: new Date().toISOString() },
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
        p_customer: { name: f.name.trim(), email: f.email.trim().toLowerCase(), phone: coMobile(f.phone) || f.phone, department: f.department, city: f.city, address: f.address, ...extra() },
        p_opts: { code: code || null, method: f.method, pay: viaWa ? 'whatsapp' : pay, notes: f.notes, utm, terms: f.terms, termsVersion: TERMS_VERSION },
      });
      if (r?.error) throw new Error(r.error); // código rechazado por el servidor (queda anotado el intento)
      if (w) {
        const msg = [`Hola ${S.storeName}, hice el pedido #${r.number}:`, ...lines.map(l => `• ${l.qty} × ${l.p.title}`), `Total: ${money(r.total, S)}`, `A nombre de ${f.name}, ${f.address}, ${f.city} (${f.department}).`, f.notes ? `Nota: ${f.notes}` : ''].filter(Boolean).join('\n');
        w.opener = null; w.location.href = `https://wa.me/${(ck.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
      }
      track('purchase', { number: r.number, value: r.total, shipping: r.shipping, ids: lines.map(l => l.p.id) });
      try { sessionStorage.setItem('nx-last-order', JSON.stringify(snapshot(r.number, r.token, r, viaWa ? 'whatsapp' : pay))); rememberOrder(r.number, r.token); sessionStorage.removeItem('nx-code'); } catch { /* */ }
      onDone();
      if (!viaWa && pay === 'wompi') {
        // El pedido ya quedó separado: si Wompi no abre, el cliente paga después desde «Ver mi pedido».
        try { await goPay(r.number, r.token); return; } catch { location.hash = `#/tienda/pedido/${r.number}/${r.token}`; setBusy(false); return; }
      }
      location.hash = '#/tienda/gracias/' + r.number;
    } catch (e) { if (w) w.close(); setSendErr(e.message); }
    setBusy(false);
  };

  if (!lines.length) return <div style={{ padding: '100px 0' }} className="center"><h1 className="sf-h2">Tu carrito está vacío</h1><a href="#/tienda" className="sf-btn">Seguir comprando</a></div>;
  return (
    <form className="sf-checkout" onSubmit={submit} noValidate>
      <div className="sf-form">
        <h1 className="sf-h2">Finalizar compra</h1>
        <h3>Contacto</h3>
        <input required aria-label="Nombre y apellido" placeholder="Nombre y apellido" value={f.name} onChange={set('name')} onBlur={touch('name')} autoComplete="name" {...inv('name')} />
        {errEl('name')}
        <input required type="email" inputMode="email" aria-label="Correo" placeholder="Correo" value={f.email} onChange={set('email')} onBlur={touch('email')} autoComplete="email" autoCapitalize="none" spellCheck={false} {...inv('email')} />
        {errEl('email')}
        <input required={needPhone} type="tel" inputMode="numeric" aria-label="Celular o WhatsApp" placeholder={'Celular / WhatsApp' + (needPhone ? '' : ' (opcional)')} value={f.phone} onChange={set('phone')} onBlur={touch('phone')} autoComplete="tel-national" maxLength={16} {...inv('phone')} />
        {errEl('phone')}
        {docMode !== 'no' && <div className="sf-doc">
          <select value={f.docType} onChange={set('docType')} aria-label="Tipo de documento">{DOC_TYPES.map(d => <option key={d.id} value={d.id}>{d.id}</option>)}</select>
          <input required={docMode === 'obligatorio'} inputMode={f.docType === 'PP' ? 'text' : 'numeric'} placeholder={'Número de documento' + (docMode === 'opcional' ? ' (opcional)' : '')} value={f.docNumber} onChange={set('docNumber')} onBlur={touch('docNumber')} aria-label="Número de documento" {...inv('docNumber')} />
        </div>}
        {errEl('docNumber')}
        {ck.birthday && <label className="sf-bday"><span>Cumpleaños (opcional, para un regalo)</span><input type="date" value={f.birthday} onChange={set('birthday')} max={new Date().toISOString().slice(0, 10)} /></label>}
        {ck.consent !== false && <div className="sf-consent">
          <label><input type="checkbox" checked={f.mktWa} onChange={e => setF({ ...f, mktWa: e.target.checked })} />Quiero recibir ofertas por WhatsApp</label>
          <label><input type="checkbox" checked={f.mktEmail} onChange={e => setF({ ...f, mktEmail: e.target.checked })} />Quiero recibir novedades por correo</label>
        </div>}
        <h3>Entrega</h3>
        <div className="sf-seg">
          <label className={f.method === 'envio' ? 'on' : ''}><input type="radio" name="m" checked={f.method === 'envio'} onChange={() => setF({ ...f, method: 'envio' })} />Envío a domicilio</label>
          {S.shipping?.pickup?.enabled && <label className={f.method === 'recoger' ? 'on' : ''}><input type="radio" name="m" checked={f.method === 'recoger'} onChange={() => setF({ ...f, method: 'recoger' })} />{S.shipping.pickup.name}</label>}
        </div>
        <select aria-label="Departamento" value={f.department} onChange={set('department')}>{DEPARTAMENTOS.map(d => <option key={d}>{d}</option>)}</select>
        <input required aria-label="Ciudad o municipio" placeholder="Ciudad o municipio" value={f.city} onChange={set('city')} onBlur={touch('city')} autoComplete="address-level2" {...inv('city')} />
        {errEl('city')}
        {f.method === 'envio' && <input required aria-label="Dirección" placeholder="Dirección (calle, número, barrio, apto)" value={f.address} onChange={set('address')} onBlur={touch('address')} autoComplete="street-address" {...inv('address')} />}
        {f.method === 'envio' && errEl('address')}
        <p className="sf-muted sf-small">{pr.ship.label} · {pr.ship.days}{pr.ship.carrier ? ` · con ${pr.ship.carrier.replace(/ \(.*\)$/, '')}` : ''}{pr.ship.free ? ' · envío gratis' : ''}{state.settings.print3d ? ` · sale del taller el ${shipDayFor(state, Date.now(), lines.reduce((s, l) => s + itemHours(S, l.p0 || state.products.find(x => x.id === l.productId), l.variantId) * l.qty, 0)).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short' })}` : ''}</p>
        <h3>Pago</h3>
        {payOptions.map(o => (
          <label key={o.id} className={'sf-pay' + (pay === o.id ? ' on' : '') + (o.ok ? '' : ' off')}>
            <input type="radio" name="pay" disabled={!o.ok} checked={pay === o.id} onChange={() => setF({ ...f, pay: o.id })} />
            <span><b>{PAY_LABEL[o.id]}</b>{o.id === 'contraentrega' && (o.ok ? <small>Pagas al recibir. Te escribimos por WhatsApp para confirmar antes de despachar.</small> : <small>{o.why}</small>)}{o.id === 'wompi' && <small>Pagas ahora en la página segura de Wompi y vuelves aquí. Empezamos a preparar tu pedido apenas se apruebe.</small>}{o.id === 'transferencia' && <small>Te enviamos los datos y confirmamos el pago.</small>}</span>
          </label>
        ))}
        {!online && <label className="sf-pay off"><input type="radio" disabled /><span><b>Tarjeta, PSE, Nequi</b><small>La tienda aún no activa los pagos en línea.</small></span></label>}
        {ck.orderNotes && <textarea placeholder="Notas para el pedido (opcional)" value={f.notes} onChange={set('notes')} rows={2} className="sf-textarea" />}
        {sendErr && <p className="sf-err" role="alert">{sendErr}</p>}
        <label className="sf-consent-req"><input type="checkbox" required checked={f.terms} onChange={e => setF({ ...f, terms: e.target.checked })} /> <span>Leí y acepto los <a href="#/tienda/p/terminos" target="_blank" rel="noreferrer">términos y condiciones</a> y autorizo el tratamiento de mis datos según la <a href="#/tienda/p/privacidad" target="_blank" rel="noreferrer">política de datos</a>. Conozco mi derecho de retracto (<a href="#/tienda/p/envios-y-devoluciones" target="_blank" rel="noreferrer">ver condiciones</a>).</span></label>
        <button className="sf-btn" disabled={busy || quoting}>{busy ? (pay === 'wompi' ? 'Llevándote a Wompi…' : 'Enviando tu pedido…') : quoting ? 'Calculando el total…' : `${pay === 'wompi' ? 'Ir a pagar' : 'Confirmar pedido'} · ${money(pr.total, S)}`}</button>
        {ck.whatsappOrder && ck.whatsapp && <button type="submit" data-wa="1" className="sf-btn sf-wa">Pedir por WhatsApp</button>}
        {trustShown(S, state.apps) && <p className="sf-trust sf-trust-line">{trustShown(S, state.apps)}</p>}
      </div>
      <div className="sf-box">
        {lines.map(l => <div key={l.key} className="sf-line"><img src={l.p.image} alt="" /><div style={{ fontSize: 14 }}>{l.p.title} × {l.qty}</div><b>{money(l.p.price * l.qty - (pr.tierLines[l.key] || 0), S)}</b></div>)}
        <div className="sf-row sf-code-row" style={{ margin: '16px 0 4px', flexWrap: 'nowrap' }}><input className="sf-input" placeholder="Código de descuento" aria-label="Código de descuento" value={f.code} onChange={set('code')} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyCode(); } }} autoCapitalize="characters" autoComplete="off" /><button type="button" className="sf-btn ghost" style={{ padding: '8px 14px' }} onClick={applyCode} disabled={!f.code.trim() || (f.code.trim().toUpperCase() === code && !quoting)}>Aplicar</button></div>
        <div aria-live="polite">
          {code && quoting && <p className="sf-muted sf-small">Revisando el código {code}…</p>}
          {code && !quoting && pr.codeError && <p className="sf-err">{pr.codeError === 'Código no válido' ? `El código ${code} no es válido.` : pr.codeError} <button type="button" className="sf-linkbtn" onClick={removeCode}>Quitar</button></p>}
          {code && !quoting && pr.code && <p className="sf-ok" style={{ fontSize: 13 }}>Código {pr.code.code} aplicado{pr.codeDiscount > 0 ? `: −${money(pr.codeDiscount, S)}` : pr.shipping === 0 && pr.ship?.price > 0 ? ': envío gratis' : ''} <button type="button" className="sf-linkbtn" onClick={removeCode}>Quitar</button></p>}
          {code && !quoting && pr.codeNote && <p className="sf-muted sf-small">{pr.codeNote}</p>}
          {quoteErr && <p className="sf-err">No pudimos calcular el total con el servidor. Revisa tu conexión. <button type="button" className="sf-linkbtn" onClick={() => setRetry(r => r + 1)}>Reintentar</button></p>}
        </div>
        <div className="sf-sumrow"><span>Subtotal</span><span>{money(pr.subtotal, S)}</span></div>
        {pr.tierDiscount > 0 && <div className="sf-sumrow"><span>{pr.tierInfo.find(t => t.tier)?.discount.title} ({pr.tierInfo.find(t => t.tier)?.tier.pct}%)</span><span>−{money(pr.tierDiscount, S)}</span></div>}
        {pr.autoDiscount > 0 && <div className="sf-sumrow"><span>{pr.auto.title}</span><span>−{money(pr.autoDiscount, S)}</span></div>}
        {pr.codeDiscount > 0 && <div className="sf-sumrow"><span>Código {pr.code.code}</span><span>−{money(pr.codeDiscount, S)}</span></div>}
        <div className="sf-sumrow"><span>Envío</span><span>{quoting ? '…' : pr.shipping ? money(pr.shipping, S) : 'Gratis'}</span></div>
        {!quoting && !pr.ship?.free && pr.shipping > 0 && S.shipping?.freeFrom > 0 && !pr.ship?.zone?.noFree && <p className="sf-muted sf-small sf-ship-note">{pr.subtotal >= S.shipping.freeFrom ? `Con los descuentos tu compra queda en ${money(pr.subtotal - pr.discount, S)}. El envío es gratis desde ${money(S.shipping.freeFrom, S)} después de descuentos.` : `Te faltan ${money(S.shipping.freeFrom - (pr.subtotal - pr.discount), S)} para el envío gratis.`}</p>}
        <div className="sf-sumrow" style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}><span>Total</span><span>{quoting ? 'Calculando…' : money(pr.total, S)}</span></div>
        {(S.billing?.regime || 'no_iva') === 'no_iva' ? <p className="sf-muted" style={{ fontSize: 12 }}>Precio final. No responsables de IVA.</p> : S.taxIncluded && <p className="sf-muted" style={{ fontSize: 12 }}>Incluye IVA ({S.taxRate}%)</p>}
      </div>
    </form>
  );
}

function Thanks({ number }) {
  const { state } = useStore();
  const S = state.settings;
  const last = (() => { try { return JSON.parse(sessionStorage.getItem('nx-last-order') || 'null'); } catch { return null; } })();
  const mineLast = String(last?.number) === String(number) ? last : null;
  const o = state.orders.find(x => String(x.number) === String(number)) || mineLast;
  const token = o?.token || mineLast?.token;
  const c = contactInfo(S, state.apps);
  // Sin WhatsApp configurado no se promete escribir por WhatsApp.
  const extra = !c.wa && /whatsapp/i.test(S.checkout?.thanksText || '') ? '' : S.checkout?.thanksText;
  const method = o?.paymentMethod;
  const bank = String(S.checkout?.bankInfo || '').trim();
  const items = mineLast?.items || (o?.items || []).map(i => ({ title: i.title, qty: i.qty, image: i.image, line: i.price * i.qty - (i.tierOff || 0) }));
  const total = mineLast?.total ?? o?.total;
  const PAYS = { contraentrega: 'Pago contra entrega', transferencia: 'Transferencia bancaria', whatsapp: 'Acordado por WhatsApp', wompi: WOMPI_LABEL };
  const waText = `Hola ${S.storeName}, hice el pedido #${number}${total ? ` por ${money(total, S)}` : ''}.`;
  return (
    <div className="sf-thanks">
      <div className="sf-thanks-head">
        <div className="sf-thanks-ok" aria-hidden="true">✓</div>
        <h1 className="sf-h2">¡Gracias por tu compra!</h1>
        <p className="sf-lead">Tu pedido <b>#{number}</b> quedó registrado. Guarda este número: con él puedes ver en qué va.{extra ? ' ' + extra : ''}</p>
      </div>
      <div className="sf-thanks-grid">
        <section className="sf-thanks-card">
          <h2>Qué sigue</h2>
          {method === 'contraentrega' && <p>Pagas en efectivo al recibir. {c.wa ? 'Te escribimos por WhatsApp para confirmar el pedido antes de despacharlo.' : 'Te contactamos para confirmar el pedido antes de despacharlo.'}</p>}
          {method === 'transferencia' && (bank ? <><p>Haz la transferencia por <b>{total ? money(total, S) : 'el total'}</b> y envíanos el comprobante con el número del pedido. Empezamos a imprimir cuando confirmemos el pago.</p><pre className="sf-bank">{bank}</pre></> : <p>Te enviamos los datos para la transferencia por {c.wa ? 'WhatsApp' : 'correo'}. Empezamos cuando confirmemos el pago.</p>)}
          {method === 'whatsapp' && <p>Terminamos de acordar el pedido por WhatsApp.</p>}
          {method === 'wompi' && <p>Cuando Wompi confirme el pago, tu pedido pasa a preparación. Puedes ver el estado del pago en tu pedido.</p>}
          {mineLast?.eta && <p><b>Entrega estimada:</b> {mineLast.eta}{mineLast.city && mineLast.method !== 'recoger' ? ` en ${mineLast.city}` : ''}.</p>}
          <div className="sf-row" style={{ gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            {token && <a className="sf-btn" href={`#/tienda/pedido/${number}/${token}`}>Ver el estado de mi pedido</a>}
            {c.wa && <a className="sf-btn ghost" href={`https://wa.me/${c.wa}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer">💬 Escribir por WhatsApp</a>}
            <a className="sf-btn ghost" href="#/tienda">Seguir comprando</a>
          </div>
          <p className="sf-muted sf-small" style={{ marginTop: 12 }}>También lo encuentras en <a className="sf-link" href="#/tienda/cuenta">Mis pedidos</a>, en este mismo dispositivo.</p>
        </section>
        {items.length > 0 && <section className="sf-thanks-card">
          <h2>Resumen</h2>
          {items.map((i, k) => <div key={k} className="sf-line">{i.image ? <img src={i.image} alt="" /> : <span />}<div style={{ fontSize: 14 }}>{i.title} × {i.qty}</div><b>{money(i.line, S)}</b></div>)}
          {mineLast && <>
            <div className="sf-sumrow"><span>Subtotal</span><span>{money(mineLast.subtotal, S)}</span></div>
            {mineLast.discount > 0 && <div className="sf-sumrow"><span>Descuentos{mineLast.code ? ` (código ${mineLast.code})` : ''}</span><span>−{money(mineLast.discount, S)}</span></div>}
            <div className="sf-sumrow"><span>Envío</span><span>{mineLast.shipping ? money(mineLast.shipping, S) : 'Gratis'}</span></div>
          </>}
          {total != null && <div className="sf-sumrow sf-sum-total"><span>Total</span><span>{money(total, S)}</span></div>}
          {method && <p className="sf-muted sf-small">Medio de pago: {PAYS[method] || method}</p>}
        </section>}
      </div>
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
