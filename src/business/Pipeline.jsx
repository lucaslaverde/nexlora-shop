// Ventas: el embudo en tablero. Se arrastra en el computador; en el celular, «Mover a».
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, KanbanSquare, Trash2, Pencil, Search, Download, MessageCircle } from 'lucide-react';
import * as D from './data.js';
import { useBiz, Avatar, Empty, Err, Sheet, toast, CHANNEL } from './ui.jsx';
import { DealForm } from './Contacts.jsx';

export default function Pipeline() {
  const { ready, deals: raw, setDeals, stages, contacts, rank, team, me, threads, links, shop } = useBiz();
  const [form, setForm] = useState(null); const [drag, setDrag] = useState(null); const [over, setOver] = useState(''); const [err, setErr] = useState('');
  const [mine, setMine] = useState(false); const [qtext, setQ] = useState(''); const [cur, setCur] = useState('');
  const [lost, setLost] = useState(null);
  // Si alguien quitó una etapa, sus oportunidades se ven en la primera (antes desaparecían del tablero).
  const deals = useMemo(() => raw.map(d => stages.some(s => s.id === d.stage) ? d : { ...d, stage: stages[0]?.id }), [raw, stages]);
  const byId = useMemo(() => Object.fromEntries(contacts.map(c => [c.id, c])), [contacts]);
  const shown = deals.filter(d => (!mine || d.owner === me.id) && (!qtext.trim() || D.norm(`${d.title} ${byId[d.contact_id]?.name || ''}`).includes(D.norm(qtext.trim()))));
  // Para escribirle al cliente: su chat más reciente en la bandeja o, si no hay, su WhatsApp.
  const chatOf = useMemo(() => { const m = {}; [...threads].sort((a, b) => a.last_at > b.last_at ? 1 : -1).forEach(t => { if (links[t.id]) m[links[t.id]] = t; }); return m; }, [threads, links]);
  const exportCsv = () => D.downloadCsv(`ventas-${shop.slug}.csv`, [['Oportunidad', 'Contacto', 'Etapa', 'Valor', 'Responsable', 'Cierre esperado', 'Ganada', 'Creada', 'Último cambio'],
    ...shown.map(d => [d.title, byId[d.contact_id]?.name, stages.find(s => s.id === d.stage)?.name || d.stage, Math.round(d.value), team.find(m => m.user_id === d.owner)?.name, d.close_on, d.won_at?.slice(0, 10), d.created_at?.slice(0, 10), d.updated_at?.slice(0, 10)])]);
  const open = shown.filter(d => !stages.find(s => s.id === d.stage)?.won && !stages.find(s => s.id === d.stage)?.lost);
  const totalOpen = open.reduce((n, d) => n + Number(d.value || 0), 0);
  const wonMonth = shown.filter(d => d.won_at && new Date(d.won_at) >= new Date(new Date().getFullYear(), new Date().getMonth(), 1)).reduce((n, d) => n + Number(d.value || 0), 0);

  // En el celular se ve una etapa a la vez: la primera que tenga oportunidades abiertas.
  const curStage = cur || stages.find(s => !s.won && !s.lost && shown.some(d => d.stage === s.id))?.id || stages.find(s => shown.some(d => d.stage === s.id))?.id || stages[0]?.id;
  // En el celular, la etapa elegida queda a la vista dentro de la barra (solo se desplaza la barra, no la página).
  const tabsRef = useRef(null);
  useEffect(() => {
    const bar = tabsRef.current; const on = bar?.querySelector('[aria-selected="true"]');
    if (bar && on && bar.scrollWidth > bar.clientWidth) { const a = bar.getBoundingClientRect(), b = on.getBoundingClientRect(); bar.scrollBy({ left: b.left - a.left - (a.width - b.width) / 2, behavior: 'smooth' }); }
  }, [curStage]);
  const move = async (d, stage) => {
    if (d.stage === stage) return;
    const old = raw.find(x => x.id === d.id) || d; setErr('');
    setDeals(ds => ds.map(x => x.id === d.id ? { ...x, stage, pos: Date.now() / 1000 } : x));
    try { const r = await D.saveDeal(d.id, { stage, pos: Date.now() / 1000 }); setDeals(ds => ds.map(x => x.id === d.id ? r : x)); if (stages.find(s => s.id === stage)?.won) toast('¡Venta ganada! 🎉'); else if (stages.find(s => s.id === stage)?.lost && d.contact_id) setLost(d); }
    catch (e) { setDeals(ds => ds.map(x => x.id === d.id ? old : x)); setErr(e.message); }
  };
  const why = async reason => { const d = lost; setLost(null); try { await D.addContactNote({ shop_id: shop.id, contact_id: d.contact_id, body: `Venta perdida «${d.title}»: ${reason}` }); toast('Motivo guardado en la ficha'); } catch (e) { setErr(e.message); } };
  const isOpen = d => !stages.find(s => s.id === d.stage)?.won && !stages.find(s => s.id === d.stage)?.lost;
  const late = d => d.close_on && isOpen(d) && new Date(d.close_on + 'T23:59') < new Date();
  const lateN = open.filter(late).length;
  // Abiertas que nadie ha tocado en más de 7 días: hay que hacerles seguimiento.
  const idleDays = d => isOpen(d) && d.updated_at ? Math.floor((Date.now() - new Date(d.updated_at)) / 864e5) : 0;
  const remove = async d => { if (!confirm(`¿Borrar la oportunidad «${d.title}»?`)) return; try { await D.delDeal(d.id); setDeals(ds => ds.filter(x => x.id !== d.id)); } catch (e) { setErr(e.message); } };

  return (
    <div className="bz-scroll">
      <div className="bz-page wide" style={{ paddingBottom: 12 }}>
        <div className="bz-head">
          <div><h1>Ventas</h1><p>{open.length ? `${open.length} ${open.length === 1 ? 'abierta' : 'abiertas'} por ${D.money(totalOpen)}` : 'Sin oportunidades abiertas'} · ganado este mes {D.money(wonMonth)}{lateN > 0 && <span style={{ color: 'var(--bz-red)' }}> · {lateN} con cierre vencido</span>}</p></div>
          <div className="bz-head-act">
            <div className="bz-search" style={{ minWidth: 200 }}><Search size={16} /><input value={qtext} onChange={e => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar oportunidades" /></div>
            <button className={`bz-chipbtn ${mine ? 'on' : ''}`} onClick={() => setMine(!mine)} aria-pressed={mine}>Solo mías</button>
            {rank >= 3 && deals.length > 0 && <button className="bz-iconbtn" onClick={exportCsv} title="Descargar CSV" aria-label="Descargar ventas en CSV"><Download size={17} /></button>}
            {rank >= 2 && <button className="bz-btn" onClick={() => setForm({})}><Plus size={16} />Oportunidad</button>}
          </div>
        </div>
        <Err msg={err} onClose={() => setErr('')} />
      </div>
      {deals.length > 0 && <div ref={tabsRef} className="bz-chips scroll bz-stagetabs" role="tablist" aria-label="Etapas">{stages.map(s => { const n = shown.filter(d => d.stage === s.id).length; return <button key={s.id} role="tab" aria-selected={curStage === s.id} className={`bz-chipbtn ${curStage === s.id ? 'on' : ''}`} onClick={() => setCur(s.id)}>{s.name} · {n}</button>; })}</div>}
      {!ready && !deals.length ? <div className="bz-page"><p className="bz-help">Cargando ventas…</p></div> : deals.length === 0 ? <div className="bz-page"><div className="bz-card"><Empty icon={KanbanSquare} title="Tu embudo está vacío" action={rank >= 2 && <button className="bz-btn" onClick={() => setForm({})}><Plus size={16} />Crear la primera</button>}>
        Anota cada venta grande que estás persiguiendo (un pedido mayorista, una cotización) y muévela por etapas hasta ganarla.</Empty></div></div>
        : shown.length === 0 ? <div className="bz-page"><div className="bz-card"><Empty icon={Search} title="Nada coincide" action={<button className="bz-btn ghost" onClick={() => { setQ(''); setMine(false); }}>Quitar filtros</button>}>
          {qtext.trim() ? `Ninguna oportunidad tiene «${qtext.trim()}».` : 'No tienes oportunidades a tu nombre.'}</Empty></div></div>
        : <div className="bz-board" role="list">
          {stages.map(s => {
            const items = shown.filter(d => d.stage === s.id).sort((a, b) => b.pos - a.pos);
            const sum = items.reduce((n, d) => n + Number(d.value || 0), 0);
            return (
              <section key={s.id} className={`bz-col ${over === s.id ? 'drop' : ''} ${curStage === s.id ? 'cur' : ''}`} role="listitem" aria-label={s.name}
                onDragOver={e => { if (drag && rank >= 2) { e.preventDefault(); setOver(s.id); } }} onDragLeave={() => setOver('')}
                onDrop={e => { e.preventDefault(); setOver(''); const d = deals.find(x => x.id === drag); setDrag(null); if (d) move(d, s.id); }}>
                <div className="bz-col-h"><span>{s.name} <small>· {items.length}</small></span><small>{D.moneyShort(sum)}</small></div>
                {items.map(d => {
                  const c = byId[d.contact_id];
                  return (
                    <article key={d.id} className={`bz-deal ${drag === d.id ? 'dragging' : ''}`} draggable={rank >= 2} onDragStart={() => setDrag(d.id)} onDragEnd={() => { setDrag(null); setOver(''); }}>
                      <b>{d.title}</b>
                      {c && <a className="bz-link" href={`#/contactos/${c.id}`} style={{ fontWeight: 600, color: 'var(--bz-muted)' }}><Avatar name={c.name} size={20} />{c.name}</a>}
                      {c && (chatOf[c.id] ? <a className="bz-link bz-deal-chat" href={`#/bandeja/${chatOf[c.id].id}`}><MessageCircle size={13} />Escribirle por {CHANNEL[chatOf[c.id].channel]?.label || 'chat'}</a>
                        : c.phones?.[0] ? <a className="bz-link bz-deal-chat" href={D.waLink(c.phones[0])} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} />Escribirle por WhatsApp</a> : null)}
                      <div className="bz-deal-f"><strong>{D.money(d.value)}</strong>
                        <span style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                          {rank >= 2 && <select value={d.stage} onChange={e => move(d, e.target.value)} aria-label="Mover a">{stages.map(x => <option key={x.id} value={x.id}>{x.id === d.stage ? 'Mover a…' : x.name}</option>)}</select>}
                          {rank >= 2 && <button className="bz-iconbtn" style={{ width: 28, height: 28 }} onClick={() => setForm({ deal: d })} aria-label="Editar"><Pencil size={14} /></button>}
                          {(rank >= 3 || d.created_by === me.id) && <button className="bz-iconbtn" style={{ width: 28, height: 28 }} onClick={() => remove(d)} aria-label="Borrar"><Trash2 size={14} /></button>}
                        </span></div>
                      {idleDays(d) >= 7 && <small style={{ color: 'var(--bz-amber)', fontWeight: 600 }}>Sin moverse hace {idleDays(d)} días</small>}
                      {(d.close_on || d.owner) && <small style={late(d) ? { color: 'var(--bz-red)', fontWeight: 600 } : undefined}>{d.close_on ? `${late(d) ? 'Cierre vencido' : 'Cierre'} ${new Date(d.close_on + 'T12:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}` : ''}{d.close_on && d.owner ? ' · ' : ''}{team.find(m => m.user_id === d.owner)?.name || ''}</small>}
                    </article>
                  );
                })}
                {items.length === 0 && <p className="bz-help" style={{ textAlign: 'center', padding: '14px 0' }}>{drag ? 'Suelta aquí' : 'Sin oportunidades'}</p>}
              </section>
            );
          })}
        </div>}
      {lost && <Sheet title="¿Por qué se perdió?" onClose={() => setLost(null)} footer={<button className="bz-btn ghost" onClick={() => setLost(null)}>Omitir</button>}>
        <p className="bz-help" style={{ marginBottom: 12 }}>Queda como nota en la ficha del cliente, para saber qué mejorar o cuándo volver a escribirle.</p>
        <div className="bz-chips">{['Precio', 'No volvió a responder', 'Compró en otro lado', 'No teníamos el producto', 'Lo dejó para después'].map(r => <button key={r} className="bz-chipbtn" onClick={() => why(r)}>{r}</button>)}</div>
      </Sheet>}
      {form && <DealForm deal={form.deal} onClose={() => setForm(null)} onDone={d => { setDeals(ds => [...ds.filter(x => x.id !== d.id), d]); setForm(null); toast('Guardado'); }} />}
    </div>
  );
}
