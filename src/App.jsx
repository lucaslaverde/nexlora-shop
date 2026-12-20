import React, { useEffect, useState } from 'react';
import { Home, ShoppingBag, Tag, Users, Megaphone, Percent, FileText, BarChart3, Store, Puzzle, Settings, Search, ExternalLink, Bot, Bell, Code2, MessagesSquare, KanbanSquare, Zap, Gift, Truck , Scale } from 'lucide-react';
import { useStore } from './store.jsx';
import { currentRoute, enableCleanRoutes } from './router.js';
import Storefront from './storefront/Storefront.jsx';
import Editor from './editor/Editor.jsx';
import Dashboard from './admin/Dashboard.jsx';
import Orders from './admin/Orders.jsx';
import Products from './admin/Products.jsx';
import Customers from './admin/Customers.jsx';
import Marketing from './admin/Marketing.jsx';
import Discounts from './admin/Discounts.jsx';
import Content from './admin/Content.jsx';
import Analytics from './admin/Analytics.jsx';
import OnlineStore from './admin/OnlineStore.jsx';
import Apps from './admin/Apps.jsx';
import SettingsPage from './admin/Settings.jsx';
import Community from './admin/Community.jsx';
import Pqr from './admin/Pqr.jsx';
import Inbox from './admin/Inbox.jsx';
import Pipelines from './admin/Pipelines.jsx';
import Automations from './admin/Automations.jsx';
import Games from './admin/Games.jsx';
import Assistant from './admin/Assistant.jsx';
import ServerGate from './server/ServerGate.jsx';
import StoreSwitcher from './stores/StoreSwitcher.jsx';
import Sections from './admin/Sections.jsx';
import Suppliers from './admin/Suppliers.jsx';

// Ruta actual: del # (panel, editor y enlaces viejos) o de la dirección normal de la tienda pública.
export function useHash() {
  const [h, setH] = useState(() => currentRoute());
  useEffect(() => {
    const f = () => setH(currentRoute());
    window.addEventListener('hashchange', f); window.addEventListener('nx-route', f); window.addEventListener('popstate', f);
    return () => { window.removeEventListener('hashchange', f); window.removeEventListener('nx-route', f); window.removeEventListener('popstate', f); };
  }, []);
  return h;
}

// Menú lateral como el de Shopify: al entrar a una sección se despliegan sus submenús.
const NAV = [
  { to: '/', label: 'Inicio', icon: Home },
  { to: '/pedidos', label: 'Pedidos', icon: ShoppingBag, badge: 'orders', sub: [['/pedidos/borradores', 'Borradores'], ['/pedidos/abandonados', 'Checkouts abandonados']] },
  { to: '/productos', label: 'Productos', icon: Tag, sub: [['/productos/colecciones', 'Colecciones'], ['/productos/inventario', 'Inventario'], ['/productos/tarjetas', 'Tarjetas de regalo']] },
  { to: '/proveedores', label: 'Proveedores', icon: Truck, sub: [['/proveedores/reponer', 'Por reponer'], ['/proveedores/ordenes', 'Órdenes de compra']] },
  { to: '/clientes', label: 'Clientes', icon: Users, sub: [['/clientes/segmentos', 'Segmentos']] },
  { to: '/descuentos', label: 'Descuentos', icon: Percent, sub: [['/descuentos/codigos', 'Códigos'], ['/descuentos/personales', 'Códigos personales']] },
  { to: '/contenido', label: 'Contenido', icon: FileText, sub: [['/contenido/metaobjetos', 'Metaobjetos'], ['/contenido/archivos', 'Archivos'], ['/contenido/menus', 'Menús'], ['/contenido/blog', 'Blog']] },
  { to: '/analiticas', label: 'Analíticas', icon: BarChart3, sub: [['/analiticas/tableros', 'Tableros'], ['/analiticas/informes', 'Informes'], ['/analiticas/resumen', 'Resumen y preguntas'], ['/analiticas/anuncios', 'Anuncios y atribución'], ['/analiticas/crm', 'CRM, WhatsApp y juegos'], ['/analiticas/utm', 'Enlaces con UTM']] },
  { sep: 'CRM y ventas por chat' },
  { to: '/conversaciones', label: 'Conversaciones', icon: MessagesSquare, badge: 'chats' },
  { to: '/pqr', label: 'PQR y reclamos', icon: Scale, badge: 'pqr' },
  { to: '/pipelines', label: 'Pipelines y tareas', icon: KanbanSquare, badge: 'tasks', sub: [['/pipelines/chat', 'Ventas por chat'], ['/pipelines/leads', 'Leads'], ['/pipelines/post', 'Postventa'], ['/pipelines/tareas', 'Tareas']] },
  { to: '/automatizaciones', label: 'Automatizaciones', icon: Zap, sub: [['/automatizaciones/plantillas', 'Plantillas de WhatsApp'], ['/automatizaciones/registro', 'Registro']] },
  { sep: 'Marketing' },
  { to: '/marketing', label: 'Campañas', icon: Megaphone },
  { to: '/juegos', label: 'Juegos y premios', icon: Gift },
  { sep: 'Canales de venta' },
  { to: '/tienda-online', label: 'Tienda online', icon: Store, sub: [['/tienda-online/secciones', 'Secciones de la página'], ['/tienda-online/temas', 'Temas'], ['/tienda-online/paginas', 'Páginas'], ['/tienda-online/preferencias', 'Preferencias']] },
  { to: '/asistente', label: 'Asistente de chat', icon: Bot },
  { sep: 'Más' },
  { to: '/comunidad', label: 'Comunidad de código', icon: Code2, badge: 'community', sub: [['/comunidad/enviar', 'Enviar código'], ['/comunidad/revision', 'Revisión del equipo']] },
  { to: '/apps', label: 'Apps', icon: Puzzle, sub: [['/apps/formularios', 'Formularios'], ['/apps/tienda', 'Tienda de apps'], ['/apps/conexiones', 'Conexiones externas']] },
];

export default function App() {
  const hash = useHash();
  const { server } = useStore();
  // Tienda pública: direcciones normales (/producto/…) en vez de #/tienda/… (dentro de un iframe, no).
  const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();
  if (server.mode === 'public' && server.status === 'ready' && !embedded) enableCleanRoutes();
  let [path] = hash.split('?');
  if (server.mode !== 'demo' && server.status !== 'ready') return <ServerGate />;
  // Un cliente con el enlace público solo ve la tienda (nunca el panel ni el editor).
  if (server.mode === 'public' && !path.startsWith('/tienda')) path = '/tienda';
  if (path.startsWith('/tienda/') || path === '/tienda') return <Storefront path={path.replace(/^\/tienda/, '')} />;
  if (path.startsWith('/vista-previa')) return <Storefront path={path.replace(/^\/vista-previa/, '')} preview />;
  if (path.startsWith('/editor/')) return <Editor pageId={path.split('/')[2]} />;
  return <AdminShell path={path} />;
}

function AdminShell({ path }) {
  const { state, server } = useStore();
  const [menu, setMenu] = useState(false);
  const seg = path.split('/').filter(Boolean);
  const pending = state.orders.filter(o => o.fulfillment === 'sin preparar').length;
  const review = (state.community || []).filter(c => c.status === 'pendiente').length;
  const chats = (state.conversations || []).filter(c => c.unread > 0 || c.messages.some(m => m.from === 'sugerencia')).length;
  const pqrs = (state.pqrs || []).filter(q => q.status === 'radicada' || q.status === 'tramite').length;
  const tasks = (state.tasks || []).filter(t => !t.done).length;
  useEffect(() => setMenu(false), [path]);

  let page;
  switch (seg[0]) {
    case undefined: page = <Dashboard />; break;
    case 'pedidos': page = <Orders id={seg[1]} sub={seg[2]} />; break;
    case 'productos': page = <Products sub={seg[1]} id={seg[2]} />; break;
    case 'proveedores': page = <Suppliers sub={seg[1]} id={seg[2]} />; break;
    case 'clientes': page = <Customers id={seg[1]} sub={seg[2]} />; break;
    case 'marketing': page = <Marketing />; break;
    case 'descuentos': page = <Discounts sub={seg[1]} id={seg[2]} />; break;
    case 'contenido': page = <Content sub={seg[1]} />; break;
    case 'analiticas': page = <Analytics sub={seg[1]} id={seg[2]} />; break;
    case 'tienda-online': page = seg[1] === 'secciones' ? <Sections pageId={seg[2]} /> : <OnlineStore sub={seg[1]} />; break;
    case 'apps': page = <Apps sub={seg[1]} id={seg[2]} sub2={seg[3]} />; break;
    case 'comunidad': page = <Community sub={seg[1]} />; break;
    case 'conversaciones': page = <Inbox id={seg[1]} />; break;
    case 'pqr': page = <Pqr id={seg[1]} />; break;
    case 'pipelines': page = <Pipelines sub={seg[1]} />; break;
    case 'automatizaciones': page = <Automations sub={seg[1]} />; break;
    case 'juegos': page = <Games id={seg[1]} />; break;
    case 'asistente': page = <Assistant />; break;
    case 'configuracion': page = <SettingsPage tab={seg[1] || 'general'} />; break;
    default: page = <Dashboard />;
  }
  const active = to => (to === '/' ? path === '/' : path.startsWith(to));

  return (
    <div className="shell">
      <header className="topbar">
        <button className="burger" onClick={() => setMenu(!menu)} aria-label="Menú">☰</button>
        <a href="#/" className="brand"><img className="brand-mark" src="brand/nexlora-shop-icon.svg" alt="" />Nexlora <b>Shop</b></a>
        <GlobalSearch />
        <div className="row top-actions">
          <a className="icon-btn" href="#/tienda" target="_blank" rel="noreferrer" title="Ver tienda"><ExternalLink size={18} /></a>
          <a className="icon-btn" title="Asistente de chat" href="#/asistente"><Bot size={18} /></a>
          <Notifications pending={pending} />
          <div className="avatar">{state.settings.storeName.slice(0, 2).toUpperCase()}</div>
        </div>
      </header>
      <aside className={'sidebar' + (menu ? ' open' : '')}>
        <StoreSwitcher />
        <nav>
          {NAV.map((n, i) => n.sep ? <div key={i} className="nav-sep">{n.sep}</div> : (
            <React.Fragment key={n.to}>
              <a href={'#' + n.to} className={active(n.to) && !(n.sub || []).some(([to]) => path.startsWith(to)) ? 'on' : active(n.to) ? 'on-parent' : ''}><n.icon size={18} />{n.label}{n.badge === 'orders' && pending > 0 && <em>{pending}</em>}{n.badge === 'community' && review > 0 && <em>{review}</em>}{n.badge === 'chats' && chats > 0 && <em>{chats}</em>}{n.badge === 'tasks' && tasks > 0 && <em>{tasks}</em>}{n.badge === 'pqr' && pqrs > 0 && <em className="warn">{pqrs}</em>}</a>
              {active(n.to) && n.sub && <div className="nav-sub">{n.sub.map(([to, label]) => <a key={to} href={'#' + to} className={path.startsWith(to) ? 'on' : ''}>{label}</a>)}</div>}
            </React.Fragment>
          ))}
        </nav>
        <a href="#/configuracion" className={'nav-bottom' + (active('/configuracion') ? ' on' : '')}><Settings size={18} />Configuración</a>
      </aside>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <main className="main">{page}</main>
    </div>
  );
}

function GlobalSearch() {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const res = !t ? [] : [
    ...state.products.filter(p => p.title.toLowerCase().includes(t)).map(p => ({ k: 'Producto', label: p.title, to: '#/productos/' + p.id })),
    ...state.orders.filter(o => String(o.number).includes(t)).map(o => ({ k: 'Pedido', label: '#' + o.number, to: '#/pedidos/' + o.id })),
    ...state.customers.filter(c => c.name.toLowerCase().includes(t) || c.email.includes(t)).map(c => ({ k: 'Cliente', label: c.name, to: '#/clientes/' + c.id })),
    ...state.pages.filter(p => p.title.toLowerCase().includes(t)).map(p => ({ k: 'Página', label: p.title, to: '#/editor/' + p.id })),
  ].slice(0, 8);
  return (
    <div className="search">
      <Search size={16} />
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar productos, pedidos, clientes, páginas…" onBlur={() => setTimeout(() => setQ(''), 200)} />
      {res.length > 0 && <div className="search-res">{res.map((r, i) => <a key={i} href={r.to}><em>{r.k}</em>{r.label}</a>)}</div>}
    </div>
  );
}

// Campana: avisos de los flujos («Avisar al equipo») y lo urgente del día.
function Notifications({ pending }) {
  const { state, mutate } = useStore();
  const [open, setOpen] = useState(false);
  const list = (state.notifications || []).slice(0, 30);
  const unread = list.filter(n => !n.read).length;
  const tasks = (state.tasks || []).filter(t => !t.done).length;
  const chats = (state.conversations || []).filter(c => c.unread > 0).length;
  const urgent = [pending > 0 && { text: `${pending} pedido${pending === 1 ? '' : 's'} por preparar`, to: '#/pedidos' }, tasks > 0 && { text: `${tasks} tarea${tasks === 1 ? '' : 's'} abierta${tasks === 1 ? '' : 's'}`, to: '#/pipelines/tareas' }, chats > 0 && { text: `${chats} chat${chats === 1 ? '' : 's'} sin leer`, to: '#/conversaciones' }].filter(Boolean);
  const markAll = () => mutate(st => (st.notifications || []).forEach(n => { n.read = true; }));
  useEffect(() => { if (!open) return; const f = e => { if (!e.target.closest('.notif')) setOpen(false); }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f); }, [open]);
  return (
    <div className="notif">
      <button className="icon-btn" title="Notificaciones" aria-label={`Notificaciones${unread ? `: ${unread} sin leer` : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}><Bell size={18} />{(unread > 0 || pending > 0) && <i className="dot">{unread || ''}</i>}</button>
      {open && <div className="notif-pop" role="dialog" aria-label="Notificaciones">
        <div className="row between notif-h"><b>Notificaciones</b>{unread > 0 && <button className="link sm" onClick={markAll}>Marcar todo como leído</button>}</div>
        {urgent.map(u => <a key={u.to} className="notif-it urgent" href={u.to} onClick={() => setOpen(false)}>{u.text}</a>)}
        {list.map(n => <a key={n.id} className={'notif-it' + (n.read ? '' : ' new')} href={n.to || '#/'} onClick={() => { mutate(st => { const x = st.notifications.find(y => y.id === n.id); if (x) x.read = true; }); setOpen(false); }}><span>{n.text}</span><small>{new Date(n.at).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></a>)}
        {!list.length && !urgent.length && <p className="muted sm" style={{ padding: 12, margin: 0 }}>Todo al día. Los flujos con «Avisar al equipo» dejan sus avisos aquí.</p>}
      </div>}
    </div>
  );
}
