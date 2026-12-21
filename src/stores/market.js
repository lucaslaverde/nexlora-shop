// Tienda de PRUEBA «Nexlora Market»: tienda multicategoría (tipo marketplace) con productos de
// proveedores de dropshipping. Los productos salen del catálogo de EJEMPLO de dropship.js con la regla
// de margen; los costos son de muestra. Al conectar un proveedor real se reemplazan por su catálogo.
// No toca Nexlora 3D (productos propios) ni las otras tiendas.
import { uid } from '../seed.js';
import { SAMPLE_CATALOG, CATEGORY_LABEL, DEFAULT_DROPSHIP, importItem } from '../commerce/dropship.js';

const ph = (id, w = 900, h = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&auto=format&q=75`;
const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });
const day = (d, h = 10) => { const x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 15, 0, 0); return x.toISOString(); };

const COLS = [
  ['tecnologia', 'Tecnología', 'Audio, relojes y carga.', '1484704849700-f032a568e944'],
  ['oficina', 'Oficina y escritorio', 'Teclados, luz y soportes.', '1587831990711-23ca6441447b'],
  ['hogar', 'Hogar y decoración', 'Plantas, floreros y lámparas.', '1656473202973-74c5b687e1b1'],
  ['cocina', 'Cocina y café', 'Tazas, cafeteras y barista.', '1442512595331-e89e73853f31'],
  ['viaje', 'Viaje y deporte', 'Mochilas, termos y relojes GPS.', '1553062407-98eeb64c6a62'],
  ['regalos', 'Regalos', 'Detalles para todos.', '1739446700416-f1491913a158'],
];

export function marketState(base) {
  const st = structuredClone(base);
  st.settings.storeName = 'Nexlora Market';
  st.settings.dropship = structuredClone({ ...DEFAULT_DROPSHIP, rule: { ...DEFAULT_DROPSHIP.rule, value: 55, minProfit: 12000 } });
  st.settings.shipping = { ...(st.settings.shipping || {}), freeFrom: 150000 };
  st.products = []; st.suppliers = []; st.purchaseOrders = [];
  st.collections = COLS.map(([id, title, description, img]) => ({ id, title, description, image: ph(img, 800, 1000) }));
  for (const it of SAMPLE_CATALOG) {
    const p = importItem(st, it, { status: 'activo' });
    if (['dx-aud1', 'dx-pwb', 'dx-moc', 'dx-tec', 'dx-ter'].includes(it.id)) { p.compareAt = Math.round(p.price * 1.25 / 1000) * 1000 - 100; p.tags.push('oferta'); }
    if (['dx-aud1', 'dx-rel1', 'dx-pwb', 'dx-taz', 'dx-moc'].includes(it.id)) p.tags.push('más vendido');
  }
  st.discounts = [
    { id: 'mk-combo', code: '', title: 'Lleva más, paga menos', type: 'escalonado', automatic: true, active: true, collections: COLS.map(c => c[0]), tiers: [{ qty: 2, pct: 5 }, { qty: 3, pct: 8 }, { qty: 5, pct: 12 }], combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 },
    { id: 'mk-hola', code: 'HOLAMARKET', type: 'porcentaje', value: 8, minSubtotal: 80000, uses: 0, limit: null, active: true, once: true },
  ];
  for (const k of ['conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend']) st[k] = [];
  st.games = (st.games || []).map(g => ({ ...g, active: false }));
  st.theme = { ...(st.theme || {}), name: 'Bazar', primary: '#0f766e', accent: '#f59e0b', background: '#f4f6f8', surface: '#ffffff', text: '#0f172a', muted: '#5b6475', headingFont: 'Inter', bodyFont: 'Inter', radius: 12, buttonStyle: 'relleno', width: 1280, cardStyle: 'borde', density: 'compacto' };

  // Pedidos de ejemplo para ver «Pedidos al proveedor» (clientes de prueba de la tienda base).
  const cs = (st.customers || []).filter(c => !(c.tags || []).includes('lead'));
  const find = sid => st.products.find(p => p.dropship?.sourceId === sid);
  const plan = [
    [[['dx-aud1', 1], ['dx-cab', 1]], 0, 'contraentrega', 'pendiente'],
    [[['dx-moc', 1]], 1, 'transferencia', 'pagado'],
    [[['cj-kit', 1], ['dx-ter', 2]], 2, 'transferencia', 'pagado'],
  ];
  st.orders = plan.map(([lines, d, method, payment], i) => {
    const items = lines.map(([sid, qty]) => { const p = find(sid); return { productId: p.id, variantId: null, title: p.title, price: p.price, qty, image: p.image, tierOff: 0 }; });
    const sub = items.reduce((a, x) => a + x.price * x.qty, 0); const ship = sub >= 150000 ? 0 : 12000;
    return { id: 'mko' + i, number: 5003 - i, customerId: cs[i % Math.max(1, cs.length)]?.id, items, subtotal: sub, shipping: ship, discount: 0, tierDiscount: 0, codeDiscount: 0, total: sub + ship,
      payment, fulfillment: 'sin preparar', channel: 'Tienda online', createdAt: day(d), department: ['Antioquia', 'Bogotá D.C.', 'Valle del Cauca'][i % 3], city: ['Medellín', 'Bogotá', 'Cali'][i % 3],
      address: 'Calle ' + (20 + i) + ' # 10-30', paymentMethod: method, codStatus: method === 'contraentrega' ? 'por-confirmar' : null, code: '', notes: '', utm: null };
  });

  st.menus = [{ id: 'principal', title: 'Menú principal', items: [...COLS.map(([id, title]) => ({ label: title.split(' ')[0], link: '#/tienda/coleccion/' + id })), { label: 'Todo', link: '#/tienda/coleccion/todo' }] }];
  const shelf = (id, title, subtitle = '') => s('featured', { title, subtitle, collection: id, count: 4, columns: 4, button: 'Ver todo' });
  const homeSecs = [
    s('announcement', { text: 'Envío gratis desde $150.000 · Paga contra entrega en toda Colombia', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: 'Nexlora Market', sticky: true }),
    s('hero', { eyebrow: 'De todo, en un solo lugar', title: 'Lo que necesitas, con envío a toda Colombia', subtitle: 'Tecnología, hogar, oficina, cocina y regalos. Pagas al recibir.', button: 'Ver todo', link: '#/tienda/coleccion/todo', button2: 'Explorar categorías', link2: '#/tienda/coleccion/todo', image: ph('1614624532983-4ce03382d63d', 1800, 900), align: 'izquierda', height: 'medio', overlay: 45 }),
    s('collection-tiles', { title: 'Compra por categoría', items: COLS.map(([id, title, , img]) => ({ title, image: ph(img, 800, 1000), link: '#/tienda/coleccion/' + id })) }),
    s('featured', { title: 'Recomendados para ti', subtitle: '', collection: 'todas', count: 8, columns: 4 }),
    shelf('tecnologia', 'Lo más vendido en tecnología'),
    shelf('oficina', 'Arma tu escritorio'),
    shelf('hogar', 'Para tu casa'),
    shelf('cocina', 'Cocina y café'),
    s('features', { title: 'Compra tranquilo', items: [{ icon: '🚚', title: 'Envío a toda Colombia', text: 'Te decimos la fecha antes de pagar.' }, { icon: '💵', title: 'Paga al recibir', text: 'Contra entrega en las ciudades habilitadas.' }, { icon: '🔁', title: 'Retracto de 5 días', text: 'Si no es lo que esperabas, lo devuelves.' }] }),
    shelf('viaje', 'Viaje y deporte'),
    shelf('regalos', 'Regalos que sí gustan'),
    s('faq', { title: 'Preguntas frecuentes', items: [{ q: '¿Quién me envía el pedido?', a: 'Lo despacha nuestro aliado logístico desde su bodega en Colombia (o desde el exterior si la ficha dice «importado»). Tú le compras a Nexlora Market y respondemos por tu pedido.' }, { q: '¿Cuánto tarda?', a: 'Cada producto muestra sus días de entrega. Los importados tardan más.' }, { q: '¿Puedo pagar al recibir?', a: 'Sí, en las ciudades donde la transportadora lo permite.' }] }),
    s('newsletter', { title: 'Ofertas antes que nadie', text: '8 % en tu primera compra desde $80.000 con el código HOLAMARKET.', button: 'Quiero el código' }),
    s('footer', { text: 'Nexlora Market · tienda de prueba creada con Nexlora Shop', columns: [{ title: 'Categorías', links: COLS.map(c => c[1].split(' ')[0]).join(', ') }, { title: 'Ayuda', links: 'Envíos, Retracto, Contacto' }] }),
  ];
  const page = (id, title, slug, secs, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  st.pages = [page('home', 'Inicio', '', homeSecs, { title: 'Nexlora Market — de todo, con envío a toda Colombia', description: 'Tecnología, hogar, oficina, cocina y regalos con pago contra entrega.' }), ...(st.pages || []).filter(p => p.kind !== 'inicio' && /terminos|privacidad|envios|contacto/.test(p.slug || ''))];
  return st;
}
export const MARKET_CATEGORIES = CATEGORY_LABEL;
