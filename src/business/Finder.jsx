// Buscador global (Ctrl + K): contactos, chats, oportunidades y secciones, con el teclado.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, MessageCircle, UserPlus, KanbanSquare, ArrowRight } from 'lucide-react';
import * as D from './data.js';
import { useBiz, Avatar, CHANNEL, go } from './ui.jsx';
import { phoneOf, threadName } from '../nexo/who.js';

const norm = D.norm;

export default function Finder({ onClose, pages }) {
  const { contacts, threads, deals, stages, rank } = useBiz();
  const [q, setQ] = useState(''); const [sel, setSel] = useState(0); const list = useRef(null);
  useEffect(() => { const prev = document.activeElement; return () => prev?.focus?.({ preventScroll: true }); }, []);
  const items = useMemo(() => {
    const t = norm(q.trim()); const digits = q.replace(/\D/g, '');
    const hit = s => !t || norm(s).includes(t);
    const out = [];
    pages.filter(([, l]) => hit(l)).slice(0, t ? 4 : 10).forEach(([k, l, I]) => out.push({ sec: 'Ir a', key: 'p' + k, icon: <I size={17} />, title: l, to: `/${k}` }));
    if (t || digits.length >= 3) {
      contacts.filter(c => hit(`${c.name} ${c.emails.join(' ')} ${(c.claimed?.emails || []).join(' ')} ${c.tags.join(' ')}`) || (digits.length >= 3 && [...c.phones, ...(c.claimed?.phones || [])].some(p => p.includes(digits)))).slice(0, 6)
        .forEach(c => out.push({ sec: 'Contactos', key: 'c' + c.id, icon: <Avatar name={c.name} size={28} />, title: c.name || 'Sin nombre', sub: D.phoneOut(c.phones[0]) || c.emails[0] || CHANNEL[c.source]?.label, to: `/contactos/${c.id}` }));
      threads.filter(th => hit(`${th.name} ${th.last_preview} ${(th.tags || []).join(' ')}`) || (digits.length >= 3 && phoneOf(th).includes(digits))).slice(0, 6)
        .forEach(th => out.push({ sec: 'Chats', key: 't' + th.id, icon: <MessageCircle size={17} style={{ color: CHANNEL[th.channel]?.color }} />, title: threadName(th), sub: th.last_preview, to: `/bandeja/${th.id}` }));
      const who = Object.fromEntries(contacts.map(c => [c.id, c.name || '']));
      deals.filter(d => hit(`${d.title} ${who[d.contact_id] || ''}`)).slice(0, 4).forEach(d => out.push({ sec: 'Oportunidades', key: 'd' + d.id, icon: <KanbanSquare size={17} />, title: d.title,
        sub: [D.money(d.value), stages.find(s => s.id === d.stage)?.name, who[d.contact_id]].filter(Boolean).join(' · '), to: d.contact_id && who[d.contact_id] !== undefined ? `/contactos/${d.contact_id}` : '/ventas' }));
      if (rank >= 2 && q.trim().length >= 2) out.push({ sec: 'Crear', key: 'nuevo', icon: <UserPlus size={17} />, title: `Nuevo contacto «${q.trim()}»`, to: `/contactos?nuevo=${encodeURIComponent(q.trim().slice(0, 80))}` });
    }
    return out;
  }, [q, contacts, threads, deals, stages, pages, rank]);
  useEffect(() => setSel(0), [q]);
  useEffect(() => { list.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  const pick = it => { if (!it) return; go(it.to); onClose(); };
  const onKey = e => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(items.length - 1, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(items[sel]); }
  };
  let last = '';
  return (
    <div className="bz-finder" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bz-finder-box" role="dialog" aria-modal="true" aria-label="Buscar">
        <div><Search size={18} style={{ color: 'var(--bz-faint)' }} /><input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey} placeholder="Busca un cliente, un chat, un celular o una sección…" aria-label="Buscar" role="combobox" aria-expanded="true" aria-controls="bz-finder-list" />
          <button className="bz-iconbtn" onClick={onClose} aria-label="Cerrar"><X size={17} /></button></div>
        <div className="bz-finder-list" id="bz-finder-list" role="listbox" ref={list}>
          {items.length === 0 ? <p className="bz-help" style={{ padding: 16 }}>Nada coincide con «{q}».</p> : items.map((it, i) => {
            const head = it.sec !== last ? (last = it.sec) : null;
            return <React.Fragment key={it.key}>{head && <div className="bz-finder-sec">{head}</div>}
              <button className={`bz-row ${i === sel ? 'sel' : ''}`} role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => pick(it)}>
                {it.icon}<span className="bz-row-b"><b>{it.title}</b>{it.sub && <small>{it.sub}</small>}</span>{i === sel && <ArrowRight size={15} style={{ color: 'var(--bz-faint)' }} />}
              </button></React.Fragment>;
          })}
        </div>
      </div>
    </div>
  );
}
