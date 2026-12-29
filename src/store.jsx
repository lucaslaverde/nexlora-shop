import { newToken } from './commerce/tracking.js';
import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { initialMode, publicSlug, rpc, errText } from './server/client.js';
import { Sync, ingest, publicState, inventoryOf } from './server/sync.js';
import { currentStore, storageKey } from './stores/registry.js';
import { template as readyTemplate } from './stores/templates.js';
import { SAMPLE_POSTS } from './blog.js';
import * as seed from './seed.js';
import * as s2 from './seed2.js';
import { runDue } from './crm/engine.js';
import { pullMessages, pullStatuses, subscribe } from './nexo/api.js';
import { applyServerMessages, applyStatuses } from './nexo/mirror.js';

// Sonido corto cuando entra un mensaje de un cliente (sin archivos: lo genera el navegador).
function beep() {
  try {
    if (localStorage.getItem('nx-nexo-sound') === '0') return;
    const a = new (window.AudioContext || window.webkitAudioContext)(); const o = a.createOscillator(); const g = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(880, a.currentTime); o.frequency.setValueAtTime(1320, a.currentTime + 0.09);
    g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.18, a.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.25);
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.26); setTimeout(() => a.close(), 400);
  } catch { /* sin audio */ }
}
import { seedSegments, seedCampaigns } from './crm/segments.js';
import { seedForms } from './crm/forms.js';

// v3: datos de prueba de la fase 3 (la demo arranca completa aunque el navegador tenga datos viejos).
const BASE_KEY = 'nexlora-shop-v5';
// Varias tiendas: cada una guarda sus datos con su propia clave.
const STORE = currentStore();
const KEY = storageKey(BASE_KEY, STORE.id);
export function templateState(template, name) {
  const r = templateState0(template, name);
  // Entradas de ejemplo en las tiendas de demostración (la tienda vacía arranca sin blog).
  if (template !== 'vacia' && template !== 'popkids') r.blog = SAMPLE_POSTS(r.products);
  return r;
}
function templateState0(template, name) {
  const base = initialState();
  // main.jsx baja la plantilla antes de dibujar el panel.
  if (readyTemplate(template)) return readyTemplate(template).make(base);
  if (template === 'vacia') {
    for (const k of ['products', 'orders', 'customers', 'events', 'conversations', 'deals', 'tasks', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend']) base[k] = [];
    base.discounts = []; base.suppliers = []; base.purchaseOrders = []; base.games = base.games.map(g => ({ ...g, active: false }));
    base.settings.storeName = name || 'Mi tienda';
  }
  return base;
}

export function initialState() {
  const pages = [...seed.seedPages, s2.seedLaunchPage].map(p => ({
    ...p,
    published: { sections: structuredClone(p.sections), at: new Date().toISOString() },
    versions: [],
  }));
  return {
    settings: { ...structuredClone(seed.seedSettings), checkout: structuredClone(seed.defaultCheckout), ...phase3Settings() },
    community: structuredClone(seed.seedCommunity),
    abStats: {},
    theme: structuredClone(seed.defaultTheme),
    products: structuredClone(seed.seedProducts),
    collections: structuredClone(seed.seedCollections),
    customers: [...seed.seedCustomers.map(c => ({ ...c, ...s2.contactExtras[c.id] })), ...s2.seedLeads].map(c => structuredClone(c)),
    orders: seed.seedOrders.map(o => structuredClone({ ...o, ...s2.orderExtras[o.number], address: 'Calle 10 # 43-21' })),
    discounts: [structuredClone(s2.seedTierDiscount), ...structuredClone(seed.seedDiscounts)],
    ...phase3Data(),
    menus: structuredClone(seed.seedMenus),
    pages,
    files: [],
    blog: SAMPLE_POSTS(seed.seedProducts),
    integrations: {},
    abandoned: [],
    suppliers: structuredClone(seed.seedSuppliers),
    purchaseOrders: [],
    views: {},
    forms: structuredClone(seedForms),
    formSubmissions: [],
  };
}

// Fase 3: comercio en Colombia, CRM, juegos y automatizaciones.
function phase3Settings() {
  return { shipping: structuredClone(s2.seedShipping), cod: structuredClone(s2.seedCod), profit: structuredClone(s2.seedProfit), assistant: structuredClone(s2.seedAssistant) };
}
function phase3Data() {
  return {
    pipelines: structuredClone(s2.seedPipelines), deals: structuredClone(s2.seedDeals), conversations: structuredClone(s2.seedConversations),
    tasks: structuredClone(s2.seedTasks), templates: structuredClone(s2.seedTemplates), workflows: structuredClone(s2.seedWorkflows).map(w => ({ ...w, stats: { enrolled: 0, sent: 0, completed: 0 } })),
    segments: structuredClone(seedSegments), campaigns: structuredClone(seedCampaigns), apps: { reviews: { installed: true, moderate: true } }, reviews: [],
    runs: [], games: structuredClone(s2.seedGames), adSpend: structuredClone(s2.seedAdSpend), events: structuredClone(s2.seedEvents),
  };
}

function load() {
  try {
    let raw = localStorage.getItem(KEY);
    // POP KIDS pasó de tienda de ejemplo a la copia de la tienda real: el ejemplo viejo se reemplaza.
    if (raw && STORE.template === 'popkids' && JSON.parse(raw)._template !== readyTemplate('popkids').version) {
      // Versión 4: las fotos y videos salen del CDN de Shopify (popkids.com.co/cdn a veces no responde).
      const old = JSON.parse(raw.replaceAll('https://popkids.com.co/cdn/shop/files/', 'https://cdn.shopify.com/s/files/1/0816/4995/9165/files/').replaceAll('https://popkids.com.co/cdn/shop/videos/', 'https://cdn.shopify.com/videos/'));
      // Desde la versión 2 se respeta lo que el dueño editó: solo se cambia la página Quiénes somos.
      if (['popkids-real-2', 'popkids-real-3', 'popkids-real-4'].includes(old._template)) {
        const fresh = templateState('popkids', STORE.name);
        // Versión 4: icono verde de la pestaña y logo del tamaño de la tienda real (si el dueño no los cambió).
        if (/LOGO-NEGRO-_1\.png/.test(old.settings?.favicon || '')) old.settings.favicon = fresh.settings.favicon;
        for (const p of old.pages || []) for (const x of p.sections || []) if (x.type === 'header' && x.settings?.logoWidth === 110) x.settings.logoWidth = 125;
        for (const p of old.pages || []) for (const x of p.published?.sections || []) if (x.type === 'header' && x.settings?.logoWidth === 110) x.settings.logoWidth = 125;
        // Versión 5: la ruleta de bienvenida de POP (solo si la tienda aún tiene la ruleta de ejemplo apagada).
        const pr = fresh.games?.find(x => x.type === 'ruleta');
        if (!old.apps?.avisos) old.apps = { ...(old.apps || {}), avisos: { installed: true, max: 5 } };
        if (pr) old.games = (old.games || []).map(x => (x.type === 'ruleta' && !x.active && x.prizes?.[0]?.color === '#7a3e1d' ? structuredClone(pr) : x));
        if (old._template === 'popkids-real-2') {
          const qs = fresh.pages.find(p => p.slug === 'quienes-somos');
          old.pages = (old.pages || []).map(p => (p.slug === 'quienes-somos' && qs ? qs : p));
          if (old.theme?.name === fresh.theme.name) old.theme.customCss = fresh.theme.customCss;
        }
        old._template = readyTemplate('popkids').version;
        raw = JSON.stringify(old); // lo que sigue debe leer la versión ya actualizada
        localStorage.setItem(KEY, raw);
      } else return templateState('popkids', STORE.name);
    }
    // Ámbar pasó de casas de ejemplo (frascos dibujados) al catálogo real: la tienda de prueba vieja se reemplaza.
    if (raw && STORE.template === 'perfumes' && readyTemplate('perfumes')?.version && JSON.parse(raw)._template !== readyTemplate('perfumes').version) return templateState('perfumes', STORE.name);
    if (raw) {
      const st = { ...initialState(), ...JSON.parse(raw) };
      // Ámbar: la primera compra llegó después de publicar el catálogo real; se agrega sin tocar lo demás.
      if (STORE.template === 'perfumes' && !st.starterKit && readyTemplate('perfumes')) st.starterKit = templateState('perfumes', STORE.name).starterKit;
      // Ámbar: el recorrido 3D de la portada se agrega una sola vez (si el dueño lo borra, no vuelve).
      if (STORE.template === 'perfumes' && !st._recorrido3d && readyTemplate('perfumes')) {
        const nueva = templateState('perfumes', STORE.name).pages.find(p => p.kind === 'inicio')?.sections.find(x => x.type === 'recorrido-3d');
        const home = st.pages?.find(p => p.kind === 'inicio');
        for (const l of [home?.sections, home?.published?.sections]) if (nueva && Array.isArray(l) && !l.some(x => x.type === 'recorrido-3d')) {
          let i = l.findIndex(x => x.type === 'scent-quiz'); if (i < 0) i = l.findIndex(x => x.type === 'footer');
          l.splice(i < 0 ? l.length : i, 0, structuredClone(nueva));
        }
        st._recorrido3d = true;
      }
      // Las portadas que recibieron la sección sin su foto de carga la completan aquí.
      if (STORE.template === 'perfumes') for (const p of st.pages || []) for (const x of [...(p.sections || []), ...(p.published?.sections || [])]) if (x.type === 'recorrido-3d' && x.settings?.marca === 'ÁMBAR' && x.settings.foto === undefined) x.settings.foto = 'ambar/b/recorrido.webp';
      // Datos guardados por una versión anterior: completar lo nuevo sin borrar nada.
      if (!st.settings.checkout) st.settings.checkout = structuredClone(seed.defaultCheckout);
      for (const [k, v] of Object.entries(phase3Settings())) if (!st.settings[k]) st.settings[k] = v;
      for (const k of ['suppliers', 'purchaseOrders']) if (!Array.isArray(st[k])) st[k] = [];
      if (!st.views) st.views = {};
      demoProfiles(st);
      for (const o of st.orders) if (!o.token) o.token = newToken();
      return promoteScheduled(st);
    }
  } catch { /* sin almacenamiento */ }
  return demoProfiles(STORE.template === 'aurora' ? initialState() : templateState(STORE.template, STORE.name));
}

// Demo: a los clientes de prueba que compraron les damos cédula y cumpleaños de ejemplo
// (números ficticios y estables) para que la ficha, los filtros y el RFM se vean completos.
function demoProfiles(st) {
  if (st._demoProfiles) return st;
  const h = s => [...String(s)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const buyers = new Set(st.orders.map(o => o.customerId));
  st.customers.forEach((c, i) => {
    const x = h(c.id);
    if (buyers.has(c.id) && !c.docNumber && i % 5 !== 4) { c.docType = x % 9 === 0 ? 'CE' : 'CC'; c.docNumber = String(1000000000 + (x % 99999999)); }
    if (buyers.has(c.id) && !c.birthday && i % 3 !== 2) { const m = (x % 12) + 1, d = (x % 27) + 1; c.birthday = `${1975 + (x % 30)}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
  });
  for (const o of st.orders || []) if (!o.token) o.token = newToken();
  if (st.settings?.checkout && st.settings.checkout.document === undefined) Object.assign(st.settings.checkout, { document: 'opcional', birthday: true, consent: true });
  st._demoProfiles = true;
  return st;
}

// Publicación programada: si ya llegó la hora, la versión programada pasa a estar en vivo.
export function promoteScheduled(st) {
  const now = Date.now();
  let changed = false;
  for (const p of st.pages) {
    if (p.scheduled && new Date(p.scheduled.at).getTime() <= now) {
      if (p.published) p.versions = [{ at: p.published.at, sections: p.published.sections }, ...(p.versions || [])].slice(0, 15);
      p.published = { sections: p.scheduled.sections, at: p.scheduled.at };
      delete p.scheduled;
      changed = true;
    }
  }
  return changed ? { ...st } : st;
}

const Ctx = createContext(null);

// demo: este navegador · owner: panel guardado en el servidor · public: tienda de un cliente.
const MODE = initialMode();
// Dentro de la vista previa (iframe) nunca se guarda: así no pisa lo que se edita en el panel.
const EMBED = (() => { try { return window.self !== window.top; } catch { return true; } })();

export function StoreProvider({ children }) {
  const [state, setState] = useState(() => (MODE === 'demo' ? load() : initialState()));
  const [srv, setSrv] = useState({ mode: MODE, status: MODE === 'demo' ? 'ready' : 'loading', error: '', shop: null, email: '', saving: false, savedAt: 0 });
  const [reloadKey, setReloadKey] = useState(0);
  const sync = useRef(null);
  useEffect(() => {
    if (MODE !== 'demo' || EMBED) return;
    const t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); setSrv(x => (x.localError ? { ...x, localError: '' } : x)); }
      // Antes fallaba en silencio: el dueño seguía trabajando y al recargar perdía todo.
      catch (e) { console.warn('No se pudo guardar en este navegador:', e?.message); setSrv(x => ({ ...x, localError: /quota/i.test(e?.name + e?.message) ? 'El espacio de este navegador se llenó (casi siempre por fotos subidas). Lo último que hiciste no se está guardando.' : 'Este navegador no está dejando guardar. Lo último que hiciste se perdería al recargar.' })); } }, 250);
    return () => clearTimeout(t);
  }, [state]);

  // Vista previa dentro del panel (iframe): toma cada cambio apenas el panel lo guarda.
  useEffect(() => {
    if (MODE !== 'demo' || !EMBED) return;
    const on = e => { if (e.key === KEY && e.newValue) { try { setState(s => ({ ...s, ...JSON.parse(e.newValue) })); } catch { /* */ } } };
    window.addEventListener('storage', on); return () => window.removeEventListener('storage', on);
  }, []);

  // Carga desde el servidor (dueño con sesión, o tienda pública).
  useEffect(() => {
    let off = false;
    if (MODE === 'owner') {
      const s = new Sync(); sync.current = s;
      setSrv(x => ({ ...x, status: 'loading', error: '' }));
      s.load().then(r => {
        if (off) return;
        if (r.needLogin) return setSrv(x => ({ ...x, status: 'login' }));
        if (r.noShop) return setSrv(x => ({ ...x, status: 'setup', email: r.email }));
        setState(promoteScheduled(r.state));
        setSrv(x => ({ ...x, status: 'ready', shop: r.shop, shops: r.shops, email: r.email }));
      }).catch(e => !off && setSrv(x => ({ ...x, status: 'error', error: errText(e) })));
    }
    if (MODE === 'public') {
      rpc('get_storefront', { p_slug: publicSlug() }).then(r => {
        if (off) return;
        if (!r?.data) return setSrv(x => ({ ...x, status: 'notfound' }));
        setState(publicState(initialState(), r.data, r.stock, r.queue));
        setSrv(x => ({ ...x, status: 'ready', shop: r.shop }));
      }).catch(e => !off && setSrv(x => ({ ...x, status: 'error', error: e.message })));
    }
    return () => { off = true; };
  }, [reloadKey]);

  // Dueño: guarda en el servidor 1,2 s después del último cambio.
  useEffect(() => {
    if (MODE !== 'owner' || srv.status !== 'ready' || EMBED) return;
    const t = setTimeout(() => {
      const s = sync.current;
      setSrv(x => ({ ...x, saving: true }));
      s.save(state).then(async () => {
        const ack = (s.pendingAck || []).splice(0);
        if (ack.length) await s.ackInbox(ack);
        setSrv(x => ({ ...x, saving: false, error: '', savedAt: Date.now() }));
      }).catch(e => setSrv(x => ({ ...x, saving: false, error: errText(e) })));
    }, 1200);
    return () => clearTimeout(t);
  }, [state, srv.status]);

  // Dueño: cada 15 s trae pedidos nuevos, leads, reseñas y el stock real.
  useEffect(() => {
    if (MODE !== 'owner' || srv.status !== 'ready' || EMBED) return;
    const tick = async () => {
      const s = sync.current;
      if (s.saving || s.conflict) return;
      try {
        const r = await s.pull();
        if (!r) return;
        s.seen ||= new Set(); s.pendingAck ||= [];
        r.inbox = r.inbox.filter(x => !s.seen.has(x.id));
        r.inbox.forEach(x => { s.seen.add(x.id); s.pendingAck.push(x.id); });
        setState(prev => {
          const before = JSON.stringify(inventoryOf(prev));
          const known = new Set(prev.orders.filter(o => !o.pending).map(o => o.id));
          const fresh = r.orders.filter(o => !known.has(o.id));
          const tmp = applyStockOnly(prev, r.stock);
          if (!fresh.length && !r.inbox.length && JSON.stringify(inventoryOf(tmp)) === before) return prev;
          const next = ingest(structuredClone(prev), { ...r, orders: fresh });
          s.acceptStock(next);
          return next;
        });
      } catch (e) { setSrv(x => ({ ...x, error: errText(e) })); }
    };
    tick();
    const t = setInterval(tick, 15000);
    return () => clearInterval(t);
  }, [srv.status]);

  // Dueño: chats de Nexo (web, WhatsApp, SMS, correo) al instante por Realtime, con respaldo cada 20 s.
  useEffect(() => {
    if (MODE !== 'owner' || srv.status !== 'ready' || EMBED || !srv.shop?.id) return;
    let off = false; let busy = false; let again = false; let unsub = null;
    const run = async () => {
      if (busy) { again = true; return; } busy = true;
      try {
        const after = stateRef.current?.nexoSync?.lastId || 0;
        const [rows, sts] = await Promise.all([pullMessages(srv.shop.id, after), pullStatuses(srv.shop.id)]);
        if (off) return;
        setState(prev => {
          const known = prev.nexoSync?.lastId || 0;
          const fresh = rows.filter(r => r.id > known);
          const next = structuredClone(prev);
          const a = fresh.length ? applyServerMessages(next, fresh) : 0;
          const b = applyStatuses(next, sts);
          if (a) beep();
          return fresh.length || b ? next : prev;
        });
      } catch (e) { if (!/chat_messages|relation|schema cache/i.test(e?.message || '')) console.warn('Nexo:', e?.message); }
      finally { busy = false; if (again && !off) { again = false; run(); } }
    };
    run();
    subscribe(srv.shop.id, run).then(u => { if (off) u(); else unsub = u; }).catch(() => {});
    const t = setInterval(run, 20000);
    return () => { off = true; clearInterval(t); unsub?.(); };
  }, [srv.status, srv.shop?.id]);
  const stateRef = useRef(state); stateRef.current = state;

  // mutate(fn): recibe una copia del estado y la modifica directamente.
  const mutate = useCallback(fn => setState(prev => { const next = structuredClone(prev); fn(next); return next; }), []);
  // Solo en modo demo: con la tienda real conectada, «restablecer» borraría los pedidos del servidor.
  const reset = useCallback(() => MODE === 'demo' && setState(STORE.template === 'aurora' ? initialState() : templateState(STORE.template, STORE.name)), []);
  // Cada 30 s: avanza las automatizaciones cuyas esperas ya vencieron.
  useEffect(() => {
    const t = setInterval(() => setState(prev => {
      if (!(prev.runs || []).some(r => r.status === 'activa' && new Date(r.nextAt).getTime() <= Date.now())) return prev;
      const next = structuredClone(prev); runDue(next); return next;
    }), 30000);
    return () => clearInterval(t);
  }, []);
  // Revisa cada 20 s si alguna publicación programada ya debe salir en vivo.
  useEffect(() => {
    const t = setInterval(() => setState(prev => {
      if (!prev.pages.some(p => p.scheduled && new Date(p.scheduled.at).getTime() <= Date.now())) return prev;
      return promoteScheduled(structuredClone(prev));
    }), 20000);
    return () => clearInterval(t);
  }, []);
  const server = useMemo(() => ({ ...srv, reload: () => setReloadKey(k => k + 1), sync: sync.current, newShop: () => setSrv(x => ({ ...x, status: 'setup' })), cancelNew: () => setSrv(x => ({ ...x, status: 'ready' })) }), [srv]);
  const value = useMemo(() => ({ state, mutate, reset, setState, server }), [state, mutate, reset, server]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);

function applyStockOnly(st, stock) {
  const c = { products: structuredClone(st.products) };
  for (const p of c.products) {
    if ((p.variants || []).length) for (const v of p.variants) { const k = p.id + '::' + v.id; if (k in stock) v.stock = stock[k]; }
    else if (p.id in stock) p.stock = stock[p.id];
  }
  return c;
}

export function money(n, settings) {
  const cur = settings?.currency || 'COP';
  try {
    return new Intl.NumberFormat(settings?.locale || 'es-CO', { style: 'currency', currency: cur, maximumFractionDigits: cur === 'COP' ? 0 : 2 }).format(n || 0);
  } catch { return '$' + Math.round(n || 0); }
}

export const fmtDate = iso => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
