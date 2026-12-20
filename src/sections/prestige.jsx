// Secciones al estilo del tema Prestige de Shopify (las usa POP KIDS, sirven para cualquier tienda de moda):
// calendario de adviento (banner de portada + página con los 20 regalos), banners de colección a todo
// lo ancho con foto de PC y de celular, «Comprar el look», video o foto con texto e íconos de línea.
import { routeQuery } from '../router.js';
import React, { useContext, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { T, ShopCtx, EditCtx, ProductCard } from './registry.jsx';
import { sized } from '../commerce/colorMedia.js';
import './prestige.css';

const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const GIFT_COLORS = ['#f4a9cb', '#a8c6ee', '#f4c7a2', '#cdb7f1', '#b6e3cf', '#f7d77e'];

// Fecha de hoy en Colombia (AAAA-MM-DD). En el panel se puede simular con ?adviento_hoy=AAAA-MM-DD.
export function todayBogota(server) {
  if (server?.mode !== 'public') {
    const q = new URLSearchParams(routeQuery());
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

function Gift({ color, k = 0 }) {
  const id = 'g' + k;
  return (
    <span className="pz-gift" style={{ '--c': color || GIFT_COLORS[k % GIFT_COLORS.length] }} aria-hidden="true">
      <svg viewBox="0 10 240 180" width="100%" height="100%">
        <defs>
          <linearGradient id={id + 'p'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".18" /></linearGradient>
          <linearGradient id={id + 'r'} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#000" stopOpacity=".25" /><stop offset=".35" stopColor="#fff" stopOpacity=".35" /><stop offset=".6" stopColor="#fff" stopOpacity=".1" /><stop offset="1" stopColor="#000" stopOpacity=".3" /></linearGradient>
          <linearGradient id={id + 'h'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity=".25" /><stop offset=".35" stopColor="#fff" stopOpacity=".35" /><stop offset=".6" stopColor="#fff" stopOpacity=".1" /><stop offset="1" stopColor="#000" stopOpacity=".3" /></linearGradient>
        </defs>
        <ellipse cx="120" cy="178" rx="96" ry="8" fill="#4a1e2e" opacity=".18" />
        <rect x="20" y="28" width="200" height="144" rx="5" className="pz-gp" /><rect x="20" y="28" width="200" height="144" rx="5" fill={`url(#${id}p)`} />
        <rect x="104" y="28" width="32" height="144" className="pz-gr" /><rect x="104" y="28" width="32" height="144" fill={`url(#${id}r)`} />
        <rect x="20" y="85" width="200" height="30" className="pz-gr" /><rect x="20" y="85" width="200" height="30" fill={`url(#${id}h)`} />
        <g transform="translate(120 100) scale(1.45) translate(-120 -112)"><path d="M120 112 C 90 70, 40 72, 52 104 C 60 124, 100 120, 120 112 Z" className="pz-gr" /><path d="M120 112 C 90 70, 40 72, 52 104 C 60 124, 100 120, 120 112 Z" fill="#fff" opacity=".22" />
        <path d="M120 112 C 150 70, 200 72, 188 104 C 180 124, 140 120, 120 112 Z" className="pz-gr" /><path d="M120 112 C 150 70, 200 72, 188 104 C 180 124, 140 120, 120 112 Z" fill="#000" opacity=".08" />
        <path d="M112 116 L 96 150 L 106 146 L 110 156 L 118 120 Z M128 116 L 144 150 L 134 146 L 130 156 L 122 120 Z" className="pz-gr" />
        <ellipse cx="120" cy="114" rx="13" ry="11" className="pz-gr" /><ellipse cx="117" cy="110" rx="6" ry="4" fill="#fff" opacity=".35" /></g>
      </svg>
    </span>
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
        {s.button && <a className="sf-btn" href={s.link || '#/tienda/p/adviento'}>{s.button}</a>}
      </div>
      <a className="pz-adv-grid" href={s.link || '#/tienda/p/adviento'} aria-label={s.button || 'Abrir el regalo de hoy'}>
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
  const [copied, setCopied] = useState(false);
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
      {open && curP && (
        <div className="pz-reveal" role="dialog" aria-label="Regalo de hoy">
          <img src={sized(img(cur), 700)} alt="" />
          <div>
            <p className="pz-eyebrow">Regalo {n} de {total}</p>
            <h3 className="pz-h">{curP.title}</h3>
            {cur.pct ? <p className="pz-p">Hoy con <b>{cur.pct}% de descuento</b>{curP.price ? ` (antes ${money(curP.price, state.settings)})` : ''}.</p> : null}
            {cur.code && <p className="pz-code">Tu código: <b>{cur.code}</b> <button className="sf-btn ghost sm" onClick={() => { navigator.clipboard?.writeText(cur.code); setCopied(true); }}>{copied ? 'Copiado' : 'Copiar'}</button></p>}
            <a className="sf-btn" href={href(cur)}>Ver la prenda</a>
            <button className="pz-x" onClick={() => setOpen(false)} aria-label="Cerrar">×</button>
          </div>
        </div>
      )}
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
        <a key={k} href={it.link || '#/tienda'} className="pz-colban-it">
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
      <div className="pz-media-t"><T k="title" as="h2" className="pz-h" /><T k="text" as="p" className="pz-p pz-pre" />{s.button && <a className="sf-btn" href={s.link || '#/tienda'} target={/^https?:/.test(s.link || '') ? '_blank' : undefined} rel="noopener noreferrer">{s.button}</a>}</div>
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
  const [done, setDone] = useState(false);
  return (
    <div className="sf-wrap pz-nb">
      <T k="title" as="h2" className="pz-tb-t" /><T k="text" as="p" className="pz-tb-p" />
      {done ? <p className="sf-ok">¡Gracias! Te escribiremos pronto.</p> : <form onSubmit={e => { e.preventDefault(); setDone(true); }}><input type="email" required placeholder="Correo electrónico" aria-label="Correo electrónico" /><button className="sf-btn">Suscribirse</button></form>}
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
