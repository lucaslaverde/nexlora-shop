// Páginas que toda tienda necesita aunque el dueño no las haya creado, ruta de navegación y datos para buscadores.
import React, { useEffect, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { rpc, publicSlug } from '../server/client.js';
import { legalVars, fillVars, ProductCard } from '../sections/registry.jsx';
import { publishedPosts } from '../blog.js';
import { totalStock, priceRange } from '../commerce/pricing.js';
import { contactMessage, CONTACT_SOURCE } from '../crm/contact.js';
import { phoneError } from './tools.js';

export function Breadcrumbs({ trail }) {
  const t = (trail || []).filter(Boolean);
  return <nav className="sf-crumbs" aria-label="Ruta"><ol><li><a href="#/tienda">Inicio</a></li>{t.map(([label, href], i) => <li key={i} aria-current={i === t.length - 1 ? 'page' : undefined}>{href ? <a href={href}>{label}</a> : <span>{label}</span>}</li>)}</ol></nav>;
}

export function NotFound() {
  const { state } = useStore();
  const some = state.products.filter(p => p.status === 'activo' && totalStock(p) > 0).slice(0, 4);
  return (
    <div style={{ padding: '80px 0' }}>
      <div className="center"><h1 className="sf-h2">No encontramos esta página</h1><p className="sf-muted">Puede que el enlace haya cambiado o que el producto ya no esté.</p>
        <div className="sf-row" style={{ justifyContent: 'center' }}><a className="sf-btn" href="#/tienda">Ir al inicio</a><a className="sf-btn ghost" href="#/tienda/buscar">Buscar un producto</a></div></div>
      {some.length > 0 && <><h2 className="sf-h2 sf-related-h">Esto sí está disponible</h2><div className="sf-grid" style={{ '--cols': 4 }}>{some.map(p => <ProductCard key={p.id} p={p} />)}</div></>}
    </div>
  );
}

const LEGAL = {
  terminos: ['Términos y condiciones', ['terminos']],
  privacidad: ['Política de tratamiento de datos', ['privacidad']],
  envios: ['Envíos, cambios y devoluciones', ['envios', 'devoluciones']],
};
// Texto del dueño (Configuración → Políticas) + los derechos que la ley colombiana da siempre.
export function LegalPage({ kind }) {
  const { state } = useStore(); const S = state.settings; const vars = legalVars(S);
  const [title, keys] = LEGAL[kind];
  const text = keys.map(k => fillVars(S.policies?.[k], vars).trim()).filter(Boolean);
  const sh = S.shipping;
  return (
    <div className="sf-legal-page">
      <Breadcrumbs trail={[[title]]} />
      <h1 className="sf-h2">{title}</h1>
      {text.map((t, i) => <p key={i} className="sf-rich">{t}</p>)}
      {kind === 'envios' && sh?.zones?.length > 0 && <><h2 className="sf-h3">Tarifas</h2><ul>{sh.zones.map(z => <li key={z.id || z.name}><b>{z.name}</b>: {money(z.price, S)} · {z.days}</li>)}<li><b>Resto del país</b>: {money(sh.restPrice, S)}{sh.restDays ? ` · ${sh.restDays}` : ''}</li></ul>{sh.freeFrom > 0 && <p>Envío gratis desde {money(sh.freeFrom, S)}{sh.zones.some(z => z.noFree) ? ` (no aplica en ${sh.zones.filter(z => z.noFree).map(z => z.name).join(', ')})` : ''}.</p>}</>}
      {kind === 'envios' && <><h2 className="sf-h3">Tus derechos</h2><p>En compras a distancia tienes derecho de retracto dentro de los 5 días hábiles siguientes a la entrega, con las excepciones de ley (Ley 1480 de 2011, artículo 47), y a la garantía legal del producto. <a className="sf-link" href="#/tienda/pqr?tipo=retracto">Pedir un retracto</a>.</p></>}
      {kind === 'privacidad' && <><h2 className="sf-h3">Tus derechos</h2><p>Puedes conocer, actualizar, corregir y pedir que borremos tus datos, y retirar tu autorización (Ley 1581 de 2012). Hazlo desde <a className="sf-link" href="#/tienda/pqr">Peticiones, quejas y reclamos</a>.</p></>}
      <h2 className="sf-h3">Contacto</h2>
      <p>{vars.responsable || S.storeName}. También puedes <a className="sf-link" href="#/tienda/pqr">radicar una petición, queja o reclamo</a> o acudir a la <a className="sf-link" href="https://www.sic.gov.co" target="_blank" rel="noopener noreferrer">Superintendencia de Industria y Comercio</a>.</p>
    </div>
  );
}

export function ContactPage() {
  const { state, mutate, server } = useStore(); const S = state.settings; const vars = legalVars(S);
  const wa = String(state.apps?.whatsapp?.phone ?? S.checkout?.whatsapp ?? '').replace(/\D/g, '');
  const [f, setF] = useState({ name: '', contact: '', message: '', web: '' });
  const [st, setSt] = useState(''); const [err, setErr] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const send = async e => {
    e.preventDefault(); setErr('');
    if (f.web) return setSt('ok');
    const mail = f.contact.includes('@');
    if (mail ? !/^\S+@\S+\.\S{2,}$/.test(f.contact.trim()) : (!f.contact.trim() || phoneError(f.contact))) return setErr('Escribe un correo válido o un celular de 10 dígitos para poder responderte.');
    if (f.message.trim().length < 5) return setErr('Cuéntanos un poco más.');
    const d = { name: f.name.trim(), ...(mail ? { email: f.contact.trim() } : { phone: f.contact.trim() }), message: f.message.trim().slice(0, 800), source: CONTACT_SOURCE };
    setSt('busy');
    try {
      if (server.mode === 'public') { if ((await rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'contacto', p_data: d })) === false) throw new Error('Hay muchas solicitudes ahora. Intenta en un rato.'); }
      else mutate(s => { contactMessage(s, d); });
      setSt('ok');
    } catch (x) { setErr(x.message); setSt(''); }
  };
  return (
    <div className="sf-legal-page">
      <Breadcrumbs trail={[['Contacto']]} />
      <h1 className="sf-h2">Escríbenos</h1>
      <div className="sf-contact">
        {st === 'ok' ? <p className="sf-ok" role="status">¡Recibimos tu mensaje! Te respondemos lo antes posible.</p> : (
          <form className="sf-form" onSubmit={send}>
            <input required maxLength={80} placeholder="Tu nombre" aria-label="Tu nombre" autoComplete="name" value={f.name} onChange={set('name')} />
            <input required maxLength={120} placeholder="Correo o celular" aria-label="Correo o celular" value={f.contact} onChange={set('contact')} />
            <textarea required rows={5} maxLength={800} className="sf-textarea" placeholder="¿En qué te ayudamos?" aria-label="Mensaje" value={f.message} onChange={set('message')} />
            <input className="sf-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.web} onChange={set('web')} />
            {err && <p className="sf-err" role="alert">{err}</p>}
            <button className="sf-btn" disabled={st === 'busy'}>{st === 'busy' ? 'Enviando…' : 'Enviar mensaje'}</button>
            <p className="sf-muted sf-small">Usamos estos datos solo para responderte. <a className="sf-link" href="#/tienda/p/privacidad">Política de datos</a>.</p>
          </form>
        )}
        <div className="sf-box">
          {wa && <p><b>WhatsApp</b><br /><a className="sf-link" href={'https://wa.me/' + wa} target="_blank" rel="noopener noreferrer">+{wa}</a></p>}
          {vars.correo && <p><b>Correo</b><br /><a className="sf-link" href={'mailto:' + vars.correo}>{vars.correo}</a></p>}
          <p><b>¿Es sobre un pedido?</b><br /><a className="sf-link" href="#/tienda/pedido">Mira su estado aquí</a></p>
          <p style={{ margin: 0 }}><b>¿Una queja o garantía?</b><br /><a className="sf-link" href="#/tienda/pqr">Radícala y te damos un número</a></p>
        </div>
      </div>
    </div>
  );
}

export function AboutPage() {
  const { state } = useStore(); const S = state.settings;
  const home = state.pages.find(p => p.kind === 'inicio');
  return (
    <div className="sf-legal-page">
      <Breadcrumbs trail={[['Nosotros']]} />
      <h1 className="sf-h2">{S.storeName}</h1>
      {(S.about || home?.seo?.description) && <p className="sf-lead">{S.about || home.seo.description}</p>}
      <div className="sf-row"><a className="sf-btn" href="#/tienda/coleccion/todo">Ver productos</a><a className="sf-btn ghost" href="#/tienda/p/contacto">Escríbenos</a></div>
    </div>
  );
}

// ---------- Título, descripción, vista al compartir y datos estructurados ----------
const PRIVATE = ['checkout', 'gracias', 'pedido', 'cuenta', 'favoritos', 'buscar', 'f'];
const NAMES = { buscar: 'Buscar', checkout: 'Finalizar compra', pedido: 'Mi pedido', cuenta: 'Mis pedidos', favoritos: 'Mis favoritos', gracias: 'Gracias por tu compra', pqr: 'Peticiones, quejas y reclamos', cotizar: 'Cotiza tu impresión' };
const PNAMES = { terminos: 'Términos y condiciones', privacidad: 'Política de datos', 'envios-y-devoluciones': 'Envíos y devoluciones', contacto: 'Contacto', nosotros: 'Nosotros' };
const meta = (attr, name, val) => {
  let m = document.querySelector(`meta[${attr}="${name}"]`);
  if (!val) { m?.remove(); return; }
  if (!m) { m = document.createElement('meta'); m.setAttribute(attr, name); document.head.appendChild(m); }
  m.content = val;
};
const abs = src => { try { return src ? new URL(src, location.href.split('#')[0]).href : ''; } catch { return ''; } };
export function useSeo({ path, preview, live }) {
  const { state } = useStore();
  useEffect(() => {
    if (preview) return;
    const S = state.settings; const [kind, slug] = path.split('/').filter(Boolean);
    const home = state.pages.find(x => x.kind === 'inicio');
    const p = kind === 'producto' && state.products.find(x => x.slug === slug || x.slug === decodeURIComponent(slug || ''));
    const c = kind === 'coleccion' && state.collections.find(x => x.id === slug);
    const pg = kind === 'p' && state.pages.find(x => x.slug === slug);
    const post = kind === 'blog' && slug && publishedPosts(state).find(x => x.slug === slug);
    const name = p ? p.title : c ? c.title : kind === 'coleccion' ? 'Todos los productos' : pg ? pg.title : kind === 'p' ? PNAMES[slug] || 'Página no encontrada' : post ? post.title : kind === 'blog' ? 'Blog' : NAMES[kind] || (kind ? 'Página no encontrada' : '');
    const title = (p && p.seoTitle) || (pg && pg.seo?.title) || (post && post.seo?.title) || (name ? `${name} · ${S.storeName}` : home?.seo?.title || S.storeName);
    const desc = String((p ? p.seoDesc || p.description : c ? c.description : pg ? pg.seo?.description : post ? post.seo?.description || post.excerpt : kind === 'blog' ? S.blogIntro : '') || home?.seo?.description || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const url = location.href.split('?carrito')[0];
    const img = abs((p && p.image) || (post && (post.image || post.cover)) || S.socialImage);
    document.title = title;
    meta('name', 'description', desc);
    meta('property', 'og:title', title); meta('property', 'og:description', desc); meta('property', 'og:image', img); meta('property', 'og:url', url);
    meta('property', 'og:type', p ? 'product' : post ? 'article' : 'website'); meta('property', 'og:site_name', S.storeName); meta('property', 'og:locale', 'es_CO');
    meta('name', 'twitter:card', img ? 'summary_large_image' : 'summary');
    // Las páginas con datos del cliente no se indexan.
    meta('name', 'robots', PRIVATE.includes(kind) ? 'noindex, nofollow' : '');
    const data = [];
    if (!kind) data.push({ '@type': 'OnlineStore', name: S.storeName, url, ...(S.logoImage ? { logo: abs(S.logoImage) } : {}), ...(desc ? { description: desc } : {}) });
    if (p) {
      const r = priceRange(p); const rs = state.apps?.reviews?.installed ? (state.reviews || []).filter(x => x.productId === p.id && x.status === 'aprobada') : [];
      const offer = { priceCurrency: S.currency || 'COP', availability: 'https://schema.org/' + (totalStock(p) > 0 ? 'InStock' : 'OutOfStock'), url };
      data.push({ '@type': 'Product', name: p.title, description: String(p.description || '').slice(0, 500), image: [p.image, ...(p.images || []).map(i => i.src)].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 6).map(abs), ...(p.sku ? { sku: p.sku } : {}), ...(p.vendor ? { brand: { '@type': 'Brand', name: p.vendor } } : {}),
        offers: r.max > r.min ? { '@type': 'AggregateOffer', lowPrice: r.min, highPrice: r.max, offerCount: p.variants.length, ...offer } : { '@type': 'Offer', price: r.min, ...offer },
        ...(rs.length ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: (rs.reduce((s, x) => s + x.stars, 0) / rs.length).toFixed(1), reviewCount: rs.length } } : {}) });
      const col = state.collections.find(x => x.id === p.collection); const base = location.href.split('#')[0] + '#/tienda';
      data.push({ '@type': 'BreadcrumbList', itemListElement: [['Inicio', base], col && [col.title, base + '/coleccion/' + col.id], [p.title, url]].filter(Boolean).map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })) });
    }
    let s = document.getElementById('nx-ld');
    if (!data.length) s?.remove();
    else { if (!s) { s = document.createElement('script'); s.type = 'application/ld+json'; s.id = 'nx-ld'; document.head.appendChild(s); } s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': data }); }
  }, [path, preview, live, state.settings.storeName]); // eslint-disable-line react-hooks/exhaustive-deps
}
