// Tienda de PRUEBA «Ámbar Perfumería»: reventa de perfumes de varias casas (compra a distribuidores y
// revende, también en decants). Marcas, nombres y precios son de EJEMPLO (casas ficticias) para no
// inventar datos de marcas reales: al cargar el catálogo real se reemplazan. Trae lo de Devier:
// ruleta con datos antes de girar, avisos en la página, tarjeta de sellos y la encuesta de aromas.
import { uid } from '../seed.js';

const ph = (id, w = 900, h = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&auto=format&q=75`;
const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });
const day = (d, h = 10) => { const x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 15, 0, 0); return x.toISOString(); };

// [id, nombre, casa, colección, notas, etiquetas del test, precio 100 ml, antes, stock]
const ROWS = [
  ['f1', 'Noir Velours', 'Maison Lune', 'para-el', 'Cuero, oud y pimienta negra', ['hombre', 'amaderado', 'oriental', 'noche', 'intenso'], 389000, 459000, 6],
  ['f2', 'Fleur de Sel', 'Casa Verbena', 'para-ella', 'Peonía, sal marina y almizcle', ['mujer', 'floral', 'fresco', 'dia', 'suave'], 329000, null, 9],
  ['f3', 'Vainilla Negra', 'Atelier Sombra', 'unisex', 'Vainilla de Madagascar, tabaco y haba tonka', ['unisex', 'gourmand', 'oriental', 'noche', 'intenso'], 419000, 489000, 4],
  ['f4', 'Bergamota 21', 'Studio Norte', 'unisex', 'Bergamota, neroli y vetiver', ['unisex', 'citrico', 'fresco', 'dia', 'suave'], 279000, null, 12],
  ['f5', 'Rosa Imperial', 'Maison Lune', 'para-ella', 'Rosa turca, lichi y pachulí', ['mujer', 'floral', 'oriental', 'noche', 'dia'], 359000, 419000, 7],
  ['f6', 'Brisa Atlántica', 'Costa Azul', 'para-el', 'Notas marinas, menta y cedro', ['hombre', 'fresco', 'citrico', 'dia', 'suave'], 249000, null, 15],
  ['f7', 'Café de Medianoche', 'Atelier Sombra', 'para-el', 'Café tostado, cardamomo y ámbar', ['hombre', 'gourmand', 'oriental', 'noche', 'intenso'], 339000, null, 3],
  ['f8', 'Jardín de Azahar', 'Casa Verbena', 'para-ella', 'Azahar, jazmín y mandarina', ['mujer', 'floral', 'citrico', 'dia'], 299000, 349000, 10],
  ['f9', 'Santal Blanc', 'Studio Norte', 'nicho', 'Sándalo, cardamomo e iris', ['unisex', 'amaderado', 'dia', 'noche'], 529000, null, 2],
  ['f10', 'Ámbar Real', 'Maison Lune', 'nicho', 'Ámbar gris, labdanum e incienso', ['unisex', 'oriental', 'amaderado', 'noche', 'intenso'], 589000, 649000, 2],
  ['f11', 'Pera y Praliné', 'Dulce Atelier', 'para-ella', 'Pera, praliné y vainilla', ['mujer', 'gourmand', 'dia', 'noche'], 269000, null, 11],
  ['f12', 'Té Verde y Higo', 'Costa Azul', 'unisex', 'Té verde, hoja de higo y almizcle', ['unisex', 'fresco', 'dia', 'suave'], 239000, null, 0],
  ['f13', 'Cedro Ahumado', 'Atelier Sombra', 'para-el', 'Cedro, abedul ahumado y lavanda', ['hombre', 'amaderado', 'noche', 'intenso'], 309000, 369000, 5],
  ['f14', 'Iris Poudré', 'Casa Verbena', 'nicho', 'Iris, violeta y almizcle blanco', ['mujer', 'floral', 'dia', 'suave'], 499000, null, 3],
  ['f15', 'Limón de Amalfi', 'Studio Norte', 'unisex', 'Limón, pomelo y jengibre', ['unisex', 'citrico', 'fresco', 'dia'], 219000, 259000, 14],
  ['f16', 'Oud Nocturno', 'Maison Lune', 'nicho', 'Oud, rosa negra y azafrán', ['unisex', 'oriental', 'amaderado', 'noche', 'intenso'], 649000, null, 1],
];
// Frascos dibujados (SVG): las fotos de stock traen marcas reales y aquí las casas son de ejemplo.
const SHAPES = ['cuadrado', 'redondo', 'alto', 'facetado'];
const LIQ = { floral: ['#f6c1cf', '#e98aa6'], citrico: ['#fbe39b', '#f2b84b'], amaderado: ['#d9a66b', '#8a5a2b'], oriental: ['#c9753d', '#7a2e12'], gourmand: ['#e8b98a', '#9b5e33'], fresco: ['#bfe6ef', '#5fb3c9'] };
const BG = { floral: '#f8ece9', citrico: '#f8f2e1', amaderado: '#efe6dc', oriental: '#efe2d8', gourmand: '#f4ebe2', fresco: '#e6f1f3' };
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function bottle({ name, house, fam = 'amaderado', shape = 'cuadrado', cap = '#1c1917', bg }) {
  const [l1, l2] = LIQ[fam] || LIQ.amaderado; const B = bg || BG[fam] || '#f3eee8';
  const body = {
    cuadrado: '<rect x="290" y="330" width="320" height="380" rx="34"/>',
    redondo: '<circle cx="450" cy="520" r="200"/>',
    alto: '<rect x="335" y="270" width="230" height="450" rx="60"/>',
    facetado: '<path d="M330 330 L570 330 L630 420 L630 640 L570 720 L330 720 L270 640 L270 420 Z"/>',
  }[shape];
  const top = shape === 'alto' ? 270 : shape === 'redondo' ? 320 : 330;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 900"><defs><radialGradient id="g" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${B}"/></radialGradient><linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${l1}"/><stop offset="1" stop-color="${l2}"/></linearGradient><linearGradient id="c" x1="0" x2="1"><stop offset="0" stop-color="${cap}"/><stop offset=".45" stop-color="#ffffff" stop-opacity=".35"/><stop offset="1" stop-color="${cap}"/></linearGradient><clipPath id="k">${body}</clipPath></defs>`
    + `<rect width="900" height="900" fill="url(#g)"/><ellipse cx="450" cy="760" rx="230" ry="26" fill="#000" opacity=".12"/>`
    + `<rect x="410" y="${top - 46}" width="80" height="50" fill="#d8d2c8"/><rect x="380" y="${top - 150}" width="140" height="110" rx="14" fill="${cap}"/><rect x="380" y="${top - 150}" width="140" height="110" rx="14" fill="url(#c)" opacity=".6"/>`
    + `<g fill="url(#l)" opacity=".9">${body}</g><g clip-path="url(#k)"><rect x="0" y="0" width="900" height="${top + 40}" fill="#fff" opacity=".35"/><rect x="300" y="250" width="40" height="520" fill="#fff" opacity=".35" transform="rotate(8 320 500)"/></g><g fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="5">${body}</g>`
    + `<rect x="345" y="455" width="210" height="125" rx="6" fill="#fffaf3" opacity=".94"/><text x="450" y="500" text-anchor="middle" font-family="Georgia, serif" font-size="${name.length > 12 ? 21 : 26}" fill="#2a211b">${esc(name)}</text><text x="450" y="535" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" letter-spacing="3" fill="#7a6a5c">${esc(house.toUpperCase())}</text><text x="450" y="560" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#9a8a7c">EAU DE PARFUM</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
const CAPS = ['#1c1917', '#b08d57', '#6b4423', '#c0c0c0'];

const slug = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const round = n => Math.round(n / 1000) * 1000 - 100;

export function perfumesProducts() {
  return ROWS.map(([id, title, vendor, collection, notes, tags, price, compareAt, stock], i) => {
    const fam = ['floral', 'citrico', 'amaderado', 'oriental', 'gourmand', 'fresco'].find(t => tags.includes(t));
    const image = bottle({ name: title, house: vendor, fam, shape: SHAPES[i % 4], cap: CAPS[(i * 3) % 4] });
    const sizes = [['Decant 10 ml', round(price * 0.16), 30], ['50 ml', round(price * 0.62), Math.ceil(stock / 2)], ['100 ml', price, stock]];
    return {
      id, title: `${title} — ${vendor}`, slug: slug(title + '-' + vendor), status: 'activo', vendor, collection, type: 'Perfume', image,
      images: [{ src: image, alt: title }], price, compareAt, cost: Math.round(price * 0.58), sku: 'AMB-' + id.toUpperCase(),
      tags: [...tags, ...(compareAt ? ['oferta'] : []), ...(['f3', 'f5', 'f6', 'f8'].includes(id) ? ['más vendido'] : [])],
      description: `${notes}. Original y sellado, comprado a distribuidor. También en decant de 10 ml para probarlo antes de llevar el frasco.`,
      options: [{ name: 'Tamaño', values: sizes.map(x => x[0]) }],
      variants: sizes.map(([size, p, st], k) => ({ id: id + 'v' + k, options: { Tamaño: size }, price: p, compareAt: k === 2 ? compareAt : compareAt ? round(compareAt * (k ? 0.62 : 0.16)) : null, stock: st, sku: 'AMB-' + id.toUpperCase() + '-' + (k ? size.replace(/\D/g, '') : 'D10'), image: '' })),
      stock: stock + 30 + Math.ceil(stock / 2), sold: 40 - i * 2, createdAt: day(i * 4 + 1),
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

const COLS = [
  ['para-ella', 'Para ella', 'Florales, frutales y dulces.', '1592945403244-b3fbafd7f539'],
  ['para-el', 'Para él', 'Maderas, cuero y frescos.', '1523293182086-7651a899d37f'],
  ['unisex', 'Unisex', 'Para compartir.', '1594035910387-fea47794261f'],
  ['nicho', 'Nicho', 'Casas pequeñas, perfumes de autor.', '1587017539504-67cfbddac569'],
];

export function perfumesState(base) {
  const st = structuredClone(base);
  st.settings.storeName = 'Ámbar Perfumería';
  st.settings.logoImage = ''; st.settings.favicon = '';
  st.settings.shipping = { ...(st.settings.shipping || {}), freeFrom: 180000, pickup: { enabled: false, name: 'Recoger en la tienda' } };
  st.settings.assistant = { ...(st.settings.assistant || {}), name: 'Ámbar', greeting: '¡Hola! Soy Ámbar 🌸 ¿Buscas un perfume para ti o para regalar? Cuéntame qué aromas te gustan.',
    rules: ['Buscar SIEMPRE en el catálogo antes de responder. Si no aparece, ofrecer conseguirlo por encargo.', 'Si no sabe cuál elegir, recomendar el decant de 10 ml o la encuesta «Encuentra tu aroma».', 'Decir siempre que son originales y sellados; nunca prometer réplicas ni «inspirados».'] };
  st.settings.email = 'hola@ejemplo.com';
  st.products = perfumesProducts();
  const tile = { 'para-ella': ['Para ella', 'floral', 'redondo', '#b08d57'], 'para-el': ['Para él', 'amaderado', 'cuadrado', '#1c1917'], unisex: ['Unisex', 'fresco', 'alto', '#c0c0c0'], nicho: ['Nicho', 'oriental', 'facetado', '#6b4423'] };
  const tileImg = id => bottle({ name: tile[id][0], house: 'Ámbar', fam: tile[id][1], shape: tile[id][2], cap: tile[id][3] });
  st.collections = COLS.map(([id, title, description]) => ({ id, title, description, image: tileImg(id) }));
  st.suppliers = []; st.purchaseOrders = [];
  // Ofertas para probar: escalonado automático, 2x1 en decants, código de bienvenida y envío gratis.
  st.discounts = [
    { id: 'am-combo', code: '', title: 'Lleva 2 perfumes y ahorra', type: 'escalonado', automatic: true, active: true, collections: COLS.map(c => c[0]), tiers: [{ qty: 2, pct: 8 }, { qty: 3, pct: 12 }], combinable: true, uses: 0, limit: null },
    { id: 'am-hola', code: 'BIENVENIDA10', type: 'porcentaje', value: 10, minSubtotal: 150000, uses: 0, limit: null, active: true, once: true },
    { id: 'am-envio', code: 'ENVIOAMBAR', type: 'envio', value: 0, minSubtotal: 120000, uses: 0, limit: 200, active: true },
    { id: 'am-decants', code: 'DECANTS3X2', title: 'Decants 3x2', type: 'bxgy', buyQty: 2, getQty: 1, value: 100, scope: 'todo', uses: 0, limit: null, active: true },
  ];
  for (const k of ['conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend']) st[k] = [];
  // Clientes ficticios. Valeria lleva 2 compras pagadas: su tarjeta de sellos muestra el 10 % listo.
  const C = (id, name, city, tags, source, d) => ({ id, name, email: id + '@example.com', phone: '+57 300 000 ' + id.replace(/\D/g, '').padStart(4, '0'), city, tags, marketing: true, source, createdAt: day(d) });
  st.customers = [C('am1', 'Valeria Gómez', 'Bogotá', ['aroma:floral'], 'Tienda online', 90), C('am2', 'Tomás Herrera', 'Medellín', ['aroma:amaderado'], 'Ruleta de bienvenida', 40), C('am3', 'Isabel Cano', 'Cali', [], 'Instagram', 20)];
  const P = id => st.products.find(p => p.id === id);
  const order = (n, cust, d, lines, payment = 'pagado') => {
    const items = lines.map(([pid, vk, qty]) => { const p = P(pid); const v = p.variants[vk]; return { productId: pid, variantId: v.id, title: p.title + ' · ' + v.options.Tamaño, price: v.price, qty, image: p.image, tierOff: 0 }; });
    const sub = items.reduce((a, x) => a + x.price * x.qty, 0); const ship = sub >= 180000 ? 0 : 12000;
    return { id: 'amo' + n, number: 7000 + n, customerId: cust, items, subtotal: sub, shipping: ship, discount: 0, tierDiscount: 0, codeDiscount: 0, total: sub + ship, payment, fulfillment: payment === 'pagado' ? 'enviado' : 'sin preparar', channel: 'Tienda online', createdAt: day(d), department: 'Bogotá D.C.', city: 'Bogotá', address: 'Calle 85 # 12-30', paymentMethod: 'transferencia', codStatus: null, code: '', notes: '', utm: null };
  };
  st.orders = [order(1, 'am1', 70, [['f2', 2, 1]]), order(2, 'am1', 25, [['f8', 1, 1], ['f4', 0, 1]]), order(3, 'am2', 10, [['f1', 2, 1]]), order(4, 'am3', 1, [['f11', 1, 1]], 'pendiente')];
  st.games = [perfumesRuleta({ id: 'am-ruleta' }), ...(st.games || []).filter(g => g.type !== 'ruleta').map(g => ({ ...g, active: false }))];
  st.forms = (st.forms || []).map(f => ({ ...f, active: false }));
  st.apps = { ...(st.apps || {}), avisos: { installed: true, max: 5 }, sellos: { installed: true, name: 'Tarjeta Ámbar', total: 7, months: 12, collections: [], color: '#7a1f2b', rewards: [{ after: 2, type: 'porcentaje', value: 10 }, { after: 4, type: 'porcentaje', value: 20 }, { after: 6, type: 'regalo', text: 'Lleva 2 perfumes y el de menor precio sale gratis' }] } };
  st.theme = { ...(st.theme || {}), name: 'Ámbar', primary: '#1c1917', accent: '#b08d57', background: '#faf7f2', surface: '#ffffff', text: '#1c1917', muted: '#6b6259', headingFont: 'Playfair Display', bodyFont: 'Inter', radius: 6, buttonStyle: 'relleno', width: 1240 };
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [...COLS.map(([id, title]) => ({ label: title, link: '#/tienda/coleccion/' + id })), { label: 'Ofertas', link: '#/tienda/coleccion/todo' }, { label: 'Encuentra tu aroma', link: '#/tienda/p/encuentra-tu-aroma' }] }];
  const homeSecs = [
    s('announcement', { text: 'Envío gratis desde $180.000 · Decants de 10 ml para probar antes de comprar', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: 'ÁMBAR', sticky: true }),
    s('hero', { eyebrow: 'Perfumería de reventa', title: 'Perfumes originales de muchas casas, a mejor precio', subtitle: 'Compramos a distribuidores y te lo vendemos sellado, o en decant para que lo pruebes primero.', button: 'Ver perfumes', link: '#/tienda/coleccion/todo', button2: 'Encuentra tu aroma', link2: '#/tienda/p/encuentra-tu-aroma', image: ph('1622618991746-fe6004db3a47', 1800, 1000), height: 'grande' }),
    s('collection-tiles', { title: 'Compra por estilo', items: COLS.map(([id, title]) => ({ title, image: tileImg(id), link: '#/tienda/coleccion/' + id })) }),
    s('featured', { title: 'En oferta esta semana', subtitle: 'Precio tachado = precio anterior. Lleva 2 y suma 8 % más.', collection: 'todas', count: 8, columns: 4, button: 'Ver todo' }),
    s('scent-quiz', { eyebrow: 'Test de 30 segundos', title: 'Encuentra tu aroma', text: 'Responde 4 preguntas y te decimos qué perfumes van contigo.', image: ph('1622618991746-fe6004db3a47', 1600, 900), count: 3, mailTitle: '¿Te avisamos cuando lleguen perfumes con tu perfil?' }),
    s('featured', { title: 'Nicho y de autor', subtitle: 'Casas pequeñas que no encuentras en el centro comercial.', collection: 'nicho', count: 4, columns: 4, button: 'Ver nicho' }),
    s('features', { title: 'Por qué comprar aquí', items: [{ icon: '🔒', title: 'Originales y sellados', text: 'Cada frasco llega con su sello y la factura del distribuidor.' }, { icon: '🧪', title: 'Pruébalo en decant', text: '10 ml para usarlo varios días antes de llevar el frasco.' }, { icon: '⭐', title: 'Tarjeta de sellos', text: 'Cada compra suma: 2 compras 10 %, 4 compras 20 % y un regalo en la 7.ª.' }] }),
    s('faq', { title: 'Preguntas frecuentes', items: [{ q: '¿Son originales?', a: 'Sí. Somos revendedores: compramos a distribuidores y vendemos el frasco sellado. No hacemos réplicas ni «inspirados».' }, { q: '¿Qué es un decant?', a: 'Una porción de 10 ml del perfume original, envasada en un atomizador de vidrio. Sirve para probarlo varios días.' }, { q: '¿Cómo funciona la tarjeta de sellos?', a: 'Cada compra pagada con tu correo suma un sello. Con 2 tienes 10 % y con 4 tienes 20 % en la compra siguiente; en la 7.ª te llevas un perfume gratis junto con otro. Los sellos valen 12 meses.' }, { q: '¿Puedo cambiarlo si no me gusta?', a: 'Si está sellado, tienes 5 días hábiles de retracto. Por eso recomendamos el decant primero.' }] }),
    s('newsletter', { title: 'Lanzamientos y ofertas antes que nadie', text: '10 % en tu primera compra desde $150.000 con el código BIENVENIDA10.', button: 'Quiero el código' }),
    s('footer', { text: 'Ámbar Perfumería · tienda de prueba creada con Nexlora Shop (casas y precios de ejemplo)', columns: [{ title: 'Perfumes', links: 'Para ella, Para él, Unisex, Nicho' }, { title: 'Ayuda', links: 'Envíos, Retracto, Contacto' }] }),
  ];
  const page = (id, title, slugv, secs, seo) => ({ id, title, slug: slugv, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  st.pages = [page('home', 'Inicio', '', homeSecs, { title: 'Ámbar Perfumería — perfumes originales de reventa', description: 'Perfumes originales de varias casas, sellados o en decant. Envío a toda Colombia.' }),
    page('aroma', 'Encuentra tu aroma', 'encuentra-tu-aroma', [homeSecs[1], s('scent-quiz', { ...homeSecs[5].settings, count: 4 }), homeSecs[10]].map(x => ({ ...x, id: uid('s') })), { title: 'Encuentra tu aroma — Ámbar Perfumería', description: 'Test de 4 preguntas para saber qué perfume va contigo.' }),
    ...(st.pages || []).filter(p => p.id !== 'home')];
  return st;
}
