// Funciones de IA del panel. Cada una arma el contexto justo, pide una salida estructurada
// cuando el resultado se usa en la app, y valida lo que vuelve antes de tocar la tienda.
import { ask, obj, str } from './claude.js';
import { SECTIONS } from '../sections/registry.jsx';
import { FIELDS } from '../crm/segments.js';
import { liveTierDiscounts, productTier, orderProfit } from '../commerce/pricing.js';
import { uid } from '../seed.js';

const money = n => '$' + Math.round(n || 0).toLocaleString('es-CO');
const BRAND = st => `Tienda: ${st.settings.storeName}. Moneda: ${st.settings.currency}. País: Colombia. Escribe en español de Colombia, tono cercano y profesional, sin exagerar ni inventar datos.`;

// ---------- 1. Crear secciones o una página completa ----------
const USABLE = Object.entries(SECTIONS).filter(([k, d]) => !d.hidden && !['custom-code'].includes(k));
function sectionDocs() {
  return USABLE.map(([k, d]) => `- ${k} (${d.name}): ` + d.fields.map(f => f.type === 'items' ? `${f.key}: lista de {${f.sub.map(s => s.key).join(', ')}}` : `${f.key} (${f.type}${f.options ? ': ' + f.options.join('|') : ''})`).join('; ')).join('\n');
}
export async function generateSections(st, brief, { wholePage = false } = {}) {
  const images = [...new Set(st.products.map(p => p.image).concat((st.files || []).map(f => f.url)))].slice(0, 12);
  const products = st.products.filter(p => p.status === 'activo').map(p => `${p.title} (${money(p.price)}, colección ${p.collection})`).join('; ');
  const schema = obj({
    sections: { type: 'array', items: obj({ type: { type: 'string', enum: USABLE.map(([k]) => k) }, settings_json: str('Objeto JSON con los ajustes de la sección, usando SOLO las claves documentadas') }) },
    seo_title: str(), seo_description: str(),
  });
  const out = await ask({
    system: `Eres el diseñador de páginas de Nexlora Shop. ${BRAND(st)}\nSecciones disponibles y sus ajustes:\n${sectionDocs()}\nReglas: usa solo esas secciones y claves; textos breves y concretos; los enlaces internos son '#/tienda', '#/tienda/coleccion/<id>', '#/tienda/producto/<slug>' o '#/tienda/p/<slug>'; para imágenes usa SOLO estas URLs: ${images.join(' , ')}. No inventes premios, cifras ni testimonios con nombres reales: si pones testimonios, que sean genéricos y marcados como ejemplo para reemplazar.`,
    prompt: `${wholePage ? 'Arma una página completa (con encabezado y pie de página)' : 'Crea entre 1 y 3 secciones'} para esto: «${brief}».\nProductos de la tienda: ${products}.\nColecciones: ${st.collections.map(c => c.id + ' = ' + c.title).join(', ')}.`,
    schema, maxTokens: 8000, effort: 'medium',
  });
  const sections = (out.sections || []).map(s => {
    const def = SECTIONS[s.type]; if (!def) return null;
    let given = {}; try { given = JSON.parse(s.settings_json || '{}'); } catch { /* usa los valores por defecto */ }
    const settings = structuredClone(def.defaults);
    for (const k of Object.keys(def.defaults)) if (given[k] !== undefined && given[k] !== null && typeof given[k] === typeof def.defaults[k]) settings[k] = given[k];
    for (const f of def.fields) if (f.type === 'image' && settings[f.key] && !images.includes(settings[f.key]) && !String(settings[f.key]).startsWith('https://images.unsplash.com/')) settings[f.key] = def.defaults[f.key];
    return { id: uid('s'), type: s.type, hidden: false, settings };
  }).filter(Boolean);
  return { sections, seo: { title: out.seo_title, description: out.seo_description } };
}

// ---------- 2. Descripción y SEO de un producto ----------
export async function writeProduct(st, p, extra = '') {
  return ask({
    system: `Eres redactor de e-commerce. ${BRAND(st)} Describe solo lo que se sabe del producto; si falta un dato, no lo inventes.`,
    prompt: `Producto: ${p.title}\nPrecio: ${money(p.price)}\nColección: ${st.collections.find(c => c.id === p.collection)?.title || ''}\nNotas del dueño: ${p.description || '(sin descripción)'} ${extra}\nEscribe: una descripción para la ficha (2 párrafos cortos y una lista de 3 puntos clave con «• »), un título SEO de máximo 60 caracteres, una meta descripción de 140-160 caracteres y 3 a 5 etiquetas.`,
    schema: obj({ description: str(), seo_title: str(), seo_description: str(), tags: { type: 'array', items: str() } }),
    maxTokens: 2000, effort: 'low',
  });
}

// ---------- 3. Segmento escrito en lenguaje normal ----------
export async function segmentFromText(st, text) {
  const docs = Object.entries(FIELDS).map(([k, f]) => `${k} (${f.label}; operadores: ${f.ops.join(', ')}; valor ${f.type === 'bool' ? 'true/false' : f.type === 'product' ? 'id del producto' : f.type})`).join('\n');
  const out = await ask({
    system: `Conviertes una descripción de un grupo de clientes en reglas de segmento. Campos disponibles:\n${docs}\nProductos (id = nombre): ${st.products.map(p => p.id + ' = ' + p.title).join('; ')}.\nEtiquetas usadas: ${[...new Set(st.customers.flatMap(c => c.tags))].join(', ')}.\nUsa solo esos campos y operadores. El valor siempre va como texto.`,
    prompt: text,
    schema: obj({ name: str('Nombre corto del segmento'), match: { type: 'string', enum: ['todas', 'alguna'] }, rules: { type: 'array', items: obj({ field: { type: 'string', enum: Object.keys(FIELDS) }, op: str(), value: str() }) } }),
    maxTokens: 1500, effort: 'low',
  });
  const rules = (out.rules || []).filter(r => FIELDS[r.field]?.ops.includes(r.op)).map(r => ({ ...r, value: FIELDS[r.field].type === 'bool' ? r.value === 'true' : FIELDS[r.field].type === 'number' ? Number(r.value) || 0 : r.value }));
  return { name: out.name || text.slice(0, 40), match: out.match === 'alguna' ? 'alguna' : 'todas', rules };
}

// ---------- 4. Preguntas sobre los datos de la tienda ----------
function dataSummary(st) {
  const paid = st.orders.filter(o => o.payment === 'pagado');
  const by = (arr, key, val = o => o.total) => arr.reduce((m, o) => { const k = key(o) || 'sin dato'; m[k] = (m[k] || 0) + val(o); return m; }, {});
  return {
    fecha_hoy: new Date().toISOString().slice(0, 10),
    reglas: 'ventas reales = pedidos pagados; las demás están pendientes',
    pedidos: st.orders.map(o => ({ numero: o.number, fecha: o.createdAt.slice(0, 10), total: o.total, pagado: o.payment === 'pagado', canal: o.channel, departamento: o.department, pago: o.paymentMethod, contraentrega: o.codStatus, campaña_anuncio: o.utm?.campaign || null, fuente_anuncio: o.utm?.source || null, ganancia_estimada: orderProfit(st, o).profit, productos: o.items.map(i => `${i.qty}x ${i.title}`).join(', ') })),
    ventas_reales_por_canal: by(paid, o => o.channel),
    ventas_reales_por_departamento: by(paid, o => o.department),
    productos: st.products.map(p => ({ nombre: p.title, precio: p.price, costo: p.cost, stock: p.stock, estado: p.status })),
    gasto_anuncios: st.adSpend,
    juegos: st.games.map(g => ({ nombre: g.name, activo: g.active, ...g.stats })),
    contactos: st.customers.length,
    leads_sin_compra: st.customers.filter(c => !st.orders.some(o => o.customerId === c.id)).length,
    conversaciones_abiertas: (st.conversations || []).filter(c => c.status !== 'cerrada').length,
    tareas_pendientes: (st.tasks || []).filter(t => !t.done).length,
  };
}
export async function askData(st, question) {
  return ask({
    system: `Eres el analista de datos de ${st.settings.storeName}. Responde solo con los datos que te paso (en JSON). Si algo no está en los datos, dilo. Da cifras exactas en pesos colombianos, explica en 3 a 6 frases y termina con una acción concreta recomendada. Sin tablas largas ni markdown pesado. Si mezclas fuentes (tienda y anuncios), dilo.`,
    prompt: `Datos:\n${JSON.stringify(dataSummary(st))}\n\nPregunta: ${question}`,
    maxTokens: 3000, effort: 'medium',
  });
}

// ---------- 5. Respuesta sugerida para un chat ----------
export async function replyChat(st, cv) {
  const A = st.settings.assistant;
  const catalog = st.products.filter(p => p.status === 'activo').map(p => { const t = productTier(st, p, 1); return `${p.title}: ${money(p.price)}${t?.tier ? ` (con preventa ${money(t.price)})` : ''}, stock ${p.stock}`; }).join('\n');
  const sh = st.settings.shipping;
  const ship = sh ? sh.zones.map(z => `${z.name} (${z.departments.join(', ')}): ${money(z.price)}, ${z.days}`).join('\n') + `\nResto del país: ${money(sh.restPrice)}. Gratis desde ${money(sh.freeFrom)}.` : '';
  const promos = liveTierDiscounts(st).map(d => `${d.title}: ${d.tiers.map(t => `${t.qty}+ = ${t.pct}%`).join(', ')} hasta ${d.endsAt.slice(0, 10)}`).join('\n') || 'Ninguna';
  const c = st.customers.find(x => x.id === cv.contactId);
  const history = cv.messages.filter(m => ['cliente', 'asistente', 'asesor', 'tienda'].includes(m.from)).slice(-14).map(m => `${m.from === 'cliente' ? 'Cliente' : 'Tienda'}: ${m.text}`).join('\n');
  return ask({
    system: `Eres ${A.name}, asesora de ventas de ${st.settings.storeName} por chat (${cv.channel}). ${BRAND(st)}\nReglas:\n${A.rules.map(r => '- ' + r).join('\n')}\n- Respuestas cortas (máximo 3 frases), como en WhatsApp.\nCatálogo en vivo:\n${catalog}\nEnvíos:\n${ship}\nPromociones vigentes:\n${promos}\nPagos: transferencia${st.settings.cod?.enabled ? `, contra entrega hasta ${money(st.settings.cod.maxTotal)} (no en: ${st.settings.cod.blockedDepartments.join(', ')})` : ''}.`,
    prompt: `Cliente: ${c?.name || 'sin nombre'}${c?.city ? ', ' + c.city : ''}.\nConversación:\n${history}\n\nEscribe la siguiente respuesta de la tienda (solo el texto del mensaje).`,
    maxTokens: 800, effort: 'low',
  });
}
