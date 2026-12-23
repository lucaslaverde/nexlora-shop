// Páginas del cliente después de comprar:
//  · #/tienda/pedido/<número>/<token>  estado del pedido (línea de tiempo, guía, productos, totales)
//  · #/tienda/pedido                   "Buscar mi pedido" con número + correo o celular
//  · #/tienda/cuenta                   "Mi cuenta": entrar / crear cuenta y ver todos los pedidos con ese correo,
//                                      más los hechos en este dispositivo + buscar otros
// Funcionan en demo (datos locales) y con servidor (funciones order_status / order_lookup).
import React, { useContext, useEffect, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { ShopCtx } from '../sections/registry.jsx';
import { rpc, publicSlug } from '../server/client.js';
import { orderSteps, publicOrder, findOrder, trackUrl } from '../commerce/tracking.js';
import { billingOf, invoiceNo, REGIMES } from '../commerce/billing.js';
import { goPay, returnedTxId, WOMPI_STATUS, WOMPI_METHOD } from '../commerce/wompi.js';
import { buyerSession, onBuyer, buyerSignIn, buyerSignUp, buyerRecover, buyerSetPassword, buyerSignOut, myOrders } from './buyer.js';

const MINE = 'nx-my-orders';
export function rememberOrder(number, token) {
  if (!token) return;
  try {
    const list = JSON.parse(localStorage.getItem(MINE) || '[]').filter(x => x.number !== number);
    list.unshift({ number, token, at: new Date().toISOString() });
    localStorage.setItem(MINE, JSON.stringify(list.slice(0, 30)));
  } catch { /* */ }
}
const mine = () => { try { return JSON.parse(localStorage.getItem(MINE) || '[]'); } catch { return []; } };
const when = iso => (iso ? new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const whenT = iso => (iso ? new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const PAY = { wompi: 'En línea con Wompi', contraentrega: 'Contra entrega', transferencia: 'Transferencia', whatsapp: 'Acordado por WhatsApp', tarjeta: 'Tarjeta', efectivo: 'Efectivo' };

// Carga un pedido por número + token (local o servidor).
function useOrder(number, token) {
  const { state, server } = useStore();
  const pub = server.mode === 'public';
  const [res, setRes] = useState({ loading: pub, o: null });
  const [tries, setTries] = useState(0);
  const local = !pub && state.orders.find(x => String(x.number) === String(number) && x.token && x.token === token);
  useEffect(() => {
    if (!pub) return;
    let off = false; let t;
    if (!tries) setRes({ loading: true, o: null });
    rpc('order_status', { p_slug: publicSlug(), p_number: +number, p_token: token }).then(o => {
      if (off) return;
      // Volvió de Wompi: la confirmación firmada llega en segundos. Se vuelve a mirar durante un minuto.
      const waiting = !!o && waitingPay(o) && tries < 20;
      setRes({ loading: false, o, waiting });
      if (waiting) t = setTimeout(() => setTries(n => n + 1), 3000);
    }, () => !off && setRes(r => (tries ? { ...r, waiting: false } : { loading: false, o: null })));
    return () => { off = true; clearTimeout(t); };
  }, [pub, number, token, tries]);
  if (!pub) return { loading: false, o: local ? publicOrder(local, state.customers.find(c => c.id === local.customerId)) : null };
  return res;
}

const FAILED = ['DECLINED', 'ERROR', 'VOIDED'];
const failedPay = o => FAILED.includes(o.wompi?.status);
// Esperando a Wompi: pedido en línea sin pagar, recién vuelto de pagar, y ESA transacción aún sin respuesta final
// (un rechazo de un intento anterior no cuenta).
const waitingPay = o => {
  const tx = returnedTxId();
  return !!tx && o.paymentMethod === 'wompi' && o.payment !== 'pagado' && o.fulfillment !== 'cancelado' && !(o.wompi?.id === tx && FAILED.includes(o.wompi.status));
};

// Botón para pagar (o reintentar) un pedido en línea.
function PayNow({ o, token, net, S }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = async () => { setBusy(true); setErr(''); try { await goPay(o.number, token); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <div className="sf-ord-note">
      {failedPay(o) ? <>Tu último intento de pago quedó <b>{WOMPI_STATUS[o.wompi.status]}</b>. Puedes intentarlo de nuevo con el mismo u otro medio.</> : <>Tu pedido está separado. Págalo en línea para que empecemos a prepararlo.</>}
      <div style={{ marginTop: 10 }}><button className="sf-btn" disabled={busy} onClick={go}>{busy ? 'Llevándote a Wompi…' : `Pagar ahora · ${money(net, S)}`}</button></div>
      <small className="sf-muted">Tarjeta, PSE, Nequi o Bancolombia, en la página segura de Wompi.</small>
      {err && <p className="sf-err" role="alert">{err}</p>}
    </div>
  );
}

const headline = (o, waiting) => {
  if (o.fulfillment === 'cancelado') return ['Pedido cancelado', 'Si tienes dudas, escríbenos.'];
  if (o.fulfillment === 'entregado') return ['¡Tu pedido fue entregado!', `Entregado el ${when(o.deliveredAt)}. Gracias por comprar.`];
  if (o.fulfillment === 'enviado') return ['Tu pedido va en camino', o.carrier ? `Lo lleva ${o.carrier}.` : 'Pronto llegará a tu dirección.'];
  if (o.fulfillment === 'preparado') return ['Estamos preparando tu pedido', 'Te avisaremos cuando salga.'];
  if (o.paymentMethod === 'contraentrega' && o.codStatus === 'por-confirmar') return ['Recibimos tu pedido', 'Te escribiremos por WhatsApp para confirmarlo antes de despacharlo.'];
  if (o.payment !== 'pagado' && o.paymentMethod === 'wompi') {
    if (waiting) return ['Estamos confirmando tu pago', 'Wompi nos avisa en unos segundos. No cierres esta página.'];
    if (failedPay(o)) return ['Tu pago no se completó', 'No se te cobró este intento. Puedes pagar de nuevo aquí abajo.'];
    return ['Tu pedido está separado', 'Lo preparamos apenas se confirme tu pago.'];
  }
  if (o.payment === 'pagado' && o.paymentMethod === 'wompi') return ['¡Pago recibido!', 'Tu pago quedó confirmado en Wompi. Ya estamos preparando tu pedido.'];
  if (o.payment !== 'pagado' && o.paymentMethod === 'transferencia') return ['Recibimos tu pedido', 'Lo preparamos apenas confirmemos tu transferencia.'];
  return ['Recibimos tu pedido', 'Te avisaremos cada vez que cambie de estado.'];
};

export function OrderStatus({ number, token }) {
  const { state } = useStore();
  const shop = useContext(ShopCtx);
  const S = state.settings;
  const wa = (S.checkout?.whatsapp || '').replace(/\D/g, '');
  const { server } = useStore();
  const { loading, o, waiting } = useOrder(number, token);
  useEffect(() => { if (o) rememberOrder(o.number, token); }, [o?.number]);
  if (loading) return <div className="sf-ord-wrap"><p className="sf-muted">Cargando tu pedido…</p></div>;
  if (!o) return (
    <div className="sf-ord-wrap center">
      <h1 className="sf-h2">No encontramos ese pedido</h1>
      <p className="sf-muted">Puede que el enlace esté incompleto. Búscalo con tu número de pedido y tu correo o celular.</p>
      <a className="sf-btn" href="#/tienda/pedido">Buscar mi pedido</a>
    </div>
  );
  const steps = orderSteps(o);
  const [title, sub] = headline(o, waiting);
  const url = trackUrl(o);
  const net = o.total - (o.refunded || 0);
  const again = () => {
    let n = 0;
    for (const it of o.items) { const p = state.products.find(x => x.id === it.productId && x.status === 'activo'); if (p) { shop.add(p, it.qty, it.variantId || undefined); n++; } }
    if (!n) alert('Estos productos ya no están disponibles.');
  };
  const help = `Hola ${S.storeName}, tengo una pregunta sobre mi pedido #${o.number}.`;
  return (
    <div className="sf-ord-wrap">
      <div className="sf-print-only">
        <b>{S.storeName} · Comprobante de venta {invoiceNo(o, S)}</b>
        <p>{[S.legal?.name, S.legal?.doc && `${S.legal.docType || 'CC'} ${S.legal.doc}`, [S.legal?.address, S.legal?.city].filter(Boolean).join(', '), S.legal?.email].filter(Boolean).join(' · ')}</p>
        <p>{REGIMES[billingOf(S).regime].note}</p>
      </div>
      <div className="sf-ord-head">
        <div>
          <p className="sf-muted sm">Pedido #{o.number} · {when(o.createdAt)}</p>
          <h1 className="sf-h2">{title}</h1>
          <p className="sf-muted">{o.name ? `${o.name.split(' ')[0]}, ` : ''}{sub.charAt(0).toLowerCase() + sub.slice(1)}</p>
        </div>
      </div>
      <ol className={'sf-otl' + (o.fulfillment === 'cancelado' ? ' bad' : '')} aria-label="Estado del pedido">
        {steps.map((s, i) => {
          const cur = s.done && !steps[i + 1]?.done;
          return (
            <li key={s.key} className={(s.done ? 'done' : '') + (cur ? ' cur' : '') + (s.bad ? ' bad' : '')} aria-current={cur ? 'step' : undefined}>
              <i aria-hidden="true">{s.done ? (s.bad ? '×' : '✓') : i + 1}</i>
              <div><b>{s.label}</b>{s.at && s.done && <small>{whenT(s.at)}</small>}{s.text && <small>{s.text}</small>}</div>
            </li>
          );
        })}
      </ol>
      {(o.fulfillment === 'enviado' || o.fulfillment === 'entregado') && (o.carrier || o.tracking) && (
        <div className="sf-ord-track">
          <div><small>Transportadora</small><b>{o.carrier || '—'}</b></div>
          {o.tracking && <div><small>Número de guía</small><b className="mono">{o.tracking}</b> <button className="sf-linkbtn" onClick={() => navigator.clipboard?.writeText(o.tracking)}>Copiar</button></div>}
          {url && <a className="sf-btn" href={url} target="_blank" rel="noopener noreferrer">Rastrear envío</a>}
        </div>
      )}
      {o.paymentMethod === 'transferencia' && o.payment !== 'pagado' && o.fulfillment !== 'cancelado' && S.checkout?.bankInfo && (
        <div className="sf-ord-note">Transfiere <b>{money(net, S)}</b> a: <b>{S.checkout.bankInfo}</b>. Escribe el número de pedido #{o.number} en la referencia{wa ? <> y <a className="sf-link" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hola ${S.storeName}, envío el comprobante del pedido #${o.number}.`)}`} target="_blank" rel="noopener noreferrer">envíanos el comprobante por WhatsApp</a></> : ''}.</div>
      )}
      {waiting && <div className="sf-ord-note" role="status">Confirmando tu pago con Wompi…</div>}
      {o.paymentMethod === 'wompi' && o.payment !== 'pagado' && o.fulfillment !== 'cancelado' && !waiting && server.mode === 'public' && <PayNow o={o} token={token} net={net} S={S} />}
      {o.paymentMethod === 'wompi' && o.payment === 'pagado' && o.wompi?.status === 'APPROVED' && <p className="sf-muted sf-small">Pagado en línea con Wompi{WOMPI_METHOD[o.wompi.method] ? ` (${WOMPI_METHOD[o.wompi.method]})` : ''}{o.wompi.test ? ' · pago de prueba' : ''}.</p>}
      <p className="sf-muted sf-small">¿Algún problema con este pedido? <a className="sf-link" href={`#/tienda/pqr?pedido=${o.number}`}>Radica una petición, queja o reclamo</a> o pide tu <a className="sf-link" href={`#/tienda/pqr?tipo=retracto&pedido=${o.number}`}>retracto</a>.</p>
      {o.paymentMethod === 'contraentrega' && o.payment !== 'pagado' && o.fulfillment !== 'cancelado' && <div className="sf-ord-note">Pagas <b>{money(net, S)}</b> en efectivo cuando recibas el pedido.</div>}
      <div className="sf-ord-grid">
        <section className="sf-ord-card">
          <h3>Productos</h3>
          {o.items.map((it, k) => (
            <div key={k} className="sf-ord-line">
              <span className="sf-ord-img">{it.image && <img src={it.image} alt="" />}<em>{it.qty}</em></span>
              <span>{it.title}</span><b>{money(it.price * it.qty - (it.tierOff || 0), S)}</b>
            </div>
          ))}
          <div className="sf-ord-sum"><span>Subtotal</span><span>{money(o.subtotal, S)}</span></div>
          {o.discount > 0 && <div className="sf-ord-sum"><span>Descuento{o.code ? ` (${o.code})` : ''}</span><span>−{money(o.discount, S)}</span></div>}
          <div className="sf-ord-sum"><span>Envío</span><span>{o.shipping ? money(o.shipping, S) : 'Gratis'}</span></div>
          {o.refunded > 0 && <div className="sf-ord-sum"><span>Reembolsado</span><span>−{money(o.refunded, S)}</span></div>}
          <div className="sf-ord-sum total"><span>Total</span><span>{money(net, S)}</span></div>
        </section>
        <section className="sf-ord-card">
          <h3>Entrega</h3>
          <p>{o.name}<br />{o.address}<br />{[o.city, o.department].filter(Boolean).join(', ')}</p>
          <h3>Pago</h3>
          <p>{PAY[o.paymentMethod] || o.paymentMethod || '—'} · {o.payment === 'pagado' ? 'pagado' : o.payment === 'reembolsado' ? 'reembolsado' : 'pendiente'}</p>
          <div className="sf-ord-actions">
            <button className="sf-btn" onClick={again}>Volver a comprar</button>
            <button className="sf-btn ghost" onClick={() => window.print()}>Guardar comprobante (PDF)</button>
            {wa && <a className="sf-btn ghost" href={`https://wa.me/${wa}?text=${encodeURIComponent(help)}`} target="_blank" rel="noopener noreferrer">¿Ayuda? Escríbenos</a>}
          </div>
        </section>
      </div>
      <p className="center"><a className="sf-linkbtn" href="#/tienda/cuenta">Ver todos mis pedidos</a></p>
    </div>
  );
}

export function OrderLookup({ compact }) {
  const { state, server } = useStore();
  const pub = server.mode === 'public';
  const [f, setF] = useState({ number: '', contact: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async e => {
    e.preventDefault(); setErr('');
    if (!f.number.replace(/\D/g, '') || !f.contact.trim()) return setErr('Escribe el número del pedido y tu correo o celular.');
    if (!pub) {
      const o = findOrder(state, f.number, f.contact);
      if (!o) return setErr('No encontramos un pedido con esos datos. Revisa el número y que el correo o celular sean los que usaste al comprar.');
      location.hash = `#/tienda/pedido/${o.number}/${o.token}`; return;
    }
    setBusy(true);
    try { const r = await rpc('order_lookup', { p_slug: publicSlug(), p_number: +f.number.replace(/\D/g, ''), p_contact: f.contact.trim() }); if (!r?.token) throw new Error(); location.hash = `#/tienda/pedido/${r.number}/${r.token}`; }
    catch { setErr('No encontramos un pedido con esos datos. Revisa el número y que el correo o celular sean los que usaste al comprar.'); }
    setBusy(false);
  };
  return (
    <form className={'sf-lookup' + (compact ? ' compact' : '')} onSubmit={go}>
      {!compact && <><h1 className="sf-h2">Buscar mi pedido</h1><p className="sf-muted">Lo encuentras en el mensaje de confirmación. Usa el mismo correo o celular con el que compraste.</p></>}
      <label><span>Número de pedido</span><input inputMode="numeric" value={f.number} onChange={e => setF({ ...f, number: e.target.value })} placeholder="Ej. 1024" aria-label="Número de pedido" /></label>
      <label><span>Correo o celular</span><input value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} placeholder="tu@correo.com o 300 123 4567" aria-label="Correo o celular" /></label>
      {err && <p className="sf-field-err" role="alert">{err}</p>}
      <button className="sf-btn" disabled={busy}>{busy ? 'Buscando…' : 'Ver mi pedido'}</button>
    </form>
  );
}

const SHORT = o => (o.fulfillment === 'cancelado' ? 'Cancelado' : o.fulfillment === 'entregado' ? 'Entregado' : o.fulfillment === 'enviado' ? 'En camino' : o.fulfillment === 'preparado' ? 'Preparando' : 'Recibido');

const OrderRow = ({ o, S }) => (
  <a className="sf-mine-row" href={`#/tienda/pedido/${o.number}/${o.token}`}>
    <span className="sf-mine-imgs">{(o.items || []).slice(0, 3).map((it, k) => it.image ? <img key={k} src={it.image} alt="" /> : null)}</span>
    <span><b>Pedido #{o.number}</b><small>{when(o.createdAt)} · {(n => n + (n === 1 ? ' producto' : ' productos'))((o.items || []).reduce((a, i) => a + (+i.qty || 0), 0))}</small></span>
    <em className={'sf-mine-st ' + String(o.fulfillment || '').replace(' ', '-')}>{SHORT(o)}</em>
    <b>{money((o.total || 0) - (o.refunded || 0), S)}</b>
  </a>
);

// Entrar / crear cuenta / olvidé mi contraseña.
function AccountAuth() {
  const [tab, setTab] = useState('entrar');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const run = fn => async e => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await fn(); } catch (er) { setMsg({ err: true, t: er.message }); }
    setBusy(false);
  };
  const submit = run(async () => {
    if (tab === 'entrar') return buyerSignIn(f);
    if (tab === 'olvide') { await buyerRecover(f.email); setMsg({ t: 'Si hay una cuenta con ese correo, te llegó un enlace para crear una contraseña nueva.' }); return; }
    const r = await buyerSignUp(f);
    if (r.confirm) setMsg({ t: `Te enviamos un correo a ${f.email.trim()}. Abre el enlace para confirmar tu cuenta y vuelve a entrar.` });
  });
  return (
    <div className="sf-ord-card sf-acc-auth">
      {tab !== 'olvide' && (
        <div className="sf-acc-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'entrar'} className={tab === 'entrar' ? 'on' : ''} onClick={() => { setTab('entrar'); setMsg(null); }}>Entrar</button>
          <button type="button" role="tab" aria-selected={tab === 'crear'} className={tab === 'crear' ? 'on' : ''} onClick={() => { setTab('crear'); setMsg(null); }}>Crear cuenta</button>
        </div>
      )}
      {tab === 'olvide' && <h3>Crear una contraseña nueva</h3>}
      <p className="sf-muted">{tab === 'crear' ? 'Con tu cuenta ves todos tus pedidos desde cualquier teléfono o computador. Usa el mismo correo con el que compras.' : tab === 'olvide' ? 'Te enviamos un enlace a tu correo.' : 'Entra para ver tus pedidos.'}</p>
      <form onSubmit={submit} className="sf-acc-form">
        {tab === 'crear' && <label><span>Nombre</span><input value={f.name} onChange={set('name')} autoComplete="name" aria-label="Nombre" /></label>}
        <label><span>Correo</span><input type="email" value={f.email} onChange={set('email')} autoComplete="email" placeholder="tu@correo.com" aria-label="Correo" /></label>
        {tab !== 'olvide' && <label><span>Contraseña</span><input type="password" value={f.password} onChange={set('password')} autoComplete={tab === 'crear' ? 'new-password' : 'current-password'} placeholder={tab === 'crear' ? 'Mínimo 8 caracteres' : ''} aria-label="Contraseña" /></label>}
        {msg && <p className={msg.err ? 'sf-field-err' : 'sf-acc-ok'} role={msg.err ? 'alert' : 'status'}>{msg.t}</p>}
        <button className="sf-btn" disabled={busy}>{busy ? 'Un momento…' : tab === 'crear' ? 'Crear mi cuenta' : tab === 'olvide' ? 'Enviar enlace' : 'Entrar'}</button>
      </form>
      {tab === 'entrar' && <button type="button" className="sf-link" onClick={() => { setTab('olvide'); setMsg(null); }}>¿Olvidaste tu contraseña?</button>}
      {tab === 'olvide' && <button type="button" className="sf-link" onClick={() => { setTab('entrar'); setMsg(null); }}>Volver a entrar</button>}
    </div>
  );
}

function NewPassword() {
  const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async e => { e.preventDefault(); setBusy(true); setErr(''); try { await buyerSetPassword(pw); } catch (er) { setErr(er.message); } setBusy(false); };
  return (
    <form className="sf-ord-card sf-acc-form" onSubmit={go}>
      <h3>Escribe tu contraseña nueva</h3>
      <label><span>Contraseña nueva</span><input type="password" value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" placeholder="Mínimo 8 caracteres" aria-label="Contraseña nueva" /></label>
      {err && <p className="sf-field-err" role="alert">{err}</p>}
      <button className="sf-btn" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contraseña'}</button>
    </form>
  );
}

export function useBuyer() {
  const [s, setS] = useState(buyerSession);
  useEffect(() => onBuyer(() => setS(buyerSession())), []);
  return s;
}

export function Account() {
  const { state, server } = useStore();
  const pub = server.mode === 'public';
  const S = state.settings;
  const saved = mine();
  const buyer = useBuyer();
  const [rows, setRows] = useState(() => (pub ? null : saved.map(m => { const o = state.orders.find(x => x.number === m.number && x.token === m.token); return o ? publicOrder(o) : null; }).filter(Boolean)));
  const [acc, setAcc] = useState(null);
  const [accErr, setAccErr] = useState('');
  useEffect(() => {
    if (!pub) return;
    Promise.all(saved.map(m => rpc('order_status', { p_slug: publicSlug(), p_number: m.number, p_token: m.token }).catch(() => null))).then(r => setRows(r.filter(Boolean)));
  }, [pub]);
  useEffect(() => {
    setAcc(null); setAccErr('');
    if (!buyer || buyer.recovery) return;
    let off = false;
    myOrders(state.orders, publicOrder, state.customers).then(d => { if (!off) setAcc(d || { orders: [] }); }, e => { if (!off) setAccErr(e.message); });
    return () => { off = true; };
  }, [buyer?.email, buyer?.recovery, buyer?.access_token ? 1 : 0]);
  // Los del dispositivo que no estén ya en la cuenta.
  const accNums = new Set((acc?.orders || []).map(o => o.number));
  const device = (rows || []).filter(o => !accNums.has(o.number));
  const p = acc?.profile;
  return (
    <div className="sf-ord-wrap">
      <h1 className="sf-h2">{buyer && !buyer.recovery ? 'Mi cuenta' : 'Mis pedidos'}</h1>
      {buyer?.recovery ? <NewPassword /> : buyer ? (
        <>
          <div className="sf-acc-head">
            <span className="sf-acc-avatar" aria-hidden="true">{((acc?.name || buyer.name || buyer.email || '?').trim()[0] || '?').toUpperCase()}</span>
            <span><b>{acc?.name || buyer.name || 'Hola'}</b><small>{buyer.email}</small></span>
            <button type="button" className="sf-link" onClick={() => buyerSignOut()}>Cerrar sesión</button>
          </div>
          {p && (p.phone || p.city || p.address) && (
            <div className="sf-acc-prof">
              {p.phone && <span><small>Celular</small>{p.phone}</span>}
              {(p.city || p.department) && <span><small>Ciudad</small>{[p.city, p.department].filter(Boolean).join(', ')}</span>}
              {p.address && <span><small>Dirección</small>{p.address}</span>}
            </div>
          )}
          {accErr ? <p className="sf-field-err" role="alert">{accErr}</p> : acc === null ? <p className="sf-muted">Cargando tus pedidos…</p> : acc.orders?.length ? (
            <div className="sf-mine">{acc.orders.map(o => <OrderRow key={o.number} o={o} S={S} />)}</div>
          ) : <p className="sf-muted">Todavía no hay pedidos con {buyer.email}. Cuando compres con este correo aparecerán aquí.</p>}
        </>
      ) : <AccountAuth />}
      {!buyer?.recovery && (rows === null ? <p className="sf-muted">Cargando…</p> : device.length ? (
        <>
          <h3 className="sf-acc-sub">{buyer ? 'Otros pedidos hechos en este dispositivo' : 'Pedidos hechos en este dispositivo'}</h3>
          <div className="sf-mine">{device.map(o => <OrderRow key={o.number} o={o} S={S} />)}</div>
        </>
      ) : !buyer && <p className="sf-muted" style={{ marginTop: 18 }}>Sin cuenta, aquí verás los pedidos que hagas desde este teléfono o computador.</p>)}
      <div className="sf-ord-card" style={{ marginTop: 28 }}>
        <h3>¿Buscas un pedido puntual?</h3>
        <OrderLookup compact />
      </div>
    </div>
  );
}
