import React, { createContext, useContext, useEffect, useState } from 'react';
import { FormBody } from '../storefront/FormView.jsx';
import { Quote3D } from '../storefront/Quote3D.jsx';
import { useStore, money } from '../store.jsx';
import { CodeFrame, scanCode } from '../community/code.jsx';
import { productTier, liveTierDiscounts, priceRange, totalStock, hasVariants } from '../commerce/pricing.js';
import { GamePlayer } from '../games/GameHost.jsx';
import { inCollection } from '../commerce/collections.js';
import { Stars, FavHeart, FavLink, SmartBadge } from '../storefront/StoreApps.jsx';
import { MORE_SECTIONS } from './more.jsx';
import { PRESTIGE_SECTIONS } from './prestige.jsx';
import { SCENT_SECTIONS } from './scent.jsx';
import { safeLink } from '../blog.js';
import { RECORRIDO_SECTIONS } from './recorrido.jsx';
import { DESPIECE_SECTIONS } from './despiece.jsx';

// ---------- Contextos ----------
// EditCtx: si estamos en el editor, permite editar textos directamente sobre la vista previa.
import { colorOptionName, hasColorMedia, imagesForColor, swatchImage, sized, srcSet } from '../commerce/colorMedia.js';
export const EditCtx = createContext({ editing: false, onEdit: () => {} });
// ShopCtx: carrito de la tienda. En el editor es una versión simulada.
export const ShopCtx = createContext({ add: () => {}, count: 0, open: () => {} });

import { activeOffer } from '../commerce/metafields.js';
import { labelsOf } from '../theme/themes.js';
import { subscribe } from '../storefront/tools.js';
const SecCtx = createContext(null);
export const useSectionId = () => useContext(SecCtx)?.id;

// Como en Shopify: textos y botones se pueden esconder (s._off) y cada bloque de una lista (item.hidden / item._off).
export const canHide = f => !f.key?.startsWith('_') && (!f.type || f.type === 'text' || f.type === 'textarea');
function visibleSettings(def, s) {
  const off = new Set(s._off || []);
  const out = { ...s }, map = {};
  for (const k of off) out[k] = '';
  for (const f of def.fields || []) if (f.type === 'items' && Array.isArray(s[f.key])) {
    const idx = [], list = [];
    s[f.key].forEach((it, i) => {
      if (it?.hidden) return;
      const c = { ...it };
      for (const k of it?._off || []) { c[k] = ''; off.add(`${f.key}.${list.length}.${k}`); }
      idx.push(i); list.push(c);
    });
    out[f.key] = list; map[f.key] = idx;
  }
  return { out, off, map };
}

// Texto editable en línea: <T k="title" as="h2" /> o con path para listas.
export function T({ k, path, as: Tag = 'span', className, placeholder, ...rest }) {
  const { editing, onEdit } = useContext(EditCtx);
  const sec = useContext(SecCtx);
  const p = path || [k];
  let val = sec.settings;
  for (const part of p) val = val?.[part];
  if (sec.off?.has(p.join('.'))) return null;
  // Los bloques ocultos no se pasan al dibujo: el índice visible se traduce al real al editar.
  const real = p.length > 1 && sec.map?.[p[0]] ? [p[0], sec.map[p[0]][Number(p[1])], ...p.slice(2)] : p;
  if (!editing) return val ? <Tag className={className} {...rest}>{val}</Tag> : null;
  return (
    <Tag
      className={(className || '') + ' sf-editable'}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder || 'Escribe aquí…'}
      onBlur={e => { const v = e.currentTarget.innerText; if (v !== val) onEdit(sec.id, real, v); }}
      onKeyDown={e => { if (e.key === 'Enter' && !['P', 'DIV'].includes(e.currentTarget.tagName)) { e.preventDefault(); e.currentTarget.blur(); } }}
      {...rest}
    >{val || ''}</Tag>
  );
}

export function Btn({ k, linkKey, variant }) {
  const sec = useContext(SecCtx);
  const { editing } = useContext(EditCtx);
  if (sec.off?.has(k) || (!sec.settings[k] && !editing)) return null;
  return <a className={'sf-btn ' + (variant || '')} href={safeLink(sec.settings[linkKey])}><T k={k} placeholder="Botón" /></a>;
}

export function Img({ src, alt, className, widths, sizes }) {
  if (!src) return <div className={'sf-img-ph ' + (className || '')}>Imagen</div>;
  return <img className={className} src={src} srcSet={widths && srcSet(src, widths)} sizes={widths && sizes} alt={alt || ''} loading="lazy" decoding="async" />;
}

// ---------- Secciones ----------
function Announcement({ s }) {
  const { state } = useStore();
  const { editing } = useContext(EditCtx);
  const shop = useContext(ShopCtx);
  const free = state.settings.shipping?.freeFrom;
  const sub = (shop.lines || []).reduce((a, l) => a + l.p.price * l.qty, 0);
  // Cuando el carrito ya califica para envío gratis, la barra lo celebra (como en Devier).
  if (!editing && s.dynamic !== false && free && sub >= free) return <div className="sf-announce on"><span>{s.freeText || '¡Felicidades! Tu pedido califica para envío gratis 🚚'}</span></div>;
  if (!editing && s.dynamic !== false && free && sub > 0) return <div className="sf-announce"><span>Te faltan {money(free - sub, state.settings)} para el envío gratis</span></div>;
  return <div className="sf-announce"><T k="text" /></div>;
}

function Header({ s }) {
  const { state } = useStore();
  const shop = useContext(ShopCtx);
  const menu = state.menus[0]?.items || [];
  const [open, setOpen] = useState(false);
  const logoImg = s.logoImage || state.settings.logoImage;
  // Estilo Prestige: logo a la izquierda, menú al centro con submenús al pasar el mouse, íconos a la derecha;
  // en el celular, menú ☰ a la izquierda, logo al centro y buscar + bolsa a la derecha.
  if (s.layout === 'prestige') {
    const ic = d => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">{d}</svg>;
    return (
      <header className={'sf-header pz-header' + (s.sticky ? ' sticky' : '')}>
        <div className="pz-header-in">
          <button className="pz-burger" onClick={() => setOpen(true)} aria-label="Abrir menú">{ic(<path d="M3 6h18M3 12h18M3 18h18" />)}</button>
          <a href="#/tienda" className="pz-logo">{logoImg ? <img src={logoImg} alt={state.settings.storeName} style={{ '--pz-logo-w': (s.logoWidth || 125) + 'px' }} /> : <T k="logo" />}</a>
          <nav className="pz-nav">{menu.map((m, i) => (
            <div key={i} className={'pz-nav-it' + (m.children?.length ? ' has' : '')}>
              <a href={safeLink(m.link, '#/tienda')}>{m.label}</a>
              {m.children?.length > 0 && <div className="pz-drop">{m.children.map((c, j) => <a key={j} href={safeLink(c.link, '#/tienda')}>{c.label}</a>)}</div>}
            </div>
          ))}</nav>
          <div className="pz-icons-r">
            <FavLink />
            <a className="pz-hide-m" href="#/tienda/cuenta" aria-label="Mi cuenta">{ic(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>)}</a>
            <a href="#/tienda/buscar" aria-label="Buscar">{ic(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>)}</a>
            <button onClick={shop.open} aria-label={'Cesta, ' + shop.count + ' productos'} className="pz-bag">{ic(<><path d="M5 8h14l-1 13H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>)}{shop.count > 0 && <b>{shop.count}</b>}</button>
          </div>
        </div>
        {open && <div className="pz-drawer" role="dialog" aria-label="Menú" onClick={e => e.target === e.currentTarget && setOpen(false)}>
          <div className="pz-drawer-in">
            <button className="pz-x" onClick={() => setOpen(false)} aria-label="Cerrar menú">×</button>
            {menu.map((m, i) => m.children?.length ? <details key={i}><summary>{m.label}</summary>{[{ label: 'Ver todo', link: m.link }, ...m.children].map((c, j) => <a key={j} href={safeLink(c.link, '#/tienda')} onClick={() => setOpen(false)}>{c.label}</a>)}</details> : <a key={i} className="pz-drawer-top" href={safeLink(m.link, '#/tienda')} onClick={() => setOpen(false)}>{m.label}</a>)}
            <a className="pz-drawer-top" href="#/tienda/cuenta" onClick={() => setOpen(false)}>Mi cuenta</a>
          </div>
        </div>}
      </header>
    );
  }
  return (
    <header className={'sf-header' + (s.sticky ? ' sticky' : '')}>
      <div className="sf-wrap sf-header-in">
        <button className="sf-burger" onClick={() => setOpen(!open)} aria-label="Menú">☰</button>
        <a href="#/tienda" className="sf-logo">{(s.logoImage || state.settings.logoImage) && <img className="sf-logo-img" src={s.logoImage || state.settings.logoImage} alt="" />}<T k="logo" /></a>
        <nav className={'sf-nav' + (open ? ' open' : '')}>{menu.map((m, i) => <a key={i} href={safeLink(m.link, '#/tienda')}>{m.label}</a>)}</nav>
        <FavLink />
        <a className="sf-acct-btn" href="#/tienda/cuenta" aria-label="Mi cuenta y pedidos" title="Mis pedidos"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" /></svg></a>
        <button className="sf-cart-btn" onClick={shop.open} aria-label={`Carrito, ${shop.count} productos`}><span className="sf-cart-word">Carrito</span><svg className="sf-cart-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0" /></svg> <b>{shop.count}</b></button>
      </div>
    </header>
  );
}

function Hero({ s }) {
  const h = { bajo: '46vh', medio: '62vh', alto: '82vh' }[s.height] || '62vh';
  return (
    <div className={'sf-hero align-' + s.align} style={{ minHeight: `min(${h}, 760px)` }}>
      {s.image && <img className="sf-hero-bg" src={sized(s.image, 1800)} srcSet={srcSet(s.image, [800, 1200, 1800])} sizes="100vw" alt="" fetchpriority="high" />}
      <div className="sf-hero-ov" style={{ opacity: (s.overlay ?? 40) / 100 }} />
      <div className="sf-wrap sf-hero-in">
        <T k="eyebrow" as="p" className="sf-eyebrow" />
        <T k="title" as="h1" className="sf-h1" />
        <T k="subtitle" as="p" className="sf-lead" />
        <div className="sf-row"><Btn k="button" linkKey="link" /><Btn k="button2" linkKey="link2" variant="ghost" /></div>
      </div>
    </div>
  );
}

export function ProductCard({ p }) {
  const { state } = useStore();
  const shop = useContext(ShopCtx);
  // Con descuento escalonado vivo se muestra el precio con el escalón 1 y la meta máxima.
  // No se usa a la vez el precio de comparación: así nunca se ven dos descuentos sumados.
  const tier = productTier(state, p, shop.qtyOf ? shop.qtyOf(p.id) : 0);
  const showCompare = !tier && p.compareAt > p.price;
  const L = labelsOf(state.theme);
  const saleTxt = showCompare && L.sale(p.price, p.compareAt, n => money(n, state.settings));
  const range = priceRange(p);
  const from = range.max > range.min ? 'Desde ' : '';
  const stock = totalStock(p);
  // Colores con la foto de la prenda en miniatura (como Shopify): al tocar uno cambia la foto de la
  // tarjeta y el enlace abre la ficha en ese color. Al pasar el mouse se ve la 2.ª foto del mismo color.
  const cname = hasColorMedia(p) ? colorOptionName(p) : null;
  const colors = cname ? p.options.find(o => o.name === cname).values : [];
  const [color, setColor] = React.useState(null);
  // Tras elegir un color se ve el frente de la prenda: la 2.ª foto (la espalda) no sale hasta que el mouse se va.
  const [picked, setPicked] = React.useState(false);
  const pick = c => { setColor(c); setPicked(true); };
  const shown = cname ? imagesForColor(p, color || colors[0]) : (p.images || []);
  const href = '#/tienda/producto/' + p.slug + (color ? '?color=' + encodeURIComponent(color) : '');
  const colorOut = c => p.variants.filter(v => v.options?.[cname] === c).every(v => v.stock <= 0);
  return (
    <div className={'sf-card' + (stock <= 0 && L.dim ? ' sold-dim' : '') + (picked ? ' no-alt' : '')} onMouseLeave={() => picked && setPicked(false)}>
      <a href={href} className="sf-card-img">
        <Img src={sized(cname ? shown[0]?.src : p.image, 700)} widths={[320, 480, 700]} sizes="(max-width: 760px) 46vw, 300px" alt={p.title} />
        {shown[1]?.src && <img className="sf-card-alt" src={sized(shown[1].src, 700)} alt="" loading="lazy" />}
        {tier && <span className="sf-badge" style={L.saleStyle}>Hasta -{tier.best}%</span>}
        {saleTxt && <span className="sf-badge" style={L.saleStyle}>{saleTxt}</span>}
        {stock <= 0 && <span className="sf-badge out" style={L.soldStyle}>{L.sold}</span>}
        {activeOffer(p) && <span className="sf-offer" style={L.offerStyle}>{activeOffer(p)}</span>}
        <SmartBadge p={p} />
        <FavHeart p={p} />
      </a>
      {state.theme.showVendor && p.vendor && <span className="sf-card-vendor">{p.vendor}</span>}
      <a href={href} className="sf-card-title">{p.title}</a>
      <Stars productId={p.id} small />
      {tier ? (
        <div className="sf-price">{from}{money(tier.price, state.settings)} {tier.tier ? <s>{money(p.price, state.settings)}</s> : p.compareAt > p.price && <s>{money(p.compareAt, state.settings)}</s>}
          <div className="sf-tier-hint">Lleva {tier.discount.tiers[tier.discount.tiers.length - 1].qty}+ y paga {tier.best}% menos</div></div>
      ) : (
        <div className="sf-price">{from}{money(p.price, state.settings)} {showCompare && <s>{money(p.compareAt, state.settings)}</s>}</div>
      )}
      {cname && colors.length > 0 && <div className="sf-card-sw" role="group" aria-label="Colores">{colors.slice(0, 7).map(c => <button key={c} className={(c === (color || colors[0]) ? 'on' : '') + (colorOut(c) ? ' out' : '')} onMouseEnter={() => pick(c)} onClick={() => pick(c)} title={c} aria-label={c}><img src={sized(swatchImage(p, c), 120)} alt="" loading="lazy" /></button>)}{colors.length > 7 && <a href={href}>+{colors.length - 7}</a>}</div>}
      {hasVariants(p) && !cname && <div className="sf-var-hint">{p.options.filter(o => o.values.length).map(o => `${o.values.length} ${o.values.length === 1 ? o.name.toLowerCase() : o.name.toLowerCase().replace(/([aeiouáéíóú])$/, "$1s").replace(/([^aeiouáéíóús])$/, "$1es").replace(/ñoes$/, "ños")}`).join(' · ')}</div>}
      {L.low(stock) && <div className="sf-stock-hint" style={L.lowStyle}>{L.lowText(stock, '¡Quedan {n}!')}</div>}
      {hasVariants(p)
        ? <a className="sf-btn sm" href={'#/tienda/producto/' + p.slug}>{stock <= 0 ? L.sold : 'Elegir opciones'}</a>
        : <button className="sf-btn sm" disabled={stock <= 0} onClick={() => shop.add(p)}>{stock <= 0 ? L.sold : 'Agregar'}</button>}
      {state.theme.quickAdd && shop.add && (hasVariants(p) ? <a className="sf-btn sm ghost sf-quick" href={'#/tienda/producto/' + p.slug}>Elegir opciones</a> : stock > 0 && <button className="sf-btn sm sf-quick" onClick={() => shop.add(p, 1)}>Agregar</button>)}
    </div>
  );
}

function Featured({ s }) {
  const { state } = useStore();
  let list = state.products.filter(p => p.status === 'activo');
  if (s.collection && s.collection !== 'todas') list = list.filter(p => inCollection(state, p, s.collection));
  // Orden propio de la colección (el de Shopify, si se importó de allá).
  const ord = state.collections.find(c => c.id === s.collection)?.order;
  if (ord?.length) list = [...list].sort((a, b) => ((ord.indexOf(a.id) + 1) || 999) - ((ord.indexOf(b.id) + 1) || 999));
  list = list.slice(0, Number(s.count) || 4);
  return (
    <div className="sf-wrap">
      <div className="sf-head"><T k="title" as="h2" className="sf-h2" /><T k="subtitle" as="p" className="sf-muted" /></div>
      <div className={'sf-grid' + (Number(s.mobileColumns) === 1 ? ' m1' : '')} style={{ '--cols': s.columns || 4 }}>
        {list.map(p => <ProductCard key={p.id} p={p} />)}
        {!list.length && <p className="sf-muted">No hay productos activos en esta colección.</p>}
      </div>
      {s.button && <div className="sf-feat-more"><a className="sf-btn" href={safeLink(s.link, s.collection && s.collection !== 'todas' ? '#/tienda/coleccion/' + s.collection : '#/tienda/coleccion/todo')}>{s.button}</a></div>}
    </div>
  );
}

function ImageText({ s }) {
  return (
    <div className={'sf-wrap sf-split' + (s.side === 'derecha' ? ' rev' : '')}>
      <Img src={s.image} className="sf-split-img" />
      <div className="sf-split-txt">
        <T k="title" as="h2" className="sf-h2" />
        <T k="text" as="p" className="sf-lead" />
        <div><Btn k="button" linkKey="link" /></div>
      </div>
    </div>
  );
}

function Features({ s }) {
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2 center" />
      <div className="sf-grid" style={{ '--cols': Math.min(4, s.items?.length || 3) }}>
        {(s.items || []).map((it, i) => (
          <div key={i} className="sf-feature">
            <T path={['items', i, 'icon']} className="sf-feature-ic" />
            <T path={['items', i, 'title']} as="h3" />
            <T path={['items', i, 'text']} as="p" className="sf-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Testimonials({ s }) {
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2 center" />
      <div className="sf-grid" style={{ '--cols': Math.min(3, s.items?.length || 3) }}>
        {(s.items || []).map((it, i) => (
          <figure key={i} className="sf-quote">
            <div className="sf-stars">★★★★★</div>
            <T path={['items', i, 'quote']} as="blockquote" />
            <T path={['items', i, 'author']} as="figcaption" />
          </figure>
        ))}
      </div>
    </div>
  );
}

function Faq({ s }) {
  const [open, setOpen] = useState(0);
  const id = React.useId();
  return (
    <div className="sf-wrap sf-narrow">
      <T k="title" as="h2" className="sf-h2 center" />
      {(s.items || []).map((it, i) => (
        <div key={i} className={'sf-faq' + (open === i ? ' open' : '')}>
          <button aria-expanded={open === i} aria-controls={`${id}-${i}`} onClick={() => setOpen(open === i ? -1 : i)}><T path={['items', i, 'q']} /><span aria-hidden="true">{open === i ? '−' : '+'}</span></button>
          <div id={`${id}-${i}`} hidden={open !== i}><T path={['items', i, 'a']} as="p" className="sf-muted" /></div>
        </div>
      ))}
    </div>
  );
}

// Boletín: el correo entra al CRM con permiso de publicidad (antes decía «¡Gracias!» y lo botaba).
export function NewsForm({ className = 'sf-news', source = 'Boletín', children }) {
  const { mutate, server } = useStore();
  const { editing } = useContext(EditCtx);
  const [st, setSt] = useState('');
  const send = async e => {
    e.preventDefault(); if (editing || st === 'busy') return;
    const fd = new FormData(e.currentTarget);
    if (fd.get('web')) return setSt('ok'); // casilla trampa: solo la llenan los robots
    setSt('busy');
    try { await subscribe({ email: fd.get('email'), source, server, mutate }); setSt('ok'); } catch (x) { setSt(x.message || 'No se pudo enviar. Intenta de nuevo.'); }
  };
  if (st === 'ok') return <p className="sf-ok" role="status">¡Gracias! Quedaste en la lista.</p>;
  return (
    <form className={className} onSubmit={send}>
      <input type="email" name="email" required placeholder="tu@correo.com" aria-label="Correo electrónico" autoComplete="email" />
      <input name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sf-trap" />
      <button className="sf-btn" disabled={st === 'busy'}>{children || 'Suscribirse'}</button>
      <small className="sf-news-note">{st && st !== 'busy' ? <span className="sf-err" role="alert">{st}</span> : <>Al suscribirte aceptas recibir novedades y la <a href="#/tienda/p/privacidad">política de datos</a>.</>}</small>
    </form>
  );
}
function Newsletter() {
  return (
    <div className="sf-wrap sf-narrow center">
      <T k="title" as="h2" className="sf-h2" />
      <T k="text" as="p" className="sf-muted" />
      <NewsForm><T k="button" /></NewsForm>
    </div>
  );
}

// Colecciones con foto (como las tarjetas grandes de las tiendas modernas).
function CollectionTiles({ s }) {
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2" />
      <div className="sf-tiles" style={{ '--cols': Math.min(4, s.items?.length || 3) }}>
        {(s.items || []).map((it, i) => (
          <a key={i} className="sf-tile" href={safeLink(it.link, '#/tienda')}>
            <Img src={it.image} alt={it.title} />
            <span className="sf-tile-label">{it.title}<i>→</i></span>
          </a>
        ))}
      </div>
    </div>
  );
}

function Gallery({ s }) {
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2 center" />
      <div className="sf-grid" style={{ '--cols': Math.min(4, s.items?.length || 3) }}>
        {(s.items || []).map((it, i) => <Img key={i} src={it.image} className="sf-gal" />)}
      </div>
    </div>
  );
}

// La hora que escribe el dueño es hora de Colombia, esté donde esté el visitante.
const coTime = d => new Date(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(d || '') ? d + '-05:00' : /^\d{4}-\d\d-\d\d$/.test(d || '') ? d + 'T23:59:59-05:00' : d || NaN).getTime();
function Countdown({ s }) {
  const { editing } = useContext(EditCtx);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const end = coTime(s.date);
  // Oferta vencida (o sin fecha): en la tienda la sección desaparece en vez de quedarse en 00:00:00.
  const over = !(end > now);
  if (over && !editing) return null;
  const diff = over ? 0 : end - now;
  const parts = [[Math.floor(diff / 864e5), 'días'], [Math.floor(diff / 36e5) % 24, 'horas'], [Math.floor(diff / 6e4) % 60, 'min'], [Math.floor(diff / 1e3) % 60, 'seg']];
  return (
    <div className="sf-wrap center">
      <T k="title" as="h2" className="sf-h2" />
      <T k="text" as="p" className="sf-muted" />
      <div className="sf-count">{parts.map(([v, l]) => <div key={l}><b>{String(v).padStart(2, '0')}</b><span>{l}</span></div>)}</div>
      <Btn k="button" linkKey="link" />
      {over && <p className="sf-muted sm">{Number.isFinite(end) ? 'Esta cuenta ya terminó: los clientes no ven la sección.' : 'Elige la fecha final: sin ella los clientes no ven la sección.'}</p>}
    </div>
  );
}

function Logos({ s }) {
  return (
    <div className="sf-wrap center">
      <T k="title" as="p" className="sf-eyebrow" />
      <div className="sf-logos">{(s.items || []).map((it, i) => <T key={i} path={['items', i, 'text']} className="sf-logo-item" />)}</div>
    </div>
  );
}

// Variables de los textos legales: {{responsable}}, {{correo}}, {{whatsapp}} (Configuración → Políticas).
export function legalVars(S) {
  const L = S.legal || {};
  const wa = String(S.checkout?.whatsapp || '').replace(/\D/g, '');
  const place = [L.address, L.city || (L.address ? 'Medellín' : '')].filter(Boolean).join(', ');
  const parts = [L.name, L.doc && `${L.docType || 'CC'} ${L.doc}`, place && place + ', Colombia', L.email, wa && 'WhatsApp +' + wa];
  return { responsable: L.name ? parts.filter(Boolean).join(' · ') : '', correo: L.email || '', whatsapp: wa ? '+' + wa : '' };
}
// Una línea con una variable vacía no se muestra (nunca «[número]» a la vista del cliente).
export const fillVars = (text, vars) => String(text || '').split('\n')
  .filter(line => [...line.matchAll(/\{\{(\w+)\}\}/g)].every(m => vars[m[1]]))
  .map(line => line.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k])).join('\n').replace(/\n{3,}/g, '\n\n');

function RichText({ s }) {
  const { state } = useStore();
  const { editing } = useContext(EditCtx);
  return (
    <div className={'sf-wrap sf-narrow ' + (s.align === 'centro' ? 'center' : '')}>
      <T k="title" as="h2" className="sf-h2" />
      {editing || !/\{\{\w+\}\}/.test(s.text || '') ? <T k="text" as="p" className="sf-lead sf-rich" /> : <p className="sf-lead sf-rich">{fillVars(s.text, legalVars(state.settings))}</p>}
    </div>
  );
}

// El reproductor de YouTube pesa ~1 MB y deja cookies: se carga solo si el cliente toca «reproducir».
// Proyecto inmobiliario en 3D (modelos de Blender en public/demos, con Three.js): torre con pisos o casa con recorrido.
const DEMOS_3D = { 'Torre de apartamentos': 'torre3d', 'Casa campestre': 'lago3d' };
function Proyecto3D({ s }) {
  const [on, setOn] = useState(false);
  const carpeta = DEMOS_3D[s.demo] || 'torre3d';
  const base = import.meta.env.BASE_URL || '/';
  const alto = Math.max(420, Math.min(900, +s.height || 640));
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2 center" />
      {s.text ? <p className="sf-sub center" style={{ maxWidth: 720, margin: '0 auto 18px' }}>{s.text}</p> : null}
      <div className="sf-3d" style={{ height: alto }}>
        {on ? <iframe src={`${base}demos/${carpeta}/index.html?embed=1`} title={s.title || 'Proyecto en 3D'} allow="fullscreen" loading="lazy" />
          : <button type="button" className="sf-3d-go" onClick={() => setOn(true)} aria-label={'Abrir en 3D: ' + (s.title || 'proyecto')}>
              <img src={`${base}demos/${carpeta}/portada.jpg`} alt="" loading="lazy" style={{ objectPosition: carpeta === 'torre3d' ? 'center 30%' : 'center' }} />
              <span>{s.button || 'Ver en 3D'}</span>
            </button>}
      </div>
    </div>
  );
}

function Video({ s }) {
  const { editing } = useContext(EditCtx);
  const [on, setOn] = useState(false);
  const url = s.url || '';
  const id = url.match(/(?:[?&]v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/)?.[1];
  if (!id && !editing) return null;
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2 center" />
      <div className={'sf-video' + (/shorts\//.test(url) ? ' vert' : '')}>{!id ? <div className="sf-img-ph">Pega un enlace de YouTube en el panel derecho</div>
        : on ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={s.title || 'Video'} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        : <button type="button" className="sf-vplay" onClick={() => setOn(true)} aria-label={'Reproducir: ' + (s.title || 'video')}><img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" /><span aria-hidden="true">▶</span></button>}</div>
    </div>
  );
}

function Cta() {
  return (
    <div className="sf-wrap">
      <div className="sf-cta">
        <div><T k="title" as="h2" className="sf-h2" /><T k="text" as="p" /></div>
        <Btn k="button" linkKey="link" variant="light" />
      </div>
    </div>
  );
}

// «Envíos» → la página o colección que se llame así; «Texto=https://…» → enlace directo.
const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
function footerLink(state, item) {
  const eq = item.indexOf('=');
  if (eq > 0) return [item.slice(0, eq).trim(), safeLink(item.slice(eq + 1), '')];
  const k = plain(item);
  const pg = state.pages.find(p => p.slug && (plain(p.title) === k || p.slug === k || plain(p.title).startsWith(k)));
  if (pg) return [item, pg.slug === 'cotizar' ? '#/tienda/cotizar' : '#/tienda/p/' + pg.slug];
  const col = state.collections.find(c => plain(c.title) === k || plain(c.title).startsWith(k) || c.id === k);
  if (col) return [item, '#/tienda/coleccion/' + col.id];
  if (k === 'mis pedidos' || k === 'rastrear pedido') return [item, '#/tienda/cuenta'];
  if (/^(terminos|condiciones)/.test(k)) return [item, '#/tienda/p/terminos'];
  if (/^(privacidad|politica de (datos|privacidad)|datos personales)/.test(k)) return [item, '#/tienda/p/privacidad'];
  if (/^(envios|devoluciones|cambios|garantia)/.test(k)) return [item, '#/tienda/p/envios-y-devoluciones'];
  if (/^(nosotros|sobre nosotros|quienes somos)/.test(k)) return [item, '#/tienda/p/nosotros'];
  if (/^(contacto|contactanos)/.test(k)) return [item, '#/tienda/p/contacto'];
  if (k === 'blog') return [item, '#/tienda/blog'];
  if (k === 'pqr' || k.startsWith('peticiones') || k.startsWith('quejas')) return [item, '#/tienda/pqr'];
  if (k === 'contacto') { const wa = String(state.apps?.whatsapp?.phone ?? state.settings.checkout?.whatsapp ?? '').replace(/\D/g, ''); return [item, wa ? 'https://wa.me/' + wa : '#/tienda/p/contacto']; }
  return [item, null];
}

function Footer({ s }) {
  const { state } = useStore();
  if (s.layout === 'prestige') return (
    <footer className="sf-footer pz-footer">
      <div className="sf-wrap pz-footer-in">
        <div><h4>{s.newsletterTitle || 'Suscríbete a nuestro boletín'}</h4>
          <NewsForm className="pz-foot-news" source="Boletín (pie de página)" /></div>
        {(s.columns || []).map((c, i) => (
          <div key={i}><T path={['columns', i, 'title']} as="h4" /><p className="pz-foot-links">{(c.links || '').split(',').map(x => x.trim()).filter(Boolean).map((x, j) => { const [label, href] = footerLink(state, x); return href ? <a key={j} href={href}>{label}</a> : <span key={j}>{label}</span>; })}</p></div>
        ))}
        {s.help && <div><h4>{s.helpTitle || '¿Necesitas ayuda?'}</h4><p className="pz-foot-links pz-pre">{s.help}</p></div>}
      </div>
      <div className="sf-wrap pz-foot-bot">
        {s.instagram && <a href={safeLink(s.instagram)} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg></a>}
        <p className="sf-legal-bar">© {new Date().getFullYear()} {state.settings.storeName} · <a href="#/tienda/pqr">Peticiones, quejas y reclamos</a> · <a href="#/tienda/pqr?tipo=retracto">Retracto</a> · SIC: <a href="https://www.sic.gov.co" target="_blank" rel="noopener noreferrer">www.sic.gov.co</a></p>
      </div>
    </footer>
  );
  return (
    <footer className="sf-footer">
      <div className="sf-wrap sf-footer-in">
        <div><b className="sf-logo">{state.settings.logoImage && <img className="sf-logo-img" src={state.settings.logoImage} alt="" />}{state.settings.storeName}</b><T k="text" as="p" className="sf-muted" /></div>
        {(s.columns || []).map((c, i) => (
          <div key={i}><T path={['columns', i, 'title']} as="h4" /><p className="sf-muted sf-foot-links">{(c.links || '').split(',').map(x => x.trim()).filter(Boolean).map((x, j) => { const [label, href] = footerLink(state, x); return href ? <a key={j} href={href}>{label}</a> : <span key={j}>{label}</span>; })}</p></div>
        ))}
      </div>
      <div className="sf-wrap sf-copy">© {new Date().getFullYear()} {state.settings.storeName}
        <p className="sf-legal-bar">{legalVars(state.settings).responsable && <>{legalVars(state.settings).responsable}<br /></>}
          <a href="#/tienda/pqr">Peticiones, quejas y reclamos</a> · <a href="#/tienda/p/terminos">Términos</a> · <a href="#/tienda/p/privacidad">Privacidad</a> · <a href="#/tienda/pqr?tipo=retracto">Retracto</a> · Superintendencia de Industria y Comercio: <a href="https://www.sic.gov.co" target="_blank" rel="noopener noreferrer">www.sic.gov.co</a></p>
      </div>
    </footer>
  );
}

// ---------- Código: propio o de la comunidad (siempre aislado) ----------
// En el editor, una capa transparente encima del iframe permite seleccionar la sección con un clic.
function Framed({ children }) {
  const { editing } = useContext(EditCtx);
  return <div className="sf-framed">{children}{editing && <div className="sf-frame-cover" />}</div>;
}

function CustomCode({ s }) {
  const { state } = useStore();
  const scan = scanCode(s);
  return <Framed><CodeFrame code={s} theme={state.theme} height={s.height} blocked={scan.ok ? null : 'Este código no pasa la revisión de seguridad. Corrígelo en el panel derecho.'} /></Framed>;
}

function CommunityCode({ s }) {
  const { state } = useStore();
  const c = (state.community || []).find(x => x.id === s.codeId);
  let blocked = null;
  if (!c) blocked = 'Este código ya no existe en la comunidad.';
  else if (c.status !== 'aprobado') blocked = 'Pendiente de verificación por el equipo de Nexlora.';
  else if (!scanCode(c).ok) blocked = 'Bloqueado por el revisor de seguridad.';
  return <Framed><CodeFrame code={c || {}} theme={state.theme} height={s.height || c?.height} blocked={blocked} /></Framed>;
}

// ---------- Secciones de landing ----------
// Preventa escalonada: lee el descuento REAL (escalones y fecha de fin) y desaparece sola al vencer,
// así no queda una promo vieja en la página (lo que en Shopify había que quitar a mano).
function TierPromo({ s }) {
  const { state } = useStore();
  const { editing } = useContext(EditCtx);
  const d = liveTierDiscounts(state)[0];
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!d) {
    if (editing) return <div className="sf-wrap"><div className="sf-img-ph" style={{ minHeight: 120 }}>No hay un descuento escalonado vivo: en la tienda esta sección {s.whenOff === 'ocultar' ? 'no se muestra' : 'muestra un aviso'}. Créalo en Descuentos.</div></div>;
    return s.whenOff === 'ocultar' ? null : <div className="sf-wrap center"><p className="sf-muted">La preventa terminó. ¡Gracias por participar!</p></div>;
  }
  const left = Math.max(0, new Date(d.endsAt).getTime() - now);
  const parts = [[Math.floor(left / 864e5), 'días'], [Math.floor(left / 36e5) % 24, 'h'], [Math.floor(left / 6e4) % 60, 'min'], [Math.floor(left / 1e3) % 60, 's']];
  return (
    <div className="sf-wrap center">
      <T k="eyebrow" as="p" className="sf-eyebrow" />
      <T k="title" as="h2" className="sf-h2" />
      <T k="text" as="p" className="sf-lead" />
      <div className="sf-promo-tiers">{d.tiers.map((t, i) => <div key={t.qty} className={'sf-promo-tier lvl-' + (i + 1)}><b>{t.pct}%</b><span>{i === d.tiers.length - 1 ? `${t.qty} o más` : `${t.qty} ${t.qty === 1 ? 'unidad' : 'unidades'}`}</span></div>)}</div>
      <div className="sf-count small">{parts.map(([v, l]) => <div key={l}><b>{String(v).padStart(2, '0')}</b><span>{l}</span></div>)}</div>
      <Btn k="button" linkKey="link" />
    </div>
  );
}

function Pyramid({ s }) {
  return (
    <div className="sf-wrap sf-narrow center">
      <T k="eyebrow" as="p" className="sf-eyebrow" />
      <T k="title" as="h2" className="sf-h2" />
      <div className="sf-pyramid">
        {(s.items || []).map((it, i) => (
          <div key={i} className="sf-pyr-level" style={{ '--w': `${100 - i * 14}%` }}>
            <T path={['items', i, 'level']} className="sf-pyr-k" />
            <div className="sf-pyr-notes">{(it.notes || '').split(',').map(n => n.trim()).filter(Boolean).map(n => <span key={n}>{n}</span>)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Steps({ s }) {
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2 center" />
      <ol className="sf-steps">{(s.items || []).map((it, i) => <li key={i}><span className="sf-step-n">{i + 1}</span><T path={['items', i, 'title']} as="h3" /><T path={['items', i, 'text']} as="p" className="sf-muted" /></li>)}</ol>
    </div>
  );
}

function StoreCard({ s }) {
  return (
    <div className="sf-wrap">
      <div className="sf-store">
        <Img src={s.image} className="sf-store-img" />
        <div className="sf-store-txt">
          <p className="sf-eyebrow">Visítanos</p>
          <T k="title" as="h2" className="sf-h2" />
          <T k="address" as="p" />
          <T k="hours" as="p" className="sf-store-hours" />
          <div className="sf-row">
            {s.phone && <a className="sf-btn light" href={`https://wa.me/${String(s.phone).replace(/\D/g, '')}`} target="_blank" rel="noreferrer">Escribir por WhatsApp</a>}
            {s.map && <a className="sf-btn ghost" href={safeLink(s.map)} target="_blank" rel="noreferrer">Cómo llegar</a>}
          </div>
        </div>
      </div>
    </div>
  );
}

function FaqCats({ s }) {
  const cats = [...new Set((s.items || []).map(i => i.cat || 'General'))];
  return (
    <div className="sf-wrap sf-narrow">
      <T k="title" as="h2" className="sf-h2 center" />
      <T k="subtitle" as="p" className="sf-muted center" />
      {cats.map(c => (
        <div key={c} className="sf-faq-cat">
          <h3>{c}</h3>
          {(s.items || []).map((it, i) => ((it.cat || 'General') === c ? (
            <details key={i} className="sf-faq-d"><summary><T path={['items', i, 'q']} /></summary><T path={['items', i, 'a']} as="p" className="sf-muted" /></details>
          ) : null))}
        </div>
      ))}
    </div>
  );
}

function FormEmbed({ s }) {
  const { state } = useStore();
  const f = (state.forms || []).find(x => x.id === s.formId);
  if (!f) return <div className="sf-wrap"><div className="sf-img-ph" style={{ minHeight: 120 }}>Elige un formulario en el panel derecho (Apps → Formularios).</div></div>;
  return <div className="sf-wrap sf-form-sec"><FormBody form={f} variant="inline" preview={!f.active} /></div>;
}

function GameEmbed({ s }) {
  const { state } = useStore();
  const { editing } = useContext(EditCtx);
  const [k, setK] = useState(0);
  const g = (state.games || []).find(x => x.id === s.gameId);
  if (!g) return <div className="sf-wrap"><div className="sf-img-ph" style={{ minHeight: 120 }}>Elige un juego en el panel derecho.</div></div>;
  return (
    <div className="sf-wrap center">
      {s.title && <T k="title" as="h2" className="sf-h2" />}
      <div className="sf-game-inline">{editing ? <div className="sf-img-ph" style={{ minHeight: 160 }}>🎡 {g.name}: en la tienda se juega aquí mismo.</div> : <GamePlayer key={k} game={g} onClose={() => setK(k + 1)} />}</div>
    </div>
  );
}

// ---------- Registro ----------
// Campos: text, textarea, image, color, select, number, range, toggle, link, items, code, game.
const SCHEME_CLS = { 'Esquema 1 (fondo)': 'sch-1', 'Esquema 2 (superficie)': 'sch-2', 'Esquema 3 (oscuro)': 'sch-3', 'Esquema 4 (color de marca)': 'sch-4' };
export const STYLE_FIELDS = [
  { key: '_scheme', label: 'Esquema de color', type: 'select', options: ['Ninguno', ...Object.keys(SCHEME_CLS)] },
  { key: '_width', label: 'Ancho del contenido', type: 'select', options: ['Normal', 'Angosto', 'Ancho completo'] },
  { key: '_full', label: 'De borde a borde (sin márgenes)', type: 'toggle' },
  { key: '_bg', label: 'Color de fondo', type: 'color' },
  { key: '_color', label: 'Color de texto', type: 'color' },
  { key: '_hcolor', label: 'Color de títulos', type: 'color' },
  { key: '_btnBg', label: 'Color de botones', type: 'color' },
  { key: '_btnText', label: 'Color del texto de botones', type: 'color' },
  { key: '_imgFit', label: 'Imágenes', type: 'select', options: ['Por defecto', 'Llenar (recortar)', 'Mostrar completa'] },
  { key: '_imgPos', label: 'Punto de recorte de la imagen', type: 'select', options: ['centro', 'arriba', 'abajo', 'izquierda', 'derecha'] },
  { key: '_imgH', label: 'Alto de las imágenes (% de la pantalla, 0 = automático)', type: 'range', min: 0, max: 100 },
  { key: '_pt', label: 'Espacio arriba', type: 'range', min: 0, max: 160 },
  { key: '_pb', label: 'Espacio abajo', type: 'range', min: 0, max: 160 },
  { key: '_anim', label: 'Animación al aparecer', type: 'select', options: ['ninguna', 'aparecer', 'subir', 'zoom'] },
  { key: '_hideMobile', label: 'Ocultar en móvil', type: 'toggle' },
  { key: '_hideDesktop', label: 'Ocultar en escritorio', type: 'toggle' },
];

export const SECTIONS = {
  announcement: { name: 'Barra de anuncio', cat: 'Encabezado', C: Announcement, pad: [0, 0], fields: [{ key: 'text', label: 'Texto', type: 'text' }, { key: 'dynamic', label: 'Cambiar según el carrito (envío gratis)', type: 'toggle' }, { key: 'freeText', label: 'Texto cuando ya califica', type: 'text' }], defaults: { text: 'Escribe tu anuncio aquí', dynamic: true, freeText: '¡Felicidades! Tu pedido califica para envío gratis 🚚' } },
  header: { name: 'Encabezado', cat: 'Encabezado', C: Header, pad: [0, 0], fields: [{ key: 'logo', label: 'Logo (texto)', type: 'text' }, { key: 'logoImage', label: 'Logo (imagen, opcional)', type: 'image' }, { key: 'layout', label: 'Estilo', type: 'select', options: ['clasico', 'prestige'] }, { key: 'logoWidth', label: 'Ancho del logo (px)', type: 'range', min: 60, max: 240 }, { key: 'sticky', label: 'Fijo al hacer scroll', type: 'toggle' }], defaults: { logo: 'Mi tienda', sticky: true, layout: 'clasico', logoWidth: 110 } },
  hero: {
    name: 'Portada (hero)', cat: 'Destacado', C: Hero, pad: [0, 0],
    fields: [
      { key: 'eyebrow', label: 'Antetítulo', type: 'text' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'subtitle', label: 'Subtítulo', type: 'textarea' },
      { key: 'button', label: 'Botón principal', type: 'text' }, { key: 'link', label: 'Enlace', type: 'link' },
      { key: 'button2', label: 'Botón secundario', type: 'text' }, { key: 'link2', label: 'Enlace secundario', type: 'link' },
      { key: 'image', label: 'Imagen de fondo', type: 'image' },
      { key: 'align', label: 'Alineación', type: 'select', options: ['izquierda', 'centro'] },
      { key: 'height', label: 'Alto', type: 'select', options: ['bajo', 'medio', 'alto'] },
      { key: 'overlay', label: 'Oscurecer imagen (%)', type: 'range', min: 0, max: 90 },
    ],
    defaults: { eyebrow: 'Nuevo', title: 'Un título que vende', subtitle: 'Explica en una frase por qué tu producto es diferente.', button: 'Comprar', link: '#/tienda', button2: '', link2: '', image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1800&h=1000&fit=crop&auto=format&q=75', align: 'centro', height: 'medio', overlay: 40 },
  },
  featured: {
    name: 'Productos destacados', cat: 'Productos', C: Featured,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'subtitle', label: 'Subtítulo', type: 'text' }, { key: 'collection', label: 'Colección', type: 'collection' }, { key: 'count', label: 'Cantidad', type: 'range', min: 1, max: 12 }, { key: 'columns', label: 'Columnas', type: 'range', min: 2, max: 5 }, { key: 'mobileColumns', label: 'Columnas en celular', type: 'select', options: ['2', '1'] }, { key: 'button', label: 'Botón debajo (ej. «Ver más»)', type: 'text' }, { key: 'link', label: 'Enlace del botón (vacío = la colección)', type: 'link' }],
    defaults: { title: 'Productos destacados', subtitle: '', collection: 'todas', count: 4, columns: 4, button: '' },
  },
  'image-text': {
    name: 'Imagen con texto', cat: 'Contenido', C: ImageText,
    fields: [{ key: 'image', label: 'Imagen', type: 'image' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'button', label: 'Botón', type: 'text' }, { key: 'link', label: 'Enlace', type: 'link' }, { key: 'side', label: 'Imagen a la', type: 'select', options: ['izquierda', 'derecha'] }],
    defaults: { image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=1200&h=900&fit=crop&auto=format&q=75', title: 'Cuenta tu historia', text: 'Habla de tu marca, tu proceso o tu producto estrella.', button: 'Saber más', link: '#', side: 'izquierda' },
  },
  features: {
    name: 'Beneficios con iconos', cat: 'Contenido', C: Features,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'items', label: 'Beneficios', type: 'items', sub: [{ key: 'icon', label: 'Icono', type: 'emoji' }, { key: 'title', label: 'Título' }, { key: 'text', label: 'Texto' }], blank: { icon: '✨', title: 'Beneficio', text: 'Descripción corta' } }],
    defaults: { title: 'Por qué elegirnos', items: [{ icon: '🚚', title: 'Envío rápido', text: 'En 24-48 horas.' }, { icon: '🔒', title: 'Pago seguro', text: 'Tus datos protegidos.' }, { icon: '↩️', title: 'Devolución fácil', text: '30 días para cambiar.' }] },
  },
  testimonials: {
    name: 'Testimonios', cat: 'Confianza', C: Testimonials,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'items', label: 'Testimonios', type: 'items', sub: [{ key: 'quote', label: 'Cita' }, { key: 'author', label: 'Autor' }], blank: { quote: 'Me encantó.', author: 'Cliente' } }],
    defaults: { title: 'Clientes felices', items: [{ quote: 'Excelente calidad.', author: 'Ana' }, { quote: 'Llegó súper rápido.', author: 'Luis' }, { quote: 'Volveré a comprar.', author: 'Marta' }] },
  },
  faq: {
    name: 'Preguntas frecuentes', cat: 'Confianza', C: Faq,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'items', label: 'Preguntas', type: 'items', sub: [{ key: 'q', label: 'Pregunta' }, { key: 'a', label: 'Respuesta' }], blank: { q: '¿Nueva pregunta?', a: 'Respuesta.' } }],
    defaults: { title: 'Preguntas frecuentes', items: [{ q: '¿Hacen envíos?', a: 'Sí, a todo el país.' }] },
  },
  newsletter: { name: 'Suscripción (newsletter)', cat: 'Marketing', C: Newsletter, fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'text' }, { key: 'button', label: 'Botón', type: 'text' }], defaults: { title: 'Suscríbete', text: 'Recibe ofertas exclusivas.', button: 'Suscribirme' } },
  countdown: {
    name: 'Cuenta regresiva', cat: 'Marketing', C: Countdown,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'text' }, { key: 'date', label: 'Termina el', type: 'datetime' }, { key: 'button', label: 'Botón', type: 'text' }, { key: 'link', label: 'Enlace', type: 'link' }],
    defaults: { title: 'La oferta termina en', text: 'No te lo pierdas.', date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 16), button: 'Aprovechar', link: '#/tienda' },
  },
  cta: { name: 'Llamado a la acción', cat: 'Marketing', C: Cta, fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'text' }, { key: 'button', label: 'Botón', type: 'text' }, { key: 'link', label: 'Enlace', type: 'link' }], defaults: { title: '¿Listo para empezar?', text: 'Compra hoy y recibe mañana.', button: 'Comprar', link: '#/tienda' } },
  'collection-tiles': { name: 'Colecciones con foto', cat: 'Productos', C: CollectionTiles, fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'items', label: 'Tarjetas', type: 'items', sub: [{ key: 'title', label: 'Nombre' }, { key: 'image', label: 'Foto', type: 'image' }, { key: 'link', label: 'Enlace', type: 'link' }], blank: { title: 'Colección', image: 'https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=800&h=1000&fit=crop', link: '#/tienda' } }], defaults: { title: 'Compra por categoría', items: [{ title: 'Novedades', image: 'https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=800&h=1000&fit=crop', link: '#/tienda' }] } },
  gallery: { name: 'Galería', cat: 'Contenido', C: Gallery, fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'items', label: 'Imágenes', type: 'items', sub: [{ key: 'image', label: 'URL de imagen', type: 'image' }], blank: { image: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=800&h=800&fit=crop' } }], defaults: { title: 'Galería', items: [{ image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800&h=800&fit=crop' }, { image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=800&h=800&fit=crop' }, { image: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=800&h=800&fit=crop' }] } },
  logos: { name: 'Logos / prensa', cat: 'Confianza', C: Logos, fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'items', label: 'Marcas', type: 'items', sub: [{ key: 'text', label: 'Nombre' }], blank: { text: 'Marca' } }], defaults: { title: 'Confían en nosotros', items: [{ text: 'Marca 1' }, { text: 'Marca 2' }, { text: 'Marca 3' }] } },
  'rich-text': { name: 'Texto enriquecido', cat: 'Contenido', C: RichText, fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'align', label: 'Alineación', type: 'select', options: ['izquierda', 'centro'] }], defaults: { title: 'Título', text: 'Escribe aquí tu contenido.', align: 'centro' } },
  'proyecto-3d': {
    name: 'Proyecto inmobiliario en 3D', cat: 'Destacado', C: Proyecto3D,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'demo', label: 'Modelo', type: 'select', options: Object.keys(DEMOS_3D) }, { key: 'button', label: 'Botón', type: 'text' }, { key: 'height', label: 'Alto (px)', type: 'range', min: 420, max: 900 }],
    defaults: { title: 'Recorre el proyecto en 3D', text: 'Gira la torre, elige tu piso y mira precio y disponibilidad. Entra al apartamento y recórrelo cuarto por cuarto.', demo: 'Torre de apartamentos', button: 'Ver en 3D', height: 640 },
  },
  video: { name: 'Video', cat: 'Contenido', C: Video, fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'url', label: 'Enlace de YouTube', type: 'text' }], defaults: { title: 'Mira cómo funciona', url: '' } },
  footer: { name: 'Pie de página', cat: 'Pie', C: Footer, pad: [0, 0], fields: [{ key: 'layout', label: 'Estilo', type: 'select', options: ['clasico', 'prestige'] }, { key: 'text', label: 'Texto', type: 'text' }, { key: 'newsletterTitle', label: 'Título del boletín (Prestige)', type: 'text' }, { key: 'helpTitle', label: 'Título de ayuda (Prestige)', type: 'text' }, { key: 'help', label: 'Texto de ayuda: correo, teléfono (Prestige)', type: 'textarea' }, { key: 'instagram', label: 'Enlace de Instagram', type: 'text' }, { key: 'columns', label: 'Columnas', type: 'items', sub: [{ key: 'title', label: 'Título' }, { key: 'links', label: 'Enlaces', type: 'links' }], blank: { title: 'Columna', links: 'Enlace 1, Enlace 2' } }], defaults: { text: 'Gracias por visitarnos.', columns: [] } },
  'custom-code': {
    name: 'Código propio (HTML + CSS)', cat: 'Avanzado', C: CustomCode, pad: [24, 24],
    fields: [{ key: 'html', label: 'HTML', type: 'code' }, { key: 'css', label: 'CSS', type: 'code' }, { key: 'height', label: 'Alto mínimo (px)', type: 'range', min: 80, max: 900 }],
    defaults: { html: '<div class="caja">\n  <h2>Hola 👋</h2>\n  <p>Escribe tu propio HTML y CSS. Usa var(--primario), var(--radio)…</p>\n</div>', css: '.caja{padding:32px;text-align:center;background:var(--superficie);border-radius:var(--radio)}\nh2{font-family:var(--fuente-titulos);color:var(--primario)}', height: 220 },
  },
  community: {
    name: 'Código de la comunidad', cat: 'Comunidad', C: CommunityCode, pad: [24, 24], hidden: true,
    fields: [{ key: 'height', label: 'Alto mínimo (px)', type: 'range', min: 80, max: 900 }],
    defaults: { codeId: null, height: null },
  },
  // ---- Secciones de landing (de las piezas a medida de Devier y POP KIDS) ----
  'tier-promo': {
    name: 'Preventa escalonada (en vivo)', cat: 'Marketing', C: TierPromo,
    fields: [{ key: 'eyebrow', label: 'Antetítulo', type: 'text' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'button', label: 'Botón', type: 'text' }, { key: 'link', label: 'Enlace', type: 'link' }, { key: 'whenOff', label: 'Cuando la promo termina', type: 'select', options: ['ocultar', 'mostrar aviso'] }],
    defaults: { eyebrow: 'Preventa', title: 'Entre más llevas, más ahorras', text: 'El descuento sube con cada unidad y se aplica a todos los productos de la promo.', button: 'Armar mi pedido', link: '#/tienda/coleccion/cafes', whenOff: 'ocultar' },
  },
  pyramid: {
    name: 'Pirámide de notas', cat: 'Contenido', C: Pyramid,
    fields: [{ key: 'eyebrow', label: 'Antetítulo', type: 'text' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'items', label: 'Niveles', type: 'items', sub: [{ key: 'level', label: 'Nivel' }, { key: 'notes', label: 'Notas', type: 'tags' }], blank: { level: 'Nivel', notes: 'Nota 1, Nota 2' } }],
    defaults: { eyebrow: 'Perfil de taza', title: 'Lo que vas a sentir', items: [{ level: 'Al oler', notes: 'Panela, flores blancas' }, { level: 'En boca', notes: 'Durazno, caramelo, cacao' }, { level: 'Al final', notes: 'Chocolate amargo, nuez' }] },
  },
  steps: {
    name: 'Pasos / proceso', cat: 'Contenido', C: Steps,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'items', label: 'Pasos', type: 'items', sub: [{ key: 'title', label: 'Paso' }, { key: 'text', label: 'Detalle' }], blank: { title: 'Nuevo paso', text: 'Descripción' } }],
    defaults: { title: 'Así llega a tu casa', items: [{ title: 'Lo tostamos el lunes', text: 'En lotes pequeños, para cada pedido de la semana.' }, { title: 'Lo empacamos al vacío', text: 'Con válvula para que respire sin perder aroma.' }, { title: 'Te llega en 24-48 h', text: 'Y te avisamos por WhatsApp cuando sale.' }] },
  },
  'store-card': {
    name: 'Tienda física', cat: 'Confianza', C: StoreCard,
    fields: [{ key: 'image', label: 'Foto', type: 'image' }, { key: 'title', label: 'Nombre', type: 'text' }, { key: 'address', label: 'Dirección', type: 'text' }, { key: 'hours', label: 'Horario', type: 'textarea' }, { key: 'phone', label: 'WhatsApp (solo números)', type: 'text' }, { key: 'map', label: 'Enlace de Google Maps', type: 'text' }],
    defaults: { image: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=1000&h=800&fit=crop&auto=format&q=75', title: 'Tostadora Aurora · Medellín', address: 'Cra 43 # 10-21, El Poblado', hours: 'Lunes a sábado · 8:00 a. m. – 7:00 p. m.\nDomingo · 10:00 a. m. – 4:00 p. m.', phone: '573000000000', map: 'https://maps.google.com' },
  },
  'faq-cats': {
    name: 'Preguntas por categoría', cat: 'Confianza', C: FaqCats,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'subtitle', label: 'Subtítulo', type: 'text' }, { key: 'items', label: 'Preguntas', type: 'items', sub: [{ key: 'cat', label: 'Categoría', type: 'combo', fromItems: true }, { key: 'q', label: 'Pregunta' }, { key: 'a', label: 'Respuesta' }], blank: { cat: 'General', q: '¿Nueva pregunta?', a: 'Respuesta.' } }],
    defaults: { title: 'Preguntas frecuentes', subtitle: 'Si no encuentras tu respuesta, escríbenos por el chat.', items: [{ cat: 'Pedidos', q: '¿Cómo hago un pedido?', a: 'En la tienda o por el chat: te lo armamos ahí mismo.' }, { cat: 'Pedidos', q: '¿Puedo pagar contra entrega?', a: 'Sí, en la mayoría del país, en pedidos de hasta $400.000.' }, { cat: 'Envíos', q: '¿Cuánto cuesta el envío?', a: 'Depende del departamento. Lo ves exacto en el checkout y es gratis desde $150.000.' }, { cat: 'Cambios', q: '¿Puedo devolver un producto?', a: 'Sí, si está sin abrir, dentro de 30 días.' }] },
  },
  'form-embed': {
    name: 'Formulario (captura datos)', cat: 'Marketing', C: FormEmbed,
    fields: [{ key: 'formId', label: 'Formulario', type: 'form' }],
    defaults: { formId: 'fm-mayoristas' },
  },
  'quote-3d': {
    name: 'Cotizador de impresión 3D', cat: 'Marketing', C: ({ s }) => <Quote3D title={s.title} text={s.text} />,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }],
    defaults: { title: '¿Tienes una idea? Cotízala ahora', text: 'Precio aproximado al instante. Te confirmamos por WhatsApp.' },
  },
  'game-embed': {
    name: 'Juego con premio (en la página)', cat: 'Marketing', C: GameEmbed,
    fields: [{ key: 'gameId', label: 'Juego', type: 'game' }, { key: 'title', label: 'Título de la sección', type: 'text' }],
    defaults: { gameId: 'g1', title: '' },
  },
};

Object.assign(SECTIONS, MORE_SECTIONS, PRESTIGE_SECTIONS, SCENT_SECTIONS, RECORRIDO_SECTIONS, DESPIECE_SECTIONS);

// Plantillas de página completas: un clic y tienes la página armada. Cada sección puede venir con
// contenido propio: ['tipo', { ajustes }].
export const PAGE_TEMPLATES = [
  { id: 'about-team', name: 'Sobre nosotros con equipo', sections: ['header', ['hero', { eyebrow: 'Quiénes somos', title: 'Hacemos cosas que nos encantan', subtitle: 'Una marca pequeña, hecha con cuidado en Colombia.', button: 'Ver productos', link: '#/tienda/coleccion/todo', button2: '', height: 'medio' }], 'timeline', 'team', 'stats', 'testimonials', 'footer'] },
  { id: 'contact-map', name: 'Contacto con mapa', sections: ['header', 'contact', ['faq', { title: 'Antes de escribirnos' }], 'footer'] },
  { id: 'lookbook', name: 'Lookbook / galería', sections: ['header', 'slideshow', 'split-banners', 'gallery', 'featured', 'footer'] },
  { id: 'black-friday', name: 'Black Friday / ofertas', sections: [['announcement', { text: 'BLACK FRIDAY · Solo por 72 horas' }], 'header', ['marquee', { text: 'Black Friday · Hasta -40 % · Envío gratis · Solo 72 horas' }], ['hero', { eyebrow: 'Black Friday', title: 'Las mejores ofertas del año', subtitle: 'Descuentos en toda la tienda. Hasta agotar existencias.', button: 'Ver ofertas', link: '#/tienda/coleccion/todo', button2: '', height: 'medio', _scheme: 'Esquema 3 (oscuro)' }], 'countdown', 'spotlight', 'featured', 'newsletter', 'footer'] },
  { id: 'wholesale', name: 'Mayoristas / empresas', sections: ['header', ['hero', { eyebrow: 'Para empresas', title: 'Compra al por mayor', subtitle: 'Precios especiales desde 10 unidades, factura y despacho a todo el país.', button: 'Pedir cotización', link: '#/tienda/cotizar', button2: '', height: 'bajo' }], 'stats', 'comparison', 'form-embed', 'faq', 'footer'] },
  { id: 'home-blog', name: 'Inicio con blog', sections: ['announcement', 'header', 'slideshow', 'featured', 'split-banners', 'blog-posts', 'newsletter', 'footer'] },
  { id: 'launch', name: 'Lanzamiento con preventa', sections: ['announcement', 'header', 'hero', 'tier-promo', 'pyramid', 'steps', 'featured', 'faq-cats', 'footer'] },
  { id: 'blank', name: 'En blanco', sections: ['header', 'rich-text', 'footer'] },
  { id: 'landing', name: 'Landing de producto', sections: ['announcement', 'header', 'hero', 'features', 'featured', 'testimonials', 'faq', 'cta', 'footer'] },
  { id: 'promo', name: 'Promoción con cuenta regresiva', sections: ['announcement', 'header', 'hero', 'countdown', 'featured', 'newsletter', 'footer'] },
  { id: 'about', name: 'Sobre nosotros', sections: ['header', 'rich-text', 'image-text', 'gallery', 'testimonials', 'footer'] },
  { id: 'contact', name: 'Contacto / FAQ', sections: ['header', 'rich-text', 'faq', 'newsletter', 'footer'] },
];

// ---------- Renderizador ----------
// variant: 'a' | 'b' — en una prueba A/B la variante B usa sus propios ajustes.
export const sectionSettings = (section, variant) => (variant === 'b' && section.ab?.b ? section.ab.b : section.settings);

export function RenderSection({ section, variant }) {
  const def = SECTIONS[section.type];
  if (!def) return null;
  const raw = sectionSettings(section, variant);
  const { out: s, off, map } = visibleSettings(def, raw);
  const [pt, pb] = def.pad || [64, 64];
  const style = {
    background: s._bg || undefined,
    color: s._color || undefined,
    // La densidad del tema (compacto/normal/amplio) escala el espacio por defecto; el de la sección manda.
    paddingTop: s._pt != null ? s._pt + 'px' : s._full ? 0 : `calc(${pt}px * var(--sf-space, 1))`,
    paddingBottom: s._pb != null ? s._pb + 'px' : s._full ? 0 : `calc(${pb}px * var(--sf-space, 1))`,
    '--sec-h': s._hcolor || undefined, '--sec-btn': s._btnBg || undefined, '--sec-btnt': s._btnText || undefined,
    '--sec-imgh': s._imgH ? s._imgH + 'vh' : undefined,
    '--sec-pos': s._imgPos && s._imgPos !== 'centro' ? { arriba: 'center top', abajo: 'center bottom', izquierda: 'left center', derecha: 'right center' }[s._imgPos] : undefined,
  };
  const looks = [s._color && 'has-color', s._hcolor && 'has-hcolor', s._btnBg && 'has-btn', s._btnText && 'has-btnt', s._imgH ? 'has-imgh' : '', s._imgPos && s._imgPos !== 'centro' && 'has-pos',
    s._imgFit === 'Llenar (recortar)' && 'fit-llenar', s._imgFit === 'Mostrar completa' && 'fit-completa', s._full && 'full w-completo'].filter(Boolean).join(' ');
  const cls = ['sf-sec', 'sec-' + section.type, s._anim && s._anim !== 'ninguna' ? 'anim-' + s._anim : '', s._hideMobile ? 'hide-m' : '', s._hideDesktop ? 'hide-d' : '', SCHEME_CLS[s._scheme] || '', s._width === 'Angosto' ? 'w-angosto' : s._width === 'Ancho completo' ? 'w-completo' : '', looks].join(' ');
  return (
    <SecCtx.Provider value={{ id: section.id, settings: s, off, map }}>
      <section className={cls} style={style} data-sec={section.id}><def.C s={s} /></section>
    </SecCtx.Provider>
  );
}

export { themeVars, themeAttrs } from '../theme/themes.js';
