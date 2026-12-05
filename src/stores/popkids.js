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

export const popProducts = [
  { id: 'k1', title: 'Bloques magnéticos POP', slug: 'bloques-magneticos', price: 89000, compareAt: 109000, cost: 41000, sku: 'PK-BLO', stock: 0, status: 'activo', collection: 'juguetes', tags: ['didactico', '3+'], image: art('🧲', '#ffb3d1', '#9b5cff'), vendor: 'POP KIDS', description: 'Construyen casas, cohetes y lo que imaginen. Imanes seguros y bordes redondeados. Desde 3 años.',
    options: [{ name: 'Piezas', values: ['32 piezas', '64 piezas'] }], variants: [v('k1a', { Piezas: '32 piezas' }, 89000, 18, 'PK-BLO-32'), v('k1b', { Piezas: '64 piezas' }, 149000, 7, 'PK-BLO-64')] },
  { id: 'k2', title: 'Peluche Dino Pop', slug: 'dino-pop', price: 59000, compareAt: null, cost: 24000, sku: 'PK-DIN', stock: 0, status: 'activo', collection: 'juguetes', tags: ['peluche'], image: art('🦖', '#b8ffd9', '#2ec5ff'), vendor: 'POP KIDS', description: 'Suavecito, lavable y con sonrisa. Su mejor compañero para dormir.',
    options: [{ name: 'Color', values: ['Verde', 'Morado'] }], variants: [v('k2a', { Color: 'Verde' }, 59000, 25, 'PK-DIN-V'), v('k2b', { Color: 'Morado' }, 59000, 4, 'PK-DIN-M')] },
  { id: 'k3', title: 'Mochila Pop con nombre', slug: 'mochila-pop', price: 99000, compareAt: 119000, cost: 46000, sku: 'PK-MOC', stock: 0, status: 'activo', collection: 'accesorios', tags: ['colegio'], image: art('🎒', '#ffe27a', '#ff7a59'), vendor: 'POP KIDS', description: 'Liviana, impermeable y con el nombre bordado. Para el jardín y el colegio.',
    options: [{ name: 'Color', values: ['Rosa', 'Azul', 'Amarillo'] }], variants: [v('k3a', { Color: 'Rosa' }, 99000, 12, 'PK-MOC-R'), v('k3b', { Color: 'Azul' }, 99000, 9, 'PK-MOC-A'), v('k3c', { Color: 'Amarillo' }, 99000, 0, 'PK-MOC-Y')] },
  { id: 'k4', title: 'Kit de arte Arcoíris', slug: 'kit-arte', price: 69000, compareAt: null, cost: 30000, sku: 'PK-ART', stock: 30, status: 'activo', collection: 'juguetes', tags: ['creatividad'], image: art('🎨', '#ffd1f0', '#ffb347'), vendor: 'POP KIDS', description: 'Crayones, acuarelas y 40 hojas. Pinturas lavables y sin tóxicos.', limited: { enabled: true, total: 200, label: 'Edición Navidad' } },
  { id: 'k5', title: 'Rompecabezas Selva 48 piezas', slug: 'rompecabezas-selva', price: 45000, compareAt: null, cost: 18000, sku: 'PK-ROM', stock: 40, status: 'activo', collection: 'juguetes', tags: ['didactico'], image: art('🧩', '#c9f7ff', '#7c5cff'), vendor: 'POP KIDS', description: 'Piezas gruesas fáciles de agarrar, con animales de la selva colombiana.' },
  { id: 'k6', title: 'Pijama Estrellas', slug: 'pijama-estrellas', price: 75000, compareAt: 89000, cost: 33000, sku: 'PK-PIJ', stock: 0, status: 'activo', collection: 'ropa', tags: ['algodon'], image: art('⭐', '#cdd6ff', '#ff8fc7'), vendor: 'POP KIDS', description: 'Algodón suave que brilla en la oscuridad. Tallas 2 a 8.',
    options: [{ name: 'Talla', values: ['2', '4', '6', '8'] }], variants: [v('k6a', { Talla: '2' }, 75000, 6, 'PK-PIJ-2'), v('k6b', { Talla: '4' }, 75000, 10, 'PK-PIJ-4'), v('k6c', { Talla: '6' }, 79000, 8, 'PK-PIJ-6'), v('k6d', { Talla: '8' }, 79000, 3, 'PK-PIJ-8')] },
  { id: 'k7', title: 'Termo Pop 350 ml', slug: 'termo-pop', price: 49000, compareAt: null, cost: 19000, sku: 'PK-TER', stock: 55, status: 'activo', collection: 'accesorios', tags: ['colegio'], image: art('🥤', '#a6f0ff', '#5c8dff'), vendor: 'POP KIDS', description: 'No se riega, mantiene el frío 12 horas y tiene pitillo de silicona.' },
  { id: 'k8', title: 'Burbujero Mágico', slug: 'burbujero', price: 35000, compareAt: null, cost: 12000, sku: 'PK-BUR', stock: 8, status: 'activo', collection: 'juguetes', tags: ['exterior'], image: art('🫧', '#e0ccff', '#7ef3d0'), vendor: 'POP KIDS', description: 'Cientos de burbujas por minuto. Incluye 2 recargas.' },
];
for (const p of popProducts) if (p.variants) p.stock = p.variants.reduce((a, x) => a + x.stock, 0);

const day = d => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(11, 20, 0, 0); return t.toISOString(); };

export function popkidsState(base) {
  const st = structuredClone(base);
  st.products = structuredClone(popProducts);
  st.collections = [
    { id: 'juguetes', title: 'Juguetes', description: 'Para aprender jugando.' },
    { id: 'ropa', title: 'Ropa', description: 'Suave, cómoda y divertida.' },
    { id: 'accesorios', title: 'Accesorios', description: 'Para el colegio y los paseos.' },
  ];
  st.theme = { name: 'Pop Glass', primary: '#ff3d7f', accent: '#7c5cff', background: '#f7f3ff', surface: '#ffffff', text: '#1d1533', muted: '#6d6487', headingFont: 'Space Grotesk', bodyFont: 'Inter', radius: 24, buttonStyle: 'relleno', width: 1200, glass: true };
  st.settings.storeName = 'POP KIDS';
  st.discounts = [
    { id: 'pk-combo', code: '', title: 'Arma tu combo POP', type: 'escalonado', automatic: true, active: true, collections: ['juguetes', 'ropa', 'accesorios'], tiers: [{ qty: 2, pct: 10 }, { qty: 3, pct: 15 }, { qty: 4, pct: 20 }], combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 },
    { id: 'pk-hola', code: 'HOLAPOP', type: 'porcentaje', value: 10, minSubtotal: 0, uses: 0, limit: null, active: true },
  ];
  // Datos del CRM de la tienda de prueba: se empieza limpio, con algunos pedidos de ejemplo.
  for (const k of ['conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend']) st[k] = [];
  const cs = st.customers.slice(0, 6);
  const picks = [['k1', 'k1a', 1], ['k2', 'k2a', 2], ['k3', 'k3b', 1], ['k6', 'k6b', 2], ['k4', null, 1], ['k7', null, 3]];
  st.orders = picks.map(([pid, vid, q], i) => {
    const p = st.products.find(x => x.id === pid); const vv = p.variants?.find(x => x.id === vid);
    const price = vv ? vv.price : p.price; const sub = price * q;
    return { id: 'pko' + i, number: 2001 + i, customerId: cs[i % cs.length]?.id, items: [{ productId: pid, variantId: vid, title: p.title + (vv ? ' · ' + Object.values(vv.options).join(' / ') : ''), price, qty: q, image: p.image, tierOff: 0 }],
      subtotal: sub, shipping: 12000, discount: 0, tierDiscount: 0, codeDiscount: 0, total: sub + 12000, payment: i < 4 ? 'pagado' : 'pendiente', fulfillment: i < 3 ? 'enviado' : 'sin preparar',
      channel: i % 2 ? 'Instagram' : 'Tienda online', createdAt: day(i * 2 + 1), department: 'Antioquia', city: 'Medellín', address: 'Calle 10 # 43-21', paymentMethod: i % 3 === 0 ? 'contraentrega' : 'transferencia', codStatus: i % 3 === 0 ? 'confirmado' : null, code: '', notes: '', utm: null };
  });
  st.games = (st.games || []).slice(0, 1).map(g => ({ ...g, name: 'Ruleta POP', active: true, texts: { ...g.texts, title: '¡Gira y gana un regalo POP! 🎈', subtitle: 'Un premio para tu primera compra.' }, stats: { views: 0, plays: 0, leads: 0, wins: 0, redeemed: 0, revenue: 0 },
    prizes: [{ id: 'p1', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 40, color: '#ff3d7f' }, { id: 'p2', label: 'Envío gratis', kind: 'envio', value: 0, weight: 35, color: '#7c5cff' }, { id: 'p3', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 25, color: '#2ec5ff' }] }));
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [{ label: 'Inicio', link: '#/tienda' }, { label: 'Juguetes', link: '#/tienda/coleccion/juguetes' }, { label: 'Ropa', link: '#/tienda/coleccion/ropa' }, { label: 'Accesorios', link: '#/tienda/coleccion/accesorios' }] }];
  const homeSecs = [
    s('announcement', { text: 'Envío gratis desde $150.000 · Arma tu combo y ahorra hasta 20%', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: 'POP KIDS', sticky: true }),
    s('hero', { eyebrow: 'Nueva colección', title: 'Juguetes que hacen POP', subtitle: 'Diseños alegres, seguros y pensados para aprender jugando.', button: 'Ver juguetes', link: '#/tienda/coleccion/juguetes', button2: 'Ropa', link2: '#/tienda/coleccion/ropa', image: hero, align: 'centro', height: 'medio', overlay: 0 }),
    s('featured', { title: 'Lo más pedido', subtitle: 'Lleva 2 o más y ahorra automáticamente', collection: 'todas', count: 8, columns: 4 }),
    s('features', { title: '¿Por qué POP KIDS?', items: [{ icon: '🛡️', title: 'Materiales seguros', text: 'Sin tóxicos y con bordes redondeados.' }, { icon: '🚚', title: 'Envío a toda Colombia', text: 'En 1 a 3 días en ciudades principales.' }, { icon: '🎁', title: 'Listo para regalar', text: 'Empaque de regalo sin costo.' }] }),
    s('faq', { title: 'Preguntas frecuentes', items: [{ q: '¿Puedo pagar contra entrega?', a: 'Sí, en la mayoría de ciudades.' }, { q: '¿Hacen cambios de talla?', a: 'Sí, dentro de los 30 días.' }] }),
    s('newsletter', { title: 'Únete al club POP', text: '10% en tu primera compra con el código HOLAPOP.', button: 'Quiero mi código' }),
    s('footer', { text: 'POP KIDS · tienda de prueba creada con Nexlora Shop', columns: [{ title: 'Tienda', links: 'Juguetes, Ropa, Accesorios' }, { title: 'Ayuda', links: 'Envíos, Cambios, Contacto' }] }),
  ];
  const page = (id, title, slug, secs, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  st.pages = [page('home', 'Inicio', '', homeSecs, { title: 'POP KIDS — juguetes que hacen POP', description: 'Juguetes, ropa y accesorios para niños.' })];
  return st;
}
