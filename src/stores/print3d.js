// Tienda de impresión 3D (para el negocio real de Lucas). Arranca SIN pedidos ni clientes inventados:
// solo catálogo, colecciones, páginas, descuentos y el cotizador. Precios y gramos son una base
// razonable para Colombia; ajústalos con la calculadora de cada producto cuando imprimas de verdad.
import { uid } from '../seed.js';
import { printCost, suggestPrice, DEFAULT_PRINT3D } from '../commerce/print3d.js';
import { MW_CATALOG } from './print3d-catalog.js';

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

// Producto de MakerWorld → producto de la tienda. Precio = costo real (calculadora) con 60 % de margen.
const MWIMG = (u, w) => u.replace('w_900', 'w_' + w);
// Stock con UNA impresora (18 h al día): cuántas piezas puedes prometer antes de reponer.
// Piezas cortas: más unidades; piezas de muchas horas: 1 o 2. Al agotarse, la tienda ofrece «Avísame».
const capStock = (hours, perColor) => { const h = Math.max(0.2, +hours || 1); return perColor ? Math.min(4, Math.max(1, Math.round(12 / h))) : Math.min(8, Math.max(2, Math.round(24 / h))); };
const fromMW = e => {
  const print = { grams: e.grams, hours: e.hours, material: e.material, ...(e.labor != null ? { labor: e.labor } : {}) };
  const price = Math.max(9900, suggestPrice(printCost(settings0, print).total, DEFAULT_PRINT3D.margin));
  const id = 'mw-' + e.mw;
  const multi = e.colors.length > 1;
  return P({
    id, title: e.title, slug: e.slug, price, collection: e.col, type: e.type, tags: e.tags, image: e.imgs[0], extra: e.imgs.slice(1),
    description: e.desc + `\n\nSe imprime bajo pedido en ${e.material === 'PETG' ? 'PETG (resiste agua y sol)' : 'PLA'}. Abajo ves la fecha estimada de entrega según los pedidos que tenemos en cola.${multi ? ' Elige el color abajo.' : ''}`,
    specs: [['Material', e.material], ['Peso aprox.', `${e.grams} g`], ['Impresión', `${String(e.hours).replace('.', ',')} h`], ['Entrega', 'Se imprime al comprar']],
    credit: { author: e.author, url: e.url, license: e.license === 'CC0' ? 'CC0 (dominio público)' : 'CC ' + e.license, source: 'MakerWorld' },
    sku: 'N3D-' + e.mw, stock: capStock(e.hours, false), print, mw: e.mw,
    ...(multi ? { options: [{ name: 'Color', values: e.colors }], variants: byColor('m' + e.mw, price, e.colors, capStock(e.hours, true)) } : { tags: [...e.tags, e.colors[0].toLowerCase()] }),
  });
};
const best = e => (e.tags.includes('más vendido') ? 1 : 0);

export const print3dProducts = [
  ...[...MW_CATALOG].sort((x, y) => best(y) - best(x) || y.prints - x.prints).map(fromMW),
  // Piezas técnicas: se venden por cotización
  P({ id: 'p3-repuestos', title: 'Repuestos y piezas técnicas (anticipo)', slug: 'repuestos-a-medida', price: 30000, collection: 'a-medida', type: 'Servicios', tags: ['a medida', 'repuestos'], image: I('engranes'),
    description: 'Engranajes, perillas, tapas, soportes y piezas que ya no se consiguen. Este anticipo separa tu turno de diseño: te pedimos fotos y medidas por WhatsApp, te enviamos el modelo para aprobar y descontamos el anticipo del precio final. Usa primero el cotizador para saber cuánto costaría.',
    print: { grams: 0, hours: 0, material: 'PETG', labor: 0 }, stock: 999, sku: 'N3D-SRV-ANT', physical: false }),
];

export function print3dState(base) {
  const st = structuredClone(base);
  const footerCfg = { text: 'Nexlora 3D · impresión 3D hecha en Colombia', columns: [{ title: 'Tienda', links: 'Hogar, Lámparas, Figuras, Regalos, Cotizar' }, { title: 'Ayuda', links: 'Mis pedidos, Envíos y devoluciones, PQR, Términos, Privacidad, Contacto' }] };
  st.products = structuredClone(print3dProducts);
  st.settings.storeName = 'Nexlora 3D';
  // Contacto real: lo llena el dueño (nada de números o correos de ejemplo en una tienda que vende).
  st.settings.email = '';
  st.settings.checkout = { ...(st.settings.checkout || {}), whatsapp: '', bankInfo: '', trustText: 'Pago seguro · 5 días hábiles de retracto · Garantía de 6 meses' };
  st.settings.policies = { devoluciones: '', privacidad: '', envios: '', terminos: '' }; // mandan las páginas legales de abajo
  st.community = []; // el sello de ejemplo es de la tienda de café
  st.settings.logoImage = 'brand/nexlora-3d-mark.svg';
  st.settings.favicon = 'brand/nexlora-3d-mark.svg';
  st.settings.print3d = structuredClone(DEFAULT_PRINT3D);
  // Envíos desde Medellín. Tarifas ESTIMADAS de un paquete de hasta 1 kg (lo normal en impresión 3D):
  // actualízalas con tu cotización real de envia.com. Al cliente se le cobra tarifa + $2.000 de manejo.
  const Z = (id, name, departments, carrier, carrierCost, days) => ({ id, name, departments, carrier, carrierCost, price: carrierCost + 2000, days });
  st.settings.shipping = { mode: 'departamento', freeFrom: 120000, cutoffHour: 14, handling: 2000,
    zones: [
      Z('z-ant', 'Antioquia', ['Antioquia'], 'Interrapidísimo', 9500, '1-2 días hábiles'),
      Z('z-bog', 'Bogotá y Cundinamarca', ['Bogotá D.C.', 'Cundinamarca'], 'Coordinadora', 12500, '2-3 días hábiles'),
      Z('z-eje', 'Eje cafetero y Valle', ['Caldas', 'Risaralda', 'Quindío', 'Valle del Cauca'], 'Coordinadora', 12000, '2-3 días hábiles'),
      Z('z-cen', 'Centro y Santanderes', ['Boyacá', 'Tolima', 'Huila', 'Santander', 'Norte de Santander', 'Meta', 'Casanare'], 'Servientrega', 14000, '2-4 días hábiles'),
      Z('z-car', 'Costa Caribe', ['Atlántico', 'Bolívar', 'Magdalena', 'Córdoba', 'Sucre', 'Cesar', 'La Guajira'], 'Servientrega', 15500, '3-4 días hábiles'),
      Z('z-sur', 'Pacífico y sur', ['Cauca', 'Nariño', 'Chocó', 'Putumayo', 'Caquetá', 'Arauca'], 'Interrapidísimo', 19500, '4-6 días hábiles'),
      { ...Z('z-rem', 'Zonas remotas', ['San Andrés y Providencia', 'Amazonas', 'Vaupés', 'Guainía', 'Vichada', 'Guaviare'], 'Servientrega', 38000, '6-10 días hábiles'), noFree: true },
    ],
    restCarrier: 'Servientrega', restCarrierCost: 16000, restPrice: 18000, restDays: '3-5 días hábiles',
    pickup: { enabled: true, name: 'Recoger en el taller (Medellín)' } };
  const cover = slug => MWIMG(st.products.find(p => p.slug === slug)?.image || I('engranes'), 800);
  st.collections = [
    { id: 'hogar', title: 'Hogar y plantas', description: 'Jarrones, macetas, cocina y baño.', image: cover('jarron-moderno') },
    { id: 'lamparas', title: 'Lámparas', description: 'Luz cálida impresa capa por capa.', image: cover('lampara-luna') },
    { id: 'figuras', title: 'Figuras y juguetes', description: 'Articulados, tiernos y coleccionables.', image: cover('dragon-cristal-articulado') },
    { id: 'fidgets', title: 'Fidgets antiestrés', description: 'Para no soltar en la oficina o el colegio.', image: cover('fidget-estrella') },
    { id: 'escritorio', title: 'Escritorio y setup', description: 'Soportes y organizadores.', image: cover('soporte-audifonos-curva') },
    { id: 'joyeria', title: 'Joyería y joyeros', description: 'Aretes y organizadores de joyas.', image: cover('ringosaurio') },
    { id: 'regalos', title: 'Regalos', description: 'Detalles que sorprenden.', image: cover('caja-beso') },
    { id: 'navidad', title: 'Navidad', description: 'Adornos, novenas y regalos de temporada.', image: cover('bandeja-navidena') },
    { id: 'juegos', title: 'Juegos de mesa', description: 'Ajedrez, triqui y juegos de ingenio.', image: cover('tablero-ajedrez-modular') },
    { id: 'mascotas', title: 'Mascotas', description: 'Juguetes y placas para perros y gatos.', image: cover('juguete-espiral-gatos') },
    { id: 'a-medida', title: 'A medida', description: 'Lo que imagines, impreso para ti.', image: I('engranes', 800, 1000) },
  ];
  st.theme = { ...(st.theme || {}), name: 'Nexlora 3D', lowStock: false, primary: '#ff5a1f', accent: '#0a84ff', background: '#f6f5f3', surface: '#ffffff', text: '#121212', muted: '#6b6b70', headingFont: 'Inter', bodyFont: 'Inter', radius: 20, buttonStyle: 'relleno', width: 1240, glass: true };
  st.discounts = [
    { id: 'p3-combo', code: '', title: 'Arma tu combo', type: 'escalonado', automatic: true, active: true, collections: ['hogar', 'figuras', 'fidgets', 'escritorio', 'regalos', 'joyeria', 'navidad', 'juegos', 'mascotas'], tiers: [{ qty: 2, pct: 8 }, { qty: 3, pct: 12 }, { qty: 5, pct: 15 }], combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 },
    { id: 'p3-hola', code: 'HOLA3D', type: 'porcentaje', value: 10, minSubtotal: 0, uses: 0, limit: null, active: true, once: true },
  ];
  // Sin datos inventados: la tienda real empieza limpia.
  for (const k of ['orders', 'customers', 'conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend', 'suppliers', 'purchaseOrders', 'formSubmissions']) st[k] = [];
  // Pipeline propio para las cotizaciones (como un CRM de taller).
  st.pipelines = [
    { id: 'cotiz', name: 'Cotizaciones 3D', stages: [{ id: 'nueva', name: 'Nueva solicitud' }, { id: 'revisando', name: 'Revisando modelo' }, { id: 'enviada', name: 'Cotización enviada' }, { id: 'aprobada', name: 'Aprobada · imprimiendo' }, { id: 'compro', name: 'Entregada y pagada' }, { id: 'perdido', name: 'No siguió' }] },
    ...(st.pipelines || []).filter(p => p.id !== 'cotiz'),
  ];
  st.settings.billing = { regime: 'no_iva', prefix: 'NX' };
  st.settings.assistant = { ...(st.settings.assistant || {}), name: 'Nexi', greeting: '¡Hola! Soy Nexi 🧩 ¿Buscas algo del catálogo o quieres imprimir una idea tuya?',
    rules: ['Buscar SIEMPRE en el catálogo antes de responder.', 'Si la persona quiere algo a medida, mandarla al cotizador (#/tienda/cotizar) y pedir foto o enlace del modelo y medidas.', 'Explicar que el PLA no es para calor ni sol directo; para exteriores o agua se usa PETG.', 'Tiempos: lo del catálogo se imprime al comprar y la fecha exacta sale en la ficha y en el checkout (depende de la cola); a medida 5 a 7 días; express 48 horas con recargo.', 'Nunca inventar precios de piezas a medida: dar el rango del cotizador y decir que se confirma al revisar el modelo.', 'Ante una queja, garantía, retracto o reclamo: disculparse, NUNCA negar ni discutir un derecho, explicar el camino legal (retracto 5 días hábiles y devolución en 15 días calendario; garantía de 6 meses; respuesta en 15 días hábiles) y mandar a radicar la PQR (#/tienda/pqr) para que quede constancia.', 'Si mencionan abogado, demanda o la SIC: responder con calma, ofrecer la PQR como primer paso y el contacto por WhatsApp. No prometer indemnizaciones.', 'Nunca pedir datos de tarjetas ni contraseñas por chat.'] };
  st.templates = (st.templates || []).map(t => ({ ...t, image: undefined, body: {
    bienvenida_primera_compra: 'Hola {{nombre}} 🧩 Gracias por escribirnos. Tu primera compra tiene 10 % con el código {{codigo}}. Válido 7 días.',
    pedir_resena: '{{nombre}}, ¿cómo quedó tu impresión? Mándanos una foto y te regalamos envío gratis en la próxima.',
    recompra_30_dias: '{{nombre}}, ya salieron diseños nuevos. Esta semana tienes {{codigo}} en todo el catálogo.',
  }[t.name] || t.body }));
  st.games = (st.games || []).slice(0, 1).map(g => ({ ...g, name: 'Ruleta 3D', active: true, texts: { ...g.texts, title: 'Gira y gana un descuento 🧩', subtitle: 'Un premio para tu primera impresión.' }, stats: { views: 0, plays: 0, leads: 0, wins: 0, redeemed: 0, revenue: 0 },
    prizes: [{ id: 'p1', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 50, color: '#ff5a1f' }, { id: 'p2', label: 'Envío gratis', kind: 'envio', value: 0, weight: 35, color: '#0a84ff' }, { id: 'p3', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 15, color: '#121212' }] }));
  st.workflows = (st.workflows || []).map(w => ({ ...w, stats: { enrolled: 0, sent: 0, completed: 0 }, steps: (w.steps || []).map(x => (/café/i.test(x.subject || '') ? { ...x, subject: '¿Ya elegiste tu pieza?' } : x)) }));
  st.segments = st.segments || [];
  (st.forms || []).forEach(f => {
    f.stats = { views: 0, submits: 0, closes: 0 };
    f.title = f.title.replace(' y cafeterías', '');
    f.fields = f.fields.filter(x => !/café/i.test(x.label)).map(x => (/mensual/i.test(x.label) ? { ...x, options: ['Menos de 20 piezas', '20 a 100 piezas', 'Más de 100 piezas'] } : x));
  });
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [{ label: 'Hogar', link: '#/tienda/coleccion/hogar' }, { label: 'Lámparas', link: '#/tienda/coleccion/lamparas' }, { label: 'Figuras', link: '#/tienda/coleccion/figuras' }, { label: 'Fidgets', link: '#/tienda/coleccion/fidgets' }, { label: 'Navidad', link: '#/tienda/coleccion/navidad' }, { label: 'Todo', link: '#/tienda/coleccion/todo' }, { label: 'Cotiza tu idea', link: '#/tienda/cotizar' }] }];
  const homeSecs = [
    s('announcement', { text: 'Envío gratis desde $120.000 · Imprimimos tu idea: cotiza en 1 minuto', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: 'nexlora 3D', logoImage: 'brand/nexlora-3d-mark.svg', sticky: true }),
    s('hero', { eyebrow: 'Impresión 3D en Colombia', title: 'Lo imaginas, lo imprimimos', subtitle: 'Decoración, lámparas, regalos y piezas a medida impresas capa por capa. Elige del catálogo o cotiza tu propia idea en un minuto.', button: 'Ver catálogo', link: '#/tienda/coleccion/todo', button2: 'Cotizar mi idea', link2: '#/tienda/cotizar', image: I('hero', 1800, 1100), align: 'centro', height: 'alto', overlay: 45 }),
    s('collection-tiles', { title: 'Compra por categoría', items: ['figuras', 'hogar', 'fidgets', 'navidad', 'lamparas', 'escritorio'].map(id => { const c = st.collections.find(x => x.id === id); return { title: c.title, image: c.image, link: '#/tienda/coleccion/' + id }; }) }),
    s('featured', { title: 'Lo más pedido', subtitle: 'Lleva 2 o más y ahorra hasta 15 % con «Arma tu combo»', collection: 'todas', count: 8, columns: 4 }),
    s('quote-3d', { title: '¿Tienes una idea? Cotízala ahora', text: 'Dinos el tamaño, el material y la cantidad y te damos un precio aproximado al instante. Te confirmamos por WhatsApp cuando revisemos tu modelo.' }),
    s('steps', { title: 'Así funciona tu pedido a medida', items: [{ title: 'Cotiza', text: 'Usa el cotizador o mándanos foto, medidas o el enlace del modelo (Printables, Thingiverse, MakerWorld).' }, { title: 'Aprueba', text: 'Te mostramos el modelo y el precio final. Pagas el 50 % para empezar.' }, { title: 'Imprimimos', text: 'Capa por capa, con acabado a mano. Te mandamos fotos del avance.' }, { title: 'Recibe', text: 'Envío a toda Colombia o recoges. Pagas el resto al recibir.' }] }),
    s('image-text', { image: I('mano', 1200, 900), title: 'Hecho por nosotros, pieza por pieza', text: 'No revendemos: cada pieza sale de nuestra impresora. Por eso podemos hacerla en tu color, a tu tamaño y con tu nombre.', button: 'Cotizar mi idea', link: '#/tienda/cotizar', side: 'izquierda' }),
    s('features', { title: '¿Por qué Nexlora 3D?', items: [{ icon: '🎨', title: 'En tu color', text: 'Más de 8 colores y acabado seda dorado o cobre.' }, { icon: '📐', title: 'A tu medida', text: 'Escalamos cualquier diseño al tamaño que necesitas.' }, { icon: '🌱', title: 'PLA de maíz', text: 'Material de origen vegetal para decoración y regalos.' }] }),
    s('faq', { title: 'Preguntas frecuentes', items: [
      { q: '¿Cuánto se demora mi pedido?', a: 'Lo del catálogo se imprime cuando lo pides: en la ficha del producto y en el checkout ves la fecha exacta, que depende de cuántos pedidos tengamos en cola. Las piezas a medida tardan 5 a 7 días; también hay express en 48 horas con recargo.' },
      { q: '¿Qué material usan?', a: 'PLA para decoración y regalos, PETG para piezas que van al sol, al agua o que deben aguantar golpes, y TPU para piezas flexibles.' },
      { q: '¿Puedo mandar mi propio diseño?', a: 'Sí: envía el archivo STL o 3MF, o el enlace de Printables, Thingiverse o MakerWorld. Si no tienes archivo, lo diseñamos a partir de fotos y medidas.' },
      { q: '¿Las piezas aguantan calor?', a: 'El PLA se deforma por encima de 55 °C (por ejemplo, dentro de un carro al sol). Para eso usamos PETG.' },
      { q: '¿Hacen pedidos al por mayor?', a: 'Sí: recuerdos para eventos, llaveros con logo y piezas para empresas. Desde 10 unidades el precio por unidad baja.' },
    ] }),
    s('newsletter', { title: 'Diseños nuevos cada semana', text: '10 % en tu primera compra con el código HOLA3D.', button: 'Quiero el código' }),
    s('footer', footerCfg),
  ];
  const quoteSecs = [
    s('announcement', { text: 'Respuesta por WhatsApp en menos de 24 horas', dynamic: false }),
    s('header', { logo: 'nexlora 3D', logoImage: 'brand/nexlora-3d-mark.svg', sticky: true }),
    s('quote-3d', { title: 'Cotiza tu impresión 3D', text: 'Precio aproximado al instante. Te confirmamos el valor final cuando revisemos tu modelo o tus fotos.' }),
    s('faq', { title: 'Antes de cotizar', items: [{ q: '¿Qué tamaño pongo?', a: 'El alto de la pieza en centímetros. Si es plana (un letrero o un llavero), pon el lado más largo.' }, { q: '¿Qué relleno elijo?', a: 'Ligero para decoración, normal para casi todo y resistente para piezas que soportan peso o se atornillan.' }] }),
    s('footer', footerCfg),
  ];
  const page = (id, title, slug, secs, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });

  // Páginas legales (Colombia). {{responsable}} sale de Configuración → Políticas (settings.legal).
  const legal = (id, title, slug, text, desc) => page(id, title, slug, [s('announcement', { text: 'Envío gratis desde $120.000', dynamic: true }), s('header', { logo: 'nexlora 3D', logoImage: 'brand/nexlora-3d-mark.svg', sticky: true }), s('rich-text', { title, text, align: 'izquierda' }), s('footer', footerCfg)], { title: title + ' — Nexlora 3D', description: desc });
  // Textos legales revisados con: Ley 1480 de 2011 (arts. 7-17, 47, 50, 51, 58) y su reforma Ley 2439 de 2024,
  // Ley 1581 de 2012 y Decreto 1074 de 2015 (datos personales) y Ley 2300 de 2023 (horarios de publicidad).
  // {{responsable}} y {{correo}} salen de Configuración → Políticas; si faltan, la línea no se muestra.
  const ENV = `Última actualización: 14 de diciembre de 2026.

1. Despachos. Enviamos desde Medellín a toda Colombia de lunes a viernes. Las piezas se imprimen cuando haces tu pedido: la fecha estimada aparece en cada producto y en el checkout, antes de pagar. Si no acordamos otra cosa, entregamos en máximo 30 días calendario.

2. Costo del envío. Depende del departamento y lo ves exacto en el checkout antes de confirmar. Es gratis en compras desde $120.000, excepto en zonas remotas (San Andrés y Providencia, Amazonas, Vaupés, Guainía, Vichada y Guaviare). También puedes recoger sin costo en nuestro taller de Medellín.

3. Transportadoras. Interrapidísimo, Coordinadora o Servientrega, según tu ciudad. Te enviamos el número de guía y puedes seguir tu pedido en «Mis pedidos».

4. Si un producto no está disponible. Te avisamos de inmediato y te devolvemos el 100 % de lo pagado, o te ofrecemos otra pieza si la prefieres.

5. Derecho de retracto (Ley 1480 de 2011, art. 47, modificado por la Ley 2439 de 2024). Tienes 5 días hábiles desde que recibes el producto para retractarte, sin dar explicaciones. Pídelo en «Peticiones, quejas y reclamos» (tipo «Retracto») o escríbenos. Devuelves la pieza sin uso, en su empaque y en el estado en que la recibiste; el envío de la devolución corre por tu cuenta. Te devolvemos todo lo pagado en máximo 15 días calendario desde que ejerces el derecho. No aplica a piezas hechas según tus especificaciones o personalizadas (con tu nombre, tus medidas o tu propio diseño).

6. Garantía legal (Ley 1480, arts. 7 a 17). Todas nuestras piezas tienen garantía de 6 meses desde la entrega por defectos de fabricación o de impresión: piezas que se despegan, se parten sin mal uso o no corresponden a lo que compraste. Tú eliges reparación o cambio; si el defecto se repite o no tiene arreglo, te devolvemos el dinero. Si la pieza llega rota, cuéntanos con una foto. Respondemos en máximo 15 días hábiles y, si la garantía aplica, nosotros pagamos los envíos. No cubre daños por mal uso, calor (más de 55 °C en piezas de PLA), golpes o modificaciones.

7. Reversión del pago (Ley 1480, art. 51). Si pagaste en línea con tarjeta, PSE u otro medio electrónico y hubo fraude, no hiciste esa compra, no recibiste el producto, o lo que recibiste no es lo que pediste o está defectuoso, puedes pedir la reversión dentro de los 5 días hábiles siguientes. Avísanos en «Peticiones, quejas y reclamos» (tipo «Reversión del pago»), avisa también a tu banco y devuelve el producto si lo recibiste.

8. Peticiones, quejas y reclamos. Radícalos en la página «PQR» de la tienda: recibes un número de radicado con fecha y hora, y te respondemos en máximo 15 días hábiles. Si no quedas conforme, puedes acudir a la Superintendencia de Industria y Comercio (www.sic.gov.co).

Contacto: {{responsable}}.`
  const TER = `Términos y condiciones de compra · Última actualización: 14 de diciembre de 2026.

1. Quiénes somos. Nexlora 3D es una tienda de impresión 3D con taller en Medellín, Colombia.
Responsable y dirección de notificaciones: {{responsable}}.

2. Aceptación. Para comprar marcas la casilla en la que aceptas estos términos y la política de datos. Guardamos la fecha y hora de esa aceptación junto con tu pedido.

3. Productos. Son piezas impresas en 3D capa por capa. Las líneas de capa, pequeñas variaciones de color entre lotes de filamento y marcas mínimas de los soportes son propias de esta tecnología y no se consideran defectos. Las fotos de modelos de diseñadores son de referencia: tu pieza se imprime en el color que elijas.

4. Precios. Están en pesos colombianos y son precios finales: incluyen todos los impuestos que apliquen. El envío se muestra aparte en el checkout, antes de confirmar. Si un precio aparece publicado con un error evidente, te avisamos antes de despachar y puedes cancelar sin ningún costo.

5. Pedido y constancia. Antes de confirmar ves el resumen: productos, cantidades, precio total, envío, medio de pago y fecha estimada de entrega. Al confirmar recibes el número de pedido y un enlace para seguirlo; si diste tu correo, también te llega la constancia por correo.

6. Medios de pago. Contra entrega en las ciudades habilitadas, transferencia bancaria y, cuando esté activo, pago en línea. Si pagas por transferencia, imprimimos tu pedido cuando confirmamos el pago. Las piezas a medida requieren un anticipo del 50 % y su precio final es el de la cotización que aceptes por escrito.

7. Entregas, retracto, garantía y reversión del pago. Están en la página «Envíos y devoluciones», que hace parte de estos términos.

8. Diseños de terceros. Algunos productos se basan en modelos publicados con licencias que permiten venderlos (Creative Commons BY, BY-SA o CC0). En cada uno damos el crédito a su autor. No imprimimos marcas registradas ni personajes protegidos sin autorización. Si nos envías un archivo para imprimir, declaras que tienes derecho a usarlo.

9. Uso del PLA. No es apto para calor (más de 55 °C), lavavajillas ni contacto prolongado con alimentos.

10. Menores de edad. Las compras deben hacerlas mayores de 18 años o menores con autorización de sus padres o acudientes.

11. Peticiones, quejas y reclamos. Radícalos en la página «PQR»: recibes un radicado con fecha y hora y te respondemos en máximo 15 días hábiles.

12. Ley aplicable. Estos términos se rigen por las leyes de Colombia, en especial el Estatuto del Consumidor (Ley 1480 de 2011, con la reforma de la Ley 2439 de 2024). La autoridad de protección al consumidor es la Superintendencia de Industria y Comercio (www.sic.gov.co).`
  const PRI = `Política de tratamiento de datos personales · Ley 1581 de 2012 y Decreto 1074 de 2015 · Vigente desde el 14 de diciembre de 2026.

1. Responsable del tratamiento: {{responsable}}.

2. Qué datos recogemos: nombre, celular, correo, documento (si lo das), dirección y ciudad de entrega, lo que nos cuentes en cotizaciones, formularios y solicitudes, y el historial de tus pedidos. No pedimos datos sensibles ni datos de menores de edad.

3. Para qué los usamos: (a) procesar, cobrar y entregar tus pedidos; (b) enviarte la confirmación, la guía y el estado de tu compra; (c) responder cotizaciones, garantías y PQR; (d) cumplir obligaciones legales y contables; y (e) solo si lo autorizas en una casilla aparte, enviarte ofertas por WhatsApp o correo, únicamente en el horario permitido por la Ley 2300 de 2023 (lunes a viernes de 7:00 a. m. a 7:00 p. m. y sábados de 8:00 a. m. a 3:00 p. m.). Puedes dejar de recibirlas cuando quieras.

4. Tus derechos (Ley 1581, art. 8): conocer, actualizar y rectificar tus datos; pedir prueba de la autorización que nos diste; saber cómo los usamos; revocar la autorización o pedir que los borremos cuando no exista un deber legal de conservarlos; acceder a ellos gratis; y presentar quejas ante la Superintendencia de Industria y Comercio.

5. Cómo ejercerlos: radica una solicitud de tipo «Mis datos personales» en la página «PQR» de la tienda.
También puedes escribirnos a {{correo}}.
Las consultas las respondemos en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles (la ley permite prorrogarlos 5 y 8 días hábiles más, avisándote el motivo). Las solicitudes las atiende directamente el responsable de la tienda.

6. Con quién los compartimos: con la transportadora, para entregarte; y con los proveedores tecnológicos que alojan la tienda y envían mensajes, que actúan como encargados: Supabase (base de datos, con servidores en Estados Unidos), Brevo (correos de tu pedido) y, solo si aceptas las cookies de medición, Meta y Google. Al aceptar esta política autorizas esa transmisión internacional a proveedores con niveles adecuados de protección. No vendemos tus datos.

7. Cookies: usamos almacenamiento propio del navegador para tu carrito y tus pedidos. Las cookies de Meta y Google solo se activan si las aceptas en el aviso de cookies.

8. Seguridad: la tienda funciona con conexión cifrada (HTTPS), solo el responsable accede al panel con su usuario y contraseña, y las reglas de la base de datos impiden que otras personas lean tus datos.

9. Conservación: guardamos tus datos mientras tengamos relación comercial contigo y el tiempo que exijan las normas contables y tributarias. Si cambiamos esta política de forma importante, te avisaremos antes.`
  // Página de PQR (formulario con radicado) en #/tienda/pqr.
  st.pages = [
    page('home', 'Inicio', '', homeSecs, { title: 'Nexlora 3D — impresión 3D en Colombia', description: 'Jarrones, lámparas, figuras articuladas, regalos y piezas a medida impresas en 3D. Cotiza tu idea en un minuto.' }),
    legal('envios', 'Envíos y devoluciones', 'envios-y-devoluciones', ENV, 'Tiempos, tarifas, retracto y garantía.'),
    legal('terminos', 'Términos y condiciones', 'terminos', TER, 'Condiciones de compra en Nexlora 3D.'),
    legal('privacidad', 'Privacidad y datos personales', 'privacidad', PRI, 'Tratamiento de datos personales (Ley 1581).'),
    page('cotizar', 'Cotizar', 'cotizar', quoteSecs, { title: 'Cotiza tu impresión 3D — Nexlora 3D', description: 'Precio aproximado al instante para tu pieza impresa en 3D.' }),
  ];
  return st;
}
