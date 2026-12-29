import { publicPosts } from '../blog.js';
import { restockAt } from '../commerce/restock.js';
import { bakeButton } from '../commerce/discountButton.js';
// Sincronización del panel con la base de datos.
// · Documento del panel (todo menos pedidos) → shop_admin, con control de versión.
// · Pedidos → una fila por pedido (records), porque los clientes los crean desde la tienda.
// · Stock → inventory, ajustado por DIFERENCIA para no pisar las ventas que entran.
// · Tienda publicada (sin costos, clientes ni códigos) → shop_public.
// · Lo que llega de la tienda (pedidos nuevos, leads de juegos, reseñas, carritos) se
//   incorpora al CRM del panel con las mismas reglas del modo demo.
import { addPqr } from '../crm/pqr.js';
import { publicNews } from '../nexo/news.js';
import { applyNewsEvent } from '../nexo/newsStats.js';
import { sb } from './client.js';
import { ensureContact, log, addTag, moveDeal, onOrderCreated, onOrderPaid } from '../crm/engine.js';
import { WOMPI_METHOD } from '../commerce/wompi.js';
import { uid } from '../seed.js';
import { submitQuote } from '../crm/quotes.js';
import { submitForm } from '../crm/forms.js';
import { contactMessage, CONTACT_SOURCE } from '../crm/contact.js';
import { currentShopId, setCurrentShopId } from '../stores/registry.js';

const stockKey = (p, v) => p + (v ? '::' + v : '');

export function adminDoc(st) { const { orders, ...rest } = st; return rest; }

export function inventoryOf(st) {
  const m = {};
  for (const p of st.products || []) {
    if ((p.variants || []).length) for (const v of p.variants) m[stockKey(p.id, v.id)] = Math.max(0, Number(v.stock) || 0);
    else m[stockKey(p.id)] = Math.max(0, Number(p.stock) || 0);
  }
  return m;
}

export function applyStock(st, stock) {
  for (const p of st.products || []) {
    if ((p.variants || []).length) {
      for (const v of p.variants) { const k = stockKey(p.id, v.id); if (k in stock) v.stock = stock[k]; }
      p.stock = p.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
    } else if (p.id in stock) p.stock = stock[p.id];
  }
  return st;
}

const sold = (st, pid) => st.orders.filter(o => o.payment === 'pagado' || o.codStatus === 'confirmado').reduce((s, o) => s + o.items.filter(i => i.productId === pid).reduce((a, i) => a + i.qty, 0), 0);

// Lo que ve cualquier persona: nunca costos, clientes completos, códigos ni conversaciones.
const totalOf = p => (p.variants?.length ? p.variants.reduce((a, v) => a + (v.stock || 0), 0) : p.stock || 0);

// Producto sin nada de su compra: costo, proveedor, precio de referencia y marcas de dropshipping.
const sinMano = x => { if (!x?.print || !('labor' in x.print)) return x; const { labor, ...print } = x.print; return { ...x, print }; }; // lo que cobras por el acabado es costo tuyo
function sinProveedor(st, { cost, costEstimated, refPrice, refSource, supplierId, dropship, ...prod }) {
  const p = sinMano(prod);
  if (!dropship) return p;
  const prov = (st.suppliers || []).find(s => s.id === supplierId)?.name || '';
  // La etiqueta solo se deja si una colección automática depende de ella.
  const enUso = (st.collections || []).some(c => (c.rules || []).some(r => r.value === 'dropshipping'));
  return { ...p, vendor: p.vendor && prov.startsWith(p.vendor) ? '' : p.vendor, sku: /^DS-/.test(p.sku || '') ? '' : p.sku, tags: enUso ? p.tags : (p.tags || []).filter(t => t !== 'dropshipping') };
}
export function publicDoc(st) {
  // `notify` (tema privado de avisos) y la rentabilidad nunca salen al público.
  // Tampoco el equipo, el remitente de correos ni las reglas y pedidos de dropshipping.
  const { profit, notify, nexo, staff, mail, dropship, ...rest } = st.settings; // nexo: canales y claves de mensajería (privado)
  // Del envío y la contra entrega sale lo que paga el cliente, no lo que le cuesta a la tienda.
  if (rest.shipping) { const { handling, restCarrierCost, zones, ...sh } = rest.shipping; rest.shipping = { ...sh, zones: (zones || []).map(({ carrierCost, ...z }) => z) }; }
  if (rest.cod) { const { feeToStore, ...cod } = rest.cod; rest.cod = cod; }
  // Del taller salen los plazos; los costos y el margen no (el precio del cotizador lo da quote_3d en el servidor).
  if (rest.print3d) { const { printers, hoursPerDay, finishDays, gramsPerHour, onlyTested } = rest.print3d; rest.print3d = { printers, hoursPerDay, finishDays, gramsPerHour, onlyTested }; }
  if (rest.billing) rest.billing = { regime: rest.billing.regime };
  // De Nexo solo sale si la IA del servidor contesta el chat web (así el asistente del navegador no responde doble).
  const aiWeb = !!nexo?.ai?.on && (!nexo.ai.channels?.length || nexo.ai.channels.includes('web'));
  // El botón de descuento sale ya resuelto (con su código), solo si el descuento sigue vivo.
  const settings = { ...rest, nexoPublic: { ai: aiWeb }, discountButton: bakeButton(rest.discountButton, st.discounts, v => new Intl.NumberFormat(rest.locale || 'es-CO', { style: 'currency', currency: rest.currency || 'COP', maximumFractionDigits: 0 }).format(v || 0)) || undefined };
  // Con «solo piezas probadas», la tienda no muestra lo que aún no has impreso tú.
  const shown = p => p.status === 'activo' && !(settings.print3d?.onlyTested && p.print && p.physical !== false && !p.tested);
  const recent = st.orders.filter(o => o.payment === 'pagado' && Date.now() - new Date(o.createdAt) <= 30 * 864e5).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  return {
    settings, theme: st.theme, productTemplates: st.productTemplates || [], metafieldDefs: st.metafieldDefs, menus: st.menus, collections: st.collections, blog: publicPosts(st), files: st.files || [],
    pages: st.pages.filter(p => p.published).map(p => ({ ...p, sections: p.published.sections, versions: [], scheduled: undefined, draftAb: undefined })),
    products: st.products.filter(shown).map(p => sinProveedor(st, p)).map(p => ({ ...p, restockAt: totalOf(p) <= 0 ? restockAt(st, p.id) : null, variants: p.variants?.map(sinMano).map(({ cost: _c, ...v }) => ({ ...v, restockAt: v.stock <= 0 ? restockAt(st, p.id, v.id) : null })), limited: p.limited?.enabled ? { ...p.limited, sold: sold(st, p.id) } : p.limited })),
    // Escalonados y promociones automáticas son públicos (la tienda los muestra); los códigos no.
    discounts: [...st.discounts.filter(d => d.type === 'escalonado').map(({ uses, ...d }) => d),
      ...st.discounts.filter(d => d.auto && d.type !== 'escalonado').map(({ code, contactId, ...d }) => d)],
    games: (st.games || []).filter(g => g.active).map(g => ({ ...g, stats: { views: 0, plays: 0, leads: 0, wins: 0, redeemed: 0, revenue: 0 } })),
    forms: (st.forms || []).filter(f => f.active).map(({ stats, ...f }) => ({ ...f, stats: { views: 0, submits: 0, closes: 0 } })),
    news: publicNews(st.news), apps: st.apps, reviews: (st.reviews || []).filter(r => r.status === 'aprobada'),
    community: (st.community || []).filter(c => c.status === 'aprobado'),
    // Prueba social: solo nombre de pila, ciudad y producto de compras pagadas.
    orders: recent.map((o, i) => ({ id: 'pv' + i, number: 0, payment: 'pagado', createdAt: o.createdAt, city: o.city, customerId: 'pv' + i, items: o.items.slice(0, 1).map(it => ({ productId: it.productId, title: it.title, image: it.image, qty: 0 })) })),
    customers: recent.map((o, i) => ({ id: 'pv' + i, name: (st.customers.find(c => c.id === o.customerId)?.name || '').split(' ')[0] })),
  };
}

// Estado de la tienda pública a partir de lo publicado (lo demás queda vacío).
export function publicState(base, data, stock, queue) {
  const st = structuredClone(base);
  for (const k of Object.keys(st)) if (Array.isArray(st[k])) st[k] = [];
  Object.assign(st, structuredClone(data));
  st.abStats = {};
  st.printQueue = Number(queue) || 0;
  return applyStock(st, stock || {});
}

async function all(q) {
  const out = []; const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await q().range(from, from + page - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < page) return out;
  }
}

export class Sync {
  constructor() { this.shop = null; this.version = 0; this.last = { admin: '', pub: '', inv: {}, orders: new Map() }; this.saving = null; this.queued = null; this.conflict = false; }

  async session() { const c = await sb(); return (await c.auth.getSession()).data.session; }

  async load() {
    const c = await sb();
    const session = await this.session();
    if (!session) return { needLogin: true };
    // Todas las tiendas del dueño: se abre la última que usó y se cambia sin cerrar sesión.
    const { data: shops, error } = await c.from('shops').select('*').order('created_at');
    if (error) throw error;
    if (!shops.length) return { noShop: true, email: session.user.email };
    const shop = shops.find(x => x.id === currentShopId()) || shops[0]; this.shop = shop; setCurrentShopId(shop.id);
    const [{ data: adm, error: e1 }, rows, inv] = await Promise.all([
      c.from('shop_admin').select('data, version').eq('shop_id', shop.id).single(),
      all(() => c.from('records').select('data').eq('shop_id', shop.id).eq('kind', 'orders').order('created_at')),
      all(() => c.from('inventory').select('product_id, variant_id, stock').eq('shop_id', shop.id)),
    ]);
    if (e1) throw e1;
    const st = { ...adm.data, orders: rows.map(r => r.data).sort((a, b) => a.number - b.number) };
    const stock = Object.fromEntries(inv.map(r => [stockKey(r.product_id, r.variant_id), r.stock]));
    applyStock(st, stock);
    this.version = adm.version;
    this.last = { admin: JSON.stringify(adminDoc(st)), pub: '', inv: inventoryOf(st), orders: new Map(st.orders.map(o => [o.id, JSON.stringify(o)])) };
    return { shop, shops, state: st, email: session.user.email };
  }

  async create({ slug, name, state }) {
    const c = await sb();
    const inv = Object.entries(inventoryOf(state)).map(([k, stock]) => { const [productId, variantId] = k.split('::'); return { productId, variantId, stock }; });
    const { data: id, error } = await c.rpc('create_shop', { p_slug: slug, p_name: name, p_admin: adminDoc(state), p_public: publicDoc(state), p_inventory: inv });
    if (error) throw error;
    if (state.orders.length) {
      const { error: e2 } = await c.from('records').upsert(state.orders.map(o => ({ shop_id: id, kind: 'orders', id: o.id, data: o })));
      if (e2) throw e2;
    }
    return id;
  }

  // Guarda solo lo que cambió. Si otra pestaña guardó antes, no pisa: avisa.
  async save(st) {
    if (!this.shop || this.conflict) return;
    if (this.saving) { this.queued = st; return this.saving; }
    this.saving = (async () => {
      const c = await sb(); const sid = this.shop.id;
      const adm = JSON.stringify(adminDoc(st));
      if (adm !== this.last.admin) {
        const { data, error } = await c.from('shop_admin').update({ data: JSON.parse(adm), version: this.version + 1, updated_at: new Date().toISOString() }).eq('shop_id', sid).eq('version', this.version).select('version');
        if (error) throw error;
        if (!data.length) { this.conflict = true; throw new Error('Otra pestaña o dispositivo guardó cambios. Recarga la página para seguir con la última versión.'); }
        this.version++; this.last.admin = adm;
      }
      const pub = JSON.stringify(publicDoc(st));
      if (pub !== this.last.pub) {
        const { error } = await c.from('shop_public').upsert({ shop_id: sid, data: JSON.parse(pub), updated_at: new Date().toISOString() });
        if (error) throw error;
        this.last.pub = pub;
      }
      const inv = inventoryOf(st); const changes = [];
      for (const [k, v] of Object.entries(inv)) {
        const before = this.last.inv[k];
        if (before !== v) { const [productId, variantId] = k.split('::'); changes.push({ productId, variantId: variantId || '', delta: v - (before ?? 0), set: v }); }
      }
      if (changes.length) {
        const { data, error } = await c.rpc('adjust_stock', { p_shop: sid, p_items: changes });
        if (error) throw error;
        this.last.inv = { ...inv, ...data }; this.serverStock = data;
      }
      const up = []; const ids = new Set();
      for (const o of st.orders) { ids.add(o.id); const j = JSON.stringify(o); if (this.last.orders.get(o.id) !== j) up.push({ shop_id: sid, kind: 'orders', id: o.id, data: o, updated_at: new Date().toISOString() }); }
      const gone = [...this.last.orders.keys()].filter(id => !ids.has(id));
      if (up.length) { const { error } = await c.from('records').upsert(up); if (error) throw error; for (const r of up) this.last.orders.set(r.id, JSON.stringify(r.data)); }
      if (gone.length) { const { error } = await c.from('records').delete().eq('shop_id', sid).eq('kind', 'orders').in('id', gone); if (error) throw error; for (const id of gone) this.last.orders.delete(id); }
    })();
    try { await this.saving; } finally {
      this.saving = null;
      if (this.queued) { const q = this.queued; this.queued = null; await this.save(q); }
    }
  }

  // Trae lo nuevo de la tienda: pedidos pendientes, bandeja y stock.
  async pull() {
    if (!this.shop) return null;
    const c = await sb(); const sid = this.shop.id;
    const [orders, inbox, inv] = await Promise.all([
      all(() => c.from('records').select('data').eq('shop_id', sid).eq('kind', 'orders').eq('data->>pending', 'true').order('created_at')),
      all(() => c.from('records').select('id, data').eq('shop_id', sid).eq('kind', 'inbox').order('created_at')),
      all(() => c.from('inventory').select('product_id, variant_id, stock').eq('shop_id', sid)),
    ]);
    const stock = Object.fromEntries(inv.map(r => [stockKey(r.product_id, r.variant_id), r.stock]));
    return { orders: orders.map(r => r.data), inbox, stock };
  }

  // Después de incorporar la bandeja al CRM, se borra del servidor.
  async ackInbox(ids) {
    if (!ids.length) return;
    const c = await sb();
    const { error } = await c.from('records').delete().eq('shop_id', this.shop.id).eq('kind', 'inbox').in('id', ids);
    if (error) throw error;
  }

  // El stock del servidor pasa a ser la referencia (así no se reescribe al guardar).
  acceptStock(st) { this.last.inv = inventoryOf(st); }
}

// Incorpora al CRM lo que llegó de la tienda pública (mismas reglas que el modo demo).
// Pago aprobado (o anulado) por Wompi → estado del pedido + línea de tiempo.
export function applyPayment(st, o, it) {
  const amount = Number(it.amount) || 0;
  const amt = '$' + amount.toLocaleString('es-CO');
  const how = ['Wompi', WOMPI_METHOD[it.method] || it.method, `transacción ${it.txId}`, it.env === 'test' ? 'PRUEBA, no es plata real' : ''].filter(Boolean).join(' · ');
  const say = text => (o.timeline ||= []).unshift({ at: it.at || new Date().toISOString(), text, by: 'Wompi' });
  if (it.status === 'VOIDED') {
    if (o.payment === 'pagado' && o.paymentMethod === 'wompi') o.payment = 'pendiente';
    say(`Wompi ANULÓ el pago de ${amt} (${how}). Revisa antes de despachar.`);
    log(st, 'pago_anulado', o.customerId, { pedido: o.number, orderId: o.id });
  } else if (o.payment === 'pagado') {
    say(`Wompi aprobó otro pago de ${amt} (${how}), pero el pedido ya estaba pagado. Revisa si hay que devolverlo.`);
  } else if (amount + 0.5 >= o.total - (o.refunded || 0)) {
    o.payment = 'pagado'; o.paidAt = it.at;
    say(`Pago aprobado: ${amt} (${how}).`);
    onOrderPaid(st, o);
  } else {
    say(`Wompi aprobó ${amt} (${how}), menos que el total del pedido. Cobra la diferencia o revisa.`);
  }
}

export function ingest(st, { orders, inbox, stock }) {
  for (const raw of orders) {
    const o = structuredClone(raw);
    const known = st.orders.find(x => x.id === o.id);
    if (known && !known.pending) continue;
    const cu = o.customer || {};
    const c = ensureContact(st, { name: cu.name, email: cu.email, phone: cu.phone, city: cu.city || o.city, source: o.utm ? `Anuncio ${o.utm.source}` : 'Tienda online', lead: false, untrusted: true });
    o.customerId = c.id; delete o.pending;
    st.orders = st.orders.filter(x => x.id !== o.id); st.orders.push(o);
    for (const k of String(o.code || '').toUpperCase().split(',').filter(Boolean)) { const d = st.discounts.find(x => x.code && x.code.toUpperCase() === k); if (d) d.uses = (d.uses || 0) + 1; }
    for (const d of st.discounts.filter(x => x.type === 'escalonado' && o.tierDiscount > 0)) d.uses = (d.uses || 0) + 1;
    for (const id of o.autos?.length ? o.autos.map(a => a.id) : [o.autoId].filter(Boolean)) { const d = st.discounts.find(x => x.id === id); if (d) d.uses = (d.uses || 0) + 1; }
    onOrderCreated(st, o);
  }
  for (const { data: it } of inbox) {
    if (it.type === 'juego') {
      const g = (st.games || []).find(x => x.id === it.game);
      const prize = g?.prizes.find(p => p.id === it.prize);
      const ct = it.contact || {};
      const c = ensureContact(st, { name: ct.name || (ct.email ? ct.email.split('@')[0] : 'Jugador'), email: ct.email, phone: ct.phone, source: g?.name || 'Juego', tags: ['juego-' + (g?.type || 'tienda')], marketing: !!ct.marketing, untrusted: true });
      if (it.tag) addTag(st, c.id, it.tag);
      if (g) { g.stats.leads++; if (it.code) g.stats.wins++; }
      log(st, 'juego_jugado', c.id, { juego: g?.name, premio: it.code ? prize?.label : 'sin premio', respuesta: it.answer || undefined });
      if (it.code && !st.discounts.some(d => d.code === it.code)) {
        st.discounts.unshift({ id: uid('d'), code: it.code, type: prize?.kind || 'porcentaje', value: prize?.value || 0, minSubtotal: g?.minSubtotal || 0, uses: 0, limit: 1, active: true, endsAt: new Date(new Date(it.at).getTime() + (g?.codeDays || 7) * 864e5).toISOString(), contactId: c.id, origin: 'juego:' + it.game, personal: true, createdAt: it.at });
        log(st, 'premio_entregado', c.id, { juego: g?.name, premio: prize?.label, codigo: it.code });
        moveDeal(st, { pipelineId: 'leads', stageId: 'nuevo', contactId: c.id, title: `Ganó ${prize?.label} en «${g?.name}»` });
      }
    } else if (it.type === 'resena') {
      const moderate = st.apps?.reviews?.moderate !== false;
      (st.reviews ||= []).unshift({ id: uid('rv'), productId: it.productId, name: String(it.name || '').slice(0, 40), stars: Math.min(5, Math.max(1, +it.stars || 5)), text: String(it.text || '').slice(0, 600), at: it.at, status: moderate ? 'pendiente' : 'aprobada' });
    } else if (it.type === 'checkout') {
      const c = ensureContact(st, { name: it.name, email: it.email, phone: it.phone, city: it.city, source: 'Checkout', lead: false, untrusted: true });
      log(st, 'checkout_iniciado', c.id, { productos: it.productos, total: it.total });
      log(st, 'carrito_abandonado', c.id, { producto: it.producto, enlace: it.enlace });
    } else if (it.type === 'evento' && it.news) {
      applyNewsEvent(st, it);
    } else if (it.type === 'pqr') {
      addPqr(st, it, { untrusted: true });
    } else if (it.type === 'pago') {
      // Lo confirmó Wompi con un evento firmado (wompi_event en el servidor): no lo escribe el cliente.
      const o = st.orders.find(x => x.id === it.orderId);
      if (o) applyPayment(st, o, it);
    } else if (it.type === 'contacto' && it.quote) {
      submitQuote(st, { untrusted: true, name: String(it.name || '').slice(0, 80), phone: String(it.phone || '').slice(0, 20), email: String(it.email || '').slice(0, 120), city: String(it.city || '').slice(0, 60) }, it.quote);
    } else if (it.type === 'contacto' && it.formId === 'aroma-quiz') {
      // «Encuentra tu aroma»: no es un formulario del panel. Solo se aceptan sus propias etiquetas.
      const d = it.data && typeof it.data === 'object' ? it.data : {}; const email = String(d.correo || '').trim().slice(0, 120);
      const tags = String(d.gustos || '').split(',').map(t => t.trim()).filter(t => /^(aroma-quiz|(aroma|uso|intensidad|para):[a-z0-9-]{1,30})$/.test(t)).slice(0, 12);
      if (/^\S+@\S+\.\S+$/.test(email)) ensureContact(st, { name: String(d.nombre || email.split('@')[0]).slice(0, 80), email, tags, marketing: true, source: 'Encuesta de aromas', fields: { aromas: tags.join(', ') }, untrusted: true });
    } else if (it.type === 'contacto' && it.formId) {
      const f = (st.forms || []).find(x => x.id === it.formId);
      if (f && it.data && typeof it.data === 'object') submitForm(st, f.id, it.data, { page: String(it.page || '').slice(0, 120), untrusted: true });
    } else if (it.type === 'contacto' && it.source === CONTACT_SOURCE) {
      contactMessage(st, it, { untrusted: true });
    } else if (it.type === 'contacto') {
      const c = ensureContact(st, { name: it.name, email: it.email, phone: it.phone, source: it.source || 'Tienda online', marketing: !!it.marketing, untrusted: true });
      // Solo la etiqueta «espera-<producto>» del botón «Avísame», y de un producto que exista.
      const tg = String(it.tag || '');
      if (/^espera-[a-z0-9-]{1,60}$/.test(tg) && st.products.some(p => 'espera-' + p.slug === tg)) addTag(st, c.id, tg);
      log(st, 'contacto_web', c.id, { mensaje: it.message });
    }
  }
  if (stock) applyStock(st, stock);
  return st;
}
