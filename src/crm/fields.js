// Datos del cliente: documento de identidad (Colombia), perfil completo y grupos RFM.
// Lo usan el checkout, los formularios, la ficha del cliente, los filtros y los tableros.

export const DOC_TYPES = [
  { id: 'CC', label: 'Cédula de ciudadanía' },
  { id: 'CE', label: 'Cédula de extranjería' },
  { id: 'NIT', label: 'NIT (empresa)' },
  { id: 'TI', label: 'Tarjeta de identidad' },
  { id: 'PP', label: 'Pasaporte' },
  { id: 'PPT', label: 'Permiso de protección temporal' },
];
export const docLabel = id => DOC_TYPES.find(d => d.id === id)?.label || id;

// Dígito de verificación del NIT (algoritmo de la DIAN).
export function nitDV(base) {
  const w = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const d = String(base).replace(/\D/g, '').split('').reverse();
  const s = d.reduce((a, x, i) => a + Number(x) * w[i], 0) % 11;
  return s > 1 ? 11 - s : s;
}

// Devuelve '' si está bien o el motivo si no.
export function checkDoc(type, number) {
  const n = String(number || '').trim();
  if (!n) return 'Escribe el número de documento.';
  if (type === 'PP') return /^[A-Za-z0-9]{5,15}$/.test(n) ? '' : 'El pasaporte lleva de 5 a 15 letras o números.';
  if (type === 'NIT') {
    const m = n.replace(/[.\s]/g, '').match(/^(\d{8,10})(?:-?(\d))?$/);
    if (!m) return 'El NIT lleva 9 o 10 números (con o sin dígito de verificación).';
    if (m[2] !== undefined && nitDV(m[1]) !== Number(m[2])) return `El dígito de verificación no coincide (debería ser ${nitDV(m[1])}).`;
    return '';
  }
  const d = n.replace(/[.\s]/g, '');
  if (!/^\d+$/.test(d)) return 'Solo números, sin puntos ni letras.';
  if (type === 'CC' && (d.length < 6 || d.length > 10)) return 'La cédula lleva entre 6 y 10 números.';
  if ((type === 'CE' || type === 'PPT') && (d.length < 6 || d.length > 12)) return 'Revisa el número: lleva entre 6 y 12 números.';
  if (type === 'TI' && (d.length < 10 || d.length > 11)) return 'La tarjeta de identidad lleva 10 u 11 números.';
  return '';
}
export const cleanDoc = (type, n) => { const s = String(n || '').trim().replace(/[.\s]/g, ''); return type === 'NIT' && /^\d{9,10}$/.test(s) ? s : s.toUpperCase(); };
export const fmtDoc = c => (c?.docNumber ? `${c.docType || 'CC'} ${String(c.docNumber).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}` : '');

export const emailOk = e => /^\S+@\S+\.\S+$/.test(String(e || '').trim());
export const phoneDigits = p => String(p || '').replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '');
export const phoneOk = p => /^3\d{9}$/.test(phoneDigits(p)) || phoneDigits(p).length >= 10;

// Qué tan completo está el perfil (para saber a quién pedirle datos).
export const PROFILE_FIELDS = [
  ['name', 'Nombre', c => c.name && !/^(sin nombre|usuario)/i.test(c.name)],
  ['phone', 'Celular', c => phoneOk(c.phone)],
  ['email', 'Correo', c => emailOk(c.email)],
  ['doc', 'Documento', c => !!c.docNumber],
  ['city', 'Ciudad', c => !!c.city],
  ['birthday', 'Cumpleaños', c => !!c.birthday],
  ['address', 'Dirección', c => !!(c.addresses?.[0]?.address || c.address)],
];
export function profile(c) {
  const have = PROFILE_FIELDS.filter(([, , t]) => t(c));
  return { pct: Math.round((have.length / PROFILE_FIELDS.length) * 100), missing: PROFILE_FIELDS.filter(([, , t]) => !t(c)).map(([k, l]) => ({ key: k, label: l })) };
}

// Cumpleaños dentro de los próximos `days` días (o este mes con days = 'mes').
export function birthdaySoon(c, days = 30) {
  if (!c.birthday) return false;
  const [, m, d] = c.birthday.split('-').map(Number);
  const now = new Date();
  if (days === 'mes') return m === now.getMonth() + 1;
  let next = new Date(now.getFullYear(), m - 1, d);
  if (next < new Date(now.getFullYear(), now.getMonth(), now.getDate())) next = new Date(now.getFullYear() + 1, m - 1, d);
  return (next - now) / 864e5 <= days;
}

// ---------- RFM (recencia, frecuencia, monto) como los grupos de Shopify ----------
// Puntaje 1-5 por quintiles de los compradores; solo cuentan pedidos pagados (ventas reales).
export const RFM_GROUPS = {
  campeones: { label: 'Campeones', color: '#16a34a', tip: 'Compran seguido, hace poco y gastan más. Cuídalos: acceso anticipado y regalos.' },
  leales: { label: 'Leales', color: '#22c55e', tip: 'Compran con frecuencia. Ofréceles el siguiente nivel (paquetes, suscripción).' },
  prometedores: { label: 'Prometedores', color: '#0ea5e9', tip: 'Compraron hace poco. Lleva la segunda compra con un código de recompra.' },
  nuevos: { label: 'Nuevos', color: '#6366f1', tip: 'Primera compra reciente. Bienvenida y postventa.' },
  en_riesgo: { label: 'En riesgo', color: '#f59e0b', tip: 'Eran buenos clientes y se están enfriando. Escríbeles ya.' },
  no_perder: { label: 'No los pierdas', color: '#ef4444', tip: 'Gastaron mucho pero hace tiempo no vuelven. Llamada o descuento fuerte.' },
  dormidos: { label: 'Dormidos', color: '#94a3b8', tip: 'Una compra, hace mucho. Campaña de reactivación barata.' },
  necesitan_atencion: { label: 'Necesitan atención', color: '#a855f7', tip: 'Término medio. Recomendaciones personalizadas.' },
};
const quint = (arr, v, desc = false) => { if (!arr.length) return 3; const i = arr.filter(x => (desc ? x > v : x < v)).length; return Math.min(5, 1 + Math.floor((i / arr.length) * 5)); };
export function rfmMap(state) {
  const by = {};
  for (const o of state.orders) {
    if (o.payment !== 'pagado' || !o.customerId) continue;
    const b = (by[o.customerId] ||= { n: 0, m: 0, last: 0 });
    b.n++; b.m += o.total; b.last = Math.max(b.last, new Date(o.createdAt).getTime());
  }
  const ids = Object.keys(by);
  const days = ids.map(id => (Date.now() - by[id].last) / 864e5);
  const ns = ids.map(id => by[id].n), ms = ids.map(id => by[id].m);
  const out = {};
  ids.forEach((id, k) => {
    const r = quint(days, days[k], true), f = by[id].n >= 4 ? 5 : by[id].n === 3 ? 4 : by[id].n === 2 ? 3 : quint(ns, ns[k]) > 3 ? 2 : 1, m = quint(ms, ms[k]);
    const fm = (f + m) / 2;
    const group = r >= 4 && fm >= 4 ? 'campeones' : r >= 3 && fm >= 3 ? 'leales' : r >= 4 && by[id].n === 1 ? 'nuevos' : r >= 4 ? 'prometedores' : r <= 2 && fm >= 4 ? 'no_perder' : r <= 2 && fm >= 2.5 ? 'en_riesgo' : r <= 2 ? 'dormidos' : 'necesitan_atencion';
    out[id] = { r, f, m, group, orders: by[id].n, spent: by[id].m, days: Math.round(days[k]) };
  });
  return out;
}
