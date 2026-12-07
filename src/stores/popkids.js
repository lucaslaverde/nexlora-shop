// Tienda de PRUEBA "POP KIDS" (catálogo de ejemplo para probar varias tiendas en una cuenta).
// Los productos, precios y textos son de muestra: cámbialos por los reales desde el panel.
import { uid } from '../seed.js';

// Ilustraciones propias (SVG): siempre cargan y combinan con el estilo vidrio.
const art = (emoji, a, b) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><radialGradient id="h" cx=".3" cy=".2" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="600" height="600" fill="url(#g)"/><circle cx="470" cy="120" r="120" fill="#fff" opacity=".18"/><circle cx="110" cy="500" r="160" fill="#fff" opacity=".14"/><rect width="600" height="600" fill="url(#h)"/><text x="300" y="370" font-size="260" text-anchor="middle">${emoji}</text></svg>`);
const hero = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 1000"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d7f"/><stop offset=".5" stop-color="#9b5cff"/><stop offset="1" stop-color="#2ec5ff"/></linearGradient></defs><rect width="1800" height="1000" fill="url(#g)"/><circle cx="1500" cy="200" r="260" fill="#ffd84d" opacity=".55"/><circle cx="250" cy="850" r="320" fill="#fff" opacity=".16"/><circle cx="1200" cy="900" r="200" fill="#5cffb0" opacity=".35"/><text x="1380" y="640" font-size="260">🧸</text><text x="1060" y="420" font-size="170">🎈</text><text x="1580" y="880" font-size="150">⭐</text></svg>`);

const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });
const v = (id, options, price, stock, sku) => ({ id, options, price, compareAt: null, stock, sku, image: '' });

const ph = (id, w = 900, h = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&auto=format&q=75`;
export const popProducts = [
  { id: 'k1', title: 'Bloques de construcción POP', slug: 'bloques-pop', price: 89000, compareAt: 109000, cost: 41000, sku: 'PK-BLO', stock: 0, status: 'activo', collection: 'juguetes', tags: ['didactico', '3+'], image: ph('1587654780291-39c9404d746b'), vendor: 'POP KIDS', description: 'Construyen casas, cohetes y lo que imaginen. Piezas grandes y seguras. Desde 3 años.',
    options: [{ name: 'Piezas', values: ['120 piezas', '300 piezas'] }], variants: [v('k1a', { Piezas: '120 piezas' }, 89000, 18, 'PK-BLO-120'), v('k1b', { Piezas: '300 piezas' }, 149000, 7, 'PK-BLO-300')] },
  { id: 'k2', title: 'Osito Pop de peluche', slug: 'osito-pop', price: 59000, compareAt: null, cost: 24000, sku: 'PK-OSO', stock: 0, status: 'activo', collection: 'juguetes', tags: ['peluche'], image: ph('1602734846297-9299fc2d4703'), vendor: 'POP KIDS', description: 'Suavecito, lavable y con moño. Su mejor compañero para dormir.',
    options: [{ name: 'Tamaño', values: ['30 cm', '50 cm'] }], variants: [v('k2a', { Tamaño: '30 cm' }, 59000, 25, 'PK-OSO-30'), v('k2b', { Tamaño: '50 cm' }, 89000, 4, 'PK-OSO-50')] },
  { id: 'k3', title: 'Carro clásico rojo', slug: 'carro-clasico', price: 79000, compareAt: 95000, cost: 36000, sku: 'PK-CAR', stock: 22, status: 'activo', collection: 'juguetes', tags: ['coleccion'], image: ph('1594787318286-3d835c1d207f'), vendor: 'POP KIDS', description: 'Metálico, con puertas que abren y ruedas de goma. Para jugar y para la repisa.' },
  { id: 'k4', title: 'Kit de arte Arcoíris', slug: 'kit-arte', price: 69000, compareAt: null, cost: 30000, sku: 'PK-ART', stock: 30, status: 'activo', collection: 'juguetes', tags: ['creatividad'], image: ph('1503454537195-1dcabb73ffb9'), vendor: 'POP KIDS', description: 'Pinturas lavables, pinceles y 40 hojas. Sin tóxicos.', limited: { enabled: true, total: 200, label: 'Edición Navidad' } },
  { id: 'k5', title: 'Torre de aros apilables', slug: 'torre-aros', price: 45000, compareAt: null, cost: 18000, sku: 'PK-TOR', stock: 40, status: 'activo', collection: 'bebe', tags: ['bebe', 'didactico'], image: ph('1618842676088-c4d48a6a7c9d'), vendor: 'POP KIDS', description: 'Madera con pintura a base de agua. Colores, tamaños y coordinación desde 1 año.' },
  { id: 'k6', title: 'Pijama Osito', slug: 'pijama-osito', price: 75000, compareAt: 89000, cost: 33000, sku: 'PK-PIJ', stock: 0, status: 'activo', collection: 'ropa', tags: ['algodon'], image: ph('1522771930-78848d9293e8'), vendor: 'POP KIDS', description: 'Enterizo de algodón con capucha de orejitas. Tibio y suave.',
    options: [{ name: 'Talla', values: ['0-6 m', '6-12 m', '12-24 m'] }], variants: [v('k6a', { Talla: '0-6 m' }, 75000, 6, 'PK-PIJ-06'), v('k6b', { Talla: '6-12 m' }, 75000, 10, 'PK-PIJ-12'), v('k6c', { Talla: '12-24 m' }, 79000, 3, 'PK-PIJ-24')] },
  { id: 'k7', title: 'Set camiseta + gorrito', slug: 'set-camiseta-gorrito', price: 65000, compareAt: null, cost: 26000, sku: 'PK-SET', stock: 0, status: 'activo', collection: 'ropa', tags: ['regalo'], image: ph('1622290291468-a28f7a7dc6a8'), vendor: 'POP KIDS', description: 'Camiseta de algodón pima y gorrito tejido. Viene en caja de regalo.',
    options: [{ name: 'Talla', values: ['2', '4', '6'] }], variants: [v('k7a', { Talla: '2' }, 65000, 12, 'PK-SET-2'), v('k7b', { Talla: '4' }, 65000, 9, 'PK-SET-4'), v('k7c', { Talla: '6' }, 69000, 0, 'PK-SET-6')] },
  { id: 'k8', title: 'Tren de madera con estación', slug: 'tren-madera', price: 129000, compareAt: 149000, cost: 58000, sku: 'PK-TRE', stock: 8, status: 'activo', collection: 'juguetes', tags: ['madera'], image: ph('1596461404969-9ae70f2830c1'), vendor: 'POP KIDS', description: 'Vías, estación y vagones de madera. Se arma de mil formas.' },
  { id: 'k9', title: 'Barquitos de madera x3', slug: 'barquitos', price: 55000, compareAt: null, cost: 21000, sku: 'PK-BAR', stock: 15, status: 'activo', collection: 'juguetes', tags: ['madera', 'baño'], image: ph('1560859251-d563a49c5e4a'), vendor: 'POP KIDS', description: 'Flotan en la tina y tienen velas de tela. Juego de 3.' },
];
for (const p of popProducts) if (p.variants) p.stock = p.variants.reduce((a, x) => a + x.stock, 0);

const day = d => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(11, 20, 0, 0); return t.toISOString(); };

export function popkidsState(base) {
  const st = structuredClone(base);
  st.products = structuredClone(popProducts);
  st.collections = [
    { id: 'juguetes', title: 'Juguetes', description: 'Para aprender jugando.' },
    { id: 'ropa', title: 'Ropa', description: 'Suave, cómoda y divertida.' },
    { id: 'bebe', title: 'Bebé', description: 'Para los más chiquitos.' },
  ];
  st.theme = { name: 'Pop Glass', primary: '#ff3d7f', accent: '#7c5cff', background: '#f7f3ff', surface: '#ffffff', text: '#1d1533', muted: '#6d6487', headingFont: 'Space Grotesk', bodyFont: 'Inter', radius: 24, buttonStyle: 'relleno', width: 1200, glass: true };
  st.settings.storeName = 'POP KIDS';
  st.discounts = [
    { id: 'pk-combo', code: '', title: 'Arma tu combo POP', type: 'escalonado', automatic: true, active: true, collections: ['juguetes', 'ropa', 'bebe'], tiers: [{ qty: 2, pct: 10 }, { qty: 3, pct: 15 }, { qty: 4, pct: 20 }], combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 },
    { id: 'pk-hola', code: 'HOLAPOP', type: 'porcentaje', value: 10, minSubtotal: 0, uses: 0, limit: null, active: true },
  ];
  // Datos del CRM de la tienda de prueba: se empieza limpio, con algunos pedidos de ejemplo.
  for (const k of ['conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend']) st[k] = [];
  const cs = st.customers.slice(0, 6);
  const picks = [['k1', 'k1a', 1], ['k2', 'k2a', 2], ['k3', null, 1], ['k6', 'k6b', 2], ['k4', null, 1], ['k8', null, 1]];
  st.orders = picks.map(([pid, vid, q], i) => {
    const p = st.products.find(x => x.id === pid); const vv = p.variants?.find(x => x.id === vid);
    const price = vv ? vv.price : p.price; const sub = price * q;
    return { id: 'pko' + i, number: 2001 + i, customerId: cs[i % cs.length]?.id, items: [{ productId: pid, variantId: vid, title: p.title + (vv ? ' · ' + Object.values(vv.options).join(' / ') : ''), price, qty: q, image: p.image, tierOff: 0 }],
      subtotal: sub, shipping: 12000, discount: 0, tierDiscount: 0, codeDiscount: 0, total: sub + 12000, payment: i < 4 ? 'pagado' : 'pendiente', fulfillment: i < 3 ? 'enviado' : 'sin preparar',
      channel: i % 2 ? 'Instagram' : 'Tienda online', createdAt: day(i * 2 + 1), department: 'Antioquia', city: 'Medellín', address: 'Calle 10 # 43-21', paymentMethod: i % 3 === 0 ? 'contraentrega' : 'transferencia', codStatus: i % 3 === 0 ? 'confirmado' : null, code: '', notes: '', utm: null };
  });
  st.games = (st.games || []).slice(0, 1).map(g => ({ ...g, name: 'Ruleta POP', active: true, texts: { ...g.texts, title: '¡Gira y gana un regalo POP! 🎈', subtitle: 'Un premio para tu primera compra.' }, stats: { views: 0, plays: 0, leads: 0, wins: 0, redeemed: 0, revenue: 0 },
    prizes: [{ id: 'p1', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 40, color: '#ff3d7f' }, { id: 'p2', label: 'Envío gratis', kind: 'envio', value: 0, weight: 35, color: '#7c5cff' }, { id: 'p3', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 25, color: '#2ec5ff' }] }));
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [{ label: 'Inicio', link: '#/tienda' }, { label: 'Juguetes', link: '#/tienda/coleccion/juguetes' }, { label: 'Ropa', link: '#/tienda/coleccion/ropa' }, { label: 'Bebé', link: '#/tienda/coleccion/bebe' }] }];
  const homeSecs = [
    s('announcement', { text: 'Envío gratis desde $150.000 · Lleva 2 o más y ahorra hasta 20%', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: 'POP KIDS', sticky: true }),
    s('hero', { eyebrow: 'Colección Navidad', title: 'Juguetes que hacen POP', subtitle: 'Diseños alegres, seguros y pensados para aprender jugando.', button: 'Comprar juguetes', link: '#/tienda/coleccion/juguetes', button2: 'Ver ropa', link2: '#/tienda/coleccion/ropa', image: ph('1607453998774-d533f65dac99', 1800, 1000), align: 'centro', height: 'alto', overlay: 30 }),
    s('collection-tiles', { title: 'Compra por categoría', items: [
      { title: 'Juguetes', image: ph('1545558014-8692077e9b5c', 800, 1000), link: '#/tienda/coleccion/juguetes' },
      { title: 'Ropa', image: ph('1471286174890-9c112ffca5b4', 800, 1000), link: '#/tienda/coleccion/ropa' },
      { title: 'Bebé', image: ph('1515488042361-ee00e0ddd4e4', 800, 1000), link: '#/tienda/coleccion/bebe' },
    ] }),
    s('featured', { title: 'Lo más pedido', subtitle: 'Lleva 2 o más y el descuento se aplica solo', collection: 'todas', count: 8, columns: 4 }),
    s('image-text', { image: ph('1544776193-352d25ca82cd', 1200, 900), title: 'Jugar también es aprender', text: 'Elegimos cada juguete pensando en la imaginación, la motricidad y la seguridad. Materiales sin tóxicos y bordes redondeados.', button: 'Ver juguetes didácticos', link: '#/tienda/coleccion/juguetes', side: 'izquierda' }),
    s('features', { title: '¿Por qué POP KIDS?', items: [{ icon: '🛡️', title: 'Materiales seguros', text: 'Sin tóxicos y con bordes redondeados.' }, { icon: '🚚', title: 'Envío a toda Colombia', text: 'En 1 a 3 días en ciudades principales.' }, { icon: '🎁', title: 'Listo para regalar', text: 'Empaque de regalo sin costo.' }] }),
    s('faq', { title: 'Preguntas frecuentes', items: [{ q: '¿Puedo pagar contra entrega?', a: 'Sí, en la mayoría de ciudades.' }, { q: '¿Hacen cambios de talla?', a: 'Sí, dentro de los 30 días.' }, { q: '¿Envuelven para regalo?', a: 'Sí, sin costo. Escríbelo en las notas del pedido.' }] }),
    s('newsletter', { title: 'Únete al club POP', text: '10% en tu primera compra con el código HOLAPOP.', button: 'Quiero mi código' }),
    s('footer', { text: 'POP KIDS · tienda de prueba creada con Nexlora Shop', columns: [{ title: 'Tienda', links: 'Juguetes, Ropa, Bebé' }, { title: 'Ayuda', links: 'Envíos, Cambios, Contacto' }] }),
  ];
  const page = (id, title, slug, secs, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  st.pages = [page('home', 'Inicio', '', homeSecs, { title: 'POP KIDS — juguetes que hacen POP', description: 'Juguetes, ropa y accesorios para niños.' })];
  return st;
}
