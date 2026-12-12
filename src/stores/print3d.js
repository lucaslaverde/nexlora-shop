// Tienda de impresión 3D (para el negocio real de Lucas). Arranca SIN pedidos ni clientes inventados:
// solo catálogo, colecciones, páginas, descuentos y el cotizador. Precios y gramos son una base
// razonable para Colombia; ajústalos con la calculadora de cada producto cuando imprimas de verdad.
import { uid } from '../seed.js';
import { printCost, DEFAULT_PRINT3D } from '../commerce/print3d.js';

const ph = (id, w = 900, h = 900) => `https://images.unsplash.com/${id}?w=${w}&h=${h}&fit=crop&auto=format&q=75`;
const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });
const IMG = {
  hero: 'photo-1705475025559-ad8efdedc74f', printer: 'photo-1638959492386-f9a68d55c374', printer2: 'photo-1702863361902-93c51bfbd923',
  mano: 'photo-1612886649869-cf57f41907ca', escritorio: 'photo-1563520239648-a24e51d4b570', estrella: 'photo-1767498051841-835457ea0613',
  espiral: 'photo-1703221561813-cdaa308cf9e7', flores: 'photo-1529079091004-2b0ed179f9f2', flores2: 'photo-1595154590878-2447aa53bde1',
  sucu: 'photo-1730267252256-67bee55353e8', loto: 'photo-1730267245087-5c7b159e2ddc', taza: 'photo-1739018778132-e27e7ba760ba',
  joyero: 'photo-1739446700416-f1491913a158', joyero2: 'photo-1739446700460-74a171ca9f21', botella: 'photo-1730266854063-09582ab8bbdb',
  oveja: 'photo-1791714517000-bfa4245eede2', busto: 'photo-1616427030011-214e41469f40', calavera: 'photo-1518732714860-b62714ce0c59',
  onda: 'photo-1748682492578-513b4f1cfe1c', onda2: 'photo-1748682492528-8b0582128c7a', mesa: 'photo-1732552599124-f3dd512c02ff',
  mesa2: 'photo-1732552232770-1a116f777c93', pina: 'photo-1712432010791-99b7bcfb2fb9', colgante: 'photo-1656473202973-74c5b687e1b1',
  geo: 'photo-1737846138444-6a68742072b4', tortuga: 'photo-1779792495476-d59e4f9a1c12', esteg: 'photo-1779762349923-53e36ee50b53',
  esteg2: 'photo-1779792495561-516ff558c3a8', engranes: 'photo-1740625940423-a59a65c753c0', castillo: 'photo-1728724569841-05305ee197df',
  soporte: 'photo-1553556135-009e5858adce', lapiz: 'photo-1751107807635-a2ac6035e8dd',
};
const I = (k, w, h) => ph(IMG[k], w, h);

const COLORS = ['Blanco', 'Negro', 'Gris', 'Rojo', 'Azul', 'Verde', 'Rosa', 'Naranja'];
const settings0 = { print3d: DEFAULT_PRINT3D };
// Producto: el costo sale de la calculadora (gramos, horas, material); las variantes por tamaño cambian gramos y precio.
const P = (o) => {
  const base = { status: 'activo', compareAt: null, tags: [], vendor: 'Nexlora 3D', physical: true, ...o };
  base.cost = printCost(settings0, base.print).total;
  if (base.variants) base.variants = base.variants.map(v => ({ compareAt: null, image: '', ...v, cost: printCost(settings0, { ...base.print, ...(v.print || {}) }).total }));
  if (base.variants) base.stock = base.variants.reduce((a, v) => a + v.stock, 0);
  base.images = [...new Set([base.image, ...(base.variants || []).map(v => v.image), ...(base.extra || [])].filter(Boolean))].map(src => ({ src, alt: base.title }));
  delete base.extra;
  return base;
};
// Variantes por color (mismo precio). Lo impreso bajo pedido se maneja con stock "por pedido" alto.
const byColor = (id, price, colors, stock = 20) => colors.map((c, i) => ({ id: `${id}-${i}`, options: { Color: c }, price, stock, sku: `N3D-${id.toUpperCase()}-${c.slice(0, 3).toUpperCase()}` }));
const bySize = (id, sizes, stock = 15) => sizes.map(([label, price, grams, hours], i) => ({ id: `${id}-${i}`, options: { Tamaño: label }, price, stock, sku: `N3D-${id.toUpperCase()}-${i + 1}`, print: { grams, hours } }));

export const print3dProducts = [
  // Hogar y decoración
  P({ id: 'p3-espiral', title: 'Jarrón espiral', slug: 'jarron-espiral', price: 49900, collection: 'hogar', type: 'Jarrones', tags: ['decoración', 'regalo', 'más vendido'], image: I('espiral'),
    description: 'Jarrón de paredes onduladas que cambia de tono con la luz. Impreso en modo espiral (una sola pared continua), liviano y con base firme. Para flores secas o artificiales; si quieres flores naturales, pide el interior sellado.',
    print: { grams: 70, hours: 4, material: 'PLA seda' }, options: [{ name: 'Tamaño', values: ['15 cm', '22 cm'] }], variants: bySize('esp', [['15 cm', 49900, 70, 4], ['22 cm', 74900, 130, 7]]) }),
  P({ id: 'p3-texturizado', title: 'Jarrón texturizado', slug: 'jarron-texturizado', price: 54900, collection: 'hogar', type: 'Jarrones', tags: ['decoración', 'regalo'], image: I('flores'), extra: [I('flores2')],
    description: 'Textura geométrica en relieve que se ve como cerámica, pero no se rompe. Ideal para un ramo pequeño o ramas secas.',
    print: { grams: 95, hours: 6, material: 'PLA' }, options: [{ name: 'Color', values: ['Verde menta', 'Blanco', 'Lila'] }], variants: byColor('tex', 54900, ['Verde menta', 'Blanco', 'Lila']).map((v, i) => ({ ...v, image: i === 2 ? I('flores2') : I('flores') })) }),
  P({ id: 'p3-maceta-geo', title: 'Maceta geométrica con plato', slug: 'maceta-geometrica', price: 29900, collection: 'hogar', type: 'Macetas', tags: ['plantas', 'suculentas', 'más vendido'], image: I('sucu'),
    description: 'Para suculentas y cactus. Trae orificio de drenaje y plato que no deja escapar el agua. Impresa en PETG: aguanta el riego y el sol de la ventana.',
    print: { grams: 60, hours: 4, material: 'PETG' }, options: [{ name: 'Tamaño', values: ['S · 8 cm', 'M · 11 cm', 'L · 15 cm'] }], variants: bySize('geo', [['S · 8 cm', 29900, 45, 3], ['M · 11 cm', 39900, 80, 5], ['L · 15 cm', 54900, 150, 9]]) }),
  P({ id: 'p3-loto', title: 'Maceta flor de loto', slug: 'maceta-flor-de-loto', price: 44900, collection: 'hogar', type: 'Macetas', tags: ['plantas', 'regalo'], image: I('loto'),
    description: 'Pétalos que se abren alrededor de tu planta. Con drenaje y plato. En PETG para que dure afuera.',
    print: { grams: 85, hours: 6, material: 'PETG' }, options: [{ name: 'Color', values: ['Aguamarina', 'Blanco', 'Rosa'] }], variants: byColor('lot', 44900, ['Aguamarina', 'Blanco', 'Rosa'], 10) }),
  P({ id: 'p3-botella', title: 'Florero botella', slug: 'florero-botella', price: 39900, collection: 'hogar', type: 'Jarrones', tags: ['decoración'], image: I('botella'),
    description: 'Silueta de botella con caras talladas. Una sola flor y listo: decora el escritorio o la mesa de noche.',
    print: { grams: 55, hours: 4, material: 'PLA' }, options: [{ name: 'Color', values: ['Azul', 'Morado', 'Negro'] }], variants: byColor('bot', 39900, ['Azul', 'Morado', 'Negro'], 12) }),
  P({ id: 'p3-joyero', title: 'Joyero corazón con tapa', slug: 'joyero-corazon', price: 39900, collection: 'regalos', type: 'Cajas', tags: ['regalo', 'amor y amistad', 'más vendido'], image: I('joyero'), extra: [I('joyero2')],
    description: 'Cajita en forma de corazón con tapa a presión. Para anillos, aretes o una sorpresa. Se puede grabar un nombre en la tapa (escríbelo en las notas del pedido).',
    print: { grams: 45, hours: 3, material: 'PLA' }, options: [{ name: 'Color', values: ['Rojo y turquesa', 'Rosa y blanco'] }], variants: [{ id: 'joy-0', options: { Color: 'Rojo y turquesa' }, price: 39900, stock: 15, sku: 'N3D-JOY-RT', image: I('joyero') }, { id: 'joy-1', options: { Color: 'Rosa y blanco' }, price: 39900, stock: 15, sku: 'N3D-JOY-RB', image: I('joyero2') }] }),
  P({ id: 'p3-taza', title: 'Organizador taza corazón', slug: 'organizador-taza-corazon', price: 34900, collection: 'regalos', type: 'Organizadores', tags: ['regalo', 'escritorio'], image: I('taza'),
    description: 'Una taza decorativa con asa de corazón para lápices, brochas de maquillaje o cepillos. Es decorativa: no es para bebidas calientes.',
    print: { grams: 50, hours: 3, material: 'PLA' }, stock: 20, sku: 'N3D-TAZ' }),
  // Lámparas
  P({ id: 'p3-onda', title: 'Lámpara ondulada', slug: 'lampara-ondulada', price: 129900, compareAt: 149900, collection: 'lamparas', type: 'Lámparas', tags: ['luz cálida', 'regalo', 'más vendido'], image: I('onda'), extra: [I('onda2')],
    description: 'Pantalla de pliegues que reparte una luz cálida y suave. Incluye bombillo LED y cable USB con interruptor: la conectas a cualquier cargador de celular.',
    print: { grams: 260, hours: 14, material: 'PLA', labor: 18000 }, options: [{ name: 'Tamaño', values: ['20 cm', '28 cm'] }], variants: bySize('ond', [['20 cm', 129900, 260, 14], ['28 cm', 169900, 420, 22]], 6) }),
  P({ id: 'p3-mesa', title: 'Lámpara de mesa en capas', slug: 'lampara-de-mesa', price: 149900, collection: 'lamparas', type: 'Lámparas', tags: ['luz cálida', 'mesa de noche'], image: I('mesa'), extra: [I('mesa2')],
    description: 'Pantalla blanca de anillos con base de madera. Luz cálida para la mesa de noche o la sala. Incluye bombillo LED y cable.',
    print: { grams: 300, hours: 16, material: 'PLA', labor: 25000 }, stock: 5, sku: 'N3D-LMP-MES' }),
  P({ id: 'p3-pina', title: 'Lámpara pétalos', slug: 'lampara-petalos', price: 159900, collection: 'lamparas', type: 'Lámparas', tags: ['luz cálida', 'decoración'], image: I('pina'),
    description: 'Cientos de pétalos que proyectan sombras sobre la pared. Una pieza para mostrar. Incluye bombillo LED.',
    print: { grams: 340, hours: 20, material: 'PLA', labor: 20000 }, stock: 4, sku: 'N3D-LMP-PET' }),
  P({ id: 'p3-geo', title: 'Lámpara colgante geométrica', slug: 'lampara-colgante', price: 119900, collection: 'lamparas', type: 'Lámparas', tags: ['techo'], image: I('geo'),
    description: 'Estructura de líneas que se ve como un dibujo en el aire. Para colgar sobre el comedor o el escritorio. Incluye roseta y cable de 1 m.',
    print: { grams: 180, hours: 10, material: 'PLA', labor: 20000 }, stock: 5, sku: 'N3D-LMP-GEO' }),
  // Figuras y juguetes
  P({ id: 'p3-tortuga', title: 'Tortuga articulada', slug: 'tortuga-articulada', price: 19900, collection: 'figuras', type: 'Juguetes articulados', tags: ['niños', 'regalo', 'antiestrés', 'más vendido'], image: I('tortuga'),
    description: 'Sale de la impresora ya armada y se mueve: cabeza, patas y caparazón articulados. Antiestrés para el escritorio y juguete para niños mayores de 3 años.',
    print: { grams: 18, hours: 1.5, material: 'PLA', labor: 2000 }, options: [{ name: 'Color', values: ['Verde', 'Azul', 'Naranja', 'Rosa'] }], variants: byColor('tor', 19900, ['Verde', 'Azul', 'Naranja', 'Rosa'], 30) }),
  P({ id: 'p3-esteg', title: 'Estegosaurio articulado', slug: 'estegosaurio-articulado', price: 34900, collection: 'figuras', type: 'Juguetes articulados', tags: ['niños', 'dinosaurios', 'regalo'], image: I('esteg'), extra: [I('esteg2')],
    description: 'Dinosaurio flexible con placas en el lomo y cola que se mueve vértebra por vértebra. A los niños les encanta.',
    print: { grams: 40, hours: 3, material: 'PLA', labor: 3000 }, options: [{ name: 'Tamaño', values: ['15 cm', '25 cm'] }], variants: bySize('est', [['15 cm', 34900, 40, 3], ['25 cm', 54900, 95, 6]], 20) }),
  P({ id: 'p3-oveja', title: 'Oveja coleccionable', slug: 'oveja-coleccionable', price: 39900, collection: 'figuras', type: 'Figuras', tags: ['regalo', 'pintada a mano'], image: I('oveja'),
    description: 'Figura redondita de 9 cm con lana texturizada, pintada a mano. Un detalle tierno para el escritorio.',
    print: { grams: 60, hours: 5, material: 'PLA', labor: 12000 }, stock: 8, sku: 'N3D-FIG-OVE' }),
  P({ id: 'p3-busto', title: 'Busto low poly', slug: 'busto-low-poly', price: 59900, collection: 'figuras', type: 'Figuras', tags: ['decoración', 'arte'], image: I('busto'),
    description: 'Escultura facetada en gris grafito. Se ve como piedra tallada y le da un toque de galería a la biblioteca.',
    print: { grams: 140, hours: 9, material: 'PLA' }, stock: 6, sku: 'N3D-FIG-BUS' }),
  P({ id: 'p3-calavera', title: 'Calavera calada', slug: 'calavera-calada', price: 69900, collection: 'figuras', type: 'Figuras', tags: ['decoración', 'halloween', 'arte'], image: I('calavera'),
    description: 'Calavera de tamaño real reducido con patrón calado (voronoi). Ponle una vela LED adentro y proyecta sombras increíbles.',
    print: { grams: 150, hours: 12, material: 'PLA' }, stock: 5, sku: 'N3D-FIG-CAL' }),
  P({ id: 'p3-castillo', title: 'Castillo para maqueta', slug: 'castillo-maqueta', price: 89900, collection: 'figuras', type: 'Maquetas', tags: ['maquetas', 'juegos de mesa'], image: I('castillo'),
    description: 'Castillo detallado de 18 cm para maquetas, juegos de rol o decoración. Viene en gris para pintarlo a tu gusto.',
    print: { grams: 210, hours: 15, material: 'PLA' }, stock: 3, sku: 'N3D-MAQ-CAS' }),
  // Escritorio
  P({ id: 'p3-soporte', title: 'Soporte de celular', slug: 'soporte-celular', price: 24900, collection: 'escritorio', type: 'Soportes', tags: ['escritorio', 'oficina', 'más vendido'], image: I('soporte'),
    description: 'Sostiene el celular vertical u horizontal mientras trabajas o ves videos. Con hueco para el cable del cargador.',
    print: { grams: 45, hours: 2.5, material: 'PLA', labor: 2000 }, options: [{ name: 'Color', values: COLORS.slice(0, 5) }], variants: byColor('sop', 24900, COLORS.slice(0, 5), 25) }),
  P({ id: 'p3-lapiz', title: 'Portalápices cilíndrico', slug: 'portalapices', price: 22900, collection: 'escritorio', type: 'Organizadores', tags: ['escritorio', 'oficina'], image: I('lapiz'),
    description: 'Textura de líneas que imita la madera. Para lápices, marcadores o brochas.',
    print: { grams: 55, hours: 3, material: 'PLA', labor: 2000 }, options: [{ name: 'Color', values: ['Madera', 'Blanco', 'Negro'] }], variants: byColor('lap', 22900, ['Madera', 'Blanco', 'Negro'], 20) }),
  P({ id: 'p3-estrella', title: 'Posavasos estrella (x4)', slug: 'posavasos-estrella', price: 34900, collection: 'escritorio', type: 'Hogar', tags: ['regalo', 'cocina'], image: I('estrella'),
    description: 'Cuatro posavasos con estrella de dos colores en relieve. Protegen la mesa y se ven increíbles.',
    print: { grams: 70, hours: 5, material: 'PLA', labor: 3000 }, options: [{ name: 'Color', values: ['Turquesa y coral', 'Negro y dorado'] }], variants: byColor('pos', 34900, ['Turquesa y coral', 'Negro y dorado'], 12) }),
  // Piezas técnicas: se venden por cotización
  P({ id: 'p3-repuestos', title: 'Repuestos y piezas técnicas (anticipo)', slug: 'repuestos-a-medida', price: 30000, collection: 'a-medida', type: 'Servicios', tags: ['a medida', 'repuestos'], image: I('engranes'),
    description: 'Engranajes, perillas, tapas, soportes y piezas que ya no se consiguen. Este anticipo separa tu turno de diseño: te pedimos fotos y medidas por WhatsApp, te enviamos el modelo para aprobar y descontamos el anticipo del precio final. Usa primero el cotizador para saber cuánto costaría.',
    print: { grams: 0, hours: 0, material: 'PETG', labor: 0 }, stock: 999, sku: 'N3D-SRV-ANT', physical: false }),
];

export function print3dState(base) {
  const st = structuredClone(base);
  st.products = structuredClone(print3dProducts);
  st.settings.storeName = 'Nexlora 3D';
  st.settings.print3d = structuredClone(DEFAULT_PRINT3D);
  st.settings.shipping = { ...(st.settings.shipping || {}), freeFrom: 150000 };
  st.collections = [
    { id: 'hogar', title: 'Hogar y plantas', description: 'Jarrones y macetas que no se rompen.', image: I('sucu', 800, 1000) },
    { id: 'lamparas', title: 'Lámparas', description: 'Luz cálida impresa capa por capa.', image: I('onda', 800, 1000) },
    { id: 'figuras', title: 'Figuras y juguetes', description: 'Articulados, coleccionables y maquetas.', image: I('esteg', 800, 1000) },
    { id: 'regalos', title: 'Regalos', description: 'Detalles con nombre y en tus colores.', image: I('joyero', 800, 1000) },
    { id: 'escritorio', title: 'Escritorio', description: 'Soportes y organizadores.', image: I('soporte', 800, 1000) },
    { id: 'a-medida', title: 'A medida', description: 'Lo que imagines, impreso para ti.', image: I('engranes', 800, 1000) },
  ];
  st.theme = { ...(st.theme || {}), name: 'Nexlora 3D', primary: '#ff5a1f', accent: '#0a84ff', background: '#f6f5f3', surface: '#ffffff', text: '#121212', muted: '#6b6b70', headingFont: 'Inter', bodyFont: 'Inter', radius: 20, buttonStyle: 'relleno', width: 1240, glass: true };
  st.discounts = [
    { id: 'p3-combo', code: '', title: 'Arma tu combo', type: 'escalonado', automatic: true, active: true, collections: ['hogar', 'figuras', 'escritorio', 'regalos'], tiers: [{ qty: 2, pct: 8 }, { qty: 3, pct: 12 }, { qty: 5, pct: 15 }], combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 },
    { id: 'p3-hola', code: 'HOLA3D', type: 'porcentaje', value: 10, minSubtotal: 0, uses: 0, limit: null, active: true, once: true },
  ];
  // Sin datos inventados: la tienda real empieza limpia.
  for (const k of ['orders', 'customers', 'conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend', 'suppliers', 'purchaseOrders', 'formSubmissions']) st[k] = [];
  // Pipeline propio para las cotizaciones (como un CRM de taller).
  st.pipelines = [
    { id: 'cotiz', name: 'Cotizaciones 3D', stages: [{ id: 'nueva', name: 'Nueva solicitud' }, { id: 'revisando', name: 'Revisando modelo' }, { id: 'enviada', name: 'Cotización enviada' }, { id: 'aprobada', name: 'Aprobada · imprimiendo' }, { id: 'compro', name: 'Entregada y pagada' }, { id: 'perdido', name: 'No siguió' }] },
    ...(st.pipelines || []).filter(p => p.id !== 'cotiz'),
  ];
  st.settings.assistant = { ...(st.settings.assistant || {}), name: 'Nexi', greeting: '¡Hola! Soy Nexi 🧩 ¿Buscas algo del catálogo o quieres imprimir una idea tuya?',
    rules: ['Buscar SIEMPRE en el catálogo antes de responder.', 'Si la persona quiere algo a medida, mandarla al cotizador (#/tienda/cotizar) y pedir foto o enlace del modelo y medidas.', 'Explicar que el PLA no es para calor ni sol directo; para exteriores o agua se usa PETG.', 'Tiempos: catálogo 2 a 4 días hábiles; a medida 5 a 7 días; express 48 horas con recargo.', 'Nunca inventar precios de piezas a medida: dar el rango del cotizador y decir que se confirma al revisar el modelo.'] };
  st.templates = (st.templates || []).map(t => ({ ...t, image: undefined, body: {
    bienvenida_primera_compra: 'Hola {{nombre}} 🧩 Gracias por escribirnos. Tu primera compra tiene 10 % con el código {{codigo}}. Válido 7 días.',
    pedir_resena: '{{nombre}}, ¿cómo quedó tu impresión? Mándanos una foto y te regalamos envío gratis en la próxima.',
    recompra_30_dias: '{{nombre}}, ya salieron diseños nuevos. Esta semana tienes {{codigo}} en todo el catálogo.',
  }[t.name] || t.body }));
  st.games = (st.games || []).slice(0, 1).map(g => ({ ...g, name: 'Ruleta 3D', active: true, texts: { ...g.texts, title: 'Gira y gana un descuento 🧩', subtitle: 'Un premio para tu primera impresión.' }, stats: { views: 0, plays: 0, leads: 0, wins: 0, redeemed: 0, revenue: 0 },
    prizes: [{ id: 'p1', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 50, color: '#ff5a1f' }, { id: 'p2', label: 'Envío gratis', kind: 'envio', value: 0, weight: 35, color: '#0a84ff' }, { id: 'p3', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 15, color: '#121212' }] }));
  st.workflows = (st.workflows || []).map(w => ({ ...w, stats: { enrolled: 0, sent: 0, completed: 0 } }));
  st.segments = st.segments || [];
  (st.forms || []).forEach(f => { f.stats = { views: 0, submits: 0, closes: 0 }; });
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [{ label: 'Hogar', link: '#/tienda/coleccion/hogar' }, { label: 'Lámparas', link: '#/tienda/coleccion/lamparas' }, { label: 'Figuras', link: '#/tienda/coleccion/figuras' }, { label: 'Regalos', link: '#/tienda/coleccion/regalos' }, { label: 'Cotiza tu idea', link: '#/tienda/cotizar' }] }];
  const homeSecs = [
    s('announcement', { text: 'Envío gratis desde $150.000 · Imprimimos tu idea: cotiza en 1 minuto', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: 'NEXLORA 3D', sticky: true }),
    s('hero', { eyebrow: 'Impresión 3D en Colombia', title: 'Lo imaginas, lo imprimimos', subtitle: 'Decoración, lámparas, regalos y piezas a medida impresas capa por capa. Elige del catálogo o cotiza tu propia idea en un minuto.', button: 'Ver catálogo', link: '#/tienda/coleccion/todo', button2: 'Cotizar mi idea', link2: '#/tienda/cotizar', image: I('hero', 1800, 1100), align: 'centro', height: 'alto', overlay: 45 }),
    s('collection-tiles', { title: 'Compra por categoría', items: [
      { title: 'Hogar y plantas', image: I('sucu', 800, 1000), link: '#/tienda/coleccion/hogar' },
      { title: 'Lámparas', image: I('onda', 800, 1000), link: '#/tienda/coleccion/lamparas' },
      { title: 'Figuras y juguetes', image: I('esteg', 800, 1000), link: '#/tienda/coleccion/figuras' },
    ] }),
    s('featured', { title: 'Lo más pedido', subtitle: 'Lleva 2 o más y ahorra hasta 15 % con «Arma tu combo»', collection: 'todas', count: 8, columns: 4 }),
    s('quote-3d', { title: '¿Tienes una idea? Cotízala ahora', text: 'Dinos el tamaño, el material y la cantidad y te damos un precio aproximado al instante. Te confirmamos por WhatsApp cuando revisemos tu modelo.' }),
    s('steps', { title: 'Así funciona tu pedido a medida', items: [{ title: 'Cotiza', text: 'Usa el cotizador o mándanos foto, medidas o el enlace del modelo (Printables, Thingiverse, MakerWorld).' }, { title: 'Aprueba', text: 'Te mostramos el modelo y el precio final. Pagas el 50 % para empezar.' }, { title: 'Imprimimos', text: 'Capa por capa, con acabado a mano. Te mandamos fotos del avance.' }, { title: 'Recibe', text: 'Envío a toda Colombia o recoges. Pagas el resto al recibir.' }] }),
    s('image-text', { image: I('mano', 1200, 900), title: 'Hecho por nosotros, pieza por pieza', text: 'No revendemos: cada pieza sale de nuestra impresora. Por eso podemos hacerla en tu color, a tu tamaño y con tu nombre.', button: 'Cotizar mi idea', link: '#/tienda/cotizar', side: 'izquierda' }),
    s('features', { title: '¿Por qué Nexlora 3D?', items: [{ icon: '🎨', title: 'En tu color', text: 'Más de 8 colores y acabado seda dorado o cobre.' }, { icon: '📐', title: 'A tu medida', text: 'Escalamos cualquier diseño al tamaño que necesitas.' }, { icon: '🌱', title: 'PLA de maíz', text: 'Material de origen vegetal para decoración y regalos.' }] }),
    s('faq', { title: 'Preguntas frecuentes', items: [
      { q: '¿Cuánto se demora mi pedido?', a: 'Lo del catálogo sale en 2 a 4 días hábiles. Las piezas a medida tardan 5 a 7 días; también hay express en 48 horas con recargo.' },
      { q: '¿Qué material usan?', a: 'PLA para decoración y regalos, PETG para piezas que van al sol, al agua o que deben aguantar golpes, y TPU para piezas flexibles.' },
      { q: '¿Puedo mandar mi propio diseño?', a: 'Sí: envía el archivo STL o 3MF, o el enlace de Printables, Thingiverse o MakerWorld. Si no tienes archivo, lo diseñamos a partir de fotos y medidas.' },
      { q: '¿Las piezas aguantan calor?', a: 'El PLA se deforma por encima de 55 °C (por ejemplo, dentro de un carro al sol). Para eso usamos PETG.' },
      { q: '¿Hacen pedidos al por mayor?', a: 'Sí: recuerdos para eventos, llaveros con logo y piezas para empresas. Desde 10 unidades el precio por unidad baja.' },
    ] }),
    s('newsletter', { title: 'Diseños nuevos cada semana', text: '10 % en tu primera compra con el código HOLA3D.', button: 'Quiero el código' }),
    s('footer', { text: 'Nexlora 3D · impresión 3D hecha en Colombia', columns: [{ title: 'Tienda', links: 'Hogar, Lámparas, Figuras, Regalos' }, { title: 'Ayuda', links: 'Cotizar, Envíos, Contacto' }] }),
  ];
  const quoteSecs = [
    s('announcement', { text: 'Respuesta por WhatsApp en menos de 24 horas', dynamic: false }),
    s('header', { logo: 'NEXLORA 3D', sticky: true }),
    s('quote-3d', { title: 'Cotiza tu impresión 3D', text: 'Precio aproximado al instante. Te confirmamos el valor final cuando revisemos tu modelo o tus fotos.' }),
    s('faq', { title: 'Antes de cotizar', items: [{ q: '¿Qué tamaño pongo?', a: 'El alto de la pieza en centímetros. Si es plana (un letrero o un llavero), pon el lado más largo.' }, { q: '¿Qué relleno elijo?', a: 'Ligero para decoración, normal para casi todo y resistente para piezas que soportan peso o se atornillan.' }] }),
    s('footer', { text: 'Nexlora 3D · impresión 3D hecha en Colombia', columns: [] }),
  ];
  const page = (id, title, slug, secs, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  st.pages = [
    page('home', 'Inicio', '', homeSecs, { title: 'Nexlora 3D — impresión 3D en Colombia', description: 'Jarrones, lámparas, figuras articuladas, regalos y piezas a medida impresas en 3D. Cotiza tu idea en un minuto.' }),
    page('cotizar', 'Cotizar', 'cotizar', quoteSecs, { title: 'Cotiza tu impresión 3D — Nexlora 3D', description: 'Precio aproximado al instante para tu pieza impresa en 3D.' }),
  ];
  return st;
}
