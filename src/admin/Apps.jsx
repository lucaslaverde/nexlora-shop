import React, { useState } from 'react';
import { Star, MessageCircle, Users, ShoppingCart, Gift, Bot, CreditCard, Truck, Boxes, Package, Mail, Instagram, Search, BarChart3, Receipt, Globe, Check, Trash2, Sparkles } from 'lucide-react';
import { useStore, fmtDate } from '../store.jsx';
import { Card, PageHead, Badge, Btn, Field, Toggle, Tabs, Empty } from '../ui.jsx';
import Forms from './Forms.jsx';
import { FileText } from 'lucide-react';

// Apps propias de Nexlora: se instalan con un clic y funcionan en la tienda sin código.
export const NATIVE_APPS = [
  { id: 'reviews', icon: Star, name: 'Reseñas de productos', cat: 'Confianza', text: 'Estrellas en las tarjetas y un formulario en cada producto. Tú apruebas cada reseña antes de que se publique.' },
  { id: 'whatsapp', icon: MessageCircle, name: 'Botón de WhatsApp', cat: 'Ventas', text: 'Botón flotante con un mensaje que incluye el producto que la persona está viendo.' },
  { id: 'social', icon: Users, name: 'Prueba social', cat: 'Conversión', text: 'Avisos discretos con compras reales recientes («Laura de Medellín compró…»). Solo nombre y ciudad.' },
  { id: 'upsell', icon: ShoppingCart, name: 'Venta cruzada en el carrito', cat: 'Conversión', text: 'Sugiere un producto complementario dentro del carrito, con un clic para agregarlo.' },
];
const BUILT_IN = [
  { icon: FileText, name: 'Formularios', to: '#/apps/formularios', text: 'Ventanas, paneles y páginas que capturan celular, documento y cumpleaños.' },
  { icon: Gift, name: 'Juegos con premio', to: '#/juegos', text: 'Ruleta, raspa y gana, caja y cuestionario.' },
  { icon: Bot, name: 'Asistente de chat', to: '#/asistente', text: 'Lía vende por chat y crea pedidos.' },
  { icon: Sparkles, name: 'IA de Nexlora', to: '#/configuracion/ia', text: 'Páginas, textos, segmentos y análisis con Claude.' },
];
const EXTERNAL = [
  { cat: 'Pagos', icon: CreditCard, name: 'Wompi / PSE / Nequi', text: 'Pagos en Colombia.' },
  { cat: 'Pagos', icon: CreditCard, name: 'Mercado Pago', text: 'Checkout Pro con link de pago.' },
  { cat: 'Pagos', icon: CreditCard, name: 'Addi', text: 'Pagos a cuotas.' },
  { cat: 'Envíos', icon: Truck, name: 'Transportadoras', text: 'Guías y cotización en vivo.' },
  { cat: 'Proveedores', icon: Boxes, name: 'Proveedores y dropshipping', text: 'Catálogo y stock sincronizados.' },
  { cat: 'Proveedores', icon: Package, name: 'Impresión bajo demanda', text: 'Sin inventario.' },
  { cat: 'Mensajería', icon: MessageCircle, name: 'WhatsApp Business API', text: 'Envíos reales de flujos y campañas.' },
  { cat: 'Marketing', icon: Mail, name: 'Email (envío real)', text: 'Para flujos y campañas.' },
  { cat: 'Marketing', icon: Instagram, name: 'Instagram y Facebook Shop', text: 'Catálogo en Meta.' },
  { cat: 'Marketing', icon: Search, name: 'Google Shopping', text: 'Tus productos en Google.' },
  { cat: 'Analítica', icon: BarChart3, name: 'Meta Pixel + API de Conversiones', text: 'Ventas web y de chat a Meta.' },
  { cat: 'Operación', icon: Receipt, name: 'Facturación electrónica', text: 'Factura por pedido (DIAN).' },
  { cat: 'Operación', icon: Globe, name: 'Dominio propio', text: 'tutienda.com con SSL.' },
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
      {tab === 'conexiones' && <External />}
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
  const install = (id, v) => mutate(st => { st.apps[id] = { ...(st.apps[id] || {}), installed: v }; });
  return (
    <div className="apps">{NATIVE_APPS.map(a => {
      const on = !!state.apps?.[a.id]?.installed;
      return <AppCard key={a.id} a={a}><div className="row between"><span className="muted sm">{a.cat} · gratis</span>{on ? <Btn icon={Check} onClick={() => (location.hash = '#/apps/' + a.id)}>Abrir</Btn> : <Btn variant="primary" onClick={() => install(a.id, true)}>Instalar</Btn>}</div></AppCard>;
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
      {a.id === 'upsell' && <div className="grid-2">
        <Field label="Producto que se sugiere"><select className="input" value={cfg.productId ?? 'p4'} onChange={e => set('productId', e.target.value)}>{state.products.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
        <Field label="Texto"><input className="input" value={cfg.text ?? 'Complétalo con'} onChange={e => set('text', e.target.value)} /></Field>
      </div>}
      {a.id === 'reviews' && <>
        <div className="row between setting-row"><div><b>Aprobar antes de publicar</b><p className="muted sm">Recomendado: así nada falso o grosero sale en tu tienda.</p></div><Toggle checked={cfg.moderate !== false} onChange={v => set('moderate', v)} /></div>
        <ReviewsAdmin />
      </>}
    </Card>
  );
}

function External() {
  return (
    <div className="stack">
      <Card><p className="muted sm" style={{ margin: 0 }}>Estas conexiones necesitan cuentas y claves de terceros, así que se activan cuando Nexlora tenga servidor propio (las claves nunca van en el navegador).</p></Card>
      <div className="apps">{EXTERNAL.map(a => <AppCard key={a.name} a={a}><div className="row between"><span className="muted sm">{a.cat}</span><Badge tone="purple">Próximamente</Badge></div></AppCard>)}</div>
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
