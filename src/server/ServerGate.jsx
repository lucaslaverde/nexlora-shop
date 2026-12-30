// Pantallas del servidor: cargando, iniciar sesión, crear la tienda y errores.
import React, { useState } from 'react';
import { useStore, initialState } from '../store.jsx';
import { sb, errText, setOwnerWanted, signOutHere } from './client.js';
import { Sync } from './sync.js';
import { setCurrentShopId } from '../stores/registry.js';
import { loadTemplate } from '../stores/templates.js';

const slugify = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

function Frame({ children }) {
  return <div className="gate"><div className="gate-card"><div className="gate-brand"><span className="brand-mark">N</span>Nexlora <b>Shop</b></div>{children}</div></div>;
}

export default function ServerGate() {
  const { server } = useStore();
  // Cliente de la tienda: silueta de la página en vez de un mensaje técnico.
  if (server.status === 'loading' && server.mode === 'public') return <div className="nx-skel" role="status" aria-label="Cargando la tienda"><div className="b" /><div className="h" /><div className="g">{[1, 2, 3, 4].map(i => <div key={i} />)}</div></div>;
  if (server.status !== 'notfound' && server.mode === 'public') return <Frame><h2>La tienda no responde</h2><p className="muted">Revisa tu conexión a internet e intenta de nuevo. Tu carrito sigue guardado.</p><button className="btn primary" onClick={server.reload}>Intentar de nuevo</button></Frame>;
  if (server.status === 'loading') return <Frame><p className="muted">Conectando con tu tienda…</p><div className="gate-spin" /></Frame>;
  if (server.status === 'login') return <Login />;
  if (server.status === 'setup') return <Setup />;
  if (server.status === 'notfound') return <Frame><h2>Esta tienda no existe</h2><p className="muted">Revisa el enlace que te compartieron.</p></Frame>;
  return (
    <Frame>
      <h2>No pudimos abrir tu tienda</h2>
      <p className="ai-err">⚠️ {server.error}</p>
      <div className="row">
        <button className="btn primary" onClick={server.reload}>Intentar de nuevo</button>
        {server.mode === 'owner' && <button className="btn" onClick={() => { setOwnerWanted(false); location.reload(); }}>Volver a la demo</button>}
      </div>
    </Frame>
  );
}

function Login() {
  const { server } = useStore();
  const [f, setF] = useState({ email: '', password: '' });
  const [mode, setMode] = useState('entrar');
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setMsg('');
    try {
      const c = await sb();
      if (mode === 'entrar') {
        const { error } = await c.auth.signInWithPassword(f); if (error) throw error;
        server.reload();
      } else if (mode === 'crear') {
        try { localStorage.removeItem('nx-buyer-reset'); } catch { /* el correo del dueño vuelve al panel, no a una tienda */ }
        if (f.password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
        const { data, error } = await c.auth.signUp({ ...f, options: { emailRedirectTo: location.origin + location.pathname } }); if (error) throw error;
        if (data.session) server.reload(); else setMsg('Te enviamos un correo para confirmar la cuenta. Ábrelo y luego entra aquí.');
      } else {
        try { localStorage.removeItem('nx-buyer-reset'); } catch { /* */ }
        // La contraseña nueva se crea en Nexo (nexo.html).
        const { error } = await c.auth.resetPasswordForEmail(f.email, { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, '') + 'nexo.html' }); if (error) throw error;
        setMsg('Si el correo existe, te llegó un enlace para cambiar la contraseña.');
      }
    } catch (e2) { setMsg('⚠️ ' + errText(e2)); }
    setBusy(false);
  };
  return (
    <Frame>
      <h2>{mode === 'crear' ? 'Crea tu cuenta' : mode === 'olvido' ? 'Recuperar contraseña' : 'Entra a tu tienda'}</h2>
      <form className="gate-form" onSubmit={submit}>
        <label>Correo<input className="input" type="email" required autoComplete="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
        {mode !== 'olvido' && <label>Contraseña<input className="input" type="password" required minLength={mode === 'crear' ? 8 : 1} autoComplete={mode === 'crear' ? 'new-password' : 'current-password'} value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></label>}
        {msg && <p className={msg.startsWith('⚠️') ? 'ai-err' : 'muted'}>{msg}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Un momento…' : mode === 'crear' ? 'Crear cuenta' : mode === 'olvido' ? 'Enviar enlace' : 'Entrar'}</button>
      </form>
      <div className="gate-links">
        {mode !== 'entrar' && <button onClick={() => { setMode('entrar'); setMsg(''); }}>Ya tengo cuenta</button>}
        {mode !== 'crear' && <button onClick={() => { setMode('crear'); setMsg(''); }}>Crear cuenta nueva</button>}
        {mode !== 'olvido' && <button onClick={() => { setMode('olvido'); setMsg(''); }}>Olvidé mi contraseña</button>}
        <button onClick={() => { setOwnerWanted(false); location.reload(); }}>Volver a la demo</button>
      </div>
    </Frame>
  );
}

// Datos iniciales de una tienda vacía: conserva diseño, páginas, plantillas y flujos; sin datos de prueba.
export function blankState(name) {
  const st = initialState();
  for (const k of ['products', 'orders', 'customers', 'events', 'conversations', 'deals', 'tasks', 'runs', 'reviews', 'campaigns', 'abandoned', 'adSpend']) st[k] = [];
  st.discounts = st.discounts.filter(d => d.type === 'escalonado').map(d => ({ ...d, active: false, uses: 0 }));
  st.games = st.games.map(g => ({ ...g, active: false, stats: { views: 0, plays: 0, leads: 0, wins: 0, redeemed: 0, revenue: 0 } }));
  st.settings.storeName = name;
  return st;
}

function Setup() {
  const { server } = useStore();
  const [f, setF] = useState({ name: '', slug: '', start: 'vacia' });
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setMsg('');
    try {
      const slug = slugify(f.slug || f.name);
      if (slug.length < 2) throw new Error('Escribe un nombre para la tienda.');
      let st;
      if (f.start === 'demo') { st = initialState(); st.settings.storeName = f.name; }
      else if (['popkids', 'nova', 'print3d', 'market', 'perfumes', 'nucleo'].includes(f.start)) { const t = await loadTemplate(f.start); st = (t.real || t.make)(initialState()); st.settings.storeName = f.name; }
      else if (f.start === 'navegador') { st = JSON.parse(localStorage.getItem('nexlora-shop-v5') || 'null') || initialState(); st.settings.storeName = f.name; }
      else st = blankState(f.name);
      const id = await new Sync().create({ slug, name: f.name, state: st });
      setCurrentShopId(id); location.hash = '#/'; location.reload();
    } catch (e2) { setMsg('⚠️ ' + errText(e2)); }
    setBusy(false);
  };
  const hasLocal = (() => { try { return !!localStorage.getItem('nexlora-shop-v5'); } catch { return false; } })();
  return (
    <Frame>
      <h2>Crea tu tienda</h2>
      <p className="muted">Sesión iniciada como <b>{server.email}</b>.</p>
      <form className="gate-form" onSubmit={submit}>
        <label>Nombre de la tienda<input className="input" required maxLength={80} value={f.name} onChange={e => setF({ ...f, name: e.target.value, slug: f.slugTouched ? f.slug : slugify(e.target.value) })} /></label>
        <label>Dirección<input className="input" value={f.slug} onChange={e => setF({ ...f, slug: slugify(e.target.value), slugTouched: true })} /><small className="muted">Tu tienda quedará en …?tienda=<b>{f.slug || 'mi-tienda'}</b></small></label>
        <fieldset className="gate-radio">
          <label><input type="radio" checked={f.start === 'vacia'} onChange={() => setF({ ...f, start: 'vacia' })} /> Empezar vacía (con el diseño y las automatizaciones listas)</label>
          {hasLocal && <label><input type="radio" checked={f.start === 'navegador'} onChange={() => setF({ ...f, start: 'navegador' })} /> Subir lo que armé en este navegador (modo demo)</label>}
          <label><input type="radio" checked={f.start === 'popkids'} onChange={() => setF({ ...f, start: 'popkids' })} /> Plantilla POP KIDS (ropa deportiva, copia de popkids.com.co)</label>
          <label><input type="radio" checked={f.start === 'print3d'} onChange={() => setF({ ...f, start: 'print3d' })} /> Plantilla Impresión 3D (catálogo, calculadora de costos y cotizador)</label>
          <label><input type="radio" checked={f.start === 'market'} onChange={() => setF({ ...f, start: 'market' })} /> Plantilla Nexlora Market (multicategoría con productos de proveedores; revisa precios y fotos antes de vender)</label>
          <label><input type="radio" checked={f.start === 'perfumes'} onChange={() => setF({ ...f, start: 'perfumes' })} /> Plantilla Ámbar Perfumería (reventa de perfumes con ruleta, sellos y encuesta de aromas)</label>
          <label><input type="radio" checked={f.start === 'nucleo'} onChange={() => setF({ ...f, start: 'nucleo' })} /> Plantilla Núcleo (computadores a pedido, con recorrido realista y asesor por chat)</label>
          <label><input type="radio" checked={f.start === 'nova'} onChange={() => setF({ ...f, start: 'nova' })} /> Plantilla NOVA Gadgets (reventa de tecnología, con proveedores)</label>
          <label><input type="radio" checked={f.start === 'demo'} onChange={() => setF({ ...f, start: 'demo' })} /> Con los datos de prueba de Café Aurora</label>
        </fieldset>
        {msg && <p className="ai-err">{msg}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Creando…' : 'Crear tienda'}</button>
      </form>
      <div className="gate-links">{server.shop && <button onClick={server.cancelNew}>← Volver a {server.shop.name}</button>}<button onClick={async () => { await signOutHere(); server.reload(); }}>Cerrar sesión</button></div>
    </Frame>
  );
}
