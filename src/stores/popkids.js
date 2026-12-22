// Tienda POP KIDS: copia de la tienda REAL popkids.com.co (Shopify, tema Prestige).
// Catálogo, fotos por color, colecciones y fichas salen de src/stores/popkids-catalog.js, que se
// genera con scripts/popkids (lee solo lo público de la tienda; no usa llaves).
// Ojo: el inventario es provisional (la tienda pública solo dice disponible/agotado) y no hay
// pedidos ni clientes inventados.
import { uid } from '../seed.js';
import { pkProducts, pkCollections } from './popkids-catalog.js';
import { pkAboutPage as AB } from './popkids-about.js';
import { PRESTIGE_TEMPLATE, PRESET_TEMPLATES } from '../storefront/productTemplates.js';

// El icono de la pestaña es la «O» verde, como en popkids.com.co (no el logo completo).
export const POPKIDS_FAVICON = 'https://cdn.shopify.com/s/files/1/0816/4995/9165/files/REVISAR-SI-SE-VE.png?v=1778727056&width=96';
// Ruleta de POP (19 dic 2026): azul turquesa, blanco y verde POP, a los 6 s o al bajar el 40 %.
export const popRuleta = g => ({
  ...g, name: 'Ruleta de bienvenida POP', active: true, ask: 'antes', spinColor: '#298421', frequency: '7-dias', position: 'centro',
  trigger: { type: 'tiempo-scroll', seconds: 6, scroll: 40 },
  texts: { title: 'Gira y gana', subtitle: 'Déjanos tus datos y descubre tu descuento', cta: 'Girar', win: '¡Ganaste {{premio}}!', lose: 'Esta vez no salió, pero tienes envío gratis desde $250.000.', claim: 'Recibir mi código', birthday: 'Tendrás un regalo en tu mes de cumpleaños', teaser: 'Hasta 25%' },
  prizes: [
    { id: 'p1', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 50, color: '#4fb6d3' },
    { id: 'p2', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 25, color: '#ffffff' },
    { id: 'p3', label: '25 % OFF', kind: 'porcentaje', value: 25, weight: 25, color: '#298421' },
    { id: 'p4', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 0, color: '#4fb6d3' },
    { id: 'p5', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 0, color: '#ffffff' },
    { id: 'p6', label: '25 % OFF', kind: 'porcentaje', value: 25, weight: 0, color: '#298421' },
  ],
  codeDays: 15, minSubtotal: 0, stats: { views: 0, plays: 0, wins: 0, leads: 0, redeemed: 0, revenue: 0 },
});
export const POPKIDS_VERSION = 'popkids-real-5';
// Fotos desde el CDN de Shopify: popkids.com.co/cdn a veces no responde y el logo quedaba en blanco.
const CDN = 'https://cdn.shopify.com/s/files/1/0816/4995/9165/files/';
const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });

// Tema actual: como el Prestige de popkids.com.co (Montserrat, títulos y botones en mayúsculas
// espaciadas, botones negros rectos, fondo blanco, tarjetas centradas que muestran la espalda).
export const POPKIDS_THEME = {
  name: 'POP KIDS · Prestige', desc: 'Copia del tema de popkids.com.co',
  primary: '#000000', accent: '#10bf00', background: '#ffffff', surface: '#ffffff', text: '#000000', muted: '#6b6b6b', badgeColor: '#10bf00',
  headingFont: 'Montserrat', bodyFont: 'Montserrat', headingWeight: 500, headingCase: 'mayusculas', letterSpacing: 0.16, headingScale: 0.9, bodySize: 14,
  radius: 0, width: 1360, buttonStyle: 'relleno', buttonShape: 'recto', buttonCase: 'mayusculas',
  cardStyle: 'plano', imageRatio: 'vertical', imageFit: 'contener', cardHover: 'segunda-foto', cardAlign: 'centro', quickAdd: false, showVendor: false,
  headerLayout: 'logo-izquierda', headerStyle: 'fondo', density: 'amplio', glass: false, schemes: null,
  customCss: '.sf-card-alt{object-fit:contain;background:#fff}.sf-card-img{background:#fff}.sf-card .sf-btn,.sf-card .sf-var-hint,.sf-card .sf-stock-hint,.sf-card .sf-badge{display:none}.sf-card-sw{justify-content:center}.sec-featured .sf-head{text-align:center}.sec-featured .sf-head .sf-h2{font-weight:400}.sec-faq .sf-h2{text-transform:none;letter-spacing:0;font-size:22px;font-weight:500}.sec-faq summary{justify-content:center}.sf-card-title{text-transform:uppercase;letter-spacing:.14em;font-size:11px}.sf-price{font-size:11px;letter-spacing:.1em}.sf-btn{letter-spacing:.18em;font-size:12px;font-weight:400}.sf-nav a{text-transform:uppercase;letter-spacing:.16em;font-size:11px}',
};


export function popkidsState(base) {
  const st = structuredClone(base);
  st._template = POPKIDS_VERSION;
  st.products = structuredClone(pkProducts);
  st.collections = structuredClone(pkCollections);
  st.theme = structuredClone(POPKIDS_THEME);
  st.savedThemes = [];
  // Ficha como la de Prestige para todas las prendas (se puede cambiar en Tienda online → Plantillas).
  st.productTemplates = [{ ...structuredClone(PRESTIGE_TEMPLATE), id: 'default', name: 'Predeterminada (como Prestige)' }, ...structuredClone(PRESET_TEMPLATES.filter(t => !['default', 'tp-prestige'].includes(t.id)))];
  Object.assign(st.settings, {
    storeName: 'POP KIDS', email: 'Help@popkids.com.co', currency: 'COP',
    logoImage: CDN + 'LOGO-NEGRO-_1.png?width=400', favicon: POPKIDS_FAVICON,
  });
  st.settings.checkout = { ...(st.settings.checkout || {}), whatsapp: '573011176650' };
  // Avisos en la página como los de popkids.com.co (esperan mientras la ruleta está abierta).
  st.apps = { ...(st.apps || {}), avisos: { installed: true, max: 5 } };
  st.settings.shipping = { ...(st.settings.shipping || {}), freeFrom: 250000 };
  st.discounts = [];
  st.giftCards = [];
  // Sin datos inventados: la tienda empieza limpia.
  for (const k of ['orders', 'customers', 'conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend', 'suppliers', 'purchaseOrders', 'formSubmissions']) st[k] = [];
  // Ruleta de bienvenida como la de popkids.com.co: datos dentro de la ruleta, 10/15/25 % y regalo flotante.
  st.games = (st.games || []).map(g => (g.type === 'ruleta' ? popRuleta(g) : { ...g, active: false }));
  // Nada de popups con descuentos que POP KIDS no ofrece (se activan desde Marketing si los quieren).
  st.forms = (st.forms || []).map(f => ({ ...f, active: false }));
  const sub = (label, items) => ({ label, link: '#/tienda/coleccion/' + items[0][1], children: items.slice(1).map(([l, h]) => ({ label: l, link: '#/tienda/coleccion/' + h })) });
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [
    sub('Niño', [['Ver todo', 'ninos'], ['Camisetas', 'nino-camiseta-deportiva'], ['Buzos', 'nino-buzo-con-capota'], ['Pantalones', 'nino-pantalon-bota-recta'], ['Pantalonetas de baño', 'nino-pantaloneta-de-bano'], ['Pantalonetas deportivas', 'pantaloneta-deportiva']]),
    sub('Niña', [['Ver todo', 'nina'], ['Vestidos deportivos', 'vestidos-deportivo-nina'], ['Vestidos de baño', 'nina-vestido-de-bano'], ['Faldas', 'nina-vestido-manga-corta-tutu'], ['Enterizos', 'nina-enterizo'], ['Buzos', 'nina-buzo-cuello-redondo'], ['Camisetas', 'nina-camisa-oversize'], ['Sets', 'sets'], ['Chaquetas', 'nina-chaqueta'], ['Pantalones', 'nina-pantalon'], ['Jogger', 'nina-jogger'], ['Leggins', 'leggins'], ['Salida de baño', 'nina-salida-de-bano']]),
    { label: 'Quiénes somos', link: '#/tienda/p/quienes-somos' }, { label: 'Contáctanos', link: '#/tienda/p/contacto' },
  ].map(m => (m.children ? { ...m, children: m.children.filter(c => pkCollections.some(x => '#/tienda/coleccion/' + x.id === c.link)) } : m)) }];
  const byslug = x => pkProducts.find(p => p.slug === x);
  const img = (slug, re) => (byslug(slug)?.images || []).find(i => re.test(i.src))?.src || byslug(slug)?.image || '';
  const look = (slug, re, x, y) => ({ image: img(slug, re), product: byslug(slug)?.id || '', x, y });
  const ADV = { eyebrow: 'Navidad POP', title: '20 días de regalos POP', start: '2026-12-05', total: 20, button: 'Abrir el regalo de hoy' };
  const footerCfg = { layout: 'prestige', text: '', newsletterTitle: 'Suscríbete a nuestro boletín', helpTitle: '¿Necesitas ayuda?', help: 'Help@popkids.com.co\n+57 301 1176650', instagram: 'https://www.instagram.com/popkidscol/',
    columns: [{ title: 'Menú principal', links: 'Niño=#/tienda/coleccion/ninos, Niña=#/tienda/coleccion/nina, Quiénes somos, Contáctanos' }, { title: 'Política', links: 'Cambios y devoluciones, Envíos, Términos y condiciones, Privacidad, Tratamiento de datos' }] };
  const headerCfg = { logo: 'POP KIDS', sticky: true, layout: 'prestige', logoWidth: 125 };
  const homeSecs = [
    s('announcement', { text: 'OBTÉN ENVÍO GRATUITO EN PEDIDOS SUPERIORES A $250.000. COMPRA AHORA', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', headerCfg),
    // Calendario de adviento: se muestra solo del 5 al 24 de diciembre y mientras tanto esconde el carrusel.
    s('advent', { ...ADV, text: 'Cada día se abre un regalo nuevo con una prenda POP en descuento, solo por ese día.', link: '#/tienda/p/adviento', hideSlideshow: true, _pt: 50, _pb: 50 }),
    // Carrusel de banners: cada diapositiva tiene foto para PC y otra para celular.
    s('slideshow', { seconds: 6, height: 'automatico', align: 'centro', overlay: 0, items: [{ title: 'Navidad POP', eyebrow: '', text: '', button: '', link: '#/tienda/coleccion/nina', image: CDN + 'Artboard_10.png?v=1792700483&width=2000', mobileImage: CDN + 'Artboard_28.png?v=1792700483&width=900' }] }),
    s('marquee', { text: 'WE MOVE TOGETHER · WE MOVE TOGETHER · WE MOVE TOGETHER · WE MOVE TOGETHER · WE MOVE TOGETHER · WE MOVE TOGETHER', speed: 45, style: 'linea', _pt: 16, _pb: 16 }),
    s('featured', { title: '', subtitle: '', collection: 'vestidos-deportivo-nina', count: 4, columns: 4, button: 'Ver más', _pt: 50 }),
    s('collection-banners', { height: 100, items: [
      { title: 'Niña', link: '#/tienda/coleccion/nina', image: CDN + 'BANNER-NINA.png?width=1600', mobileImage: CDN + 'BANNER-NINA.png?width=800' },
      { title: 'Niño', link: '#/tienda/coleccion/ninos', image: CDN + 'BANNER-NINO.png?width=1600', mobileImage: CDN + 'BANNER-NINO.png?width=800' },
    ] }),
    s('featured', { title: 'Niño', subtitle: '', collection: 'ninos', count: 4, columns: 4, button: 'Ver más' }),
    s('shop-look', { title: 'Cosmic', text: 'Así como las estrellas forman constelaciones en el cielo; cada movimiento, cada gesto de confianza y cada acto de inspiración, suma a un universo lleno de energía positiva. Moverse es el primer paso para sentirse fuerte, sano y lleno de vida.\nBrillar es reconocer la propia luz. Inspirar es compartirla y encender la de otros.\nTú historia también puede ser una estrella que guíe a otros.',
      items: [look('buzo-con-capota-nino-apolo', /APOLO1/i, 22, 30), look('buzo-nina-cosmic', /ROSADO1/i, 30, 34)] }),
    s('media-text', { video: 'https://cdn.shopify.com/videos/c/vp/7e5aed1c94e0470e9158287e4398670c/7e5aed1c94e0470e9158287e4398670c.HD-1080p-7.2Mbps-98562622.mp4?v=0', image: '', title: 'En POP KIDS creemos que el movimiento nos une',
      text: 'No se trata solo de correr, saltar o jugar, se trata de sentirnos vivos, seguros y libres.\n\nCada paso, cada juego, cada risa nos hace más fuertes juntos.\n\nPorque cuando nos movemos, crecemos.\nCuando nos movemos, brillamos.\nY cuando estamos juntos, somos imparables.', button: 'Síguenos en Instagram', link: 'https://www.instagram.com/popkidscol/', side: 'izquierda' }),
    s('featured', { title: 'Conjuntos', subtitle: '', collection: 'sets', count: 4, columns: 4, button: 'Ver más' }),
    s('icon-row', { items: [{ icon: 'envio', text: 'Envíos gratis a nivel nacional' }, { icon: 'escudo', text: 'Compra con tranquilidad' }, { icon: 'candado', text: 'Pagos 100% seguros y sistema de crédito' }], _bg: '#f7f7f7' }),
    s('footer', footerCfg),
  ];
  const page = (id, title, slug, secs, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  const header = () => [s('announcement', { text: 'OBTÉN ENVÍO GRATUITO EN PEDIDOS SUPERIORES A $250.000. COMPRA AHORA', dynamic: true }), s('header', headerCfg)];
  const footer = () => s('footer', footerCfg);
  // Los 20 regalos del calendario real (prenda y color de cada día). Los códigos y % de descuento los
  // escribe POP KIDS en Tienda online → Páginas → Calendario (no se copian: no son públicos).
  const advDays = [{"slug": "enterizo-candy", "color": "Popsicle"}, {"slug": "prueba-vestido-tutu-candy", "color": "Seashell"}, {"slug": "falda-sunset", "color": "Sunset"}, {"slug": "leggins-nina-candy", "color": "Lilac"}, {"slug": "buzo-candy", "color": "Soda"}, {"slug": "chaqueta-nina-astro", "color": "Azul"}, {"slug": "pantaloneta-de-bano-nautilus", "color": "Mediterranean"}, {"slug": "pantalon-nina-cosmic", "color": "Astro Azul"}, {"slug": "buzo-nina-cosmic", "color": "Interestelar Rosado"}, {"slug": "vestido-deportivo-manga-larga-cosmic", "color": "Zodiac"}, {"slug": "buzo-con-capota-nino-apolo", "color": ""}, {"slug": "vestido-deportivo-manga-larga-candy", "color": "Tangerine"}, {"slug": "prueba-vestido-tutu-cosmic", "color": "Zodiac"}, {"slug": "jogger-nina-cosmic", "color": "Interestelar Morado"}, {"slug": "agrupado-chaqueta-nina-candy", "color": "Marshmallow"}, {"slug": "agrupado-jogger-nina-candy", "color": "Candy"}, {"slug": "prueba-vestido-de-bano-ml-nautilus", "color": "Reef"}, {"slug": "pantalon-nina-candy", "color": "Banana"}, {"slug": "enterizo-candy", "color": "Banana"}, {"slug": "prueba-vestido-tutu-candy", "color": "Bubblegum"}].map(d => ({ product: byslug(d.slug)?.id || '', color: d.color || '', code: '', pct: '' }));
  st.pages = [
    page('home', 'Inicio', '', homeSecs, { title: 'POP KIDS — ropa deportiva para niños y niñas', description: 'Movimiento, color y comodidad para cada aventura. Ropa deportiva colombiana para niños y niñas.' }),
    page('pg-adviento', 'Calendario de adviento', 'adviento', [...header(), s('advent-calendar', { ...ADV, text: 'Abre un regalo nuevo cada día, del 5 al 24 de diciembre.', days: advDays,
      steps: 'Abre el regalo del día: Cada día se destapa un regalo nuevo. Solo se puede abrir el de hoy.\nDescubre la prenda: Adentro hay una prenda POP con un descuento especial solo por ese día.\nUsa tu código al pagar: Al pagar, escribe el código del regalo en la casilla «Código de descuento» y toca «Aplicar». Vale solo ese día.',
      terms: 'Cada regalo es válido solo el día indicado, de 00:00 a 23:59 (hora de Colombia), en las prendas seleccionadas y hasta agotar existencias. Un código por compra; no se acumula con otros descuentos ni códigos.' }),
      s('icon-row', { items: [{ icon: 'envio', text: 'Envíos gratis a nivel nacional' }, { icon: 'escudo', text: 'Compra con tranquilidad' }, { icon: 'candado', text: 'Pagos 100% seguros y sistema de crédito' }], _bg: '#f7f7f7' }), footer()], { title: 'Calendario de adviento — POP KIDS', description: '20 días de regalos POP.' }),
    page('pg-quienes', 'Quiénes somos', 'quienes-somos', [...header(),
      s('slideshow', { seconds: 0, height: 'automatico', align: 'centro', overlay: 0, items: [{ title: 'Quiénes somos', eyebrow: '', text: '', button: '', link: '', image: CDN + 'QUIENES-SOMOS-BANNER.png?v=1781579371&width=2000', mobileImage: CDN + 'QUIENES-SOMOS-BANNER.png?v=1781579371&width=900' }] }),
      s('text-block', { eyebrow: 'POP KIDS', title: 'Movimiento, color y comodidad para cada aventura.', subtitle: '', text: AB.intro, big: true, divider: false, _pt: 60, _pb: 20 }),
      s('text-block', { eyebrow: '', title: '¿Quiénes somos?', subtitle: 'Nuestro viaje comenzó con una visión sencilla:', text: AB.qs, divider: true }),
      s('feature-grid', { title: '¿Por qué elegirnos?', columns: 2, divider: true, items: AB.por }),
      s('text-block', { eyebrow: '', title: 'Juntos creamos', subtitle: 'Diseñadas por nosotros. Confeccionadas por expertos.', text: AB.juntos, divider: true }),
      s('text-block', { eyebrow: '', title: 'Nuestro movimiento', subtitle: '', text: AB.mov, divider: true }),
      s('feature-grid', { title: 'Nuestra tecnología', columns: 2, divider: true, items: AB.tec }),
      s('newsletter-box', { title: 'Suscríbete a nuestro boletín', text: AB.nb }),
      s('faq', { title: 'Preguntas frecuentes', items: AB.faq }),
      s('icon-row', { items: [{ icon: 'envio', text: 'Envíos gratis a nivel nacional' }, { icon: 'escudo', text: 'Compra con tranquilidad' }, { icon: 'candado', text: 'Pagos 100% seguros y sistema de crédito' }] }),
      footer()], { title: 'Quiénes somos — POP KIDS', description: 'Ropa deportiva colombiana para niños y niñas.' }),
    page('pg-contacto', 'Contáctanos', 'contacto', [...header(), s('contact', { title: 'Contáctanos', text: 'Escríbenos por WhatsApp al +57 301 1176650 o al correo Help@popkids.com.co.', address: '', hours: '', email: 'Help@popkids.com.co', map: '', showMap: false }), footer()], { title: 'Contacto — POP KIDS', description: '' }),
  ];
  return st;
}
