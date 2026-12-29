// Ámbar Perfumería lista para vender (servidor): el mismo diseño y catálogo de la tienda de prueba,
// pero sin clientes, pedidos, contactos ni textos de ejemplo, y con páginas legales de Colombia.
// Lo que solo sabe el dueño (WhatsApp, banco, datos legales) queda vacío: la tienda oculta esas líneas.
import { uid } from '../seed.js';
import { perfumesState } from './perfumes.js';

const HOY = '28 de diciembre de 2026';
export const PREP_DAYS = 5; // por encargo: hasta 5 días hábiles para tener el perfume antes de despachar

const ENV = `Última actualización: ${HOY}.

1. Por encargo. Pedimos tu perfume al distribuidor cuando haces tu pedido: normalmente tarda de 2 a 5 días hábiles en llegarnos y después lo despachamos. La fecha estimada aparece en cada producto y en el checkout, antes de confirmar. Si no acordamos otra cosa, entregamos en máximo 30 días calendario.

2. Costo del envío. Depende del departamento y lo ves exacto en el checkout antes de confirmar. Es gratis en compras desde $180.000, excepto en zonas remotas (San Andrés y Providencia, Amazonas, Vaupés, Guainía, Vichada y Guaviare). En Medellín también puedes recoger sin costo.

3. Transportadoras. Interrapidísimo, Coordinadora o Servientrega, según tu ciudad. Te enviamos el número de guía y puedes seguir tu pedido en «Mis pedidos».

4. Si un perfume no está disponible. Te avisamos de inmediato y te devolvemos el 100 % de lo pagado, o te ofrecemos otro si lo prefieres.

5. Derecho de retracto (Ley 1480 de 2011, art. 47, modificado por la Ley 2439 de 2024). Tienes 5 días hábiles desde que recibes el producto para retractarte, sin dar explicaciones. Pídelo en «Peticiones, quejas y reclamos» (tipo «Retracto») o escríbenos. Devuelves el perfume sin usar, con su caja y su sello intactos; el envío de la devolución corre por tu cuenta. Te devolvemos todo lo pagado en máximo 15 días calendario desde que ejerces el derecho.

6. Garantía legal (Ley 1480, arts. 7 a 17). Si el perfume llega roto, con fuga, con el atomizador dañado o no es el que compraste, cuéntanos con una foto: lo cambiamos y, si no se puede, te devolvemos el dinero. Respondemos en máximo 15 días hábiles y, si la garantía aplica, nosotros pagamos los envíos. El gusto personal por un aroma no es un defecto, pero sí puedes usar el retracto si no lo has abierto.

7. Reversión del pago (Ley 1480, art. 51). Si pagaste en línea con tarjeta, PSE u otro medio electrónico y hubo fraude, no hiciste esa compra, no recibiste el producto, o lo que recibiste no es lo que pediste o está defectuoso, puedes pedir la reversión dentro de los 5 días hábiles siguientes. Avísanos en «Peticiones, quejas y reclamos» (tipo «Reversión del pago»), avisa también a tu banco y devuelve el producto si lo recibiste.

8. Peticiones, quejas y reclamos. Radícalos en la página «PQR» de la tienda: recibes un número de radicado con fecha y hora, y te respondemos en máximo 15 días hábiles. Si no quedas conforme, puedes acudir a la Superintendencia de Industria y Comercio (www.sic.gov.co).

Contacto: {{responsable}}.`;

const TER = `Términos y condiciones de compra · Última actualización: ${HOY}.

1. Quiénes somos. Ámbar Perfumería es una tienda de reventa de perfumes en Medellín, Colombia. No somos distribuidores oficiales de las casas: las marcas y las fotos de los frascos pertenecen a cada una.
Responsable y dirección de notificaciones: {{responsable}}.

2. Aceptación. Para comprar marcas la casilla en la que aceptas estos términos y la política de datos. Guardamos la fecha y hora de esa aceptación junto con tu pedido.

3. Productos. Vendemos perfumes originales y sellados, por encargo. No vendemos réplicas ni «inspirados». El diseño de la caja o del frasco puede cambiar cuando la casa lo actualiza. La duración de un aroma varía según la piel.

4. Precios. Están en pesos colombianos y son precios finales: incluyen todos los impuestos que apliquen. El envío se muestra aparte en el checkout, antes de confirmar. Si un precio aparece publicado con un error evidente, te avisamos antes de despachar y puedes cancelar sin ningún costo.

5. Pedido y constancia. Antes de confirmar ves el resumen: productos, cantidades, precio total, envío, medio de pago y fecha estimada de entrega. Al confirmar recibes el número de pedido y un enlace para seguirlo.

6. Medios de pago. Contra entrega en las ciudades habilitadas y hasta el monto que indica el checkout, transferencia bancaria y, cuando esté activo, pago en línea. Si pagas por transferencia, encargamos tu perfume cuando confirmamos el pago.

7. Entregas, retracto, garantía y reversión del pago. Están en la página «Envíos y devoluciones», que hace parte de estos términos.

8. Uso. Producto de uso externo e inflamable: mantenlo lejos del fuego, del calor y de los niños. Si tienes piel sensible, pruébalo primero en una zona pequeña.

9. Menores de edad. Las compras deben hacerlas mayores de 18 años o menores con autorización de sus padres o acudientes.

10. Peticiones, quejas y reclamos. Radícalos en la página «PQR»: recibes un radicado con fecha y hora y te respondemos en máximo 15 días hábiles.

11. Ley aplicable. Estos términos se rigen por las leyes de Colombia, en especial el Estatuto del Consumidor (Ley 1480 de 2011, con la reforma de la Ley 2439 de 2024). La autoridad de protección al consumidor es la Superintendencia de Industria y Comercio (www.sic.gov.co).`;

const PRI = `Política de tratamiento de datos personales · Ley 1581 de 2012 y Decreto 1074 de 2015 · Vigente desde el ${HOY}.

1. Responsable del tratamiento: {{responsable}}.

2. Qué datos recogemos: nombre, celular, correo, documento y cumpleaños (si los das), dirección y ciudad de entrega, tus gustos en el test de aromas, lo que nos cuentes en formularios y solicitudes, y el historial de tus pedidos. No pedimos datos sensibles ni datos de menores de edad.

3. Para qué los usamos: (a) procesar, cobrar y entregar tus pedidos; (b) enviarte la confirmación, la guía y el estado de tu compra; (c) responder garantías y PQR; (d) cumplir obligaciones legales y contables; y (e) solo si lo autorizas en una casilla aparte, enviarte ofertas y recomendaciones por WhatsApp o correo, únicamente en el horario permitido por la Ley 2300 de 2023 (lunes a viernes de 7:00 a. m. a 7:00 p. m. y sábados de 8:00 a. m. a 3:00 p. m.). Puedes dejar de recibirlas cuando quieras.

4. Tus derechos (Ley 1581, art. 8): conocer, actualizar y rectificar tus datos; pedir prueba de la autorización que nos diste; saber cómo los usamos; revocar la autorización o pedir que los borremos cuando no exista un deber legal de conservarlos; acceder a ellos gratis; y presentar quejas ante la Superintendencia de Industria y Comercio.

5. Cómo ejercerlos: radica una solicitud de tipo «Mis datos personales» en la página «PQR» de la tienda.
También puedes escribirnos a {{correo}}.
Las consultas las respondemos en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles (la ley permite prorrogarlos 5 y 8 días hábiles más, avisándote el motivo). Las solicitudes las atiende directamente el responsable de la tienda.

6. Con quién los compartimos: con la transportadora, para entregarte; y con los proveedores tecnológicos que alojan la tienda y envían mensajes, que actúan como encargados: Supabase (base de datos, con servidores en Estados Unidos), Brevo (correos de tu pedido) y, solo si aceptas las cookies de medición, Meta y Google. Al aceptar esta política autorizas esa transmisión internacional a proveedores con niveles adecuados de protección. No vendemos tus datos.

7. Cookies: usamos almacenamiento propio del navegador para tu carrito y tus pedidos. Las cookies de Meta y Google solo se activan si las aceptas en el aviso de cookies.

8. Seguridad: la tienda funciona con conexión cifrada (HTTPS), solo el responsable accede al panel con su usuario y contraseña, y las reglas de la base de datos impiden que otras personas lean tus datos.

9. Conservación: guardamos tus datos mientras tengamos relación comercial contigo y el tiempo que exijan las normas contables y tributarias. Si cambiamos esta política de forma importante, te avisaremos antes.`;

export function ambarReal(base) {
  const st = perfumesState(base);
  const S = st.settings; const zero = { views: 0, plays: 0, leads: 0, wins: 0, redeemed: 0, revenue: 0 };
  st._demoProfiles = true; // nunca inventar cédulas ni cumpleaños en una tienda real
  for (const k of ['orders', 'customers', 'conversations', 'deals', 'tasks', 'events', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend', 'suppliers', 'purchaseOrders', 'formSubmissions', 'community', 'blog']) st[k] = [];
  st.abStats = {}; st.views = {};
  st.theme = { ...st.theme, lowStock: false }; // se vende por encargo: «¡Quedan 3!» no sería verdad

  // Contacto real: lo llena el dueño.
  S.email = '';
  S.checkout = { ...S.checkout, whatsapp: '', bankInfo: '', trustText: 'Perfumes originales y sellados · 5 días hábiles de retracto' };
  S.policies = { devoluciones: '', privacidad: '', envios: '', terminos: '' }; // mandan las páginas de abajo
  S.billing = { regime: 'no_iva', prefix: 'AMB' };
  // Tarifas ESTIMADAS de un paquete de hasta 1 kg desde Medellín (las mismas de Nexlora 3D). Al cliente: tarifa + $2.000.
  const Z = (id, name, departments, carrier, carrierCost, days) => ({ id, name, departments, carrier, carrierCost, price: carrierCost + 2000, days });
  S.shipping = { mode: 'departamento', freeFrom: 180000, cutoffHour: 14, handling: 2000, prepDays: PREP_DAYS,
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
    pickup: { enabled: true, name: 'Recoger en Medellín (lo coordinamos contigo)' } };

  // La tarjeta de sellos aún no reconoce al cliente en la tienda publicada: apagada para no prometer premios.
  st.apps = { ...st.apps, sellos: { ...st.apps.sellos, installed: false } };
  st.games = st.games.filter(g => g.type === 'ruleta').map(g => ({ ...g, stats: { ...zero }, texts: { ...g.texts, subtitle: 'Déjanos tus datos y gira: tu código sale aquí mismo' } }));
  st.forms = st.forms.filter(f => f.id === 'fm-bienvenida').map(f => ({ ...f, stats: { views: 0, submits: 0, closes: 0 } }));
  const TPL = {
    bienvenida_primera_compra: 'Hola {{nombre}} 🌸 Gracias por escribirnos. Tu primera compra tiene 10 % con el código {{codigo}}. Válido 7 días.',
    pedir_resena: '{{nombre}}, ¿cómo te fue con tu perfume? Cuéntanos en 1 minuto: nos ayuda mucho.',
    recompra_30_dias: '{{nombre}}, ¿listo para tu próximo aroma? Tienes {{codigo}} en todo el catálogo.',
  };
  st.templates = st.templates.map(({ image, ...t }) => ({ ...t, body: TPL[t.name] || t.body }));
  st.workflows = st.workflows.map(w => ({ ...w, stats: { enrolled: 0, sent: 0, completed: 0 }, steps: w.steps.map(x => (/café/i.test(x.subject || '') ? { ...x, subject: '¿Ya elegiste tu perfume?' } : x)) }));

  const footer = { text: 'Ámbar Perfumería · Medellín, Colombia · Perfumes originales de reventa. Las marcas y fotos de los frascos pertenecen a cada casa.',
    columns: [{ title: 'Perfumes', links: 'Árabes, Para ella, Para él, Unisex, Nicho' }, { title: 'Ayuda', links: 'Mis pedidos, Envíos y devoluciones, PQR, Términos, Privacidad, Contacto' }] };
  const fix = x => {
    const s = x.settings;
    if (x.type === 'footer') x.settings = structuredClone(footer);
    if (x.type === 'slideshow') for (const i of s.items) if (/grandes tiendas/.test(i.text)) i.text = 'Las casas de siempre, sellados y por encargo.';
    if (x.type === 'split-banners') for (const i of s.items) if (/Navidad/.test(i.title)) i.title = 'Para regalar';
    if (x.type === 'features') s.items = s.items.map(i => (/sellos/i.test(i.title) ? { icon: '🚚', title: 'A toda Colombia', text: 'Envío gratis desde $180.000 (no aplica en zonas remotas) y pago contra entrega donde esté disponible.' } : i));
    if (x.type === 'faq') s.items = s.items.filter(i => !/sellos/i.test(i.q)).map(i => (/cambiarlo/.test(i.q) ? { ...i, a: 'Si no lo has abierto y conserva su sello, tienes 5 días hábiles de retracto desde que lo recibes. Si llega roto o no es el que pediste, respondemos por la garantía.' } : i));
    return x;
  };
  const page = (id, title, slug, sections, seo) => ({ id, title, slug, kind: 'pagina', seo, sections, published: { sections: structuredClone(sections), at: new Date().toISOString() }, versions: [] });
  const keep = st.pages.filter(p => ['home', 'aroma'].includes(p.id)).map(p => { const sections = p.sections.map(fix); return { ...p, sections, published: { sections: structuredClone(sections), at: new Date().toISOString() } }; });
  for (const p of keep) p.seo = { ...p.seo, description: p.seo.description.replace('sellados o en decant', 'sellados y por encargo') };
  const sec = (type, settings) => ({ id: uid('s'), type, hidden: false, settings: structuredClone(settings) });
  const header = keep[0].sections.find(x => x.type === 'header').settings;
  const legal = (id, title, slug, text, description) => page(id, title, slug, [sec('header', header), sec('rich-text', { title, text, align: 'izquierda' }), sec('footer', footer)], { title: title + ' — Ámbar Perfumería', description });
  st.pages = [...keep,
    legal('envios', 'Envíos y devoluciones', 'envios-y-devoluciones', ENV, 'Tiempos, tarifas, retracto y garantía.'),
    legal('terminos', 'Términos y condiciones', 'terminos', TER, 'Condiciones de compra en Ámbar Perfumería.'),
    legal('privacidad', 'Privacidad y datos personales', 'privacidad', PRI, 'Tratamiento de datos personales (Ley 1581).')];
  return st;
}
