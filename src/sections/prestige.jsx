// Secciones al estilo del tema Prestige de Shopify (las usa POP KIDS, sirven para cualquier tienda de moda):
// calendario de adviento (banner de portada + página con los 20 regalos), banners de colección a todo
// lo ancho con foto de PC y de celular, «Comprar el look», video o foto con texto e íconos de línea.
import { safeLink } from '../blog.js';
import React, { useContext, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { T, ShopCtx, EditCtx, ProductCard, NewsForm } from './registry.jsx';
import { sized } from '../commerce/colorMedia.js';
import './prestige.css';

const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const GIFT_COLORS = ['#f6b3cf', '#8fd0e3', '#f7d77e', '#c9b6f2', '#9fd6a3', '#f8c0a0'];

// Fecha de hoy en Colombia (AAAA-MM-DD). En el panel se puede simular con ?adviento_hoy=AAAA-MM-DD.
export function todayBogota(server) {
  if (server?.mode !== 'public') {
    const q = new URLSearchParams(location.hash.split('?')[1] || location.search);
    const p = q.get('adviento_hoy');
    if (/^\d{4}-\d{2}-\d{2}$/.test(p || '')) return p;
  }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// Día del calendario que se abre hoy (1..total) o 0 si está fuera de fechas.
export function adventDay(s, server) {
  if (!s?.start) return 0;
  const n = dayDiff(todayBogota(server), s.start) + 1;
  return n >= 1 && n <= (Number(s.total) || 20) ? n : 0;
}
// ¿Hay un calendario de adviento activo en la portada? (Entonces se esconde el carrusel, como en Shopify.)
export function adventHidesSlideshow(state, server) {
  const home = state.pages?.find(p => p.kind === 'inicio');
  return (home?.sections || []).some(x => x.type === 'advent' && !x.hidden && x.settings?.hideSlideshow !== false && adventDay(x.settings, server) > 0);
}

// Caja de regalo con volumen: tapa, cinta y moño con brillo. Cada día tiene su color (pastel de POP).
function Gift({ color, k = 0, open = false }) {
  const id = 'g' + k;
  const c = color || GIFT_COLORS[k % GIFT_COLORS.length];
  return (
    <span className={'pz-gift' + (open ? ' is-open' : '')} style={{ '--c': c }} aria-hidden="true">
      <svg viewBox="0 0 200 200" width="100%" height="100%">
        <defs>
          <linearGradient id={id + 'b'} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={c} /><stop offset=".55" stopColor={c} /><stop offset="1" stopColor="#000" stopOpacity=".001" /></linearGradient>
          <linearGradient id={id + 's'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".22" /></linearGradient>
          <linearGradient id={id + 'r'} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#c9a24a" /><stop offset=".45" stopColor="#fff3c4" /><stop offset=".6" stopColor="#e6c167" /><stop offset="1" stopColor="#a87f2c" /></linearGradient>
          <radialGradient id={id + 'k'} cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#fff6d6" /><stop offset=".55" stopColor="#e6c167" /><stop offset="1" stopColor="#9c7428" /></radialGradient>
        </defs>
        <ellipse cx="100" cy="186" rx="70" ry="7" fill="#000" opacity=".12" />
        {/* cuerpo */}
        <rect x="34" y="92" width="132" height="92" rx="6" fill={c} />
        <rect x="34" y="92" width="132" height="92" rx="6" fill={`url(#${id}s)`} />
        <rect x="34" y="92" width="132" height="10" fill="#000" opacity=".1" />
        <rect x="91" y="92" width="18" height="92" fill={`url(#${id}r)`} />
        {/* tapa y moño (se levantan al abrir) */}
        <g className="pz-lid">
          <rect x="26" y="70" width="148" height="28" rx="6" fill={c} />
          <rect x="26" y="70" width="148" height="28" rx="6" fill={`url(#${id}s)`} />
          <rect x="89" y="70" width="22" height="28" fill={`url(#${id}r)`} />
          <path d="M100 70 C 78 34, 44 38, 52 60 C 58 74, 86 72, 100 70 Z" fill={`url(#${id}k)`} />
          <path d="M100 70 C 122 34, 156 38, 148 60 C 142 74, 114 72, 100 70 Z" fill={`url(#${id}k)`} />
          <path d="M100 70 C 84 48, 64 48, 66 58" stroke="#000" strokeOpacity=".12" strokeWidth="2" fill="none" />
          <path d="M100 70 C 116 48, 136 48, 134 58" stroke="#000" strokeOpacity=".12" strokeWidth="2" fill="none" />
          <ellipse cx="100" cy="69" rx="11" ry="9" fill={`url(#${id}k)`} />
          <ellipse cx="97" cy="66" rx="4" ry="2.6" fill="#fff" opacity=".7" />
        </g>
      </svg>
    </span>
  );
}

// Ventana del regalo de hoy: la caja se sacude, se abre con confeti y muestra la prenda lista para comprar.
function GiftModal({ s, day, total, product, close }) {
  const { state } = useStore();
  const shop = useContext(ShopCtx);
  const [phase, setPhase] = useState('caja'); // caja → abierta
  const [copied, setCopied] = useState(false);
  const [size, setSize] = useState('');
  const [added, setAdded] = useState(false);
  const colorOpt = (product.options || []).find(o => /^(colou?r|colores?)$/i.test(o.name));
  const sizeOpt = (product.options || []).find(o => o !== colorOpt && o.values.length > 1);
  const pics = (product.images || []).filter(i => !day.color || i.color === day.color).map(i => i.src);
  const photos = pics.length ? pics : [product.image].filter(Boolean);
  const [pic, setPic] = useState(0);
  const variant = v => (product.variants || []).find(x => (!colorOpt || !day.color || x.options?.[colorOpt.name] === day.color) && (!sizeOpt || x.options?.[sizeOpt.name] === v));
  const price = product.price;
  const deal = day.pct ? Math.round(price * (1 - day.pct / 100)) : null;
  React.useEffect(() => {
    const t = setTimeout(() => setPhase('abierta'), 1100);
    const k = e => e.key === 'Escape' && close();
    addEventListener('keydown', k); document.documentElement.style.overflow = 'hidden';
    return () => { clearTimeout(t); removeEventListener('keydown', k); document.documentElement.style.overflow = ''; };
  }, []);
  const addNow = () => {
    if (sizeOpt && !size) return;
    const v = sizeOpt ? variant(size) : variant();
    shop?.add?.(product, 1, v?.id);
    if (day.code) try { sessionStorage.setItem('nx-code', day.code); } catch { /* */ }
    setAdded(true);
  };
  const href = '#/tienda/producto/' + product.slug + (day.color ? '?color=' + encodeURIComponent(day.color) : '');
  return (
    <div className="pz-gm" role="dialog" aria-modal="true" aria-label={'Regalo ' + day.day + ' de ' + total} onClick={close}>
      <div className={'pz-gm-card ' + phase} onClick={e => e.stopPropagation()}>
        <button className="pz-gm-x" onClick={close} aria-label="Cerrar">×</button>
        {phase === 'caja' ? (
          <div className="pz-gm-box"><Gift k={day.day - 1} /><p className="pz-eyebrow">Abriendo el regalo {day.day}…</p></div>
        ) : <>
          <div className="pz-gm-confetti" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--x': (i * 37) % 100 + '%', '--d': (i % 7) * 0.06 + 's', '--h': [190, 112, 330, 45, 270][i % 5] }} />)}</div>
          <div className="pz-gm-media">
            <img src={sized(photos[pic], 900)} alt={product.title} />
            {photos.length > 1 && <div className="pz-gm-thumbs">{photos.slice(0, 5).map((u, i) => <button key={u} className={i === pic ? 'on' : ''} onClick={() => setPic(i)} aria-label={'Foto ' + (i + 1)}><img src={sized(u, 160)} alt="" /></button>)}</div>}
          </div>
          <div className="pz-gm-info">
            <p className="pz-eyebrow">🎁 Regalo {day.day} de {total} · solo hoy</p>
            <h3 className="pz-h">{product.title}</h3>
            {day.color && <p className="pz-gm-color">Color: {day.color}</p>}
            <p className="pz-gm-price">{deal ? <><b>{money(deal, state.settings)}</b> <s>{money(price, state.settings)}</s> <em>−{day.pct}%</em></> : <b>{money(price, state.settings)}</b>}</p>
            {day.code && <div className="pz-gm-code"><span>Tu código de hoy</span><b>{day.code}</b><button onClick={() => { navigator.clipboard?.writeText(day.code); setCopied(true); }}>{copied ? '¡Copiado!' : 'Copiar'}</button></div>}
            {sizeOpt && <div className="pz-gm-sizes"><span>{sizeOpt.name}</span><div>{sizeOpt.values.map(v => { const x = variant(v); const out = x && x.stock <= 0; return <button key={v} className={(size === v ? 'on' : '') + (out ? ' out' : '')} disabled={out} onClick={() => setSize(v)}>{v}</button>; })}</div></div>}
            {added ? <div className="pz-gm-ok">✓ Agregado al carrito{day.code ? ' con tu código listo' : ''}. <button className="linkish" onClick={() => { close(); shop?.open?.(); }}>Ver carrito</button></div>
              : <button className="sf-btn pz-gm-add" onClick={addNow} disabled={!!sizeOpt && !size}>{sizeOpt && !size ? 'Elige una ' + sizeOpt.name.toLowerCase() : 'Agregar al carrito'}</button>}
            <a className="pz-gm-more" href={href} onClick={close}>Ver todos los detalles</a>
            {s.terms && <p className="pz-gm-terms">Válido solo hoy, de 00:00 a 23:59 (hora de Colombia), hasta agotar existencias.</p>}
          </div>
        </>}
      </div>
    </div>
  );
}

function Advent({ s }) {
  const { server } = useStore();
  const { editing } = useContext(EditCtx);
  const total = Number(s.total) || 20;
  const n = adventDay(s, server);
  if (!n && !editing) return null;
  const today = n || 1;
  return (
    <div className="sf-wrap pz-adv">
      <div className="pz-adv-txt">
        {!n && <p className="pz-note">Fuera de fechas: este banner no se muestra en la tienda (empieza el {s.start || '—'}).</p>}
        <T k="eyebrow" as="p" className="pz-eyebrow" />
        <T k="title" as="h2" className="pz-h" />
        <T k="text" as="p" className="pz-p" />
        <p className="pz-today">Hoy se abre el regalo {today} de {total}</p>
        {s.button && <a className="sf-btn" href={safeLink(s.link, '#/tienda/p/adviento')}>{s.button}</a>}
      </div>
      <a className="pz-adv-grid" href={safeLink(s.link, '#/tienda/p/adviento')} aria-label={s.button || 'Abrir el regalo de hoy'}>
        <span className="pz-cell big"><b>{today}</b><em>Hoy</em><Gift k={today - 1} /></span>
        {[1, 2].map(d => today + d <= total && <span key={d} className="pz-cell"><b>{today + d}</b><Gift k={today + d - 1} /></span>)}
      </a>
    </div>
  );
}

// Página del calendario: cada día tiene su prenda y (opcional) su código. Solo se abre el de hoy.
function AdventCalendar({ s }) {
  const { state, server } = useStore();
  const shop = useContext(ShopCtx);
  const total = Number(s.total) || 20;
  const n = adventDay(s, server);
  const hoy = todayBogota(server);
  const [open, setOpen] = useState(false);
  const days = Array.from({ length: total }, (_, i) => ({ ...(s.days?.[i] || {}), day: i + 1, date: addDays(s.start || hoy, i) }));
  // Orden revuelto y fijo, como el de la tienda (para que no sea una lista aburrida).
  const order = [...days].sort((a, b) => ((a.day * 7919) % 23) - ((b.day * 7919) % 23));
  const prod = d => state.products.find(p => p.id === d.product);
  const img = d => { const p = prod(d); if (!p) return ''; return (p.images || []).find(i => !d.color || i.color === d.color)?.src || p.image; };
  const cur = n ? days[n - 1] : null;
  const curP = cur && prod(cur);
  const href = d => { const p = prod(d); return p ? '#/tienda/producto/' + p.slug + (d.color ? '?color=' + encodeURIComponent(d.color) : '') : '#/tienda'; };
  return (
    <div className="sf-wrap pz-cal">
      <div className="pz-cal-head">
        <T k="eyebrow" as="p" className="pz-eyebrow" />
        <T k="title" as="h1" className="pz-h" />
        <T k="text" as="p" className="pz-p" />
        {n ? <>{!(s._off || []).includes('button') && <button className="sf-btn" onClick={() => setOpen(true)}>{s.button || 'Abrir el regalo de hoy'}</button>}<p className="pz-today">Hoy se abre el regalo {n} de {total}</p></> : <p className="pz-today">{dayDiff(hoy, s.start || hoy) < 0 ? 'El calendario empieza pronto' : 'El calendario terminó. ¡Gracias por jugar!'}</p>}
      </div>
      {open && curP && <GiftModal s={s} day={cur} total={total} product={curP} close={() => setOpen(false)} />}
      <div className="pz-cal-grid">
        {order.map((d, k) => {
          const st = d.day < n || (!n && dayDiff(hoy, d.date) > 0) ? 'pasado' : d.day === n ? 'hoy' : 'futuro';
          const big = k % 5 === 0;
          const [, m, dd] = d.date.split('-');
          return (
            <div key={d.day} className={'pz-cell ' + st + (big ? ' big' : '')} onClick={st === 'hoy' ? () => setOpen(true) : undefined} role={st === 'hoy' ? 'button' : undefined} tabIndex={st === 'hoy' ? 0 : undefined}>
              <b>{d.day}</b>
              {st === 'pasado' && img(d) ? <img src={sized(img(d), 500)} alt="" loading="lazy" /> : <Gift k={d.day - 1} />}
              <small>{st === 'pasado' ? 'Finalizado' : st === 'hoy' ? 'Hoy · ábreme' : `${+dd} ${MESES[+m - 1]}`}</small>
            </div>
          );
        })}
      </div>
      {s.steps && <div className="pz-steps">
        <h2 className="pz-h">Así funciona</h2>
        <ol>{String(s.steps).split('\n').filter(Boolean).map((x, i) => { const [t, ...r] = x.split(':'); return <li key={i}><b>{i + 1}</b><h3>{t}</h3><p>{r.join(':').trim()}</p></li>; })}</ol>
      </div>}
      {s.terms && <p className="pz-terms">{s.terms}</p>}
    </div>
  );
}

// Banners de colección a todo lo ancho (Niña / Niño): foto de PC y de celular, etiqueta arriba.
function CollectionBanners({ s }) {
  return (
    <div className="pz-colban" style={{ '--cols': Math.min(4, s.items?.length || 2), '--h': (s.height || 100) + 'vh' }}>
      {(s.items || []).map((it, k) => (
        <a key={k} href={safeLink(it.link, '#/tienda')} className="pz-colban-it">
          <picture>{it.mobileImage && <source media="(max-width: 699px)" srcSet={it.mobileImage} />}<img src={it.image} alt={it.title || ''} loading="lazy" /></picture>
          <span className="pz-label"><T path={['items', k, 'title']} /></span>
        </a>
      ))}
    </div>
  );
}

// «Comprar el look»: foto grande con un punto y la prenda al lado; flechas para pasar de look.
function ShopLook({ s }) {
  const { state } = useStore();
  const looks = (s.items || []).map(it => ({ ...it, p: state.products.find(p => p.id === it.product) })).filter(x => x.p);
  const [i, setI] = useState(0);
  const cur = looks[i % (looks.length || 1)];
  return (
    <div className="sf-wrap pz-look">
      <div className="pz-look-head"><T k="title" as="h2" className="pz-h" /><T k="text" as="p" className="pz-p pz-pre" /></div>
      {cur && <div className="pz-look-body">
        <div className="pz-look-img"><img src={sized(cur.image || cur.p.image, 1200)} alt="" loading="lazy" /><a className="pz-dot" href={'#/tienda/producto/' + cur.p.slug} aria-label={cur.p.title} style={{ left: (cur.x ?? 22) + '%', top: (cur.y ?? 30) + '%' }} /></div>
        <div className="pz-look-card"><ProductCard p={cur.p} /></div>
        {looks.length > 1 && <><button className="pz-arrow prev" onClick={() => setI((i - 1 + looks.length) % looks.length)} aria-label="Look anterior">‹</button><button className="pz-arrow next" onClick={() => setI((i + 1) % looks.length)} aria-label="Siguiente look">›</button></>}
      </div>}
    </div>
  );
}

// Video (o foto) con texto al lado.
function MediaText({ s }) {
  return (
    <div className={'sf-wrap pz-media' + (s.side === 'derecha' ? ' rev' : '')}>
      <div className="pz-media-m">{s.video ? <video src={s.video} poster={s.image || undefined} autoPlay muted loop playsInline /> : s.image ? <img src={s.image} alt="" loading="lazy" /> : null}</div>
      <div className="pz-media-t"><T k="title" as="h2" className="pz-h" /><T k="text" as="p" className="pz-p pz-pre" />{s.button && <a className="sf-btn" href={safeLink(s.link, '#/tienda')} target={/^https?:/.test(s.link || '') ? '_blank' : undefined} rel="noopener noreferrer">{s.button}</a>}</div>
    </div>
  );
}

const ICONS = {
  envio: <><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17.5" cy="17.5" r="1.6" /></>,
  escudo: <><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></>,
  candado: <><rect x="5" y="10" width="14" height="10" rx="1.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  devolucion: <><path d="M4 12a8 8 0 1 0 2.5-5.8" /><path d="M4 4v4h4" /></>,
  regalo: <><rect x="4" y="9" width="16" height="11" /><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1" /></>,
  chat: <><path d="M4 5h16v11H9l-5 4z" /></>,
};
function IconRow({ s }) {
  return (
    <div className="sf-wrap pz-icons" style={{ '--cols': Math.min(4, s.items?.length || 3) }}>
      {(s.items || []).map((it, k) => (
        <div key={k}><svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{ICONS[it.icon] || ICONS.envio}</svg><T path={['items', k, 'text']} as="p" /></div>
      ))}
    </div>
  );
}

// Bloque de texto centrado (antetítulo, título, subtítulo y párrafos) con línea de separación.
function TextBlock({ s }) {
  return (
    <div className={'sf-wrap pz-tb' + (s.divider ? ' div' : '') + (s.big ? ' big' : '')}>
      <T k="eyebrow" as="p" className="pz-tb-e" /><T k="title" as={s.big ? 'h1' : 'h2'} className="pz-tb-t" /><T k="subtitle" as="p" className="pz-tb-s" /><T k="text" as="p" className="pz-tb-p" />
    </div>
  );
}
// Cuadrícula de puntos (título + texto) con líneas arriba, como «¿Por qué elegirnos?».
function FeatureGrid({ s }) {
  return (
    <div className={'sf-wrap pz-fg' + (s.divider ? ' div' : '')} style={{ '--cols': s.columns || 2 }}>
      <T k="title" as="h2" className="pz-tb-t" />
      <div className="pz-fg-g">{(s.items || []).map((it, k) => <div key={k}><T path={['items', k, 'title']} as="h3" /><T path={['items', k, 'text']} as="p" /></div>)}</div>
    </div>
  );
}
// Boletín en recuadro gris.
function NewsletterBox() {
  return (
    <div className="sf-wrap pz-nb">
      <T k="title" as="h2" className="pz-tb-t" /><T k="text" as="p" className="pz-tb-p" />
      <NewsForm className="" />
    </div>
  );
}

const items = (sub, blank) => ({ key: 'items', label: 'Elementos', type: 'items', sub, blank });
export const PRESTIGE_SECTIONS = {
  advent: {
    name: 'Calendario de adviento (banner)', cat: 'Marketing', C: Advent,
    fields: [{ key: 'eyebrow', label: 'Antetítulo', type: 'text' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'button', label: 'Botón', type: 'text' }, { key: 'link', label: 'Enlace (página del calendario)', type: 'link' },
      { key: 'start', label: 'Primer día', type: 'date' }, { key: 'total', label: 'Cantidad de días', type: 'range', min: 3, max: 31 }, { key: 'hideSlideshow', label: 'Esconder el carrusel de banners mientras esté activo', type: 'toggle' }],
    defaults: { eyebrow: 'Navidad', title: '20 días de regalos', text: 'Cada día se abre un regalo nuevo con un producto en descuento, solo por ese día.', button: 'Abrir el regalo de hoy', link: '#/tienda/p/adviento', start: '', total: 20, hideSlideshow: true },
  },
  'advent-calendar': {
    name: 'Calendario de adviento (página con los regalos)', cat: 'Marketing', C: AdventCalendar,
    fields: [{ key: 'eyebrow', label: 'Antetítulo', type: 'text' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'button', label: 'Botón', type: 'text' },
      { key: 'start', label: 'Primer día', type: 'date' }, { key: 'total', label: 'Cantidad de días', type: 'range', min: 3, max: 31 },
      { key: 'days', label: 'Regalos (uno por día, en orden)', type: 'items', sub: [{ key: 'product', label: 'Producto', type: 'product' }, { key: 'color', label: 'Color (opcional)' }, { key: 'code', label: 'Código de descuento' }, { key: 'pct', label: '% de descuento' }], blank: { product: '', color: '', code: '', pct: '' } },
      { key: 'steps', label: 'Así funciona (un paso por línea, «Título: texto»)', type: 'textarea' }, { key: 'terms', label: 'Condiciones', type: 'textarea' }],
    defaults: { eyebrow: 'Navidad', title: '20 días de regalos', text: 'Abre un regalo nuevo cada día.', button: 'Abrir el regalo de hoy', start: '', total: 20, days: [], steps: '', terms: '' },
  },
  'collection-banners': {
    name: 'Banners de colección a todo lo ancho', cat: 'Destacado', C: CollectionBanners, pad: [0, 0],
    fields: [items([{ key: 'title', label: 'Etiqueta' }, { key: 'link', label: 'Enlace', type: 'link' }, { key: 'image', label: 'Foto para PC', type: 'image' }, { key: 'mobileImage', label: 'Foto para celular (opcional)', type: 'image' }], { title: 'Colección', link: '#/tienda', image: '', mobileImage: '' }),
      { key: 'height', label: 'Alto (% de la pantalla)', type: 'range', min: 40, max: 130 }],
    defaults: { height: 100, items: [] },
  },
  'shop-look': {
    name: 'Comprar el look', cat: 'Productos', C: ShopLook,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, items([{ key: 'image', label: 'Foto del look', type: 'image' }, { key: 'product', label: 'Producto', type: 'product' }, { key: 'x', label: 'Punto: % desde la izquierda' }, { key: 'y', label: 'Punto: % desde arriba' }], { image: '', product: '', x: 22, y: 30 })],
    defaults: { title: 'Comprar el look', text: '', items: [] },
  },
  'media-text': {
    name: 'Video o foto con texto', cat: 'Contenido', C: MediaText,
    fields: [{ key: 'video', label: 'Video (enlace .mp4)', type: 'text' }, { key: 'image', label: 'Foto (o portada del video)', type: 'image' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'button', label: 'Botón', type: 'text' }, { key: 'link', label: 'Enlace', type: 'link' }, { key: 'side', label: 'Video o foto a la', type: 'select', options: ['izquierda', 'derecha'] }],
    defaults: { video: '', image: '', title: 'Nuestra historia', text: 'Cuéntala aquí.', button: '', link: '', side: 'izquierda' },
  },
  'text-block': {
    name: 'Bloque de texto centrado', cat: 'Contenido', C: TextBlock, pad: [36, 36],
    fields: [{ key: 'eyebrow', label: 'Antetítulo', type: 'text' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'subtitle', label: 'Subtítulo', type: 'text' }, { key: 'text', label: 'Texto (deja una línea en blanco entre párrafos)', type: 'textarea' }, { key: 'big', label: 'Título grande', type: 'toggle' }, { key: 'divider', label: 'Línea debajo', type: 'toggle' }],
    defaults: { eyebrow: '', title: 'Título', subtitle: '', text: 'Escribe aquí.', big: false, divider: true },
  },
  'feature-grid': {
    name: 'Cuadrícula de puntos (2 columnas)', cat: 'Contenido', C: FeatureGrid, pad: [36, 36],
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'columns', label: 'Columnas', type: 'range', min: 1, max: 4 }, { key: 'divider', label: 'Línea debajo', type: 'toggle' }, items([{ key: 'title', label: 'Título' }, { key: 'text', label: 'Texto', type: 'textarea' }], { title: 'Punto', text: 'Descripción.' })],
    defaults: { title: '¿Por qué elegirnos?', columns: 2, divider: true, items: [] },
  },
  'newsletter-box': {
    name: 'Boletín en recuadro', cat: 'Marketing', C: NewsletterBox, pad: [36, 36],
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }],
    defaults: { title: 'Suscríbete a nuestro boletín', text: 'Recibe ofertas y novedades en tu correo.' },
  },
  'icon-row': {
    name: 'Íconos con texto (línea)', cat: 'Confianza', C: IconRow, pad: [40, 40],
    fields: [items([{ key: 'icon', label: 'Ícono', type: 'select', options: Object.keys(ICONS) }, { key: 'text', label: 'Texto' }], { icon: 'envio', text: 'Envíos a todo el país' })],
    defaults: { items: [{ icon: 'envio', text: 'Envíos a todo el país' }, { icon: 'escudo', text: 'Compra con tranquilidad' }, { icon: 'candado', text: 'Pagos 100% seguros' }] },
  },
};
