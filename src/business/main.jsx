// Nexlora Business: la suite del negocio (bandeja de todos los canales, contactos, ventas, publicaciones,
// estadísticas y ajustes). Misma cuenta y mismos datos de Nexo; los permisos los pone la base de datos (RLS).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Home as HomeI, MessageCircle, Users, KanbanSquare, CalendarDays, Share2, BarChart3, Settings as Cog, MoreHorizontal, LogIn, Store, ShieldCheck, CheckSquare, Megaphone, Search, Plus, WifiOff } from 'lucide-react';
import * as D from './data.js';
import { getConfig } from '../server/client.js';
import { Inbox, Tasks, Broadcast } from '../nexo/web/Staff.jsx';
import Finder from './Finder.jsx';
import { BizCtx, useBiz, Avatar, Toaster, Sheet, Err, go, toast } from './ui.jsx';
import Home from './Home.jsx';
import Contacts, { DealForm } from './Contacts.jsx';
import Pipeline from './Pipeline.jsx';
import Publish from './Publish.jsx';
import Social from './Social.jsx';
import Stats from './Stats.jsx';
import BizSettings from './Settings.jsx';
import '../nexo/web/nexoweb.css';
import './business.css';

function useHash() {
  const [h, setH] = useState(location.hash.slice(1) || '/inicio');
  useEffect(() => { const f = () => setH(location.hash.slice(1) || '/inicio'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}

const NAV = [
  ['inicio', 'Inicio', HomeI, 1], ['bandeja', 'Bandeja', MessageCircle, 1], ['contactos', 'Contactos', Users, 1], ['ventas', 'Ventas', KanbanSquare, 1],
  ['tareas', 'Tareas', CheckSquare, 1], ['publicar', 'Publicar', CalendarDays, 1], ['difusiones', 'Difusiones', Megaphone, 3], ['social', 'Social', Share2, 1],
  ['estadisticas', 'Estadísticas', BarChart3, 3], ['ajustes', 'Ajustes', Cog, 1],
];
const TABS = ['inicio', 'bandeja', 'contactos', 'publicar'];

// ---------- Entrar ----------
function Auth() {
  const [f, setF] = useState({ email: '', password: '' });
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setMsg(''); setBusy(true);
    try { await D.signIn(f.email.trim(), f.password); } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="bz-auth">
      <div className="bz-auth-art">
        <div className="bz-brand" style={{ padding: 0 }}><img src="brand/business-icon.svg" alt="" /><span><b>Nexlora Business</b><small>Para tiendas Nexlora</small></span></div>
        <div>
          <h1>Todo tu negocio, en un solo lugar.</h1>
          <p>Responde los chats de todos los canales, conoce a cada cliente, mueve tus ventas, programa tus publicaciones y mira qué está funcionando.</p>
        </div>
        <ul className="bz-auth-list">
          <li><span><MessageCircle size={17} /></span>WhatsApp, Instagram, Messenger, chat web, SMS y correo juntos</li>
          <li><span><Users size={17} /></span>Un contacto por persona, con sus pedidos e historial</li>
          <li><span><BarChart3 size={17} /></span>Ventas, tiempos de respuesta y cupo gratis de WhatsApp</li>
          <li><span><ShieldCheck size={17} /></span>Tu equipo con niveles: cada quien ve lo que le toca</li>
        </ul>
      </div>
      <div className="bz-auth-box"><div>
        <h2>Entrar</h2>
        <p className="bz-help" style={{ marginBottom: 18 }}>Con la misma cuenta del panel de tu tienda y de Nexo.</p>
        <form onSubmit={submit} className="bz-form">
          <label className="bz-field">Correo<input type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} autoComplete="email" required /></label>
          <label className="bz-field">Contraseña<input type="password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} autoComplete="current-password" minLength={8} required /></label>
          <Err msg={msg} />
          <button className="bz-btn mint" disabled={busy} style={{ padding: '12px 16px' }}><LogIn size={16} />{busy ? 'Entrando…' : 'Entrar'}</button>
          <p className="bz-help">¿Olvidaste la contraseña? <a className="bz-link" href="nexo.html">Recupérala en Nexo</a> y vuelve aquí. ¿Aún no tienes tienda? <a className="bz-link" href="./">Créala gratis</a>.</p>
        </form>
      </div></div>
    </div>
  );
}

// ---------- App ----------
function App() {
  const hash = useHash();
  const [path, qs] = hash.split('?');
  const parts = path.split('/').filter(Boolean);
  const page = parts[0] || 'inicio';
  const [sess, setSess] = useState(undefined);
  const [me, setMe] = useState(null);
  const [shops, setShops] = useState(null);
  const [shopId, setShopId] = useState(() => { try { return localStorage.getItem('bz-shop') || ''; } catch { return ''; } });
  const [threads, setThreads] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [quick, setQuick] = useState([]);
  const [team, setTeam] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [links, setLinks] = useState({});
  const [deals, setDeals] = useState([]);
  const [settings, setSettings] = useState(null);
  const [meta, setMeta] = useState(null); // qué redes de Meta están listas para publicar (Meta lo confirma)
  const loadMeta = id => D.metaStatus(id).then(m => { if (shopRef.current === id) setMeta(m); });
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false); // ya llegaron los datos de la tienda abierta
  const [failed, setFailed] = useState(false); const [online, setOnline] = useState(navigator.onLine);
  const [more, setMore] = useState(false);
  const [finder, setFinder] = useState(false);
  useEffect(() => { const k = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFinder(f => !f); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const shopRef = useRef(''); shopRef.current = shopId;

  useEffect(() => {
    if (!getConfig()) { setSess(null); setErr('Nexlora Business no está conectado a un servidor.'); return; }
    let sub;
    D.client().then(c => { c.auth.getSession().then(r => setSess(r.data.session)); sub = c.auth.onAuthStateChange((_e, s) => setSess(s)).data.subscription; });
    return () => sub?.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sess) { if (sess === null) { setMe(null); setShops(null); } return; }
    Promise.all([D.profile(), D.myShops()]).then(([p, s]) => {
      setMe(p); setShops(s);
      if (s.length && !s.some(x => x.id === shopRef.current)) setShopId(s[0].id);
    }).catch(e => setErr(e.message));
  }, [sess?.user?.id]);

  const shop = shops?.find(s => s.id === shopId) || null;
  const rank = D.RANK[shop?.role] || 0;
  useEffect(() => { if (shopId) try { localStorage.setItem('bz-shop', shopId); } catch { /* */ } }, [shopId]);

  const loadShop = useCallback(async id => {
    const [th, tk, qk, tm, ct, lk, dl, st] = await Promise.all([
      D.threads([id]), D.tasks([id]), D.quick([id]), D.team(id).then(r => r.members).catch(() => []),
      D.contacts(id), D.threadContacts(id), D.deals(id), D.settings(id),
    ]);
    if (shopRef.current !== id) return;
    setThreads(th); setTasks(tk); setQuick(qk); setTeam(tm); setContacts(ct); setLinks(Object.fromEntries(lk.map(x => [x.thread_id, x.contact_id]))); setDeals(dl); setSettings(st); setReady(true); setFailed(false);
  }, []);
  const load = id => loadShop(id).catch(e => { if (shopRef.current === id) { setErr(e.message); setFailed(true); } });
  // Sin internet se avisa; al volver, se traen los datos al día.
  useEffect(() => {
    const on = () => { setOnline(true); if (shopRef.current) { setErr(''); load(shopRef.current); } }; const off = () => setOnline(false);
    addEventListener('online', on); addEventListener('offline', off); return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);
  useEffect(() => {
    if (!shop) return;
    setThreads([]); setContacts([]); setDeals([]); setSettings(null); setMeta(null); setTasks([]); setQuick([]); setLinks({}); setReady(false); setFailed(false);
    load(shop.id);
    loadMeta(shop.id);
  }, [shop?.id]);

  // Tiempo real: chats (de Nexo) y contactos/oportunidades (de Business), solo de la tienda abierta.
  useEffect(() => {
    if (!shop) return;
    const id = shop.id; let alive = true; const offs = [];
    D.live(
      m => { dispatchEvent(new CustomEvent('nexo:msg', { detail: m })); },
      (t, ev) => { if (!t?.id || t.shop_id !== id) return; setThreads(ts => ev === 'INSERT' || !ts.some(x => x.id === t.id) ? [t, ...ts.filter(x => x.id !== t.id)] : ts.map(x => x.id === t.id ? { ...x, ...t } : x)); },
      (t, ev, old) => setTasks(ts => ev === 'DELETE' ? ts.filter(x => x.id !== old?.id) : t?.shop_id === id ? [t, ...ts.filter(x => x.id !== t.id)] : ts),
    ).then(f => alive ? offs.push(f) : f());
    D.liveBiz(id,
      (c, ev, old) => setContacts(cs => ev === 'DELETE' || c?.merged_into ? cs.filter(x => x.id !== (old?.id || c?.id)) : cs.some(x => x.id === c.id) ? cs.map(x => x.id === c.id ? { ...x, ...c } : x) : [c, ...cs]),
      (d, ev, old) => setDeals(ds => ev === 'DELETE' ? ds.filter(x => x.id !== old?.id) : ds.some(x => x.id === d.id) ? ds.map(x => x.id === d.id ? { ...x, ...d } : x) : [...ds, d]),
    ).then(f => alive ? offs.push(f) : f());
    // Respaldo por si se corta el tiempo real (también trae los contactos nuevos de chats nuevos).
    const poll = setInterval(() => { D.threads([id]).then(th => alive && setThreads(th)).catch(() => {}); D.threadContacts(id).then(lk => alive && setLinks(Object.fromEntries(lk.map(x => [x.thread_id, x.contact_id])))).catch(() => {}); }, 45000);
    return () => { alive = false; offs.forEach(f => f()); clearInterval(poll); };
  }, [shop?.id]);

  // Un chat nuevo crea su contacto en el servidor: se trae el vínculo cuando aparece un hilo que no conocemos.
  const known = useRef(new Set());
  useEffect(() => {
    if (!shop) return;
    const fresh = threads.some(t => !links[t.id] && !known.current.has(t.id));
    threads.forEach(t => known.current.add(t.id));
    const id = shop.id; const same = f => x => { if (shopRef.current === id) f(x); };
    if (fresh) setTimeout(() => { D.threadContacts(id).then(same(lk => setLinks(Object.fromEntries(lk.map(x => [x.thread_id, x.contact_id]))))).catch(() => {}); D.contacts(id).then(same(setContacts)).catch(() => {}); }, 800);
  }, [threads]);

  const waiting = threads.filter(t => t.unread > 0).length;
  useEffect(() => { document.title = waiting ? `(${waiting}) Nexlora Business` : 'Nexlora Business'; }, [waiting]);
  useEffect(() => { setMore(false); }, [hash]);

  const ctx = useMemo(() => ({ me, shop, shops, rank, threads, setThreads, tasks, setTasks, quick, setQuick, ready, team, contacts, setContacts, links, deals, setDeals, settings, setSettings, meta,
    reload: () => shop && loadShop(shop.id), reloadMeta: () => shop && loadMeta(shop.id), stages: settings?.stages || D.DEFAULT_STAGES }),
  [me, shop, shops, rank, threads, tasks, quick, team, contacts, links, deals, settings, meta, ready]);

  if (sess === undefined) return <div className="nx-center"><img src="brand/business-icon.svg" alt="Cargando" width="56" height="56" className="nx-logo pulse" style={{ background: 'none', boxShadow: 'none' }} /></div>;
  if (!sess) return <>{err && <div className="nx-topnote">{err}</div>}<Auth /></>;
  if (!me || !shops) return <div className="nx-center"><img src="brand/business-icon.svg" alt="Cargando" width="56" height="56" className="nx-logo pulse" style={{ background: 'none', boxShadow: 'none' }} /></div>;
  if (!shops.length) return (
    <div className="nx-center"><div className="bz-card" style={{ maxWidth: 440, textAlign: 'center', display: 'grid', gap: 12, justifyItems: 'center' }}>
      <Store size={36} /><h2 style={{ margin: 0 }}>Aún no tienes una tienda</h2>
      <p className="bz-help">Nexlora Business es para dueños y equipos de tiendas Nexlora. Crea tu tienda gratis o pídele al dueño de una tienda que te invite.</p>
      <div style={{ display: 'flex', gap: 8 }}><a className="bz-btn mint" href="./">Crear mi tienda</a><a className="bz-btn ghost" href="nexo.html">Ir a mis chats</a></div>
      <button className="bz-link" onClick={() => D.signOut()}>Cerrar sesión ({me.email})</button>
    </div></div>
  );

  const nav = NAV.filter(([, , , need]) => rank >= need);
  const lateTasks = tasks.filter(x => !x.done && x.due_at && new Date(x.due_at) < new Date() && (x.assignee === me.id || rank >= 3)).length;
  const badge = k => k === 'bandeja' ? waiting : k === 'tareas' ? lateTasks : 0;
  const allowed = nav.some(([k]) => k === page) ? page : 'inicio';
  const openThread = page === 'bandeja' && /^[0-9a-f-]{36}$/.test(parts[1] || '') ? parts[1] : null;
  const ShopPick = ({ cls }) => shops.length > 1
    ? <select className={cls} value={shopId} onChange={e => { setShopId(e.target.value); go('/inicio'); }} aria-label="Tienda">{shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
    : <span className={cls} style={{ fontWeight: 700, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shop?.name}</span>;

  return (
    <BizCtx.Provider value={ctx}>
      <div className={`bz-app ${openThread ? 'chat-open' : ''}`}>
        <header className="bz-top">
          <img src="brand/business-icon.svg" alt="" /><ShopPick />
          <button className="bz-iconbtn" style={{ color: '#fff' }} onClick={() => setFinder(true)} aria-label="Buscar"><Search size={19} /></button>
          <a href="#/ajustes" aria-label="Mi cuenta"><Avatar name={me.name || me.email} size={30} /></a>
        </header>
        <nav className="bz-side" aria-label="Secciones">
          <a className="bz-brand" href="#/inicio"><img src="brand/business-icon.svg" alt="" /><span><b>Nexlora Business</b><small>{D.ROLE_LABEL[shop?.role] || ''}</small></span></a>
          <div className="bz-shop"><Store size={15} /><ShopPick /></div>
          <button className="bz-nav" onClick={() => setFinder(true)} style={{ border: '1px solid #ffffff14', background: 'none', marginBottom: 8, font: 'inherit', cursor: 'pointer' }}><Search size={17} />Buscar<kbd style={{ marginLeft: 'auto', fontSize: 11, color: '#8d93bd', fontFamily: 'inherit' }}>Ctrl K</kbd></button>
          {nav.map(([k, l, I]) => <a key={k} href={`#/${k}`} className={`bz-nav ${allowed === k ? 'on' : ''}`} aria-current={allowed === k ? 'page' : undefined}><I size={18} />{l}{badge(k) > 0 && <em>{badge(k)}</em>}</a>)}
          <span className="bz-side-sp" />
          <a className="bz-me" href="#/ajustes"><Avatar name={me.name || me.email} size={32} /><span><b>{me.name || 'Mi cuenta'}</b><small>{me.email}</small></span></a>
        </nav>
        <main className="bz-main">
          {!online && <div className="nx-topnote" role="status"><WifiOff size={15} style={{ verticalAlign: '-3px', marginRight: 6 }} />Sin internet: lo que ves puede estar desactualizado.</div>}
          {err && <div className="nx-topnote">{err}{failed && <button style={{ textDecoration: 'underline', fontSize: 13 }} onClick={() => { setErr(''); load(shop.id); }}>Reintentar</button>}<button onClick={() => setErr('')} aria-label="Cerrar">×</button></div>}
          {!shop ? null
            : allowed === 'inicio' ? <Home />
            : allowed === 'bandeja' ? <div className="bz-inbox"><Inbox me={me} shops={[shop]} threads={threads} setThreads={setThreads} quick={quick} tasks={tasks} setTasks={setTasks} teamOf={() => team}
                openId={openThread} setOpenId={id => go(id ? `/bandeja/${id}` : '/bandeja')} sideExtra={th => <ContactCta th={th} />} /></div>
            : allowed === 'contactos' ? <Contacts id={parts[1]} q={new URLSearchParams(qs || '')} />
            : allowed === 'ventas' ? <Pipeline />
            : allowed === 'tareas' ? <div className="bz-scroll bz-nexo"><Tasks me={me} shops={[shop]} tasks={tasks} setTasks={setTasks} teamOf={() => team} onOpen={id => go(`/bandeja/${id}`)} /></div>
            : allowed === 'difusiones' ? <div className="bz-scroll bz-nexo"><Broadcast shops={[shop]} picker={p => <PickContacts {...p} />} /></div>
            : allowed === 'publicar' ? <Publish q={new URLSearchParams(qs || '')} />
            : allowed === 'social' ? <Social />
            : allowed === 'estadisticas' ? <Stats />
            : <BizSettings onShop={setShopId} />}
        </main>
        <nav className="bz-tabs" aria-label="Secciones">
          {TABS.map(k => { const [, l, I] = NAV.find(n => n[0] === k); return <a key={k} href={`#/${k}`} className={allowed === k ? 'on' : ''} aria-current={allowed === k ? 'page' : undefined}><I size={21} />{l}{badge(k) > 0 && <em>{badge(k)}</em>}</a>; })}
          <button className={!TABS.includes(allowed) ? 'on' : ''} onClick={() => setMore(true)}><MoreHorizontal size={21} />Más{lateTasks > 0 && !TABS.includes('tareas') && <em aria-label={`${lateTasks} tareas atrasadas`}>{lateTasks}</em>}</button>
        </nav>
        {more && <Sheet title="Más" onClose={() => setMore(false)}>
          <div className="bz-rows">{nav.filter(([k]) => !TABS.includes(k)).map(([k, l, I]) => <a key={k} className="bz-row" href={`#/${k}`}><I size={19} /><span className="bz-row-b"><b>{l}</b></span>{badge(k) > 0 && <span className="bz-chip red">{badge(k)} {k === 'tareas' ? (badge(k) === 1 ? 'atrasada' : 'atrasadas') : ''}</span>}</a>)}</div>
        </Sheet>}
        {finder && <Finder onClose={() => setFinder(false)} pages={nav} />}
        <Toaster />
      </div>
    </BizCtx.Provider>
  );
}

// En la bandeja: acceso directo a la ficha completa del contacto (pedidos, notas, oportunidades).
function ContactCta({ th }) {
  const { links, contacts, rank, setDeals } = useBiz(); const [deal, setDeal] = useState(false);
  const c = contacts.find(x => x.id === links[th.id]);
  if (!c) return null;
  return <><a className="bz-contact-cta" href={`#/contactos/${c.id}`}><Users size={16} /><span style={{ flex: 1 }}>Ver contacto completo<br /><small style={{ fontWeight: 500 }}>Pedidos, notas y oportunidades de {c.name || 'esta persona'}</small></span></a>
    {rank >= 2 && <button className="bz-btn ghost sm bz-cta-deal" onClick={() => setDeal(true)}><Plus size={14} />Crear oportunidad de venta</button>}
    {deal && <DealForm contact={c} onClose={() => setDeal(false)} onDone={d => { setDeals(ds => [...ds.filter(x => x.id !== d.id), d]); setDeal(false); toast('Oportunidad creada'); }} />}</>;
}

if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:') addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
createRoot(document.getElementById('root')).render(<App />);

// Difusiones: llena los destinatarios con los contactos (todos o por etiqueta). Solo datos de la ficha, nunca los «claimed».
function PickContacts({ channel, setList }) {
  const { contacts } = useBiz();
  const [tag, setTag] = useState('');
  const tags = [...new Set(contacts.flatMap(c => c.tags || []))].sort();
  const mail = channel === 'email';
  const list = contacts.filter(c => (!tag || (c.tags || []).includes(tag)) && (mail ? c.emails?.length : c.phones?.length));
  return (
    <div className="bz-pick">
      <span>Desde contactos</span>
      <select value={tag} onChange={e => setTag(e.target.value)} aria-label="Etiqueta"><option value="">Todos</option>{tags.map(t => <option key={t} value={t}>{t}</option>)}</select>
      <button type="button" className="bz-btn ghost sm" disabled={!list.length} onClick={() => setList(list.map(c => `${mail ? c.emails[0] : c.phones[0]}, ${(c.name || '').replace(/[,;\t\n]/g, ' ')}`).join('\n'))}>
        Usar {list.length} {list.length === 1 ? 'contacto' : 'contactos'}</button>
      <small>{list.length > 200 ? 'Cada envío sale a 200 personas como máximo: usa etiquetas para hacer grupos. ' : ''}Usa los {mail ? 'correos' : 'celulares'} de la ficha de cada contacto (no los «sin confirmar»). Envía solo a quienes aceptaron recibir mensajes.</small>
    </div>
  );
}
