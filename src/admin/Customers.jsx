import React, { useState } from 'react';
import { Users, MessageCircle, X, Download, Plus, Upload, Pencil, Tag, Trash2 } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { EVENT_LABELS, addTag } from '../crm/engine.js';
import { Card, Badge, PageHead, Tabs, Empty, Btn, statusTone } from '../ui.jsx';
import IndexFilters, { opt, daysAgo } from './IndexFilters.jsx';
import Segments from './Segments.jsx';
import { CustomerForm, ImportCustomers } from './CustomerTools.jsx';

const evText = e => {
  const d = e.data || {};
  const bits = { pedido_creado: `#${d.pedido} · ${d.canal || ''}`, pedido_pagado: `#${d.pedido}`, juego_jugado: `${d.juego}: ${d.premio}${d.respuesta ? ` · respondió «${d.respuesta}»` : ''}`, premio_entregado: `${d.premio} · código ${d.codigo}`, chat_recibido: `${d.canal}: «${(d.texto || '').slice(0, 60)}»`, whatsapp_enviado: `${d.plantilla} (${d.flujo})`, email_enviado: `${d.asunto} (${d.flujo})`, etiqueta: d.etiqueta, etapa: `${d.pipeline} → ${d.etapa}`, tarea_creada: d.tarea, tarea_completada: d.tarea, lead_creado: d.fuente, checkout_iniciado: d.productos, carrito_abandonado: d.producto, pedido_contraentrega: `#${d.pedido}` };
  return bits[e.type] || '';
};

export default function Customers({ id, sub }) {
  const { state, mutate } = useStore();
  const [sel, setSel] = useState([]);
  const [imp, setImp] = useState(false);
  const tab = id === 'segmentos' ? 'segmentos' : 'clientes';
  const setTab = t => { location.hash = t === 'segmentos' ? '#/clientes/segmentos' : '#/clientes'; };
  const stats = c => { const os = state.orders.filter(o => o.customerId === c.id); const paid = os.filter(o => o.payment === 'pagado'); const last = os.map(o => o.createdAt).sort().pop(); return { n: os.length, spent: paid.reduce((s, o) => s + o.total, 0), os, last }; };
  if (id === 'segmentos') return <Segments />;
  if (id === 'nuevo') return <CustomerForm />;
  if (id && sub === 'editar') return <CustomerForm id={id} />;
  if (id) return <ContactDetail id={id} stats={stats} />;
  const S = state.settings;
  const st = Object.fromEntries(state.customers.map(c => [c.id, stats(c)]));
  const buyers = state.customers.filter(c => st[c.id].n);
  const spentAll = buyers.reduce((a, c) => a + st[c.id].spent, 0);
  const spends = buyers.map(c => st[c.id].spent).sort((a, b) => a - b);
  const t1 = spends[Math.floor(spends.length / 2)] || 0, t2 = spends[Math.floor(spends.length * 0.8)] || 0;
  const life = c => { const s = st[c.id]; if (!s.n) return 'lead'; if (s.n > 1 && daysAgo(s.last) <= 60) return 'fiel'; if (daysAgo(s.last) > 60) return 'dormido'; return 'nuevo'; };
  const LIFE = { lead: ['Lead sin compra', 'gray'], nuevo: ['Comprador nuevo', 'blue'], fiel: ['Recurrente', 'green'], dormido: ['Dormido (+60 días)', 'orange'] };
  const filters = [
    { key: 'life', label: 'Etapa', options: () => Object.entries(LIFE).map(([v, [l]]) => ({ value: v, label: l })), test: (c, v) => v.includes(life(c)) },
    { key: 'orders', label: 'Pedidos', single: true, options: () => [{ value: '0', label: 'Ninguno' }, { value: '1', label: 'Uno' }, { value: '2', label: 'Dos o más' }], test: (c, v) => v.includes(String(Math.min(st[c.id].n, 2))) },
    { key: 'spent', label: 'Total gastado', single: true, options: () => [{ value: 'a', label: `Hasta ${money(t1, S)}` }, { value: 'b', label: `${money(t1, S)} – ${money(t2, S)}` }, { value: 'c', label: `Más de ${money(t2, S)} (top 20 %)` }], test: (c, v) => st[c.id].n > 0 && v.includes(st[c.id].spent <= t1 ? 'a' : st[c.id].spent <= t2 ? 'b' : 'c') },
    { key: 'last', label: 'Última compra', single: true, options: () => [{ value: '30', label: 'Últimos 30 días' }, { value: '90', label: 'Últimos 90 días' }, { value: 'old', label: 'Hace más de 90 días' }], test: (c, v) => { const l = st[c.id].last; if (!l) return false; const d = daysAgo(l); return v.includes(d <= 30 ? '30' : d <= 90 ? '90' : 'old') || (v.includes('90') && d <= 90); } },
    { key: 'product', label: 'Compró el producto', options: () => state.products.map(p => ({ value: p.id, label: p.title })), test: (c, v) => st[c.id].os.some(o => o.items.some(i => v.includes(i.productId))) },
    { key: 'city', label: 'Ciudad', options: opt(() => state.customers.map(c => c.city)), test: (c, v) => v.includes(c.city) },
    { key: 'source', label: 'Origen', options: opt(() => state.customers.map(c => c.source)), test: (c, v) => v.includes(c.source) },
    { key: 'tags', label: 'Etiquetas', options: opt(() => state.customers.flatMap(c => c.tags)), test: (c, v) => v.some(t => c.tags.includes(t)) },
    { key: 'mkt', label: 'Marketing', single: true, options: () => [{ value: 'si', label: 'Acepta marketing' }, { value: 'no', label: 'No acepta' }], test: (c, v) => v.includes(c.marketing ? 'si' : 'no') },
    { key: 'contact', label: 'Tiene', options: () => [{ value: 'phone', label: 'Celular / WhatsApp' }, { value: 'email', label: 'Correo' }], test: (c, v) => v.every(k => c[k]) },
  ];
  const sorts = [
    { key: 'created', label: 'Fecha de alta', get: c => c.createdAt || '', asc: 'Más antiguos', desc: 'Más recientes' },
    { key: 'last', label: 'Última compra', get: c => st[c.id].last || '', asc: 'Más antigua', desc: 'Más reciente' },
    { key: 'spent', label: 'Total gastado', get: c => st[c.id].spent, asc: 'Menor a mayor', desc: 'Mayor a menor' },
    { key: 'orders', label: 'Pedidos', get: c => st[c.id].n, asc: 'Menos', desc: 'Más' },
    { key: 'name', label: 'Nombre', get: c => c.name, asc: 'A-Z', desc: 'Z-A', dir: 'asc' },
  ];
  const views = [
    { id: 'compradores', label: 'Compradores', applied: { orders: ['1', '2'] } },
    { id: 'recurrentes', label: 'Recurrentes', applied: { life: ['fiel'] } },
    { id: 'dormidos', label: 'Para reactivar', applied: { life: ['dormido'] } },
    { id: 'leads', label: 'Leads', applied: { life: ['lead'] } },
    { id: 'vip', label: 'VIP', applied: { spent: ['c'] }, sort: { key: 'spent', dir: 'desc' } },
  ];
  const exportCsv = (only) => {
    const rows = [['nombre', 'correo', 'celular', 'ciudad', 'origen', 'etiquetas', 'pedidos', 'pagado', 'ultima_compra', 'acepta_marketing'], ...state.customers.filter(c => !only || only.includes(c.id)).map(c => [c.name, c.email, c.phone, c.city, c.source, c.tags.join(' '), st[c.id].n, st[c.id].spent, (st[c.id].last || '').slice(0, 10), c.marketing ? 'si' : 'no'])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'clientes.csv'; a.click();
  };
  const bulkTag = (add) => {
    const t = (prompt(add ? 'Etiqueta para agregar a los seleccionados' : 'Etiqueta para quitar de los seleccionados') || '').trim().toLowerCase().replace(/\s+/g, '-');
    if (!t) return;
    mutate(s => s.customers.forEach(c => { if (!sel.includes(c.id)) return; if (add) { if (!c.tags.includes(t)) addTag(s, c.id, t); } else c.tags = c.tags.filter(x => x !== t); }));
  };
  const bulkMkt = on => mutate(s => s.customers.forEach(c => { if (sel.includes(c.id)) c.marketing = on; }));
  const deletable = sel.filter(x => !st[x]?.n);
  const bulkDelete = () => {
    if (!deletable.length) return alert('Los seleccionados tienen pedidos: no se pueden borrar (su historial se perdería).');
    if (!confirm(`¿Borrar ${deletable.length} contacto${deletable.length === 1 ? '' : 's'} sin pedidos?${deletable.length < sel.length ? ` Los ${sel.length - deletable.length} con pedidos se quedan.` : ''}`)) return;
    mutate(s => { s.customers = s.customers.filter(c => !deletable.includes(c.id)); });
    setSel([]);
  };
  const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="page">
      <PageHead title="Clientes y contactos" subtitle={`${state.customers.length} contactos · ${buyers.length} con compras`} actions={<><Btn icon={Upload} onClick={() => setImp(true)}>Importar</Btn><Btn icon={Download} onClick={() => exportCsv()}>Exportar</Btn><a className="btn primary" href="#/clientes/nuevo"><Plus size={16} />Agregar cliente</a></>} />
      {imp && <ImportCustomers onClose={() => setImp(false)} />}
      <Tabs className="subnav-tabs" value={tab} onChange={setTab} tabs={[{ id: 'clientes', label: 'Contactos' }, { id: 'segmentos', label: 'Segmentos' }]} />
      {tab === 'clientes' ? (
        <>
          <div className="stat-strip">
            <div><span>Contactos</span><b>{state.customers.length}</b></div>
            <div><span>Compradores</span><b>{buyers.length}</b><small>{state.customers.length ? Math.round(buyers.length / state.customers.length * 100) : 0} % convierte</small></div>
            <div><span>Recurrentes</span><b>{state.customers.filter(c => st[c.id].n > 1).length}</b></div>
            <div><span>Valor por cliente</span><b>{money(buyers.length ? spentAll / buyers.length : 0, S)}</b></div>
            <div><span>Aceptan marketing</span><b>{state.customers.filter(c => c.marketing).length}</b></div>
          </div>
          <Card pad={false} className="ix-card">
            <IndexFilters entity="clientes" items={state.customers} filters={filters} sorts={sorts} views={views} placeholder="Buscar por nombre, correo, celular, ciudad o etiqueta"
              search={c => [c.name, c.email, c.phone, c.city, c.handle, c.source, c.tags.join(' ')].join(' ')}>
              {list => list.length ? (<>
                {sel.length > 0 && <div className="bulk bulk2">
                  <b>{sel.length} seleccionado{sel.length === 1 ? '' : 's'}</b>
                  <Btn icon={Tag} onClick={() => bulkTag(true)}>Agregar etiqueta</Btn>
                  <Btn onClick={() => bulkTag(false)}>Quitar etiqueta</Btn>
                  <Btn onClick={() => bulkMkt(true)}>Acepta marketing</Btn>
                  <Btn onClick={() => bulkMkt(false)}>No acepta</Btn>
                  <Btn icon={Download} onClick={() => exportCsv(sel)}>Exportar</Btn>
                  <Btn icon={Trash2} onClick={bulkDelete}>Borrar sin pedidos</Btn>
                  <Btn onClick={() => setSel([])}>Quitar selección</Btn>
                </div>}
                <div className="table-wrap"><table className="table ix-table">
                  <thead><tr><th style={{ width: 32 }}><input type="checkbox" aria-label="Seleccionar todos" checked={sel.length > 0 && list.every(c => sel.includes(c.id))} onChange={e => setSel(e.target.checked ? list.map(c => c.id) : [])} /></th><th>Contacto</th><th>Etapa</th><th>Ciudad</th><th>Etiquetas</th><th>Pedidos</th><th>Última compra</th><th className="r">Pagado</th></tr></thead>
                  <tbody>{list.map(c => { const s = st[c.id]; const L = LIFE[life(c)]; return (
                    <tr key={c.id} className={sel.includes(c.id) ? 'sel' : ''} onClick={() => (location.hash = '#/clientes/' + c.id)}>
                      <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={'Seleccionar ' + c.name} checked={sel.includes(c.id)} onChange={e => setSel(e.target.checked ? [...sel, c.id] : sel.filter(x => x !== c.id))} /></td>
                      <td><div className="prod"><span className="avatar">{ini(c.name)}</span><div><b>{c.name}</b><div className="muted sm">{c.phone || c.email || c.handle}</div></div></div></td>
                      <td><Badge tone={L[1]}>{L[0]}</Badge></td>
                      <td className="muted">{c.city || '—'}</td>
                      <td>{c.tags.slice(0, 2).map(t => <Badge key={t}>{t}</Badge>)}{c.tags.length > 2 && <span className="muted sm"> +{c.tags.length - 2}</span>}</td>
                      <td>{s.n || <span className="muted">—</span>}</td>
                      <td className="muted sm">{s.last ? fmtDate(s.last) : '—'}</td>
                      <td className="r"><b>{money(s.spent, S)}</b></td>
                    </tr>
                  ); })}</tbody>
                </table></div>
              </>) : <Empty title="Ningún contacto con esos filtros" />}
            </IndexFilters>
          </Card>
        </>
      ) : (
        <div className="stack">
          <Card title="Segmentos listos">
            {[['Compraron más de una vez', c => stats(c).n > 1], ['Leads sin compra', c => !stats(c).n], ['Aceptan marketing', c => c.marketing], ['Vinieron de un juego', c => c.tags.some(t => t.startsWith('juego-'))], ['Prefieren espresso', c => c.tags.includes('prefiere-espresso')], ['Escribieron desde un anuncio sin decir el producto', c => c.tags.includes('anuncio-sin-producto')]].map(([l, f]) => (
              <div key={l} className="todo"><b>{state.customers.filter(f).length}</b>{l}</div>
            ))}
          </Card>
          <Card><div className="soon"><div className="soon-ic"><Users size={20} /></div><div><b>Úsalos en un flujo</b><p className="muted">En Automatizaciones, el paso «Agregar etiqueta» y los disparadores ya segmentan solos.</p></div></div></Card>
        </div>
      )}
    </div>
  );
}

function ContactDetail({ id, stats }) {
  const { state, mutate } = useStore();
  const [tag, setTag] = useState('');
  const c = state.customers.find(x => x.id === id);
  if (!c) return <div className="page"><Empty title="Contacto no encontrado" /></div>;
  const S = state.settings;
  const st = stats(c);
  const events = (state.events || []).filter(e => e.contactId === id).slice(0, 40);
  const deals = (state.deals || []).filter(d => d.contactId === id);
  const codes = state.discounts.filter(d => d.contactId === id);
  const convs = (state.conversations || []).filter(x => x.contactId === id);
  return (
    <div className="page">
      <PageHead back="#/clientes" title={c.name} subtitle={`${c.source || 'Contacto'} · desde ${c.createdAt ? fmtDate(c.createdAt) : '—'}`} actions={<>{convs[0] && <a className="btn" href={'#/conversaciones/' + convs[0].id}><MessageCircle size={16} />Ver chat</a>}<a className="btn" href={'#/pedidos/nuevo?cliente=' + c.id}><Plus size={16} />Crear pedido</a><a className="btn primary" href={'#/clientes/' + c.id + '/editar'}><Pencil size={16} />Editar</a></>} />
      <div className="kpis"><div className="kpi"><span>Pedidos</span><b>{st.n}</b></div><div className="kpi"><span>Total pagado</span><b>{money(st.spent, S)}</b></div><div className="kpi"><span>Ticket promedio</span><b>{money(st.n ? st.spent / st.n : 0, S)}</b></div><div className="kpi"><span>Actividad</span><b>{events.length}</b><small>eventos</small></div></div>
      <div className="grid-main">
        <div className="stack">
          <Card title="Línea de tiempo">
            {events.length ? <div className="timeline">{events.map(e => <div key={e.id} className="tl-item"><i /><div><b>{EVENT_LABELS[e.type] || e.type}</b> <span className="muted sm">{evText(e)}</span><div className="muted sm">{fmtDate(e.at)}</div></div></div>)}</div> : <p className="muted">Sin actividad registrada todavía.</p>}
          </Card>
          <Card title="Pedidos" pad={false}>{st.os.length ? <table className="table"><tbody>{st.os.map(o => <tr key={o.id} onClick={() => (location.hash = '#/pedidos/' + o.id)}><td><b>#{o.number}</b></td><td className="muted">{fmtDate(o.createdAt)}</td><td><Badge tone={statusTone(o.payment)}>{o.payment}</Badge></td><td className="r">{money(o.total, S)}</td></tr>)}</tbody></table> : <p className="muted pad">Todavía no compra.</p>}</Card>
        </div>
        <div className="stack">
          <Card title="Contacto"><p className="muted" style={{ margin: 0 }}>{c.email}<br />{c.phone}<br />{c.handle}<br />{c.city}</p><p>{c.marketing ? <Badge tone="green">Acepta marketing</Badge> : <Badge>No acepta marketing</Badge>}{c.whatsappOk && <> <Badge tone="green">WhatsApp ok</Badge></>}</p>{c.birthday && <p className="sm">Cumpleaños: {c.birthday.slice(5)}</p>}</Card>
          {(c.addresses || []).length > 0 && <Card title="Direcciones">{c.addresses.map((a, i) => <p key={i} className="sm" style={{ margin: '0 0 8px' }}>{a.label && <b>{a.label}: </b>}{[a.address, a.city, a.department].filter(Boolean).join(', ')}{i === 0 && <> <Badge tone="blue">Principal</Badge></>}</p>)}</Card>}
          {c.note && <Card title="Nota"><p className="sm" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{c.note}</p></Card>}
          <Card title="Etiquetas">
            <div className="row">{c.tags.map(t => <span key={t} className="tag-x">{t}<button aria-label={`Quitar ${t}`} onClick={() => mutate(s => { const x = s.customers.find(y => y.id === id); x.tags = x.tags.filter(z => z !== t); })}><X size={12} /></button></span>)}</div>
            <div className="row" style={{ marginTop: 8, flexWrap: 'nowrap' }}><input className="input" value={tag} onChange={e => setTag(e.target.value)} placeholder="Nueva etiqueta" onKeyDown={e => { if (e.key === 'Enter' && tag.trim()) { mutate(s => addTag(s, id, tag.trim().toLowerCase().replace(/\s+/g, '-'))); setTag(''); } }} /></div>
          </Card>
          <Card title="Oportunidades">{deals.length ? deals.map(d => { const p = state.pipelines.find(x => x.id === d.pipelineId); return <div key={d.id} className="todo"><div><b>{p?.name}</b><div className="sm">{p?.stages.find(s => s.id === d.stageId)?.name} · {d.title}</div></div></div>; }) : <p className="muted">Ninguna.</p>}</Card>
          <Card title="Códigos personales">{codes.length ? codes.map(d => <div key={d.id} className="row between"><b className="mono">{d.code}</b><span className="muted sm">{d.type === 'porcentaje' ? d.value + ' %' : d.type === 'envio' ? 'envío gratis' : money(d.value, S)} · {d.uses ? 'usado' : 'sin usar'}</span></div>) : <p className="muted">Ninguno.</p>}</Card>
        </div>
      </div>
    </div>
  );
}
