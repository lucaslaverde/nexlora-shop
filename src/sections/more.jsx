// Secciones adicionales para armar páginas sin código: carrusel, equipo con fotos, cifras, comparación,
// contacto con mapa, producto destacado, banners dobles, cinta animada, historia y entradas del blog.
import React, { useContext, useEffect, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { publishedPosts, safeLink } from '../blog.js';
import { PostCard } from '../storefront/Blog.jsx';
import { T, Img, Btn, ShopCtx, EditCtx, useSectionId } from './registry.jsx';
import { totalStock, hasVariants } from '../commerce/pricing.js';
import { adventHidesSlideshow } from './prestige.jsx';

const U = (id, w = 1600, h = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&auto=format&q=75`;

function Slideshow({ s }) {
  const { state, server } = useStore();
  const items = s.items || [];
  const [i, setI] = useState(0);
  const { editing } = useContext(EditCtx);
  // Mientras haya un calendario de adviento activo en la portada, el carrusel se esconde (como en Shopify).
  // Solo el carrusel de la portada se esconde durante el calendario (no el de otras páginas).
  const secId = useSectionId();
  const onHome = !!state.pages?.find(p => p.kind === 'inicio')?.sections?.some(x => x.id === secId);
  const blocked = onHome && adventHidesSlideshow(state, server);
  useEffect(() => {
    if (editing || items.length < 2 || !(s.seconds > 0)) return;
    const t = setInterval(() => setI(x => (x + 1) % items.length), s.seconds * 1000);
    return () => clearInterval(t);
  }, [items.length, s.seconds, editing]);
  const h = { bajo: '48vh', medio: '64vh', alto: '82vh', 'pantalla completa': '100vh' }[s.height] || '64vh';
  if (!items.length || (blocked && !editing)) return null;
  // En el editor no se monta encima del calendario: solo avisa que está escondido (igual que en la tienda).
  if (blocked) return <div className="pz-note pz-note-slide">Carrusel de banners escondido mientras el calendario de adviento esté activo. Aparece solo cuando termine (o apaga «Esconder el carrusel» en el calendario).</div>;
  // Alto «automatico»: la foto manda (banners diseñados con el texto adentro, como en Shopify).
  const auto = s.height === 'automatico';
  const pic = it => <picture>{it.mobileImage && <source media="(max-width: 699px)" srcSet={it.mobileImage} />}<img src={it.image} alt={it.title || ''} /></picture>;
  return (
    <div className={'sf-slides' + (auto ? ' auto' : '')} style={auto ? undefined : { minHeight: s.height === 'pantalla completa' ? h : `min(${h}, 760px)` }}>
      {items.map((it, k) => (
        <div key={k} className={'sf-slide' + (k === i ? ' on' : '')} aria-hidden={k !== i}>
          {it.image && (it.link && !it.button ? <a href={safeLink(it.link, '#/tienda')} className="sf-slide-link">{pic(it)}</a> : pic(it))}
          {(s.overlay ?? 35) > 0 && <div className="sf-slide-ov" style={{ opacity: (s.overlay ?? 35) / 100 }} />}
          <div className={'sf-wrap sf-slide-in align-' + (s.align || 'centro')}>
            <T path={['items', k, 'eyebrow']} as="p" className="sf-eyebrow" />
            <T path={['items', k, 'title']} as="h2" className="sf-h1" />
            <T path={['items', k, 'text']} as="p" className="sf-lead" />
            {it.button && <a className="sf-btn light" href={safeLink(it.link, '#/tienda')}>{it.button}</a>}
          </div>
        </div>
      ))}
      {items.length > 1 && <>
        <button className="sf-slide-nav prev" onClick={() => setI((i - 1 + items.length) % items.length)} aria-label="Anterior">‹</button>
        <button className="sf-slide-nav next" onClick={() => setI((i + 1) % items.length)} aria-label="Siguiente">›</button>
        <div className="sf-slide-dots">{items.map((_, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Ir a la diapositiva ${k + 1}`} />)}</div>
      </>}
    </div>
  );
}

function Team({ s }) {
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2 center" />
      <T k="subtitle" as="p" className="sf-muted center" />
      <div className="sf-grid sf-team" style={{ '--cols': Math.min(4, s.items?.length || 3) }}>
        {(s.items || []).map((it, k) => (
          <div key={k} className="sf-person">
            <Img src={it.image} alt={it.name} className={'sf-person-img ' + (s.round ? 'round' : '')} />
            <T path={['items', k, 'name']} as="h3" />
            <T path={['items', k, 'role']} as="p" className="sf-eyebrow" />
            <T path={['items', k, 'bio']} as="p" className="sf-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Stats({ s }) {
  return (
    <div className="sf-wrap">
      <T k="title" as="h2" className="sf-h2 center" />
      <div className="sf-stats" style={{ '--cols': Math.min(4, s.items?.length || 3) }}>
        {(s.items || []).map((it, k) => <div key={k}><T path={['items', k, 'value']} as="b" /><T path={['items', k, 'label']} as="span" /></div>)}
      </div>
    </div>
  );
}

function Comparison({ s }) {
  const mark = v => (/^(si|sí|✓|x|yes)$/i.test(String(v).trim()) ? <span className="yes">✓</span> : /^(no|—|-|✗)$/i.test(String(v).trim()) ? <span className="no">✕</span> : v);
  return (
    <div className="sf-wrap sf-narrow">
      <T k="title" as="h2" className="sf-h2 center" />
      <table className="sf-compare">
        <thead><tr><th /><th className="us"><T k="us" /></th><th><T k="them" /></th></tr></thead>
        <tbody>{(s.items || []).map((it, k) => <tr key={k}><td><T path={['items', k, 'feature']} /></td><td className="us">{mark(it.us)}</td><td>{mark(it.them)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Contact({ s }) {
  const { state } = useStore();
  const S = state.settings;
  const wa = String(S.checkout?.whatsapp || '').replace(/\D/g, '');
  const place = s.map || [S.legal?.address, S.legal?.city || 'Medellín', 'Colombia'].filter(Boolean).join(', ');
  return (
    <div className="sf-wrap sf-contact">
      <div>
        <T k="title" as="h2" className="sf-h2" />
        <T k="text" as="p" className="sf-lead" />
        <dl>
          {(s.address || S.legal?.address) && <><dt>Dirección</dt><dd>{s.address || [S.legal.address, S.legal.city].filter(Boolean).join(', ')}</dd></>}
          {s.hours && <><dt>Horario</dt><dd style={{ whiteSpace: 'pre-line' }}>{s.hours}</dd></>}
          {(s.email || S.legal?.email) && <><dt>Correo</dt><dd><a href={'mailto:' + (s.email || S.legal.email)}>{s.email || S.legal.email}</a></dd></>}
          {wa.length >= 10 && <><dt>WhatsApp</dt><dd><a href={'https://wa.me/' + wa} target="_blank" rel="noopener noreferrer">+{wa}</a></dd></>}
        </dl>
        {wa.length >= 10 && <a className="sf-btn" href={'https://wa.me/' + wa} target="_blank" rel="noopener noreferrer">Escríbenos por WhatsApp</a>}
      </div>
      {s.showMap !== false && <iframe className="sf-map" title="Mapa" loading="lazy" referrerPolicy="no-referrer" src={`https://maps.google.com/maps?q=${encodeURIComponent(place)}&z=14&output=embed`} />}
    </div>
  );
}

function Spotlight({ s }) {
  const { state } = useStore();
  const shop = useContext(ShopCtx);
  const p = state.products.find(x => x.id === s.productId) || state.products.find(x => x.status === 'activo');
  if (!p) return <div className="sf-wrap"><div className="sf-img-ph">Elige un producto</div></div>;
  const stock = totalStock(p);
  return (
    <div className={'sf-wrap sf-spot ' + (s.side === 'derecha' ? 'rev' : '')}>
      <Img src={p.image} alt={p.title} className="sf-spot-img" />
      <div>
        <T k="eyebrow" as="p" className="sf-eyebrow" />
        <h2 className="sf-h2">{s.title || p.title}</h2>
        <div className="sf-price" style={{ fontSize: 24 }}>{money(p.price, state.settings)} {p.compareAt > p.price && <s>{money(p.compareAt, state.settings)}</s>}</div>
        <p className="sf-lead">{s.text || p.description?.slice(0, 220)}</p>
        <div className="sf-row">
          {hasVariants(p) || !stock ? null : <button className="sf-btn" onClick={() => shop.add?.(p, 1)}>Agregar al carrito</button>}
          <a className={'sf-btn' + (hasVariants(p) || !stock ? '' : ' ghost')} href={'#/tienda/producto/' + p.slug}>{hasVariants(p) ? 'Elegir opciones' : 'Ver detalles'}</a>
        </div>
      </div>
    </div>
  );
}

function SplitBanners({ s }) {
  return (
    <div className="sf-wrap sf-split" style={{ '--cols': Math.min(3, s.items?.length || 2) }}>
      {(s.items || []).map((it, k) => (
        <a key={k} className="sf-split-item" href={safeLink(it.link, '#/tienda')}>
          {it.image && <img src={it.image} alt="" loading="lazy" />}
          <span className="sf-split-ov" />
          <span className="sf-split-t"><T path={['items', k, 'title']} as="b" /><T path={['items', k, 'button']} as="em" /></span>
        </a>
      ))}
    </div>
  );
}

function Marquee({ s }) {
  const words = String(s.text || '').split('·').map(x => x.trim()).filter(Boolean);
 const row = <span>{words.map((w, k) => <React.Fragment key={k}>{s.style === 'linea' ? <b className="pz-w">{w}</b> : <>{w}<i aria-hidden="true">✦</i></>}</React.Fragment>)}</span>;
  return <div className={'sf-marquee' + (s.style === 'linea' ? ' pz-marquee' : '')} style={{ '--speed': (s.speed || 30) + 's' }} aria-label={words.join(', ')}><div>{row}{row}{row}</div></div>;
}

function Timeline({ s }) {
  return (
    <div className="sf-wrap sf-narrow">
      <T k="title" as="h2" className="sf-h2 center" />
      <ol className="sf-timeline">{(s.items || []).map((it, k) => <li key={k}><T path={['items', k, 'year']} as="b" /><div><T path={['items', k, 'title']} as="h3" /><T path={['items', k, 'text']} as="p" className="sf-muted" /></div></li>)}</ol>
    </div>
  );
}

export { postUrl, publishedPosts } from '../blog.js';
function BlogPosts({ s }) {
  const { state } = useStore();
  const posts = publishedPosts(state).filter(p => !s.tag || (p.tags || []).includes(s.tag)).slice(0, Number(s.count) || 3);
  return (
    <div className="sf-wrap">
      <div className="sf-head row-between"><T k="title" as="h2" className="sf-h2" /><a className="sf-link" href="#/tienda/blog">Ver todo →</a></div>
      {posts.length ? <div className="sf-grid" style={{ '--cols': Math.min(3, posts.length) }}>{posts.map(p => <PostCard key={p.id} p={p} />)}</div> : <div className="sf-img-ph" style={{ minHeight: 120 }}>Publica tu primera entrada en Contenido → Blog</div>}
    </div>
  );
}

const items = (sub, blank) => ({ key: 'items', label: 'Elementos', type: 'items', sub, blank });
export const MORE_SECTIONS = {
  slideshow: {
    name: 'Carrusel de banners', cat: 'Destacado', C: Slideshow, pad: [0, 0],
    fields: [items([{ key: 'title', label: 'Título' }, { key: 'eyebrow', label: 'Antetítulo' }, { key: 'text', label: 'Texto' }, { key: 'button', label: 'Botón' }, { key: 'link', label: 'Enlace', type: 'link' }, { key: 'image', label: 'Imagen para PC', type: 'image' }, { key: 'mobileImage', label: 'Imagen para celular (opcional)', type: 'image' }], { title: 'Nueva diapositiva', eyebrow: '', text: '', button: 'Ver más', link: '#/tienda/coleccion/todo', image: U('1441986300917-64674bd600d8') }),
      { key: 'seconds', label: 'Cambiar cada (segundos, 0 = manual)', type: 'range', min: 0, max: 12 }, { key: 'height', label: 'Alto', type: 'select', options: ['bajo', 'medio', 'alto', 'pantalla completa', 'automatico'] }, { key: 'align', label: 'Alineación', type: 'select', options: ['izquierda', 'centro'] }, { key: 'overlay', label: 'Oscurecer imagen (%)', type: 'range', min: 0, max: 90 }],
    defaults: { seconds: 6, height: 'medio', align: 'centro', overlay: 35, items: [
      { eyebrow: 'Nuevo', title: 'Colección de temporada', text: 'Lo más nuevo, recién llegado.', button: 'Comprar ahora', link: '#/tienda/coleccion/todo', image: U('1441986300917-64674bd600d8') },
      { eyebrow: 'Solo esta semana', title: 'Envío gratis en tu pedido', text: 'Aprovecha antes de que se acabe.', button: 'Ver productos', link: '#/tienda/coleccion/todo', image: U('1472851294608-062f824d29cc') }] },
  },
  team: {
    name: 'Equipo / personas con foto', cat: 'Contenido', C: Team,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'subtitle', label: 'Subtítulo', type: 'text' }, { key: 'round', label: 'Fotos redondas', type: 'toggle' },
      items([{ key: 'name', label: 'Nombre' }, { key: 'role', label: 'Cargo' }, { key: 'bio', label: 'Descripción', type: 'textarea' }, { key: 'image', label: 'Foto', type: 'image' }], { name: 'Nombre', role: 'Cargo', bio: '', image: U('1494790108377-be9c29b29330', 600, 600) })],
    defaults: { title: 'Quiénes estamos detrás', subtitle: 'Personas reales que hacen posible cada pedido.', round: true, items: [
      { name: 'Ana', role: 'Fundadora', bio: 'Diseña cada producto y responde tus mensajes.', image: U('1494790108377-be9c29b29330', 600, 600) },
      { name: 'Carlos', role: 'Producción', bio: 'Se asegura de que todo salga perfecto.', image: U('1507003211169-0a1dd7228f2d', 600, 600) },
      { name: 'Laura', role: 'Envíos', bio: 'Empaca con cariño y despacha a tiempo.', image: U('1438761681033-6461ffad8d80', 600, 600) }] },
  },
  stats: {
    name: 'Cifras / logros', cat: 'Confianza', C: Stats,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, items([{ key: 'value', label: 'Cifra' }, { key: 'label', label: 'Descripción' }], { value: '100+', label: 'Algo que lograste' })],
    defaults: { title: 'En números', items: [{ value: '+1.200', label: 'clientes felices' }, { value: '4,9 ★', label: 'calificación promedio' }, { value: '48 h', label: 'promedio de entrega' }, { value: '32', label: 'departamentos con envío' }] },
  },
  comparison: {
    name: 'Tabla comparativa', cat: 'Confianza', C: Comparison,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'us', label: 'Columna 1 (tú)', type: 'text' }, { key: 'them', label: 'Columna 2', type: 'text' }, items([{ key: 'feature', label: 'Característica' }, { key: 'us', label: 'Tú (sí / no / texto)' }, { key: 'them', label: 'Otros (sí / no / texto)' }], { feature: 'Característica', us: 'sí', them: 'no' })],
    defaults: { title: '¿Por qué nosotros?', us: 'Nosotros', them: 'Otros', items: [{ feature: 'Hecho en Colombia', us: 'sí', them: 'no' }, { feature: 'Garantía', us: '6 meses', them: '30 días' }, { feature: 'Atención por WhatsApp', us: 'sí', them: 'no' }, { feature: 'Pago contra entrega', us: 'sí', them: 'no' }] },
  },
  contact: {
    name: 'Contacto con mapa', cat: 'Contenido', C: Contact,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'address', label: 'Dirección (vacío = la de tus datos legales)', type: 'text' }, { key: 'hours', label: 'Horario', type: 'textarea' }, { key: 'email', label: 'Correo (vacío = el de tus datos legales)', type: 'text' }, { key: 'map', label: 'Lugar en el mapa (vacío = tu dirección)', type: 'text' }, { key: 'showMap', label: 'Mostrar mapa', type: 'toggle' }],
    defaults: { title: 'Hablemos', text: 'Escríbenos por WhatsApp o visítanos. Respondemos el mismo día.', address: '', hours: 'Lunes a viernes: 8:00 a. m. – 6:00 p. m.\nSábados: 9:00 a. m. – 1:00 p. m.', email: '', map: '', showMap: true },
  },
  spotlight: {
    name: 'Producto destacado (comprar aquí)', cat: 'Productos', C: Spotlight,
    fields: [{ key: 'productId', label: 'Producto', type: 'product' }, { key: 'eyebrow', label: 'Antetítulo', type: 'text' }, { key: 'title', label: 'Título (vacío = nombre del producto)', type: 'text' }, { key: 'text', label: 'Texto (vacío = descripción)', type: 'textarea' }, { key: 'side', label: 'Foto a la', type: 'select', options: ['izquierda', 'derecha'] }],
    defaults: { productId: '', eyebrow: 'El favorito', title: '', text: '', side: 'izquierda' },
  },
  'split-banners': {
    name: 'Banners lado a lado', cat: 'Destacado', C: SplitBanners,
    fields: [items([{ key: 'title', label: 'Título' }, { key: 'button', label: 'Texto del enlace' }, { key: 'link', label: 'Enlace', type: 'link' }, { key: 'image', label: 'Imagen', type: 'image' }], { title: 'Nuevo banner', button: 'Ver →', link: '#/tienda', image: U('1523275335684-37898b6baf30', 1000, 800) })],
    defaults: { items: [{ title: 'Para la casa', button: 'Ver colección →', link: '#/tienda/coleccion/todo', image: U('1484101403633-562f891dc89a', 1000, 800) }, { title: 'Para regalar', button: 'Ver ideas →', link: '#/tienda/coleccion/todo', image: U('1513885535751-8b9238bd345a', 1000, 800) }] },
  },
  marquee: {
    name: 'Cinta de texto animada', cat: 'Marketing', C: Marquee, pad: [14, 14],
    fields: [{ key: 'text', label: 'Frases (separa con ·)', type: 'text' }, { key: 'speed', label: 'Lentitud (segundos por vuelta)', type: 'range', min: 10, max: 80 }, { key: 'style', label: 'Estilo', type: 'select', options: ['estrella', 'linea'] }],
    defaults: { text: 'Envío a toda Colombia · Pago contra entrega · Garantía · Hecho con amor', speed: 30, _scheme: 'Esquema 3 (oscuro)' },
  },
  timeline: {
    name: 'Historia / línea de tiempo', cat: 'Contenido', C: Timeline,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, items([{ key: 'year', label: 'Año o fecha' }, { key: 'title', label: 'Título' }, { key: 'text', label: 'Texto', type: 'textarea' }], { year: '2026', title: 'Hito', text: '' })],
    defaults: { title: 'Nuestra historia', items: [{ year: '2024', title: 'La idea', text: 'Todo empezó en casa, con una sola máquina.' }, { year: '2025', title: 'Primeros clientes', text: 'Los primeros pedidos llegaron por WhatsApp.' }, { year: '2026', title: 'La tienda', text: 'Abrimos nuestra tienda en línea para todo el país.' }] },
  },
  'blog-posts': {
    name: 'Entradas del blog', cat: 'Contenido', C: BlogPosts,
    fields: [{ key: 'title', label: 'Título', type: 'text' }, { key: 'count', label: 'Cuántas', type: 'range', min: 1, max: 9 }, { key: 'tag', label: 'Solo con la etiqueta (opcional)', type: 'text' }],
    defaults: { title: 'Del blog', count: 3, tag: '' },
  },
};
