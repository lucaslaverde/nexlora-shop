// Lo que ve el cliente: el mismo formulario sirve como ventana emergente, panel lateral,
// sección incrustada o página propia (#/tienda/f/<id>).
import { rpc, publicSlug } from '../server/client.js';
import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { render } from '../crm/engine.js';
import { FIELD_KINDS, validate, submitForm, shouldShow } from '../crm/forms.js';
import { claimAutoPopup } from './popupGate.js';
import { DOC_TYPES } from '../crm/fields.js';

export function FormBody({ form, preview = false, onDone, onClose, variant = 'card' }) {
  const { state, mutate, server } = useStore();
  const [pending, setPending] = useState(null);
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(null);
  const set = (id, v) => { setData(d => ({ ...d, [id]: v })); setErrors(e => ({ ...e, [id]: undefined })); };
  const send = e => {
    e.preventDefault();
    const r = validate(form, data);
    setErrors(r.errors);
    if (!r.ok) return;
    if (preview) { setDone({ text: render(form.success, { nombre: data[form.fields.find(f => f.kind === 'name')?.id]?.split(' ')[0] || 'Laura', codigo: 'BIEN-AB12C' }), code: form.offer?.on ? 'BIEN-AB12C' : null }); return; }
    if (server?.mode === 'public') {
      // Tienda real: el envío viaja al panel por la bandeja; el código (si hay) lo entrega el panel por WhatsApp.
      const first = String(data[form.fields.find(f => f.kind === 'name')?.id] || '').split(' ')[0];
      rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'contacto', p_data: { formId: form.id, data, page: location.hash.slice(0, 120), name: first } })
        .then(() => { setDone({ text: render(form.success, { nombre: first, codigo: '' }).replace(/\s*Tu código es \.\s*/, ' '), code: null }); try { localStorage.setItem('nx-form-done-' + form.id, '1'); } catch { /* */ } onDone?.(null); })
        .catch(x => setErrors({ _: x.message }));
      return;
    }
    const tok = Math.random().toString(36).slice(2);
    setPending(tok);
    mutate(st => { submitForm(st, form.id, data, { page: location.hash, tok }); });
  };
  // El envío queda en el estado con su marca: de ahí sacamos el código y el nombre.
  useEffect(() => {
    if (!pending) return;
    const sub = (state.formSubmissions || []).find(x => x.tok === pending);
    if (!sub) return;
    const c = state.customers.find(x => x.id === sub.contactId);
    const first = (c?.name || '').split(' ')[0] || '';
    setDone({ text: render(form.success, { nombre: first, codigo: sub.code || '' }).replace(/\s*Tu código es \.\s*/, ' '), code: sub.code || null });
    try { localStorage.setItem('nx-form-done-' + form.id, '1'); localStorage.setItem('nx-customer', sub.contactId); if (sub.code) sessionStorage.setItem('nx-code', sub.code); } catch { /* */ }
    setPending(null);
    onDone?.(sub);
  }, [pending, state.formSubmissions]);
  const style = form.color ? { '--sf-accent': form.color } : undefined;
  // Imagen al lado (izquierda o derecha). Si no cabe (celular, panel de la esquina), el CSS la pasa arriba.
  const lado = form.image && ['izquierda', 'derecha'].includes(form.imagePos) ? form.imagePos : '';
  const cls = v => 'sf-form-box ' + v + (lado ? ' side ' + lado : '');
  const cuerpo = hijos => (lado ? <div className="sf-form-split"><img className="sf-form-side" src={form.image} alt="" /><div className="sf-form-col">{hijos}</div></div> : hijos);
  if (done) return (
    <div className={cls('done ' + variant)} style={style}>{cuerpo(<>
      <div className="sf-form-ok">✓</div>
      <p className="sf-form-success">{done.text}</p>
      {done.code && <div className="sf-form-code"><span>Tu código</span><b>{done.code}</b><button type="button" className="sf-btn-ghost" onClick={() => navigator.clipboard?.writeText(done.code)}>Copiar</button></div>}
      {onClose && <button type="button" className="sf-btn" onClick={onClose}>Seguir comprando</button>}
    </>)}</div>
  );
  return (
    <form className={cls(variant)} style={style} onSubmit={send} noValidate>{cuerpo(<>
      {form.image && !lado && <img className="sf-form-img" src={form.image} alt="" />}
      <h3 className="sf-form-title">{form.title}</h3>
      {form.text && <p className="sf-form-text">{form.text}</p>}
      <div className="sf-form-fields">
        {form.fields.map(f => <FieldInput key={f.id} f={f} value={data[f.id]} onChange={v => set(f.id, v)} error={errors[f.id]} />)}
        {errors._ && <small className="sf-field-err">{errors._}</small>}
      </div>
      <button className="sf-btn sf-form-btn" type="submit">{form.button || 'Enviar'}</button>
      <p className="sf-form-legal">Usamos tus datos solo para tu compra y lo que aceptes. Puedes pedir que los borremos cuando quieras.</p>
    </>)}</form>
  );
}

function FieldInput({ f, value, onChange, error }) {
  const K = FIELD_KINDS[f.kind] || {};
  const req = f.required ? <i aria-hidden="true"> *</i> : null;
  const err = error ? <small className="sf-field-err" role="alert">{error}</small> : null;
  const id = 'fi-' + f.id;
  if (K.check) return <div className="sf-ff check"><label><input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} />{f.text || K.text}{req}</label>{err}</div>;
  if (f.kind === 'document') {
    const v = value || { type: 'CC', number: '' };
    return <div className="sf-ff"><label htmlFor={id}>{f.label}{req}</label><div className="sf-doc"><select value={v.type} onChange={e => onChange({ ...v, type: e.target.value })} aria-label="Tipo de documento">{DOC_TYPES.map(d => <option key={d.id} value={d.id}>{d.id}</option>)}</select><input id={id} inputMode={v.type === 'PP' ? 'text' : 'numeric'} value={v.number} onChange={e => onChange({ ...v, number: e.target.value })} placeholder="Número" aria-invalid={!!error} /></div>{err}</div>;
  }
  if (f.kind === 'radio' || (f.kind === 'gender' && (f.options || []).length <= 4)) return (
    <div className="sf-ff"><span className="sf-ff-l">{f.label}{req}</span><div className="sf-chips-in" role="radiogroup" aria-label={f.label}>{(f.options || []).map(o => <button type="button" key={o} role="radio" aria-checked={value === o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>{o}</button>)}</div>{err}</div>
  );
  if (f.kind === 'select') return <div className="sf-ff"><label htmlFor={id}>{f.label}{req}</label><select id={id} value={value || ''} onChange={e => onChange(e.target.value)}><option value="">Elige…</option>{(f.options || []).map(o => <option key={o}>{o}</option>)}</select>{err}</div>;
  return <div className="sf-ff"><label htmlFor={id}>{f.label}{req}</label><input id={id} type={K.type || 'text'} value={value || ''} onChange={e => onChange(e.target.value)} placeholder={f.ph ?? K.ph ?? ''} aria-invalid={!!error} autoComplete={{ name: 'name', email: 'email', phone: 'tel', city: 'address-level2', birthday: 'bday' }[f.kind]} max={f.kind === 'birthday' ? new Date().toISOString().slice(0, 10) : undefined} />{err}</div>;
}

// Ventanas emergentes y paneles laterales: respetan retraso, intención de salida, scroll,
// páginas, audiencia y frecuencia. Cuentan vistas y cierres.
export function FormHost({ path }) {
  const { state, mutate } = useStore();
  const [open, setOpen] = useState(null);
  const counted = useRef(new Set());
  const isCustomer = (() => { try { return !!localStorage.getItem('nx-customer'); } catch { return false; } })();
  useEffect(() => {
    if (open) return;
    const forms = (state.forms || []).filter(f => shouldShow(f, { path, isCustomer }));
    if (!forms.length) return;
    const f = forms[0]; const t = f.trigger || {};
    const show = () => { if (claimAutoPopup('form:' + f.id)) setOpen(cur => cur || f.id); }; // una sola ventana automática por visita
    const timers = [];
    if (t.delay > 0) timers.push(setTimeout(show, t.delay * 1000));
    const onLeave = e => { if (t.exitIntent && e.clientY <= 0) show(); };
    const onScroll = () => { const h = document.documentElement; if (t.scroll > 0 && (h.scrollTop + innerHeight) / h.scrollHeight * 100 >= t.scroll) show(); };
    document.addEventListener('mouseout', onLeave); window.addEventListener('scroll', onScroll, { passive: true });
    if (!t.delay && !t.exitIntent && !t.scroll) show();
    return () => { timers.forEach(clearTimeout); document.removeEventListener('mouseout', onLeave); window.removeEventListener('scroll', onScroll); };
  }, [path, open, (state.forms || []).map(f => f.id + f.active + f.type).join()]);
  const form = (state.forms || []).find(f => f.id === open);
  useEffect(() => {
    if (!form || counted.current.has(form.id)) return;
    counted.current.add(form.id);
    try { localStorage.setItem('nx-form-seen-' + form.id, String(Date.now())); } catch { /* */ }
    mutate(st => { const x = st.forms.find(y => y.id === form.id); if (x) { x.stats ||= {}; x.stats.views = (x.stats.views || 0) + 1; } });
  }, [form?.id]);
  if (!form) return null;
  const close = (sent) => { if (!sent) mutate(st => { const x = st.forms.find(y => y.id === form.id); if (x) x.stats.closes = (x.stats.closes || 0) + 1; }); setOpen('cerrado'); };
  return (
    <div className={'sf-form-layer ' + form.type} onClick={e => e.target === e.currentTarget && close()}>
      <div className="sf-form-modal" role="dialog" aria-modal="true" aria-label={form.title}>
        <button className="sf-form-x" onClick={() => close()} aria-label="Cerrar">×</button>
        <FormBody form={form} variant="modal" onClose={() => close(true)} />
      </div>
    </div>
  );
}

// Página propia del formulario: para enviar por WhatsApp («completa tus datos»).
export function FormPage({ id }) {
  const { state, mutate } = useStore();
  const form = (state.forms || []).find(f => f.id === id && f.active);
  const once = useRef(false);
  useEffect(() => { if (form && !once.current) { once.current = true; mutate(st => { const x = st.forms.find(y => y.id === id); if (x) { x.stats ||= {}; x.stats.views = (x.stats.views || 0) + 1; } }); } }, [form?.id]);
  if (!form) return <div className="center" style={{ padding: '100px 0' }}><h1 className="sf-h2">Este formulario ya no está disponible</h1><a className="sf-btn" href="#/tienda">Ir a la tienda</a></div>;
  return <div className="sf-form-page"><FormBody form={form} variant="page" /></div>;
}
