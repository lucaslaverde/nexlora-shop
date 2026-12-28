// Ajustes del negocio: cuenta, app y avisos, tiendas, equipo y niveles, embudo, metas, canales y plan.
import React, { useEffect, useState } from 'react';
import { User, Smartphone, Bell, Store, Users, KanbanSquare, Target, MessageCircle, CreditCard, LogOut, Plus, Trash2, ArrowUp, ArrowDown, ShieldCheck } from 'lucide-react';
import * as D from './data.js';
import { Team } from '../nexo/web/Staff.jsx';
import { useBiz, Note, Err, toast, useInstall, go } from './ui.jsx';

export default function BizSettings({ onShop }) {
  const { me, shop, shops, rank, reload } = useBiz();
  return (
    <div className="bz-scroll"><div className="bz-page">
      <div className="bz-head"><div><h1>Ajustes</h1><p>Tu cuenta y la configuración de {shop.name}.</p></div></div>
      <div className="bz-grid k2 stack" style={{ alignItems: 'start' }}>
        <Profile />
        <AppCard />
        <div className="bz-card"><h3><span className="t"><Store size={16} />Tus tiendas</span></h3>
          <div className="bz-rows">{shops.map(s => <button key={s.id} className={`bz-row ${s.id === shop.id ? 'on' : ''}`} onClick={() => { onShop(s.id); go('/inicio'); }} style={{ borderRadius: 10 }}>
            <Store size={18} /><span className="bz-row-b"><b>{s.name}</b><small>Código {s.code} · {D.ROLE_LABEL[s.role]}</small></span>{s.id === shop.id && <span className="bz-chip violet">Abierta</span>}</button>)}</div>
          <p className="bz-help" style={{ marginTop: 10 }}>Tu nivel en esta tienda: <b>{D.ROLE_LABEL[shop.role]}</b>. {LEVEL_HELP[shop.role]}</p>
        </div>
        {rank >= 5 && <ImportCrm />}
        <Channels />
        {rank >= 4 && <Stages />}
        {rank >= 4 && <Goals />}
        <Plan />
      </div>
      <div className="bz-card" style={{ marginTop: 16 }}>
        <h3><span className="t"><Users size={16} />Equipo y niveles</span></h3>
        <div className="bz-team"><Team me={me} shops={[shop]} reloadTeam={reload} /></div>
      </div>
      <button className="bz-btn danger" onClick={() => D.signOut()} style={{ marginTop: 18 }}><LogOut size={15} />Cerrar sesión</button>
    </div></div>
  );
}
const LEVEL_HELP = {
  'dueño': 'Ves y cambias todo, incluidos los canales y la facturación.',
  admin: 'Todo lo del supervisor, más el equipo, las etapas del embudo y las metas.',
  supervisor: 'Publicas, unes contactos, confirmas datos y ves estadísticas y ventas.',
  agente: 'Respondes chats y manejas contactos, notas y oportunidades.',
  lector: 'Ves la información, pero no cambias nada.',
};

function Profile() {
  const { me } = useBiz();
  const [p, setP] = useState({ name: me.name, phone: me.phone }); const [err, setErr] = useState('');
  const save = async () => { setErr(''); try { await D.saveProfile(p); Object.assign(me, p); toast('Perfil guardado'); } catch (e) { setErr(e.message); } };
  return (
    <div className="bz-card"><h3><span className="t"><User size={16} />Tu perfil</span></h3>
      <div className="bz-form">
        <label className="bz-field">Nombre (lo ve tu equipo y tus clientes)<input value={p.name} onChange={e => setP({ ...p, name: e.target.value })} maxLength={60} /></label>
        <label className="bz-field">Celular (opcional)<input value={p.phone} onChange={e => setP({ ...p, phone: e.target.value })} inputMode="tel" /></label>
        <Err msg={err} />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><button className="bz-btn sm" onClick={save}>Guardar</button><span className="bz-help">Cuenta: {me.email}</span></div>
      </div>
    </div>
  );
}

function AppCard() {
  const { installed, canPrompt, ios, install } = useInstall();
  const [push, setPush] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { D.pushState().then(setPush); }, []);
  const enable = async () => { setErr(''); try { await D.pushEnable(); setPush(true); toast('Avisos activados'); } catch (e) { setErr(e.message); } };
  return (
    <div className="bz-card"><h3><span className="t"><Smartphone size={16} />App y avisos</span></h3>
      <div className="bz-form">
        {installed ? <Note kind="ok">Estás usando Nexlora Business como app instalada.</Note>
          : canPrompt ? <div><button className="bz-btn" onClick={install}><Smartphone size={15} />Instalar Nexlora Business</button></div>
          : ios ? <ol className="bz-help" style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}><li>Abre esta página en <b>Safari</b>.</li><li>Toca <b>Compartir</b> (el cuadro con la flecha).</li><li>Elige <b>Agregar a inicio</b>.</li></ol>
          : <p className="bz-help">En Chrome o Edge: menú ⋮ → <b>Instalar Nexlora Business</b>. En Android: menú ⋮ → <b>Instalar app</b>.</p>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><Bell size={16} style={{ color: 'var(--bz-muted)' }} />
          {push ? <span className="bz-chip mint">Avisos de mensajes activados aquí</span> : <button className="bz-btn ghost sm" onClick={enable} disabled={!D.pushSupported()}>Activar avisos de mensajes</button>}</div>
        {!D.pushSupported() && <p className="bz-help">En iPhone los avisos funcionan cuando la app está agregada a la pantalla de inicio.</p>}
        <Err msg={err} />
      </div>
    </div>
  );
}

function ImportCrm() {
  const { shop, contacts, reload } = useBiz();
  const [plan, setPlan] = useState(null); const [done, setDone] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const check = async () => { setErr(''); setBusy(true); try { setPlan(D.importPlan(await D.panelCustomers(shop.id), contacts)); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const run = async () => { setBusy(true); setErr(''); try { const n = await D.addContacts(shop.id, plan, setDone); await reload(); toast(`${n} contactos traídos`); setPlan([]); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return (
    <div className="bz-card"><h3><span className="t"><Users size={16} />Traer clientes del panel</span></h3>
      <p className="bz-help" style={{ fontSize: 13.5 }}>Copia aquí los clientes que ya tienes en el CRM del panel de la tienda. No repite a nadie que ya exista por celular o correo, y no cambia nada en el panel.</p>
      {plan === null ? <button className="bz-btn ghost sm" style={{ marginTop: 10 }} onClick={check} disabled={busy}>{busy ? 'Revisando…' : 'Revisar clientes del panel'}</button>
        : plan.length === 0 ? <Note kind="ok">{done != null ? 'Listo: ya están todos aquí.' : 'No hay clientes nuevos por traer: ya están todos aquí.'}</Note>
        : <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}><button className="bz-btn sm" onClick={run} disabled={busy}>{busy ? `Trayendo… ${done || 0}` : `Traer ${plan.length} ${plan.length === 1 ? 'cliente' : 'clientes'}`}</button><span className="bz-help">Sus celulares y correos llegan como «dice ser»: no se unen a chats ni muestran pedidos hasta que un supervisor los confirme en la ficha.</span></div>}
      <Err msg={err} />
    </div>
  );
}

function Channels() {
  const { rank, threads } = useBiz();
  const used = [...new Set(threads.map(t => t.channel))];
  const list = [['whatsapp', 'WhatsApp (API oficial de Meta)'], ['instagram', 'Instagram'], ['messenger', 'Messenger'], ['web', 'Chat de la tienda'], ['sms', 'SMS (Twilio)'], ['email', 'Correo (Brevo)']];
  return (
    <div className="bz-card"><h3><span className="t"><MessageCircle size={16} />Canales conectados</span></h3>
      <div style={{ display: 'grid', gap: 7 }}>{list.map(([k, l]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 14 }}><span>{l}</span>{used.includes(k) ? <span className="bz-chip mint">Con mensajes</span> : <span className="bz-chip">Sin mensajes aún</span>}</div>)}</div>
      <p className="bz-help" style={{ marginTop: 10 }}>Las claves de cada canal se guardan cifradas en el servidor y nunca se muestran. {rank >= 5 ? 'Se conectan desde el panel de la tienda.' : 'Solo el dueño las cambia.'}</p>
      {rank >= 5 && <a className="bz-btn ghost sm" href="./#/configuracion/canales" target="_blank" rel="noopener noreferrer" style={{ marginTop: 8 }}>Abrir Configuración → Canales</a>}
    </div>
  );
}

function Stages() {
  const { shop, stages, setSettings, settings, deals } = useBiz();
  const [list, setList] = useState(stages); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => setList(stages), [stages]);
  const slug = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'etapa';
  const add = () => { if (list.length >= 12) return; let id = 'etapa'; let i = 1; while (list.some(s => s.id === id)) id = 'etapa-' + ++i; setList([...list.slice(0, -2), { id, name: 'Nueva etapa' }, ...list.slice(-2)]); };
  const move = (i, d) => { const l = [...list]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setList(l); };
  const del = i => { const s = list[i]; const n = deals.filter(d => d.stage === s.id).length; if (n) return setErr(`«${s.name}» tiene ${n} oportunidades: muévelas antes de quitarla.`); setList(list.filter((_, j) => j !== i)); };
  const save = async () => {
    setErr(''); if (list.length < 2) return setErr('Deja al menos dos etapas.');
    if (!list.some(s => s.won)) return setErr('Marca una etapa como «ganada».');
    const clean = list.map(s => ({ id: s.id || slug(s.name), name: s.name.trim().slice(0, 30) || 'Etapa', ...(s.won ? { won: true } : {}), ...(s.lost ? { lost: true } : {}) }));
    setBusy(true); try { setSettings(await D.saveSettings(shop.id, { stages: clean })); toast('Etapas guardadas'); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="bz-card"><h3><span className="t"><KanbanSquare size={16} />Etapas del embudo</span><button className="bz-link" onClick={add}><Plus size={14} />Agregar</button></h3>
      <div style={{ display: 'grid', gap: 10 }}>{list.map((s, i) => (
        <div key={s.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <input className="bz-input" value={s.name} onChange={e => setList(list.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} maxLength={30} aria-label={`Etapa ${i + 1}`} style={{ padding: '7px 10px', flex: '1 1 140px', minWidth: 120 }} />
          <select className="bz-input" style={{ width: 122, flex: 'none', padding: '7px 8px' }} value={s.won ? 'won' : s.lost ? 'lost' : ''} onChange={e => setList(list.map((x, j) => j === i ? { id: x.id, name: x.name, ...(e.target.value === 'won' ? { won: true } : e.target.value === 'lost' ? { lost: true } : {}) } : x))} aria-label="Tipo"><option value="">Abierta</option><option value="won">Ganada</option><option value="lost">Perdida</option></select>
          <button className="bz-iconbtn" onClick={() => move(i, -1)} aria-label="Subir"><ArrowUp size={15} /></button>
          <button className="bz-iconbtn" onClick={() => move(i, 1)} aria-label="Bajar"><ArrowDown size={15} /></button>
          <button className="bz-iconbtn" onClick={() => del(i)} aria-label="Quitar"><Trash2 size={15} /></button>
        </div>))}</div>
      <Err msg={err} />
      <button className="bz-btn sm" onClick={save} disabled={busy} style={{ marginTop: 10 }}>Guardar etapas</button>
    </div>
  );
}

function Goals() {
  const { shop, settings, setSettings } = useBiz();
  const [g, setG] = useState(String(settings?.goals?.ventasMes || '')); const [err, setErr] = useState('');
  const save = async () => { setErr(''); try { setSettings(await D.saveSettings(shop.id, { goals: { ...(settings?.goals || {}), ventasMes: Number(g.replace(/\D/g, '')) || 0 } })); toast('Meta guardada'); } catch (e) { setErr(e.message); } };
  return (
    <div className="bz-card"><h3><span className="t"><Target size={16} />Meta de ventas del mes</span></h3>
      <div className="bz-form"><label className="bz-field">Valor en pesos<input value={g ? Number(g.replace(/\D/g, '')).toLocaleString('es-CO') : ''} onChange={e => setG(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Ej.: 5.000.000" /></label>
        <p className="bz-help">Se muestra como barra de avance en Estadísticas.</p><Err msg={err} /><div><button className="bz-btn sm" onClick={save}>Guardar meta</button></div></div>
    </div>
  );
}

function Plan() {
  const { rank } = useBiz();
  return (
    <div className="bz-card"><h3><span className="t"><CreditCard size={16} />Plan y facturación</span><span className="bz-chip mint">Incluido</span></h3>
      <p className="bz-help" style={{ fontSize: 13.5 }}>Nexlora Business viene incluido con tu tienda Nexlora. No hay nada que pagar hoy y no guardamos tarjetas.</p>
      <ul className="bz-help" style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13.5, display: 'grid', gap: 4 }}>
        <li>WhatsApp: en modo «solo responder» es gratis dentro del cupo de Meta. Las plantillas y difusiones las cobra Meta directo a tu cuenta.</li>
        <li>SMS y números de Twilio se pagan directo en tu cuenta de Twilio.</li>
      </ul>
      {rank >= 5 && <p className="bz-help" style={{ marginTop: 8 }}><ShieldCheck size={12} /> Cuando se active un plan pago, aquí verás tus facturas.</p>}
    </div>
  );
}
