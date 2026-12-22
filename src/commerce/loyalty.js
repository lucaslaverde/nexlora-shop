// Tarjeta de sellos (como la de Devier): 1 sello por compra pagada que incluya productos de las colecciones
// que suman. Con N compras se desbloquea un premio para la compra siguiente. Los sellos valen X meses
// desde la primera compra de la tarjeta.
import { issueCode } from '../crm/engine.js';

export const LOYALTY_DEFAULT = {
  name: 'Tarjeta de sellos', total: 7, months: 12, collections: [], color: '#b3121f',
  rewards: [
    { after: 2, type: 'porcentaje', value: 10 },
    { after: 4, type: 'porcentaje', value: 20 },
    { after: 6, type: 'regalo', text: 'Lleva 2 y el de menor precio sale gratis' },
  ],
};
export const loyaltyCfg = state => ({ ...LOYALTY_DEFAULT, ...(state.apps?.sellos || {}) });
export const rewardText = r => (r.type === 'regalo' ? (r.text || 'Un regalo') : `${r.value}% de descuento`);

const norm = e => String(e || '').trim().toLowerCase();
const inCols = (state, cfg, i) => { const p = (state.products || []).find(x => x.id === i.productId); return !!p && (cfg.collections.includes(p.collection) || (p.collections || []).some(c => cfg.collections.includes(c))); };
const counts = (state, cfg, o) => o.payment === 'pagado' && o.status !== 'cancelado' && (!cfg.collections?.length || (o.items || []).some(i => inCols(state, cfg, i)));

// Estado de la tarjeta de un cliente (por correo).
export function loyaltyFor(state, email) {
  const cfg = loyaltyCfg(state);
  const e = norm(email);
  if (!e) return null;
  const customer = (state.customers || []).find(c => norm(c.email) === e);
  if (!customer) return { cfg, count: 0, reward: null, next: cfg.rewards[0] || null, customer: null, code: '', used: false, expires: null };
  const mine = (state.orders || []).filter(o => o.customerId === customer.id && counts(state, cfg, o))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const start = mine[0] ? Date.parse(mine[0].createdAt) : 0;
  const valid = start ? mine.filter(o => Date.parse(o.createdAt) - start <= cfg.months * 30.4 * 864e5) : [];
  const count = Math.min(cfg.total, valid.length);
  const reward = cfg.rewards.find(r => r.after === count) || null;
  const next = cfg.rewards.find(r => r.after > count) || null;
  const issued = reward && customer && (state.discounts || []).find(d => d.origin === 'sellos:' + reward.after && d.contactId === customer.id && (!start || Date.parse(d.createdAt) >= start));
  return { cfg, count, reward, next, customer, code: issued?.code || '', used: !!issued && (issued.uses || 0) > 0, expires: start ? new Date(start + cfg.months * 30.4 * 864e5).toISOString() : null };
}

// Activa el premio que le toca: crea su código personal (90 días) y lo devuelve.
export function claimLoyalty(st, email) {
  const L = loyaltyFor(st, email);
  if (!L?.reward || !L.customer) return '';
  if (L.code) return L.code;
  const r = L.reward;
  const code = issueCode(st, { kind: r.type === 'regalo' ? 'bxgy' : r.type, value: r.type === 'regalo' ? 100 : r.value, days: 90, contactId: L.customer.id, origin: 'sellos:' + r.after, prefix: 'SELLO' });
  const d = st.discounts.find(x => x.code === code);
  if (d && L.cfg.collections?.length) { d.scope = 'colecciones'; d.targets = [...L.cfg.collections]; }
  if (d && r.type === 'regalo') { d.buyQty = 1; d.getQty = 1; }
  return code;
}
