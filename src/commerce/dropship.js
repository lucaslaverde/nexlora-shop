// Dropshipping: vender productos de un proveedor que despacha directo al cliente.
// - Directorio de proveedores que funcionan en Colombia (información pública, revisada el 21-dic-2026).
// - Catálogo de EJEMPLO para probar el flujo (precios de muestra, no son precios reales de nadie).
// - Regla de margen: de costo del proveedor a precio de venta, con redondeo «terminado en 900».
// - Pedidos al proveedor: qué hay que pedir, cuánto cuesta y cuánto ganas. El pedido AUTOMÁTICO
//   está apagado y bloqueado: gasta dinero real y necesita la conexión del servidor y tu aprobación.
import { uid } from '../seed.js';

const ph = (id, w = 900, h = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&auto=format&q=75`;

// ---------- Directorio de proveedores ----------
// Fuentes: guías públicas de Dropi y Effi/Mastershop, blog de Tiendanube (proveedores en Colombia),
// documentación de la API de CJ Dropshipping. Las tarifas exactas no son públicas: hay que pedirlas.
export const PROVIDERS = [
  {
    id: 'dropi', name: 'Dropi', region: 'Colombia y otros 11 países', model: 'contraentrega', recommended: true,
    summary: 'El más usado en Colombia. Ellos despachan, la transportadora recauda la contra entrega y tu ganancia llega a tu billetera Dropi.',
    shipping: 'Interrapidísimo, Servientrega, Coordinadora y Envía', cod: 'Sí: la transportadora recauda y Dropi te paga',
    cost: 'Registro gratis. Cobran comisión por pedido entregado y el envío (piden la tabla en tu cuenta).',
    payout: 'Billetera; retiros semanales a una cuenta a tu nombre.', requirements: 'Cédula, selfie, celular, correo y cuenta bancaria a tu nombre.',
    integration: 'Shopify nativo; WooCommerce con un plugin que usa un token por tienda; tiene API pública.', api: 'token',
  },
  {
    id: 'mastershop', name: 'Mastershop', region: 'Colombia', model: 'contraentrega',
    summary: 'Catálogo amplio y logística ordenada. Buena opción si Dropi no tiene lo que buscas.',
    shipping: 'Interrapidísimo, Servientrega, Envía y Coordinadora', cod: 'Sí, cobran un porcentaje de lo recaudado',
    cost: 'Porcentaje o tarifa fija por pedido según categoría (pídela por escrito).', payout: 'Según su contrato.',
    requirements: 'Registro en su plataforma.', integration: 'Shopify y Tiendanube. API no confirmada.', api: 'consultar',
  },
  {
    id: 'effi', name: 'Effi (Efficommerce)', region: 'Colombia', model: 'contraentrega',
    summary: 'Más de 200 proveedores y bodegas en Bogotá, Medellín y Cali. Fácil para empezar con productos de tendencia.',
    shipping: 'Red de transportadoras nacionales', cod: 'Sí, incluido en la tarifa o como porcentaje',
    cost: 'Tarifa de servicio; los precios ya traen su margen.', payout: 'Según su contrato.',
    requirements: 'Registro en su plataforma.', integration: 'Shopify (más simple, menos personalizable).', api: 'consultar',
  },
  {
    id: 'hoko', name: 'HOKO', region: 'Colombia', model: 'contraentrega',
    summary: 'Megabodega con logística nacional y soporte en devoluciones.', shipping: 'Logística nacional propia',
    cod: 'Sí, con opción sin recaudo', cost: 'No publicadas.', payout: 'Según su contrato.', requirements: 'Registro.', integration: 'No publicada.', api: 'consultar',
  },
  {
    id: 'venndelo', name: 'Venndelo', region: 'Colombia', model: 'contraentrega',
    summary: 'Bodega virtual con miles de productos. Dice cobrar solo el envío, sin comisión por venta.',
    shipping: 'Envíos nacionales', cod: 'Sí', cost: 'Según su propuesta, solo el envío.', payout: 'Según su contrato.', requirements: 'Registro.', integration: 'No publicada.', api: 'consultar',
  },
  {
    id: 'cj', name: 'CJ Dropshipping', region: 'Internacional (China y otras bodegas)', model: 'prepago',
    summary: 'Catálogo enorme y API documentada. Tú pagas el producto con tu saldo CJ antes de que despachen.',
    shipping: 'Internacional: tarda más que un envío nacional', cod: 'No',
    cost: 'Producto + envío internacional. El cliente o tú pueden pagar IVA (19 %) y arancel al entrar a Colombia.',
    payout: 'No aplica: cobras tú al cliente y pagas a CJ.', requirements: 'Cuenta CJ y saldo para pagar pedidos.',
    integration: 'API con token: crea pedidos sin pagar (o pagando con saldo si lo activas).', api: 'token',
  },
  {
    id: 'aliexpress', name: 'AliExpress', region: 'Internacional', model: 'prepago',
    summary: 'Millones de productos, pero envíos largos e impuestos de importación. Mejor como prueba de productos.',
    shipping: 'Internacional', cod: 'No', cost: 'Producto + envío + impuestos de importación.', payout: 'No aplica.',
    requirements: 'Cuenta de AliExpress; la API de dropshipping pide registrarse como desarrollador.', integration: 'API con aprobación.', api: 'aprobacion',
  },
];
export const providerById = id => PROVIDERS.find(p => p.id === id);

// ---------- Catálogo de ejemplo ----------
// Fotos reales de Unsplash. Costos de MUESTRA para probar márgenes: no son precios de ningún proveedor.
const C = (id, provider, title, category, cost, stock, days, img, desc, extra = {}) => ({ id, provider, title, category, cost, stock, shipDays: days, image: ph(img), description: desc, ...extra });
export const SAMPLE_CATALOG = [
  C('dx-aud1', 'dropi', 'Audífonos inalámbricos con estuche de carga', 'tecnologia', 38000, 240, '1-3', '1606220588913-b3aacb4d2f46', 'Bluetooth 5.3, estuche de carga y 20 horas de batería en total.'),
  C('dx-aud2', 'dropi', 'Audífonos de diadema con cancelación de ruido', 'tecnologia', 82000, 65, '1-3', '1505740420928-5e560c06d30e', 'Diadema acolchada, cancelación activa y 40 horas de batería.'),
  C('dx-par1', 'dropi', 'Parlante bluetooth portátil con correa', 'tecnologia', 24000, 310, '1-3', '1582978571763-2d039e56f0c3', 'Resistente a salpicaduras, 10 horas de música.'),
  C('dx-par2', 'dropi', 'Parlante 360° para el hogar', 'tecnologia', 55000, 80, '1-3', '1621266034770-74d35534f9ae', 'Sonido en todas las direcciones y luz suave.'),
  C('dx-rel1', 'dropi', 'Reloj inteligente deportivo', 'tecnologia', 69000, 120, '1-3', '1660844817855-3ecc7ef21f12', 'Pasos, ritmo cardíaco, sueño y notificaciones.'),
  C('dx-pwb', 'dropi', 'Batería portátil 20.000 mAh', 'tecnologia', 36000, 400, '1-3', '1594843665794-446ce915d840', 'Carga rápida USB-C y dos salidas.'),
  C('dx-car', 'dropi', 'Cargador inalámbrico 15 W', 'tecnologia', 18000, 500, '1-3', '1591290619618-904f6dd935e3', 'Base plana para celulares compatibles con carga inalámbrica.'),
  C('dx-cab', 'dropi', 'Cables USB-C trenzados (3 unidades)', 'tecnologia', 9000, 900, '1-3', '1572721546624-05bf65ad7679', 'Tres largos: 1, 2 y 3 metros.'),
  C('dx-tec', 'dropi', 'Teclado mecánico compacto', 'oficina', 118000, 40, '2-4', '1618384887929-16ec33fab9ef', 'Formato 75 %, bluetooth y cable, luz blanca.'),
  C('dx-mou', 'dropi', 'Mouse inalámbrico silencioso', 'oficina', 26000, 260, '1-3', '1615663245857-ac93bb7c39e7', 'Clics silenciosos y batería recargable.'),
  C('dx-lam', 'dropi', 'Lámpara LED de escritorio', 'oficina', 41000, 150, '1-3', '1601642964568-1917224f4e4d', 'Luz cálida o fría con brillo regulable.'),
  C('dx-sop', 'dropi', 'Soporte de aluminio para portátil', 'oficina', 45000, 110, '1-3', '1629317480872-45e07211ffd4', 'Eleva la pantalla a la altura de los ojos.'),
  C('dx-cam', 'dropi', 'Cámara web Full HD', 'oficina', 52000, 70, '1-3', '1762681290673-ba1ad4ea0875', '1080p con micrófono para videollamadas.'),
  C('dx-aro', 'dropi', 'Aro de luz con trípode', 'oficina', 47000, 95, '1-3', '1687834208116-6180b0a4c92f', 'Para fotos, videos y clases en línea.'),
  C('dx-moc', 'dropi', 'Mochila antirrobo para portátil', 'viaje', 79000, 85, '1-3', '1553062407-98eeb64c6a62', 'Cremalleras ocultas, puerto USB y espacio para 15,6".'),
  C('dx-ter', 'dropi', 'Termo de acero 750 ml', 'viaje', 21000, 380, '1-3', '1602143407151-7111542de6e8', 'Frío 24 horas o caliente 12 horas.'),
  C('dx-tri', 'dropi', 'Trípode flexible para celular', 'viaje', 15000, 420, '1-3', '1587204760600-77d8d18d143e', 'Patas que se enrollan donde sea.'),
  C('dx-gps', 'dropi', 'Reloj deportivo con GPS', 'viaje', 132000, 30, '2-4', '1632794716789-42d9995fb5b6', 'GPS integrado y más de 100 deportes.'),
  C('dx-taz', 'dropi', 'Taza de vidrio doble pared', 'cocina', 14000, 600, '1-3', '1521302080334-4bebac2763a6', 'Mantiene la temperatura y no quema la mano.'),
  C('dx-che', 'dropi', 'Cafetera de filtro tipo jarra', 'cocina', 58000, 60, '2-4', '1442512595331-e89e73853f31', 'Para preparar café de filtro en casa.'),
  C('dx-bar', 'dropi', 'Set barista para espresso', 'cocina', 89000, 25, '2-4', '1511920170033-f8396924c348', 'Jarra, tamper y accesorios para espresso.'),
  C('dx-sucu', 'dropi', 'Set de suculentas artificiales', 'hogar', 22000, 300, '1-3', '1730267252256-67bee55353e8', 'Plantas que no necesitan agua ni luz.'),
  C('dx-flo', 'dropi', 'Florero decorativo de cerámica', 'hogar', 27000, 140, '1-3', '1529079091004-2b0ed179f9f2', 'Acabado mate para mesa o repisa.'),
  C('dx-col', 'dropi', 'Lámpara colgante moderna', 'hogar', 64000, 45, '2-4', '1656473202973-74c5b687e1b1', 'Pantalla geométrica para sala o comedor.'),
  C('dx-joy', 'dropi', 'Organizador de joyas', 'regalos', 19000, 220, '1-3', '1739446700416-f1491913a158', 'Separadores para aretes, anillos y collares.'),
  C('dx-bot', 'dropi', 'Botella de agua con marcador de horas', 'regalos', 16000, 350, '1-3', '1730266854063-09582ab8bbdb', 'Recuerda tomar agua durante el día.'),
  C('cj-kit', 'cj', 'Kit de escritorio gamer con luces', 'oficina', 98000, 999, '10-20', '1629429407759-01cd3d7cfb38', 'Teclado, mouse y pad con luces de colores. Envío internacional.', { intl: true }),
  C('cj-bas', 'cj', 'Base de carga de escritorio', 'tecnologia', 31000, 999, '10-20', '1617975316514-69cd7e16c2a4', 'Soporte vertical para celular y audífonos. Envío internacional.', { intl: true }),
];
export const CATEGORY_LABEL = { tecnologia: 'Tecnología', oficina: 'Oficina y escritorio', viaje: 'Viaje y deporte', cocina: 'Cocina y café', hogar: 'Hogar y decoración', regalos: 'Regalos' };

// ---------- Ajustes ----------
export const DEFAULT_DROPSHIP = {
  rule: { type: 'porcentaje', value: 60, minProfit: 15000, round: '900', compareAtPct: 0 },
  categoryRules: {},           // { tecnologia: { type, value } } — sobrescribe la regla general
  auto: false,                 // pedido automático al proveedor: SIEMPRE apagado hasta que el dueño lo apruebe
  autoApprovedAt: null,
  connections: {},             // { dropi: { status: 'sin-conectar' | 'pendiente-servidor' } } — el token nunca se guarda en el navegador
  forwarded: {},               // { [orderId]: { status: 'pedido' | 'enviado' | 'entregado', at, ref, by } }
};
export const dropSettings = state => ({ ...DEFAULT_DROPSHIP, ...(state.settings?.dropship || {}), rule: { ...DEFAULT_DROPSHIP.rule, ...(state.settings?.dropship?.rule || {}) } });

// ---------- Margen ----------
const roundTo900 = n => { const k = Math.ceil((n + 100) / 1000) * 1000 - 100; return Math.max(900, k); };
export function ruleFor(settings, category) {
  const r = settings.rule; const c = settings.categoryRules?.[category];
  return c && Number(c.value) > 0 ? { ...r, ...c } : r;
}
// Precio de venta a partir del costo del proveedor. Nunca deja una ganancia menor a minProfit.
export function salePrice(cost, rule) {
  const c = Math.max(0, Number(cost) || 0);
  const v = Number(rule.value) || 0;
  let p = rule.type === 'fijo' ? c + v : c * (1 + v / 100);
  p = Math.max(p, c + (Number(rule.minProfit) || 0));
  return rule.round === '900' ? roundTo900(p) : Math.round(p);
}
export const marginPct = (price, cost) => (price > 0 ? Math.round(((price - cost) / price) * 100) : 0);

// ---------- Importar ----------
export const isDropship = p => !!p?.dropship;
export function ensureSupplier(st, providerId) {
  const prov = providerById(providerId);
  const id = 'drop-' + providerId;
  st.suppliers ||= [];
  if (!st.suppliers.some(s => s.id === id)) {
    st.suppliers.push({ id, name: prov.name + ' (dropshipping)', kind: 'dropshipping', contact: 'Soporte', phone: '', email: '', city: '', country: prov.region.startsWith('Colombia') ? 'Colombia' : 'Internacional', leadDays: prov.model === 'prepago' ? 15 : 2, minOrder: 0, payTerms: prov.model === 'prepago' ? 'Pagas antes de que despachen' : 'Pagas cuando vendes', currency: 'COP', rating: 0, notes: prov.summary, color: '#20c997' });
  }
  return id;
}
const slugify = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
// Crea el producto en la tienda. Queda en BORRADOR para que lo revises antes de venderlo (fotos, texto, precio).
export function importItem(st, item, { collection, status = 'borrador' } = {}) {
  const S = dropSettings(st);
  const rule = ruleFor(S, item.category);
  const price = salePrice(item.cost, rule);
  const supplierId = ensureSupplier(st, item.provider);
  const exists = st.products.find(p => p.dropship?.sourceId === item.id);
  if (exists) return exists;
  let slug = slugify(item.title); if (st.products.some(p => p.slug === slug)) slug += '-' + Math.random().toString(36).slice(2, 5);
  const p = {
    id: uid('p'), title: item.title, slug, price, compareAt: rule.compareAtPct ? salePrice(price, { type: 'porcentaje', value: rule.compareAtPct, round: '900', minProfit: 0 }) : null,
    cost: item.cost, sku: 'DS-' + item.id.toUpperCase(), stock: item.stock, status, collection: collection || item.category, type: CATEGORY_LABEL[item.category] || '',
    tags: ['dropshipping'], vendor: providerById(item.provider)?.name || '', supplierId, image: item.image, images: [{ src: item.image, alt: item.title }],
    description: item.description, physical: true,
    dropship: { provider: item.provider, sourceId: item.id, category: item.category, cost: item.cost, shipDays: item.shipDays, intl: !!item.intl, importedAt: new Date().toISOString() },
  };
  st.products.unshift(p);
  return p;
}
// Vuelve a calcular el precio de los productos de proveedor con la regla actual.
export function repriceAll(st) {
  const S = dropSettings(st); let n = 0;
  for (const p of st.products) if (isDropship(p)) { const np = salePrice(p.dropship.cost, ruleFor(S, p.dropship.category)); if (np !== p.price) { p.price = np; n++; } }
  return n;
}

// ---------- Pedidos al proveedor ----------
// Líneas de un pedido que despacha un proveedor (agrupadas por proveedor).
export function dropLines(state, order) {
  const out = {};
  for (const it of order.items || []) {
    const p = state.products.find(x => x.id === it.productId);
    if (!isDropship(p)) continue;
    const prov = p.dropship.provider;
    (out[prov] ||= []).push({ ...it, cost: p.dropship.cost, sourceId: p.dropship.sourceId, sku: p.sku });
  }
  return out;
}
export function forwardQueue(state) {
  const S = dropSettings(state);
  return (state.orders || []).filter(o => o.payment !== 'reembolsado' && o.fulfillment !== 'cancelado' && o.status !== 'cancelado')
    .map(o => {
      const groups = dropLines(state, o);
      const provs = Object.keys(groups);
      if (!provs.length) return null;
      const cost = provs.reduce((a, k) => a + groups[k].reduce((b, l) => b + l.cost * l.qty, 0), 0);
      const sale = provs.reduce((a, k) => a + groups[k].reduce((b, l) => b + (l.price - (l.tierOff || 0)) * l.qty, 0), 0);
      return { order: o, groups, provs, cost, sale, profit: sale - cost, fw: S.forwarded[o.id] || null };
    }).filter(Boolean);
}
// Texto del pedido para mandárselo al proveedor a mano (copiar o WhatsApp). No incluye datos de pago.
export function supplierMessage(state, row, provId) {
  const o = row.order; const c = (state.customers || []).find(x => x.id === o.customerId) || {};
  const lines = row.groups[provId].map(l => `• ${l.qty} × ${l.title} (ref. ${l.sourceId})`).join('\n');
  const cod = o.paymentMethod === 'contraentrega';
  return `Pedido #${o.number} de ${state.settings.storeName}\n${lines}\n\nEntregar a: ${c.name || ''}\nCelular: ${c.phone || ''}\nDirección: ${o.address || ''}, ${o.city || ''}, ${o.department || ''}\n${cod ? `Contra entrega: recaudar $ ${Number(o.total).toLocaleString('es-CO')}` : 'Ya pagado: NO recaudar'}`;
}
// Lo que se le mandaría a la API del proveedor (vista previa; no se envía desde el navegador).
export function apiPreview(state, row, provId) {
  const o = row.order; const c = (state.customers || []).find(x => x.id === o.customerId) || {};
  const items = row.groups[provId].map(l => ({ ref: l.sourceId, quantity: l.qty }));
  if (provId === 'cj') return { orderNumber: String(o.number), shippingCountryCode: 'CO', shippingCountry: 'Colombia', shippingCity: o.city, shippingCustomerName: c.name, shippingAddress: o.address, fromCountryCode: 'CN', products: items, payType: 3 };
  return { pedido: o.number, cliente: c.name, celular: c.phone, departamento: o.department, ciudad: o.city, direccion: o.address, productos: items, recaudo: o.paymentMethod === 'contraentrega' ? o.total : 0 };
}
