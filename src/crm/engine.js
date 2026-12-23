// Motor del CRM: todo lo que pasa en la tienda se registra como EVENTO de un contacto.
// Los eventos mueven pipelines, disparan automatizaciones y alimentan la medición.
// Todas las funciones reciben `st` (la copia mutable que entrega `mutate`) y la modifican.
import { newToken } from '../commerce/tracking.js';
import { uid } from '../seed.js';
import { priceCart, orderRisk, norm, resolveLine } from '../commerce/pricing.js';
import { rfmMap } from './fields.js';
import { marketingWindow, nextMarketingTime } from '../commerce/calendar.js';

export const EVENT_LABELS = {
  lead_creado: 'Nuevo contacto', formulario_enviado: 'Llenó un formulario', cumpleanos: 'Cumpleaños', inactivo: '60 días sin comprar', juego_jugado: 'Jugó', premio_entregado: 'Recibió premio', chat_recibido: 'Escribió',
  chat_respondido: 'Le respondimos', checkout_iniciado: 'Empezó el checkout', pedido_creado: 'Hizo un pedido',
  pedido_contraentrega: 'Pedido contra entrega', contraentrega_confirmada: 'Confirmó contra entrega', contraentrega_rechazada: 'Rechazó contra entrega',
  pedido_pagado: 'Pagó', pedido_enviado: 'Pedido enviado', pedido_entregado: 'Pedido entregado', cotizacion_recibida: 'Pidió cotización', pedido_cancelado: 'Pedido cancelado', pedido_reembolsado: 'Reembolso', whatsapp_enviado: 'WhatsApp enviado', email_enviado: 'Email enviado', etiqueta: 'Etiqueta', etapa: 'Cambió de etapa', tarea_creada: 'Tarea creada', tarea_completada: 'Tarea completada',
};

export const TRIGGERS = {
  lead_creado: 'Nuevo contacto que aún no compra',
  carrito_abandonado: 'Checkout sin terminar (dejó sus datos)',
  pedido_creado: 'Hizo un pedido',
  pedido_pagado: 'Pedido pagado',
  pedido_contraentrega: 'Pedido contra entrega',
  premio_entregado: 'Ganó un premio en un juego',
  chat_recibido: 'Escribió por chat',
  formulario_enviado: 'Llenó un formulario',
  pedido_enviado: 'Pedido enviado (despachado)',
  pedido_entregado: 'Pedido entregado',
  etiqueta: 'Se le agregó una etiqueta',
  cumpleanos: 'Cumpleaños (el mismo día)',
  inactivo: 'Lleva 60 días sin comprar',
};

const digits = s => String(s || '').replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '');

export function log(st, type, contactId, data = {}) {
  st.events ||= [];
  st.events.unshift({ id: uid('e'), at: new Date().toISOString(), type, contactId, data });
  if (st.events.length > 800) st.events.length = 800;
  fire(st, type, contactId, data);
}

// ---------- Contactos ----------
// Busca primero por correo Y celular, luego por celular (en Colombia el WhatsApp es la identidad
// principal) y por último por correo. Así no se duplica a la misma persona.
export function findContact(st, { email, phone, docNumber, untrusted }) {
  const e = norm(email); const p = digits(phone); const dn = String(docNumber || '').replace(/[.\s-]/g, '').toUpperCase();
  const byE = c => e && norm(c.email) === e;
  const byP = c => p && p.length >= 7 && digits(c.phone) === p;
  const byD = c => dn.length >= 5 && String(c.docNumber || '').replace(/[.\s-]/g, '').toUpperCase() === dn;
  // Con datos que llegan de la tienda (sin verificar), el documento NO basta para unir contactos:
  // cualquiera podría escribir el documento de otra persona.
  return st.customers.find(c => byE(c) && byP(c)) || st.customers.find(byP) || st.customers.find(byE) || (untrusted ? null : st.customers.find(byD));
}
// Campos que se completan sin pisar lo que ya había (el dato nuevo solo llena huecos).
const FILL = ['email', 'phone', 'city', 'department', 'docType', 'docNumber', 'birthday', 'gender'];
export function ensureContact(st, info) {
  let c = findContact(st, info);
  if (c) {
    if (info.name && (!c.name || c.name.startsWith('Usuario'))) c.name = info.name;
    if (info.email && !c.email) c.email = info.email;
    if (info.phone && !c.phone) c.phone = info.phone;
    for (const k of FILL) if (info[k] && !c[k]) c[k] = info[k];
    if (info.address && !(c.addresses || []).some(a => a.address === info.address)) (c.addresses ||= []).push({ label: c.addresses?.length ? 'Otra' : 'Principal', address: info.address, city: info.city || c.city || '', department: info.department || c.department || '' });
    if (info.fields) c.fields = info.untrusted ? { ...info.fields, ...(c.fields || {}) } : { ...(c.fields || {}), ...info.fields };
    for (const t of info.tags || []) if (!c.tags.includes(t)) c.tags.push(t);
    // Un envío sin verificar no puede dar permisos de marketing en nombre de un contacto que ya existe.
    if (info.marketing && !info.untrusted) c.marketing = true;
    if (info.whatsappOk && !info.untrusted) c.whatsappOk = true;
    return c;
  }
  c = { id: uid('c'), name: info.name || 'Sin nombre', email: info.email || '', phone: info.phone || '', city: info.city || '', tags: [...(info.tags || [])], marketing: !!info.marketing, whatsappOk: !!info.whatsappOk, source: info.source || 'Tienda online', createdAt: new Date().toISOString() };
  for (const k of FILL) if (info[k] && !c[k]) c[k] = info[k];
  if (info.address) c.addresses = [{ label: 'Principal', address: info.address, city: info.city || '', department: info.department || '' }];
  if (info.fields) c.fields = { ...info.fields };
  st.customers.push(c);
  if (info.lead !== false) log(st, 'lead_creado', c.id, { fuente: c.source });
  return c;
}
export const hasPurchased = (st, contactId) => st.orders.some(o => o.customerId === contactId);

export function addTag(st, contactId, tag) {
  const c = st.customers.find(x => x.id === contactId);
  if (c && !c.tags.includes(tag)) { c.tags.push(tag); log(st, 'etiqueta', contactId, { etiqueta: tag }); }
}

// ---------- Códigos únicos ----------
export function issueCode(st, { kind = 'porcentaje', value = 10, days = 7, contactId = null, origin = '', minSubtotal = 0, prefix = 'NX' }) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = prefix + '-' + Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join(''); } while (st.discounts.some(d => d.code === code));
  const endsAt = new Date(Date.now() + days * 864e5).toISOString();
  st.discounts.unshift({ id: uid('d'), code, type: kind, value, minSubtotal, uses: 0, limit: 1, active: true, endsAt, contactId, origin, personal: true, createdAt: new Date().toISOString() });
  return code;
}

// ---------- Pipelines ----------
export function moveDeal(st, { pipelineId, stageId, contactId, title, value = 0, orderId = null }) {
  st.deals ||= [];
  const closed = ['pagado', 'perdido', 'compro', 'recompro'];
  let d = st.deals.find(x => x.pipelineId === pipelineId && x.contactId === contactId && (orderId ? x.orderId === orderId || !x.orderId : !closed.includes(x.stageId)));
  const now = new Date().toISOString();
  if (!d) { d = { id: uid('dl'), pipelineId, stageId, contactId, title: title || 'Oportunidad', value, orderId, createdAt: now, updatedAt: now }; st.deals.unshift(d); }
  else { d.stageId = stageId; d.updatedAt = now; if (title) d.title = title; if (value) d.value = value; if (orderId) d.orderId = orderId; }
  const p = st.pipelines?.find(x => x.id === pipelineId);
  st.events.unshift({ id: uid('e'), at: now, type: 'etapa', contactId, data: { pipeline: p?.name, etapa: p?.stages.find(s => s.id === stageId)?.name } });
  return d;
}

// ---------- Tareas ----------
export function createTask(st, t) {
  st.tasks ||= [];
  const task = { id: uid('t'), done: false, createdAt: new Date().toISOString(), due: new Date(Date.now() + 864e5).toISOString(), ...t };
  st.tasks.unshift(task);
  st.events.unshift({ id: uid('e'), at: task.createdAt, type: 'tarea_creada', contactId: t.contactId, data: { tarea: t.title } });
  return task;
}

// ---------- Conversaciones ----------
export function conversationFor(st, contactId, channel = 'whatsapp') {
  st.conversations ||= [];
  let cv = st.conversations.find(c => c.contactId === contactId && c.channel === channel);
  if (!cv) { cv = { id: uid('cv'), contactId, channel, status: 'abierta', unread: 0, messages: [], updatedAt: new Date().toISOString() }; st.conversations.unshift(cv); }
  return cv;
}
export function pushMessage(st, cv, from, text, extra = {}) {
  const at = new Date().toISOString();
  cv.messages.push({ from, text, at, ...extra });
  cv.updatedAt = at;
  if (from === 'cliente') cv.unread = (cv.unread || 0) + 1;
}

// ---------- Plantillas ----------
export function render(text, vars) {
  return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (vars[k] ?? m));
}
const varsFor = (st, contactId, ctx = {}) => {
  const c = st.customers.find(x => x.id === contactId) || {};
  return { nombre: (c.name || '').split(' ')[0] || 'Hola', tienda: st.settings.storeName, ciudad: c.city || '', ...ctx };
};

// ---------- Pedidos ----------
// Crear un pedido desde CUALQUIER canal (web, chat, tarea de pago) pasa por aquí.
export function createOrder(st, { contactId, items, department, city, address, method = 'envio', paymentMethod, channel, code, notes, paid = false, utm = null, document = null, token = null, consent = null }) {
  const lines = items.map(i => resolveLine(st, i)).filter(Boolean);
  const pr = priceCart(st, lines, { code, department, contactId, method, pay: paymentMethod });
  const number = Math.max(1000, ...st.orders.map(o => o.number)) + 1;
  const isCod = paymentMethod === 'contraentrega';
  const order = {
    id: uid('o'), number, customerId: contactId, token: token || newToken(),
    items: lines.map(l => ({ productId: l.p.id, variantId: l.p.variantId || null, title: l.p.title, price: l.p.price, qty: l.qty, image: l.p.image, tierOff: pr.tierLines[l.key] || 0 })),
    subtotal: pr.subtotal, shipping: pr.shipping, discount: pr.discount, tierDiscount: pr.tierDiscount, autoDiscount: pr.autoDiscount || 0, autoId: pr.auto?.id || null, autoTitle: pr.auto?.title || '', codeDiscount: pr.codeDiscount, total: pr.total,
    ...(pr.codFee ? { codFee: pr.codFee } : {}), ...(pr.autoShip ? { autoShipId: pr.autoShip.id, autoShipTitle: pr.autoShip.title || '' } : {}), method,
    payment: paid ? 'pagado' : 'pendiente', fulfillment: 'sin preparar', channel, createdAt: new Date().toISOString(),
    department, city, address, paymentMethod, codStatus: isCod ? 'por-confirmar' : null, code: (pr.codes || []).map(c => c.code).join(','), codes: (pr.codes || []).map(c => c.code), notes: notes || '', utm, document: document || (() => { const c = st.customers.find(x => x.id === contactId); return c?.docNumber ? `${c.docType || 'CC'} ${c.docNumber}` : null; })(),
  };
  if (consent) order.consent = consent;
  st.orders.push(order);
  // Descuenta inventario de la variante (y deja el total del producto sincronizado).
  for (const l of lines) {
    const prod = st.products.find(x => x.id === l.p.id);
    if (!prod) continue;
    if (l.p.variantId) {
      const v = prod.variants.find(x => x.id === l.p.variantId);
      if (v) v.stock = Math.max(0, v.stock - l.qty);
      prod.stock = prod.variants.reduce((s, x) => s + (Number(x.stock) || 0), 0);
    } else prod.stock = Math.max(0, prod.stock - l.qty);
  }
  for (const c of pr.codes || []) { const d = st.discounts.find(x => x.id === c.id); if (d) d.uses = (d.uses || 0) + 1; }
  for (const a of pr.autos || []) { const d = st.discounts.find(x => x.id === a.id); if (d) d.uses = (d.uses || 0) + 1; }
  if (pr.autoShip) { const d = st.discounts.find(x => x.id === pr.autoShip.id); if (d) d.uses = (d.uses || 0) + 1; }
  for (const t of pr.tierInfo) if (t.tier) t.discount.uses = (t.discount.uses || 0) + 1;
  onOrderCreated(st, order);
  if (paid) onOrderPaid(st, order);
  return order;
}

export function onOrderCreated(st, order) {
  const cid = order.customerId;
  log(st, 'pedido_creado', cid, { pedido: order.number, total: order.total, canal: order.channel });
  // Sale de los flujos que terminan cuando compra (primera compra, carrito abandonado).
  for (const r of st.runs || []) {
    const wf = st.workflows.find(w => w.id === r.workflowId);
    if (r.contactId === cid && r.status === 'activa' && wf?.exitOn === 'compra') { r.status = 'salió'; r.log.push({ at: new Date().toISOString(), text: `Salió del flujo: compró (#${order.number})` }); }
  }
  // Código de un juego canjeado: cuenta la venta para ese juego (medir ventas, no solo clics).
  for (const k of String(order.code || '').toUpperCase().split(',').filter(Boolean)) {
    const d = st.discounts.find(x => x.code && x.code.toUpperCase() === k);
    if (!d?.origin?.startsWith('juego:')) continue;
    const g = st.games?.find(x => x.id === d.origin.slice(6));
    if (g) { g.stats.redeemed++; g.stats.revenue += order.total; }
  }
  if (st.deals?.some(x => x.pipelineId === 'leads' && x.contactId === cid && x.stageId !== 'compro')) moveDeal(st, { pipelineId: 'leads', stageId: 'compro', contactId: cid, value: order.total });
  if (order.paymentMethod === 'contraentrega') log(st, 'pedido_contraentrega', cid, { pedido: order.number, orderId: order.id });
}

export function onOrderPaid(st, order) {
  log(st, 'pedido_pagado', order.customerId, { pedido: order.number, total: order.total, orderId: order.id });
}

// ---------- Tarea "Validar pago y crear pedido" (pedidos por chat) ----------
export function completeTask(st, taskId) {
  const t = st.tasks.find(x => x.id === taskId);
  if (!t || t.done) return null;
  t.done = true; t.doneAt = new Date().toISOString();
  st.events.unshift({ id: uid('e'), at: t.doneAt, type: 'tarea_completada', contactId: t.contactId, data: { tarea: t.title } });
  if (t.kind !== 'validar-pago' || !t.draft) return null;
  const c = st.customers.find(x => x.id === t.contactId);
  const { convChannel, ...draft } = t.draft;
  const order = createOrder(st, { contactId: t.contactId, ...draft, paid: true, address: draft.address || '', notes: 'Pedido por chat · pago validado por un asesor' });
  if (t.dealId) moveDeal(st, { pipelineId: 'chat', stageId: 'pagado', contactId: t.contactId, value: order.total, orderId: order.id });
  const ch = t.draft.convChannel || ({ 'Chat web': 'web', Instagram: 'instagram' }[t.draft.channel] || 'whatsapp');
  const cv = conversationFor(st, t.contactId, ch);
  pushMessage(st, cv, 'tienda', `✅ ${c?.name?.split(' ')[0] || ''}, confirmamos tu pago. Tu pedido #${order.number} ya está en preparación.`);
  return order;
}

// ---------- Automatizaciones (flows con ramas Sí / No) ----------
// Un flujo es un árbol: pasos en orden y, en un paso «condicion», dos ramas (yes / no).
// La ejecución guarda su posición como ruta: [2, 'yes', 0] = paso 0 de la rama Sí del paso 2.
// Los flujos viejos (lista simple) funcionan igual: son un árbol sin ramas.

function fire(st, type, contactId, data) {
  for (const wf of st.workflows || []) {
    if (!wf.active) continue;
    if (wf.trigger !== type) continue;
    if (type === 'lead_creado' && hasPurchased(st, contactId)) continue;
    // Disparadores con filtro: etiqueta concreta, formulario concreto.
    if (type === 'etiqueta' && wf.triggerValue && data?.etiqueta !== wf.triggerValue) continue;
    if (type === 'formulario_enviado' && wf.triggerValue && data?.formId !== wf.triggerValue) continue;
    const perOrder = ['pedido_pagado', 'pedido_contraentrega', 'pedido_enviado', 'pedido_entregado', 'pedido_creado', 'formulario_enviado'].includes(type);
    if (!perOrder && (st.runs || []).some(r => r.workflowId === wf.id && r.contactId === contactId && r.status === 'activa')) continue;
    enroll(st, wf, contactId, data);
  }
}

export function enroll(st, wf, contactId, ctx = {}) {
  st.runs ||= [];
  const run = { id: uid('r'), workflowId: wf.id, contactId, path: [0], nextAt: new Date().toISOString(), status: 'activa', ctx: { ...ctx }, log: [{ at: new Date().toISOString(), text: 'Entró al flujo' }] };
  st.runs.unshift(run);
  if (st.runs.length > 1500) st.runs.length = 1500;
  wf.stats ||= { enrolled: 0, sent: 0, completed: 0 };
  wf.stats.enrolled++;
  advance(st, run);
  return run;
}

// Lista que contiene la posición `path` (y el índice dentro de ella).
function listAt(wf, path) {
  let list = wf.steps;
  for (let i = 0; i < path.length - 1; i += 2) list = list[path[i]]?.[path[i + 1]] || [];
  return list;
}
export const stepAt = (wf, path) => listAt(wf, path)[path[path.length - 1]];
// Siguiente posición después de terminar la actual (sube de la rama al terminarla).
function nextPath(wf, path) {
  let p = [...path];
  p[p.length - 1]++;
  while (p.length > 1 && !stepAt(wf, p)) { p = p.slice(0, -2); p[p.length - 1]++; }
  return p;
}
// Recorre todos los pasos (para métricas y para listar).
export function walkSteps(steps, fn, depth = 0) {
  for (const s of steps || []) { fn(s, depth); if (s.type === 'condicion') { walkSteps(s.yes, fn, depth + 1); walkSteps(s.no, fn, depth + 1); } }
}

// ---------- Condiciones ----------
export const CONDITIONS = {
  compro: { label: 'Ya compró alguna vez' },
  gasto: { label: 'Total pagado es al menos', input: 'money' },
  pedido_total: { label: 'Este pedido es de al menos', input: 'money' },
  contraentrega: { label: 'El pedido es contra entrega' },
  etiqueta: { label: 'Tiene la etiqueta', input: 'text' },
  whatsapp_ok: { label: 'Aceptó WhatsApp y tiene celular' },
  email_ok: { label: 'Aceptó correo y tiene correo' },
  documento: { label: 'Tiene documento' },
  perfil: { label: 'Perfil completo al menos (%)', input: 'number' },
  rfm: { label: 'Su grupo RFM es', input: 'rfm' },
  ciudad: { label: 'Su ciudad es', input: 'text' },
  ventana24: { label: 'Escribió en las últimas 24 h (WhatsApp abierto)' },
  pidio_ayuda: { label: 'Tiene una conversación sin responder' },
};
export function testCondition(st, run, cond) {
  const c = st.customers.find(x => x.id === run.contactId) || {};
  const paid = st.orders.filter(o => o.customerId === c.id && o.payment === 'pagado');
  const v = cond.value;
  switch (cond.kind) {
    case 'compro': return st.orders.some(o => o.customerId === c.id);
    case 'gasto': return paid.reduce((a, o) => a + o.total, 0) >= Number(v || 0);
    case 'pedido_total': { const o = st.orders.find(x => x.id === run.ctx.orderId); return (o?.total ?? run.ctx.total ?? 0) >= Number(v || 0); }
    case 'contraentrega': { const o = st.orders.find(x => x.id === run.ctx.orderId); return o?.paymentMethod === 'contraentrega'; }
    case 'etiqueta': return (c.tags || []).includes(String(v || '').trim());
    case 'whatsapp_ok': return !!c.whatsappOk && !!c.phone;
    case 'email_ok': return !!c.marketing && !!c.email;
    case 'documento': return !!c.docNumber;
    case 'perfil': { const ok = [c.phone, c.email, c.docNumber, c.city, c.birthday, c.addresses?.[0]?.address || c.address, c.name && !/^(sin nombre|usuario)/i.test(c.name)].filter(Boolean).length; return Math.round(ok / 7 * 100) >= Number(v || 100); }
    case 'rfm': return rfmGroupOf(st, c.id) === v;
    case 'ciudad': return norm(c.city) === norm(v);
    case 'ventana24': return (st.conversations || []).some(cv => cv.contactId === c.id && cv.channel === 'whatsapp' && cv.messages.some(m => m.from === 'cliente' && Date.now() - new Date(m.at).getTime() < 864e5));
    case 'pidio_ayuda': return (st.conversations || []).some(cv => cv.contactId === c.id && cv.status !== 'cerrada' && cv.messages.at(-1)?.from === 'cliente');
    default: return false;
  }
}
// El RFM se recalcula solo cuando cambian los pedidos.
let rfmCache = { key: '', map: {} };
function rfmGroupOf(st, id) {
  const key = st.orders.length + ':' + st.orders.filter(o => o.payment === 'pagado').length;
  if (rfmCache.key !== key) rfmCache = { key, map: rfmMap(st) };
  return rfmCache.map[id]?.group;
}

// Ejecuta los pasos pendientes. fast = true salta las esperas (botón «Probar ahora»).
export function advance(st, run, fast = false) {
  const wf = st.workflows.find(w => w.id === run.workflowId);
  if (!wf || run.status !== 'activa') return;
  if (!run.path) run.path = [run.step || 0]; // ejecuciones guardadas por la versión anterior
  wf.stepStats ||= {};
  let guard = 0;
  while (run.status === 'activa' && guard++ < 80) {
    if (!fast && new Date(run.nextAt).getTime() > Date.now()) return;
    const step = stepAt(wf, run.path);
    if (!step) { run.status = 'completada'; wf.stats.completed++; run.log.push({ at: new Date().toISOString(), text: 'Terminó el flujo' }); return; }
    const now = new Date().toISOString();
    const vars = varsFor(st, run.contactId, run.ctx);
    const ss = (wf.stepStats[step.id] ||= { n: 0, yes: 0, no: 0, ok: 0, skip: 0 });
    ss.n++;
    if (step.type === 'esperar') {
      run.nextAt = new Date(Date.now() + (fast ? 0 : step.hours * 36e5)).toISOString(); run.log.push({ at: now, text: `Espera ${fmtHours(step.hours)}` });
      run.path = nextPath(wf, run.path); ss.ok++;
      if (!fast) return; continue;
    }
    if (step.type === 'condicion') {
      const yes = testCondition(st, run, step.cond || {});
      yes ? ss.yes++ : ss.no++;
      run.log.push({ at: now, text: `¿${condText(step.cond)}? ${yes ? 'Sí' : 'No'}` });
      const branch = yes ? 'yes' : 'no';
      if ((step[branch] || []).length) run.path = [...run.path, branch, 0];
      else run.path = nextPath(wf, run.path);
      continue;
    }
    // Ley 2300 de 2023: la publicidad solo en horario permitido. Un WhatsApp de marketing espera al
    // siguiente horario legal en vez de salir de noche, en domingo o festivo («Probar ahora» no espera).
    if (!fast && step.type === 'whatsapp' && st.templates.find(x => x.id === step.template)?.category === 'Marketing' && !marketingWindow().ok) {
      run.nextAt = nextMarketingTime().toISOString(); run.log.push({ at: now, text: 'Espera el horario legal de publicidad (Ley 2300)' }); ss.n--; return;
    }
    if (step.type === 'salir') { run.status = 'salió'; ss.ok++; run.log.push({ at: now, text: 'Salió del flujo (paso «Terminar»)' }); return; }
    const res = runAction(st, wf, run, step, vars, now);
    res === false ? ss.skip++ : ss.ok++;
    run.path = nextPath(wf, run.path);
  }
}
const fmtHours = h => (h % 24 === 0 && h >= 24 ? `${h / 24} ${h === 24 ? 'día' : 'días'}` : `${h} h`);
export function condText(cond = {}) {
  const C = CONDITIONS[cond.kind];
  if (!C) return 'Condición';
  return C.input ? `${C.label} ${cond.kind === 'gasto' || cond.kind === 'pedido_total' ? '$' + Number(cond.value || 0).toLocaleString('es-CO') : cond.value ?? ''}` : C.label;
}

// Acciones. Devuelve false si no se pudo hacer (queda en el registro).
function runAction(st, wf, run, step, vars, now) {
  const c = st.customers.find(x => x.id === run.contactId);
  const say = text => run.log.push({ at: now, text });
  switch (step.type) {
    case 'whatsapp': {
      const tpl = st.templates.find(x => x.id === step.template);
      if (!tpl || tpl.status !== 'aprobada') { say(`No se envió: plantilla ${tpl?.name || '?'} sin aprobar por Meta`); return false; }
      if (!c?.phone) { say('No se envió: el contacto no tiene WhatsApp'); return false; }
      if (tpl.category === 'Marketing' && c.whatsappOk === false && c.marketing === false) { say('No se envió: no aceptó mensajes de marketing'); return false; }
      const text = render(tpl.body, vars);
      pushMessage(st, conversationFor(st, run.contactId, 'whatsapp'), 'tienda', text, { template: tpl.name, workflow: wf.name });
      st.events.unshift({ id: uid('e'), at: now, type: 'whatsapp_enviado', contactId: run.contactId, data: { plantilla: tpl.name, flujo: wf.name } });
      wf.stats.sent++; say(`WhatsApp: ${tpl.name}`); return true;
    }
    case 'email':
      if (!c?.email) { say('No se envió: el contacto no tiene correo'); return false; }
      st.events.unshift({ id: uid('e'), at: now, type: 'email_enviado', contactId: run.contactId, data: { asunto: render(step.subject, vars), flujo: wf.name } });
      wf.stats.sent++; say(`Email: ${render(step.subject, vars)}`); return true;
    case 'descuento': run.ctx.codigo = issueCode(st, { value: step.pct, days: step.days, contactId: run.contactId, origin: 'flujo:' + wf.id }); say(`Código ${run.ctx.codigo} (${step.pct} %, ${step.days} días)`); return true;
    case 'etiqueta': addTag(st, run.contactId, step.tag); say(`Etiqueta: ${step.tag}`); return true;
    case 'quitar_etiqueta': if (c) c.tags = c.tags.filter(t => t !== step.tag); say(`Quitó la etiqueta: ${step.tag}`); return true;
    case 'etapa': moveDeal(st, { pipelineId: step.pipelineId, stageId: step.stageId, contactId: run.contactId, title: run.ctx.pedido ? `Pedido #${run.ctx.pedido}` : undefined, value: run.ctx.total || 0, orderId: run.ctx.orderId || null }); say(`Pipeline: ${st.pipelines.find(p => p.id === step.pipelineId)?.stages.find(s => s.id === step.stageId)?.name}`); return true;
    case 'tarea': createTask(st, { title: render(step.title, vars), contactId: run.contactId, kind: 'general' }); say(`Tarea: ${render(step.title, vars)}`); return true;
    case 'tarea_si_riesgo': {
      const o = st.orders.find(x => x.id === run.ctx.orderId);
      const r = o && orderRisk(st, o);
      if (r?.level === 'alto') { createTask(st, { title: `${step.title} · #${o.number}`, contactId: run.contactId, kind: 'confirmar', orderId: o.id }); say(`Riesgo alto (${r.score}): tarea creada`); }
      else say(`Riesgo ${r?.level || 'desconocido'}: no hace falta llamar`);
      return true;
    }
    case 'pedir_datos': {
      // Mensaje con el enlace del formulario «Completa tus datos». Es un mensaje de servicio:
      // solo se puede mandar texto libre si la ventana de 24 h está abierta.
      const form = (st.forms || []).find(f => f.id === step.formId);
      if (!form) { say('No se envió: el formulario ya no existe'); return false; }
      if (!c?.phone) { say('No se envió: el contacto no tiene WhatsApp'); return false; }
      const link = (typeof location !== 'undefined' ? location.href.split('#')[0] : '') + '#/tienda/f/' + form.id;
      const text = render(step.text || 'Hola {{nombre}}, ¿nos ayudas a completar tus datos? Toma 30 segundos: {{enlace}}', { ...vars, enlace: link });
      pushMessage(st, conversationFor(st, run.contactId, 'whatsapp'), 'tienda', text, { workflow: wf.name });
      st.events.unshift({ id: uid('e'), at: now, type: 'whatsapp_enviado', contactId: run.contactId, data: { plantilla: 'pedir datos: ' + form.name, flujo: wf.name } });
      wf.stats.sent++; say(`Pidió datos con «${form.name}»`); return true;
    }
    case 'notificar': {
      st.notifications ||= [];
      st.notifications.unshift({ id: uid('n'), at: now, text: render(step.text || '{{nombre}} entró a «' + wf.name + '»', vars), contactId: run.contactId, to: '#/clientes/' + run.contactId, read: false });
      if (st.notifications.length > 200) st.notifications.length = 200;
      say('Avisó al equipo'); return true;
    }
    case 'asignar': {
      const cv = (st.conversations || []).find(x => x.contactId === run.contactId);
      if (!cv) { say('Sin conversación para asignar'); return false; }
      cv.assignee = step.agent || 'Asesor'; say(`Asignó la conversación a ${cv.assignee}`); return true;
    }
    default: say('Paso desconocido: ' + step.type); return false;
  }
}

// Tareas programadas: avanza esperas y dispara los eventos por fecha (cumpleaños, inactividad).
export function runDue(st) {
  for (const r of st.runs || []) if (r.status === 'activa') advance(st, r);
  const today = new Date().toISOString().slice(0, 10);
  if (st._dailyAt === today) return;
  st._dailyAt = today;
  const md = today.slice(5);
  const year = today.slice(0, 4);
  if (!(st.workflows || []).some(w => w.active && ['cumpleanos', 'inactivo'].includes(w.trigger))) return;
  for (const c of st.customers || []) {
    if (c.birthday?.slice(5) === md && c._bday !== year) { c._bday = year; log(st, 'cumpleanos', c.id, { cumpleanos: c.birthday }); }
    const last = st.orders.filter(o => o.customerId === c.id).map(o => o.createdAt).sort().pop();
    if (last && (Date.now() - new Date(last).getTime()) / 864e5 >= 60 && c._inactive !== last) { c._inactive = last; log(st, 'inactivo', c.id, { ultima: last.slice(0, 10) }); }
  }
}

export const STEP_LABELS = {
  esperar: 'Esperar', condicion: 'Condición (Sí / No)', whatsapp: 'Enviar WhatsApp', email: 'Enviar email', descuento: 'Crear código único',
  etiqueta: 'Agregar etiqueta', quitar_etiqueta: 'Quitar etiqueta', etapa: 'Mover en pipeline', tarea: 'Crear tarea', tarea_si_riesgo: 'Tarea si el riesgo es alto',
  pedir_datos: 'Pedir datos (formulario)', notificar: 'Avisar al equipo', asignar: 'Asignar conversación', salir: 'Terminar el flujo',
};
