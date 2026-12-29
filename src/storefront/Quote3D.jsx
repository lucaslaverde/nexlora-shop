// Cotizador de impresión 3D: el cliente describe su idea, ve un precio aproximado al instante
// y la solicitud entra al CRM (contacto + oportunidad en «Cotizaciones 3D»). En la tienda real
// viaja por submit_inbox (tipo contacto) y el panel la incorpora con ingest().
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { rpc, publicSlug } from '../server/client.js';
import { MATERIALS, SHAPES, INFILL, SPEED, quoteEstimate } from '../commerce/print3d.js';
import { submitQuote } from '../crm/quotes.js';
import { phoneOk, emailOk } from '../crm/fields.js';

const COLORS = ['Me da igual', 'Blanco', 'Negro', 'Gris', 'Rojo', 'Azul', 'Verde', 'Amarillo', 'Naranja', 'Rosa', 'Morado', 'Dorado seda', 'Cobre seda', 'Varios colores'];

// En la tienda publicada el precio lo da el servidor: los costos y el margen del taller no llegan al navegador.
function useEstimate(settings, q, publico) {
  const local = useMemo(() => (publico ? null : quoteEstimate(settings, q)), [settings, q, publico]);
  const [r, setR] = useState({ est: null, key: '', fail: false }); const memo = useRef(new Map()); const [again, setAgain] = useState(0);
  const p = { height: +q.height, shape: q.shape, material: q.material, infill: q.infill, qty: +q.qty || 1, speed: q.speed }; const key = JSON.stringify(p);
  useEffect(() => {
    if (!publico) return;
    if (memo.current.has(key)) { setR({ est: memo.current.get(key), key, fail: false }); return; }
    let vivo = true;
    const t = setTimeout(async () => {
      try { const est = await rpc('quote_3d', { p_slug: publicSlug(), p_q: JSON.parse(key) }); if (!est) throw new Error(); memo.current.set(key, est); if (vivo) setR({ est, key, fail: false }); }
      catch { if (vivo) setR({ est: null, key, fail: true }); }
    }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [key, publico, again]);
  if (!publico) return { est: local, wait: false, fail: false };
  return { est: r.est, wait: r.key !== key, fail: r.fail && r.key === key, retry: () => { setR(x => ({ ...x, key: '' })); setAgain(n => n + 1); } };
}

export function Quote3D({ title, text, as: H = 'h2' }) {
  const { state, mutate, server } = useStore();
  const [q, setQ] = useState({ idea: '', link: '', height: 10, shape: 'normal', material: 'PLA', color: 'Me da igual', infill: 'normal', qty: 1, speed: 'normal' });
  const [c, setC] = useState({ name: '', phone: '', email: '', city: '' });
  const [err, setErr] = useState({}); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(null);
  const { est, wait, fail, retry } = useEstimate(state.settings, q, server?.mode === 'public');
  const S = state.settings;
  const set = (k, v) => { setQ({ ...q, [k]: v }); if (err[k]) setErr({ ...err, [k]: undefined }); };
  const setCt = (k, v) => { setC({ ...c, [k]: v }); if (err[k]) setErr({ ...err, [k]: undefined }); };
  const wa = String(state.apps?.whatsapp?.phone ?? S.checkout?.whatsapp ?? '').replace(/\D/g, '');
  const summary = `Hola, quiero cotizar una impresión 3D:\n• ${q.idea || 'Pieza'}${q.link ? `\n• Modelo: ${q.link}` : ''}\n• ${q.height} cm · ${q.material} · ${q.color} · relleno ${q.infill}\n• ${q.qty} unidad(es) · ${SPEED[q.speed].label}${sent?.low ? `\nEl cotizador me dio ${money(sent.low, S)} – ${money(sent.high, S)}.` : ''}`;

  const [hp, setHp] = useState('');
  const submit = async e => {
    e.preventDefault();
    const er = {};
    if (q.idea.trim().length < 3) er.idea = 'Cuéntanos qué quieres imprimir.';
    if (c.name.trim().length < 2) er.name = 'Escribe tu nombre.';
    if (!phoneOk(c.phone)) er.phone = 'Escribe un celular de 10 dígitos.';
    if (c.email && !emailOk(c.email)) er.email = 'Revisa el correo.';
    if (q.link && !/^https?:\/\/\S+$/.test(q.link.trim())) er.link = 'Pega el enlace completo (https://…).';
    setErr(er); if (Object.keys(er).length) return;
    if (hp) { setSent({ low: est?.low, high: est?.high }); return; } // un robot llenó el campo oculto: fingimos éxito y no guardamos nada
    const quote = { idea: q.idea.trim().slice(0, 300), link: q.link.trim().slice(0, 300), height: +q.height, shape: q.shape, material: q.material, color: q.color, infill: q.infill, qty: Math.min(500, Math.max(1, Math.round(+q.qty) || 1)), speed: q.speed, ...(est && { grams: est.grams, hours: est.hours, low: est.low, high: est.high, unit: est.unit }) };
    const contact = { name: c.name.trim().slice(0, 80), phone: c.phone.trim(), email: c.email.trim().toLowerCase(), city: c.city.trim().slice(0, 60) };
    setBusy(true);
    try {
      if (server?.mode === 'public') await rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'contacto', p_data: { ...contact, source: 'Cotizador 3D', message: q.idea.trim().slice(0, 300), quote } });
      else mutate(st => { submitQuote(st, contact, quote); });
      setSent(quote);
    } catch (x) { setErr({ form: x.message }); }
    setBusy(false);
  };

  if (sent) return (
    <div className="sf-wrap q3-sec"><div className="q3-done">
      <div className="q3-check">✓</div>
      <h2 className="sf-h2">¡Recibimos tu idea, {c.name.split(' ')[0]}!</h2>
      <p className="sf-muted">{sent.low ? <>Precio aproximado: <b>{money(sent.low, S)} – {money(sent.high, S)}</b>. </> : null}Revisamos tu solicitud y te escribimos por WhatsApp con el valor final y el tiempo de entrega.</p>
      {wa && <a className="sf-btn" href={`https://wa.me/${wa}?text=${encodeURIComponent(summary)}`} target="_blank" rel="noopener noreferrer">Adelantar por WhatsApp (puedes mandar fotos)</a>}
      <button className="sf-btn ghost" onClick={() => { setSent(null); setQ({ ...q, idea: '', link: '' }); }}>Cotizar otra pieza</button>
    </div></div>
  );

  return (
    <div className="sf-wrap q3-sec">
      {title && <H className="sf-h2 center">{title}</H>}
      {text && <p className="sf-muted center q3-lead">{text}</p>}
      <form className="q3" onSubmit={submit} noValidate>
        <div className="q3-form">
          <label className="q3-f">¿Qué quieres imprimir?<textarea rows={2} value={q.idea} onChange={e => set('idea', e.target.value)} placeholder="Ej.: llaveros con el logo de mi negocio, una perilla para la estufa, una figura de mi mascota…" />{err.idea && <small className="sf-field-err">{err.idea}</small>}</label>
          <label className="q3-f">Enlace del modelo <span className="sf-muted">(opcional: Printables, Thingiverse, MakerWorld, Drive)</span><input value={q.link} onChange={e => set('link', e.target.value)} placeholder="https://" />{err.link && <small className="sf-field-err">{err.link}</small>}</label>
          <div className="q3-f">Tamaño (alto o lado más largo): <b>{q.height} cm</b>
            <input type="range" min="2" max="40" value={q.height} onChange={e => set('height', +e.target.value)} aria-label="Tamaño en centímetros" />
            <div className="q3-scale"><span>2 cm · llavero</span><span>10 cm · taza</span><span>25 cm · lámpara</span><span>40 cm</span></div>
          </div>
          <div className="q3-f">Forma<div className="q3-chips">{Object.entries(SHAPES).map(([k, v]) => <button type="button" key={k} className={q.shape === k ? 'on' : ''} onClick={() => set('shape', k)}>{v.label}</button>)}</div></div>
          <div className="q3-f">Material<div className="q3-mats">{Object.entries(MATERIALS).map(([k, v]) => <button type="button" key={k} className={q.material === k ? 'on' : ''} onClick={() => set('material', k)}><b>{v.label}</b><small>{v.hint}</small></button>)}</div></div>
          <div className="q3-row">
            <label className="q3-f">Color<select value={q.color} onChange={e => set('color', e.target.value)}>{COLORS.map(x => <option key={x}>{x}</option>)}</select></label>
            <label className="q3-f">Relleno<select value={q.infill} onChange={e => set('infill', e.target.value)}>{Object.entries(INFILL).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label className="q3-f">Cantidad<input type="number" min="1" max="500" value={q.qty} onChange={e => set('qty', e.target.value)} /></label>
          </div>
          <div className="q3-f">Entrega<div className="q3-chips">{Object.entries(SPEED).map(([k, v]) => <button type="button" key={k} className={q.speed === k ? 'on' : ''} onClick={() => set('speed', k)}>{v.label}</button>)}</div></div>
        </div>
        <aside className="q3-est">
          <span className="q3-est-l">Precio aproximado</span>
          <div className="q3-price" aria-live="polite" aria-busy={wait} style={wait ? { opacity: .55 } : undefined}>{est ? <>{money(est.low, S)} – {money(est.high, S)}</> : fail ? 'Te lo damos al responder' : 'Calculando…'}</div>
          {fail && <p className="q3-meta">No pudimos calcularlo ahora. <button type="button" className="sf-linkbtn" onClick={retry}>Intentar otra vez</button> o envía tu solicitud y te respondemos con el valor.</p>}
          {est && <p className="q3-meta">{est.qty > 1 ? <>≈ {money(est.unit, S)} por unidad · </> : null}≈ {est.grams} g de {est.material} · {est.hours} h de impresión · listo en ~{est.days} días</p>}
          {est?.qty >= 5 && <p className="q3-badge">Precio por volumen aplicado</p>}
          <div className="q3-contact">
            <input placeholder="Tu nombre" value={c.name} onChange={e => setCt('name', e.target.value)} aria-label="Tu nombre" />{err.name && <small className="sf-field-err">{err.name}</small>}
            <input placeholder="Celular / WhatsApp" inputMode="tel" value={c.phone} onChange={e => setCt('phone', e.target.value)} aria-label="Celular" />{err.phone && <small className="sf-field-err">{err.phone}</small>}
            <input placeholder="Correo (opcional)" type="email" value={c.email} onChange={e => setCt('email', e.target.value)} aria-label="Correo" />{err.email && <small className="sf-field-err">{err.email}</small>}
            <input placeholder="Ciudad" value={c.city} onChange={e => setCt('city', e.target.value)} aria-label="Ciudad" />
          </div>
          <input className="sf-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={e => setHp(e.target.value)} placeholder="No llenar" />
          {err.form && <small className="sf-field-err">{err.form}</small>}
          <button className="sf-btn q3-send" disabled={busy || wait}>{busy ? 'Enviando…' : 'Pedir cotización'}</button>
          <p className="q3-fine">El precio final se confirma al revisar tu modelo. Sin compromiso. Al enviar autorizas que usemos tus datos para responderte esta cotización (<a href="#/tienda/p/privacidad">política de datos</a>).</p>
        </aside>
      </form>
    </div>
  );
}
