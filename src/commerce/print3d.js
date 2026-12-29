// Impresión 3D: cuánto cuesta de verdad imprimir una pieza y cuánto cobrar.
// Costo = filamento (gramos × precio del material, con margen de fallos) + luz (horas × vatios × kWh)
//       + desgaste de la máquina (boquilla, cama, correas) por hora + mano de obra de acabado.
// La misma fórmula alimenta el costo de cada producto en el panel y el cotizador de la tienda.

export const MATERIALS = {
  PLA: { label: 'PLA', hint: 'El más usado: decoración, figuras y regalos. No para calor ni sol directo.', density: 1.24 },
  'PLA seda': { label: 'PLA seda', hint: 'Brillo metálico (dorado, cobre, plata). Ideal para regalos y lámparas.', density: 1.24 },
  PETG: { label: 'PETG', hint: 'Más resistente al golpe, al agua y al sol. Para piezas de uso diario y exteriores.', density: 1.27 },
  TPU: { label: 'TPU flexible', hint: 'Como caucho: forros, topes, empaques y piezas que se doblan.', density: 1.21 },
};

export const DEFAULT_PRINT3D = {
  currency: 'COP',
  prices: { PLA: 85000, 'PLA seda': 110000, PETG: 95000, TPU: 140000 }, // precio por kilo de cada filamento
  watts: 150,            // consumo promedio de la impresora imprimiendo
  kwh: 900,              // precio del kWh (Colombia, estrato 3-4 aprox.)
  wearHour: 600,         // desgaste por hora (boquillas, cama, correas, repuestos)
  failPct: 10,           // % de material que se pierde en fallos y soportes
  laborMin: 5000,        // acabado mínimo por pieza (quitar soportes, lijar, empacar)
  margin: 60,            // margen que quieres ganar sobre el precio (%)
  minOrder: 15000,       // lo mínimo que cobras por una pieza a medida
  gramsPerHour: 12,      // velocidad típica (para estimar horas si no las sabes)
  printers: 1,           // impresoras trabajando
  hoursPerDay: 18,       // horas de impresión reales por día y por impresora
  finishDays: 0,         // días extra de acabado antes de despachar
  onlyTested: false,     // la tienda muestra solo las piezas que ya imprimiste y quedaron bien
};

const n = v => (Number.isFinite(+v) ? +v : 0);
export const cfg = s => ({ ...DEFAULT_PRINT3D, ...(s?.print3d || {}), prices: { ...DEFAULT_PRINT3D.prices, ...(s?.print3d?.prices || {}) } });

// Costo de UNA pieza. print = { grams, hours, material, labor }
export function printCost(settings, print = {}) {
  const c = cfg(settings);
  const grams = n(print.grams); const hours = print.hours === '' || print.hours == null ? grams / c.gramsPerHour : n(print.hours);
  const perKg = c.prices[print.material || 'PLA'] ?? c.prices.PLA;
  const material = grams * (1 + n(c.failPct) / 100) * perKg / 1000;
  const power = hours * n(c.watts) / 1000 * n(c.kwh);
  const wear = hours * n(c.wearHour);
  const labor = print.labor === '' || print.labor == null ? n(c.laborMin) : n(print.labor);
  const total = material + power + wear + labor;
  return { material: Math.round(material), power: Math.round(power), wear: Math.round(wear), labor: Math.round(labor), hours: Math.round(hours * 10) / 10, total: Math.round(total) };
}

// ---------- Capacidad del taller ----------
// Horas de impresión de una línea (la variante manda; si no hay horas, se estiman por los gramos).
export function itemHours(settings, p, variantId) {
  if (!p || p.physical === false) return 0;
  const v = p.variants?.find(x => x.id === variantId);
  const pr = { ...(p.print || {}), ...(v?.print || {}) };
  return printCost(settings, pr).hours;
}
// Horas que faltan por imprimir: pedidos de los últimos 60 días que siguen «sin preparar».
// En la tienda publicada las calcula el servidor (state.printQueue), porque el público no ve los pedidos.
export function queueHours(state) {
  if (state.printQueue != null) return n(state.printQueue);
  const from = Date.now() - 60 * 864e5;
  return (state.orders || []).filter(o => o.fulfillment === 'sin preparar' && new Date(o.createdAt).getTime() >= from)
    .reduce((s, o) => s + o.items.reduce((a, i) => a + itemHours(state.settings, state.products.find(p => p.id === i.productId), i.variantId) * i.qty, 0), 0);
}
// Días hábiles de taller antes de despachar: cola + lo nuevo, repartido en la capacidad diaria.
export function workshopDays(state, extraHours = 0) {
  const c = cfg(state.settings);
  const perDay = Math.max(1, n(c.printers)) * Math.min(24, Math.max(1, n(c.hoursPerDay)));
  return Math.max(1, Math.ceil((queueHours(state) + n(extraHours)) / perDay)) + Math.max(0, n(c.finishDays));
}

// Precio sugerido para ganar `margin` % sobre el precio (no sobre el costo), redondeado a 900 como en tienda.
export function suggestPrice(cost, margin) {
  const m = Math.min(90, Math.max(0, n(margin)));
  const raw = cost / (1 - m / 100);
  return Math.max(0, Math.ceil(raw / 1000) * 1000 - 100);
}

// Cotizador: estima gramos a partir del tamaño (alto en cm), la forma y el relleno.
export const SHAPES = {
  compacta: { label: 'Figura o llavero', fill: 0.5 },
  normal: { label: 'Pieza funcional (soporte, perilla, repuesto)', fill: 0.35 },
  hueca: { label: 'Hueca (maceta, jarrón, lámpara, caja)', fill: 0 },
};
export const INFILL = { ligero: { label: 'Ligero (decoración)', k: 0.10 }, normal: { label: 'Normal', k: 0.15 }, resistente: { label: 'Resistente (uso mecánico)', k: 0.35 } };
export const SPEED = { normal: { label: 'Normal (5 a 7 días)', k: 1 }, express: { label: 'Express (48 horas)', k: 1.3 } };

// En la tienda publicada esta cuenta la hace el servidor (quote_3d en supabase/schema.sql): si cambias una, cambia la otra.
export function quoteEstimate(settings, q = {}) {
  const c = cfg(settings);
  const h = Math.min(60, Math.max(1, n(q.height) || 10));
  const w = Math.min(60, Math.max(1, n(q.width) || h * 0.6));
  const shape = SHAPES[q.shape] || SHAPES.normal;
  const infill = INFILL[q.infill] || INFILL.normal;
  const mat = Object.prototype.hasOwnProperty.call(MATERIALS, q.material) ? q.material : 'PLA';
  // Como un laminador: paredes (superficie × 1,2 mm) + relleno (volumen × % de relleno).
  // Las piezas huecas (macetas, jarrones, lámparas) son casi solo pared.
  const d = MATERIALS[mat].density;
  let grams;
  if (!shape.fill) grams = (Math.PI * w * h + Math.PI * w * w / 4) * 0.1 * d;
  else { const vol = h * w * w * shape.fill; grams = 6 * Math.pow(vol, 2 / 3) * 0.12 * d + vol * infill.k * d; }
  grams = Math.max(3, Math.round(grams));
  const cost = printCost(settings, { grams, material: mat });
  const qty = Math.min(500, Math.max(1, Math.round(n(q.qty) || 1)));
  // Por volumen se baja el precio por unidad (el acabado y la preparación se reparten).
  const volume = qty >= 50 ? 0.75 : qty >= 20 ? 0.82 : qty >= 10 ? 0.88 : qty >= 5 ? 0.94 : 1;
  const unit = Math.max(c.minOrder, suggestPrice(cost.total, c.margin)) * volume * (SPEED[q.speed]?.k || 1);
  const total = unit * qty;
  const round = v => Math.round(v / 1000) * 1000;
  return { grams, hours: cost.hours, unit: round(unit), low: round(total * 0.85), high: round(total * 1.2), qty, material: mat, days: Math.max(q.speed === 'express' ? 2 : 5, Math.ceil(cost.hours * qty / (q.speed === 'express' ? 22 : 16)) + 1) };
}
