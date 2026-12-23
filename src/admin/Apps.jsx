import React, { useState } from 'react';
import { Heart, History, ShoppingBag, Gift as GiftIc, Link2, Tag, Star, MessageCircle, Users, ShoppingCart, Gift, Bot, CreditCard, Truck, Boxes, Package, Mail, Instagram, Search, BarChart3, Receipt, Globe, Check, Trash2, Sparkles } from 'lucide-react';
import { useStore, fmtDate, money } from '../store.jsx';
import { trialLeft, TRIAL_DAYS, PAID, togetherFor } from '../storefront/StoreApps.jsx';
import { Card, PageHead, Badge, Btn, Field, Toggle, Tabs, Empty } from '../ui.jsx';
import Forms from './Forms.jsx';
import './discounts.css';
import { FileText, Bell, Stamp } from 'lucide-react';
import { NUDGES } from '../storefront/Nudges.jsx';
import { LOYALTY_DEFAULT } from '../commerce/loyalty.js';
import { downloadOdoo, ODOO_LABEL } from './odoo.js';

// Apps propias de Nexlora: se instalan con un clic y funcionan en la tienda sin código.
export const NATIVE_APPS = [
  { id: 'reviews', icon: Star, name: 'Reseñas de productos', cat: 'Confianza', text: 'Estrellas en las tarjetas y un formulario en cada producto. Tú apruebas cada reseña antes de que se publique.' },
  { id: 'whatsapp', icon: MessageCircle, name: 'Botón de WhatsApp', cat: 'Ventas', text: 'Botón flotante con un mensaje que incluye el producto que la persona está viendo.' },
  { id: 'social', icon: Users, name: 'Prueba social', cat: 'Conversión', text: 'Avisos discretos con compras reales recientes («Laura de Medellín compró…»). Solo nombre y ciudad.' },
  { id: 'avisos', icon: Bell, name: 'Avisos en la página', cat: 'Conversión', text: 'Tarjetitas tipo notificación arriba a la derecha: carrito olvidado, cuánto falta para el envío gratis, lo último que miró, agotados, pocas unidades, regalo del día y códigos sin usar. Uno a la vez y nunca encima de la ruleta.' },
  { id: 'sellos', icon: Stamp, name: 'Tarjeta de sellos', cat: 'Fidelización', text: 'La tarjeta de fidelidad en digital: 1 sello por compra pagada. Con 2 compras gana 10 %, con 4 gana 20 % y en la 7.ª lleva un regalo. Se ve en el carrito y en el pago, y el premio se usa con un clic.' },
  { id: 'upsell', icon: ShoppingCart, name: 'Venta cruzada en el carrito', cat: 'Conversión', text: 'Sugiere un producto complementario dentro del carrito, con un clic para agregarlo.' },
  { id: 'wishlist', icon: Heart, name: 'Lista de deseos', cat: 'Conversión', text: 'Corazón en cada producto y una página «Mis favoritos». Se guarda en el celular del cliente, sin crear cuenta.' },
  { id: 'recent', icon: History, name: 'Vistos recientemente', cat: 'Conversión', text: 'Debajo de cada producto, los últimos que la persona miró, para que vuelva a ellos sin buscar.' },
  { id: 'minorder', icon: ShoppingBag, name: 'Pedido mínimo', cat: 'Operación', text: 'Fija un valor mínimo de compra. El carrito y el checkout avisan cuánto falta y no dejan pedir por menos.' },
  { id: 'gift', icon: GiftIc, name: 'Opción de regalo', cat: 'Ventas', text: 'Casilla «Es para regalo» y mensaje para la tarjeta en el checkout. Llega en las notas del pedido.' },
  { id: 'together', icon: Link2, name: 'Se compran juntos', cat: 'Conversión', paid: true, text: 'En cada producto sugiere el que más se compra con él (según tus pedidos) con un botón «Agregar los dos». Puedes fijar parejas a mano.' },
  { id: 'cuotas', icon: CreditCard, name: 'Pago a cuotas', cat: 'Ventas', text: 'Debajo del precio: «O págalo en 4 cuotas de $X con Addi». Tú eliges la entidad (Addi, Sistecrédito…), las cuotas y desde qué precio sale. El cobro en cuotas lo hace esa entidad con tu cuenta.' },
  { id: 'badges', icon: Tag, name: 'Etiquetas inteligentes', cat: 'Conversión', paid: true, text: 'Etiquetas «Más vendido», «Nuevo» y «Envío gratis» en las tarjetas. Marca tus 5 más vendidos con un clic, según tus pedidos.' },
];
const BUILT_IN = [
  { icon: FileText, name: 'Formularios', to: '#/apps/formularios', text: 'Ventanas, paneles y páginas que capturan celular, documento y cumpleaños.' },
  { icon: Gift, name: 'Juegos con premio', to: '#/juegos', text: 'Ruleta, raspa y gana, caja y cuestionario.' },
  { icon: Bot, name: 'Asistente de chat', to: '#/asistente', text: 'Lía vende por chat y crea pedidos.' },
  { icon: Sparkles, name: 'IA de Nexlora', to: '#/configuracion/ia', text: 'Páginas, textos, segmentos y análisis con Claude.' },
];
const EXTERNAL = [
  { cat: 'Pagos', icon: CreditCard, name: 'Wompi / PSE / Nequi', text: 'Tarjeta, PSE y Nequi en la tienda publicada.', to: '#/configuracion/pagos' },
  { cat: 'Analítica', icon: BarChart3, name: 'Meta Pixel y Google Analytics', text: 'Visitas, carritos y compras de la tienda publicada.', to: '#/configuracion/general' },
  { cat: 'Pagos', icon: CreditCard, name: 'Mercado Pago', text: 'Checkout Pro con link de pago.' },
  { cat: 'Pagos', icon: CreditCard, name: 'Addi', text: 'Pagos a cuotas.' },
  { cat: 'Envíos', icon: Truck, name: 'Transportadoras', text: 'Guías y cotización en vivo.' },
  { cat: 'Proveedores', icon: Boxes, name: 'Proveedores y dropshipping', text: 'Trae productos de Dropi, CJ y otros con tu margen.', to: '#/proveedores/dropshipping' },
  { cat: 'Proveedores', icon: Package, name: 'Impresión bajo demanda', text: 'Sin inventario.' },
  { cat: 'Mensajería', icon: MessageCircle, name: 'WhatsApp Business API', text: 'Envíos reales de flujos y campañas.' },
  { cat: 'Marketing', icon: Mail, name: 'Email (envío real)', text: 'Para flujos y campañas.' },
  { cat: 'Marketing', icon: Instagram, name: 'Instagram y Facebook Shop', text: 'Catálogo en Meta.' },
  { cat: 'Marketing', icon: Search, name: 'Google Shopping', text: 'Tus productos en Google.' },
  { cat: 'Analítica', icon: BarChart3, name: 'API de Conversiones de Meta', text: 'Ventas web y de chat enviadas desde el servidor.' },
  { cat: 'Operación', icon: Boxes, name: 'Odoo (ERP)', text: 'Exporta productos, clientes y pedidos en archivos que Odoo importa directo (Inventario, Contactos y Ventas).', to: '#/apps/conexiones/odoo' },
  { cat: 'Operación', icon: Receipt, name: 'Facturación electrónica', text: 'Factura por pedido (DIAN).' },
  { cat: 'Operación', icon: Globe, name: 'Dominio propio', text: 'tutienda.com con https, gratis en GitHub Pages.', to: '#/configuracion/dominios' },
];

export default function Apps({ sub, id, sub2 }) {
  if (sub === 'formularios') return <Forms id={id} sub={sub2} />;
  const tab = ['tienda', 'conexiones'].includes(sub) ? sub : 'instaladas';
  const setTab = t => { location.hash = t === 'instaladas' ? '#/apps' : '#/apps/' + t; };
  const { state } = useStore();
  const installed = NATIVE_APPS.filter(a => state.apps?.[a.id]?.installed);
  return (
    <div className="page">
      <PageHead title="Apps" subtitle="Apps de Nexlora que funcionan sin código ni suscripciones aparte, y las conexiones externas que vienen." />
      <Tabs className="subnav-tabs" value={tab} onChange={setTab} tabs={[{ id: 'instaladas', label: 'Instaladas', count: installed.length + BUILT_IN.length }, { id: 'tienda', label: 'Tienda de apps' }, { id: 'conexiones', label: 'Conexiones externas' }]} />
      {tab === 'instaladas' && <Installed installed={installed} />}
      {tab === 'tienda' && <AppStore />}
      {tab === 'conexiones' && (id === 'odoo' ? <OdooExport /> : <External />)}
    </div>
  );
}

function AppCard({ a, children }) {
  return (
    <Card>
      <div className="app-card"><div className="soon-ic"><a.icon size={20} /></div><div style={{ flex: 1 }}><b>{a.name}</b><p className="muted sm">{a.text}</p></div></div>
      {children}
    </Card>
  );
}

function AppStore() {
  const { state, mutate } = useStore();
  const install = (id, v) => mutate(st => { st.apps[id] = { ...(st.apps[id] || {}), installed: v, ...(PAID.includes(id) && !st.apps[id]?.trialStart ? { trialStart: new Date().toISOString() } : {}) }; });
  return (
    <div className="apps">{NATIVE_APPS.map(a => {
      const on = !!state.apps?.[a.id]?.installed;
      return <AppCard key={a.id} a={a}><div className="row between"><span className="muted sm">{a.cat} · {a.paid ? <Badge tone="purple">De pago · {TRIAL_DAYS} días gratis</Badge> : 'gratis'}</span>{on ? <Btn icon={Check} onClick={() => (location.hash = '#/apps/' + a.id)}>Abrir</Btn> : <Btn variant="primary" onClick={() => install(a.id, true)}>Instalar</Btn>}</div></AppCard>;
    })}</div>
  );
}

function Installed({ installed }) {
  return (
    <div className="stack">
      {installed.map(a => <AppSettings key={a.id} a={a} />)}
      {!installed.length && <Card><Empty icon={Star} title="Aún no instalas apps" text="Ve a la tienda de apps e instala las que quieras: se activan al momento en tu tienda." action={<a className="btn primary" href="#/apps/tienda">Ver la tienda de apps</a>} /></Card>}
      <Card title="Incluidas en Nexlora">
        <div className="apps">{BUILT_IN.map(a => <a key={a.name} className="app-mini" href={a.to}><a.icon size={18} /><div><b>{a.name}</b><span className="muted sm">{a.text}</span></div></a>)}</div>
      </Card>
    </div>
  );
}

function LoyaltySettings({ cfg, set }) {
  const { state } = useStore();
  const setR = (i, k, v) => set('rewards', cfg.rewards.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return <>
    <div className="grid-2">
      <Field label="Nombre de la tarjeta"><input className="input" value={cfg.name} onChange={e => set('name', e.target.value)} /></Field>
      <Field label="Color"><input type="color" value={cfg.color} onChange={e => set('color', e.target.value)} /></Field>
      <Field label="Casillas (compras)"><input className="input" type="number" min="3" max="12" value={cfg.total} onChange={e => set('total', Math.max(3, Math.min(12, +e.target.value || 7)))} /></Field>
      <Field label="Los sellos valen (meses desde la 1.ª compra)"><input className="input" type="number" min="1" value={cfg.months} onChange={e => set('months', Math.max(1, +e.target.value || 12))} /></Field>
    </div>
    <Field label="Colecciones que suman" hint="Vacío = toda compra suma. Lo de las demás colecciones no da sello ni recibe el descuento.">
      <div className="row" style={{ flexWrap: 'wrap', gap: 10 }}>{state.collections.map(c => <label key={c.id} className="row" style={{ gap: 6 }}><input type="checkbox" checked={cfg.collections.includes(c.id)} onChange={e => set('collections', e.target.checked ? [...cfg.collections, c.id] : cfg.collections.filter(x => x !== c.id))} />{c.title}</label>)}</div>
    </Field>
    <h4 style={{ margin: '14px 0 6px' }}>Premios (para la compra siguiente)</h4>
    {cfg.rewards.map((r, i) => <div key={i} className="row" style={{ gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
      <span className="muted sm">Con</span><input className="input" style={{ width: 70 }} type="number" min="1" value={r.after} onChange={e => setR(i, 'after', +e.target.value || 1)} aria-label="Compras" /><span className="muted sm">compras:</span>
      <select className="input" style={{ width: 'auto' }} value={r.type} onChange={e => setR(i, 'type', e.target.value)} aria-label="Premio"><option value="porcentaje">% de descuento</option><option value="regalo">Lleva 2 y uno gratis</option></select>
      {r.type === 'porcentaje' ? <input className="input" style={{ width: 80 }} type="number" min="1" max="90" value={r.value} onChange={e => setR(i, 'value', +e.target.value || 10)} aria-label="Porcentaje" /> : <input className="input" style={{ flex: 1, minWidth: 180 }} value={r.text || ''} onChange={e => setR(i, 'text', e.target.value)} aria-label="Texto del regalo" />}
      <button className="icon-btn" aria-label="Quitar premio" onClick={() => set('rewards', cfg.rewards.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
    </div>)}
    <Btn onClick={() => set('rewards', [...cfg.rewards, { after: (cfg.rewards.at(-1)?.after || 0) + 2, type: 'porcentaje', value: 10 }])}>Agregar premio</Btn>
  </>;
}

function AppSettings({ a }) {
  const { state, mutate } = useStore();
  const cfg = state.apps[a.id] || {};
  const set = (k, v) => mutate(st => { st.apps[a.id][k] = v; });
  const reviews = state.reviews || [];
  return (
    <Card title={a.name} actions={<><Badge tone="green">instalada</Badge><Btn icon={Trash2} onClick={() => mutate(st => { st.apps[a.id].installed = false; })}>Desinstalar</Btn></>}>
      <p className="muted sm" style={{ marginTop: 0 }}>{a.text}</p>
      {a.id === 'whatsapp' && <div className="grid-2">
        <Field label="Número (con indicativo)"><input className="input" value={cfg.phone ?? state.settings.checkout?.whatsapp ?? ''} onChange={e => set('phone', e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="Mensaje inicial" hint="{{producto}} se reemplaza por lo que está viendo"><input className="input" value={cfg.text ?? 'Hola, quiero información sobre {{producto}}'} onChange={e => set('text', e.target.value)} /></Field>
      </div>}
      {a.id === 'social' && <div className="grid-2">
        <Field label="Mostrar compras de los últimos (días)"><input className="input" type="number" min="1" value={cfg.days ?? 14} onChange={e => set('days', +e.target.value)} /></Field>
        <Field label="Cada cuántos segundos"><input className="input" type="number" min="10" value={cfg.every ?? 25} onChange={e => set('every', +e.target.value)} /></Field>
      </div>}
      {a.id === 'avisos' && <>
        <Field label="Máximo de avisos por visita"><input className="input" type="number" min="1" max="9" value={cfg.max ?? 5} onChange={e => set('max', Math.max(1, +e.target.value || 1))} /></Field>
        <div className="stack" style={{ gap: 6 }}>{Object.entries(NUDGES).map(([k, l]) => <label key={k} className="row" style={{ gap: 8 }}><input type="checkbox" checked={!(cfg.off || []).includes(k)} onChange={e => set('off', e.target.checked ? (cfg.off || []).filter(x => x !== k) : [...(cfg.off || []), k])} /> {l}</label>)}</div>
      </>}
      {a.id === 'sellos' && <LoyaltySettings cfg={{ ...LOYALTY_DEFAULT, ...cfg }} set={set} />}
      {a.id === 'upsell' && <div className="grid-2">
        <Field label="Producto que se sugiere"><select className="input" value={cfg.productId ?? 'p4'} onChange={e => set('productId', e.target.value)}>{state.products.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
        <Field label="Texto"><input className="input" value={cfg.text ?? 'Complétalo con'} onChange={e => set('text', e.target.value)} /></Field>
      </div>}
      {a.paid && <TrialNote cfg={cfg} />}
      {a.id === 'wishlist' && <p className="muted sm">No necesita ajustes: el corazón aparece en tarjetas y fichas, y en el encabezado sale el enlace a «Mis favoritos».</p>}
      {a.id === 'recent' && <Field label="Título de la sección"><input className="input" value={cfg.title ?? 'Vistos recientemente'} onChange={e => set('title', e.target.value)} /></Field>}
      {a.id === 'minorder' && <Field label="Pedido mínimo (después de descuentos, sin envío)" hint="0 = sin mínimo."><input className="input" type="number" min="0" value={cfg.min ?? 0} onChange={e => set('min', +e.target.value || 0)} /></Field>}
      {a.id === 'gift' && <div className="grid-2">
        <Field label="Texto de la casilla"><input className="input" value={cfg.label ?? 'Es para regalo'} onChange={e => set('label', e.target.value)} /></Field>
        <Field label="Ayuda del mensaje"><input className="input" value={cfg.placeholder ?? 'Mensaje para la tarjeta (opcional)'} onChange={e => set('placeholder', e.target.value)} /></Field>
        <Field label="Nota debajo (opcional)" hint="Ej.: «Lo enviamos sin precio y con moño»."><input className="input" value={cfg.note ?? ''} onChange={e => set('note', e.target.value)} /></Field>
      </div>}
      {a.id === 'cuotas' && <div className="grid-2">
        <Field label="Entidad" hint="Aparece en el texto. Activa el pago con ella en su página."><input className="input" value={cfg.provider ?? 'Addi'} onChange={e => set('provider', e.target.value.slice(0, 30))} /></Field>
        <Field label="Número de cuotas"><input className="input" type="number" min="2" max="24" value={cfg.n ?? 4} onChange={e => set('n', Math.min(24, Math.max(2, +e.target.value || 4)))} /></Field>
        <Field label="Desde qué precio se muestra" hint="0 = en todos los productos."><input className="input" type="number" min="0" value={cfg.min ?? 0} onChange={e => set('min', Math.max(0, +e.target.value || 0))} /></Field>
        <Field label="Texto" hint="{{n}} cuotas, {{valor}} de cada una, {{entidad}}."><input className="input" value={cfg.text ?? 'O págalo en {{n}} cuotas de {{valor}} con {{entidad}}'} onChange={e => set('text', e.target.value.slice(0, 120))} /></Field>
      </div>}
      {a.id === 'together' && <TogetherSettings cfg={cfg} set={set} />}
      {a.id === 'badges' && <BadgeSettings cfg={cfg} set={set} />}
      {a.id === 'reviews' && <>
        <div className="row between setting-row"><div><b>Aprobar antes de publicar</b><p className="muted sm">Recomendado: así nada falso o grosero sale en tu tienda.</p></div><Toggle checked={cfg.moderate !== false} onChange={v => set('moderate', v)} /></div>
        <ReviewsAdmin />
      </>}
    </Card>
  );
}

function TrialNote({ cfg }) {
  if (cfg.paid) return null;
  const left = trialLeft(cfg);
  return <p className={'tc-msg ' + (left > 0 ? 'blue' : 'yellow')} style={{ marginTop: 0 }}>{left > 0 ? `Prueba gratis: quedan ${left} día${left === 1 ? '' : 's'}.` : 'La prueba terminó y la app ya no se muestra en tu tienda.'} El cobro de las apps de pago todavía no está conectado; el precio lo definimos contigo.</p>;
}

function TogetherSettings({ cfg, set }) {
  const { state } = useStore();
  const prods = state.products.filter(p => p.status === 'activo' && !(p.variants || []).length);
  const pairs = cfg.pairs || [];
  const [a, setA] = useState(prods[0]?.id || '');
  const [b, setB] = useState(prods[1]?.id || '');
  const S = state.settings;
  return <>
    <Field label="Título en la ficha"><input className="input" value={cfg.title ?? 'Se compran juntos'} onChange={e => set('title', e.target.value)} /></Field>
    <p className="muted sm">Por defecto se sugiere el producto que más aparece en los mismos pedidos. Los productos con variantes (talla, color) no se sugieren, porque el cliente tiene que elegir la opción.</p>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
      <select className="input" style={{ maxWidth: 240 }} value={a} onChange={e => setA(e.target.value)} aria-label="Producto">{prods.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
      <span className="muted">sugiere</span>
      <select className="input" style={{ maxWidth: 240 }} value={b} onChange={e => setB(e.target.value)} aria-label="Producto sugerido">{prods.filter(p => p.id !== a).map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
      <Btn onClick={() => a && b && a !== b && set('pairs', [...pairs.filter(x => x.a !== a), { a, b }])}>Fijar pareja</Btn>
    </div>
    {pairs.length > 0 && <ul className="sum-list">{pairs.map(x => <li key={x.a}>{state.products.find(p => p.id === x.a)?.title} → {state.products.find(p => p.id === x.b)?.title} <button className="linkish" onClick={() => set('pairs', pairs.filter(y => y.a !== x.a))}>Quitar</button></li>)}</ul>}
    <p className="muted sm">Ejemplo ahora: {(() => { const p = prods[0]; const o = p && togetherFor(state, p); return p && o ? `${p.title} + ${o.title} = ${money(p.price + o.price, S)}` : 'agrega productos sin variantes para ver la sugerencia.'; })()}</p>
  </>;
}

function BadgeSettings({ cfg, set }) {
  const { state, mutate } = useStore();
  const [msg, setMsg] = useState('');
  const markBest = () => {
    const units = {};
    for (const o of state.orders) if (o.payment !== 'cancelado') for (const i of o.items || []) units[i.productId] = (units[i.productId] || 0) + i.qty;
    const top = Object.entries(units).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([id]) => id);
    mutate(st => { for (const p of st.products) { const t = (p.tags || []).filter(x => x !== 'mas-vendido'); p.tags = top.includes(p.id) ? [...t, 'mas-vendido'] : t; } });
    setMsg(top.length ? `Listo: ${top.length} productos marcados como «Más vendido».` : 'Todavía no hay pedidos para calcular los más vendidos.');
  };
  return <>
    <label className="check"><input type="checkbox" checked={cfg.best !== false} onChange={e => set('best', e.target.checked)} />«Más vendido» (productos con la etiqueta mas-vendido)</label>
    <label className="check"><input type="checkbox" checked={cfg.fresh !== false} onChange={e => set('fresh', e.target.checked)} />«Nuevo» (productos con la etiqueta nuevo)</label>
    <label className="check"><input type="checkbox" checked={!!cfg.ship} onChange={e => set('ship', e.target.checked)} />«Envío gratis» cuando el producto solo ya alcanza el monto de envío gratis</label>
    <div className="row" style={{ gap: 8, marginTop: 8 }}><Btn onClick={markBest}>Marcar mis 5 más vendidos</Btn>{msg && <span className="muted sm">{msg}</span>}</div>
  </>;
}

function OdooExport() {
  const { state } = useStore();
  const [msg, setMsg] = useState('');
  const go = kind => { const n = downloadOdoo(state, kind); setMsg(`Listo: ${n} fila${n === 1 ? '' : 's'} en el archivo de ${ODOO_LABEL[kind]}.`); };
  return (
    <div className="stack">
      <a className="btn" href="#/apps/conexiones" style={{ alignSelf: 'flex-start' }}>← Conexiones</a>
      <Card title="Odoo (ERP)">
        <p className="muted sm" style={{ marginTop: 0 }}>Descarga archivos CSV con las columnas que Odoo reconoce solo. En Odoo: abre la lista (Productos, Contactos o Pedidos de venta) → ⚙ → <b>Importar registros</b> → sube el archivo → <b>Probar</b> → <b>Importar</b>. Importa primero productos y clientes, después los pedidos.</p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Btn variant="primary" onClick={() => go('productos')}>Productos y variantes</Btn>
          <Btn onClick={() => go('clientes')}>Clientes</Btn>
          <Btn onClick={() => go('pedidos')}>Pedidos</Btn>
        </div>
        {msg && <p className="tc-msg blue">{msg}</p>}
        <p className="muted sm">Cada producto lleva su referencia interna (SKU o el id de Nexlora), así Odoo no lo duplica si lo vuelves a importar. Los precios salen tal cual están en tu tienda.</p>
      </Card>
    </div>
  );
}

function External() {
  return (
    <div className="stack">
      <Card><p className="muted sm" style={{ margin: 0 }}>Las que dicen «Configurar» ya funcionan. Las demás necesitan cuentas y claves de terceros guardadas en el servidor (nunca en el navegador), así que siguen pendientes.</p></Card>
      <div className="apps">{EXTERNAL.map(a => <AppCard key={a.name} a={a}><div className="row between"><span className="muted sm">{a.cat}</span>{a.to ? <a className="btn" href={a.to}>Configurar</a> : <Badge tone="purple">Próximamente</Badge>}</div></AppCard>)}</div>
    </div>
  );
}

// Reseñas: resumen, filtros (estado, estrellas, producto, texto) y aprobar en bloque.
function ReviewsAdmin() {
  const { state, mutate } = useStore();
  const all = state.reviews || [];
  const pend = all.filter(r => r.status === 'pendiente');
  const [st, setSt] = useState(pend.length ? 'pendiente' : 'todas');
  const [stars, setStars] = useState(0);
  const [pid, setPid] = useState('');
  const [q, setQ] = useState('');
  const pub = all.filter(r => r.status === 'aprobada');
  const avg = pub.length ? pub.reduce((a, r) => a + r.stars, 0) / pub.length : 0;
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const prod = id => state.products.find(p => p.id === id);
  const list = all.filter(r => (st === 'todas' || r.status === st) && (!stars || r.stars === stars) && (!pid || r.productId === pid) && (!q || norm(r.name + ' ' + r.text + ' ' + prod(r.productId)?.title).includes(norm(q))));
  if (!all.length) return <p className="muted sm">Aún no hay reseñas. Cuando un cliente opine en la ficha de un producto, aparece aquí para aprobarla.</p>;
  const approve = ids => mutate(s => s.reviews.forEach(r => { if (ids.includes(r.id)) r.status = 'aprobada'; }));
  return (
    <div className="stack" style={{ marginTop: 12 }}>
      <div className="stat-strip">
        <div><span>Calificación</span><b>{avg.toFixed(1)} <span className="stars-sm">{'★'.repeat(Math.round(avg))}</span></b><small>{pub.length} publicadas</small></div>
        <div><span>Por aprobar</span><b>{pend.length}</b></div>
        {[5, 4, 3].map(n => <div key={n}><span>{n} estrellas</span><b>{pub.filter(r => r.stars === n).length}</b><div className="mini-bar"><i style={{ width: (pub.length ? pub.filter(r => r.stars === n).length / pub.length * 100 : 0) + '%' }} /></div></div>)}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div className="ios-seg">{[['pendiente', `Por aprobar (${pend.length})`], ['aprobada', 'Publicadas'], ['todas', 'Todas']].map(([k, l]) => <button key={k} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{l}</button>)}</div>
        <div className="ios-seg">{[0, 5, 4, 3, 2, 1].map(n => <button key={n} className={stars === n ? 'on' : ''} onClick={() => setStars(n)}>{n ? n + '★' : 'Todas'}</button>)}</div>
        <select className="input" style={{ maxWidth: 240 }} value={pid} onChange={e => setPid(e.target.value)} aria-label="Producto"><option value="">Todos los productos</option>{[...new Set(all.map(r => r.productId))].map(id => <option key={id} value={id}>{prod(id)?.title || id}</option>)}</select>
        <input className="input" style={{ maxWidth: 220 }} placeholder="Buscar en reseñas" value={q} onChange={e => setQ(e.target.value)} />
        {list.some(r => r.status === 'pendiente') && <Btn variant="primary" onClick={() => approve(list.filter(r => r.status === 'pendiente').map(r => r.id))}>Aprobar todas ({list.filter(r => r.status === 'pendiente').length})</Btn>}
      </div>
      {list.length ? <table className="table"><tbody>{list.map(r => (
        <tr key={r.id}><td style={{ whiteSpace: 'nowrap' }}><span className="stars-sm">{'★'.repeat(r.stars)}</span><span className="muted">{'★'.repeat(5 - r.stars)}</span></td>
          <td>{prod(r.productId)?.image && <img className="rv-thumb" src={prod(r.productId).image} alt="" loading="lazy" />}<b>{r.name}</b> · {prod(r.productId)?.title}<div className="sm">{r.text}</div><div className="muted sm">{fmtDate(r.at)}</div></td>
          <td className="r">{r.status === 'pendiente' ? <div className="row end"><Btn onClick={() => approve([r.id])}>Aprobar</Btn><Btn variant="danger" onClick={() => mutate(s => { s.reviews = s.reviews.filter(x => x.id !== r.id); })}>Borrar</Btn></div> : <div className="row end"><Badge tone="green">publicada</Badge><Btn onClick={() => mutate(s => { s.reviews.find(x => x.id === r.id).status = 'pendiente'; })}>Ocultar</Btn></div>}</td></tr>
      ))}</tbody></table> : <p className="muted sm">Ninguna reseña con esos filtros.</p>}
    </div>
  );
}
