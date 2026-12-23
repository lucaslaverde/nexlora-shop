// Botón flotante de descuento (abajo a la izquierda, como los «discount teaser» de Shopify).
// Ajuste: settings.discountButton = { active, discountId, label, title, text }.
// Solo se muestra si el descuento elegido está vivo (activo, empezó, no venció, no se agotó y no es personal).

export const liveDiscount = (d, now = Date.now()) => !!d && d.active !== false && !d.personal && !d.contactId
  && !(d.startsAt && Date.parse(d.startsAt) > now) && !(d.endsAt && Date.parse(d.endsAt) < now)
  && !(d.limit && (d.uses || 0) >= d.limit);

const pct = v => `${Number(v) || 0} %`;
// Texto corto de la pestaña si el dueño no escribió uno.
export function shortLabel(d, money) {
  if (!d) return 'Descuento';
  if (d.type === 'porcentaje') return `${pct(d.value)} OFF`;
  if (d.type === 'fijo') return `${money ? money(d.value) : d.value} OFF`;
  if (d.type === 'envio') return 'Envío gratis';
  if (d.type === 'bxgy') return Number(d.value ?? 100) >= 100 ? `${(Number(d.buyQty) || 1) + (Number(d.getQty) || 1)}x${Number(d.buyQty) || 1}` : 'Promo';
  if (d.type === 'escalonado') return `Hasta ${pct(Math.max(0, ...(d.tiers || []).map(t => +t.pct || 0)))}`;
  return 'Descuento';
}

// Lo que se publica en la tienda: ya resuelto (el público no ve la lista de códigos).
export function bakeButton(cfg, discounts, money) {
  if (!cfg?.active || !cfg.discountId) return null;
  const d = (discounts || []).find(x => x.id === cfg.discountId);
  if (!liveDiscount(d)) return null;
  return {
    active: true, discountId: d.id, code: d.auto || d.type === 'escalonado' ? '' : String(d.code || '').toUpperCase(),
    auto: !!(d.auto || d.type === 'escalonado'), endsAt: d.endsAt || null,
    label: (cfg.label || '').trim() || shortLabel(d, money),
    title: (cfg.title || '').trim() || (d.title || 'Tenemos un descuento para ti'),
    text: (cfg.text || '').trim(),
  };
}

// En la tienda: si están los descuentos (demo o panel), se revisa en vivo; si no, se usa lo publicado.
export function buttonFor(settings, discounts, money) {
  const cfg = settings?.discountButton;
  if (!cfg?.active) return null;
  if ((discounts || []).some(x => x.id === cfg.discountId && (x.code || x.auto || x.type === 'escalonado'))) return bakeButton(cfg, discounts, money);
  if (cfg.endsAt && Date.parse(cfg.endsAt) < Date.now()) return null;
  return cfg.code || cfg.auto ? cfg : null;
}
