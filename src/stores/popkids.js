// Tienda POP KIDS: copia de la tienda REAL popkids.com.co (Shopify, tema Prestige).
// Catálogo, fotos por color, colecciones y fichas salen de src/stores/popkids-catalog.js, que se
// genera con scripts/popkids (lee solo lo público de la tienda; no usa llaves).
// Ojo: el inventario es provisional (la tienda pública solo dice disponible/agotado) y no hay
// pedidos ni clientes inventados.
import { uid } from '../seed.js';
import { pkProducts, pkCollections, pkAbout } from './popkids-catalog.js';
import { PRESTIGE_TEMPLATE, PRESET_TEMPLATES } from '../storefront/productTemplates.js';

export const POPKIDS_VERSION = 'popkids-real-1';
const CDN = 'https://popkids.com.co/cdn/shop/files/';
const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });

// Tema actual: como el Prestige de popkids.com.co (Montserrat, títulos y botones en mayúsculas
// espaciadas, botones negros rectos, fondo blanco, tarjetas centradas que muestran la espalda).
export const POPKIDS_THEME = {
  name: 'POP KIDS · Prestige', desc: 'Copia del tema de popkids.com.co',
  primary: '#000000', accent: '#10bf00', background: '#ffffff', surface: '#f7f7f7', text: '#000000', muted: '#6b6b6b', badgeColor: '#10bf00',
  headingFont: 'Montserrat', bodyFont: 'Montserrat', headingWeight: 500, headingCase: 'mayusculas', letterSpacing: 0.16, headingScale: 0.9, bodySize: 14,
  radius: 0, width: 1360, buttonStyle: 'relleno', buttonShape: 'recto', buttonCase: 'mayusculas',
  cardStyle: 'plano', imageRatio: 'vertical', imageFit: 'contener', cardHover: 'segunda-foto', cardAlign: 'centro', quickAdd: false, showVendor: false,
  headerLayout: 'logo-izquierda', headerStyle: 'fondo', density: 'amplio', glass: false, schemes: null,
  customCss: '.sf-card-alt{object-fit:contain;background:#fff}.sf-card-title{text-transform:uppercase;letter-spacing:.14em;font-size:11px}.sf-price{font-size:11px;letter-spacing:.1em}.sf-btn{letter-spacing:.18em;font-size:12px}.sf-nav a{text-transform:uppercase;letter-spacing:.16em;font-size:11px}',
};

const pick = slugs => slugs.map(x => pkProducts.find(p => p.slug === x)).filter(Boolean);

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
    logoImage: CDN + 'LOGO-NEGRO-_1.png?width=400', favicon: CDN + 'LOGO-NEGRO-_1.png?width=96',
  });
  st.settings.checkout = { ...(st.settings.checkout || {}), whatsapp: '573011176650' };
  st.settings.shipping = { ...(st.settings.shipping || {}), freeFrom: 250000 };
  st.discounts = [];
  st.giftCards = [];
  // Sin datos inventados: la tienda empieza limpia.
  for (const k of ['orders', 'customers', 'conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend', 'suppliers', 'purchaseOrders', 'formSubmissions']) st[k] = [];
  st.games = (st.games || []).map(g => ({ ...g, active: false }));
  // Nada de popups con descuentos que POP KIDS no ofrece (se activan desde Marketing si los quieren).
  st.forms = (st.forms || []).map(f => ({ ...f, active: false }));
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [
    { label: 'Niño', link: '#/tienda/coleccion/ninos' }, { label: 'Niña', link: '#/tienda/coleccion/nina' }, { label: 'Sets', link: '#/tienda/coleccion/sets' },
    { label: 'Quiénes somos', link: '#/tienda/p/quienes-somos' }, { label: 'Contáctanos', link: '#/tienda/p/contacto' },
  ] }];
  const tutu = pick(['prueba-vestido-tutu-candy'])[0];
  const homeSecs = [
    s('announcement', { text: 'OBTÉN ENVÍO GRATUITO EN PEDIDOS SUPERIORES A $250.000. COMPRA AHORA', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: '', sticky: true }),
    s('split-banners', { items: [
      { title: 'Niña', button: 'Ver más', link: '#/tienda/coleccion/nina', image: CDN + 'BANNER-NINA.png?width=1400' },
      { title: 'Niño', button: 'Ver más', link: '#/tienda/coleccion/ninos', image: CDN + 'BANNER-NINO.png?width=1400' },
    ] }),
    s('marquee', { text: 'WE MOVE TOGETHER · WE MOVE TOGETHER · WE MOVE TOGETHER · WE MOVE TOGETHER', speed: 40 }),
    s('featured', { title: 'Vestidos deportivos', subtitle: '', collection: 'vestidos-deportivo-nina', count: 4, columns: 4 }),
    s('featured', { title: 'Niño', subtitle: '', collection: 'ninos', count: 4, columns: 4 }),
    s('image-text', { image: tutu?.images?.find(i => /Pop-web/i.test(i.src))?.src || tutu?.image || '', title: 'En POP KIDS creemos que el movimiento nos une', text: 'No se trata solo de correr, saltar o jugar, se trata de sentirnos vivos, seguros y libres. Cada paso, cada juego, cada risa nos hace más fuertes juntos.\n\nPorque cuando nos movemos, crecemos. Cuando nos movemos, brillamos. Y cuando estamos juntos, somos imparables.', button: 'Síguenos en Instagram', link: 'https://www.instagram.com/popkidscol/', side: 'derecha' }),
    s('featured', { title: 'Conjuntos', subtitle: '', collection: 'sets', count: 4, columns: 4 }),
    s('features', { title: '', items: [{ icon: '🚚', title: 'Envíos gratis a nivel nacional', text: 'En pedidos superiores a $250.000.' }, { icon: '🛡️', title: 'Compra con tranquilidad', text: 'Cambios y devoluciones fáciles.' }, { icon: '🔒', title: 'Pagos 100% seguros', text: 'Y sistema de crédito.' }] }),
    s('newsletter', { title: 'Suscríbete a nuestro boletín', text: 'Novedades y lanzamientos POP primero.', button: 'Suscribirse' }),
    s('footer', { text: 'POP KIDS · Help@popkids.com.co · +57 301 1176650', columns: [{ title: 'Menú principal', links: 'Niño, Niña, Quiénes somos, Contáctanos' }, { title: 'Política', links: 'Cambios y devoluciones, Envíos, Términos y condiciones, Privacidad, Tratamiento de datos' }] }),
  ];
  const page = (id, title, slug, secs, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  const header = () => [s('announcement', { text: 'OBTÉN ENVÍO GRATUITO EN PEDIDOS SUPERIORES A $250.000', dynamic: true }), s('header', { logo: '', sticky: true })];
  const footer = () => s('footer', homeSecs[homeSecs.length - 1].settings);
  st.pages = [
    page('home', 'Inicio', '', homeSecs, { title: 'POP KIDS — ropa deportiva para niños y niñas', description: 'Movimiento, color y comodidad para cada aventura. Ropa deportiva colombiana para niños y niñas.' }),
    page('pg-quienes', 'Quiénes somos', 'quienes-somos', [...header(), s('rich-text', { title: 'Quiénes somos', text: pkAbout || 'Movimiento, color y comodidad para cada aventura.', align: 'izquierda' }), footer()], { title: 'Quiénes somos — POP KIDS', description: 'Ropa deportiva colombiana para niños y niñas.' }),
    page('pg-contacto', 'Contáctanos', 'contacto', [...header(), s('contact', { title: 'Contáctanos', text: 'Escríbenos por WhatsApp al +57 301 1176650 o al correo Help@popkids.com.co.', address: '', hours: '', email: 'Help@popkids.com.co', map: '', showMap: false }), footer()], { title: 'Contacto — POP KIDS', description: '' }),
  ];
  return st;
}
