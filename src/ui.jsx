import React, { useState, useRef, useEffect } from 'react';
import { Sparkles } from 'lucide-react';

export const Card = ({ title, actions, children, pad = true, className = '' }) => (
  <div className={'card ' + className}>
    {(title || actions) && <div className="card-h"><h3>{title}</h3><div className="row">{actions}</div></div>}
    <div className={pad ? 'card-b' : ''}>{children}</div>
  </div>
);

export const Badge = ({ tone = 'gray', children }) => <span className={'badge ' + tone}>{children}</span>;

export const Btn = ({ variant = 'default', icon: Icon, children, ...p }) => (
  <button className={'btn ' + variant} {...p}>{Icon && <Icon size={16} />}{children}</button>
);

export const LinkBtn = ({ variant = 'default', icon: Icon, children, ...p }) => (
  <a className={'btn ' + variant} {...p}>{Icon && <Icon size={16} />}{children}</a>
);

export const Field = ({ label, hint, children }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
);

// Si no se pasa `label`, el interruptor toma el texto que tiene al lado (para lectores de pantalla).
const nameToggle = el => {
  if (!el || el.getAttribute('aria-label')) return;
  const box = el.closest('.row, .field, td, tr, .card-h') || el.parentElement;
  const t = (box?.querySelector('b, h3, h4, strong, span:not(:empty), p')?.textContent || box?.textContent || el.closest('.card')?.querySelector('h3')?.textContent || '').trim().slice(0, 80);
  el.setAttribute('aria-label', t || 'Activar o desactivar');
};
export const Toggle = ({ checked, onChange, disabled, label }) => (
  <button type="button" className={'toggle' + (checked ? ' on' : '')} disabled={disabled} onClick={() => onChange(!checked)} role="switch" aria-checked={!!checked} aria-label={label} ref={nameToggle}><i /></button>
);

export const PageHead = ({ title, subtitle, actions, back }) => (
  <div className="page-head">
    <div>{back && <a href={back} className="back">← Volver</a>}<h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>
    <div className="row">{actions}</div>
  </div>
);

export const Tabs = ({ tabs, value, onChange, className = '' }) => (
  <div className={'tabs ' + className}>{tabs.map(t => <button key={t.id} className={value === t.id ? 'on' : ''} onClick={() => onChange(t.id)}>{t.label}{t.count != null && <em>{t.count}</em>}</button>)}</div>
);

export const Empty = ({ icon: Icon = Sparkles, title, text, action }) => (
  <div className="empty"><div className="empty-ic"><Icon size={26} /></div><h3>{title}</h3><p className="muted">{text}</p>{action}</div>
);

// Tarjeta para funciones que ya tienen su lugar pero se conectan más adelante.
export const Soon = ({ icon: Icon = Sparkles, title, text, tag = 'Próximamente' }) => (
  <div className="soon"><div className="soon-ic"><Icon size={20} /></div><div><b>{title}</b><p className="muted">{text}</p></div><Badge tone="purple">{tag}</Badge></div>
);

export const statusTone = s => ({ pagado: 'green', pendiente: 'yellow', reembolsado: 'gray', 'reembolso parcial': 'yellow', cancelado: 'red', entregado: 'green', enviado: 'green', preparado: 'blue', 'sin preparar': 'yellow', activo: 'green', borrador: 'gray', archivado: 'gray' }[s] || 'gray');

// ---------- Selectores como en Shopify ----------
// Escribes para buscar entre lo que ya existe; si no está, aparece «Agregar "…"».
const fold = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const asOpts = options => (options || []).filter(o => o != null && o !== '').map(o => (typeof o === 'object' ? o : { value: o, label: String(o) }));

function PickerMenu({ rows, hi, setHi, pick }) {
  if (!rows.length) return null;
  return (
    <div className="picker-menu" role="listbox" onMouseDown={e => e.preventDefault()}>
      {rows.map((r, i) => (
        <button type="button" key={(r.create ? '+' : '') + r.value} role="option" aria-selected={i === hi} className={(i === hi ? 'hi ' : '') + (r.create ? 'create' : '')} onMouseEnter={() => setHi(i)} onClick={() => pick(r)}>
          {r.create ? <>＋ Agregar <b>«{r.label}»</b></> : <>{r.dot && <i className="picker-dot" style={{ background: r.dot }} />}{r.label}</>}
        </button>
      ))}
    </div>
  );
}

function usePicker({ options, exclude = [], create, onPick }) {
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const [hi, setHi] = useState(0);
  const opts = asOpts(options);
  const nq = fold(q);
  const ex = new Set(exclude.map(fold));
  // Primero lo exacto, después lo que empieza igual y luego lo que lo contiene.
  const rank = o => (fold(o.label) === nq ? 0 : fold(o.label).startsWith(nq) ? 1 : 2);
  const list = opts.filter(o => !ex.has(fold(o.value)) && (!nq || fold(o.label).includes(nq))).sort((a, b) => (nq ? rank(a) - rank(b) : 0)).slice(0, 40);
  const exists = opts.some(o => fold(o.label) === nq) || ex.has(nq);
  const rows = [...(create && q.trim() && !exists ? [{ create: true, value: q.trim(), label: q.trim() }] : []), ...list];
  const pick = r => { onPick(r); setQ(''); setHi(0); };
  const keys = (e, onBackspace) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi(h => Math.min(rows.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)); }
    else if ((e.key === 'Enter' || (e.key === ',' && create)) && open && rows[hi]) { e.preventDefault(); pick(rows[hi]); }
    else if (e.key === 'Enter') e.preventDefault();
    else if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'Backspace' && !q && onBackspace) onBackspace();
  };
  return { q, setQ: v => { setQ(v); setOpen(true); setHi(0); }, open, setOpen, hi, setHi, rows, pick, keys };
}

// Varios valores (etiquetas, colores, enlaces…). value = arreglo.
export function TagPicker({ value = [], options = [], onChange, placeholder = 'Buscar o agregar', create = true, ariaLabel }) {
  const v = (value || []).filter(x => x !== '' && x != null);
  const labelOf = x => asOpts(options).find(o => o.value === x)?.label ?? x;
  const P = usePicker({ options, exclude: v, create, onPick: r => onChange([...v, r.value]) });
  // Lo que quedó escrito sin pulsar Enter también se guarda al salir del campo (si no, se perdería).
  const commit = () => {
    const t = P.q.trim(); if (!t) return;
    const hit = asOpts(options).find(o => fold(o.label) === fold(t));
    if (hit || create) { if (!v.some(x => fold(x) === fold(hit ? hit.value : t))) onChange([...v, hit ? hit.value : t]); }
    P.setQ(''); P.setOpen(false);
  };
  return (
    <div className={'picker tags' + (P.open ? ' open' : '')} onClick={e => e.currentTarget.querySelector('input')?.focus()}>
      {v.map(x => <span key={x} className="picker-chip">{labelOf(x)}<button type="button" aria-label={'Quitar ' + labelOf(x)} onClick={e => { e.stopPropagation(); onChange(v.filter(y => y !== x)); }}>×</button></span>)}
      <input value={P.q} placeholder={v.length ? '' : placeholder} aria-label={ariaLabel || placeholder} onChange={e => P.setQ(e.target.value)} onFocus={() => P.setOpen(true)} onBlur={() => { P.setOpen(false); commit(); }} onKeyDown={e => P.keys(e, () => onChange(v.slice(0, -1)))} />
      {P.open && <PickerMenu {...P} />}
    </div>
  );
}

// Un solo valor. Con `onCreate` se puede crear algo nuevo (por ejemplo una colección) y devolver su id.
export function Combo({ value, options = [], onChange, placeholder = 'Buscar o agregar', create = true, onCreate, ariaLabel, clearable }) {
  const opts = asOpts(options);
  const cur = opts.find(o => o.value === value)?.label ?? (value || '');
  const [editing, setEditing] = useState(false);
  const ref = useRef(null);
  const P = usePicker({ options, create, onPick: r => { const nv = r.create && onCreate ? onCreate(r.value) : r.value; onChange(nv); setEditing(false); ref.current?.blur(); } });
  return (
    <div className={'picker one' + (P.open ? ' open' : '')}>
      <input ref={ref} value={editing ? P.q : cur} placeholder={editing ? (cur || placeholder) : placeholder} aria-label={ariaLabel || placeholder}
        onChange={e => P.setQ(e.target.value)} onFocus={() => { setEditing(true); P.setQ(''); }} onKeyDown={e => P.keys(e)}
        onBlur={() => { const t = P.q.trim(); const hit = t && opts.find(o => fold(o.label) === fold(t)); if (hit) onChange(hit.value); else if (t && create && !onCreate) onChange(t); setEditing(false); P.setOpen(false); }} />
      {clearable && value && !editing && <button type="button" className="picker-x" aria-label="Quitar" onClick={() => onChange('')}>×</button>}
      <span className="picker-caret" aria-hidden="true">▾</span>
      {P.open && <PickerMenu {...P} />}
    </div>
  );
}

// Avisa antes de perder cambios sin guardar: al cerrar la pestaña y al tocar un enlace del panel.
export function useUnsaved(dirty) {
  useEffect(() => {
    if (!dirty) return;
    const leave = e => { e.preventDefault(); e.returnValue = ''; };
    const link = e => {
      const a = e.target.closest?.('a[href^="#"]');
      if (!a || a.target === '_blank' || e.ctrlKey || e.metaKey || a.getAttribute('href') === location.hash) return;
      if (!confirm('Tienes cambios sin guardar. ¿Salir y perderlos?')) { e.preventDefault(); e.stopPropagation(); }
    };
    addEventListener('beforeunload', leave); document.addEventListener('click', link, true);
    return () => { removeEventListener('beforeunload', leave); document.removeEventListener('click', link, true); };
  }, [dirty]);
}
// Compara lo que hay en el formulario con lo último guardado. mark() se llama al guardar.
export function useDirty(value) {
  const now = JSON.stringify(value);
  const base = useRef(now);
  const dirty = now !== base.current;
  useUnsaved(dirty);
  return () => { base.current = now; };
}
