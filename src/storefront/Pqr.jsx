// Peticiones, quejas y reclamos (PQR) en la tienda. El cliente recibe un radicado con fecha y hora:
// es la constancia que exige el Estatuto del Consumidor (Ley 1480 art. 50, mod. Ley 2439 de 2024).
import React, { useState } from 'react';
import { useStore } from '../store.jsx';
import { routeQuery } from '../router.js';
import { rpc, publicSlug } from '../server/client.js';
import { PQR_KINDS, addPqr, newRadicado } from '../crm/pqr.js';
import { addBusinessDaysCO } from '../commerce/calendar.js';

const fmt = d => new Date(d).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const WANTS = { garantia: ['Que la reparen', 'Que me la cambien', 'Que me devuelvan el dinero'], reclamo: ['Que me la cambien', 'Que me devuelvan el dinero', 'Solo informar'], retracto: ['Que me devuelvan el dinero'], reversion: ['Que se reverse el pago'] };

export default function PqrPage() {
  const { state, mutate, server } = useStore();
  const S = state.settings;
  const qs = new URLSearchParams(routeQuery());
  const [f, setF] = useState({ kind: qs.get('tipo') && PQR_KINDS[qs.get('tipo')] ? qs.get('tipo') : 'reclamo', orderNumber: qs.get('pedido') || '', name: '', email: '', phone: '', message: '', wants: '', consent: false, website: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const [openedAt] = useState(() => Date.now()); // antispam: el servidor descarta envíos de menos de 3 s
  const set = k => e => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const send = async e => {
    e.preventDefault(); setErr('');
    if (f.name.trim().length < 2) return setErr('Escribe tu nombre.');
    if (!/^\S+@\S+\.\S+$/.test(f.email) && f.phone.replace(/\D/g, '').length < 10) return setErr('Escribe un correo o un celular para responderte.');
    if (f.message.trim().length < 10) return setErr('Cuéntanos con más detalle qué pasó.');
    if (!f.consent) return setErr('Necesitamos tu autorización de datos para poder responderte.');
    setBusy(true);
    try {
      let r;
      if (server?.mode === 'public') r = await rpc('submit_pqr', { p_slug: publicSlug(), p_data: { ...f, ms: Date.now() - openedAt } });
      else { r = { radicado: newRadicado(), at: new Date().toISOString() }; mutate(st => { addPqr(st, { ...f, ...r }); }); }
      setDone(r);
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  if (done) return (
    <div className="sf-wrap sf-narrow sf-pqr">
      <h1 className="sf-h2">Radicamos tu solicitud</h1>
      <div className="sf-pqr-rad"><small>Número de radicado</small><b>{done.radicado}</b><span>{fmt(done.at)} (hora de Colombia)</span></div>
      <p className="sf-lead">Te respondemos {f.email ? `a ${f.email}` : 'por WhatsApp'} a más tardar el <b>{addBusinessDaysCO(done.at, PQR_KINDS[f.kind].days).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}</b> ({PQR_KINDS[f.kind].days} días hábiles). Guarda este número: es tu constancia.</p>
      <div className="sf-row"><button className="sf-btn" onClick={() => window.print()}>Guardar o imprimir constancia</button><a className="sf-btn sf-btn-ghost" href="#/tienda">Volver a la tienda</a></div>
      <p className="sf-muted sf-small">Si no quedas conforme con nuestra respuesta, puedes acudir a la Superintendencia de Industria y Comercio: <a href="https://www.sic.gov.co" target="_blank" rel="noopener noreferrer">www.sic.gov.co</a>.</p>
    </div>
  );
  const k = PQR_KINDS[f.kind];
  return (
    <div className="sf-wrap sf-narrow sf-pqr">
      <p className="sf-eyebrow">Atención al cliente</p>
      <h1 className="sf-h2">Peticiones, quejas y reclamos</h1>
      <p className="sf-lead">Cuéntanos qué pasó. Recibes un número de radicado con fecha y hora, y te respondemos en máximo 15 días hábiles. Si es urgente, también puedes escribirnos por WhatsApp.</p>
      <form onSubmit={send} className="sf-form" noValidate>
        <div className="sf-pqr-kinds" role="radiogroup" aria-label="Tipo de solicitud">
          {Object.entries(PQR_KINDS).map(([id, x]) => <label key={id} className={f.kind === id ? 'on' : ''}><input type="radio" name="kind" checked={f.kind === id} onChange={() => setF({ ...f, kind: id, wants: '' })} /><b>{x.label}</b><small>{x.hint}</small></label>)}
        </div>
        {f.kind === 'retracto' && <p className="sf-pqr-note">Tienes 5 días hábiles desde que recibiste para retractarte. Devuelves la pieza sin uso y en su empaque (el envío de la devolución lo pagas tú) y te devolvemos el dinero en máximo 15 días calendario. No aplica a piezas hechas a tu medida o personalizadas.</p>}
        {f.kind === 'garantia' && <p className="sf-pqr-note">Adjunta en tu mensaje qué defecto tiene. Te pediremos fotos por WhatsApp o correo. Puedes pedir reparación, cambio o, si el defecto se repite, la devolución del dinero.</p>}
        {f.kind === 'reversion' && <p className="sf-pqr-note">Aplica a pagos en línea (tarjeta, PSE u otro medio electrónico) si hubo fraude, una operación que no hiciste, no recibiste el producto o no es lo que pediste. Debes pedirla dentro de los 5 días hábiles siguientes y avisar también a tu banco.</p>}
        <input placeholder="Número de pedido (si tienes)" value={f.orderNumber} onChange={set('orderNumber')} inputMode="numeric" aria-label="Número de pedido" />
        <input required placeholder="Nombre completo" value={f.name} onChange={set('name')} autoComplete="name" aria-label="Nombre" />
        <input type="email" placeholder="Correo" value={f.email} onChange={set('email')} autoComplete="email" aria-label="Correo" />
        <input type="tel" placeholder="Celular / WhatsApp" value={f.phone} onChange={set('phone')} autoComplete="tel" aria-label="Celular" />
        {WANTS[f.kind] && <select value={f.wants} onChange={set('wants')} aria-label="¿Qué solución pides?"><option value="">¿Qué solución pides?</option>{WANTS[f.kind].map(w => <option key={w}>{w}</option>)}</select>}
        <textarea required rows={5} className="sf-textarea" placeholder={k.label === 'Mis datos personales' ? 'Ej.: quiero que borren mis datos y no me envíen más mensajes.' : 'Qué pasó, cuándo y qué esperas que hagamos.'} value={f.message} onChange={set('message')} maxLength={2000} aria-label="Mensaje" />
        <input className="sf-hp" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} aria-hidden="true" placeholder="No llenar" />
        <label className="sf-consent-req"><input type="checkbox" checked={f.consent} onChange={set('consent')} /> Autorizo a {S.storeName} a tratar mis datos para responder esta solicitud, según la <a href="#/tienda/p/privacidad" target="_blank" rel="noreferrer">política de datos</a>.</label>
        {err && <p className="sf-err" role="alert">{err}</p>}
        <button className="sf-btn" disabled={busy}>{busy ? 'Radicando…' : 'Radicar solicitud'}</button>
      </form>
    </div>
  );
}
