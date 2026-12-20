// Motor comercial: UNA sola fuente de verdad para precios, descuentos, envío, contraentrega,
// riesgo y ganancia. Lo usan la tienda, el carrito, el checkout, el asistente de chat y el CRM.
// Lección aplicada: "mostrar y cobrar son dos sistemas" en Shopify; aquí es el mismo cálculo.

export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

const isLive = (d, now = Date.now()) => d.active && (!d.startsAt || new Date(d.startsAt).getTime() <= now) && (!d.endsAt || new Date(d.endsAt).getTime() >= now);

// ---------- Descuento escalonado (automático, por colección) ----------
export function liveTierDiscounts(state, now = Date.now()) {
  return (state.discounts || []).filter(d => d.type === 'escalonado' && isLive(d, now));
}
export function tierFor(d, qty) {
  let best = null;
  for (const t of [...(d.tiers || [])].sort((a, b) => a.qty - b.qty)) if (qty >= t.qty) best = t;
  return best;
}
export function nextTier(d, qty) {
  return [...(d.tiers || [])].sort((a, b) => a.qty - b.qty).find(t => t.qty > qty) || null;
}
// Para tarjetas y ficha: qué descuento tendría este producto si se lleva `qty` (sumando lo que ya hay en el carrito).
export function productTier(state, product, qtyInCart = 0) {
  const d = liveTierDiscounts(state).find(x => (x.collections || []).includes(product.collection));
  if (!d) return null;
  const qty = Math.max(1, qtyInCart);
  const t = tierFor(d, qty);
  const n = nextTier(d, qtyInCart);
  return { discount: d, tier: t, next: n, price: t ? Math.round(product.price * (1 - t.pct / 100)) : product.price, best: Math.max(...d.tiers.map(x => x.pct)) };
}

// ---------- Envío por departamento ----------
export function shippingQuote(state, department, subtotalAfterDiscounts, method = 'envio') {
  const sh = state.settings.shipping;
  if (!sh) { const r = state.settings.shippingRates?.[0]; return { price: r ? (r.freeFrom && subtotalAfterDiscounts >= r.freeFrom ? 0 : r.price) : 0, label: r?.name || 'Envío', days: '' }; }
  if (method === 'recoger' && sh.pickup?.enabled) return { price: 0, label: sh.pickup.name, days: 'Listo en 24 h', zone: null };
  const zone = sh.zones.find(z => z.departments.includes(department));
  const base = zone ? zone.price : sh.restPrice;
  const free = !!(sh.freeFrom && subtotalAfterDiscounts >= sh.freeFrom && !zone?.noFree);
  return { price: free ? 0 : base, base, free, label: zone ? zone.name : 'Resto del país', days: zone ? zone.days : sh.restDays, zone, carrier: (zone ? zone.carrier : sh.restCarrier) || '' };
}

// ---------- Contraentrega ----------
// minTotal y fee (recargo que paga el cliente) son opcionales: si no existen, todo funciona como antes.
export function codAvailability(state, department, total) {
  const c = state.settings.cod;
  if (!c?.enabled) return { ok: false, why: 'La tienda no ofrece pago contra entrega.' };
  if (department && c.blockedDepartments?.includes(department)) return { ok: false, why: `No hay pago contra entrega en ${department}.` };
  if (c.maxTotal && total > c.maxTotal) return { ok: false, why: `Contra entrega solo hasta ${fmt(c.maxTotal)}.` };
  if (c.minTotal && total < c.minTotal) return { ok: false, why: `Contra entrega desde ${fmt(c.minTotal)}.` };
  return { ok: true, fee: Number(c.fee) || 0 };
}
const fmt = n => '$' + Math.round(n).toLocaleString('es-CO');

// ---------- Código de descuento ----------
export function findCode(state, code) {
  const c = norm(code).toUpperCase();
  return (state.discounts || []).find(d => d.code && d.code.toUpperCase() === c);
}
export function validateCode(state, d, { subtotal, contactId } = {}) {
  if (!d) return 'Código no válido';
  if (!d.active) return 'Este código ya no está activo';
  if (d.endsAt && new Date(d.endsAt).getTime() < Date.now()) return 'Este código ya venció';
  if (d.startsAt && new Date(d.startsAt).getTime() > Date.now()) return 'Este código todavía no empieza';
  if (subtotal < (d.minSubtotal || 0)) return `Mínimo de compra ${fmt(d.minSubtotal)}`;
  if (d.limit && d.uses >= d.limit) return 'Este código ya se usó';
  if (d.contactId && contactId && d.contactId !== contactId) return 'Este código es personal de otra persona';
  return null;
}

// ---------- Alcance de un descuento (todo / colecciones / productos) ----------
// Las colecciones cuentan por la colección principal y las manuales (`collections`); el servidor hace igual.
export function lineIn(d, l) {
  const sc = d.scope || 'todo'; const t = d.targets || [];
  if (sc === 'productos') return t.includes(l.p.id);
  if (sc === 'colecciones') return t.includes(l.p.collection) || (l.p.collections || []).some(c => t.includes(c));
  return true;
}
// Unidades que exige el descuento: el mínimo, y en «lleva X y llévate Y» al menos X + Y.
export const needUnits = d => Math.max(Number(d.minQty) || 0, d.type === 'bxgy' ? (Number(d.buyQty) || 1) + (Number(d.getQty) || 1) : 0);
// Cuánto descuenta una regla sobre el carrito. Si hay escalonado no combinable, esas líneas no cuentan.
export function ruleAmount(d, lines, tierLines = {}, nonComb = false) {
  const elig = lines.filter(l => lineIn(d, l) && !(nonComb && tierLines[l.key || l.p.id]));
  const base = elig.reduce((s, l) => s + l.p.price * l.qty - (tierLines[l.key || l.p.id] || 0), 0);
  const units = elig.reduce((s, l) => s + l.qty, 0);
  const need = needUnits(d);
  if (units < need) return { amount: 0, units, need, base };
  let amount = 0;
  if (d.type === 'porcentaje') amount = Math.round(base * d.value / 100);
  if (d.type === 'fijo') amount = Math.min(base, d.value);
  if (d.type === 'bxgy') {
    const buy = Number(d.buyQty) || 1, get = Number(d.getQty) || 1;
    const free = Math.floor(units / (buy + get)) * get;
    const prices = elig.flatMap(l => Array(l.qty).fill(l.p.price)).sort((a, b) => a - b).slice(0, free);
    amount = Math.min(base, Math.round(prices.reduce((a, b) => a + b, 0) * (d.value ?? 100) / 100));
  }
  return { amount, units, need, base };
}
const usedBy = (state, d, contactId) => {
  if (!contactId) return false;
  const c = (state.customers || []).find(x => x.id === contactId);
  const same = o => o.customerId === contactId || (c && o.customer && ((c.email && o.customer.email === c.email) || (c.phone && o.customer.phone === c.phone)));
  return (state.orders || []).some(o => o.code && o.code.toUpperCase() === d.code.toUpperCase() && o.payment !== 'cancelado' && same(o));
};
export const AUTO_TYPES = ['porcentaje', 'fijo', 'bxgy'];
export const liveAuto = (state, now = Date.now()) => (state.discounts || []).filter(d => d.auto && AUTO_TYPES.includes(d.type) && isLive(d, now));
export const liveAutoShip = (state, now = Date.now()) => (state.discounts || []).filter(d => d.auto && d.type === 'envio' && isLive(d, now));

// ---------- Clases y combinaciones (como en Shopify) ----------
// Cada descuento es de una clase: producto, pedido o envío. `combinesWith` dice con qué clases se suma.
// Un descuento guardado antes de existir `combinesWith` se combina con todo (así funcionaba).
export const dClass = d => d.type === 'envio' ? 'envio' : d.type === 'escalonado' || d.type === 'bxgy' || (d.scope && d.scope !== 'todo') ? 'producto' : 'pedido';
export const CLASS_LABEL = { producto: 'Descuento en productos', pedido: 'Descuento en el pedido', envio: 'Envío gratis' };
const allows = (a, b) => !a.combinesWith || !!a.combinesWith[dClass(b)];
export const combines = (a, b) => !a || !b || (allows(a, b) && allows(b, a));

// ---------- Variantes (color, talla, presentación…) ----------
// Una línea del carrito es producto + variante. `p` queda con el precio, stock, imagen y título
// de la variante, pero conserva el id y la colección del producto (para descuentos y reportes).
export const variantLabel = v => (v ? Object.values(v.options || {}).join(' / ') : '');
export const lineKey = (productId, variantId) => productId + (variantId ? '::' + variantId : '');
export function resolveLine(state, item) {
  const base = state.products.find(p => p.id === item.productId);
  if (!base) return null;
  const v = item.variantId ? (base.variants || []).find(x => x.id === item.variantId) : null;
  if (item.variantId && !v) return null;
  const p = v ? { ...base, price: v.price, compareAt: v.compareAt ?? base.compareAt, stock: v.stock, image: v.image || base.image, sku: v.sku || base.sku, title: `${base.title} · ${variantLabel(v)}`, baseTitle: base.title, variantId: v.id } : base;
  return { ...item, key: lineKey(item.productId, item.variantId), p, qty: item.qty };
}
export const hasVariants = p => (p.variants || []).length > 0;
export function priceRange(p) {
  if (!hasVariants(p)) return { min: p.price, max: p.price };
  const ps = p.variants.map(v => v.price);
  return { min: Math.min(...ps), max: Math.max(...ps) };
}
export const totalStock = p => (hasVariants(p) ? p.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0) : p.stock);
export const firstAvailable = p => (hasVariants(p) ? (p.variants.find(v => v.stock > 0) || p.variants[0]) : null);
// Todas las combinaciones de opciones, conservando precio/stock de las variantes que ya existían.
export function buildVariants(options, old = [], basePrice = 0) {
  const opts = options.filter(o => o.name && o.values.length);
  if (!opts.length) return [];
  let combos = [{}];
  for (const o of opts) combos = combos.flatMap(c => o.values.map(v => ({ ...c, [o.name]: v })));
  return combos.map(c => {
    const prev = old.find(v => opts.every(o => v.options?.[o.name] === c[o.name]));
    return prev ? { ...prev, options: c } : { id: 'v_' + Math.random().toString(36).slice(2, 9), options: c, price: basePrice, compareAt: null, stock: 0, sku: '', image: '' };
  });
}

// ---------- Precio del carrito (todo junto) ----------
// lines: [{ key, p: producto o variante resuelta, qty }]  ·  opts: { code, department, method, pay }
export function priceCart(state, lines, opts = {}) {
  const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  // 1) Escalonado: cuenta las unidades de TODAS las colecciones del descuento juntas.
  let tierDiscount = 0; const tierLines = {}; const tierInfo = [];
  for (const d of liveTierDiscounts(state)) {
    const elig = lines.filter(l => d.collections.includes(l.p.collection));
    const units = elig.reduce((s, l) => s + l.qty, 0);
    if (!units) continue;
    const t = tierFor(d, units); const n = nextTier(d, units);
    tierInfo.push({ discount: d, units, tier: t, next: n, missing: n ? n.qty - units : 0 });
    if (!t) continue;
    for (const l of elig) {
      const k = l.key || l.p.id;
      const off = Math.round(l.p.price * l.qty * t.pct / 100);
      if (off > (tierLines[k] || 0)) { tierDiscount += off - (tierLines[k] || 0); tierLines[k] = off; }
    }
  }
  const anyNonCombinable = tierInfo.some(x => x.tier && !x.discount.combinable);
  // 2) Promoción automática (sin código): se aplica la que más descuenta. Se suma con los códigos.
  let autoDiscount = 0; let auto = null; let autoHint = null;
  for (const d of liveAuto(state)) {
    if (subtotal < (d.minSubtotal || 0) || (d.limit && d.uses >= d.limit)) continue;
    const r = ruleAmount(d, lines, tierLines, anyNonCombinable);
    if (r.amount > autoDiscount) { autoDiscount = r.amount; auto = d; }
    else if (!r.amount && r.units > 0 && r.need > r.units && (!autoHint || r.need - r.units < autoHint.missing)) autoHint = { discount: d, missing: r.need - r.units };
  }
  if (auto) autoHint = null;
  // 3) Código: si el escalonado no es combinable, el código solo aplica a líneas SIN escalonado
  //    (así no pasa lo de "el código se suma encima del precio rebajado").
  let codeDiscount = 0; let codeError = null; let freeShipping = false; let code = null; let codeNote = '';
  if (opts.code) {
    code = findCode(state, opts.code);
    codeError = validateCode(state, code, { subtotal, contactId: opts.contactId });
    if (!codeError && code.once && usedBy(state, code, opts.contactId)) codeError = 'Ya usaste este código';
    const r = !codeError && ruleAmount(code, lines, tierLines, anyNonCombinable);
    if (r && r.units < r.need) codeError = `Te faltan ${r.need - r.units} producto${r.need - r.units === 1 ? '' : 's'} para usar este código`;
    // Combinaciones: si el código y la promoción automática no se suman, queda la que más ahorra.
    if (!codeError && auto && !combines(auto, code)) {
      if (code.type !== 'envio' && r.amount > autoDiscount) { auto = null; autoDiscount = 0; }
      else codeError = `Este código no se combina con «${auto.title}», que ya está aplicada.`;
    }
    if (!codeError) {
      if (anyNonCombinable && (code.scope || 'todo') === 'todo' && lines.filter(l => !tierLines[l.key || l.p.id]).reduce((s, l) => s + l.p.price * l.qty, 0) < subtotal - tierDiscount) codeNote = 'El código no se suma a los productos que ya tienen descuento escalonado.';
      if (code.type === 'envio') freeShipping = true;
      else codeDiscount = Math.min(r.amount, subtotal - tierDiscount - autoDiscount);
      if (code.type !== 'envio' && codeDiscount === 0) codeNote = r.units === 0 && (code.scope || 'todo') !== 'todo' ? 'Este código no aplica a los productos del carrito.' : 'Este código no aplica a productos que ya tienen descuento.';
    }
  }
  // 4) Envío gratis automático (por monto mínimo y, si se eligen, solo en ciertos departamentos).
  let autoShip = null;
  if (!freeShipping && opts.method !== 'recoger') {
    const okCode = codeError ? null : code;
    autoShip = liveAutoShip(state).find(d => subtotal >= (d.minSubtotal || 0) && !(d.limit && d.uses >= d.limit)
      && (!(d.shipDepartments || []).length || d.shipDepartments.includes(opts.department)) && combines(d, auto) && combines(d, okCode)) || null;
    if (autoShip) freeShipping = true;
  }
  const afterDiscounts = subtotal - tierDiscount - autoDiscount - codeDiscount;
  const ship = shippingQuote(state, opts.department, afterDiscounts, opts.method);
  const shipping = freeShipping ? 0 : ship.price;
  let total = Math.max(0, afterDiscounts + shipping);
  const cod = codAvailability(state, opts.department, total);
  // Recargo de contra entrega: solo si el cliente elige pagar al recibir.
  const codFee = opts.pay === 'contraentrega' && cod.ok ? cod.fee || 0 : 0;
  total += codFee;
  return { subtotal, tierDiscount, tierLines, tierInfo, autoDiscount, auto, autoHint, autoShip, codeDiscount, code: codeError ? null : code, codeError, codeNote, shipping, ship, codFee, total, cod, discount: tierDiscount + autoDiscount + codeDiscount };
}

// ---------- Riesgo de un pedido contra entrega ----------
// Señales simples y explicables; cada una suma puntos. Bajo < 30 ≤ medio < 60 ≤ alto.
export function orderRisk(state, order) {
  const reasons = [];
  const add = (pts, why) => reasons.push({ pts, why });
  const c = state.customers.find(x => x.id === order.customerId);
  const others = state.orders.filter(o => o.customerId === order.customerId && o.id !== order.id);
  const paidBefore = others.filter(o => o.payment === 'pagado').length;
  if (!paidBefore) add(20, 'Cliente nuevo: sin compras pagadas antes');
  if (others.some(o => o.codStatus === 'rechazado')) add(40, 'Ya rechazó un pedido contra entrega');
  const digits = String(c?.phone || order.phone || '').replace(/\D/g, '');
  if (!/^(57)?3\d{9}$/.test(digits)) add(25, 'Celular incompleto o no colombiano');
  const addr = String(order.address || '');
  if (addr.length < 10 || !/\d/.test(addr)) add(15, 'Dirección corta o sin número');
  const avg = state.orders.length ? state.orders.reduce((s, o) => s + o.total, 0) / state.orders.length : 0;
  if (avg && order.total > avg * 2) add(15, 'Monto muy por encima del ticket promedio');
  const h = new Date(order.createdAt).getHours();
  if (h < 6) add(10, 'Pedido de madrugada');
  if (state.settings.cod?.blockedDepartments?.includes(order.department)) add(30, 'Departamento con entregas difíciles');
  const score = Math.min(100, reasons.reduce((s, r) => s + r.pts, 0));
  return { score, level: score >= 60 ? 'alto' : score >= 30 ? 'medio' : 'bajo', reasons };
}

// ---------- Ganancia real de un pedido ----------
// Ventas − costo de productos − envío que paga la tienda − pasarela − recaudo contraentrega − devoluciones esperadas.
export function orderProfit(state, order) {
  const P = state.settings.profit || {};
  const cost = order.items.reduce((s, i) => s + (state.products.find(p => p.id === i.productId)?.cost || 0) * i.qty, 0);
  const zoneShip = shippingQuote(state, order.department, 0).base ?? order.shipping;
  const shippingPaidByStore = Math.max(0, (zoneShip || 0) - (order.shipping || 0));
  const isCod = order.paymentMethod === 'contraentrega';
  const gateway = isCod ? 0 : Math.round(order.total * (P.gatewayPct || 0) / 100 + (P.gatewayFixed || 0));
  const codFee = isCod ? (state.settings.cod?.feeToStore || 0) : 0;
  const returns = isCod ? Math.round(((P.returnRatePct || 0) / 100) * ((zoneShip || 0) + (P.returnShippingCost || 0))) : 0;
  const revenue = order.total - (order.shipping || 0);
  const profit = revenue - cost - shippingPaidByStore - gateway - codFee - returns;
  return { revenue, cost, shippingPaidByStore, gateway, codFee, returns, profit, margin: revenue ? profit / revenue : 0 };
}

// ---------- Atribución (último clic en anuncio, 7 días) ----------
export const ATTRIBUTION_DAYS = 7;
export function attributedSource(order) {
  const u = order.utm;
  if (!u?.source) return null;
  const age = (new Date(order.createdAt) - new Date(u.at || order.createdAt)) / 864e5;
  return age <= ATTRIBUTION_DAYS ? u : null;
}
export const sourceLabel = s => ({ meta: 'Meta', facebook: 'Meta', instagram: 'Meta', ig: 'Meta', fb: 'Meta', google: 'Google', tiktok: 'TikTok', whatsapp: 'WhatsApp', email: 'Email' }[norm(s)] || (s ? s[0].toUpperCase() + s.slice(1) : 'Directo'));
