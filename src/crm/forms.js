// Formularios (como Shopify Forms, pero conectados al CRM): capturan datos del cliente
// (celular, correo, documento, cumpleaños, preguntas propias), dan un código de regalo,
// etiquetan, disparan flujos y se miden (vistas → envíos → compras).
import { uid } from '../seed.js';
import { ensureContact, log, issueCode, hasPurchased } from './engine.js';
import { checkDoc, cleanDoc, emailOk, phoneOk } from './fields.js';
import { quietPage } from '../storefront/popupGate.js';

// Campos disponibles. `to` = dónde se guarda en el contacto (si no, va a contact.fields[label]).
export const FIELD_KINDS = {
  name: { label: 'Nombre', to: 'name', ph: 'Tu nombre' },
  email: { label: 'Correo', to: 'email', ph: 'tu@correo.com', type: 'email' },
  phone: { label: 'Celular / WhatsApp', to: 'phone', ph: '300 000 0000', type: 'tel' },
  document: { label: 'Documento', to: 'docNumber' },
  birthday: { label: 'Cumpleaños', to: 'birthday', type: 'date' },
  city: { label: 'Ciudad', to: 'city', ph: 'Medellín' },
  gender: { label: 'Género', to: 'gender', options: ['Mujer', 'Hombre', 'Otro', 'Prefiero no decir'] },
  text: { label: 'Pregunta abierta', ph: '' },
  select: { label: 'Lista de opciones', options: ['Opción 1', 'Opción 2'] },
  radio: { label: 'Selección única', options: ['Sí', 'No'] },
  consent_wa: { label: 'Acepta WhatsApp', to: 'whatsappOk', check: true, text: 'Quiero recibir ofertas por WhatsApp' },
  consent_email: { label: 'Acepta correo', to: 'marketing', check: true, text: 'Quiero recibir novedades por correo' },
};
export const FORM_TYPES = {
  popup: 'Ventana emergente',
  flyout: 'Panel lateral',
  inline: 'Incrustado en una página',
  page: 'Página con enlace propio',
};

export const IMAGE_POS = { arriba: 'Arriba', izquierda: 'A la izquierda', derecha: 'A la derecha' };

export const newField = kind => ({ id: uid('ff'), kind, label: FIELD_KINDS[kind].label, required: kind === 'phone', ...(FIELD_KINDS[kind].options ? { options: [...FIELD_KINDS[kind].options] } : {}) });

export function blankForm() {
  return {
    id: uid('fm'), name: 'Nuevo formulario', type: 'popup', active: false,
    title: 'Recibe 10 % en tu primera compra', text: 'Déjanos tus datos y te enviamos el código por WhatsApp.', button: 'Quiero mi descuento',
    success: '¡Listo, {{nombre}}! Tu código es {{codigo}}. También te lo enviamos por WhatsApp.',
    image: '', imagePos: 'arriba', color: '',
    fields: [newField('name'), newField('phone'), newField('email'), newField('consent_wa')],
    trigger: { delay: 6, exitIntent: true, scroll: 0, pages: 'todas', audience: 'nuevos', every: 7 },
    offer: { on: true, pct: 10, days: 7 }, tags: ['formulario'],
    stats: { views: 0, submits: 0, closes: 0 }, createdAt: new Date().toISOString(),
  };
}

// Valida las respuestas. Devuelve { ok, errors: { fieldId: texto } }.
export function validate(form, data) {
  const errors = {};
  for (const f of form.fields) {
    const v = data[f.id];
    const empty = v === undefined || v === '' || v === false || (f.kind === 'document' && !v?.number);
    if (empty) { if (f.required) errors[f.id] = 'Este dato es obligatorio.'; continue; }
    if (f.kind === 'email' && !emailOk(v)) errors[f.id] = 'Revisa el correo.';
    if (f.kind === 'phone' && !phoneOk(v)) errors[f.id] = 'Escribe un celular de 10 números.';
    if (f.kind === 'document') { const e = checkDoc(v.type || 'CC', v.number); if (e) errors[f.id] = e; }
  }
  if (!form.fields.some(f => ['email', 'phone'].includes(f.kind) && data[f.id])) {
    const k = form.fields.find(f => ['phone', 'email'].includes(f.kind));
    if (k) errors[k.id] = errors[k.id] || 'Déjanos al menos tu celular o tu correo.';
  }
  return { ok: !Object.keys(errors).length, errors };
}

// Guarda el envío: contacto (sin duplicar), etiquetas, código, evento para los flujos y métricas.
export function submitForm(st, formId, data, meta = {}) {
  const form = st.forms.find(f => f.id === formId);
  if (!form) return null;
  const untrusted = !!meta.untrusted;
  if (untrusted) {
    // Lo que llega de la tienda publicada: solo formularios activos, valores de texto/booleanos cortos y validados igual que en el navegador.
    if (!form.active || !data || typeof data !== 'object') return null;
    const clean = {};
    for (const f of form.fields) {
      const v = data[f.id];
      if (v === undefined || v === null || v === '') continue;
      if (f.kind === 'document') { if (typeof v === 'object' && typeof v.number === 'string') clean[f.id] = { type: String(v.type || 'CC').slice(0, 4), number: v.number.slice(0, 20) }; continue; }
      if (typeof v === 'boolean') clean[f.id] = v;
      else if (typeof v === 'string' || typeof v === 'number') clean[f.id] = String(v).slice(0, 300);
    }
    if (!validate(form, clean).ok) return null;
    data = clean;
  }
  const info = { source: 'Formulario: ' + form.name, tags: [...(form.tags || []), 'form-' + form.id], lead: false, fields: {}, untrusted };
  for (const f of form.fields) {
    const v = data[f.id];
    if (v === undefined || v === '' || v === null) continue;
    const to = FIELD_KINDS[f.kind]?.to;
    if (f.kind === 'document') { if (v.number) { info.docType = v.type || 'CC'; info.docNumber = cleanDoc(v.type || 'CC', v.number); } continue; }
    if (f.kind === 'gender') { info.gender = String(v).toLowerCase(); continue; }
    if (to) info[to] = v;
    else info.fields[f.label] = v;
  }
  const isNew = !(st.customers || []).some(c => (info.email && c.email?.toLowerCase() === info.email.toLowerCase()) || (info.phone && c.phone && c.phone.replace(/\D/g, '').endsWith(info.phone.replace(/\D/g, '').slice(-10))));
  const c = ensureContact(st, info);
  // En el panel o el demo, lo último que respondió actualiza la ficha. Desde la tienda pública
  // (sin verificar quién escribe) solo se llenan huecos: nadie puede cambiar datos de otra persona.
  if (!untrusted) {
    for (const k of ['city', 'birthday', 'gender']) if (info[k]) c[k] = info[k];
    if (info.docNumber) { c.docType = info.docType; c.docNumber = info.docNumber; }
  }
  let code = null;
  if (form.offer?.on && !hasPurchased(st, c.id)) {
    const prev = st.discounts.find(d => d.contactId === c.id && d.origin === 'form:' + form.id);
    code = prev?.code || issueCode(st, { value: form.offer.pct, days: form.offer.days, contactId: c.id, origin: 'form:' + form.id, prefix: 'BIEN' });
  }
  st.formSubmissions ||= [];
  st.formSubmissions.unshift({ id: uid('fs'), formId, contactId: c.id, at: new Date().toISOString(), data, code, isNew, page: meta.page || '', tok: meta.tok || null });
  if (st.formSubmissions.length > 2000) st.formSubmissions.length = 2000;
  form.stats ||= { views: 0, submits: 0, closes: 0 };
  form.stats.submits++;
  if (isNew) form.stats.newContacts = (form.stats.newContacts || 0) + 1;
  log(st, 'formulario_enviado', c.id, { formulario: form.name, formId, codigo: code || undefined });
  if (isNew) log(st, 'lead_creado', c.id, { fuente: 'Formulario: ' + form.name });
  return { contact: c, code, form };
}

// Métricas de un formulario. Venta atribuida = pedido PAGADO del contacto en los 30 días
// siguientes a su envío (regla de ventas reales = pagadas).
export function formMetrics(st, form) {
  const subs = (st.formSubmissions || []).filter(s => s.formId === form.id);
  const views = form.stats?.views || 0;
  let orders = 0, revenue = 0; const counted = new Set();
  for (const s of subs) {
    const t0 = new Date(s.at).getTime();
    for (const o of st.orders) {
      if (o.customerId !== s.contactId || o.payment !== 'pagado' || counted.has(o.id)) continue;
      const t = new Date(o.createdAt).getTime();
      if (t >= t0 && t - t0 <= 30 * 864e5) { counted.add(o.id); orders++; revenue += o.total; }
    }
  }
  const codes = st.discounts.filter(d => d.origin === 'form:' + form.id);
  return { views, submits: subs.length, rate: views ? (subs.length / views) * 100 : 0, newContacts: subs.filter(s => s.isNew).length, closes: form.stats?.closes || 0, orders, revenue, codesUsed: codes.filter(d => d.uses > 0).length, codes: codes.length };
}

// ¿Se muestra este formulario en esta visita?
export function shouldShow(form, { path, isCustomer }) {
  if (!form.active || !['popup', 'flyout'].includes(form.type)) return false;
  // Nunca interrumpir a quien paga, revisa su pedido, reclama o lee las políticas.
  if (quietPage(path)) return false; // también «Mi cuenta» (ver storefront/popupGate.js)
  const t = form.trigger || {};
  if (t.pages === 'inicio' && path !== '' && path !== '/') return false;
  if (t.pages === 'productos' && !path.startsWith('/producto')) return false;
  if (t.audience === 'nuevos' && isCustomer) return false;
  try {
    if (localStorage.getItem('nx-form-done-' + form.id)) return false;
    const seen = +localStorage.getItem('nx-form-seen-' + form.id) || 0;
    if (seen && Date.now() - seen < (t.every ?? 7) * 864e5) return false;
  } catch { /* sin almacenamiento */ }
  return true;
}

export const seedForms = [
  {
    ...blankForm(), id: 'fm-bienvenida', name: 'Bienvenida 10 %', type: 'popup', active: true,
    title: '10 % en tu primera compra', text: 'Déjanos tu WhatsApp y te enviamos el código. Sin spam: máximo una oferta por semana.',
    button: 'Quiero mi 10 %', fields: [newField('name'), { ...newField('phone'), required: true }, newField('birthday'), { ...newField('consent_wa'), required: false }],
    tags: ['formulario', 'bienvenida'], stats: { views: 0, submits: 0, closes: 0 },
  },
  {
    ...blankForm(), id: 'fm-datos', name: 'Completa tus datos', type: 'page', active: true,
    title: 'Completa tus datos', text: 'Así facturamos a tu nombre y te enviamos un regalo en tu cumpleaños.',
    button: 'Guardar mis datos', success: '¡Gracias, {{nombre}}! Ya actualizamos tus datos.',
    fields: [newField('name'), { ...newField('phone'), required: true }, newField('email'), { ...newField('document'), required: true }, newField('birthday'), newField('city'), { ...newField('radio'), label: '¿Cómo prefieres tu café?', options: ['En grano', 'Molido', 'Cápsulas'] }],
    offer: { on: false, pct: 10, days: 7 }, tags: ['datos-completos'], stats: { views: 0, submits: 0, closes: 0 },
  },
  {
    ...blankForm(), id: 'fm-mayoristas', name: 'Mayoristas y empresas', type: 'inline', active: true,
    title: 'Precios para empresas y cafeterías', text: 'Cuéntanos de tu negocio y un asesor te escribe hoy.',
    button: 'Quiero precios mayoristas', success: 'Gracias, {{nombre}}. Un asesor te escribe por WhatsApp hoy mismo.',
    fields: [newField('name'), { ...newField('phone'), required: true }, newField('email'), { ...newField('document'), label: 'NIT o cédula' }, { ...newField('text'), label: 'Empresa' }, { ...newField('select'), label: 'Compra mensual aproximada', options: ['Menos de 10 kg', '10 a 50 kg', 'Más de 50 kg'] }],
    offer: { on: false, pct: 10, days: 7 }, tags: ['mayorista-lead'], stats: { views: 0, submits: 0, closes: 0 },
  },
];
