import { Quote3D } from './Quote3D.jsx';
import { activeOffer, metaDefs, metaText } from '../commerce/metafields.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { RenderSection, EditCtx, ShopCtx, ProductCard, themeVars, themeAttrs } from '../sections/registry.jsx';
import { labelsOf, THEME_DEFAULTS } from '../theme/themes.js';
import { useThemeFonts } from '../theme/fonts.js';
import { templateFor } from './productTemplates.js';
import { itemHours } from '../commerce/print3d.js';
import { initTracking, track } from './tracking.js';
import PqrPage from './Pqr.jsx';
import { BlogIndex, BlogPost } from './Blog.jsx';
import { publishedPosts, safeLink } from '../blog.js';
import CookieBar from './CookieBar.jsx';
import { priceCart, productTier, shippingQuote, resolveLine, lineKey, hasVariants, firstAvailable, totalStock } from '../commerce/pricing.js';
import { ensureContact, createOrder, log } from '../crm/engine.js';
import { rpc, publicSlug } from '../server/client.js';
import { DOC_TYPES, checkDoc, cleanDoc } from '../crm/fields.js';
import { FormHost, FormPage } from './FormView.jsx';
import { OrderStatus, OrderLookup, Account, rememberOrder } from './OrderPages.jsx';
import { buyerSession } from './buyer.js';
import DiscountButton from './DiscountButton.jsx';
import { newToken } from '../commerce/tracking.js';
import { wompiOn, goPay, WOMPI_LABEL } from '../commerce/wompi.js';
import { restockAt, restockText } from '../commerce/restock.js';
import { productImages } from '../admin/media.js';
import { colorOptionName, hasColorMedia, imagesForColor, swatchImage, sized, variantFromParams } from '../commerce/colorMedia.js';
import { DEPARTAMENTOS } from '../seed2.js';
import GameHost from '../games/GameHost.jsx';
import ChatWidget from '../assistant/ChatWidget.jsx';
import PhoneChat from './PhoneChat.jsx';
import NewsBell from './NewsBell.jsx';
import { inCollection } from '../commerce/collections.js';
import { cartKey, readCart, writeCart, cartFromLink, cartLink, mailHint, phoneError, useDialog, useScrollMemory, passMatches, mineKey } from './tools.js';
import { searchProducts } from '../commerce/search.js';
import { deliveryRange, minutesToCutoff, shipDay, savedDept, saveDept } from '../commerce/delivery.js';
import { CIUDADES, deptOfCity } from '../commerce/ciudades.js';
import { LegalPage, ContactPage, AboutPage, NotFound, Breadcrumbs, useSeo } from './Pages.jsx';
import PageNudges from './Nudges.jsx';
import LoyaltyCard from './Loyalty.jsx';
import { Cuotas, Reviews, WhatsAppFab, SocialProof, Upsell, Stars, FavHeart, FavoritesPage, RecentlyViewed, BoughtTogether, GiftOption, giftNote, minOrderMissing } from './StoreApps.jsx';

const UTM_KEY = 'nx-utm';
const stockOf = p => (Number.isFinite(Number(p?.stock)) && p?.stock !== null && p?.stock !== '' ? Math.max(0, Number(p.stock)) : Infinity);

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
  const [cart, setCart] = useState(() => cartFromLink() || readCart());
  const [drawer, setDrawer] = useState(false);
  const [toast, setToast] = useState('');
  useEffect(() => { captureUtm(); }, []);
  useEffect(() => { writeCart(cart); }, [cart]);
  // Dos pestañas abiertas comparten carrito: sin esto, la última en guardar borraba lo que se agregó en la otra.
  useEffect(() => {
    const on = e => { if (e.key !== null && e.key !== cartKey()) return; const c = readCart(); setCart(x => (JSON.stringify(x) === JSON.stringify(c) ? x : c)); };
    window.addEventListener('storage', on); return () => window.removeEventListener('storage', on);
  }, []);
  // Enlace «recupera tu carrito» (?carrito=…): funciona aunque se abra en otro teléfono.
  useEffect(() => {
    const on = () => { const c = cartFromLink(); if (!c) return; if (c.length) setCart(c); history.replaceState(history.state, '', location.href.replace(/([?&])carrito=[^&]*&?/, '$1').replace(/[?&]$/, '')); };
    on(); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2200); return () => clearTimeout(t); }, [toast]);
  useScrollMemory(path);
  // Al cambiar de página (también con «atrás») el carrito lateral se cierra: antes quedaba tapando el checkout.
  useEffect(() => setDrawer(false), [path]);
  useSeo({ path, preview, live });
  useEffect(() => {
    if (preview || !live) return;
    initTracking(state.settings); track('page');
    const [kind, slug] = path.split('/').filter(Boolean);
    if (kind === 'checkout') track('checkout', { value: lines.reduce((a, l) => a + l.p.price * l.qty, 0) });
    if (kind === 'producto') { const p = state.products.find(x => x.slug === slug); if (p) track('view', { id: p.id, title: p.title, value: p.price }); }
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
    // Nunca más de lo que hay: antes el cliente se enteraba al final, con el pedido rechazado.
    const max = stockOf(vid ? p.variants?.find(v => v.id === vid) : p);
    const had = cart.find(i => lineKey(i.productId, i.variantId) === k)?.qty || 0;
    const want = opt.set ? qty : had + qty;
    if (max <= 0) { setToast('Este producto está agotado.'); return; }
    setCart(c => { const cur = c.find(i => lineKey(i.productId, i.variantId) === k); const q = Math.min(max, opt.set ? qty : (cur?.qty || 0) + qty); return cur ? c.map(i => (i === cur ? { ...i, qty: q } : i)) : [...c, { productId: p.id, variantId: vid, qty: q }]; });
    setToast(want > max ? `Solo hay ${max} de «${p.title}»: ya están en tu carrito.` : `Agregado: ${p.title}`);
    if (live) track('add', { id: p.id, title: p.title, value: (p.variants?.find(v => v.id === vid)?.price ?? p.price) * qty, qty });
    if (!opt.silent) setDrawer(true);
  };
  const lines = cart.map(i => resolveLine(state, i)).filter(Boolean);
  const count = lines.reduce((s, i) => s + i.qty, 0);
  const qtyOf = id => lines.filter(l => l.p.collection === state.products.find(p => p.id === id)?.collection).reduce((s, l) => s + l.qty, 0);
  const shop = { add, count, open: () => setDrawer(true), qtyOf, lines, clear: () => setCart([]) };

  const parts = path.split('/').filter(Boolean);
  let body;
  if (!parts.length) {
    const secs = sectionsOf(home).filter(s => !s.hidden);
    // Toda portada lleva un título principal; si el diseño no lo tiene (solo carrusel), va invisible para Google y lectores de pantalla.
    body = <>{!secs.some(s => hasTitle(s)) && <h1 className="sf-vh">{state.settings.storeName}</h1>}{secs.map(s => <LiveSection key={s.id} section={s} />)}</>;
  }
  else if (parts[0] === 'p' || (parts[0] === 'cotizar' && state.pages.some(p => p.slug === 'cotizar'))) {
    const page = state.pages.find(p => p.slug === (parts[0] === 'cotizar' ? 'cotizar' : parts[1]));
    const secs = page ? sectionsOf(page).filter(s => !s.hidden) : [];
    // Las páginas que toda tienda necesita (políticas, contacto, nosotros) existen aunque el dueño no las haya creado:
    // el checkout y el pie enlazan a ellas y antes llevaban a «Página no encontrada».
    body = secs.length ? <>{!secs.some(s => hasTitle(s)) && <h1 className="sf-vh">{page.title}</h1>}{secs.map(s => <LiveSection key={s.id} section={s} />)}</>
      : <>{header.map(s => <RenderSection key={s.id} section={s} />)}<div className="sf-wrap">{builtinPage(parts[1])}</div>{footer.map(s => <RenderSection key={s.id} section={s} />)}</>;
  } else {
    let inner = viewFor(parts, state, add);
    if (inner) { /* la misma vista que usa el editor */ }
    else if (parts[0] === 'checkout') inner = <Checkout lines={lines} setCart={setCart} onDone={() => setCart([])} />;
    else if (parts[0] === 'gracias') inner = <Thanks number={parts[1]} />;
    else if (parts[0] === 'pedido' && parts[2]) inner = <OrderStatus key={parts[1]} number={parts[1]} token={parts[2]} />;
    else inner = <NotFound />;
    body = <>{header.map(s => <RenderSection key={s.id} section={s} />)}<div className="sf-wrap">{inner}</div>{footer.map(s => <RenderSection key={s.id} section={s} />)}</>;
  }

  if (state.settings.password && !preview && !passOk(state.settings)) return <PasswordPage />;
  const inCheckout = parts[0] === 'checkout';

  return (
    <ShopCtx.Provider value={shop}>
      <div className={'sf' + (state.theme.glass ? ' sf-glass' : '')} style={themeVars(state.theme)} {...themeAttrs(state.theme)}>
        <a className="sf-skip" href="#contenido" onClick={e => { e.preventDefault(); document.getElementById('contenido')?.focus(); }}>Saltar al contenido</a>
        <main id="contenido" tabIndex={-1}>{body}</main>
        {drawer && <CartDrawer lines={lines} setCart={setCart} close={() => setDrawer(false)} />}
        <div className="sf-toast-live" role="status" aria-live="polite">{toast && <div className={'sf-toast' + (drawer ? ' top' : '')}>{toast}</div>}</div>
        {state.theme.glass && !inCheckout && <TabBar path={path} count={count} openCart={() => setDrawer(true)} />}
        {!preview && !inCheckout && <GameHost path={path} />}
        {!preview && !inCheckout && <DiscountButton path={path} />}
        {!preview && !inCheckout && parts[0] !== 'f' && <FormHost path={path} />}
        {!preview && state.settings.assistant?.enabled && parts[0] !== 'whatsapp' && <ChatWidget />}
        {!preview && <WhatsAppFab path={path} />}
        {!preview && !inCheckout && <NewsBell path={path} />}
        {!preview && !inCheckout && <SocialProof />}
        {!preview && !inCheckout && <PageNudges path={path} lines={lines} drawer={drawer} openCart={() => setDrawer(true)} />}
        {live && <CookieBar />}
        {!live && window.self === window.top && <div className="sf-preview-bar"><span>{preview ? 'Vista previa del borrador' : 'Tienda en vivo'}</span> <a href="#/">Volver al panel</a></div>}
      </div>
    </ShopCtx.Provider>
  );
}

const passOk = S => { try { return sessionStorage.getItem('nx-pass') === String(S.passwordHash || '1'); } catch { return false; } };
// Páginas de la tienda que no se arman con secciones. El editor las dibuja igual para poder recorrer la tienda.
export function viewFor(parts, state, add) {
  const [k, id] = parts;
  if (k === 'producto') return <ProductPage key={id} slug={id} add={add} />;
  if (k === 'coleccion') return <CollectionPage key={id} id={id} />;
  if (k === 'buscar') return <CollectionPage key="buscar" search />;
  if (k === 'f') return <FormPage id={id} />;
  if (k === 'pedido' && !parts[2]) return <OrderLookup />;
  if (k === 'cuenta') return <Account />;
  if (k === 'whatsapp' && state.settings.assistant?.enabled) return <PhoneChat />;
  if (k === 'favoritos') return <FavoritesPage Card={ProductCard} />;
  if (k === 'blog') return id ? <BlogPost key={id} slug={id} /> : <BlogIndex />;
  if (k?.split('?')[0] === 'pqr') return <PqrPage />;
  if (k === 'cotizar' && state.settings.print3d) return <Quote3D as="h1" title="Cotiza tu impresión 3D" text="Precio aproximado al instante." />;
  return null;
}
// Políticas, contacto y nosotros existen aunque el dueño no las haya creado.
export function builtinPage(slug) {
  const own = { terminos: 'terminos', privacidad: 'privacidad', 'envios-y-devoluciones': 'envios' }[slug];
  return own ? <LegalPage kind={own} /> : slug === 'contacto' ? <ContactPage /> : ['nosotros', 'quienes-somos', 'sobre-nosotros'].includes(slug) ? <AboutPage /> : <NotFound />;
}

function PasswordPage() {
  const { state } = useStore(); const S = state.settings;
  const [v, setV] = useState(''); const [err, setErr] = useState('');
  const go = async e => {
    e.preventDefault();
    // Antes cualquier texto abría la tienda. Es una cortina para antes de lanzar, no una caja fuerte.
    if (S.passwordHash && !(await passMatches(v, S.passwordHash))) return setErr('Esa no es la contraseña.');
    if (!S.passwordHash) return setErr('La tienda abre muy pronto.');
    try { sessionStorage.setItem('nx-pass', S.passwordHash); } catch { /* */ }
    location.reload();
  };
  return (
    <div className="sf sf-pass" style={themeVars(state.theme)} {...themeAttrs(state.theme)}>
      <form onSubmit={go}>
        {S.logoImage && <img src={S.logoImage} alt="" />}
        <h1 className="sf-h2">{S.storeName}</h1><p className="sf-muted">{S.passwordText || 'Muy pronto abrimos. Si tienes la contraseña, puedes entrar ya.'}</p>
        <div className="sf-row"><input className="sf-input" type="password" value={v} onChange={e => { setV(e.target.value); setErr(''); }} placeholder="Contraseña" aria-label="Contraseña" autoComplete="off" /><button className="sf-btn">Entrar</button></div>
        {err && <p className="sf-err" role="alert">{err}</p>}
      </form>
    </div>
  );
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

// Entrega: cuánto cuesta y cuándo llega a TU departamento, sin tener que ir al checkout.
// Hora de Colombia, sin domingos ni festivos (en Shopify esto es una app aparte).
function DeliveryEstimate({ hours = 0, price = 0 }) {
  const { state } = useStore();
  const [now, setNow] = useState(Date.now());
  const [dept, setDept] = useState(savedDept);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const sh = state.settings.shipping;
  if (!sh) return null;
  const q = dept ? shippingQuote(state, dept, price) : null;
  const R = deliveryRange(state, q ? q.days : sh.zones[0]?.days, now, hours);
  const p3 = !!state.settings.print3d;
  const left = minutesToCutoff(state, now); const h = Math.floor(left / 60), m = left % 60;
  const f = x => new Date(x).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });
  const range = f(R.from) === f(R.to) ? <>el <b>{f(R.from)}</b></> : <>entre <b>{f(R.from)}</b> y <b>{f(R.to)}</b></>;
  return (
    <div className="sf-eta">
      <label className="sf-eta-to">Enviar a <select value={dept} onChange={e => { setDept(e.target.value); saveDept(e.target.value); }} aria-label="Departamento de entrega"><option value="">{sh.zones[0]?.name || 'Elige tu departamento'}</option>{DEPARTAMENTOS.map(d => <option key={d}>{d}</option>)}</select>{q && <b>{q.price ? `Envío ${money(q.price, state.settings)}` : 'Envío gratis'}</b>}</label>
      <p>🕑 {left > 0 ? <>Pide en las próximas <b>{h ? `${h} h ` : ''}{m} min</b> y</> : 'Si pides hoy,'} lo recibes {range}.</p>
      <div className="sf-eta-line"><div><span aria-hidden="true">🛍️</span><small>{f(now)}</small>Pedido</div><i /><div><span aria-hidden="true">{p3 ? '🖨️' : '📦'}</span><small>{f(R.ship)}</small>{p3 ? 'Impresión y despacho' : 'Despacho'}</div><i /><div><span aria-hidden="true">📍</span><small>{f(R.from)}{f(R.from) === f(R.to) ? '' : `–${f(R.to)}`}</small>Entrega</div></div>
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
  const [zoom, setZoom] = useState(false);
  const x0 = useRef(null); const swiped = useRef(false);
  const go = d => setI((i + d + imgs.length) % imgs.length);
  const swipe = { onTouchStart: e => { x0.current = e.touches[0].clientX; swiped.current = false; }, onTouchEnd: e => { const d = e.changedTouches[0].clientX - (x0.current ?? 0); if (imgs.length > 1 && Math.abs(d) > 45) { swiped.current = true; go(d < 0 ? 1 : -1); } } };
  if (!cur) return <div className="sf-gal"><div className="sf-gal-ph" /></div>;
  if (mode === 'cuadricula' && imgs.length > 1) return <div className="sf-gal sf-gal-grid">{imgs.map((im, k) => <img key={im.src + k} src={sized(im.src, 1100)} alt={im.alt || (k ? '' : title)} loading={k > 1 ? 'lazy' : undefined} />)}</div>;
  return (
    <div className={'sf-gal' + (mode === 'lado' ? ' sf-gal-side' : '')}>
      <div className="sf-gal-main" {...swipe} onKeyDown={e => { if (imgs.length > 1 && e.key === 'ArrowRight') go(1); if (imgs.length > 1 && e.key === 'ArrowLeft') go(-1); }}>
        <button className="sf-gal-zoom" onClick={() => { if (!swiped.current) setZoom(true); swiped.current = false; }} aria-label="Ampliar la foto"><img src={sized(cur.src, 1400)} alt={cur.alt || title} fetchpriority="high" /></button>
        {imgs.length > 1 && <><button className="sf-gal-nav prev" aria-label="Foto anterior" onClick={() => setI((i - 1 + imgs.length) % imgs.length)}>‹</button><button className="sf-gal-nav next" aria-label="Foto siguiente" onClick={() => setI((i + 1) % imgs.length)}>›</button><span className="sf-gal-count">{i + 1} / {imgs.length}</span></>}
      </div>
      {imgs.length > 1 && <div className="sf-gal-thumbs">{imgs.map((im, k) => <button key={im.src + k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Ver foto ${k + 1}`} aria-current={k === i || undefined}><img src={sized(im.src, 200)} alt="" loading="lazy" /></button>)}</div>}
      {zoom && <Lightbox src={sized(cur.src, 2200)} alt={cur.alt || title} many={imgs.length > 1} go={go} at={`${i + 1} / ${imgs.length}`} close={() => setZoom(false)} swipe={swipe} />}
    </div>
  );
}
function Lightbox({ src, alt, many, go, at, close, swipe }) {
  const ref = useDialog(close); const [big, setBig] = useState(false); const [o, setO] = useState('50% 50%');
  useEffect(() => setBig(false), [src]);
  return (
    <div className="sf-zoom" role="dialog" aria-modal="true" aria-label={'Foto ampliada: ' + alt} ref={ref} tabIndex={-1} onKeyDown={e => { if (many && e.key === 'ArrowRight') go(1); if (many && e.key === 'ArrowLeft') go(-1); }} onClick={e => e.target === e.currentTarget && close()} {...(big ? {} : swipe)}>
      <img src={src} alt={alt} className={big ? 'big' : ''} style={{ transformOrigin: o }} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setO(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); setBig(!big); }} />
      <button className="sf-zoom-x" onClick={close} aria-label="Cerrar" data-autofocus>×</button>
      {many && <><button className="sf-gal-nav prev" onClick={() => go(-1)} aria-label="Foto anterior">‹</button><button className="sf-gal-nav next" onClick={() => go(1)} aria-label="Foto siguiente">›</button><span className="sf-gal-count">{at}</span></>}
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
  const query = q0 || location.hash.split('?')[1] || '';
  const p0 = productId ? state.products.find(x => x.id === productId) : state.products.find(x => x.slug === slug || x.slug === decodeURIComponent(slug));
  const [qty, setQty] = useState(1);
  const [vid, setVid] = useState(() => (p0 ? (variantFromParams(p0, query) || firstAvailable(p0))?.id : null));
  useEffect(() => {
    const on = () => { const m = p0 && variantFromParams(p0, location.hash.split('?')[1] || ''); if (m) setVid(m.id); };
    window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on);
  }, [p0?.id]);
  if (!p0) return <NotFound />;
  const tpl = tplOverride || templateFor(state, p0);
  const v = hasVariants(p0) ? p0.variants.find(x => x.id === vid) || p0.variants[0] : null;
  // La variante elegida define precio, stock e imagen (como «fotos por color»).
  const p = v ? { ...p0, price: v.price, compareAt: v.compareAt ?? p0.compareAt, stock: v.stock, image: v.image || p0.image } : p0;
  const inCart = shop.qtyOf ? shop.qtyOf(p.id) : 0;
  const tier = productTier(state, p, inCart + qty);
  const S = state.settings;
  const L = labelsOf(state.theme);
  const { editing } = React.useContext(EditCtx);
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
  const max = stockOf(p);
  const mineQty = (shop.lines || []).find(l => l.key === lineKey(p0.id, v?.id))?.qty || 0;
  const buy = () => { add(p0, Math.min(qty, max), v?.id); setQty(1); };
  // «Comprar ahora» deja la cantidad elegida; antes la sumaba otra vez cada vez que se oprimía.
  const buyNow = () => { add(p0, Math.max(qty, mineQty), v?.id, { silent: true, set: true }); location.hash = '#/tienda/checkout'; };
  const cname = colorOptionName(p0);
  const R = {
    eyebrow: () => <p className="sf-eyebrow">{state.collections.find(c => c.id === p.collection)?.title}</p>,
    title: () => <div className="sf-title-row"><h1 className="sf-h2">{p.title}</h1><FavHeart p={p0} big /></div>,
    rating: () => <Stars productId={p.id} />,
    price: () => <div className="sf-price" style={{ fontSize: 24, margin: '8px 0 12px' }}>{priceEl}{activeOffer(p0) && <span className="sf-offer inline" style={L.offerInline}>{activeOffer(p0)}</span>}<Cuotas price={tier?.price ?? p.price} /></div>,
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
    tiers: () => <>{tier && p.stock > 0 && <TierTable d={tier.discount} units={inCart + qty} price={p.price} inCart={inCart} S={S} />}{tier?.next && p.stock > 0 && <p className="sf-tier-next">Lleva {tier.next.qty - (inCart + qty)} más y pagas {tier.next.pct}% menos en todos.</p>}</>,
    limited: () => <LimitedEdition p={p0} />,
    description: () => <p className="sf-lead sf-rich" style={{ marginTop: 16 }}>{p.description}</p>,
    specs: () => p.specs?.length > 0 && <dl className="sf-specs">{p.specs.map(([k, val]) => <React.Fragment key={k}><dt>{k}</dt><dd>{val}</dd></React.Fragment>)}</dl>,
    credit: () => p.credit?.author && <p className="sf-credit">Diseño: <a href={safeLink(p.credit.url)} target="_blank" rel="noopener noreferrer">{p.credit.author}</a> en {p.credit.source || 'MakerWorld'} · licencia {p.credit.license}. Impreso por {S.storeName}.</p>,
    buy: b => <>
      <div className="sf-row sf-buy" style={{ alignItems: 'center', marginBottom: 16 }}>
        {p.stock > 0 && <div className="sf-qty"><button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Menos">−</button><span aria-live="polite">{Math.min(qty, max)}</span><button onClick={() => setQty(Math.min(max, qty + 1))} disabled={qty >= max} aria-label="Más">+</button></div>}
        <button className="sf-btn" disabled={p.stock <= 0} onClick={buy}>{p.stock <= 0 ? L.sold : 'Agregar al carrito'}</button>
      </div>
      {p.stock > 0 && qty >= max && max < 999 && <p className="sf-muted sf-small">Es todo lo que hay ahora: {max} {max === 1 ? 'unidad' : 'unidades'}.</p>}
      {b.settings?.buyNow && p.stock > 0 && <button className="sf-btn ghost sf-buynow" onClick={buyNow}>Comprar ahora</button>}
      {p.stock <= 0 && <BackInStock p0={p0} v={v} />}
      {p.stock <= 0 && sub && <p className="sf-muted">{v ? 'Esta opción se agotó.' : 'Este se agotó.'} Te puede gustar <a className="sf-link" href={'#/tienda/producto/' + sub.slug}>{sub.title}</a>.</p>}
    </>,
    metas: b => {
      const all = b.settings?.which && b.settings.which !== 'todos' ? metaDefs(state).filter(d => d.key === b.settings.which).map(d => [d, metaText(d, p0.meta?.[d.key])]).filter(([, x]) => x) : metaShown;
      return all.length > 0 && <div className="sf-metas">{b.settings?.title && <h3 className="sf-h3">{b.settings.title}</h3>}<dl className="sf-meta">{all.map(([d, x]) => <React.Fragment key={d.key}><dt>{d.name}</dt><dd>{x}</dd></React.Fragment>)}</dl></div>;
    },
    stock: () => L.low(p.stock) && !S.print3d && <div className="sf-stockbar"><span style={L.t.lowStockColor !== THEME_DEFAULTS.lowStockColor ? L.lowStyle : undefined}>{L.lowText(p.stock, '¡Quedan solo {n}!')}</span><i style={{ width: `${Math.max(8, p.stock * 10)}%` }} /></div>,
    delivery: () => p.stock > 0 && <DeliveryEstimate hours={itemHours(S, p0, v?.id) * qty} price={(tier?.price ?? p.price) * qty} />,
    trust: b => <ul className="sf-trust">{(b.settings.items || []).map((x, k) => <li key={k}><span aria-hidden="true">{x.icon}</span>{x.text}</li>)}</ul>,
    details: b => <div className="sf-acc sf-pdetails">{p.description && <details open={!!b.settings?.open}><summary>Descripción</summary><p className="sf-rich">{p.description}</p></details>}{(p0.details || []).map((x, k) => <details key={k}><summary>{x.q}</summary><p className="sf-rich">{x.a}</p></details>)}{metaShown.length > 0 && <details><summary>Detalles del producto</summary><dl className="sf-meta">{metaShown.map(([d, v]) => <React.Fragment key={d.key}><dt>{d.name}</dt><dd>{v}</dd></React.Fragment>)}</dl></details>}</div>,
    accordion: b => <div className="sf-acc">{(b.settings.items || []).map((x, k) => <details key={k}><summary>{x.q}</summary><p>{x.a}</p></details>)}</div>,
    text: b => <p className="sf-ptext">{b.settings.text}</p>,
    whatsapp: b => wa.length >= 10 && <a className="sf-btn ghost sf-wa-btn" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hola ${S.storeName}, tengo una pregunta sobre «${p.title}»${v ? ' (' + Object.values(v.options).join(' / ') + ')' : ''}.`)}`} target="_blank" rel="noopener noreferrer">💬 {b.settings.label || 'Pregúntanos por WhatsApp'}</a>,
    share: () => <div className="sf-share">Compartir: <a href={`https://wa.me/?text=${encodeURIComponent(p.title + ' ' + location.href)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a> · <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.href)}`} target="_blank" rel="noopener noreferrer">Facebook</a> · <CopyLink title={p.title} /></div>,
  };
  const B = {
    reviews: () => <Reviews product={p} />,
    related: b => !!related.length && <><h2 className="sf-h2 sf-related-h">{b.settings.title || 'También te puede gustar'}</h2><div className="sf-grid" style={{ '--cols': 4, paddingBottom: 80 }}>{related.map(r => <ProductCard key={r.id} p={r} />)}</div></>,
    features: b => <div className="sf-wrap sf-pfeat">{(b.settings.items || []).map((x, k) => <div key={k}><span aria-hidden="true">{x.icon}</span><h3>{x.title}</h3><p className="sf-muted">{x.text}</p></div>)}</div>,
  };
  // En el editor cada bloque lleva su marca para poder elegirlo con un clic (display: contents no cambia el diseño).
  const draw = (list, map, zone) => (list || []).map((x, k) => {
    if (x.on === false || !map[x.type]) return null;
    const el = map[x.type](x);
    return editing ? <div key={x.type + k} data-blk={zone + ':' + k} style={{ display: 'contents' }}>{el}</div> : <React.Fragment key={x.type + k}>{el}</React.Fragment>;
  });
  return (
    <>
      <Breadcrumbs trail={[state.collections.find(c => c.id === p0.collection) && [state.collections.find(c => c.id === p0.collection).title, '#/tienda/coleccion/' + p0.collection], [p0.title]]} />
      <div className={`sf-product g-${tpl.gallery || 'izquierda'}${tpl.sticky ? ' sticky-info' : ''}`}>
        <Gallery p0={p0} v={v} title={p.title} mode={tpl.thumbs || 'abajo'} />
        <div className="sf-pinfo">{draw(tpl.blocks, R, 'blocks')}</div>
      </div>
      <div className="sf-wrap-in"><BoughtTogether p={p0} add={add} /></div>
      {draw(tpl.below, B, 'below')}
      <RecentlyViewed p={p0} Card={ProductCard} />
      {tpl.mobileBar && p.stock > 0 && <div className="sf-mbar"><span><b>{p.title}</b><em>{priceEl}</em></span><button className="sf-btn" onClick={buy}>Agregar</button></div>}
    </>
  );
}

function CopyLink({ title }) {
  const [ok, setOk] = useState(false);
  const go = async () => {
    try { if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title, url: location.href }); return; } await navigator.clipboard.writeText(location.href); setOk(true); setTimeout(() => setOk(false), 2000); } catch { /* canceló */ }
  };
  return <button className="sf-linkbtn" onClick={go} aria-live="polite">{ok ? '✓ Enlace copiado' : 'Copiar enlace'}</button>;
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
function readFilters(PAGE = 24) {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  const opts = {}; for (const [k, v] of p) if (k.startsWith('o_')) (opts[k.slice(2)] ||= []).push(v);
  const num = k => (/^\d+$/.test(p.get(k) || '') ? p.get(k) : '');
  return { q: (p.get('q') || '').slice(0, 80), sort: SORTS.some(([k]) => k === p.get('orden')) ? p.get('orden') : 'destacados', n: Math.min(960, Math.max(PAGE, +p.get('ver') || PAGE)),
    f: { cat: p.getAll('cat'), avail: p.getAll('disp').filter(x => x === 'in' || x === 'out'), lo: num('desde'), hi: num('hasta'), type: p.getAll('tipo'), vendor: p.getAll('marca'), opts } };
}
function writeFilters({ q, sort, f, n }, PAGE = 24) {
  const p = new URLSearchParams();
  if (q.trim()) p.set('q', q.trim()); if (sort !== 'destacados') p.set('orden', sort);
  f.cat.forEach(x => p.append('cat', x)); f.avail.forEach(x => p.append('disp', x)); f.type.forEach(x => p.append('tipo', x)); f.vendor.forEach(x => p.append('marca', x));
  if (f.lo !== '') p.set('desde', f.lo); if (f.hi !== '') p.set('hasta', f.hi);
  for (const [k, l] of Object.entries(f.opts)) l.forEach(x => p.append('o_' + k, x));
  if (n > PAGE) p.set('ver', n);
  return p.toString();
}
function CollectionPage({ id, search }) {
  const { state } = useStore();
  const S = state.settings;
  const C = { ...THEME_DEFAULTS, ...state.theme };
  const PAGE = Number(C.colPer) || 24;
  const c = state.collections.find(x => x.id === id);
  // Filtros, orden y búsqueda viven en el enlace: al volver de un producto siguen ahí y se pueden compartir.
  const [init] = useState(() => readFilters(PAGE));
  const [sort, setSort] = useState(init.sort);
  const [q, setQ] = useState(init.q);
  const [f, setF] = useState(init.f);
  const [shownN, setShownN] = useState(init.n);
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    setShownN(PAGE);
  }, [q, sort, f, PAGE]);
  useEffect(() => {
    const t = setTimeout(() => {
      const base0 = '#/tienda/' + (search ? 'buscar' : 'coleccion/' + id);
      if (!location.hash.startsWith(base0)) return;
      const qs = writeFilters({ q, sort, f, n: shownN }, PAGE);
      history.replaceState(history.state, '', base0 + (qs ? '?' + qs : ''));
    }, 150);
    return () => clearTimeout(t);
  }, [q, sort, f, shownN]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = () => { const r = readFilters(); setQ(r.q); setSort(r.sort); setF(r.f); };
    window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on);
  }, []);
  const [pop, setPop] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const qRef = useRef(null), barRef = useRef(null);
  useEffect(() => { if (search) qRef.current?.focus(); }, [search]);
  useEffect(() => {
    if (!pop) return;
    const out = e => { if (barRef.current && !barRef.current.contains(e.target)) setPop(null); };
    const esc = e => e.key === 'Escape' && setPop(null);
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [pop]);
  const drawerRef = useDialog(() => setDrawer(false), drawer);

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

  const found = useMemo(() => searchProducts(state.products.filter(p => p.status === 'activo'), q, p => state.collections.find(x => x.id === p.collection)?.title), [q, state.products, state.collections]);
  const inStock = p => totalStock(p) > 0;
  // ¿Pasa el producto los filtros? skip = faceta que no se mira (para contar sus opciones).
  const passes = (p, F, skip) => {
    if (found && !found.score.has(p.id)) return false;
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
  if (sort === 'destacados') list = [...list].sort((a, b) => inStock(b) - inStock(a) || (found ? found.score.get(b.id) - found.score.get(a.id) : 0));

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

  // Se llama como función (no como <Body/>): si fuera un componente creado aquí, cada clic lo volvería a montar y el teclado perdería el foco.
  const body = fc => (fc.key === 'price' ? <PriceFilter key={f.lo + '-' + f.hi} lo={f.lo} hi={f.hi} min={pMin} max={pMax} t1={t1} t2={t2} S={S} apply={(lo, hi) => { setF(F => ({ ...F, lo, hi })); setPop(null); }} /> : (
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
    <div className="sf-catalog" data-blk="col:cab" style={{ padding: '24px 0 80px' }}>
      {C.colBanner && c?.image && <img className="sf-col-banner" src={sized(c.image, 1600)} alt="" />}
      <Breadcrumbs trail={[[search ? 'Buscar' : c?.title || 'Todos los productos']]} />
      <div className="sf-row" style={{ justifyContent: 'space-between', alignItems: 'end', marginBottom: 18 }}>
        <div><h1 className="sf-h2">{search ? 'Buscar' : c?.title || 'Todos los productos'}</h1>{C.colDesc && c?.description && <p className="sf-muted">{c.description}</p>}</div>
      </div>
      <div className="sf-filters" ref={barRef} data-blk="col:filtros">
        {(C.colSearch || search) && <label className="sf-search">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15zm5.3-2.2L21 21" /></svg>
          <input ref={qRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar productos" aria-label="Buscar productos" />
          {q && <button onClick={() => setQ('')} aria-label="Borrar búsqueda">×</button>}
        </label>}
        {C.colFilters && <div className="sf-fbtns" role="group" aria-label="Filtros">
          {facets.map(fc => (
            <div key={fc.key} className="sf-fanchor">
              <button className={'sf-fbtn' + (nOn(fc) ? ' on' : '')} aria-expanded={pop === fc.key} onClick={() => setPop(pop === fc.key ? null : fc.key)}>
                {fc.label}{nOn(fc) > 0 && fc.key !== 'price' && <b>{nOn(fc)}</b>}{chev}
              </button>
              {pop === fc.key && (
                <div className="sf-fpop" role="dialog" aria-label={fc.label}>
                  <div className="sf-fpop-h"><span>{nOn(fc) ? (fc.key === 'price' ? priceLabel : `${nOn(fc)} seleccionado${nOn(fc) > 1 ? 's' : ''}`) : fc.label}</span>{nOn(fc) > 0 && <button onClick={() => clearFacet(fc)}>Restablecer</button>}</div>
                  {body(fc)}
                </div>
              )}
            </div>
          ))}
        </div>}
        {C.colFilters && <button className="sf-fmobile" onClick={() => setDrawer(true)}>
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
          Filtrar{chips.length > 0 && <b>{chips.length}</b>}
        </button>}
        <div className="sf-filters-end">
          <span className="sf-nres" role="status">{list.length} {list.length === 1 ? 'producto' : 'productos'}</span>
          {C.colSort && <select value={sort} onChange={e => setSort(e.target.value)} className="sf-sort" aria-label="Ordenar">{SORTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>}
        </div>
        {chips.length > 0 && <div className="sf-active" aria-label="Filtros aplicados">
          {chips.map(ch => <button key={ch.k} className="sf-achip" onClick={ch.off} aria-label={'Quitar ' + ch.label}>{ch.label}<span aria-hidden="true">×</span></button>)}
          <button className="sf-clear" onClick={clear}>Quitar todo</button>
        </div>}
      </div>
      {drawer && (
        <div className="sf-fdrawer-layer" onClick={() => setDrawer(false)}>
          <div className="sf-fdrawer" role="dialog" aria-modal="true" aria-label="Filtrar y ordenar" ref={drawerRef} tabIndex={-1} onClick={e => e.stopPropagation()}>
            <div className="sf-fdrawer-h"><b>Filtrar y ordenar</b><span className="sf-muted">{list.length} {list.length === 1 ? 'producto' : 'productos'}</span><button onClick={() => setDrawer(false)} aria-label="Cerrar">×</button></div>
            <div className="sf-fdrawer-body">
              <details open className="sf-fsec"><summary>Ordenar por</summary><div className="sf-fopts">{SORTS.map(([k, t]) => <label key={k} className={'sf-fopt radio' + (sort === k ? ' on' : '')}><input type="radio" name="sf-sort" checked={sort === k} onChange={() => setSort(k)} /><i aria-hidden="true" /><span>{t}</span></label>)}</div></details>
              {facets.map(fc => <details key={fc.key} className="sf-fsec" open={nOn(fc) > 0 || fc.key === 'avail'}><summary>{fc.label}{nOn(fc) > 0 && <b>{fc.key === 'price' ? '1' : nOn(fc)}</b>}</summary>{body(fc)}</details>)}
            </div>
            <div className="sf-fdrawer-f"><button className="sf-btn ghost" onClick={clear} disabled={!active}>Quitar todo</button><button className="sf-btn" onClick={() => setDrawer(false)}>Ver {list.length} {list.length === 1 ? 'producto' : 'productos'}</button></div>
          </div>
        </div>
      )}
      {list.length
        ? <>
          {found?.fuzzy && <p className="sf-muted">No hay nada escrito exactamente «{q.trim()}». Esto es lo más parecido:</p>}
          <div className={'sf-grid' + (Number(C.colMobile) === 1 ? ' m1' : '')} data-blk="col:cuadricula" style={{ '--cols': Number(C.colCols) || 4 }}>{list.slice(0, shownN).map(p => <ProductCard key={p.id} p={p} />)}</div>
          {list.length > shownN && <div className="sf-more"><p className="sf-muted">Viste {shownN} de {list.length}</p><button className="sf-btn ghost" onClick={() => setShownN(n => n + PAGE)}>Ver más productos</button></div>}
        </>
        : <NoResults q={q} active={active} filters={chips.length} clear={clear} base={state.products.filter(p => p.status === 'activo' && inStock(p)).slice(0, 4)} />}
    </div>
  );
}

// ¿La sección ya pone el título principal (h1) de la página?
const hasTitle = s => (['hero', 'advent-calendar'].includes(s.type) && s.settings?.title) || (s.type === 'text-block' && s.settings?.big && s.settings?.title);

function PriceFilter({ lo: lo0, hi: hi0, min, max, t1, t2, S, apply }) {
  const [lo, setLo] = useState(lo0), [hi, setHi] = useState(hi0);
  const n = v => (v === '' || !Number.isFinite(+v) ? '' : Math.max(0, +v));
  // «Desde 90.000 hasta 40.000» se entiende al derecho en vez de no mostrar nada.
  const go = (a = lo, b = hi) => { let x = n(a), y = n(b); if (x !== '' && y !== '' && x > y) [x, y] = [y, x]; apply(String(x), String(y)); };
  return (
    <div className="sf-fprice">
      <p className="sf-muted sm">El precio más alto es {money(max, S)}</p>
      <div className="sf-price-in">
        <label><span>Desde</span><input inputMode="numeric" type="number" min="0" value={lo} placeholder={String(min)} onChange={e => setLo(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} aria-label="Precio desde" /></label>
        <label><span>Hasta</span><input inputMode="numeric" type="number" min="0" value={hi} placeholder={String(max)} onChange={e => setHi(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} aria-label="Precio hasta" /></label>
      </div>
      {t1 > 0 && t2 > t1 && <div className="sf-price-quick">
        <button onClick={() => go('', t1)}>Hasta {money(t1, S)}</button>
        <button onClick={() => go(t1, t2)}>{money(t1, S)} – {money(t2, S)}</button>
        <button onClick={() => go(t2, '')}>Más de {money(t2, S)}</button>
      </div>}
      <button className="sf-btn sf-price-go" onClick={() => go()}>Aplicar</button>
    </div>
  );
}

function NoResults({ q, active, filters, clear, base }) {
  return (
    <>
      <div className="sf-empty"><b>{q.trim() ? `No encontramos «${q.trim()}»${filters ? ' con esos filtros' : ''}.` : filters ? 'No encontramos productos con esos filtros.' : 'Todavía no hay productos aquí.'}</b>
        <p className="sf-muted">{q.trim() ? 'Prueba con otra palabra o cuéntanos qué buscas.' : filters ? 'Prueba quitando alguno.' : 'Vuelve pronto.'}</p>
        <div className="sf-row" style={{ justifyContent: 'center' }}>{active && <button className="sf-btn" onClick={clear}>{filters ? 'Quitar filtros' : 'Ver todo'}</button>}<a className="sf-btn ghost" href="#/tienda/p/contacto">Preguntar por un producto</a></div></div>
      {base.length > 0 && <><h2 className="sf-h2 sf-related-h">Mientras tanto, mira esto</h2><div className="sf-grid" style={{ '--cols': 4 }}>{base.map(p => <ProductCard key={p.id} p={p} />)}</div></>}
    </>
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

// Lo que ya no se puede comprar como está en el carrito (se agotó o quedan menos).
const cartProblems = lines => Object.fromEntries(lines.map(l => [l.key, l.p.status && l.p.status !== 'activo' ? 'Este producto ya no está disponible.' : stockOf(l.p) <= 0 ? 'Se agotó.' : l.qty > stockOf(l.p) ? `Solo ${stockOf(l.p) === 1 ? 'queda 1' : `quedan ${stockOf(l.p)}`}.` : '']).filter(([, v]) => v));
const fixCart = (cart, lines) => cart.map(i => { const l = lines.find(x => x.key === lineKey(i.productId, i.variantId)); return !l || (l.p.status && l.p.status !== 'activo') ? { ...i, qty: 0 } : { ...i, qty: Math.min(i.qty, stockOf(l.p)) }; }).filter(i => i.qty > 0);
function CartDrawer({ lines, setCart, close }) {
  const { state } = useStore();
  const S = state.settings;
  const ref = useDialog(close);
  const [gone, setGone] = useState(null); // último producto quitado, para poder deshacer
  const remove = l => { setGone({ productId: l.productId, variantId: l.variantId, qty: l.qty, title: l.p.title }); setQty(l.key, 0); };
  const problems = cartProblems(lines);
  const setQty = (k, q) => setCart(c => q <= 0 ? c.filter(i => lineKey(i.productId, i.variantId) !== k) : c.map(i => lineKey(i.productId, i.variantId) === k ? { ...i, qty: q } : i));
  const pr = priceCart(state, lines, {});
  const after = pr.subtotal - pr.discount;
  const free = S.shipping?.freeFrom;
  return (
    <>
      <div className="sf-drawer-bg" onClick={close} />
      <aside className="sf-drawer" role="dialog" aria-modal="true" aria-label="Tu carrito" ref={ref} tabIndex={-1}>
        <header><b>Tu carrito{lines.length > 0 && <span className="sf-muted"> · {lines.reduce((s, l) => s + l.qty, 0)}</span>}</b><button onClick={close} aria-label="Cerrar" data-autofocus>×</button></header>
        {gone && <div className="sf-undo" role="status">Quitaste «{gone.title}». <button className="sf-linkbtn" onClick={() => { const { title, ...it } = gone; setCart(c => [...c, it]); setGone(null); }}>Deshacer</button></div>}
        {pr.tierInfo.map(t => (
          <div key={t.discount.id} className="sf-cart-tier">
            <div>{t.tier ? <>🎉 <b>{t.tier.pct}% de descuento</b> en {t.units} {t.units === 1 ? 'producto' : 'productos'} de la promo.</> : null} {t.next ? <>Agrega <b>{t.missing}</b> más y sube a <b>{t.next.pct}%</b>.</> : <b>¡Tienes el máximo descuento!</b>}</div>
            <div className="sf-progress"><i style={{ width: `${Math.min(100, (t.units / t.discount.tiers[t.discount.tiers.length - 1].qty) * 100)}%` }} /></div>
          </div>
        ))}
        {(pr.autos || []).filter(x => x.amount > 0).map(x => <div key={x.id} className="sf-cart-tier">🎉 <b>{x.title}</b>: ahorras {money(x.amount, S)}.</div>)}
        {pr.autoHint && <div className="sf-cart-tier">Agrega <b>{pr.autoHint.missing}</b> más y activa <b>{pr.autoHint.discount.title}</b>.</div>}
        {free && lines.length > 0 && <div className="sf-cart-ship">{after >= free ? '🚚 Tienes envío gratis' : `Te faltan ${money(free - after, S)} para envío gratis`}<div className="sf-progress"><i style={{ width: `${Math.min(100, (after / free) * 100)}%` }} /></div></div>}
        {free && lines.length > 0 && after < free && <FreeShipFiller lines={lines} missing={free - after} />}
        <div className="sf-drawer-items">
          {!lines.length && <div className="center" style={{ padding: '40px 0' }}><p className="sf-muted">Tu carrito está vacío.</p><a className="sf-btn" href="#/tienda/coleccion/todo" onClick={close}>Ver productos</a></div>}
          {lines.map(l => {
            const off = pr.tierLines[l.key] || 0;
            return (
              <div key={l.key} className="sf-line">
                <a href={'#/tienda/producto/' + l.p.slug} onClick={close} tabIndex={-1} aria-hidden="true"><img src={sized(l.p.image, 160)} alt="" /></a>
                <div><a href={'#/tienda/producto/' + l.p.slug} onClick={close} className="sf-line-t">{l.p.baseTitle || l.p.title}</a>{l.p.baseTitle && <small className="sf-muted sf-line-v">{l.p.title.slice(l.p.baseTitle.length + 3)}</small>}
                  <div className="sf-line-q"><div className="sf-qty"><button onClick={() => (l.qty > 1 ? setQty(l.key, l.qty - 1) : remove(l))} aria-label={'Quitar uno de ' + l.p.title}>−</button><span>{l.qty}</span><button onClick={() => setQty(l.key, Math.min(stockOf(l.p), l.qty + 1))} disabled={l.qty >= stockOf(l.p)} aria-label={'Agregar uno de ' + l.p.title}>+</button></div><button className="sf-linkbtn" onClick={() => remove(l)} aria-label={'Quitar ' + l.p.title}>Quitar</button></div>
                  {problems[l.key] && <p className="sf-err sf-small" style={{ margin: '6px 0 0' }}>{problems[l.key]}</p>}</div>
                <div className="r"><b>{money(l.p.price * l.qty - off, S)}</b>{off > 0 && <div><s className="sf-muted" style={{ fontSize: 12 }}>{money(l.p.price * l.qty, S)}</s></div>}</div>
              </div>
            );
          })}
        </div>
        <Upsell lines={lines} />
        {lines.length > 0 && <LoyaltyCard email={knownEmail()} compact />}
        <footer>
          {pr.discount > 0 && <div className="sf-sumrow"><span>Ahorras</span><b style={{ color: 'var(--sf-primary)' }}>−{money(pr.discount, S)}</b></div>}
          <div className="sf-sumrow"><span>Subtotal</span><b>{money(after, S)}</b></div>
          {minOrderMissing(state, after) > 0 && lines.length > 0 && <div className="sf-min-order">El pedido mínimo es {money(after + minOrderMissing(state, after), S)}. Te faltan {money(minOrderMissing(state, after), S)}.</div>}
          {Object.keys(problems).length > 0 && <button className="sf-btn ghost" onClick={() => setCart(c => fixCart(c, lines))}>Ajustar a lo disponible</button>}
          {lines.length && !minOrderMissing(state, after) && !Object.keys(problems).length ? <a className="sf-btn" href="#/tienda/checkout" onClick={close}>Finalizar compra</a> : <button className="sf-btn" disabled>Finalizar compra</button>}
          <button className="sf-linkbtn" onClick={close}>Seguir comprando</button>
        </footer>
      </aside>
    </>
  );
}

// Versión de los textos legales aceptados (cambia cuando se reescriben los términos).
export const TERMS_VERSION = '2026-12-14';

const PAY_LABEL = { wompi: WOMPI_LABEL, contraentrega: 'Pago contra entrega', transferencia: 'Transferencia bancaria', whatsapp: 'Acordar por WhatsApp' };

const fmtDay = d => d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });
const hoursOf = (S, state, lines) => lines.reduce((s, l) => s + itemHours(S, l.p0 || state.products.find(x => x.id === l.productId), l.variantId) * l.qty, 0);
const DRAFT = 'nx-checkout', ME = 'nx-mis-datos';
// Correo que la persona ya escribió en esta tienda (para su tarjeta de sellos en el carrito).
function knownEmail() { for (const [s, k] of [[() => sessionStorage, DRAFT], [() => localStorage, ME]]) { try { const v = JSON.parse(s().getItem(mineKey(k))); if (v?.email) return v.email; } catch { /* */ } } try { return localStorage.getItem(mineKey('nx-sellos-correo')) || ''; } catch { return ''; } }
const KEEP = ['name', 'email', 'phone', 'department', 'city', 'address', 'method', 'notes', 'remember'];
const pickKeys = (o, ks) => Object.fromEntries(ks.filter(k => o?.[k] !== undefined && o[k] !== '').map(k => [k, o[k]]));
function Checkout({ lines, setCart, onDone }) {
  const { state, mutate, server } = useStore();
  const pub = server.mode === 'public';
  const S = state.settings;
  const ck = S.checkout || {};
  const [busy, setBusy] = useState(false); const [sendErr, setSendErr] = useState('');
  // Si ganó un código en un juego, ya viene puesto.
  const won = (() => { try { return sessionStorage.getItem('nx-code') || ''; } catch { return ''; } })();
  const [saved0] = useState(() => { for (const [s, k] of [[() => sessionStorage, DRAFT], [() => localStorage, ME]]) { try { const v = JSON.parse(s().getItem(mineKey(k))); if (v) return v; } catch { /* */ } } return {}; });
  const [f, setF] = useState({ name: '', email: '', phone: '', docType: 'CC', docNumber: '', birthday: '', mktWa: false, mktEmail: false, terms: false, department: savedDept(), city: '', address: '', method: 'envio', code: '', pay: pub && wompiOn(S) ? 'wompi' : 'contraentrega', notes: '', remember: !!saved0.remember, ...pickKeys(saved0, KEEP) });
  // Con la cuenta abierta, el correo y el nombre ya vienen llenos (así el pedido queda en «Mi cuenta»).
  useEffect(() => { const b = buyerSession(); if (b?.email && !b.recovery) setF(x => (x.email ? x : { ...x, email: b.email, name: x.name || b.name || '' })); }, []);
  // Borra lo que guardó la versión anterior, que no separaba por tienda.
  useEffect(() => { try { sessionStorage.removeItem(DRAFT); localStorage.removeItem(ME); } catch { /* */ } }, []);
  const [touched, setTouched] = useState({});
  const blur = k => () => setTouched(t => ({ ...t, [k]: true }));
  // Si recarga o vuelve atrás no pierde lo escrito (dura lo que la pestaña). «Recordar» lo guarda en el equipo, sin documento.
  useEffect(() => { try { sessionStorage.setItem(mineKey(DRAFT), JSON.stringify(pickKeys(f, KEEP))); } catch { /* */ } }, [f]);
  const keepData = () => { try { sessionStorage.removeItem(mineKey(DRAFT)); if (f.remember) localStorage.setItem(mineKey(ME), JSON.stringify({ ...pickKeys(f, KEEP), notes: undefined, remember: true })); else localStorage.removeItem(mineKey(ME)); } catch { /* */ } };
  const phoneErr = phoneError(f.phone);
  const hint = mailHint(f.email);
  const problems = cartProblems(lines);
  const needDept = f.method === 'envio' && !f.department;
  const docMode = ck.document || 'no';
  const docErr = docMode !== 'no' && (f.docNumber || docMode === 'obligatorio') ? checkDoc(f.docType, f.docNumber) : '';
  const extra = () => ({ docType: f.docNumber ? f.docType : undefined, docNumber: f.docNumber ? cleanDoc(f.docType, f.docNumber) : undefined, birthday: f.birthday || undefined, department: f.department, address: f.address, marketing: f.mktEmail, whatsappOk: f.mktWa });
  const [code, setCode] = useState(won);
  const started = useRef(false);
  const pr0 = priceCart(state, lines, { code, department: f.department, method: f.method, pay: f.pay });
  // Tienda real: el total lo confirma el servidor (los códigos no son públicos y es lo que se cobrará).
  const [sq, setSq] = useState(null);
  const itemsKey = JSON.stringify(lines.map(l => [l.p.id, l.p.variantId || null, l.qty]));
  // Cada cotización lleva su llave (carrito + código + departamento + entrega + pago): solo se usa la que
  // corresponde a lo que se ve ahora, y mientras llega el botón dice «Calculando el total…».
  const [quoteErr, setQuoteErr] = useState('');
  const quoteKey = JSON.stringify([itemsKey, code.toUpperCase(), f.department, f.method, f.pay]);
  useEffect(() => {
    if (!pub || !lines.length) return;
    let off = false; setQuoteErr('');
    const t = setTimeout(() => rpc('quote_cart', { p_slug: publicSlug(), p_items: lines.map(l => ({ productId: l.p.id, variantId: l.p.variantId || null, qty: l.qty })), p_opts: { code, department: f.department, method: f.method, pay: f.pay } })
      .then(r => { if (!off) setSq({ key: quoteKey, data: r }); })
      .catch(e => { if (!off) { setSq(null); setQuoteErr(e.message || 'No pudimos calcular el total.'); } }), code ? 0 : 250);
    return () => { off = true; clearTimeout(t); };
  }, [pub, quoteKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = pub && sq?.key === quoteKey ? sq.data : null;
  const quoting = pub && lines.length > 0 && !fresh;
  // Con servidor, todo lo que se muestra sale de su cotización (si el servidor aún no calcula recargo o envío
  // automático, no se muestran: lo que se ve es lo que se cobra).
  const pr = fresh ? { ...pr0, ...fresh, codFee: Number(fresh.codFee) || 0, autoShip: fresh.autoShip || null, autos: fresh.autos || [], codeErrors: fresh.codeErrors || {}, codes: (fresh.codes || []).map(c => ({ code: c })), code: fresh.codes?.[0] ? { code: fresh.codes[0] } : null } : pr0;
  // Varios códigos a la vez (como Shopify: hasta 5 de descuento + 1 de envío). `code` guarda la lista separada por comas.
  const codeArr = code ? code.split(',').filter(Boolean) : [];
  const addCode = c => { const k = String(c || '').trim().toUpperCase(); if (!k) return; setCode(cur => { const a = cur ? cur.split(',').filter(Boolean) : []; return a.includes(k) ? cur : [...a, k].join(','); }); setF(x => ({ ...x, code: '' })); };
  const applyCode = () => addCode(f.code);
  const removeCode = k => { setCode(cur => (k ? (cur || '').split(',').filter(x => x && x !== k).join(',') : '')); setF(x => ({ ...x, code: '' })); try { sessionStorage.removeItem('nx-code'); } catch { /* */ } };
  const codeAmount = k => (pr0.applied || []).find(a => a.code && a.code.toUpperCase() === k)?.amount || 0;
  const set = k => e => setF({ ...f, [k]: e.target.value });
  // Wompi solo en la tienda publicada (el servidor firma el pago y recibe la confirmación).
  const online = pub && wompiOn(S);
  const payOptions = [...(online ? [{ id: 'wompi', ok: true }] : []), { id: 'contraentrega', ok: pr.cod.ok, why: pr.cod.why }, { id: 'transferencia', ok: true }];
  const pay = payOptions.find(o => o.id === f.pay)?.ok ? f.pay : online ? 'wompi' : 'transferencia';
  const [gift, setGift] = useState({ on: false, text: '' });
  const fullNotes = [f.notes, giftNote(gift)].filter(Boolean).join('\n').slice(0, 500);
  const minMissing = minOrderMissing(state, pr.subtotal - pr.discount);

  // Cuando ya dejó correo Y celular (o solo correo si el celular es opcional), el CRM lo conoce:
  // si no termina, entra al flujo de carrito abandonado. Se espera a tener ambos datos para no
  // crear dos contactos de la misma persona (uno con correo y otro con celular).
  const emailOk = /^\S+@\S+\.\S+$/.test(f.email);
  const phoneOk = f.phone.replace(/\D/g, '').length >= 10;
  // Los datos que se rellenan solos no se envían hasta que el cliente toque el formulario.
  const moved = Object.keys(touched).length > 0 || ['name', 'email', 'phone'].some(k => f[k] !== (saved0[k] || ''));
  const ready = moved && emailOk && (phoneOk || !ck.requirePhone);
  useEffect(() => {
    if (started.current || !ready) return;
    const t = setTimeout(() => {
      if (started.current) return;
      started.current = true;
      const info = { name: f.name, email: f.email, phone: f.phone, city: f.city, productos: lines.map(l => l.p.title).join(', '), total: pr.total, producto: lines[0]?.p.title, enlace: cartLink(lines) };
      if (pub) { rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'checkout', p_data: info }).catch(() => {}); return; }
      mutate(st => {
        const c = ensureContact(st, { name: f.name, email: f.email, phone: f.phone, city: f.city, source: 'Checkout', lead: false });
        log(st, 'checkout_iniciado', c.id, { productos: info.productos, total: info.total });
        log(st, 'carrito_abandonado', c.id, { producto: info.producto, enlace: info.enlace });
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [ready, f.email, f.phone]);

  const submit = e => {
    e.preventDefault();
    if (!lines.length) return;
    if (quoting) { setSendErr(quoteErr ? 'No pudimos confirmar el total. Revisa tu conexión e intenta de nuevo.' : 'Estamos calculando el total, intenta en un segundo.'); return; }
    const badCode = codeArr.find(k => pr.codeErrors?.[k]);
    if (badCode) { setSendErr(`El código ${badCode} no se puede usar: ${pr.codeErrors[badCode]}. Quítalo o cambia el código.`); return; }
    if (f.code.trim()) { setSendErr('Escribiste un código y no lo aplicaste. Oprime «Aplicar» o bórralo.'); return; }
    if (Object.keys(problems).length) { setSendErr('Hay productos sin unidades suficientes. Ajusta el carrito para continuar.'); return; }
    if (needDept) { setSendErr('Elige el departamento de entrega.'); document.querySelector('.sf-dept')?.focus(); return; }
    if (phoneErr) { setTouched(t => ({ ...t, phone: true })); setSendErr(phoneErr); document.querySelector('.sf-form input[type=tel]')?.focus(); return; }
    if (docErr) { setSendErr('Documento: ' + docErr); document.querySelector('.sf-doc input')?.focus(); return; }
    if (!f.terms) { setSendErr('Para comprar debes aceptar los términos y la política de datos.'); return; }
    if (minMissing > 0) { setSendErr(`El pedido mínimo de la tienda es ${money(pr.subtotal - pr.discount + minMissing, S)}. Te faltan ${money(minMissing, S)}.`); return; }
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
    try { sessionStorage.setItem('nx-last-order', JSON.stringify({ number, token, paymentMethod: viaWa ? 'whatsapp' : pay })); } catch { /* */ }
    mutate(st => {
      const c = ensureContact(st, { name: f.name, email: f.email, phone: f.phone, city: f.city, ...extra(), source: utm ? `Anuncio ${utm.source}` : 'Tienda online', lead: false });
      createOrder(st, {
        contactId: c.id, items: lines.map(l => ({ productId: l.p.id, variantId: l.p.variantId, qty: l.qty })), department: f.department, city: f.city, address: f.address, method: f.method,
        paymentMethod: viaWa ? 'whatsapp' : pay, channel: viaWa ? 'WhatsApp' : 'Tienda online', code: (pr.codes || []).map(c => c.code).join(',') || undefined, codes: (pr.codes || []).map(c => c.code), notes: fullNotes, utm, token,
        consent: { terms: true, termsVersion: TERMS_VERSION, marketingWa: f.mktWa, marketingEmail: f.mktEmail, at: new Date().toISOString() },
      });
    });
    keepData(); saveDept(f.department);
    try { localStorage.setItem(mineKey('nx-sellos-correo'), f.email.trim()); } catch { /* */ }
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
        p_customer: { name: f.name, email: f.email, phone: f.phone, department: f.department, city: f.city, address: f.address, ...extra() },
        p_opts: { code: code || null, method: f.method, pay: viaWa ? 'whatsapp' : pay, notes: fullNotes, utm, terms: f.terms, termsVersion: TERMS_VERSION },
      });
      if (w) {
        const msg = [`Hola ${S.storeName}, hice el pedido #${r.number}:`, ...lines.map(l => `• ${l.qty} × ${l.p.title}`), `Total: ${money(r.total, S)}`, `A nombre de ${f.name}, ${f.address}, ${f.city} (${f.department}).`, f.notes ? `Nota: ${f.notes}` : ''].filter(Boolean).join('\n');
        w.opener = null; w.location.href = `https://wa.me/${(ck.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
      }
      track('purchase', { number: r.number, value: r.total, shipping: r.shipping, ids: lines.map(l => l.p.id) });
      try { sessionStorage.setItem('nx-last-order', JSON.stringify({ number: r.number, token: r.token, total: r.total, items: lines.map(l => ({ title: l.p.title, qty: l.qty, price: l.p.price, image: l.p.image, tierOff: pr.tierLines[l.key] || 0 })), paymentMethod: viaWa ? 'whatsapp' : pay })); rememberOrder(r.number, r.token); sessionStorage.removeItem('nx-code'); } catch { /* */ }
      keepData(); saveDept(f.department);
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
    <form className="sf-checkout" onSubmit={submit}>
      <div className="sf-form">
        <h1 className="sf-h2">Finalizar compra</h1>
        <details className="sf-sum-m"><summary><span>Ver tu pedido ({lines.reduce((s, l) => s + l.qty, 0)})</span><b>{needDept ? money(pr.subtotal - pr.discount, S) : money(pr.total, S)}</b></summary>{lines.map(l => <div key={l.key} className="sf-line"><img src={sized(l.p.image, 160)} alt="" /><div style={{ fontSize: 14 }}>{l.p.title} × {l.qty}</div><b>{money(l.p.price * l.qty - (pr.tierLines[l.key] || 0), S)}</b></div>)}</details>
        {Object.keys(problems).length > 0 && <div className="sf-min-order" role="alert">{lines.filter(l => problems[l.key]).map(l => <div key={l.key}><b>{l.p.title}</b>: {problems[l.key]}</div>)}<button type="button" className="sf-btn sm" onClick={() => setCart(c => fixCart(c, lines))}>Ajustar mi pedido a lo disponible</button></div>}
        <h2 className="sf-h3">Contacto</h2>
        <input required placeholder="Nombre completo" aria-label="Nombre completo" minLength={2} maxLength={80} value={f.name} onChange={set('name')} autoComplete="name" />
        <input required type="email" placeholder="Correo" value={f.email} onChange={set('email')} autoComplete="email" inputMode="email" aria-label="Correo" />
        {hint && <p className="sf-hint">¿Quisiste decir <button type="button" className="sf-linkbtn" onClick={() => setF({ ...f, email: hint })}>{hint}</button>?</p>}
        <input required={!!ck.requirePhone} type="tel" placeholder={'Celular / WhatsApp' + (ck.requirePhone ? '' : ' (opcional)')} value={f.phone} onChange={set('phone')} onBlur={blur('phone')} autoComplete="tel" inputMode="tel" aria-label="Celular o WhatsApp" aria-invalid={!!(touched.phone && phoneErr)} />
        {touched.phone && phoneErr && <small className="sf-field-err" role="alert">{phoneErr}</small>}
        {docMode !== 'no' && <div className="sf-doc">
          <select value={f.docType} onChange={set('docType')} aria-label="Tipo de documento">{DOC_TYPES.map(d => <option key={d.id} value={d.id}>{d.id}</option>)}</select>
          <input required={docMode === 'obligatorio'} inputMode={f.docType === 'PP' ? 'text' : 'numeric'} placeholder={'Número de documento' + (docMode === 'opcional' ? ' (opcional)' : '')} value={f.docNumber} onChange={set('docNumber')} aria-label="Número de documento" aria-invalid={!!docErr && !!f.docNumber} />
        </div>}
        {docErr && f.docNumber && <small className="sf-field-err">{docErr}</small>}
        {ck.birthday && <label className="sf-bday"><span>Cumpleaños (opcional, para un regalo)</span><input type="date" value={f.birthday} onChange={set('birthday')} max={new Date().toISOString().slice(0, 10)} /></label>}
        {ck.consent !== false && <div className="sf-consent">
          <label><input type="checkbox" checked={f.mktWa} onChange={e => setF({ ...f, mktWa: e.target.checked })} />Quiero recibir ofertas por WhatsApp</label>
          <label><input type="checkbox" checked={f.mktEmail} onChange={e => setF({ ...f, mktEmail: e.target.checked })} />Quiero recibir novedades por correo</label>
        </div>}
        <h2 className="sf-h3">Entrega</h2>
        <div className="sf-seg">
          <label className={f.method === 'envio' ? 'on' : ''}><input type="radio" name="m" checked={f.method === 'envio'} onChange={() => setF({ ...f, method: 'envio' })} />Envío a domicilio</label>
          {S.shipping?.pickup?.enabled && <label className={f.method === 'recoger' ? 'on' : ''}><input type="radio" name="m" checked={f.method === 'recoger'} onChange={() => setF({ ...f, method: 'recoger' })} />{S.shipping.pickup.name}</label>}
        </div>
        <select className="sf-dept" required={f.method === 'envio'} aria-label="Departamento" value={f.department} onChange={set('department')}><option value="">Departamento…</option>{DEPARTAMENTOS.map(d => <option key={d}>{d}</option>)}</select>
        <input required={f.method === 'envio'} placeholder={'Ciudad o municipio' + (f.method === 'envio' ? '' : ' (opcional)')} aria-label="Ciudad o municipio" list="sf-ciudades" maxLength={80} value={f.city} onChange={e => { const city = e.target.value; setF({ ...f, city, department: f.department || deptOfCity(city) }); }} autoComplete="address-level2" />
        <datalist id="sf-ciudades">{(f.department ? CIUDADES[f.department] || [] : Object.values(CIUDADES).map(l => l[0])).map(c => <option key={c} value={c} />)}</datalist>
        {f.method === 'envio' && <input required placeholder="Dirección (calle, número, barrio, apto)" aria-label="Dirección" maxLength={200} value={f.address} onChange={set('address')} autoComplete="street-address" />}
        {f.method === 'envio' && f.address.trim().length > 3 && !/\d/.test(f.address) && <p className="sf-hint">¿Le falta el número? Ejemplo: Calle 10 # 43-21, apto 302.</p>}
        <label className="sf-consent"><span><input type="checkbox" checked={f.remember} onChange={e => setF({ ...f, remember: e.target.checked })} /> Recordar mis datos en este equipo para la próxima compra</span></label>
        {needDept ? <p className="sf-muted sf-small">Elige el departamento para ver el costo y la fecha del envío.</p> : <p className="sf-muted sf-small">{pr.ship.label} · {pr.ship.days}{pr.ship.carrier ? ` · con ${pr.ship.carrier.replace(/ \(.*\)$/, '')}` : ''}{pr.ship.free ? ' · envío gratis' : ''}{!state.settings.print3d && Number(S.shipping?.prepDays) > 0 ? ` · por encargo: hasta ${S.shipping.prepDays} días hábiles para tenerlo` : ''}{state.settings.print3d ? ` · sale del taller el ${shipDay(state, Date.now(), hoursOf(S, state, lines)).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'America/Bogota' })}` : ''}{f.method === 'envio' && ` · llega entre el ${(r => fmtDay(r.from) + ' y el ' + fmtDay(r.to))(deliveryRange(state, pr.ship.days, Date.now(), hoursOf(S, state, lines)))}`}</p>}
        <h2 className="sf-h3">Pago</h2>
        {payOptions.map(o => (
          <label key={o.id} className={'sf-pay' + (pay === o.id ? ' on' : '') + (o.ok ? '' : ' off')}>
            <input type="radio" name="pay" disabled={!o.ok} checked={pay === o.id} onChange={() => setF({ ...f, pay: o.id })} />
            <span><b>{PAY_LABEL[o.id]}</b>{o.id === 'contraentrega' && (o.ok ? <small>Pagas al recibir{pr.cod.fee ? ` (recargo de ${money(pr.cod.fee, S)})` : ''}. Te escribimos por WhatsApp para confirmar antes de despachar.</small> : <small>{o.why}</small>)}{o.id === 'wompi' && <small>Pagas ahora en la página segura de Wompi y vuelves aquí. Empezamos a preparar tu pedido apenas se apruebe.</small>}{o.id === 'transferencia' && <small>Te enviamos los datos y confirmamos el pago.</small>}</span>
          </label>
        ))}
        {!online && <label className="sf-pay off"><input type="radio" disabled /><span><b>Tarjeta, PSE, Nequi</b><small>La tienda aún no activa los pagos en línea.</small></span></label>}
        {ck.orderNotes && <textarea placeholder="Notas para el pedido (opcional)" value={f.notes} onChange={set('notes')} rows={2} className="sf-textarea" />}
        <GiftOption value={gift} onChange={setGift} />
        {minMissing > 0 && <div className="sf-min-order">El pedido mínimo es {money(pr.subtotal - pr.discount + minMissing, S)}. Agrega {money(minMissing, S)} más para continuar.</div>}
        {sendErr && <p className="sf-err" role="alert">{sendErr}</p>}
        <label className="sf-consent-req"><input type="checkbox" required checked={f.terms} onChange={e => setF({ ...f, terms: e.target.checked })} /> <span>Leí y acepto los <a href="#/tienda/p/terminos" target="_blank" rel="noreferrer">términos y condiciones</a> y autorizo el tratamiento de mis datos según la <a href="#/tienda/p/privacidad" target="_blank" rel="noreferrer">política de datos</a>. Conozco mi derecho de retracto (<a href="#/tienda/p/envios-y-devoluciones" target="_blank" rel="noreferrer">ver condiciones</a>).</span></label>
        <button className="sf-btn" disabled={busy || quoting}>{busy ? (pay === 'wompi' ? 'Llevándote a Wompi…' : 'Enviando tu pedido…') : quoting ? 'Calculando el total…' : needDept ? 'Confirmar pedido' : `${pay === 'wompi' ? 'Ir a pagar' : 'Confirmar pedido'} · ${money(pr.total, S)}`}</button>
        {ck.whatsappOrder && ck.whatsapp && <button type="submit" data-wa="1" className="sf-btn sf-wa">Pedir por WhatsApp</button>}
        {ck.trustText && <p className="sf-trust">{ck.trustText}</p>}
      </div>
      <div className="sf-box">
        <h2 className="sf-h3" style={{ marginTop: 0 }}>Tu pedido</h2>
        {lines.map(l => <div key={l.key} className="sf-line"><img src={sized(l.p.image, 160)} alt="" /><div style={{ fontSize: 14 }}>{l.p.title} × {l.qty}</div><b>{money(l.p.price * l.qty - (pr.tierLines[l.key] || 0), S)}</b></div>)}
        <LoyaltyCard email={/^\S+@\S+\.\S+$/.test(f.email) ? f.email : ''} onCode={addCode} />
        <div className="sf-row sf-code-row" style={{ margin: '16px 0 4px', flexWrap: 'nowrap' }}><input className="sf-input" placeholder="Código de descuento" aria-label="Código de descuento" value={f.code} onChange={set('code')} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyCode(); } }} autoCapitalize="characters" autoComplete="off" /><button type="button" className="sf-btn ghost" style={{ padding: '8px 14px' }} onClick={applyCode} disabled={!f.code.trim()}>Aplicar</button></div>
        <div aria-live="polite" className="sf-codes">
          {codeArr.map(k => {
            const err = !quoting && pr.codeErrors?.[k]; const ok = !quoting && (pr.codes || []).some(c => c.code?.toUpperCase() === k);
            return <p key={k} className={err ? 'sf-err' : ok ? 'sf-ok' : 'sf-muted sf-small'} style={ok ? { fontSize: 13 } : undefined}>
              {quoting ? `Revisando el código ${k}…` : err ? (err === 'Código no válido' ? `El código ${k} no es válido.` : `${k}: ${err}`) : ok ? `Código ${k} aplicado${codeAmount(k) > 0 ? `: −${money(codeAmount(k), S)}` : ''}` : k}
              {' '}<button type="button" className="sf-linkbtn" onClick={() => removeCode(k)}>Quitar</button></p>;
          })}
          {codeArr.length > 0 && !quoting && pr.codeNote && <p className="sf-muted sf-small">{pr.codeNote}</p>}
        </div>
        <div className="sf-sumrow"><span>Subtotal</span><span>{money(pr.subtotal, S)}</span></div>
        {pr.tierDiscount > 0 && <div className="sf-sumrow"><span>{pr.tierInfo.find(t => t.tier)?.discount.title} ({pr.tierInfo.find(t => t.tier)?.tier.pct}%)</span><span>−{money(pr.tierDiscount, S)}</span></div>}
        {pr.autoDiscount > 0 && (pr.autos || []).filter(a => Number(a.amount) > 0).map(a => <div key={a.id || a.title} className="sf-sumrow"><span>{a.title}</span><span>−{money(Number(a.amount), S)}</span></div>)}
        {pr.codeDiscount > 0 && <div className="sf-sumrow"><span>{(pr.codes || []).length > 1 ? 'Códigos ' : 'Código '}{(pr.codes || []).map(c => c.code).join(' + ')}</span><span>−{money(pr.codeDiscount, S)}</span></div>}
        <div className="sf-sumrow"><span>Envío{!pr.shipping && pr.autoShip?.title ? ` · ${pr.autoShip.title}` : ''}</span><span>{needDept && pr.shipping ? 'Elige el departamento' : pr.shipping ? money(pr.shipping, S) : 'Gratis'}</span></div>
        {pr.codFee > 0 && <div className="sf-sumrow"><span>Recargo por pago contra entrega</span><span>{money(pr.codFee, S)}</span></div>}
        <div className="sf-sumrow" style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}><span>Total</span><span>{money(needDept && pr.shipping ? pr.total - pr.shipping : pr.total, S)}</span></div>
        {(S.billing?.regime || 'no_iva') === 'no_iva' ? <p className="sf-muted" style={{ fontSize: 12 }}>Precio final. No responsables de IVA.</p> : S.taxIncluded && <p className="sf-muted" style={{ fontSize: 12 }}>Incluye IVA ({S.taxRate}%)</p>}
      </div>
    </form>
  );
}

function Thanks({ number }) {
  const { state } = useStore();
  const last = (() => { try { return JSON.parse(sessionStorage.getItem('nx-last-order') || 'null'); } catch { return null; } })();
  const o = state.orders.find(x => String(x.number) === String(number)) || (String(last?.number) === String(number) ? last : null);
  const extra = state.settings.checkout?.thanksText;
  const S = state.settings; const token = o?.token || last?.token;
  const wa = String(S.checkout?.whatsapp || '').replace(/\D/g, '');
  const total = o?.total ?? last?.total;
  // Qué sigue, según cómo paga: la pregunta que más llega por WhatsApp después de comprar.
  const next = { contraentrega: ['Te escribimos por WhatsApp para confirmar tu dirección.', 'Preparamos y despachamos tu pedido.', 'Pagas en efectivo cuando lo recibas.'], transferencia: [S.checkout?.bankInfo ? <>Transfiere <b>{total ? money(total, S) : 'el total'}</b> a: <b>{S.checkout.bankInfo}</b>. Pon #{number} en la referencia.</> : 'Te enviamos los datos de la transferencia por WhatsApp o correo.', 'Confirmamos tu pago.', 'Preparamos y despachamos tu pedido.'], whatsapp: ['Envía el mensaje que se abrió en WhatsApp.', 'Acordamos contigo el pago y la entrega.', 'Despachamos tu pedido.'], wompi: ['Wompi confirma tu pago.', 'Preparamos tu pedido.', 'Te avisamos cuando salga.'] }[o?.paymentMethod] || ['Revisamos tu pedido.', 'Lo preparamos y despachamos.', 'Te avisamos cuando salga.'];
  if (!o) return <div className="center" style={{ padding: '80px 0' }}><h1 className="sf-h2">Pedido #{number}</h1><p className="sf-muted">Para ver el estado escribe tu número de pedido y el correo o celular con el que compraste.</p><a className="sf-btn" href="#/tienda/pedido">Buscar mi pedido</a></div>;
  return (
    <div className="sf-thanks">
      <div className="sf-thanks-ok" aria-hidden="true">✓</div>
      <h1 className="sf-h2">¡Gracias por tu compra!</h1>
      <p className="sf-muted">Tu pedido <b>#{number}</b> fue recibido{total ? <> por <b>{money(total, S)}</b></> : ''}. Guarda este número.{extra ? ' ' + extra : ''}</p>
      <ol className="sf-next">{next.map((t, i) => <li key={i}><i aria-hidden="true">{i + 1}</i><span>{t}</span></li>)}</ol>
      {o.items?.length > 0 && <div className="sf-thanks-items">{o.items.map((it, k) => <div key={k} className="sf-line"><img src={sized(it.image, 160)} alt="" /><div>{it.title} × {it.qty}</div><b>{money(it.price * it.qty - (it.tierOff || 0), S)}</b></div>)}</div>}
      <div className="sf-row" style={{ justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
        {token && <a className="sf-btn" href={`#/tienda/pedido/${number}/${token}`}>Ver el estado de mi pedido</a>}
        {wa && <a className="sf-btn ghost" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hola ${S.storeName}, acabo de hacer el pedido #${number}.`)}`} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>}
        <a className="sf-btn ghost" href="#/tienda">Seguir comprando</a>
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
