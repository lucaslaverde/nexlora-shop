// Buscador de arriba (Ctrl+K): productos, pedidos, clientes, páginas y módulos. Sin tildes, por SKU, teléfono o nombre del comprador.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useStore } from '../store.jsx';

const fold = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const digits = x => String(x || '').replace(/\D/g, '');
const TOP = 5;

export function findAll(state, q, modules) {
  const words = fold(q).replace('#', ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (...f) => { const t = fold(f.filter(Boolean).join(' ')); return words.every(w => t.includes(w)); };
  const num = digits(q); const phone = num.length >= 5 && /^[\d\s+()#-]+$/.test(q.trim()) ? num : '';
  const tel = p => phone && digits(p).includes(phone);
  const starts = t => (fold(t).startsWith(words[0]) ? 0 : 1);
  const pick = (list, map) => list.map(map).sort((a, b) => a.o - b.o).slice(0, TOP);
  const person = o => o.customer?.name || (state.customers || []).find(c => c.id === o.customerId)?.name;
  return [
    ...pick((state.orders || []).filter(o => (num && String(o.number).includes(num)) || has(person(o), o.customer?.email) || tel(o.customer?.phone)), o => ({ k: 'Pedido', label: '#' + o.number, sub: person(o), to: '#/pedidos/' + o.id, o: String(o.number) === num ? 0 : 1 })),
    ...pick((state.products || []).filter(p => has(p.title, p.sku, p.vendor, ...(p.variants || []).map(v => v.sku))), p => ({ k: 'Producto', label: p.title, sub: p.sku, to: '#/productos/' + p.id, o: starts(p.title) })),
    ...pick((state.customers || []).filter(c => has(c.name, c.email) || tel(c.phone)), c => ({ k: 'Cliente', label: c.name, sub: c.phone || c.email, to: '#/clientes/' + c.id, o: starts(c.name) })),
    ...pick((state.pages || []).filter(p => has(p.title)), p => ({ k: 'Página', label: p.title, to: '#/editor/' + p.id, o: starts(p.title) })),
    ...(modules?.(q) || []).slice(0, 4).flatMap(m => (m.subs?.length && !fold(m.label).includes(fold(q)) ? m.subs.slice(0, 2).map(([to, l]) => ({ k: 'Ir a', label: l, sub: m.label, to: '#' + to })) : [{ k: 'Ir a', label: m.label, to: '#' + m.to }])),
  ];
}

export default function GlobalSearch({ modules, open, close }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const [show, setShow] = useState(false);
  const box = useRef(null), inp = useRef(null);
  const res = useMemo(() => (show || open ? findAll(state, q, modules) : []), [q, show, open, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const end = () => { setQ(''); setShow(false); close(); inp.current?.blur(); };
  useEffect(() => setAt(0), [q]);
  useEffect(() => { if (open) inp.current?.focus(); }, [open]);
  useEffect(() => {
    const key = e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); inp.current?.focus(); inp.current?.select(); } };
    const out = e => { if (!box.current?.contains(e.target)) { setShow(false); close(); } };
    addEventListener('keydown', key); document.addEventListener('mousedown', out);
    return () => { removeEventListener('keydown', key); document.removeEventListener('mousedown', out); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const keys = e => {
    if (e.key === 'Escape') return end();
    if (!res.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length); }
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('nx-find-' + at)?.click(); }
  };
  const list = (show || open) && q.trim();
  return (
    <div className={'search' + (open ? ' m-open' : '')} ref={box}>
      <Search size={16} />
      <input ref={inp} value={q} onChange={e => { setQ(e.target.value); setShow(true); }} onFocus={() => setShow(true)} onKeyDown={keys} placeholder="Buscar pedidos, productos, clientes…"
        role="combobox" aria-label="Buscar en el panel" aria-expanded={!!list} aria-controls="nx-find" aria-activedescendant={list && res.length ? 'nx-find-' + at : undefined} autoComplete="off" />
      {!q && <kbd>Ctrl K</kbd>}
      {open && <button className="icon-btn" title="Cerrar el buscador" onClick={end}><X size={18} /></button>}
      {list && <div className="search-res" id="nx-find" role="listbox" aria-label="Resultados">
        {res.map((r, i) => <a key={r.to + i} id={'nx-find-' + i} role="option" aria-selected={i === at} className={i === at ? 'hi' : ''} href={r.to} onClick={end} onMouseMove={() => at !== i && setAt(i)}><em>{r.k}</em><span>{r.label}{r.sub && <small>{r.sub}</small>}</span></a>)}
        {!res.length && <p className="muted sm">Nada con «{q.trim()}».</p>}
      </div>}
    </div>
  );
}
