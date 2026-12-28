// Temas completos por tipo de negocio, como los de Shopify: cada uno trae su estilo (colores, fuentes,
// botones, tarjetas) Y su página de inicio armada con las secciones que ese negocio necesita.
// Las fotos salen de los productos y colecciones de la propia tienda, así la vista previa ya se ve real.
// Los textos son de ejemplo: revísalos antes de publicar (no prometen envíos, garantías ni precios).
// Instalar un tema solo cambia el BORRADOR de la página de inicio: la tienda en vivo no cambia hasta publicar.
import { uid } from '../seed.js';
import { SECTIONS } from '../sections/registry.jsx';
import { THEME_LIBRARY, THEME_DEFAULTS } from './themes.js';
import { isAuto } from '../commerce/collections.js';

const lib = name => { const t = THEME_LIBRARY.find(x => x.name === name); const { name: _n, desc: _d, ...rest } = t; return rest; };
const pics = state => state.products.filter(p => p.status !== 'archivado' && p.image).map(p => p.image);
const pic = (state, i, fallback) => pics(state)[i % Math.max(1, pics(state).length)] || fallback || '';
const cols = state => state.collections.filter(c => !isAuto(c)).slice(0, 6).map((c, i) => ({
  title: c.title, link: '#/tienda/coleccion/' + c.id,
  image: state.products.find(p => p.collection === c.id && p.image)?.image || pic(state, i),
}));
const name = state => state.settings.storeName || 'Mi tienda';
const hours = 'Lunes a sábado · 8:00 a. m. – 8:00 p. m.\nDomingos y festivos · 9:00 a. m. – 4:00 p. m.';

export const STORE_THEMES = [
  {
    id: 'sazon', name: 'Sazón', giro: 'comida', giroLabel: 'Restaurante y comida',
    desc: 'Para restaurantes, comidas rápidas, postres y domicilios. El menú primero, pedido fácil y horario a la vista.',
    includes: ['Menú por categorías', 'Cómo pedir en 3 pasos', 'Horario y ubicación', 'Pedido por WhatsApp'],
    style: { ...THEME_DEFAULTS, primary: '#c8102e', accent: '#ffb703', background: '#fffaf3', surface: '#ffffff', text: '#2b1a12', muted: '#7a6558', headingFont: 'Poppins', bodyFont: 'Nunito', radius: 18, width: 1200, headingWeight: 800, buttonShape: 'pastilla', cardStyle: 'sombra', cardHover: 'levantar', quickAdd: true, imageRatio: 'cuadrado', badgeColor: '#ffb703' },
    home: state => [
      ['announcement', {}],
      ['header', {}],
      ['hero', { eyebrow: 'Hecho hoy, para hoy', title: 'Antójate y pide en minutos', subtitle: 'Escoge del menú, paga como prefieras y te lo llevamos caliente.', button: 'Ver el menú', link: '#/tienda/coleccion/todo', button2: 'Pedir por WhatsApp', link2: '#/tienda/p/contacto', image: pic(state, 0), align: 'izquierda', height: 'alto', overlay: 50 }],
      ['marquee', { text: 'Ingredientes frescos · Hecho al momento · Pide en línea' }],
      ['collection-tiles', { title: 'Nuestro menú', items: cols(state) }],
      ['featured', { title: 'Los más pedidos', subtitle: 'Lo que más se repite la gente', collection: 'todas', count: 6, columns: 3 }],
      ['steps', { title: 'Así de fácil pides', items: [{ title: 'Escoge del menú', text: 'Agrega al carrito lo que se te antoje.' }, { title: 'Paga como quieras', text: 'Con los medios de pago de la tienda.' }, { title: 'Te lo llevamos', text: 'Te avisamos por WhatsApp cuando sale.' }] }],
      ['store-card', { image: pic(state, 1), title: name(state), address: 'Escribe aquí tu dirección', hours, phone: '', map: '' }],
      ['testimonials', { title: 'Lo que dicen nuestros clientes', items: [{ quote: 'Llegó caliente y rapidísimo.', author: 'Laura' }, { quote: 'Las porciones son enormes.', author: 'Andrés' }, { quote: 'Mi sitio favorito para el viernes.', author: 'Camila' }] }],
      ['faq', { title: 'Preguntas frecuentes' }],
      ['footer', {}],
    ],
  },
  {
    id: 'tostado', name: 'Tostado', giro: 'cafe', giroLabel: 'Café, panadería y artesanal',
    desc: 'Cálido y artesanal. Cuenta el origen, muestra el proceso y vende por suscripción o por bolsa.',
    includes: ['Historia del origen', 'Proceso en pasos', 'Tienda física', 'Boletín'],
    style: lib('Aurora'),
    home: state => [
      ['announcement', {}], ['header', {}],
      ['hero', { eyebrow: 'Recién hecho', title: 'Del origen a tu mesa, sin atajos', subtitle: 'Productos frescos de pequeños productores, hechos cada semana.', button: 'Comprar ahora', link: '#/tienda/coleccion/todo', button2: 'Nuestra historia', link2: '#/tienda/p/nosotros', image: pic(state, 0), align: 'izquierda', height: 'alto', overlay: 45 }],
      ['featured', { title: 'Los favoritos', subtitle: 'Elegidos por nuestra comunidad', collection: 'todas', count: 4, columns: 4 }],
      ['image-text', { image: pic(state, 1), title: 'Sabemos de dónde viene todo', text: 'Trabajamos directo con quienes lo producen y pagamos un precio justo.', button: 'Conocer más', link: '#/tienda/p/nosotros', side: 'izquierda' }],
      ['steps', { title: 'Así llega a tu casa', items: [{ title: 'Lo preparamos el lunes', text: 'En lotes pequeños, para cada pedido.' }, { title: 'Lo empacamos con cuidado', text: 'Para que llegue como recién hecho.' }, { title: 'Te llega en 24-48 h', text: 'Y te avisamos cuando sale.' }] }],
      ['testimonials', {}], ['store-card', { image: pic(state, 2), title: name(state) }], ['newsletter', { title: 'Novedades cada semana', text: 'Lanzamientos y descuentos para suscriptores.' }], ['footer', {}],
    ],
  },
  {
    id: 'pasarela', name: 'Pasarela', giro: 'moda', giroLabel: 'Moda y ropa',
    desc: 'Fotos grandes y mucho aire. Colecciones primero, novedades y looks completos.',
    includes: ['Banners de colección', 'Novedades', 'Dos banners lado a lado', 'Boletín'],
    style: { ...lib('Minimal'), headerLayout: 'logo-centro' },
    home: state => [
      ['announcement', {}], ['header', {}],
      ['hero', { eyebrow: 'Nueva colección', title: 'Lo nuevo ya llegó', subtitle: '', button: 'Comprar lo nuevo', link: '#/tienda/coleccion/todo', button2: '', image: pic(state, 0), align: 'centro', height: 'alto', overlay: 25 }],
      ['collection-tiles', { title: 'Compra por categoría', items: cols(state) }],
      ['featured', { title: 'Novedades', subtitle: '', collection: 'todas', count: 8, columns: 4 }],
      ['split-banners', { items: [{ title: 'Más vendidos', button: 'Ver →', link: '#/tienda/coleccion/todo', image: pic(state, 1) }, { title: 'Ofertas', button: 'Ver →', link: '#/tienda/coleccion/todo', image: pic(state, 2) }] }],
      ['icon-row', {}], ['newsletter', { title: 'Únete a la lista', text: '10 % en tu primera compra y acceso anticipado.', button: 'Unirme' }], ['footer', {}],
    ],
  },
  {
    id: 'circuito', name: 'Circuito', giro: 'tecnologia', giroLabel: 'Tecnología y gadgets',
    desc: 'Preciso y confiable. Fichas claras, comparativa, producto estrella y garantía a la vista.',
    includes: ['Producto estrella', 'Tabla comparativa', 'Garantía y envíos', 'Preguntas frecuentes'],
    style: lib('Tecnología'),
    home: state => [
      ['announcement', {}], ['header', {}],
      ['hero', { eyebrow: 'Tecnología que sí funciona', title: 'Mejora tu setup hoy', subtitle: 'Productos probados y soporte cuando lo necesites.', button: 'Ver productos', link: '#/tienda/coleccion/todo', button2: '', image: pic(state, 0), align: 'izquierda', height: 'medio', overlay: 40 }],
      ['icon-row', {}],
      ['spotlight', { productId: state.products.find(p => p.status !== 'archivado')?.id || '', eyebrow: 'El más vendido', title: '', text: '', side: 'izquierda' }],
      ['featured', { title: 'Más vendidos', subtitle: '', collection: 'todas', count: 8, columns: 4 }],
      ['comparison', {}], ['faq', { title: 'Antes de comprar' }], ['footer', {}],
    ],
  },
  {
    id: 'glow', name: 'Glow', giro: 'belleza', giroLabel: 'Belleza y cuidado personal',
    desc: 'Suave y femenino. Beneficios claros, rutina en pasos y reseñas que dan confianza.',
    includes: ['Beneficios', 'Rutina en pasos', 'Reseñas', 'Boletín'],
    style: { ...lib('Boutique'), headerLayout: 'logo-centro' },
    home: state => [
      ['announcement', {}], ['header', {}],
      ['hero', { eyebrow: 'Tu rutina, más fácil', title: 'Cuida tu piel con lo que de verdad funciona', subtitle: 'Fórmulas suaves, resultados que se notan.', button: 'Comprar', link: '#/tienda/coleccion/todo', button2: '', image: pic(state, 0), align: 'centro', height: 'alto', overlay: 30 }],
      ['features', { title: 'Por qué nos eligen', items: [{ icon: '🌿', title: 'Ingredientes amables', text: 'Sin cosas que no necesitas.' }, { icon: '🐰', title: 'No probado en animales', text: 'Cuidamos todo el proceso.' }, { icon: '💌', title: 'Asesoría gratis', text: 'Te ayudamos a escoger.' }] }],
      ['featured', { title: 'Favoritos de la comunidad', subtitle: '', collection: 'todas', count: 4, columns: 4 }],
      ['steps', { title: 'Tu rutina en 3 pasos', items: [{ title: 'Limpia', text: 'Empieza con la piel limpia.' }, { title: 'Trata', text: 'Aplica tu sérum o tratamiento.' }, { title: 'Protege', text: 'Hidrata y usa protector.' }] }],
      ['testimonials', {}], ['newsletter', {}], ['footer', {}],
    ],
  },
  {
    id: 'recreo', name: 'Recreo', giro: 'ninos', giroLabel: 'Niños, juguetes y regalos',
    desc: 'Alegre y redondo. Categorías por edad, regalos y mucha confianza para papás.',
    includes: ['Cinta de anuncios', 'Categorías con foto', 'Beneficios', 'Preguntas por tema'],
    style: lib('Infantil'),
    home: state => [
      ['marquee', { text: 'Ropa cómoda · Regalos para cada edad · Pide en línea' }], ['header', {}],
      ['hero', { eyebrow: 'Para los más pequeños', title: 'Ropa y regalos que les encantan', subtitle: 'Cómodos, bonitos y hechos para jugar.', button: 'Ver todo', link: '#/tienda/coleccion/todo', button2: '', image: pic(state, 0), align: 'izquierda', height: 'alto', overlay: 30 }],
      ['collection-tiles', { title: 'Compra por categoría', items: cols(state) }],
      ['featured', { title: 'Lo más querido', subtitle: '', collection: 'todas', count: 8, columns: 4 }],
      ['features', {}], ['testimonials', {}], ['faq-cats', {}], ['footer', {}],
    ],
  },
  {
    id: 'casa', name: 'Casa', giro: 'hogar', giroLabel: 'Hogar y decoración',
    desc: 'Editorial y tranquilo. Ambientes, galería y productos para cada espacio.',
    includes: ['Banners por espacio', 'Galería', 'Historia de la marca', 'Boletín'],
    style: lib('Editorial'),
    home: state => [
      ['announcement', {}], ['header', {}],
      ['hero', { eyebrow: 'Hogar', title: 'Cosas bonitas para tu casa', subtitle: 'Piezas que duran y se ven bien juntas.', button: 'Explorar', link: '#/tienda/coleccion/todo', button2: '', image: pic(state, 0), align: 'centro', height: 'alto', overlay: 30 }],
      ['split-banners', { items: [{ title: 'Sala y estudio', button: 'Ver →', link: '#/tienda/coleccion/todo', image: pic(state, 1) }, { title: 'Para regalar', button: 'Ver →', link: '#/tienda/coleccion/todo', image: pic(state, 2) }] }],
      ['featured', { title: 'Recién llegados', subtitle: '', collection: 'todas', count: 8, columns: 4 }],
      ['image-text', { image: pic(state, 3), title: 'Hecho para durar', text: 'Escogemos cada pieza pensando en que te acompañe muchos años.', button: '', link: '', side: 'derecha' }],
      ['gallery', { title: 'En casa de nuestros clientes', items: [0, 1, 2].map(i => ({ image: pic(state, i + 4) })) }],
      ['newsletter', {}], ['footer', {}],
    ],
  },
  {
    id: 'bazar', name: 'Bazar', giro: 'multicategoria', giroLabel: 'Tienda multicategoría',
    desc: 'Como un gran almacén en línea: muchas categorías, estantes de productos y ofertas a la vista.',
    includes: ['Categorías con foto', 'Recomendados', 'Un estante por categoría', 'Compra tranquilo'],
    style: { ...lib('Tecnología'), primary: '#0f766e', accent: '#f59e0b', background: '#f4f6f8', surface: '#ffffff', text: '#0f172a', muted: '#5b6475', radius: 12, cardStyle: 'borde', density: 'compacto' },
    home: state => [
      ['announcement', {}], ['header', {}],
      ['hero', { eyebrow: 'De todo, en un solo lugar', title: 'Lo que necesitas, con envío a toda Colombia', subtitle: 'Muchas categorías y pago al recibir.', button: 'Ver todo', link: '#/tienda/coleccion/todo', button2: '', image: pic(state, 0), align: 'izquierda', height: 'medio', overlay: 45 }],
      ['collection-tiles', { title: 'Compra por categoría', items: cols(state) }],
      ['featured', { title: 'Recomendados para ti', subtitle: '', collection: 'todas', count: 8, columns: 4 }],
      ...state.collections.filter(c => !isAuto(c)).slice(0, 4).map(c => ['featured', { title: c.title, subtitle: '', collection: c.id, count: 4, columns: 4 }]),
      ['features', { title: 'Compra tranquilo', items: [{ icon: '🚚', title: 'Envío a toda Colombia', text: 'Ves la fecha antes de pagar.' }, { icon: '💵', title: 'Paga al recibir', text: 'Contra entrega donde la transportadora lo permite.' }, { icon: '🔁', title: 'Retracto', text: 'Puedes devolverlo según la ley.' }] }],
      ['newsletter', {}], ['footer', {}],
    ],
  },
  {
    id: 'agenda', name: 'Agenda', giro: 'servicios', giroLabel: 'Servicios y reservas',
    desc: 'Para quien vende servicios: talleres, clases, asesorías. Cifras, proceso, equipo y contacto.',
    includes: ['Cifras', 'Proceso', 'Equipo', 'Contacto con mapa'],
    style: { ...lib('Orgánico'), primary: '#1d4e89', accent: '#7cc6fe', background: '#f7fafc', surface: '#ffffff', text: '#14213d', muted: '#5c6b80', headingFont: 'Outfit', bodyFont: 'Inter' },
    home: state => [
      ['header', {}],
      ['hero', { eyebrow: name(state), title: 'Te ayudamos de principio a fin', subtitle: 'Agenda en minutos y recibe atención personalizada.', button: 'Agendar ahora', link: '#/tienda/coleccion/todo', button2: 'Hablar con nosotros', link2: '#/tienda/p/contacto', image: pic(state, 0), align: 'izquierda', height: 'medio', overlay: 45 }],
      ['stats', {}], ['steps', { title: 'Cómo funciona', items: [{ title: 'Escoge el servicio', text: 'Mira opciones y precios.' }, { title: 'Agenda', text: 'Elige día y hora.' }, { title: 'Listo', text: 'Te confirmamos por WhatsApp.' }] }],
      ['featured', { title: 'Servicios', subtitle: '', collection: 'todas', count: 6, columns: 3 }],
      ['team', {}], ['testimonials', {}], ['contact', {}], ['footer', {}],
    ],
  },
  {
    id: 'vitrina3d', name: 'Vitrina 3D', giro: 'vitrina3d', giroLabel: 'Producto estrella en 3D',
    desc: 'Para lanzar un producto: se queda en pantalla y se abre por piezas mientras el cliente desliza. Trae modelos de muestra y acepta tu archivo GLB.',
    includes: ['Recorrido 3D al deslizar', 'Dos escenas distintas', 'Catálogo destacado', 'Preguntas frecuentes'],
    style: { ...lib('Orgánico'), primary: '#15181b', accent: '#2f5d50', background: '#f4f5f4', surface: '#ffffff', text: '#15181b', muted: '#5b6266', headingFont: 'Outfit', bodyFont: 'Inter' },
    home: () => [
      ['header', {}],
      ['recorrido-3d', { title: 'Míralo por dentro', text: 'Desliza y se abre pieza por pieza.', button: 'Ver la tienda', link: '#/tienda/coleccion/todo' }],
      ['featured', { title: 'Catálogo', subtitle: '', collection: 'todas', count: 6, columns: 3 }],
      ['recorrido-3d', { modelo: 'Lámpara (se imprime y enciende)', lado: 'derecha', title: 'Así se fabrica', text: 'Capa por capa, frente a tus ojos.', items: [{ title: 'Lo que llega en la caja', text: 'Cada parte por separado.' }, { title: 'Y se enciende', text: 'Así se ve en tu casa.' }], button: 'Ver la tienda', link: '#/tienda/coleccion/todo' }],
      ['faq', {}], ['footer', {}],
    ],
  },
];

export const GIROS = [['todos', 'Todos'], ...STORE_THEMES.map(t => [t.giro, t.giroLabel])];

// Arma las secciones de inicio del tema. Conserva el contenido propio del encabezado, la barra de anuncio
// y el pie de página de la tienda (logo, menús, textos), para que nada de eso se pierda al cambiar de tema.
export function buildHome(theme, state) {
  const home = state.pages.find(p => p.kind === 'inicio');
  const keep = type => home?.sections.find(s => s.type === type)?.settings;
  return theme.home(state).filter(([type]) => SECTIONS[type]).map(([type, over]) => {
    const mine = ['header', 'footer', 'announcement'].includes(type) ? keep(type) : null;
    const settings = { ...structuredClone(SECTIONS[type].defaults), ...(over || {}), ...(mine ? structuredClone(mine) : {}) };
    return { id: uid('s'), type, hidden: false, settings };
  });
}
