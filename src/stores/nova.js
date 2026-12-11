// Tienda de PRUEBA "NOVA Gadgets": reventa de accesorios de tecnología.
// Fotos reales de Unsplash (sin marcas visibles). Productos, precios, proveedores y pedidos
// son de ejemplo: cámbialos por los reales desde el panel.
import { uid } from '../seed.js';

const ph = (id, w = 900, h = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&auto=format&q=75`;
const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });
const v = (id, options, price, stock, sku, image = '') => ({ id, options, price, compareAt: null, stock, sku, image });

// Proveedores de EJEMPLO (no son empresas reales). Cambia nombre, contacto y WhatsApp por los tuyos.
export const novaSuppliers = [
  { id: 'sup-andina', name: 'Importadora Andina (ejemplo)', kind: 'nacional', contact: 'Laura Gómez', phone: '', email: 'ventas@ejemplo.com', city: 'Bogotá', country: 'Colombia', leadDays: 3, minOrder: 300000, payTerms: 'Contado', currency: 'COP', rating: 5, notes: 'Audio y relojes. Despacha el mismo día si pides antes de las 11 a. m.', color: '#007aff' },
  { id: 'sup-shenzhen', name: 'Mayorista Shenzhen (ejemplo)', kind: 'importacion', contact: 'Kevin Li', phone: '', email: 'sales@ejemplo.com', city: 'Shenzhen', country: 'China', leadDays: 25, minOrder: 1500000, payTerms: '50% anticipo, 50% al embarcar', currency: 'USD', rating: 4, notes: 'Cargadores, cables y power banks. Pedido mínimo 50 unidades por referencia. Envío marítimo consolidado.', color: '#ff3b30' },
  { id: 'sup-oficina', name: 'Distribuidora Oficina Pro (ejemplo)', kind: 'nacional', contact: 'Andrés Restrepo', phone: '', email: 'pedidos@ejemplo.com', city: 'Medellín', country: 'Colombia', leadDays: 4, minOrder: 400000, payTerms: 'Crédito 30 días', currency: 'COP', rating: 4, notes: 'Teclados, mouse, lámparas y soportes. Factura electrónica.', color: '#34c759' },
  { id: 'sup-drop', name: 'Dropshipping Colombia (ejemplo)', kind: 'dropshipping', contact: 'Soporte', phone: '', email: 'soporte@ejemplo.com', city: 'Cali', country: 'Colombia', leadDays: 2, minOrder: 0, payTerms: 'Pagas cuando vendes', currency: 'COP', rating: 4, notes: 'Envían directo al cliente con tu marca. Mochilas, termos y accesorios de viaje.', color: '#af52de' },
];

// Fotos: la principal + las de cada variante (para la galería y la segunda foto al pasar el mouse).
const P = (o) => ({ status: 'activo', compareAt: null, tags: [], vendor: 'NOVA', ...o, images: [...new Set([o.image, ...(o.variants || []).map(x => x.image)].filter(Boolean))].map(src => ({ src, alt: o.title })) });
export const novaProducts = [
  P({ id: 'n1', title: 'Audífonos Over-Ear Bass Pro', slug: 'audifonos-bass-pro', price: 189900, compareAt: 249900, cost: 92000, sku: 'NV-AUD-BP', collection: 'audio', type: 'Audífonos', supplierId: 'sup-andina', tags: ['bluetooth', 'cancelación de ruido', 'más vendido'], image: ph('1505740420928-5e560c06d30e'),
    description: 'Bluetooth 5.3, cancelación activa de ruido y 40 horas de batería. Almohadillas suaves para usarlos todo el día.',
    options: [{ name: 'Color', values: ['Amarillo', 'Negro'] }], variants: [v('n1a', { Color: 'Amarillo' }, 189900, 14, 'NV-AUD-BP-AM', ph('1505740420928-5e560c06d30e')), v('n1b', { Color: 'Negro' }, 189900, 6, 'NV-AUD-BP-NE', ph('1585298723682-7115561c51b7'))] }),
  P({ id: 'n2', title: 'Audífonos inalámbricos Buds X', slug: 'buds-x', price: 119900, compareAt: 159900, cost: 48000, sku: 'NV-AUD-BX', stock: 32, collection: 'audio', type: 'Audífonos', supplierId: 'sup-andina', tags: ['bluetooth', 'deporte', 'más vendido'], image: ph('1606220588913-b3aacb4d2f46'), description: 'Estuche de carga con 30 horas en total, resistentes al sudor (IPX5) y controles táctiles.' }),
  P({ id: 'n3', title: 'Parlante Pebble 360°', slug: 'parlante-pebble', price: 129900, cost: 61000, sku: 'NV-PAR-PB', stock: 9, collection: 'audio', type: 'Parlantes', supplierId: 'sup-andina', tags: ['bluetooth', 'hogar'], image: ph('1621266034770-74d35534f9ae'), description: 'Sonido 360° con graves profundos, tela lavable y 12 horas de batería.' }),
  P({ id: 'n4', title: 'Parlante mini con correa', slug: 'parlante-mini', price: 69900, cost: 29000, sku: 'NV-PAR-MN', stock: 41, collection: 'audio', type: 'Parlantes', supplierId: 'sup-shenzhen', tags: ['bluetooth', 'viaje'], image: ph('1582978571763-2d039e56f0c3'), description: 'Cabe en la mano, resiste salpicaduras y se cuelga de la mochila.' }),
  P({ id: 'n5', title: 'Smartwatch Active 2', slug: 'smartwatch-active', price: 239900, compareAt: 289900, cost: 118000, sku: 'NV-REL-AC', stock: 0, collection: 'wearables', type: 'Relojes', supplierId: 'sup-andina', tags: ['salud', 'deporte'], image: ph('1660844817855-3ecc7ef21f12'), description: 'Pantalla AMOLED, ritmo cardiaco, oxígeno en sangre, sueño y 7 días de batería.' }),
  P({ id: 'n6', title: 'Reloj deportivo GPS', slug: 'reloj-gps', price: 299900, cost: 151000, sku: 'NV-REL-GPS', stock: 7, collection: 'wearables', type: 'Relojes', supplierId: 'sup-andina', tags: ['gps', 'deporte'], image: ph('1632794716789-42d9995fb5b6'), description: 'GPS integrado, más de 100 deportes, resistente al agua 5 ATM y 14 días de batería.' }),
  P({ id: 'n7', title: 'Cargador inalámbrico 15 W', slug: 'cargador-inalambrico', price: 59900, compareAt: 79900, cost: 21000, sku: 'NV-CAR-15', stock: 0, collection: 'carga', type: 'Cargadores', supplierId: 'sup-shenzhen', tags: ['carga rápida'], image: ph('1591290619618-904f6dd935e3'), description: 'Carga rápida de 15 W para celulares compatibles con Qi. Luz suave que no molesta de noche.' }),
  P({ id: 'n8', title: 'Power bank 20.000 mAh', slug: 'power-bank-20000', price: 99900, cost: 42000, sku: 'NV-PWB-20', collection: 'carga', type: 'Power banks', supplierId: 'sup-shenzhen', tags: ['carga rápida', 'viaje', 'más vendido'], image: ph('1594843665794-446ce915d840'),
    description: 'Carga un celular hasta 4 veces. USB-C de 22,5 W de entrada y salida.',
    options: [{ name: 'Color', values: ['Rojo', 'Plata'] }], variants: [v('n8a', { Color: 'Rojo' }, 99900, 3, 'NV-PWB-20-RO', ph('1594843665794-446ce915d840')), v('n8b', { Color: 'Plata' }, 99900, 18, 'NV-PWB-20-PL', ph('1585995603413-eb35b5f4a50b'))] }),
  P({ id: 'n9', title: 'Cables USB-C trenzados (x3)', slug: 'cables-usb-c', price: 39900, cost: 12000, sku: 'NV-CAB-C3', stock: 120, collection: 'carga', type: 'Cables', supplierId: 'sup-shenzhen', tags: ['carga rápida'], image: ph('1572721546624-05bf65ad7679'), description: 'Tres cables de 1, 2 y 3 m con nylon trenzado. Carga rápida de 60 W.' }),
  P({ id: 'n10', title: 'Base de carga de escritorio', slug: 'base-carga-madera', price: 89900, cost: 38000, sku: 'NV-CAR-BS', stock: 12, collection: 'carga', type: 'Cargadores', supplierId: 'sup-oficina', tags: ['escritorio'], image: ph('1617975316514-69cd7e16c2a4'), description: 'Soporte vertical que carga tu celular mientras ves las notificaciones.' }),
  P({ id: 'n11', title: 'Teclado mecánico compacto 75%', slug: 'teclado-mecanico', price: 259900, compareAt: 299900, cost: 135000, sku: 'NV-TEC-75', collection: 'setup', type: 'Teclados', supplierId: 'sup-oficina', tags: ['inalámbrico', 'gamer'], image: ph('1618384887929-16ec33fab9ef'),
    description: 'Bluetooth y cable, teclas intercambiables en caliente y luz blanca. Para Windows y Mac.',
    options: [{ name: 'Switch', values: ['Rojo (suave)', 'Marrón (táctil)'] }], variants: [v('n11a', { Switch: 'Rojo (suave)' }, 259900, 8, 'NV-TEC-75-R'), v('n11b', { Switch: 'Marrón (táctil)' }, 259900, 2, 'NV-TEC-75-M')] }),
  P({ id: 'n12', title: 'Mouse inalámbrico silencioso', slug: 'mouse-silencioso', price: 79900, cost: 31000, sku: 'NV-MOU-SL', stock: 26, collection: 'setup', type: 'Mouse', supplierId: 'sup-oficina', tags: ['inalámbrico', 'oficina'], image: ph('1615663245857-ac93bb7c39e7'), description: 'Clics silenciosos, sensor de 4.000 DPI y batería recargable que dura 2 meses.' }),
  P({ id: 'n13', title: 'Lámpara de escritorio LED', slug: 'lampara-led', price: 109900, cost: 47000, sku: 'NV-LAM-LED', stock: 15, collection: 'setup', type: 'Iluminación', supplierId: 'sup-oficina', tags: ['oficina', 'hogar'], image: ph('1601642964568-1917224f4e4d'), description: 'Luz cálida o fría, 5 niveles de brillo y brazo ajustable.' }),
  P({ id: 'n14', title: 'Soporte para portátil en aluminio', slug: 'soporte-portatil', price: 119900, cost: 52000, sku: 'NV-SOP-AL', stock: 19, collection: 'setup', type: 'Soportes', supplierId: 'sup-oficina', tags: ['ergonomía', 'oficina'], image: ph('1629317480872-45e07211ffd4'), description: 'Eleva la pantalla a la altura de los ojos. Plegable y para portátiles de 10 a 16 pulgadas.' }),
  P({ id: 'n15', title: 'Cámara web Full HD 1080p', slug: 'camara-web', price: 149900, cost: 66000, sku: 'NV-CAM-FHD', stock: 11, collection: 'creadores', type: 'Cámaras', supplierId: 'sup-andina', tags: ['teletrabajo', 'streaming'], image: ph('1762681290673-ba1ad4ea0875'), description: 'Video 1080p a 30 fps, micrófono doble con reducción de ruido y tapa de privacidad.' }),
  P({ id: 'n16', title: 'Aro de luz 26 cm con trípode', slug: 'aro-de-luz', price: 129900, cost: 55000, sku: 'NV-ARO-26', stock: 8, collection: 'creadores', type: 'Iluminación', supplierId: 'sup-shenzhen', tags: ['streaming', 'contenido'], image: ph('1687834208116-6180b0a4c92f'), description: 'Tres tonos de luz, trípode de 1,6 m y soporte para el celular. Ideal para videos y clases.' }),
  P({ id: 'n17', title: 'Trípode flexible', slug: 'tripode-flexible', price: 49900, cost: 18000, sku: 'NV-TRI-FX', stock: 37, collection: 'creadores', type: 'Soportes', supplierId: 'sup-shenzhen', tags: ['contenido', 'viaje'], image: ph('1587204760600-77d8d18d143e'), description: 'Patas que se enrollan en cualquier parte. Con adaptador para celular y cámara.' }),
  P({ id: 'n18', title: 'Mochila antirrobo para portátil', slug: 'mochila-antirrobo', price: 179900, compareAt: 219900, cost: 79000, sku: 'NV-MOC-AR', collection: 'viaje', type: 'Mochilas', supplierId: 'sup-drop', tags: ['viaje', 'oficina', 'más vendido'], image: ph('1553062407-98eeb64c6a62'),
    description: 'Para portátiles de hasta 15,6", cierre oculto, puerto USB para cargar y tela repelente al agua.',
    options: [{ name: 'Color', values: ['Azul', 'Negro'] }], variants: [v('n18a', { Color: 'Azul' }, 179900, 10, 'NV-MOC-AR-AZ', ph('1553062407-98eeb64c6a62')), v('n18b', { Color: 'Negro' }, 189900, 5, 'NV-MOC-AR-NE', ph('1667411424771-cadd97150827'))] }),
  P({ id: 'n19', title: 'Termo de acero 750 ml', slug: 'termo-acero', price: 69900, cost: 24000, sku: 'NV-TER-750', collection: 'viaje', type: 'Termos', supplierId: 'sup-drop', tags: ['viaje', 'hogar'], image: ph('1602143407151-7111542de6e8'),
    description: 'Frío 24 horas, caliente 12. Acero inoxidable de doble pared y tapa que no gotea.',
    options: [{ name: 'Color', values: ['Verde', 'Turquesa'] }], variants: [v('n19a', { Color: 'Verde' }, 69900, 22, 'NV-TER-750-VE', ph('1602143407151-7111542de6e8')), v('n19b', { Color: 'Turquesa' }, 69900, 16, 'NV-TER-750-TU', ph('1631201553014-776760c89381'))] }),
  P({ id: 'n20', title: 'Kit escritorio gamer RGB', slug: 'kit-gamer', price: 349900, cost: 170000, sku: 'NV-KIT-RGB', stock: 0, status: 'borrador', collection: 'setup', type: 'Kits', supplierId: 'sup-oficina', tags: ['gamer'], image: ph('1629429407759-01cd3d7cfb38'), description: 'Teclado RGB, mouse de 7 botones y tapete extendido. Llega en enero.' }),
];
for (const p of novaProducts) if (p.variants) p.stock = p.variants.reduce((a, x) => a + x.stock, 0);

const day = (d, h = 11) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, 20, 0, 0); return t.toISOString(); };

export function novaState(base) {
  const st = structuredClone(base);
  st.products = structuredClone(novaProducts);
  st.suppliers = structuredClone(novaSuppliers);
  st.collections = [
    { id: 'audio', title: 'Audio', description: 'Audífonos y parlantes inalámbricos.', image: ph('1484704849700-f032a568e944', 800, 1000) },
    { id: 'wearables', title: 'Relojes', description: 'Smartwatch y relojes deportivos.', image: ph('1660844817855-3ecc7ef21f12', 800, 1000) },
    { id: 'carga', title: 'Carga', description: 'Cargadores, cables y power banks.', image: ph('1591290619618-904f6dd935e3', 800, 1000) },
    { id: 'setup', title: 'Escritorio', description: 'Todo para tu puesto de trabajo.', image: ph('1587831990711-23ca6441447b', 800, 1000) },
    { id: 'creadores', title: 'Creadores', description: 'Luz, cámara y trípodes para crear contenido.', image: ph('1687834208116-6180b0a4c92f', 800, 1000) },
    { id: 'viaje', title: 'Viaje', description: 'Mochilas y termos para el día a día.', image: ph('1673505705697-763b670e9afd', 800, 1000) },
  ];
  st.theme = { name: 'Nova Glass', primary: '#0a84ff', accent: '#5e5ce6', background: '#f5f6fa', surface: '#ffffff', text: '#0b0b12', muted: '#646478', headingFont: 'Inter', bodyFont: 'Inter', radius: 22, buttonStyle: 'relleno', width: 1240, glass: true };
  st.settings.storeName = 'NOVA Gadgets';
  st.settings.shipping = { ...(st.settings.shipping || {}), freeFrom: 200000 };
  st.discounts = [
    { id: 'nv-combo', code: '', title: 'Arma tu setup', type: 'escalonado', automatic: true, active: true, collections: ['setup', 'carga', 'audio'], tiers: [{ qty: 2, pct: 8 }, { qty: 3, pct: 12 }, { qty: 4, pct: 15 }], combinable: false, uses: 0, limit: null, minSubtotal: 0, value: 0 },
    { id: 'nv-hola', code: 'HOLANOVA', type: 'porcentaje', value: 10, minSubtotal: 0, uses: 23, limit: null, active: true },
    { id: 'nv-envio', code: 'ENVIOGRATIS', type: 'envio', value: 0, minSubtotal: 120000, uses: 41, limit: 200, active: true },
  ];
  for (const k of ['conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend']) st[k] = [];

  // Clientes de ejemplo de NOVA (nombres y datos ficticios).
  const C = (id, name, city, tags, source, d, marketing = true) => ({ id, name, email: id + '@example.com', phone: '+57 300 000 ' + id.replace(/\D/g, '').padStart(4, '0'), city, tags, marketing, source, createdAt: day(d) });
  st.customers = [
    C('nc1', 'Laura Gómez', 'Bogotá', ['vip', 'escritorio'], 'Tienda online', 60), C('nc2', 'Andrés Ruiz', 'Medellín', [], 'Anuncio Meta', 40),
    C('nc3', 'Camila Torres', 'Cali', ['mayorista'], 'WhatsApp', 35), C('nc4', 'Julián Pérez', 'Barranquilla', [], 'Google', 30),
    C('nc5', 'Valentina Ríos', 'Bucaramanga', ['juego-ruleta'], 'Ruleta de bienvenida', 25), C('nc6', 'Santiago Mejía', 'Pereira', ['gamer'], 'TikTok', 22),
    C('nc7', 'Daniela Ospina', 'Bogotá', ['creadora'], 'Instagram', 18), C('nc8', 'Mateo Cárdenas', 'Medellín', [], 'Tienda online', 15),
    C('nc9', 'Sara Londoño', 'Cali', ['vip'], 'Tienda online', 12), C('nc10', 'Felipe Rojas', 'Bogotá', ['oficina'], 'Google', 9),
    { ...C('nc11', 'Mariana Duque', 'Medellín', ['lead', 'juego-ruleta', 'espera-cargador-inalambrico'], 'Ruleta de bienvenida', 1), email: '' },
    { ...C('nc12', 'Usuario de Instagram', '', ['lead', 'anuncio-sin-producto'], 'Anuncio Meta · Instagram', 0, false), phone: '', email: '', handle: '@tecno.ana' },
  ];
  st.settings.email = 'hola@ejemplo.com';
  st.settings.assistant = { ...(st.settings.assistant || {}), name: 'Nova', greeting: '¡Hola! Soy Nova ⚡ ¿Qué estás buscando: audio, carga o algo para tu escritorio?',
    rules: ['Buscar SIEMPRE en el catálogo antes de responder. Si no aparece, pasar a un asesor.', 'Si algo está agotado, ofrecer uno parecido de la misma colección y avisar cuándo llega si hay una orden de compra en camino.', 'Explicar la garantía de 6 meses y que los productos son genéricos probados (no de marca).', 'Armar el pedido en el chat; ofrecer contra entrega si la ciudad lo permite.', 'Nunca inventar promociones: solo las configuradas en la tienda.'] };
  st.templates = (st.templates || []).map(t => ({ ...t, image: undefined, body: {
    bienvenida_primera_compra: 'Hola {{nombre}} ⚡ Gracias por escribirnos. Tu primera compra tiene 10 % con el código {{codigo}}. Válido 7 días.',
    pedir_resena: '{{nombre}}, ¿qué tal te funcionó tu compra? Cuéntanos en 1 minuto y te regalamos envío gratis en la próxima.',
    recompra_30_dias: '{{nombre}}, ¿ya completaste tu setup? Esta semana tienes {{codigo}} en accesorios de escritorio y carga.',
  }[t.name] || t.body }));
  st.adSpend = [{ id: 'ga1', channel: 'Meta', month: new Date().toISOString().slice(0, 7), amount: 650000 }, { id: 'ga2', channel: 'TikTok', month: new Date().toISOString().slice(0, 7), amount: 300000 }, { id: 'ga3', channel: 'Google', month: new Date().toISOString().slice(0, 7), amount: 220000 }];
  st.conversations = [
    { id: 'nv1', contactId: 'nc3', channel: 'whatsapp', status: 'abierta', unread: 0, updatedAt: day(0, 11), messages: [
      { from: 'cliente', text: 'Hola, ¿tienen power bank de 20.000? Necesito 3 para la oficina', at: day(0, 11) },
      { from: 'asistente', text: '¡Hola Camila! Sí: Power bank 20.000 mAh a $99.900 c/u. En rojo quedan 3 y en plata 18. Llevando 3 tienes 12 % de descuento por «Arma tu setup» y el envío a Cali es gratis. ¿Te los armo en plata?', at: day(0, 11) },
      { from: 'cliente', text: 'Sí, en plata. Pago por transferencia', at: day(0, 11) },
      { from: 'asistente', text: 'Listo ✅ Te envío los datos para la transferencia. Cuando un asesor confirme el pago creamos el pedido y sale hoy mismo.', at: day(0, 11) },
    ] },
    { id: 'nv2', contactId: 'nc12', channel: 'instagram', status: 'abierta', unread: 1, updatedAt: day(0, 9), messages: [{ from: 'cliente', text: '¿Precio?', at: day(0, 9) }] },
    { id: 'nv3', contactId: 'nc6', channel: 'whatsapp', status: 'abierta', unread: 2, updatedAt: day(0, 8), messages: [
      { from: 'cliente', text: 'Buenas, el teclado mecánico ¿sirve para Mac?', at: day(0, 8) },
      { from: 'asistente', text: 'Sí 🙌 El teclado compacto 75% funciona con Windows y Mac, por Bluetooth o cable. Te quedan 8 en switch rojo (suave) y 2 en marrón (táctil).', at: day(0, 8) },
      { from: 'cliente', text: '¿Y si me llega malo?', at: day(0, 8) },
      { from: 'sugerencia', text: 'Tienes 6 meses de garantía: si falla, lo recogemos y te enviamos uno nuevo sin costo. ¿Te lo separo en switch rojo?', at: day(0, 8) },
    ] },
    { id: 'nv4', contactId: 'nc7', channel: 'instagram', status: 'cerrada', unread: 0, updatedAt: day(2), messages: [
      { from: 'cliente', text: '¿El aro de luz trae soporte para el celular?', at: day(2) },
      { from: 'asistente', text: 'Sí, trae trípode de 1,6 m y soporte para el celular. Muchos creadores lo combinan con el trípode flexible para grabar desde el piso.', at: day(2) },
      { from: 'cliente', text: 'Perfecto, ya lo pedí por la página 😊', at: day(2) },
    ] },
  ];
  st.deals = [
    { id: 'nd1', pipelineId: 'chat', stageId: 'esperando-pago', contactId: 'nc3', title: 'Chat · 3 × Power bank 20.000 (plata)', value: 263700, createdAt: day(0, 11), updatedAt: day(0, 11) },
    { id: 'nd2', pipelineId: 'chat', stageId: 'nuevo', contactId: 'nc6', title: 'Chat · Teclado mecánico 75%', value: 259900, createdAt: day(0, 8), updatedAt: day(0, 8) },
    { id: 'nd3', pipelineId: 'chat', stageId: 'pagado', contactId: 'nc7', title: 'Aro de luz + trípode', value: 179800, createdAt: day(2), updatedAt: day(2) },
    { id: 'nd4', pipelineId: 'chat', stageId: 'perdido', contactId: 'nc4', title: 'Smartwatch (agotado)', value: 239900, createdAt: day(6), updatedAt: day(5) },
    { id: 'nd5', pipelineId: 'leads', stageId: 'nuevo', contactId: 'nc11', title: 'Ganó envío gratis en la ruleta', value: 0, createdAt: day(1), updatedAt: day(1) },
    { id: 'nd6', pipelineId: 'leads', stageId: 'nuevo', contactId: 'nc12', title: 'Chat de anuncio sin producto', value: 0, createdAt: day(0, 9), updatedAt: day(0, 9) },
    { id: 'nd7', pipelineId: 'leads', stageId: 'contactado', contactId: 'nc5', title: 'Ganó 15 % en la ruleta', value: 0, createdAt: day(4), updatedAt: day(3) },
    { id: 'nd8', pipelineId: 'post', stageId: 'resena', contactId: 'nc1', title: 'Audífonos Bass Pro + cables', value: 229800, createdAt: day(6), updatedAt: day(2) },
    { id: 'nd9', pipelineId: 'post', stageId: 'recompra', contactId: 'nc9', title: 'Mochila + termo', value: 259800, createdAt: day(28), updatedAt: day(4) },
    { id: 'nd10', pipelineId: 'post', stageId: 'entregado', contactId: 'nc8', title: 'Lámpara + soporte portátil', value: 229800, createdAt: day(5), updatedAt: day(1) },
  ];
  st.tasks = [
    { id: 'nt1', kind: 'validar-pago', title: '💳 Validar pago y crear pedido', contactId: 'nc3', dealId: 'nd1', due: day(-1), done: false, createdAt: day(0, 11),
      draft: { items: [{ productId: 'n8', variantId: 'n8b', qty: 3 }], department: 'Valle del Cauca', city: 'Cali', address: 'Cra 100 # 11-20', paymentMethod: 'transferencia', channel: 'WhatsApp', convChannel: 'whatsapp' } },
    { id: 'nt2', kind: 'general', title: '📞 Confirmar pedido contra entrega #3016', contactId: 'nc2', due: day(0), done: false, createdAt: day(0, 10) },
    { id: 'nt3', kind: 'general', title: '📦 Recibir la orden OC-1002 de Shenzhen', contactId: null, due: day(-13), done: false, createdAt: day(12) },
  ];
  st.reviews = [
    { id: 'nr1', productId: 'n1', name: 'Laura G.', stars: 5, text: 'Suenan muy bien y la batería dura muchísimo. Los uso todo el día en la oficina.', at: day(5), status: 'aprobada' },
    { id: 'nr2', productId: 'n1', name: 'Mateo C.', stars: 4, text: 'Buen sonido y cómodos. La cancelación de ruido es buena para el precio.', at: day(9), status: 'aprobada' },
    { id: 'nr3', productId: 'n2', name: 'Sara L.', stars: 5, text: 'Los uso para correr y no se caen. Llegaron en 2 días a Cali.', at: day(12), status: 'aprobada' },
    { id: 'nr4', productId: 'n11', name: 'Santiago M.', stars: 5, text: 'El teclado se siente premium. Lo conecté al Mac y al PC sin problema.', at: day(3), status: 'aprobada' },
    { id: 'nr5', productId: 'n18', name: 'Daniela O.', stars: 5, text: 'Cabe el portátil de 15" y el cargador. El puerto USB es muy útil.', at: day(20), status: 'aprobada' },
    { id: 'nr6', productId: 'n8', name: 'Felipe R.', stars: 4, text: 'Carga el celular unas 4 veces. Pesa un poco, pero vale la pena.', at: day(7), status: 'aprobada' },
    { id: 'nr7', productId: 'n13', name: 'Andrés R.', stars: 3, text: 'Buena luz, pero el brazo podría ser más firme.', at: day(1), status: 'pendiente' },
  ];
  st.events = [
    { id: 'ne1', at: day(1), type: 'juego_jugado', contactId: 'nc11', data: { game: 'Ruleta NOVA', premio: 'Envío gratis' } },
    { id: 'ne2', at: day(1), type: 'lead_creado', contactId: 'nc11', data: { fuente: 'Ruleta NOVA' } },
    { id: 'ne3', at: day(0, 9), type: 'chat_recibido', contactId: 'nc12', data: { canal: 'instagram', texto: '¿Precio?' } },
    { id: 'ne4', at: day(0, 11), type: 'chat_recibido', contactId: 'nc3', data: { canal: 'whatsapp', texto: 'Power bank x3' } },
    { id: 'ne5', at: day(0, 8), type: 'chat_recibido', contactId: 'nc6', data: { canal: 'whatsapp', texto: 'Teclado para Mac' } },
    { id: 'ne6', at: day(0, 10), type: 'checkout_iniciado', contactId: 'nc10', data: { total: 119900, productos: 'Soporte para portátil' } },
  ];
  st.campaigns = [
    { id: 'ncp1', name: 'Black Friday de escritorio', segmentId: 'sg3', channel: 'whatsapp', template: 'wt5', subject: '', body: '', codePct: 12, codeDays: 7, status: 'enviada', createdAt: day(16), sentAt: day(15), recipients: ['nc1', 'nc2', 'nc4', 'nc8', 'nc9', 'nc10'], skipped: { sinPermiso: 1, sinCanal: 0, limite: 0 } },
    { id: 'ncp2', name: 'Lanzamiento kit gamer', segmentId: 'sg3', channel: 'whatsapp', template: 'wt1', subject: '', body: '', codePct: 10, codeDays: 7, status: 'borrador', createdAt: day(0) },
  ];
  st.workflows = (st.workflows || []).map((w, i) => ({ ...w, stats: [{ enrolled: 14, sent: 31, completed: 6 }, { enrolled: 9, sent: 17, completed: 3 }, { enrolled: 5, sent: 5, completed: 4 }, { enrolled: 12, sent: 40, completed: 2 }][i] || w.stats }));

  // Pedidos de ejemplo de los últimos 30 días (varios productos, ciudades, pagos y canales).
  const cs = st.customers.filter(c => !c.tags.includes('lead'));
  const cities = [['Bogotá D.C.', 'Bogotá'], ['Antioquia', 'Medellín'], ['Valle del Cauca', 'Cali'], ['Atlántico', 'Barranquilla'], ['Santander', 'Bucaramanga'], ['Risaralda', 'Pereira']];
  const plan = [
    [[['n1', 'n1a', 1], ['n9', null, 1]], 0, 'pagado', 'sin preparar', 'tarjeta', 'Tienda online'],
    [[['n2', null, 2]], 0, 'pendiente', 'sin preparar', 'contraentrega', 'Instagram'],
    [[['n8', 'n8a', 1]], 1, 'pagado', 'sin preparar', 'transferencia', 'WhatsApp'],
    [[['n11', 'n11a', 1], ['n12', null, 1]], 1, 'pagado', 'preparado', 'tarjeta', 'Tienda online'],
    [[['n18', 'n18a', 1]], 2, 'pagado', 'enviado', 'tarjeta', 'TikTok'],
    [[['n7', null, 2], ['n9', null, 1]], 3, 'pagado', 'enviado', 'transferencia', 'Tienda online'],
    [[['n6', null, 1]], 4, 'pendiente', 'sin preparar', 'contraentrega', 'Instagram'],
    [[['n13', null, 1], ['n14', null, 1]], 5, 'pagado', 'enviado', 'tarjeta', 'Tienda online'],
    [[['n16', null, 1], ['n17', null, 1]], 7, 'pagado', 'enviado', 'tarjeta', 'TikTok'],
    [[['n3', null, 1]], 9, 'pagado', 'enviado', 'contraentrega', 'WhatsApp'],
    [[['n19', 'n19a', 2]], 11, 'pagado', 'enviado', 'tarjeta', 'Tienda online'],
    [[['n1', 'n1b', 1]], 13, 'reembolsado', 'enviado', 'tarjeta', 'Tienda online'],
    [[['n15', null, 1], ['n12', null, 1]], 16, 'pagado', 'enviado', 'transferencia', 'Tienda online'],
    [[['n2', null, 1], ['n4', null, 1]], 19, 'pagado', 'enviado', 'tarjeta', 'Instagram'],
    [[['n8', 'n8b', 2]], 22, 'pagado', 'enviado', 'tarjeta', 'Tienda online'],
    [[['n10', null, 1]], 25, 'pagado', 'enviado', 'contraentrega', 'WhatsApp'],
    [[['n18', 'n18b', 1], ['n19', 'n19b', 1]], 28, 'pagado', 'enviado', 'tarjeta', 'Tienda online'],
  ];
  st.orders = plan.map(([lines, d, payment, fulfillment, method, channel], i) => {
    const items = lines.map(([pid, vid, qty]) => {
      const p = st.products.find(x => x.id === pid); const vv = p.variants?.find(x => x.id === vid);
      const price = vv ? vv.price : p.price;
      return { productId: pid, variantId: vid, title: p.title + (vv ? ' · ' + Object.values(vv.options).join(' / ') : ''), price, qty, image: vv?.image || p.image, tierOff: 0 };
    });
    const sub = items.reduce((a, x) => a + x.price * x.qty, 0);
    const ship = sub >= 200000 ? 0 : 12000;
    const code = i % 4 === 1 ? 'HOLANOVA' : '';
    const cd = code ? Math.round(sub * 0.1) : 0;
    const [department, city] = cities[i % cities.length];
    return { id: 'nvo' + i, number: 3001 + plan.length - 1 - i, customerId: cs[i % cs.length]?.id, items, subtotal: sub, shipping: ship, discount: cd, tierDiscount: 0, codeDiscount: cd, total: sub - cd + ship,
      payment, fulfillment, channel, createdAt: day(d, 19 - (i % 9)), department, city, address: 'Calle ' + (10 + i) + ' # 43-21', paymentMethod: method,
      codStatus: method === 'contraentrega' ? (fulfillment === 'enviado' ? 'confirmado' : 'por-confirmar') : null, code, notes: '', utm: channel === 'Instagram' ? { source: 'instagram', medium: 'social', campaign: 'navidad', content: '', at: day(d) } : null, tags: i % 4 === 0 ? ['cliente frecuente'] : [] };
  });

  // Una orden de compra en camino y una recibida, para ver el flujo de proveedores.
  st.purchaseOrders = [
    { id: 'po1', number: 1002, supplierId: 'sup-shenzhen', status: 'enviada', createdAt: day(12), expectedAt: day(-6), items: [{ productId: 'n7', variantId: null, qty: 50, received: 0, cost: 21000 }, { productId: 'n8', variantId: 'n8a', qty: 40, received: 0, cost: 42000 }], shipping: 380000, notes: 'Envío marítimo consolidado.' },
    { id: 'po0', number: 1001, supplierId: 'sup-andina', status: 'recibida', createdAt: day(20), expectedAt: day(17), receivedAt: day(17), items: [{ productId: 'n2', variantId: null, qty: 30, received: 30, cost: 48000 }, { productId: 'n3', variantId: null, qty: 10, received: 10, cost: 61000 }], shipping: 0, notes: '' },
  ];
  st.games = (st.games || []).slice(0, 1).map(g => ({ ...g, name: 'Ruleta NOVA', active: true, texts: { ...g.texts, title: 'Gira y gana un descuento ⚡', subtitle: 'Un premio para tu primera compra.' }, stats: { views: 1840, plays: 412, leads: 168, wins: 412, redeemed: 37, revenue: 4650000 },
    prizes: [{ id: 'p1', label: '10 % OFF', kind: 'porcentaje', value: 10, weight: 45, color: '#0a84ff' }, { id: 'p2', label: 'Envío gratis', kind: 'envio', value: 0, weight: 35, color: '#5e5ce6' }, { id: 'p3', label: '15 % OFF', kind: 'porcentaje', value: 15, weight: 20, color: '#111' }] }));
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [{ label: 'Audio', link: '#/tienda/coleccion/audio' }, { label: 'Relojes', link: '#/tienda/coleccion/wearables' }, { label: 'Carga', link: '#/tienda/coleccion/carga' }, { label: 'Escritorio', link: '#/tienda/coleccion/setup' }, { label: 'Todo', link: '#/tienda/coleccion/todo' }] }];
  const homeSecs = [
    s('announcement', { text: 'Envío gratis desde $200.000 · Paga contra entrega en toda Colombia', dynamic: true, freeText: '¡Listo! Tu pedido tiene envío gratis 🚚' }),
    s('header', { logo: 'NOVA', sticky: true }),
    s('hero', { eyebrow: 'Nuevos para tu escritorio', title: 'Tecnología que se siente bien', subtitle: 'Audio, carga y accesorios probados por nosotros. Envío en 24 a 72 horas y garantía de 6 meses.', button: 'Comprar ahora', link: '#/tienda/coleccion/todo', button2: 'Ver audio', link2: '#/tienda/coleccion/audio', image: ph('1614624532983-4ce03382d63d', 1800, 1100), align: 'centro', height: 'alto', overlay: 35 }),
    s('collection-tiles', { title: 'Compra por categoría', items: [
      { title: 'Audio', image: ph('1484704849700-f032a568e944', 800, 1000), link: '#/tienda/coleccion/audio' },
      { title: 'Escritorio', image: ph('1587831990711-23ca6441447b', 800, 1000), link: '#/tienda/coleccion/setup' },
      { title: 'Creadores', image: ph('1687834208116-6180b0a4c92f', 800, 1000), link: '#/tienda/coleccion/creadores' },
    ] }),
    s('featured', { title: 'Lo más vendido', subtitle: 'Lleva 2 o más de audio, carga o escritorio y ahorra hasta 15%', collection: 'todas', count: 8, columns: 4 }),
    s('image-text', { image: ph('1498049794561-7780e7231661', 1200, 900), title: 'Probamos todo antes de venderlo', text: 'Cada producto pasa por nuestras manos: revisamos batería, conexión y empaque. Si algo falla en los primeros 6 meses, te lo cambiamos.', button: 'Ver garantía', link: '#/tienda/coleccion/todo', side: 'izquierda' }),
    s('features', { title: '¿Por qué comprar en NOVA?', items: [{ icon: '⚡', title: 'Envío en 24 a 72 h', text: 'A las principales ciudades de Colombia.' }, { icon: '🛡️', title: 'Garantía de 6 meses', text: 'Cambio directo, sin vueltas.' }, { icon: '💵', title: 'Paga contra entrega', text: 'O con tarjeta, PSE y transferencia.' }] }),
    s('faq', { title: 'Preguntas frecuentes', items: [{ q: '¿Los productos son originales?', a: 'Son productos genéricos de buena calidad que probamos antes de vender. Cada ficha dice exactamente qué incluye.' }, { q: '¿Cuánto tarda el envío?', a: 'De 1 a 3 días hábiles en ciudades principales y hasta 5 en el resto del país.' }, { q: '¿Cómo funciona la garantía?', a: 'Escríbenos por WhatsApp con tu número de pedido. Si el producto falla, lo recogemos y te enviamos uno nuevo.' }] }),
    s('newsletter', { title: 'Ofertas antes que nadie', text: '10% en tu primera compra con el código HOLANOVA.', button: 'Quiero el código' }),
    s('footer', { text: 'NOVA Gadgets · tienda de prueba creada con Nexlora Shop', columns: [{ title: 'Tienda', links: 'Audio, Relojes, Carga, Escritorio' }, { title: 'Ayuda', links: 'Envíos, Garantía, Contacto' }] }),
  ];
  const page = (id, title, slug, secs, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections: secs, published: { sections: structuredClone(secs), at: new Date().toISOString() }, versions: [] });
  st.pages = [page('home', 'Inicio', '', homeSecs, { title: 'NOVA Gadgets — tecnología que se siente bien', description: 'Audífonos, relojes, cargadores y accesorios de escritorio con envío a toda Colombia.' })];
  return st;
}
