// Tienda «Núcleo»: computadores armados a pedido, con recorrido realista por dentro y asesor por chat.
// Precios y costos son de REFERENCIA (costEstimated): confirmar con cotización de proveedor antes de vender.
// Las fotos son renders de los mismos modelos 3D del recorrido (créditos en public/nucleo/CREDITOS.md).
import { uid } from '../seed.js';

export const NUCLEO_VERSION = 'nucleo-1';
const s = (type, settings) => ({ id: uid('s'), type, hidden: false, settings });
const IMG = k => `nucleo/p/${k}.webp`;
const PREP = 5;
const HOY = '29 de diciembre de 2026';

// [clave, nombre, precio, usos, para, piezas, foto]
const EQUIPOS = [
  ['estudio', 'Estudio', 1890000, ['estudio'], 'estudias, trabajas y haces videollamadas sin que se trabe',
    { Procesador: 'AMD Ryzen 5 5600G', 'Tarjeta gráfica': 'integrada Radeon Vega 7', 'Memoria RAM': '16 GB DDR4', Almacenamiento: 'SSD NVMe de 500 GB', Placa: 'B550 micro ATX', Fuente: '500 W 80 Plus Bronze', Refrigeración: 'disipador por aire' }],
  ['juego', 'Juego', 3890000, ['juegos', 'estudio'], 'juegas en 1080p con calidad alta',
    { Procesador: 'AMD Ryzen 5 5600', 'Tarjeta gráfica': 'GeForce RTX 4060 de 8 GB', 'Memoria RAM': '16 GB DDR4', Almacenamiento: 'SSD NVMe de 1 TB', Placa: 'B550 ATX', Fuente: '650 W 80 Plus Bronze', Refrigeración: 'disipador por aire' }],
  ['creador', 'Creador', 6490000, ['crear', 'juegos', 'estudio'], 'editas video en 4K, diseñas y modelas en 3D con fluidez',
    { Procesador: 'AMD Ryzen 7 7700', 'Tarjeta gráfica': 'GeForce RTX 4060 Ti de 16 GB', 'Memoria RAM': '32 GB DDR5', Almacenamiento: 'SSD NVMe de 2 TB', Placa: 'B650 ATX', Fuente: '750 W 80 Plus Gold', Refrigeración: 'líquida de 240 mm' }],
  ['juego-pro', 'Juego Pro', 7990000, ['juegos', 'crear', 'estudio'], 'juegas en 1440p con todo en alto',
    { Procesador: 'AMD Ryzen 7 7800X3D', 'Tarjeta gráfica': 'GeForce RTX 4070 Super de 12 GB', 'Memoria RAM': '32 GB DDR5', Almacenamiento: 'SSD NVMe de 2 TB', Placa: 'B650 ATX', Fuente: '750 W 80 Plus Gold', Refrigeración: 'líquida de 240 mm' }],
  ['titan', 'Titán', 13900000, ['juegos', 'crear', 'estudio'], 'juegas en 4K y renderizas proyectos pesados',
    { Procesador: 'AMD Ryzen 9 7950X', 'Tarjeta gráfica': 'GeForce RTX 4080 Super de 16 GB', 'Memoria RAM': '64 GB DDR5', Almacenamiento: 'SSD NVMe de 4 TB', Placa: 'X670E ATX', Fuente: '1000 W 80 Plus Gold', Refrigeración: 'líquida de 360 mm' }],
];
// Servicios y mejoras: no necesitan inventario de equipos.
const EXTRAS = [
  ['mejora-ram', 'Más memoria: 16 GB instalados', 289000, 'ram', 'Sumamos 16 GB de RAM a tu computador, instalados y probados. Antes revisamos qué tipo usa tu placa.', ['ram', 'memoria', 'mejora', 'servicio']],
  ['mejora-ssd', 'Disco SSD de 1 TB instalado', 389000, 'ssd', 'Cambiamos tu disco por un SSD NVMe de 1 TB y pasamos tu información. Tu equipo prende en segundos.', ['ssd', 'disco', 'almacenamiento', 'mejora', 'servicio']],
  ['mejora-grafica', 'Cambio de tarjeta gráfica', 1890000, 'grafica', 'GeForce RTX 4060 de 8 GB instalada, con prueba de temperatura y rendimiento. Revisamos que tu fuente la soporte.', ['grafica', 'gpu', 'tarjeta', 'mejora', 'servicio']],
  ['mantenimiento', 'Limpieza y mantenimiento', 120000, 'placa', 'Limpieza completa por dentro, pasta térmica nueva y revisión de temperaturas. Servicio en Medellín y el Valle de Aburrá.', ['limpieza', 'mantenimiento', 'pasta termica', 'servicio']],
];

export const nucleoProducts = () => [
  ...EQUIPOS.map(([key, name, price, uses, para, parts], i) => ({
    id: 'nu' + (i + 1), title: 'Núcleo ' + name, slug: 'nucleo-' + key, status: 'activo', vendor: 'Núcleo', collection: 'equipos', type: 'Computador', image: IMG(key),
    images: [IMG(key), IMG(key + '-2'), ...(parts['Tarjeta gráfica'].startsWith('GeForce') ? [IMG('grafica')] : []), IMG('placa')].map((src, n) => ({ src, alt: `Núcleo ${name}, vista ${n + 1}` })),
    price, compareAt: null, cost: Math.round(price * 0.84), costEstimated: true, sku: 'NUC-' + key.toUpperCase(), stock: 5, sold: 0, createdAt: new Date(Date.now() - i * 864e5).toISOString(),
    tags: ['computador', 'pc', 'torre', ...uses, 'por encargo'], pc: { uses, level: i + 1, para, parts },
    description: `Con este equipo ${para}. Lo armamos a pedido, lo probamos y te llega listo para conectar. Imagen de referencia: la caja y las marcas exactas te las confirmamos antes de armar.`,
    specs: [...Object.entries(parts).map(([k, v]) => [k, v[0].toUpperCase() + v.slice(1)]), ['Garantía', '12 meses'], ['Armado y pruebas', `Hasta ${PREP} días hábiles`]],
  })),
  ...EXTRAS.map(([key, title, price, img, description, tags], i) => ({
    id: 'nx' + (i + 1), title, slug: key, status: 'activo', vendor: 'Núcleo', collection: 'mejoras', type: 'Servicio', image: IMG(img), images: [{ src: IMG(img), alt: title }],
    price, compareAt: null, cost: Math.round(price * 0.72), costEstimated: true, sku: 'NUC-' + key.toUpperCase(), stock: 20, sold: 0, tags, description, createdAt: new Date(Date.now() - (10 + i) * 864e5).toISOString(),
    specs: [['Imagen', 'De referencia: la marca y el modelo te los confirmamos antes'], ['Dónde', 'Medellín y Valle de Aburrá'], ['Garantía del trabajo', '3 meses']],
  })),
];

const ENV = `Última actualización: ${HOY}.

1. Armado a pedido. Cuando confirmamos tu pago pedimos las piezas, armamos el equipo y lo probamos. Tarda hasta ${PREP} días hábiles y después sale el envío. Si una pieza no está disponible, te proponemos una igual o mejor, o te devolvemos el 100 % de tu dinero.

2. Envío. El costo depende del departamento y lo ves antes de confirmar. El equipo viaja en caja reforzada y asegurado por su valor.

3. Retracto (Ley 1480 de 2011, art. 47). Tienes 5 días hábiles desde que lo recibes para devolverlo, sin dar explicaciones. Te devolvemos todo lo pagado.

4. Garantía. 12 meses por defectos de las piezas y del armado, además de tus derechos de garantía legal.

5. Reversión del pago (Ley 1480, art. 51). Si pagaste en línea y hubo fraude, no recibiste el equipo o no es lo que pediste, puedes pedir la reversión en los 5 días hábiles siguientes.

6. Reclamos. Radícalos en la página «PQR»: recibes un número con fecha y hora.`;
const CRE = `Las imágenes de esta tienda son renders hechos con modelos 3D publicados en Sketchfab con licencia Creative Commons Atribución (CC BY 4.0: creativecommons.org/licenses/by/4.0). Cambiamos materiales, luces y posición de las piezas.

1. «Custom Gaming PC», de Yolala3d. sketchfab.com/3d-models/1a24273417534f69afa0f7c62b643ffc

2. «Nvidia Geforce RTX 3080 Founders Edition», de DatSketch. sketchfab.com/3d-models/4950a1d1ac8e4a6c83ca817fca5ced94

3. «AMD RYZEN CPU», de KuatEntralla3D. sketchfab.com/3d-models/6f96dcbe3a8a488196da999989e01152

4. «Storage (SSD, HDD, M.2)», de blue-odym. sketchfab.com/3d-models/bdd5fd67a7674359ab8648204b5c0575

5. «Power Supply - Basic», de alexlh2003. sketchfab.com/3d-models/02db33d66a784c82a6202a3ec6850498

Las marcas que se ven en las piezas pertenecen a sus dueños y no patrocinan esta tienda.`;
const TER = `Condiciones de compra · Última actualización: ${HOY}.

1. Los precios están en pesos colombianos y son finales. El envío se muestra aparte, antes de confirmar.

2. Las imágenes son de referencia. La lista exacta de piezas de tu equipo te la confirmamos por escrito antes de armarlo.

3. Las marcas mencionadas (AMD, NVIDIA, GeForce y otras) pertenecen a sus dueños. Núcleo no es distribuidor oficial de ellas.

4. El equipo se entrega con Windows instalado sin activar. La licencia no está incluida, salvo que la compres aparte.

5. El rendimiento en juegos y programas depende de la configuración de cada uno.

6. Entregas, retracto y garantía: están en «Envíos y garantía», que hace parte de estas condiciones.

7. Se aplican las leyes de Colombia, en especial el Estatuto del Consumidor (Ley 1480 de 2011).`;
const PRI = `Tratamiento de datos personales · Ley 1581 de 2012 · Vigente desde el ${HOY}.

1. Qué guardamos: nombre, celular, correo, dirección de entrega, tus pedidos y lo que escribes en el chat.

2. Para qué: armar, cobrar y entregar tu pedido, responderte y cumplir obligaciones legales. Solo te enviamos promociones si lo autorizas.

3. Tus derechos: conocer, corregir o borrar tus datos y retirar tu autorización. Pídelo en la página «PQR», tipo «Mis datos personales».

4. Con quién se comparten: la transportadora y los proveedores que alojan la tienda y envían los mensajes.

5. El chat lo atiende un asistente automático y también personas del equipo. No escribas ahí datos de tarjetas ni contraseñas.`;

export function nucleoState(base) {
  const st = structuredClone(base); const S = st.settings;
  st._template = NUCLEO_VERSION; st._demoProfiles = true;
  for (const k of ['orders', 'customers', 'conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend', 'suppliers', 'purchaseOrders', 'formSubmissions', 'community', 'blog', 'news', 'discounts']) st[k] = [];
  st.abStats = {}; st.views = {};
  Object.assign(S, { storeName: 'Núcleo', logoImage: '', favicon: '', email: '' });
  S.policies = { devoluciones: '', privacidad: '', envios: '', terminos: '' };
  S.checkout = { ...S.checkout, whatsapp: '', bankInfo: '', trustText: 'Armado y probado · 12 meses de garantía · 5 días hábiles de retracto' };
  S.cod = { ...(S.cod || {}), enabled: false };
  const Z = (id, name, departments, price, days) => ({ id, name, departments, carrier: 'Coordinadora', carrierCost: price, price, days });
  S.shipping = { mode: 'departamento', freeFrom: 0, cutoffHour: 14, handling: 0, prepDays: PREP, zones: [
    Z('n-ant', 'Antioquia', ['Antioquia'], 35000, '1-2 días hábiles'), Z('n-bog', 'Bogotá y Cundinamarca', ['Bogotá D.C.', 'Cundinamarca'], 59000, '2-3 días hábiles'),
    Z('n-eje', 'Eje cafetero y Valle', ['Caldas', 'Risaralda', 'Quindío', 'Valle del Cauca'], 59000, '2-3 días hábiles'),
    Z('n-car', 'Costa Caribe', ['Atlántico', 'Bolívar', 'Magdalena', 'Córdoba', 'Sucre', 'Cesar', 'La Guajira'], 79000, '3-5 días hábiles')],
    restCarrier: 'Coordinadora', restCarrierCost: 95000, restPrice: 95000, restDays: '4-7 días hábiles', pickup: { enabled: true, name: 'Recoger en Medellín (lo coordinamos contigo)' } };
  S.assistant = { ...(S.assistant || {}), enabled: true, mode: 'automatico', guide: 'pc', simulador: true, name: 'Nico', status: 'asistente automático · responde al instante',
    greeting: '¡Hola! Soy Nico, el asistente de Núcleo 👋 Dime para qué quieres el computador y cuánto quieres gastar, y te digo cuál te sirve.',
    quick: ['Quiero un PC para jugar', 'Tengo 4 millones', '¿Qué diferencia hay entre Juego y Juego Pro?', '¿Cuánto vale el envío a Bogotá?'],
    handoff: 'Te paso con un asesor del equipo: te escribe por aquí.', rules: ['Recomendar solo equipos del catálogo.', 'No prometer cuadros por segundo exactos.', 'Los precios son los publicados.'] };
  st.products = nucleoProducts();
  st.collections = [
    { id: 'equipos', title: 'Computadores', description: 'Armados a pedido, probados y listos para conectar.', image: IMG('juego-pro') },
    { id: 'juegos', title: 'Para jugar', description: 'De 1080p a 4K.', image: IMG('juego'), rules: [{ field: 'tag', op: 'eq', value: 'juegos' }], match: 'all' },
    { id: 'crear', title: 'Para crear', description: 'Video, diseño, 3D y código.', image: IMG('creador'), rules: [{ field: 'tag', op: 'eq', value: 'crear' }], match: 'all' },
    { id: 'mejoras', title: 'Mejora el tuyo', description: 'Memoria, disco, gráfica y mantenimiento en Medellín.', image: IMG('ram') }];
  st.games = (st.games || []).map(g => ({ ...g, active: false })); st.forms = (st.forms || []).map(f => ({ ...f, active: false }));
  st.apps = { ...(st.apps || {}), sellos: { ...(st.apps?.sellos || {}), installed: false }, avisos: { installed: false, max: 5 } };
  st.theme = { ...(st.theme || {}), name: 'Núcleo', primary: '#15181c', accent: '#d6452b', background: '#f3f4f4', surface: '#ffffff', text: '#15181c', muted: '#5b636c', headingFont: 'Archivo', bodyFont: 'Inter', radius: 8, buttonStyle: 'relleno', width: 1240, lowStock: false };
  st.menus = [{ id: 'principal', title: 'Menú principal', items: [{ label: 'Computadores', link: '#/tienda/coleccion/equipos' }, { label: 'Para jugar', link: '#/tienda/coleccion/juegos' }, { label: 'Para crear', link: '#/tienda/coleccion/crear' }, { label: 'Mejora el tuyo', link: '#/tienda/coleccion/mejoras' }, { label: 'Escríbenos', link: '#/tienda/whatsapp' }] }];
  const header = { logo: 'NÚCLEO', sticky: true };
  const footer = { text: 'Núcleo · Computadores armados a pedido · Medellín, Colombia. Las marcas de las piezas pertenecen a sus dueños.', columns: [{ title: 'Tienda', links: 'Computadores, Para jugar, Para crear, Mejora el tuyo' }, { title: 'Ayuda', links: 'Mis pedidos, Envíos y garantía, PQR, Términos, Privacidad, Créditos' }] };
  const home = [
    s('header', header),
    s('despiece', { carpeta: 'nucleo/pc', title: 'Tu computador, pieza por pieza', text: 'Lo armamos para lo que haces y te mostramos todo lo que lleva por dentro.', button: 'Ver computadores', link: '#/tienda/coleccion/equipos', button2: 'Que me recomienden uno', link2: '#/tienda/whatsapp', largo: 6, items: [
      { title: 'Abrimos la caja', text: 'Vidrio templado y ventiladores que mantienen fresco todo lo de adentro.' },
      { title: 'La tarjeta gráfica', text: 'Dibuja tus juegos y acelera tus videos. Es la pieza que más cambia el precio.' },
      { title: 'Placa, procesador y memoria', text: 'El procesador piensa, la memoria sostiene lo que tienes abierto y la placa los conecta.' },
      { title: 'Todo vuelve a su lugar', text: 'Lo armamos, lo probamos y te llega listo para conectar.' }] }),
    s('featured', { title: 'Elige por lo que vas a hacer', subtitle: 'Cinco equipos, del estudio al 4K. Todos se pueden mejorar después.', collection: 'equipos', count: 5, columns: 3, button: 'Comparar todos' }),
    s('features', { title: 'Cómo lo hacemos', items: [
      { icon: '💬', title: 'Nos cuentas', text: 'Para qué lo quieres y cuánto quieres gastar. El asistente te responde al momento.' },
      { icon: '🔧', title: 'Lo armamos', text: `Confirmamos contigo la lista de piezas, armamos y probamos. Hasta ${PREP} días hábiles.` },
      { icon: '📦', title: 'Te llega listo', text: 'Con Windows instalado, en caja reforzada y con 12 meses de garantía.' }] }),
    s('featured', { title: '¿Ya tienes computador?', subtitle: 'A veces basta con cambiar una pieza.', collection: 'mejoras', count: 4, columns: 4, button: 'Ver mejoras' }),
    s('faq', { title: 'Antes de comprar', items: [
      { q: '¿Cuánto tarda?', a: `Hasta ${PREP} días hábiles para armarlo y probarlo, más el envío a tu ciudad.` },
      { q: '¿Puedo cambiar una pieza?', a: 'Sí. Escríbenos qué quieres cambiar y te decimos el precio nuevo antes de pagar.' },
      { q: '¿Trae Windows?', a: 'Va instalado y con controladores al día, sin activar. La licencia es aparte.' },
      { q: '¿Y si falla?', a: 'Tienes 12 meses de garantía en piezas y armado. Lo revisamos y reparamos o cambiamos lo que falle.' },
      { q: '¿Cómo pago?', a: 'Por transferencia. Te enviamos los datos al confirmar el pedido.' }] }),
    s('footer', footer),
  ];
  const page = (id, title, slug, sections, seo) => ({ id, title, slug, kind: id === 'home' ? 'inicio' : 'pagina', seo, sections, published: { sections: structuredClone(sections), at: new Date().toISOString() }, versions: [] });
  const legal = (id, title, slug, text) => page(id, title, slug, [s('header', header), s('rich-text', { title, text, align: 'izquierda' }), s('footer', footer)], { title: title + ' — Núcleo', description: title });
  st.pages = [page('home', 'Inicio', '', home, { title: 'Núcleo — computadores armados a pedido', description: 'Computadores para jugar, crear y estudiar, armados y probados en Medellín, con envío a toda Colombia.' }),
    legal('envios', 'Envíos y garantía', 'envios-y-devoluciones', ENV), legal('terminos', 'Términos', 'terminos', TER), legal('privacidad', 'Privacidad', 'privacidad', PRI), legal('creditos', 'Créditos', 'creditos', CRE)];
  return st;
}
