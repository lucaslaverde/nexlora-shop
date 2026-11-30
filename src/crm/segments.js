// Segmentos de clientes: reglas simples que se combinan con «todas» o «alguna».
// Se evalúan en vivo sobre los contactos, pedidos y eventos de la tienda.
import { norm } from '../commerce/pricing.js';

export const FIELDS = {
  total_pagado: { label: 'Total pagado', type: 'number', ops: ['>=', '<='], unit: '$' },
  pedidos: { label: 'Número de pedidos', type: 'number', ops: ['>=', '<=', '='] },
  dias_ultimo_pedido: { label: 'Días desde su último pedido', type: 'number', ops: ['>=', '<='] },
  dias_registro: { label: 'Días desde que llegó', type: 'number', ops: ['<=', '>='] },
  sin_compras: { label: 'Nunca ha comprado', type: 'bool', ops: ['es'] },
  departamento: { label: 'Departamento (último pedido)', type: 'text', ops: ['es', 'no es'] },
  ciudad: { label: 'Ciudad', type: 'text', ops: ['es', 'contiene'] },
  etiqueta: { label: 'Etiqueta', type: 'text', ops: ['tiene', 'no tiene'] },
  acepta_marketing: { label: 'Acepta marketing', type: 'bool', ops: ['es'] },
  tiene_whatsapp: { label: 'Tiene WhatsApp', type: 'bool', ops: ['es'] },
  origen: { label: 'Origen', type: 'text', ops: ['contiene'] },
  compro_producto: { label: 'Compró el producto', type: 'product', ops: ['sí', 'no'] },
  canal: { label: 'Compró por el canal', type: 'text', ops: ['es'] },
};

const DAY = 864e5;
export function contactFacts(state, c) {
  const os = state.orders.filter(o => o.customerId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const paid = os.filter(o => o.payment === 'pagado');
  return {
    total_pagado: paid.reduce((s, o) => s + o.total, 0),
    pedidos: os.length,
    dias_ultimo_pedido: os[0] ? Math.floor((Date.now() - new Date(os[0].createdAt)) / DAY) : null,
    dias_registro: c.createdAt ? Math.floor((Date.now() - new Date(c.createdAt)) / DAY) : null,
    sin_compras: os.length === 0,
    departamento: os[0]?.department || '',
    ciudad: c.city || os[0]?.city || '',
    etiquetas: c.tags || [],
    acepta_marketing: !!c.marketing,
    tiene_whatsapp: String(c.phone || '').replace(/\D/g, '').length >= 10,
    origen: c.source || '',
    productos: new Set(os.flatMap(o => o.items.map(i => i.productId))),
    canales: new Set(os.map(o => o.channel)),
  };
}

export function matchRule(f, r) {
  const v = r.value;
  switch (r.field) {
    case 'total_pagado': case 'pedidos': case 'dias_ultimo_pedido': case 'dias_registro': {
      const x = f[r.field]; if (x == null) return false;
      return r.op === '>=' ? x >= +v : r.op === '<=' ? x <= +v : x === +v;
    }
    case 'sin_compras': case 'acepta_marketing': case 'tiene_whatsapp': return f[r.field] === (v === true || v === 'true' || v === 'sí');
    case 'departamento': return r.op === 'es' ? norm(f.departamento) === norm(v) : norm(f.departamento) !== norm(v);
    case 'ciudad': return r.op === 'es' ? norm(f.ciudad) === norm(v) : norm(f.ciudad).includes(norm(v));
    case 'etiqueta': { const has = f.etiquetas.some(t => norm(t) === norm(v)); return r.op === 'tiene' ? has : !has; }
    case 'origen': return norm(f.origen).includes(norm(v));
    case 'compro_producto': return r.op === 'sí' ? f.productos.has(v) : !f.productos.has(v);
    case 'canal': return [...f.canales].some(c => norm(c) === norm(v));
    default: return false;
  }
}

export function segmentMembers(state, seg) {
  if (!seg?.rules?.length) return [...state.customers];
  return state.customers.filter(c => {
    const f = contactFacts(state, c);
    const res = seg.rules.map(r => matchRule(f, r));
    return seg.match === 'alguna' ? res.some(Boolean) : res.every(Boolean);
  });
}

export function describeRule(state, r) {
  const F = FIELDS[r.field]; if (!F) return '?';
  let val = r.value;
  if (F.type === 'bool') val = (r.value === true || r.value === 'true' || r.value === 'sí') ? 'sí' : 'no';
  if (F.type === 'product') val = state.products.find(p => p.id === r.value)?.title || r.value;
  if (r.field === 'total_pagado') val = '$' + Number(r.value || 0).toLocaleString('es-CO');
  return `${F.label} ${r.op} ${val}`;
}

export const seedSegments = [
  { id: 'sg1', name: 'Clientes VIP (más de $300.000 pagados)', match: 'todas', rules: [{ field: 'total_pagado', op: '>=', value: 300000 }] },
  { id: 'sg2', name: 'Leads que aún no compran', match: 'todas', rules: [{ field: 'sin_compras', op: 'es', value: true }] },
  { id: 'sg3', name: 'Para recompra (25+ días sin pedir)', match: 'todas', rules: [{ field: 'dias_ultimo_pedido', op: '>=', value: 25 }, { field: 'acepta_marketing', op: 'es', value: true }] },
  { id: 'sg4', name: 'Antioquia con WhatsApp', match: 'todas', rules: [{ field: 'departamento', op: 'es', value: 'Antioquia' }, { field: 'tiene_whatsapp', op: 'es', value: true }] },
];

export const seedCampaigns = [];
