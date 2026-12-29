// Tienda «Ámbar Perfumería»: reventa de perfumes ORIGINALES de casas reales (árabes, diseñador y nicho),
// sellados o en decant. Catálogo, precios de referencia y notas en perfumes-catalog.js; fotos del frasco oficial
// de cada casa (1200×1200, mismo fondo) en public/ambar/p y banners compuestos en public/ambar/b.
// Trae lo de Devier: ruleta con datos antes de girar, avisos en la página, tarjeta de sellos y la encuesta de aromas.
import { uid } from '../seed.js';
import { AMBAR_ROWS } from './perfumes-catalog.js';

export const PERFUMES_VERSION = 'ambar-real-1';
const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });
const day = (d, h = 10) => { const x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 15, 0, 0); return x.toISOString(); };
const IMG = k => 'ambar/p/' + k + '.webp';
const BAN = k => 'ambar/b/' + k + '.webp';
const slug = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const r900 = n => Math.max(1000, Math.round(n / 1000) * 1000) - 100; // precios terminados en 900, como en las tiendas
const LINE = { arabes: 'Árabe', disenador: 'Diseñador', nicho: 'Nicho' };
const PARA = { hombre: 'Hombre', mujer: 'Mujer', unisex: 'Unisex' };
const FAM = { floral: 'Floral', citrico: 'Cítrico', amaderado: 'Amaderado', oriental: 'Oriental / especiado', gourmand: 'Dulce (gourmand)', fresco: 'Fresco' };
const COST = { arabes: 0.68, disenador: 0.74, nicho: 0.78 };
// Interruptor único de decants: INVIMA ha sancionado reenvasar perfume sin notificación sanitaria.
// Confirmar cómo aplica antes de venderlos; en false desaparecen variantes, textos y el 3x2.
export const CON_DECANTS = false;

// Decant: precio por ml del frasco con recargo por envasado (más alto en lo barato, menor en el nicho).
function decants(price, ml) {
  const k = price > 1000000 ? 1.05 : price > 400000 ? 1.25 : 1.7;
  const d10 = r900(Math.max(24900, (price / ml) * 10 * k));
  return [r900(Math.max(15900, d10 * 0.58)), d10];
}

export function perfumesProducts() {
  return AMBAR_ROWS.map(([key, vendor, name, conc, ml, para, line, tags, notes, price, ref, stock], i) => {
    const id = 'f' + (i + 1);
    const [d5, d10] = decants(price, ml);
    const fams = tags.filter(t => FAM[t]);
    // Aún no hay mercancía: todo va POR ENCARGO (stock = cupo que Lucas puede conseguir con su distribuidor).
    // El frasco va primero (la ficha abre en él); los decants después. Los ids no cambian: v0 = 5 ml, v1 = 10 ml, v2 = frasco.
    const sizes = [[`Frasco ${ml} ml`, price, stock, 2], ...(CON_DECANTS ? [['Decant 5 ml', d5, 20, 0], ['Decant 10 ml', d10, 20, 1]] : [])];
    const image = IMG(key); const title = `${name} — ${vendor}`;
    return {
      id, title, slug: slug(name + '-' + vendor), status: 'activo', vendor, collection: line, type: 'Perfume', image,
      images: [{ src: image, alt: `${name} de ${vendor}, frasco de ${ml} ml` }], price, compareAt: null,
      cost: Math.round(price * COST[line]), costEstimated: true, sku: 'AMB-' + key.toUpperCase(), refPrice: ref, refSource: ref ? 'Falabella Colombia, 22 dic 2026' : '',
      tags: [para, line, ...tags, 'por encargo'],
      description: `${notes}. ${conc} de ${ml} ml, original de la casa. Por encargo: lo pedimos al distribuidor y te avisamos por WhatsApp cuándo llega (normalmente de 2 a 5 días hábiles).${CON_DECANTS ? ' ¿No lo conoces? Pídelo primero en decant de 5 o 10 ml.' : ''}`,
      specs: [['Casa', vendor], ['Concentración', conc], ['Tamaño del frasco', ml + ' ml'], ['Para', PARA[para]], ['Familia', fams.map(f => FAM[f]).join(' · ')], ['Notas', notes], ['Línea', LINE[line]], ['Mejor', tags.includes('noche') && tags.includes('dia') ? 'De día y de noche' : tags.includes('noche') ? 'De noche' : 'De día']],
      options: [{ name: 'Tamaño', values: sizes.map(x => x[0]) }],
      variants: sizes.map(([size, p, st, n]) => ({ id: id + 'v' + n, options: { Tamaño: size }, price: p, compareAt: null, stock: st, sku: 'AMB-' + key.toUpperCase() + '-' + (n === 2 ? ml : 'D' + (n ? 10 : 5)), image: '' })),
      stock: sizes.reduce((a, x) => a + x[2], 0), sold: 0, createdAt: day(i + 1),
    };
  });
}

// Ruleta como la de Devier: datos antes de girar, premio fijo por correo.
export const perfumesRuleta = g => ({
  ...g, type: 'ruleta', name: 'Ruleta de bienvenida Ámbar', active: true, ask: 'antes', spinColor: '#b08d57', frequency: '7-dias', position: 'centro',
  trigger: { type: 'tiempo-scroll', seconds: 6, scroll: 40 },
  texts: { title: 'Gira y descubre tu regalo', subtitle: 'Déjanos tus datos y gira: el premio llega a tu correo', cta: 'Girar', win: '¡Ganaste {{premio}}!', lose: 'Esta vez no salió, pero tienes envío gratis desde $180.000.', claim: 'Recibir mi código', birthday: 'Tendrás 20 % en tu mes de cumpleaños', teaser: 'Tu regalo' },
  prizes: [
    { id: 'p1', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 80, color: '#1c1917' },
    { id: 'p2', label: 'Envío gratis', kind: 'envio', value: 0, weight: 10, color: '#f5efe6' },
    { id: 'p3', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 10, color: '#b08d57' },
    { id: 'p4', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 0, color: '#1c1917' },
    { id: 'p5', label: 'Envío gratis', kind: 'envio', value: 0, weight: 0, color: '#f5efe6' },
    { id: 'p6', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 0, color: '#b08d57' },
  ],
  codeDays: 15, minSubtotal: 0, stats: { views: 0, plays: 0, wins: 0, leads: 0, redeemed: 0, revenue: 0 },
});

// Primera compra (Proveedores → Primera compra): 5 árabes de alta rotación, 2 de cada uno = 10 frascos.
// Se eligen porque se piden mucho en Medellín, cuestan poco por unidad (poco capital en riesgo) y se pueden
// vender también en decant. El costo arranca ESTIMADO: se reemplaza por el de la cotización o factura.
const STARTER = [['f1', 'el más pedido; unisex'], ['f2', 'el árabe de mujer que más se pide'], ['f3', 'para él, de noche'], ['f8', 'fresco, muy conocido'], ['f11', 'dulce, para él']];
export function ambarStarter(products) {
  return {
    note: 'Propuesta para empezar: 5 árabes que se piden mucho y cuestan poco por unidad, 2 de cada uno. Elige el proveedor, pon el costo de tu cotización y mira si la ganancia te sirve antes de comprar.',
    feePct: 0, feeFixed: 0, shipPerUnit: 0, freight: 0,
    items: STARTER.map(([pid, why]) => { const p = products.find(x => x.id === pid); const v = p.variants.find(x => x.id === pid + 'v2'); return { productId: pid, variantId: v.id, qty: 2, cost: p.cost, sell: v.price, supplierId: '', realCost: false, why }; }),
  };
}

// Colecciones automáticas por etiqueta (un perfume árabe de hombre sale en «Árabes» y en «Para él»).
const COLS = [
  ['arabes', 'Árabes', 'Lattafa, Armaf, Afnan, Rasasi: los que se agotan.', 'arabes'],
  ['para-ella', 'Para ella', 'Florales, frutales y dulces.', 'mujer'],
  ['para-el', 'Para él', 'Maderas, cuero, frescos y especiados.', 'hombre'],
  ['unisex', 'Unisex', 'Para compartir.', 'unisex'],
  ['nicho', 'Nicho', CON_DECANTS ? 'Casas de autor. También en decant.' : 'Casas de autor, por encargo.', 'nicho'],
  ['disenador', 'Diseñador', 'Las casas de siempre, por encargo.', 'disenador'],
];
const TILE = { arabes: 'col-arabes', 'para-ella': 'col-para-ella', 'para-el': 'col-para-el', unisex: 'col-unisex', nicho: 'col-nicho', disenador: 'col-para-el' };

export function perfumesState(base) {
  const st = structuredClone(base);
  st._template = PERFUMES_VERSION; st._recorrido3d = true;
  st.settings.storeName = 'Ámbar Perfumería';
  st.settings.logoImage = ''; st.settings.favicon = '';
  st.settings.shipping = { ...(st.settings.shipping || {}), freeFrom: 180000, pickup: { enabled: true, name: 'Recoger en Medellín (coordinamos por WhatsApp)' } };
  st.settings.assistant = { ...(st.settings.assistant || {}), name: 'Ámbar', greeting: '¡Hola! Soy Ámbar 🌸 ¿Buscas un perfume para ti o para regalar? Cuéntame qué aromas te gustan o cuál usas hoy.',
    rules: ['Buscar SIEMPRE en el catálogo antes de responder. Si no aparece, ofrecer conseguirlo por encargo (2 a 5 días hábiles).', CON_DECANTS ? 'Si no sabe cuál elegir, recomendar el decant de 5 o 10 ml o la encuesta «Encuentra tu aroma».' : 'Si no sabe cuál elegir, recomendar la encuesta «Encuentra tu aroma». Todavía no vendemos decants.', 'Decir siempre que son originales y sellados; nunca prometer réplicas, «inspirados» ni «1.1».', 'Si preguntan por un árabe parecido a uno de diseñador, se puede decir que «recuerda a», sin decir que es igual.'] };
  st.settings.email = 'hola@ejemplo.com';
  st.products = perfumesProducts();
  st.collections = COLS.map(([id, title, description, tag]) => ({ id, title, description, image: BAN(TILE[id]), rules: [{ field: 'tag', op: 'eq', value: tag }], match: 'all' }));
  st.suppliers = []; st.purchaseOrders = [];
  st.starterKit = ambarStarter(st.products);
  // Ofertas: escalonado automático, 3x2 en decants, código de bienvenida y envío gratis.
  st.discounts = [
    { id: 'am-combo', code: '', title: 'Lleva 2 perfumes y ahorra', type: 'escalonado', automatic: true, active: true, collections: COLS.map(c => c[0]), tiers: [{ qty: 2, pct: 8 }, { qty: 3, pct: 12 }], combinable: false, uses: 0, limit: null },
    { id: 'am-hola', code: 'BIENVENIDA10', type: 'porcentaje', value: 10, minSubtotal: 150000, uses: 0, limit: null, active: true, once: true },
    { id: 'am-envio', code: 'ENVIOAMBAR', type: 'envio', value: 0, minSubtotal: 120000, uses: 0, limit: 200, active: true },
    // APAGADO: el 3x2 todavía no distingue decants de frascos (comparten producto) y regalaría un frasco.
    // Activarlo solo cuando el descuento tenga alcance por variante en pricing.js y en nx_line_in (schema.sql).
    ...(CON_DECANTS ? [{ id: 'am-decants', code: 'DECANTS3X2', title: 'Decants 3x2', type: 'bxgy', buyQty: 2, getQty: 1, value: 100, scope: 'todo', uses: 0, limit: 100, active: false }] : []),
  ];
  for (const k of ['conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend']) st[k] = [];
  // Clientes de PRUEBA (correos @example.com). Valeria lleva 2 compras pagadas: su tarjeta de sellos muestra el 10 % listo.
  const C = (id, name, city, tags, source, d) => ({ id, name, email: id + '@example.com', phone: '+57 300 000 ' + id.replace(/\D/g, '').padStart(4, '0'), city, tags, marketing: true, source, createdAt: day(d) });
  st.customers = [C('am1', 'Valeria Gómez', 'Medellín', ['aroma:floral'], 'Tienda online', 90), C('am2', 'Tomás Herrera', 'Envigado', ['aroma:amaderado'], 'Ruleta de bienvenida', 40), C('am3', 'Isabel Cano', 'Bogotá', [], 'Instagram', 20)];
  const P = id => st.products.find(p => p.id === id);
  const order = (n, cust, d, lines, payment = 'pagado') => {
    const items = lines.map(([pid, vk, qty]) => { const p = P(pid); const v = p.variants.find(x => x.id === pid + 'v' + vk); return { productId: pid, variantId: v.id, title: p.title + ' · ' + v.options.Tamaño, price: v.price, qty, image: p.image, tierOff: 0 }; });
    const sub = items.reduce((a, x) => a + x.price * x.qty, 0); const ship = sub >= 180000 ? 0 : 12000;
    return { id: 'amo' + n, number: 7000 + n, customerId: cust, items, subtotal: sub, shipping: ship, discount: 0, tierDiscount: 0, codeDiscount: 0, total: sub + ship, payment, fulfillment: payment === 'pagado' ? 'enviado' : 'sin preparar', channel: 'Tienda online', createdAt: day(d), department: 'Antioquia', city: 'Medellín', address: 'Calle 10 # 43-20', paymentMethod: 'transferencia', codStatus: null, code: '', notes: '', utm: null };
  };
  st.orders = [order(1, 'am1', 70, [['f2', 2, 1]]), order(2, 'am1', 25, [['f30', 2, 1], ...(CON_DECANTS ? [['f41', 1, 1]] : [])]), order(3, 'am2', 10, [['f3', 2, 1]]), order(4, 'am3', 1, [['f27', 2, 1]], 'pendiente')];
  st.games = [perfumesRuleta({ id: 'am-ruleta' }), ...(st.games || []).filter(g => g.type !== 'ruleta').map(g => ({ ...g, active: false }))];
  st.forms = (st.forms || []).map(f => ({ ...f, active: false }));
  st.apps = { ...(st.apps || {}), avisos: { installed: true, max: 5 }, sellos: { installed: true, name: 'Tarjeta Ámbar', total: 7, months: 12, collections: [], color: '#7a1f2b', rewards: [{ after: 2, type: 'porcentaje', value: 10 }, { after: 4, type: 'porcentaje', value: 20 }, { after: 6, type: 'regalo', text: 'Lleva 2 perfumes y el de menor precio sale gratis' }] } };
  st.theme = { ...(st.theme || {}), name: 'Ámbar', primary: '#1c1917', accent: '#b08d57', background: '#faf7f2', surface: '#ffffff', text: '#1c1917', muted: '#6b6259', headingFont: 'Playfair Display', bodyFont: 'Inter', radius: 6, buttonStyle: 'relleno', width: 1240 };
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [...COLS.slice(0, 5).map(([id, title]) => ({ label: title, link: '#/tienda/coleccion/' + id })), { label: 'Todo', link: '#/tienda/coleccion/todo' }, { label: 'Encuentra tu aroma', link: '#/tienda/p/encuentra-tu-aroma' }] }];
  const BRANDS = ['Lattafa', 'Armaf', 'Afnan', 'Rasasi', 'Al Haramain', 'Dior', 'Chanel', 'Carolina Herrera', 'Jean Paul Gaultier', 'Versace', 'Valentino', 'Yves Saint Laurent', 'Lancôme', 'Creed', 'Parfums de Marly', 'Tom Ford'];
  const slide = (eyebrow, title, text, button, link, k) => ({ eyebrow, title, text, button, link, image: BAN(k), mobileImage: BAN(k + '-movil') });
  const homeSecs = [
    s('announcement', { text: CON_DECANTS ? 'Envío gratis desde $180.000 · Decants de 5 y 10 ml para probar antes de comprar' : 'Envío gratis desde $180.000 · Perfumes originales por encargo', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: 'ÁMBAR', sticky: true }),
    s('slideshow', { seconds: 6, height: 'automatico', align: 'izquierda', overlay: 10, items: [
      slide('Árabes originales', 'Khamrah, Yara, Asad y los que se agotan', CON_DECANTS ? 'Frascos desde $119.900 y decants desde $15.900. Por encargo.' : 'Frascos desde $119.900. Por encargo.', 'Ver árabes', '#/tienda/coleccion/arabes', 'slide-arabes'),
      slide('Diseñador · sellado', 'Sauvage, Good Girl, Libre, Le Male Elixir', 'Las casas de siempre, por debajo del precio de las grandes tiendas.', 'Ver diseñador', '#/tienda/coleccion/disenador', 'slide-disenador'),
      CON_DECANTS ? slide('Nicho en decant', 'Prueba Aventus o Baccarat Rouge sin pagar el frasco', 'Envasados del frasco original, en atomizador de vidrio de 5 o 10 ml.', 'Ver nicho', '#/tienda/coleccion/nicho', 'slide-nicho')
        : slide('Nicho', 'Aventus, Baccarat Rouge 540, Layton', 'Casas de autor, por encargo.', 'Ver nicho', '#/tienda/coleccion/nicho', 'slide-nicho'),
    ] }),
    s('marquee', { text: (CON_DECANTS ? 'Originales · Decants del frasco original · ' : 'Originales · Por encargo · ') + 'Envíos a toda Colombia · Entregas en Medellín y el Valle de Aburrá · Paga por transferencia o contra entrega', speed: 40, style: 'estrella' }),
    s('collection-tiles', { title: 'Compra por estilo', items: COLS.filter(c => c[0] !== 'unisex').slice(0, 4).map(([id, title]) => ({ title, image: BAN(TILE[id]), link: '#/tienda/coleccion/' + id })) }),
    s('featured', { title: 'Los árabes que todos piden', subtitle: 'Duran todo el día y cuestan una fracción del diseñador. Lleva 2 y suma 8 % menos.', collection: 'arabes', count: 8, columns: 4, button: 'Ver todos los árabes' }),
    s('split-banners', { items: [{ title: CON_DECANTS ? 'Decants: pruébalo 5 días antes del frasco' : 'Nicho y de autor', button: 'Ver nicho →', link: '#/tienda/coleccion/nicho', image: BAN('split-decants') }, { title: 'Para regalar esta Navidad', button: 'Ver para ella →', link: '#/tienda/coleccion/para-ella', image: BAN('split-regalo') }] }),
    s('featured', { title: 'Para él', subtitle: 'Asad, Club de Nuit, Sauvage, Bleu, Le Male Elixir…', collection: 'para-el', count: 8, columns: 4, button: 'Ver para él' }),
    // Frasco de muestra (no es un perfume del catálogo): enseña cómo es por dentro y lleva al test de aromas.
    s('recorrido-3d', { modelo: 'Perfume (se abre y rocía)', marca: 'ÁMBAR', foto: 'ambar/b/recorrido.webp', fondo: '#2b1f17', tono: '#c9781f', largo: 4, title: 'Un perfume por dentro', text: 'Desliza y míralo abrirse.', items: [{ title: 'Del tubo a tu piel', text: 'La bomba sube el perfume por el tubo y el atomizador lo vuelve rocío.' }, { title: 'Ahora, encuentra el tuyo', text: 'Cuatro preguntas y te decimos qué perfumes van contigo.' }], button: 'Encuentra tu aroma', link: '#/tienda/p/encuentra-tu-aroma' }),
    s('scent-quiz', { eyebrow: 'Test de 30 segundos', title: 'Encuentra tu aroma', text: 'Responde 4 preguntas y te decimos qué perfumes van contigo.', image: BAN('bg-test'), count: 3, mailTitle: '¿Te avisamos cuando lleguen perfumes con tu perfil?' }),
    s('featured', { title: 'Para ella', subtitle: 'Good Girl, La Vie est Belle, Libre, Cloud, Yara…', collection: 'para-ella', count: 8, columns: 4, button: 'Ver para ella' }),
    s('logos', { title: 'Casas que vendemos', items: BRANDS.map(text => ({ text })) }),
    s('features', { title: 'Por qué comprar aquí', items: [{ icon: '🔒', title: 'Originales', text: 'Solo perfumes originales de cada casa, comprados a distribuidor. Nada de réplicas.' }, CON_DECANTS ? { icon: '🧪', title: 'Pruébalo en decant', text: '5 o 10 ml envasados del frasco original para usarlo varios días antes de llevar el grande.' } : { icon: '📦', title: 'Por encargo', text: 'Lo pedimos al distribuidor y te avisamos por WhatsApp cuándo llega.' }, { icon: '⭐', title: 'Tarjeta de sellos', text: 'Cada compra suma: 2 compras 10 %, 4 compras 20 % y un regalo en la 7.ª.' }] }),
    s('faq', { title: 'Preguntas frecuentes', items: [{ q: '¿Son originales?', a: 'Sí. Somos revendedores: los pedimos a distribuidores e importadores. No vendemos réplicas, «inspirados» ni «1.1».' }, { q: '¿Cuánto tarda mi perfume?', a: 'Trabajamos por encargo: normalmente de 2 a 5 días hábiles para tenerlo, más el envío. Te avisamos por WhatsApp.' }, ...(CON_DECANTS ? [{ q: '¿Qué es un decant?', a: 'Una porción de 5 o 10 ml sacada del frasco original y envasada en un atomizador de vidrio. Sirve para probarlo varios días.' }] : []), { q: '¿Por qué los árabes son tan baratos si duran tanto?', a: 'Casas como Lattafa o Armaf fabrican en Emiratos con su propia línea de producción y venden mucho volumen. Son originales de esas casas, no copias de otras.' }, { q: '¿Hacen entregas en Medellín?', a: 'Sí. En Medellín y el Valle de Aburrá coordinamos la entrega por WhatsApp; al resto del país enviamos por transportadora.' }, { q: '¿Cómo funciona la tarjeta de sellos?', a: 'Cada compra pagada con tu correo suma un sello. Con 2 tienes 10 % y con 4 tienes 20 % en la compra siguiente; en la 7.ª te llevas un perfume gratis junto con otro. Los sellos valen 12 meses.' }, { q: '¿Puedo cambiarlo si no me gusta?', a: 'Si está sellado, tienes 5 días hábiles de retracto. ' + (CON_DECANTS ? 'Los decants no tienen cambio porque se abren al envasarlos.' : '') }] }),
    s('newsletter', { title: 'Lanzamientos y ofertas antes que nadie', text: '10 % en tu primera compra desde $150.000 con el código BIENVENIDA10.', button: 'Quiero el código' }),
    s('footer', { text: 'Ámbar Perfumería · Medellín, Colombia · Perfumes originales de reventa. Las marcas y fotos de los frascos pertenecen a cada casa.', columns: [{ title: 'Perfumes', links: 'Árabes, Para ella, Para él, Unisex, Nicho' }, { title: 'Ayuda', links: 'Envíos, Retracto, Contacto' }] }),
  ];
  const page = (id, title, slugv, secs, seo) => ({ id, title, slug: slugv, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  const quiz = homeSecs.find(x => x.type === 'scent-quiz');
  st.pages = [page('home', 'Inicio', '', homeSecs, { title: 'Ámbar Perfumería — perfumes originales en Medellín', description: 'Perfumes originales árabes, de diseñador y nicho, sellados o en decant. Medellín y envíos a toda Colombia.' }),
    page('aroma', 'Encuentra tu aroma', 'encuentra-tu-aroma', [homeSecs[1], s('scent-quiz', { ...quiz.settings, count: 4 }), homeSecs[homeSecs.length - 1]].map(x => ({ ...x, id: uid('s') })), { title: 'Encuentra tu aroma — Ámbar Perfumería', description: 'Test de 4 preguntas para saber qué perfume va contigo.' }),
    ...(st.pages || []).filter(p => p.id !== 'home')];
  return st;
}
