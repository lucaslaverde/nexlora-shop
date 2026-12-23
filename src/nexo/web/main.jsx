// Nexo Web: la app de mensajería de Nexlora (tipo WhatsApp Web) para equipos de tiendas y sus clientes.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MessageCircle, CheckSquare, Users, Megaphone, Settings as Cog, LogOut, Smartphone, ShieldCheck, Bell, Store, X, Monitor, Plus, Trash2 } from 'lucide-react';
import * as D from './data.js';
import { getConfig } from '../../server/client.js';
import { Inbox, Tasks, Team, Broadcast, Qr } from './Staff.jsx';
import { MyChats } from './Customer.jsx';
import { Avatar } from './Chat.jsx';
import './nexoweb.css';

function useHash() {
  const [h, setH] = useState(location.hash.slice(1) || '/');
  useEffect(() => { const f = () => setH(location.hash.slice(1) || '/'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}
const parseHash = h => { const [p, qs] = h.split('?'); return { path: p, q: new URLSearchParams(qs || '') }; };
const isPhone = () => matchMedia('(max-width: 760px)').matches;
// ¿Llegó desde el enlace de «Olvidé mi contraseña»? (se lee antes de que Supabase limpie la dirección)
const FROM_RECOVERY = /type=recovery/.test(location.hash + location.search);
// Instalar Nexo como app (PWA): el navegador avisa con «beforeinstallprompt» (Chrome, Edge, Android);
// en iPhone se instala desde Safari → Compartir → «Agregar a inicio».
let installEvt = null; const installSubs = new Set();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installSubs.forEach(f => f()); });
addEventListener('appinstalled', () => { installEvt = null; installSubs.forEach(f => f()); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick(n => n + 1); installSubs.add(f); return () => installSubs.delete(f); }, []);
  const install = async () => { const e = installEvt; if (!e) return false; e.prompt(); const r = await e.userChoice.catch(() => null); installEvt = null; tick(n => n + 1); return r?.outcome === 'accepted'; };
  return { installed: standalone(), canPrompt: !!installEvt, ios: isIOS(), install };
}
function InstallCard() {
  const { installed, canPrompt, ios, install } = useInstall();
  if (installed) return <p className="nx-ok">✅ Estás usando Nexo como app instalada.</p>;
  return <>
    <p className="nx-sub">Instálala como una app: ícono propio, ventana sin barra del navegador y avisos aunque esté cerrada.</p>
    {canPrompt ? <button className="nx-btn" onClick={install}><Smartphone size={15} /> Instalar Nexo</button>
      : ios ? <ol className="nx-steps small"><li>Abre esta página en <b>Safari</b>.</li><li>Toca <b>Compartir</b> (el cuadro con la flecha).</li><li>Elige <b>Agregar a inicio</b> y luego <b>Agregar</b>.</li></ol>
      : <p className="nx-sub small">En Chrome o Edge: menú <b>⋮</b> → <b>Instalar Nexo</b> (o el ícono de instalar en la barra de direcciones). En Android: menú <b>⋮</b> → <b>Instalar app</b>.</p>}
  </>;
}
function InstallBanner() {
  const { installed, canPrompt, install } = useInstall();
  const [hide, setHide] = useState(() => { try { return localStorage.getItem('nx-install-hide') === '1'; } catch { return false; } });
  if (installed || hide || !canPrompt) return null;
  const close = () => { setHide(true); try { localStorage.setItem('nx-install-hide', '1'); } catch { /* */ } };
  return <div className="nx-install" role="region" aria-label="Instalar Nexo"><span className="nx-logo sm">N</span><span><b>Instala Nexo</b><small>Como app, con avisos en este dispositivo</small></span><button className="nx-btn" onClick={install}>Instalar</button><button className="nx-icon" onClick={close} aria-label="Ahora no"><X size={16} /></button></div>;
}

// ---------- Entrar: correo/clave o QR desde el celular ----------
function NewPassword({ email, onDone }) {
  const [p, setP] = useState({ a: '', b: '' }); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const save = async e => {
    e.preventDefault(); setMsg('');
    if (p.a.length < 8) return setMsg('Usa al menos 8 caracteres.');
    if (p.a !== p.b) return setMsg('Las dos contraseñas no coinciden.');
    setBusy(true); try { await D.setPassword(p.a); onDone(); } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="nx-auth"><div className="nx-auth-box">
      <span className="nx-logo">N</span><h2>Crea tu contraseña nueva</h2>
      <p className="nx-sub">Para {email}. Sirve para Nexo y para el panel de tu tienda. Solo tú la conoces.</p>
      <form onSubmit={save} className="nx-form">
        <label>Contraseña nueva<input type="password" value={p.a} onChange={e => setP({ ...p, a: e.target.value })} autoComplete="new-password" minLength={8} required /></label>
        <label>Repítela<input type="password" value={p.b} onChange={e => setP({ ...p, b: e.target.value })} autoComplete="new-password" minLength={8} required /></label>
        {msg && <div className="nx-alert" role="alert">{msg}</div>}
        <button className="nx-btn big" disabled={busy}>{busy ? 'Guardando…' : 'Guardar y entrar'}</button>
      </form>
    </div></div>
  );
}

function Auth() {
  const [tab, setTab] = useState('entrar');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setMsg(''); setBusy(true);
    try {
      if (tab === 'olvido') { await D.resetPassword(f.email.trim()); setMsg('Listo: si ese correo tiene cuenta, te llegó un enlace para crear una contraseña nueva. Revisa también la carpeta de spam.'); return; }
      if (tab === 'entrar') await D.signIn(f.email.trim(), f.password);
      else { const d = await D.signUp(f.email.trim(), f.password, f.name.trim()); if (!d.session) setMsg('Te enviamos un correo para confirmar tu cuenta. Ábrelo y vuelve aquí.'); }
    } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="nx-auth">
      <div className="nx-auth-brand"><span className="nx-logo">N</span><h1>Nexo</h1><p>La mensajería de Nexlora: el chat de tu tienda, WhatsApp, Messenger, Instagram, SMS y correo en un solo lugar. Y si eres cliente, todas tus tiendas en un solo chat.</p>
        <ul><li>Tu equipo atiende junto, con chats asignados y notas internas.</li><li>Respuestas automáticas e IA que conoce tu catálogo.</li><li>Avisos en el celular y el computador.</li></ul></div>
      <div className="nx-auth-box">
        <div className="nx-tabs">{[['entrar', 'Entrar'], ['crear', 'Crear cuenta']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setMsg(''); }}>{l}</button>)}</div>
        <form onSubmit={submit} className="nx-form">
          {tab === 'crear' && <label>Tu nombre<input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoComplete="name" required /></label>}
          <label>Correo<input type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} autoComplete="email" required /></label>
          {tab !== 'olvido' && <label>Contraseña<input type="password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} autoComplete={tab === 'entrar' ? 'current-password' : 'new-password'} minLength={8} required /></label>}
          {msg && <div className={msg.startsWith('Listo') ? 'nx-ok' : 'nx-alert'} role="alert">{msg}</div>}
          <button className="nx-btn big" disabled={busy}>{busy ? 'Un momento…' : tab === 'entrar' ? 'Entrar' : tab === 'olvido' ? 'Enviarme el enlace' : 'Crear mi cuenta'}</button>
          {tab === 'entrar' && <button type="button" className="nx-link" onClick={() => { setTab('olvido'); setMsg(''); }}>¿Olvidaste tu contraseña?</button>}
          {tab === 'olvido' && <button type="button" className="nx-link" onClick={() => { setTab('entrar'); setMsg(''); }}>Volver a entrar</button>}
          <p className="nx-sub small">Es la misma cuenta del panel de Nexlora Shop.</p>
        </form>
        {!isPhone() && <QrLogin />}
      </div>
    </div>
  );
}

function QrLogin() {
  const [qr, setQr] = useState(null); const [st, setSt] = useState('esperando'); const [err, setErr] = useState('');
  const fresh = useCallback(() => { setErr(''); D.qrNew().then(q => { setQr(q); setSt('esperando'); }).catch(e => setErr(e.message)); }, []);
  useEffect(() => { fresh(); }, [fresh]);
  useEffect(() => {
    if (!qr) return;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      try {
        const r = await D.qrPoll(qr.id, qr.secret);
        if (r.estado === 'listo') { setSt('entrando'); await D.qrRedeem(r.token_hash); return; }
        if (r.estado === 'vencido') return fresh();
        setSt(r.estado);
      } catch (e) { setErr(e.message); }
      setTimeout(tick, 2000);
    };
    const t = setTimeout(tick, 2000);
    return () => { stop = true; clearTimeout(t); };
  }, [qr, fresh]);
  const url = qr ? `${location.origin}${location.pathname}#/vincular?id=${qr.id}` : '';
  return (
    <div className="nx-qrlogin">
      <div>{qr ? <Qr text={url} size={168} label="QR para entrar desde el celular" /> : <div className="nx-qr ph" style={{ width: 168, height: 168 }} />}</div>
      <div>
        <b>Entrar con el celular</b>
        <ol><li>Abre Nexo en tu celular (con tu sesión iniciada).</li><li>Escanea este código con la cámara.</li><li>Toca <b>Aprobar</b>.</li></ol>
        <small className={`nx-qrstate ${st}`}>{st === 'escaneado' ? '📱 Escaneado: confirma en tu celular…' : st === 'entrando' ? 'Entrando…' : 'El código se renueva solo cada 3 minutos.'}</small>
        {err && <div className="nx-alert">{err}</div>}
      </div>
    </div>
  );
}

// ---------- El celular aprueba el computador ----------
function Approve({ id }) {
  const [info, setInfo] = useState(null); const [done, setDone] = useState(''); const [err, setErr] = useState('');
  useEffect(() => { D.qrInfo(id).then(setInfo).catch(e => setErr(e.message)); }, [id]);
  const ok = async () => { try { await D.qrApprove(id); setDone('ok'); } catch (e) { setErr(e.message); } };
  return (
    <div className="nx-center"><div className="nx-card narrow">
      <Monitor size={36} />
      {done ? <><h2>Listo ✅</h2><p>El computador ya está entrando a tu cuenta.</p><a className="nx-btn" href="#/">Volver a Nexo</a></>
        : err ? <><h2>No se pudo</h2><p>{err}</p><a className="nx-btn" href="#/">Volver</a></>
        : !info ? <p>Revisando el código…</p>
        : !info.ok ? <><h2>El código venció</h2><p>Recarga la página en el computador y escanea el nuevo código.</p><a className="nx-btn" href="#/">Volver</a></>
        : <><h2>¿Entrar en este computador?</h2><p><b>{info.ua || 'Navegador'}</b> · hace un momento</p>
          <p className="nx-warn"><ShieldCheck size={16} /> Aprueba <b>solo</b> si tú mismo abriste Nexo en ese computador ahora. Nunca escanees un código que te mandó otra persona: tendría acceso a tus chats.</p>
          <div className="nx-inline center"><a className="nx-ghost" href="#/">Cancelar</a><button className="nx-btn" onClick={ok}>Aprobar</button></div></>}
    </div></div>
  );
}

// ---------- Escribirle a una tienda (QR o código): primero confirmar qué datos verá ----------
function StartShop({ code, me, onOpen }) {
  const [shop, setShop] = useState(undefined); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { D.shopByCode(code).then(setShop).catch(e => setErr(e.message)); }, [code]);
  const go = async () => { setBusy(true); try { await onOpen(await D.meStart(code)); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <div className="nx-center"><div className="nx-card narrow"><Store size={36} />
      {err ? <><h2>No se pudo</h2><p>{err}</p><a className="nx-btn" href="#/">Volver</a></> : shop === undefined ? <p>Buscando la tienda…</p> : !shop ? <><h2>No encontramos esa tienda</h2><p>Revisa el código e intenta otra vez.</p><a className="nx-btn" href="#/">Volver</a></>
        : <><h2>¿Escribirle a {shop.name}?</h2><p>La tienda verá tu nombre (<b>{me.name || 'sin nombre'}</b>) y tu correo (<b>{me.email}</b>){me.phone ? <> y tu teléfono</> : null}, para poder atenderte.</p>
          <div className="nx-inline center"><a className="nx-ghost" href="#/">Ahora no</a><button className="nx-btn" disabled={busy} onClick={go}>Abrir chat</button></div></>}
    </div></div>
  );
}

// ---------- Pasar el chat de la tienda a la cuenta (solo el de este navegador) ----------
function ClaimChat({ slug, thread, token, onOpen }) {
  const local = useMemo(() => D.localChat(thread, token), [thread, token]);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { await onOpen(await D.claim(slug, thread, token)); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <div className="nx-center"><div className="nx-card narrow"><MessageCircle size={36} />
      {err ? <><h2>No se pudo</h2><p>{err}</p><a className="nx-btn" href="#/">Volver</a></>
        : !local ? <><h2>Este chat no es de este navegador</h2><p>Solo puedes guardar en tu cuenta un chat que empezaste tú, en este mismo navegador. Abre el chat de la tienda aquí y toca «Seguir en Nexo».</p><a className="nx-btn" href="#/">Volver</a></>
        : <><h2>¿Guardar este chat en tu cuenta?</h2><p>Vas a seguir la conversación con la tienda desde Nexo, en cualquier aparato. La tienda verá tu nombre y correo.</p>
          <div className="nx-inline center"><a className="nx-ghost" href="#/">Ahora no</a><button className="nx-btn" disabled={busy} onClick={go}>Guardar en mi cuenta</button></div></>}
    </div></div>
  );
}

// ---------- Unirse a un equipo ----------
function Join({ token, onJoined }) {
  const [info, setInfo] = useState(undefined); const [err, setErr] = useState('');
  useEffect(() => { D.inviteInfo(token).then(setInfo).catch(e => setErr(e.message)); }, [token]);
  const accept = async () => { try { await D.inviteAccept(token); await onJoined(); location.hash = '#/'; } catch (e) { setErr(e.message); } };
  return (
    <div className="nx-center"><div className="nx-card narrow"><Users size={36} />
      {err ? <><h2>No se pudo</h2><p>{err}</p></> : info === undefined ? <p>Revisando la invitación…</p> : !info ? <><h2>Invitación vencida</h2><p>Pídele al dueño de la tienda un enlace nuevo.</p></>
        : <><h2>Te invitaron a {info.shop}</h2><p>Como <b>{info.role === 'admin' ? 'administrador' : 'asesor'}</b> (código {info.code}). Vas a poder leer y responder los chats de esa tienda.</p><div className="nx-inline center"><a className="nx-ghost" href="#/">Ahora no</a><button className="nx-btn" onClick={accept}>Unirme</button></div></>}
    </div></div>
  );
}

// ---------- Ajustes ----------
function Settings({ me, setMe, shops, quick, setQuick }) {
  const [p, setP] = useState({ name: me.name, phone: me.phone }); const [saved, setSaved] = useState('');
  const [push, setPush] = useState(null); const [err, setErr] = useState('');
  const qShops = shops.filter(x => D.can(x.role, 3));
  const [nq, setNq] = useState({ shortcut: '', body: '', shop: qShops[0]?.id || '' });
  useEffect(() => { D.pushState().then(setPush); }, []);
  const save = async () => { setErr(''); try { await D.saveProfile(p); setMe({ ...me, ...p }); setSaved('Guardado'); setTimeout(() => setSaved(''), 2000); } catch (e) { setErr(e.message); } };
  const enablePush = async () => { setErr(''); try { await D.pushEnable(); setPush(true); } catch (e) { setErr(e.message); } };
  const addQ = async () => { setErr(''); try { const q = await D.addQuick({ shop_id: nq.shop, shortcut: nq.shortcut.trim().toLowerCase(), body: nq.body.trim() }); setQuick(qs => [...qs, q]); setNq({ ...nq, shortcut: '', body: '' }); } catch (e) { setErr(/duplicate|unique/i.test(e.message) ? 'Ese atajo ya existe' : /check/i.test(e.message) ? 'El atajo solo lleva letras, números, - o _' : e.message); } };
  return (
    <div className="nx-page">
      <h1>Ajustes</h1>
      {err && <div className="nx-alert" role="alert">{err}</div>}
      <div className="nx-grid2">
        <div className="nx-card nx-form"><h3>Tu perfil</h3>
          <label>Nombre (lo ven las tiendas y tu equipo)<input value={p.name} onChange={e => setP({ ...p, name: e.target.value })} maxLength={60} /></label>
          <label>Celular (opcional)<input value={p.phone} onChange={e => setP({ ...p, phone: e.target.value })} inputMode="tel" /></label>
          <div className="nx-inline"><button className="nx-btn" onClick={save}>Guardar</button><small>{saved}</small></div>
          <p className="nx-sub small">Cuenta: {me.email}</p>
        </div>
        <div className="nx-card"><h3><Monitor size={16} /> App de Nexo</h3><InstallCard /></div>
        <div className="nx-card"><h3><Bell size={16} /> Avisos</h3>
          <p className="nx-sub">Recibe un aviso en este dispositivo cada vez que te escriban, aunque Nexo esté cerrado.</p>
          {push ? <p className="nx-ok">✅ Avisos activados en este dispositivo.</p> : <button className="nx-btn" onClick={enablePush} disabled={!D.pushSupported()}>Activar avisos aquí</button>}
          {!D.pushSupported() && <p className="nx-sub small">En iPhone: abre Nexo en Safari → Compartir → «Agregar a inicio», y actívalos desde el ícono.</p>}
          <h3 style={{ marginTop: 18 }}><Smartphone size={16} /> Vincular un computador</h3>
          <p className="nx-sub">En el computador abre <b>{location.host}{location.pathname}</b>, y con la cámara de este celular escanea el código que aparece. Luego toca <b>Aprobar</b>.</p>
        </div>
        {shops.some(x => D.can(x.role, 3)) && <div className="nx-card"><h3>Respuestas rápidas</h3><p className="nx-sub">Escribe <b>/</b> en el chat para usarlas.</p>
          {quick.filter(q => qShops.some(x => x.id === q.shop_id)).map(q => <div key={q.id} className="nx-member"><span className="nx-member-b"><b>/{q.shortcut}</b><small>{q.body}</small></span><button className="nx-icon" onClick={async () => { await D.delQuick(q.id); setQuick(qs => qs.filter(x => x.id !== q.id)); }} aria-label="Borrar"><Trash2 size={15} /></button></div>)}
          <div className="nx-form"><div className="nx-inline"><input placeholder="atajo (ej. envio)" value={nq.shortcut} onChange={e => setNq({ ...nq, shortcut: e.target.value })} style={{ width: 140 }} />{qShops.length > 1 && <select value={nq.shop} onChange={e => setNq({ ...nq, shop: e.target.value })}>{qShops.map(s => <option key={s.id} value={s.id}>{s.code}</option>)}</select>}</div>
            <textarea rows={2} placeholder="Texto de la respuesta" value={nq.body} onChange={e => setNq({ ...nq, body: e.target.value })} /><button className="nx-btn" onClick={addQ} disabled={!nq.shortcut.trim() || !nq.body.trim()}><Plus size={14} /> Agregar</button></div>
        </div>}
        {shops.some(s => s.role === 'dueño') && <div className="nx-card"><h3>Canales e IA</h3><p className="nx-sub">WhatsApp, Messenger, Instagram, SMS, correo, respuestas automáticas y la IA se conectan desde el panel de la tienda.</p><a className="nx-btn" href="./#/configuracion/canales" target="_blank" rel="noopener noreferrer">Abrir Configuración → Canales</a></div>}
      </div>
      <button className="nx-ghost danger" onClick={() => D.signOut()} style={{ marginTop: 18 }}><LogOut size={15} /> Cerrar sesión</button>
    </div>
  );
}

// ---------- App ----------
function App() {
  const hash = useHash(); const { path, q } = parseHash(hash);
  const [sess, setSess] = useState(undefined);
  const [me, setMe] = useState(null);
  const [shops, setShops] = useState([]);
  const [threads, setThreads] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [quick, setQuick] = useState([]);
  const [teams, setTeams] = useState({});
  const [mine, setMine] = useState([]);
  const [view, setView] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [myOpen, setMyOpen] = useState(null);
  const [err, setErr] = useState('');
  const [recovery, setRecovery] = useState(false);
  const shopIds = useMemo(() => shops.map(s => s.id), [shops]);
  const idsRef = useRef([]); idsRef.current = shopIds;

  useEffect(() => {
    if (!getConfig()) { setSess(null); setErr('Nexo no está conectado a un servidor.'); return; }
    let sub;
    // La pantalla de contraseña nueva sale solo con prueba de que ESTA sesión nació de un enlace de recuperación:
    // el aviso PASSWORD_RECOVERY de Supabase, o el token firmado con amr «recovery» de hace menos de 15 min.
    // Escribir ?type=recovery a mano o tener una sesión normal abierta no basta.
    const fromRecoveryToken = s => { try { const p = JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return (p.amr || []).some(a => a.method === 'recovery' && Date.now() / 1000 - Number(a.timestamp) < 900); } catch { return false; } };
    D.client().then(c => { c.auth.getSession().then(r => {
      if (FROM_RECOVERY && r.data.session && fromRecoveryToken(r.data.session)) setRecovery(true);
      setSess(r.data.session); }); sub = c.auth.onAuthStateChange((e, s) => { if (e === 'PASSWORD_RECOVERY') setRecovery(true); setSess(s); }).data.subscription; });
    return () => sub?.unsubscribe();
  }, []);
  const loadTeam = useCallback(async list => { const out = {}; for (const s of list) { try { out[s.id] = (await D.team(s.id)).members; } catch { out[s.id] = []; } } setTeams(out); }, []);
  const reloadMine = useCallback(() => D.meThreads().then(setMine).catch(() => {}), []);
  const loadAll = useCallback(async () => {
    const [p, s] = await Promise.all([D.profile(), D.myShops()]);
    setMe(p); setShops(s);
    if (s.length) {
      const ids = s.map(x => x.id);
      const [th, tk, qk] = await Promise.all([D.threads(ids), D.tasks(ids), D.quick(ids)]);
      setThreads(th); setTasks(tk); setQuick(qk); loadTeam(s);
    }
    await reloadMine();
    setView(v => v || (s.length ? 'chats' : 'mis'));
  }, [loadTeam, reloadMine]);
  useEffect(() => { if (sess) loadAll().catch(e => setErr(e.message)); else if (sess === null) { setMe(null); setShops([]); } }, [sess?.user?.id]);

  // Tiempo real: un solo canal; los chats abiertos escuchan el evento «nexo:msg».
  useEffect(() => {
    if (!sess) return;
    let off; let alive = true;
    D.live(
      (m, upd) => { dispatchEvent(new CustomEvent('nexo:msg', { detail: m })); if (!upd && m.dir === 'in' && document.hidden) beep(); if (!idsRef.current.includes(m.shop_id)) reloadMine(); },
      (t, ev) => { if (!t?.id) return; if (idsRef.current.includes(t.shop_id)) setThreads(ts => ev === 'INSERT' || !ts.some(x => x.id === t.id) ? [t, ...ts.filter(x => x.id !== t.id)] : ts.map(x => x.id === t.id ? { ...x, ...t } : x)); },
      (t, ev, old) => setTasks(ts => ev === 'DELETE' ? ts.filter(x => x.id !== old?.id) : [t, ...ts.filter(x => x.id !== t.id)]),
    ).then(fn => { if (alive) off = fn; else fn(); });
    // Respaldo por si se corta el tiempo real
    const poll = setInterval(() => { if (idsRef.current.length) D.threads(idsRef.current).then(setThreads).catch(() => {}); reloadMine(); }, 45000);
    return () => { alive = false; off?.(); clearInterval(poll); };
  }, [sess?.user?.id]);

  // Enlaces: #/chat/<id>, #/tienda/<código>
  useEffect(() => {
    if (!me) return;
    if (path === '/tareas' && shops.length) { setView('tareas'); location.hash = '#/'; }
    const m = path.match(/^\/chat\/([0-9a-f-]{36})$/);
    if (m) { if (threads.some(t => t.id === m[1])) { setView('chats'); setOpenId(m[1]); } else if (mine.some(t => t.id === m[1])) { setView('mis'); setMyOpen(m[1]); } }
  }, [path, me?.id, threads.length, mine.length]);

  const totalUnread = threads.reduce((n, t) => n + (t.unread > 0 ? 1 : 0), 0) + mine.reduce((n, t) => n + (t.unread > 0 ? 1 : 0), 0);
  useEffect(() => { document.title = totalUnread ? `(${totalUnread}) Nexo` : 'Nexo'; }, [totalUnread]);

  if (sess === undefined) return <div className="nx-center"><span className="nx-logo pulse">N</span></div>;
  if (!sess) return path === '/vincular' || path === '/unirse' ? <><div className="nx-topnote">Inicia sesión para continuar.</div><Auth /></> : <>{err && <div className="nx-topnote">{err}</div>}<Auth /></>;
  if (recovery) return <NewPassword email={sess.user?.email} onDone={() => { setRecovery(false); location.hash = '#/'; }} />;
  if (path === '/vincular' && q.get('id')) return <Approve id={q.get('id')} />;
  if (path === '/unirse' && q.get('t')) return <Join token={q.get('t')} onJoined={loadAll} />;
  const opened = async id => { await reloadMine(); setView('mis'); setMyOpen(id); location.hash = '#/'; };
  const tienda = path.match(/^\/tienda\/([A-Za-z0-9-]{3,41})$/);
  if (tienda && me) return <StartShop code={tienda[1]} me={me} onOpen={opened} />;
  if (path === '/reclamar' && q.get('t') && me) return <ClaimChat slug={q.get('s')} thread={q.get('h')} token={q.get('t')} onOpen={opened} />;
  if (!me) return <div className="nx-center"><span className="nx-logo pulse">N</span></div>;

  const staff = shops.length > 0;
  const admin = shops.some(s => D.can(s.role, 3));
  const teamOf = id => teams[id] || [];
  const rail = [
    staff && ['chats', 'Chats de la tienda', MessageCircle, threads.filter(t => t.unread > 0).length],
    ['mis', 'Mis chats', Store, mine.filter(t => t.unread > 0).length],
    staff && ['tareas', 'Tareas', CheckSquare, tasks.filter(t => !t.done && t.due_at && new Date(t.due_at) < new Date()).length],
    staff && ['equipo', 'Equipo y tienda', Users],
    admin && ['difusion', 'Difusiones', Megaphone],
    ['ajustes', 'Ajustes', Cog],
  ].filter(Boolean);
  return (
    <div className="nx-app">
      <nav className="nx-rail" aria-label="Secciones">
        <span className="nx-logo sm" title="Nexo">N</span>
        {rail.map(([k, l, I, n]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)} title={l} aria-label={l}><I size={21} />{n > 0 && <em>{n}</em>}<span>{l.split(' ')[0]}</span></button>)}
        <span className="nx-rail-sp" />
        <button onClick={() => setView('ajustes')} title={me.email} aria-label="Mi perfil" className="nx-rail-me"><Avatar name={me.name || me.email} size={34} /></button>
      </nav>
      <main className="nx-main">
        <InstallBanner />
        {err && <div className="nx-topnote">{err}<button onClick={() => setErr('')} aria-label="Cerrar"><X size={14} /></button></div>}
        {view === 'chats' && <Inbox me={me} shops={shops} threads={threads} setThreads={setThreads} quick={quick} tasks={tasks} setTasks={setTasks} teamOf={teamOf} openId={openId} setOpenId={setOpenId} />}
        {view === 'mis' && <MyChats me={me} list={mine} reload={reloadMine} openId={myOpen} setOpenId={setMyOpen} />}
        {view === 'tareas' && <Tasks me={me} shops={shops} tasks={tasks} setTasks={setTasks} teamOf={teamOf} onOpen={id => { setView('chats'); setOpenId(id); }} />}
        {view === 'equipo' && <Team me={me} shops={shops} reloadTeam={() => loadAll()} />}
        {view === 'difusion' && <Broadcast shops={shops} />}
        {view === 'ajustes' && <Settings me={me} setMe={setMe} shops={shops} quick={quick} setQuick={setQuick} />}
      </main>
    </div>
  );
}

// Sonido corto cuando llega un mensaje con la pestaña en segundo plano.
let actx;
function beep() { try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.08, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.25); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.25); } catch { /* */ } }

if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:') addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
createRoot(document.getElementById('root')).render(<App />);
