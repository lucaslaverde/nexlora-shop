import { restockAt, restockText } from '../commerce/restock.js';
// Asistente de ventas por chat (motor local, sin proveedor de IA todavía).
// Reglas tomadas de cómo trabajan Isabella (Devier) y Ana (POP KIDS):
// · Buscar SIEMPRE en el catálogo; nunca negar un producto: si no aparece, pasa a un asesor.
// · Agotado → ofrecer un sustituto de la misma colección.
// · Vender en el chat: armar el pedido aquí mismo.
// · "¿Precio?" de un anuncio sin producto → preguntar cuál vio.
// · Pago por transferencia → tarea "💳 Validar pago y crear pedido" (el pedido se crea al validarlo).
// La base de conocimiento ES el catálogo en vivo: nunca se desactualiza.
import { money } from '../store.jsx';
import { norm, priceCart, productTier, shippingQuote, codAvailability, liveTierDiscounts, resolveLine } from '../commerce/pricing.js';
import { DEPARTAMENTOS } from '../seed2.js';
import { asesorPC } from './pc.js';
import { createTask, moveDeal, createOrder, log, addTag } from '../crm/engine.js';

const CITY_TO_DEP = {
  medellin: 'Antioquia', envigado: 'Antioquia', itagui: 'Antioquia', bello: 'Antioquia', sabaneta: 'Antioquia', rionegro: 'Antioquia',
  bogota: 'Bogotá D.C.', soacha: 'Cundinamarca', chia: 'Cundinamarca', zipaquira: 'Cundinamarca', cali: 'Valle del Cauca', palmira: 'Valle del Cauca',
  barranquilla: 'Atlántico', cartagena: 'Bolívar', 'santa marta': 'Magdalena', bucaramanga: 'Santander', pereira: 'Risaralda', manizales: 'Caldas',
  armenia: 'Quindío', cucuta: 'Norte de Santander', ibague: 'Tolima', neiva: 'Huila', pasto: 'Nariño', villavicencio: 'Meta', monteria: 'Córdoba',
  valledupar: 'Cesar', popayan: 'Cauca', tunja: 'Boyacá', sincelejo: 'Sucre', riohacha: 'La Guajira', quibdo: 'Chocó', 'san andres': 'San Andrés y Providencia', leticia: 'Amazonas',
};
const STOP = new Set('de la el los las un una unos unas y o a en con para por que me te se mi tu su es son hay tienen tiene quiero precio cuanto cuesta vale valen del al lo le como ese esa este esta favor porfa hola buenas gracias si no ya'.split(' '));

const capital = x => String(x).toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());

// Nombres con tilde, para escribir la ciudad como es.
const CIUDAD = { medellin: 'Medellín', itagui: 'Itagüí', bogota: 'Bogotá', chia: 'Chía', zipaquira: 'Zipaquirá', cucuta: 'Cúcuta', ibague: 'Ibagué', monteria: 'Montería', popayan: 'Popayán', quibdo: 'Quibdó', 'san andres': 'San Andrés' };
export function findPlace(text) {
  const t = norm(text);
  for (const [city, dep] of Object.entries(CITY_TO_DEP)) if (new RegExp(`\\b${city}\\b`).test(t)) return { city: CIUDAD[city] || city.replace(/\b\w/g, c => c.toUpperCase()), department: dep };
  for (const d of DEPARTAMENTOS) if (t.includes(norm(d))) return { city: '', department: d };
  return null;
}

export function searchProducts(state, text) {
  const words = norm(text).split(/[^a-z0-9ñ]+/).filter(w => w.length > 2 && !STOP.has(w));
  if (!words.length) return [];
  const scored = state.products.filter(p => p.status === 'activo').map(p => {
    const col = state.collections.find(c => c.id === p.collection)?.title || '';
    const hay = norm([p.title, p.description, (p.tags || []).join(' '), col, p.sku].join(' '));
    const title = norm(p.title);
    let s = 0;
    for (const w of words) { if (title.includes(w)) s += 3; else if (hay.includes(w)) s += 1; else if (w.length > 4 && hay.includes(w.slice(0, -1))) s += 1; }
    return { p, s };
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  if (!scored.length) return [];
  const top = scored[0].s;
  return scored.filter(x => x.s >= Math.max(2, top - 1)).slice(0, 3).map(x => x.p);
}

const qtyIn = text => { const m = norm(text).match(/\b(\d{1,2})\b|\b(una?|dos|tres|cuatro|cinco)\b/); if (!m) return 1; if (m[1]) return Math.max(1, +m[1]); return { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5 }[m[2]] || 1; };
const phoneIn = text => { const d = String(text).replace(/[^\d]/g, ' ').split(/\s+/).find(x => /^(57)?3\d{9}$/.test(x)); return d ? d.replace(/^57/, '') : ''; };
const addressIn = text => { const m = String(text).match(/((calle|cl|carrera|cra|kr|cr|avenida|av|diagonal|dg|transversal|tv|circular)\.?\s*[\w\s#\-–]+?\d+[\w\s#\-–]*)/i); return m ? m[1].trim().replace(/[,.]$/, '') : ''; };

export function assistantMode(st) {
  const a = st.settings.assistant || {};
  if (a.mode === 'sugerido-de-dia') { const h = new Date().getHours(); return h >= a.dayStart && h < a.dayEnd ? 'sugerido' : 'automatico'; }
  return a.mode || 'automatico';
}

// Recibe el estado mutable, la conversación y el texto del cliente. Devuelve respuestas
// [{ text, products? }] y puede crear tareas, pedidos y mover pipelines.
export function think(st, cv, text) {
  const S = st.settings; const A = S.assistant || {};
  const t = norm(text);
  const ses = (cv.session ||= { cart: [], data: {}, step: 'idle' });
  const contact = st.customers.find(c => c.id === cv.contactId);
  const out = [];
  const say = (txt, extra = {}) => out.push({ text: txt, ...extra });
  const lines = () => ses.cart.map(i => resolveLine(st, i)).filter(Boolean);
  const priceLine = p => { const tr = productTier(st, p, 1); return tr?.tier ? `${money(tr.price, S)} (antes ${money(p.price, S)})` : money(p.price, S); };

  // --- Datos del pedido en curso ---
  if (ses.step === 'datos' || ses.step === 'pago') {
    const d = ses.data;
    const ph = phoneIn(text); if (ph) d.phone = ph;
    const pl = findPlace(text); if (pl) { d.department = pl.department; if (pl.city) d.city = pl.city; }
    const ad = addressIn(text); if (ad) d.address = ad;
    // Cambió de idea o preguntó otra cosa a mitad del pedido.
    if (/\b(cancela(r|lo)?|ya no|mejor no|dejalo asi|olvidalo)\b/.test(t)) { cv.session = { cart: [], data: {}, step: 'idle', guide: ses.guide, lastProductId: ses.lastProductId }; say('Listo, no hay problema: no quedó ningún pedido. ¿Te ayudo con algo más?'); return out; }
    if (/hablar con|\basesor\b|humano/.test(t)) { cv.status = 'humano'; say(A.handoff || 'Te paso con un asesor.'); return out; }
    if (/\?/.test(text) && !ph && !ad && A.guide === 'pc') { const r = asesorPC(st, ses, text); if (r) { out.push(...r); say('Cuando quieras, seguimos con tu pedido 😊'); return out; } }
    if (!d.name) { const first = text.split(/[,\n;]/)[0].trim(); if ((ph || ad || pl) && /^[a-záéíóúñü]+(\s+[a-záéíóúñü]+){1,3}$/i.test(first) && !findPlace(first)) d.name = capital(first); }
    if (!d.name) { const m = text.match(/(?:soy|me llamo|nombre(?: es)?:?)\s+([a-záéíóúñ]+(?:\s+[a-záéíóúñ]+)?)/i) || (!ph && !ad && !pl && text.trim().split(/\s+/).length <= 4 && /^[a-záéíóúñ\s]+$/i.test(text.trim()) && [, text.trim()]); if (m) d.name = capital(m[1]); }
    if (ses.step === 'pago') {
      if (/contra|entrega|efectivo|al recibir/.test(t)) d.pay = 'contraentrega';
      else if (/transfer|bancolombia|consign|nequi|daviplata/.test(t)) d.pay = 'transferencia';
    }
    const missing = [!d.name && 'tu nombre', !d.phone && 'tu celular', !d.department && 'la ciudad', !d.address && 'la dirección (calle y número)'].filter(Boolean);
    if (missing.length) { say(`Perfecto 🙌 Solo me falta ${missing.join(', ').replace(/, ([^,]*)$/, ' y $1')}.`); ses.step = 'datos'; return out; }
    const pr = priceCart(st, lines(), { department: d.department });
    if (!d.pay) {
      ses.step = 'pago';
      say(`¡Listo, ${d.name.split(' ')[0]}! Tu pedido queda en ${money(pr.total, S)} con envío a ${d.city || d.department} (${pr.shipping ? money(pr.shipping, S) : 'gratis'}). ¿Cómo prefieres pagar? ${pr.cod.ok ? '💵 Contra entrega o 🏦 transferencia.' : `🏦 Transferencia (${pr.cod.why.toLowerCase()})`}`);
      return out;
    }
    if (d.pay === 'contraentrega' && !pr.cod.ok) { d.pay = null; say(`${pr.cod.why} ¿Te sirve por transferencia?`); ses.step = 'pago'; return out; }
    // Tienda publicada: el pedido lo crea el servidor (precio, stock y código verificados allá), con los términos aceptados.
    if (cv.server || A.simulador) {
      // El SÍ vale solo para el pedido exacto del resumen: si cambia algo, se muestra de nuevo. Y vale una sola vez.
      const huella = JSON.stringify([ses.cart, d.name, d.phone, d.department, d.city, d.address, d.pay, pr.total]);
      const si = /^(si+|acepto|confirmo|de acuerdo|si (acepto|confirmo|de acuerdo|claro)|claro que si|dale|ok|listo)( por favor| gracias)?$/.test(t.replace(/[^a-zñ ]/g, ' ').replace(/ +/g, ' ').trim());
      if (!si || ses.asked !== huella) {
        ses.asked = huella;
        say(`Resumen: ${lines().map(l => `${l.qty} × ${l.p.title}`).join(', ')}, total ${money(pr.total, S)} con envío, pago por ${d.pay === 'contraentrega' ? 'contra entrega' : 'transferencia'}, a nombre de ${d.name}, celular ${d.phone}, ${d.address}, ${d.city || d.department}.\n\n¿Confirmas el pedido y aceptas los términos y la política de datos? Responde SÍ.`);
        return out;
      }
      ses.asked = null;
      if (cv.server) {
      out.push({ text: '', order: { items: ses.cart.map(i => ({ productId: i.productId, variantId: i.variantId || null, qty: i.qty })), customer: { name: d.name, email: '', phone: d.phone, department: d.department, city: d.city || d.department, address: d.address }, pay: d.pay } });
      return out; // la sesión se limpia cuando el servidor confirma
      }
    }
    // Cerrar el pedido
    if (contact) { if (!contact.phone) contact.phone = d.phone; if (contact.name.startsWith('Visitante') || contact.name.startsWith('Usuario')) contact.name = d.name; contact.city ||= d.city; }
    const draft = { items: ses.cart.map(i => ({ ...i })), department: d.department, city: d.city, address: d.address, paymentMethod: d.pay, channel: cv.channel === 'web' ? 'Chat web' : cv.channel === 'instagram' ? 'Instagram' : 'WhatsApp', convChannel: cv.channel };
    if (d.pay === 'contraentrega') {
      const o = createOrder(st, { contactId: cv.contactId, ...draft, notes: 'Pedido armado por el asistente de chat' });
      moveDeal(st, { pipelineId: 'chat', stageId: 'esperando-pago', contactId: cv.contactId, title: `Pedido #${o.number} (contra entrega)`, value: o.total, orderId: o.id });
      say(`✅ Pedido #${o.number} creado por ${money(o.total, S)}, pago contra entrega. Antes de despachar te confirmamos por WhatsApp. ¡Gracias!`);
    } else if (A.simulador) {
      // Tienda de prueba: igual que la publicada, el pedido queda creado y a la espera del comprobante.
      const o = createOrder(st, { contactId: cv.contactId, ...draft, notes: 'Pedido armado por el asistente de chat' });
      moveDeal(st, { pipelineId: 'chat', stageId: 'esperando-pago', contactId: cv.contactId, title: `Pedido #${o.number} (transferencia)`, value: o.total, orderId: o.id });
      say(`✅ Pedido #${o.number} creado por ${money(o.total, S)}.\nPara la transferencia: ${S.checkout?.bankInfo || 'un asesor te envía los datos por aquí'}. Mándanos el comprobante por este chat y empezamos.`);
    } else {
      const deal = moveDeal(st, { pipelineId: 'chat', stageId: 'esperando-pago', contactId: cv.contactId, title: `Pedido por chat · ${lines().map(l => `${l.qty} × ${l.p.title}`).join(', ')}`, value: pr.total });
      createTask(st, { kind: 'validar-pago', title: '💳 Validar pago y crear pedido', contactId: cv.contactId, dealId: deal.id, draft, due: new Date(Date.now() + 4 * 36e5).toISOString() });
      say(`Te dejo los datos para la transferencia de ${money(pr.total, S)}: ${S.checkout?.bankInfo || 'un asesor te los envía por aquí en un momento'}. Envía el comprobante por aquí y en cuanto un asesor lo valide creamos tu pedido ✅`);
      addTag(st, cv.contactId, 'pago-por-validar');
    }
    cv.session = { cart: [], data: {}, step: 'idle' };
    return out;
  }

  // --- Intenciones ---
  // Asesor de computadores (uso, presupuesto, piezas, comparar). null = sigue el flujo general.
  if (A.guide === 'pc' && !ses.pick) {
    if (ses.offer && /^(si|sii+|dale|claro|de una|listo|hagale|hagamosle|por favor)\b/.test(t) && t.split(' ').length <= 4) { ses.offer = false; ses.pick = ses.lastProductId; }
    else if (/^(si+|dale|claro|listo|ok|bueno|gracias|muchas gracias|perfecto)[.! ]*$/.test(t)) { ses.offer = false; say('¡Con gusto! Si quieres ver otro equipo o tienes una duda, escríbeme por aquí.'); return out; }
    else {
      ses.offer = false;
      const r = asesorPC(st, ses, text);
      if (r) { ses.offer = r.some(x => /te lo separ/i.test(x.text)); return r; }
    }
  }
  const pick = ses.pick && st.products.find(p => p.id === ses.pick); ses.pick = null;
  const products = pick ? [pick] : searchProducts(st, text);
  const isGreeting = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal)\b/.test(t) && t.split(' ').length <= 4 && !products.length;
  const adQuestion = /^¿?(precio|cual es el precio|info|informacion|opciones de envio|me interesa|disponible|mas informacion)\??$/.test(t.replace(/[¿?!.]/g, '').trim());
  const wantsShipping = /envi|domicilio|llega|despach|flete/.test(t);
  const wantsPromo = /promo|descuento|oferta|codigo|cupon|rebaja|black/.test(t);
  const wantsPay = /pago|pagar|contra ?entrega|transfer|nequi|tarjeta|addi|cuotas/.test(t);
  const wantsBuy = /quiero|comprar|pedir|pedido|me lo llevo|lo llevo|lo quiero|separa|encarg/.test(t) || !!pick;
  const wantsHuman = /asesor|humano|persona|hablar con/.test(t);

  // --- Quejas, garantías, retracto, devoluciones y datos personales ---
  // Nunca negar un derecho ni discutir: reconocer, explicar el camino legal y dejar constancia (PQR).
  const wa = String(S.checkout?.whatsapp || '').replace(/\D/g, '');
  const waLink = wa && wa !== '573000000000' ? [['Escribir por WhatsApp', `https://wa.me/${wa}`]] : [];
  const angry = /queja|quejar|reclam|demand|abogad|denunci|superintendencia|\bsic\b|estafa|robo|me robaron|indignad|pesim|horrible|nunca lleg|no ha llegado|no me ha llegado|no lleg/.test(t);
  const wantsWarranty = /garant|defect|dañad|danad|roto|rota|partid|se rompio|se despeg|llego mal|mal estado|no funciona/.test(t);
  const wantsReturn = /retract|devolv|devoluc|reembols|me arrepent|cancelar (el|mi) pedido|cancelar pedido|plata de vuelta|dinero de vuelta|reversi|contracargo/.test(t);
  const wantsData = /mis datos|datos personales|borr(a|e)n? mis|eliminar mis|habeas|no me (escriban|manden|envien)|dejar de recibir|darme de baja/.test(t);
  if (angry || wantsWarranty || wantsReturn || wantsData) {
    if (contact) addTag(st, cv.contactId, 'reclamo');
    log(st, 'chat_recibido', cv.contactId, { canal: cv.channel, texto: text, tema: wantsData ? 'datos' : wantsReturn ? 'retracto' : wantsWarranty ? 'garantia' : 'queja' });
    const tipo = wantsData ? 'datos' : wantsReturn ? (/reversi|contracargo/.test(t) ? 'reversion' : 'retracto') : wantsWarranty ? 'garantia' : 'reclamo';
    const intro = wantsData ? 'Claro que sí. Tus datos son tuyos y puedes pedir que los corrijamos o los borremos cuando quieras.'
      : 'Lamento mucho lo que pasó 🙏 Queremos solucionarlo y tienes todo el derecho a reclamar.';
    const how = {
      datos: 'Radica una solicitud de «Mis datos personales» y te respondemos en máximo 10 días hábiles. Si solo quieres dejar de recibir ofertas, dilo en el mensaje y te sacamos de inmediato.',
      retracto: 'Tienes 5 días hábiles desde que recibiste el pedido para retractarte (no aplica a piezas hechas a tu medida). Devuelves la pieza sin uso y te devolvemos todo el dinero en máximo 15 días calendario.',
      reversion: 'Si pagaste en línea y hubo fraude, no recibiste o no es lo que pediste, puedes pedir la reversión del pago dentro de los 5 días hábiles siguientes: radícala aquí y avisa también a tu banco.',
      garantia: 'Tu pieza tiene garantía: podemos repararla, cambiarla o, si el defecto se repite, devolverte el dinero. Mándanos una foto del problema; si aplica, nosotros pagamos los envíos.',
      reclamo: 'Para que quede constancia, radica tu reclamo: recibes un número de radicado con fecha y hora y te respondemos en máximo 15 días hábiles (normalmente mucho antes).',
    }[tipo];
    say(`${intro}\n\n${how}${waLink.length ? '\n\nSi prefieres, también te atendemos por WhatsApp.' : ''}`,
      { links: [['Radicar ' + (tipo === 'datos' ? 'solicitud de datos' : tipo === 'garantia' ? 'garantía' : tipo === 'retracto' ? 'retracto' : tipo === 'reversion' ? 'reversión del pago' : 'reclamo'), `#/tienda/pqr?tipo=${tipo}`], ...waLink] });
    if (/demand|abogad|sic\b|superintendencia|denunci/.test(t)) say('Entendemos. Antes de cualquier proceso, el primer paso legal es la reclamación directa con nosotros (PQR): te respondemos por escrito y, si no quedas conforme, puedes acudir a la Superintendencia de Industria y Comercio (www.sic.gov.co).');
    return out;
  }
  const wantsPolicy = /terminos|condiciones|politica|privacidad|cuanto dura la garantia|devoluciones/.test(t);
  if (wantsPolicy) {
    say('Aquí están nuestras políticas: envíos, retracto (5 días hábiles), garantía de 6 meses y cómo tratamos tus datos.', { links: [['Envíos y devoluciones', '#/tienda/p/envios-y-devoluciones'], ['Términos', '#/tienda/p/terminos'], ['Privacidad', '#/tienda/p/privacidad']] });
    return out;
  }

  if (wantsHuman) { cv.status = 'humano'; say(A.handoff || 'Te paso con un asesor.'); log(st, 'chat_recibido', cv.contactId, { canal: cv.channel, texto: text, pide: 'asesor' }); return out; }
  if (adQuestion && !ses.lastProductId) {
    addTag(st, cv.contactId, 'anuncio-sin-producto');
    say('¡Hola! 😊 Con gusto te paso el precio. ¿Cuál producto viste en el anuncio? Si quieres, mándame una captura o el nombre.');
    return out;
  }
  if (isGreeting && !wantsBuy) { say(A.greeting || '¡Hola! ¿En qué te ayudo?'); return out; }

  if (wantsShipping) {
    const pl = findPlace(text) || (ses.data.department && { department: ses.data.department, city: ses.data.city });
    if (!pl) { say('¿A qué ciudad o municipio te lo enviamos? Así te digo el valor exacto.'); ses.asked = 'envio'; return out; }
    ses.data.department = pl.department; if (pl.city) ses.data.city = pl.city;
    const q = shippingQuote(st, pl.department, 0);
    say(`El envío a ${pl.city || pl.department} cuesta ${money(q.base, S)} y llega en ${q.days}${Number(S.shipping?.prepDays) > 0 ? ` después de despacharlo (es por encargo: tenerlo tarda hasta ${S.shipping.prepDays} días hábiles)` : ''}.${S.shipping?.freeFrom ? ` Es gratis desde ${money(S.shipping.freeFrom, S)}.` : ''}${codAvailability(st, pl.department, 0).ok ? ' Allí puedes pagar contra entrega.' : ''}`);
    if (!wantsBuy && !products.length) return out;
  }
  if (ses.asked === 'envio' && findPlace(text)) { ses.asked = null; return think(st, cv, 'envio a ' + text); }

  if (wantsPromo) {
    const tiers = liveTierDiscounts(st);
    const parts = tiers.map(d => `🔥 ${d.title}: ${d.tiers.map(x => `${x.qty}${x === d.tiers[d.tiers.length - 1] ? '+' : ''} = ${x.pct}%`).join(' · ')} (hasta el ${new Date(d.endsAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}).`);
    if (S.shipping?.freeFrom) parts.push(`🚚 Envío gratis desde ${money(S.shipping.freeFrom, S)}.`);
    if ((st.games || []).some(g => g.active)) parts.push('🎁 En la tienda web puedes ganar un código extra en el juego de bienvenida.');
    say(parts.length ? parts.join('\n') : 'Ahora mismo no tenemos promociones activas, pero te ayudo a elegir 😊');
    if (!products.length && !wantsBuy) return out;
  }
  if (wantsPay && !wantsBuy) {
    const cod = codAvailability(st, ses.data.department, 0);
    say(`Puedes pagar por transferencia${S.cod?.enabled ? `, o contra entrega${S.cod.maxTotal ? ` en pedidos hasta ${money(S.cod.maxTotal, S)}` : ''}${cod.ok ? '' : ` (${cod.why.toLowerCase()})`}` : ''}. Tarjeta y PSE muy pronto.`);
    if (!products.length) return out;
  }

  if (products.length) {
    const p = products[0];
    ses.lastProductId = p.id;
    if (wantsBuy) {
      if (p.stock <= 0) {
        const sub = st.products.find(x => x.collection === p.collection && x.id !== p.id && x.stock > 0 && x.status === 'activo');
        const back = restockAt(st, p.id);
        say(`${p.title} se nos agotó 😔${back ? ` Vuelve ${restockText(back)}.` : ''}${sub ? ` Te puede encantar ${sub.title} a ${priceLine(sub)}. ¿Te lo separo?` : ' Te aviso apenas vuelva.'}`, { products: sub ? [sub.id] : [] });
        if (sub) ses.lastProductId = sub.id;
        return out;
      }
      const q = qtyIn(text);
      const ex = ses.cart.find(i => i.productId === p.id);
      const fv = (p.variants || []).find(x => x.stock > 0);
      if (ex) ex.qty += q; else ses.cart.push({ productId: p.id, variantId: fv?.id, qty: q });
      const pr = priceCart(st, lines(), {});
      const tier = pr.tierInfo.find(x => x.tier);
      say(`Agregué ${q} × ${p.title} ✅ Llevas ${money(pr.subtotal - pr.discount, S)}${tier ? ` con ${tier.tier.pct}% de descuento` : ''}.${tier?.next ? ` Si llevas ${tier.missing} más, pagas ${tier.next.pct}% menos en todos.` : ''}\nPara despacharlo necesito tu nombre, celular, ciudad y dirección.`);
      ses.step = 'datos';
      if (ses.data.department || ses.data.city) { /* ya los tenía */ }
      moveDeal(st, { pipelineId: 'chat', stageId: 'nuevo', contactId: cv.contactId, title: `Interesado en ${p.title}` });
      return out;
    }
    const list = products.map(x => `• ${x.title}: ${priceLine(x)}${x.stock <= 0 ? ' — agotado' + (restockAt(st, x.id) ? `, vuelve ${restockText(restockAt(st, x.id))}` : '') : x.stock < 10 && st.theme?.lowStock !== false ? ` — ¡quedan ${x.stock}!` : ''}`).join('\n');
    say(`${products.length > 1 ? 'Esto es lo que tenemos:' : 'Sí lo tenemos 😊'}\n${list}\n¿Te lo separo? Dime cuántos.`, { products: products.map(x => x.id) });
    return out;
  }
  if (wantsBuy && ses.lastProductId) { ses.pick = ses.lastProductId; return think(st, cv, `quiero ${qtyIn(text)}`); }

  // No entendí o no lo encuentro: nunca negar el producto, pasar a un asesor.
  if (!wantsShipping && !wantsPromo && !wantsPay) {
    cv.status = 'humano';
    addTag(st, cv.contactId, 'necesita-asesor');
    say(`No lo encuentro en el catálogo ahora mismo, pero no te quiero dar una respuesta equivocada. ${A.handoff || 'Te paso con un asesor.'}`);
  }
  return out;
}
