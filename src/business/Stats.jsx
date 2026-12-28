// Estadísticas: ventas, conversaciones, respuesta del equipo, canales, cupo de WhatsApp, publicaciones y embudo.
import React, { useEffect, useState } from 'react';
import { BarChart3, ShoppingBag, MessageCircle, Timer, Zap, Filter, CalendarDays, Target, Download, Megaphone } from 'lucide-react';
import * as D from './data.js';
import { useBiz, Bars, HBar, Note, Empty, Err, dayShort, CHANNEL } from './ui.jsx';

const PERIODS = [[7, '7 días'], [30, '30 días'], [90, '90 días']];

export default function Stats() {
  const { shop, stages, settings } = useBiz();
  const [days, setDays] = useState(30); const [s, setS] = useState(null); const [err, setErr] = useState('');
  const [ads, setAds] = useState(null); const [prev, setPrev] = useState(null);
  useEffect(() => {
    let on = true; const now = f => x => { if (on) f(x); }; // si cambias rápido de periodo, no gana la respuesta vieja
    setS(null); setAds(null); setPrev(null); setErr('');
    D.stats(shop.id, days).then(now(setS)).catch(now(e => setErr(e.message))); D.adsStats(shop.id, days).then(now(setAds));
    // El doble de días menos el periodo actual = el periodo anterior, para comparar.
    D.stats(shop.id, days * 2).then(now(d => { const o = d.sales.byDay.slice(0, Math.max(0, d.sales.byDay.length - days)); setPrev({ total: o.reduce((n, x) => n + Number(x.total), 0), orders: o.reduce((n, x) => n + Number(x.orders), 0), threads2: d.chats.newThreads }); })).catch(() => {});
    return () => { on = false; };
  }, [shop.id, days]);
  const goal = Number(settings?.goals?.ventasMes) || 0;
  const csv = () => {
    if (!s) return;
    const rows = [['Día', 'Pedidos', 'Ventas', 'Mensajes recibidos'], ...s.sales.byDay.map((d, i) => [d.day, d.orders, d.total, s.chats.inByDay[i]?.n || 0])];
    D.downloadCsv(`estadisticas-${shop.slug}-${days}d.csv`, rows);
  };
  return (
    <div className="bz-scroll"><div className="bz-page">
      <div className="bz-head">
        <div><h1>Estadísticas</h1><p>Qué está funcionando en {shop.name}.</p></div>
        <div className="bz-head-act"><div className="bz-chips">{PERIODS.map(([d, l]) => <button key={d} className={`bz-chipbtn ${days === d ? 'on' : ''}`} onClick={() => setDays(d)}>{l}</button>)}</div>
          <button className="bz-btn ghost sm" onClick={csv} disabled={!s}><Download size={14} />CSV</button></div>
      </div>
      <Err msg={err} />
      {!s ? !err && <p className="bz-help">Calculando…</p> : <Body s={s} prev={prev} ads={ads} stages={stages} goal={goal} days={days} />}
    </div></div>
  );
}

// Solo enlaces de Meta (el origen de un anuncio viene del webhook).
const metaUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)(facebook\.com|fb\.me|fb\.com|instagram\.com)$/i.test(x.hostname); } catch { return false; } };

// Cambio frente al periodo anterior; si antes no hubo nada, no hay con qué comparar.
function Delta({ now, before, days }) {
  if (!before) return null;
  const p = Math.round(((now - before) / before) * 100);
  return <span className={'bz-delta ' + (p > 0 ? 'up' : p < 0 ? 'down' : '')}>{p > 0 ? '▲' : p < 0 ? '▼' : '='} {Math.abs(p)} % frente a los {days} días anteriores</span>;
}

function Body({ s, prev, ads, stages, goal, days }) {
  const chIn = s.chats.inByChannel || {}; const chOut = s.chats.outByChannel || {};
  const chans = [...new Set([...Object.keys(chIn), ...Object.keys(chOut)])].sort((a, b) => (chIn[b] || 0) - (chIn[a] || 0));
  const maxCh = Math.max(1, ...chans.map(c => chIn[c] || 0));
  const agents = s.response.byAgent || [];
  const maxAg = Math.max(1, ...agents.map(a => a.medianMin || 0));
  const wa = s.whatsapp; const waPct = Math.min(100, Math.round((wa.usedThisMonth / wa.limit) * 100));
  const f = s.funnel; const funnel = [['Conversaciones', f.conversations], ['Contactos', f.contacts], ['Oportunidades', f.deals], ['Ganadas', f.won], ['Compraron', f.buyers]];
  const maxF = Math.max(1, ...funnel.map(x => x[1]));
  const src = Object.entries(s.sales.bySource || {}).sort((a, b) => b[1] - a[1]); const maxSrc = Math.max(1, ...src.map(x => x[1]));
  const monthSales = s.sales.byDay.filter(d => d.day >= new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)).reduce((n, d) => n + Number(d.total), 0);
  const answeredPct = s.response.turns ? Math.round((s.response.answered / s.response.turns) * 100) : null;
  return (<>
    <div className="bz-grid k4" style={{ marginBottom: 16 }}>
      <div className="bz-card bz-kpi"><small><ShoppingBag size={14} />Ventas</small><b>{D.moneyShort(s.sales.total)}</b><span>{s.sales.orders} {s.sales.orders === 1 ? 'pedido' : 'pedidos'} · {s.sales.paidOrders} {s.sales.paidOrders === 1 ? 'pagado' : 'pagados'}</span><Delta now={Number(s.sales.total)} before={prev?.total} days={days} /></div>
      <div className="bz-card bz-kpi"><small><ShoppingBag size={14} />Ticket promedio</small><b>{D.moneyShort(s.sales.avg)}</b><span>por pedido</span><Delta now={Number(s.sales.avg)} before={prev?.orders ? prev.total / prev.orders : 0} days={days} /></div>
      <div className="bz-card bz-kpi"><small><MessageCircle size={14} />Conversaciones nuevas</small><b>{s.chats.newThreads}</b><span>{s.chats.autoReplies} respuestas automáticas</span><Delta now={s.chats.newThreads} before={prev ? prev.threads2 - s.chats.newThreads : 0} days={days} /></div>
      <div className={`bz-card bz-kpi ${s.response.medianMin > 60 ? 'alert' : s.response.medianMin != null ? 'good' : ''}`}><small><Timer size={14} />Primera respuesta</small><b>{D.minutes(s.response.medianMin)}</b><span>mediana{answeredPct != null ? ` · ${answeredPct} % respondidos` : ''}</span></div>
    </div>
    {goal > 0 && <GoalCard goal={goal} monthSales={monthSales} full={days >= new Date().getDate()} />}
    <div className="bz-grid k2 stack" style={{ marginBottom: 16 }}>
      <div className="bz-card"><h3><span className="t"><ShoppingBag size={16} />Ventas por día</span></h3>
        {s.sales.orders ? <Bars data={s.sales.byDay} value={d => Number(d.total)} label={d => dayShort(d.day)} fmt={D.money} /> : <Empty title="Sin ventas en este periodo" />}</div>
      <div className="bz-card"><h3><span className="t"><MessageCircle size={16} />Mensajes recibidos por día</span></h3>
        {s.chats.inByDay.some(d => d.n) ? <Bars mint data={s.chats.inByDay} value={d => d.n} label={d => dayShort(d.day)} /> : <Empty title="Sin mensajes en este periodo" />}</div>
    </div>
    <div className="bz-grid k3 stack" style={{ marginBottom: 16 }}>
      <div className="bz-card"><h3><span className="t"><MessageCircle size={16} />Mensajes por canal</span></h3>
        {chans.length ? chans.map(c => <HBar key={c} label={<><i style={{ width: 8, height: 8, borderRadius: 4, background: CHANNEL[c]?.color, display: 'inline-block' }} />{CHANNEL[c]?.label || c}</>} value={chIn[c] || 0} max={maxCh} color={CHANNEL[c]?.color} right={`${chIn[c] || 0}`} />) : <p className="bz-help">Sin mensajes.</p>}
        {chans.length > 0 && <p className="bz-help" style={{ marginTop: 6 }}>Las barras son mensajes recibidos. Respuestas enviadas: {chans.map(c => `${CHANNEL[c]?.label || c} ${chOut[c] || 0}`).join(' · ')}</p>}</div>
      <div className="bz-card"><h3><span className="t"><Timer size={16} />Respuesta por asesor</span></h3>
        {agents.length ? agents.map(a => <HBar key={a.user} label={a.name} value={a.medianMin || 0} max={maxAg} right={D.minutes(a.medianMin)} color={a.medianMin > 60 ? 'var(--bz-red)' : a.medianMin > 15 ? '#e6a23c' : 'var(--bz-mint)'} />) : <p className="bz-help">Aún no hay respuestas del equipo en este periodo.</p>}
        {agents.length > 0 && <p className="bz-help" style={{ marginTop: 6 }}>Mediana de la primera respuesta a cada mensaje del cliente. {agents.map(a => `${a.name}: ${a.replies}`).join(' · ')} respuestas.</p>}</div>
      <div className="bz-card"><h3><span className="t"><Zap size={16} />Cupo gratis de WhatsApp</span>{wa.replyOnly && <span className="bz-chip mint">Solo responder</span>}</h3>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 8 }}><b style={{ font: "700 24px 'Space Grotesk', Inter" }}>{wa.usedThisMonth.toLocaleString('es-CO')}</b><span className="bz-help">de {wa.limit.toLocaleString('es-CO')} este mes</span></div>
        <div className={`bz-meter ${waPct >= 100 ? 'full' : waPct >= 80 ? 'warn' : ''}`}><i style={{ width: `${waPct}%` }} /></div>
        <p className="bz-help" style={{ marginTop: 8 }}>{wa.replyOnly ? (wa.capOn ? 'Nexo pausa las respuestas al llegar al tope, para que Meta no cobre.' : 'Sin tope: pasado el cupo, Meta puede cobrar.') : 'Modo normal: las plantillas y difusiones tienen costo en Meta.'}</p></div>
    </div>
    <div className="bz-grid k2 stack" style={{ marginBottom: 16 }}>
      <div className="bz-card"><h3><span className="t"><Filter size={16} />Embudo: de mensaje a venta</span></h3>
        {funnel.map(([l, v], i) => <HBar key={l} label={l} value={v} max={maxF} right={`${v}${i > 0 && funnel[0][1] ? ` · ${Math.round((v / funnel[0][1]) * 100)} %` : ''}`} color={['#8b7dff', '#7a6cfd', '#6d5efc', '#16c79a', '#0a9d78'][i]} />)}
        <p className="bz-help" style={{ marginTop: 6 }}>Ventas que vinieron de anuncios (por su enlace con utm): <b>{f.fromAds}</b>. Oportunidades ganadas: {D.money(f.wonValue)}.</p></div>
      <div className="bz-card"><h3><span className="t"><ShoppingBag size={16} />De dónde vienen las ventas</span></h3>
        {src.length ? src.map(([k, v]) => <HBar key={k} label={srcName(k)} value={v} max={maxSrc} right={`${v}`} />) : <p className="bz-help">Sin ventas en este periodo.</p>}
        <p className="bz-help" style={{ marginTop: 6 }}>Pedidos por origen: el enlace con el que llegó la persona o el canal del pedido.</p></div>
    </div>
    {ads && <div className="bz-card" style={{ marginBottom: 16 }}><h3><span className="t"><Megaphone size={16} />Chats desde anuncios</span>{ads.chats > 0 && <span className="bz-chip violet">{ads.chats} {ads.chats === 1 ? 'chat' : 'chats'} · {ads.buyers} {ads.buyers === 1 ? 'compró' : 'compraron'}</span>}</h3>
      {ads.top.length ? ads.top.map(a => <HBar key={a.headline + a.source} label={metaUrl(a.url) ? <a className="bz-link" href={a.url} target="_blank" rel="noopener noreferrer">{a.headline}</a> : a.headline} value={a.n} max={ads.top[0].n} right={`${a.n}${a.buyers ? ` · ${a.buyers} ${a.buyers === 1 ? 'compra' : 'compras'}` : ''}`} color="#f2a33a" />)
        : <p className="bz-help">Aún no llegan chats desde anuncios en este periodo. Cuando alguien te escriba desde un anuncio de clic a WhatsApp, Messenger o Instagram, aparece aquí con el nombre del anuncio y si terminó comprando.</p>}</div>}
    <div className="bz-grid k2 stack">
      <div className="bz-card"><h3><span className="t"><BarChart3 size={16} />Embudo de ventas hoy</span><a className="bz-link" href="#/ventas">Abrir</a></h3>
        {stages.map(st => { const p = s.pipeline?.[st.id]; return <HBar key={st.id} label={st.name} value={Number(p?.value || 0)} max={Math.max(1, ...Object.values(s.pipeline || {}).map(x => Number(x.value)))} right={`${p?.n || 0}`} />; })}</div>
      <div className="bz-card"><h3><span className="t"><CalendarDays size={16} />Publicaciones</span><a className="bz-link" href="#/publicar">Calendario</a></h3>
        <div className="bz-chips" style={{ marginBottom: 10 }}>{['publicada', 'programada', 'borrador', 'fallida'].map(k => <span key={k} className="bz-chip">{({ publicada: 'Publicadas', programada: 'Programadas', borrador: 'Borradores', fallida: 'No salieron' })[k]}: {s.posts.byStatus?.[k] || 0}</span>)}</div>
        {s.posts.top.length ? <div className="bz-rows">{s.posts.top.map(p => <div key={p.id} className="bz-row" style={{ padding: '8px 0', cursor: 'default' }}><span className="bz-row-b"><b>{p.body || 'Foto'}</b><small>{new Date(p.at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · {Object.values(p.results || {}).reduce((n, r) => n + (r?.likes || 0), 0)} me gusta · {Object.values(p.results || {}).reduce((n, r) => n + (r?.comments || 0), 0)} comentarios</small></span></div>)}</div>
          : <p className="bz-help">Cuando tus publicaciones salgan en redes conectadas, aquí verás su rendimiento.</p>}</div>
    </div>
  </>);
}

// Nombres legibles de los orígenes más comunes; lo demás, con mayúscula inicial.
const SRC = { instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook', fb: 'Facebook', whatsapp: 'WhatsApp', wa: 'WhatsApp', tiktok: 'TikTok', google: 'Google', web: 'Tienda web', directo: 'Directo', direct: 'Directo', email: 'Correo', correo: 'Correo', sms: 'SMS', nexsocial: 'NexSocial', messenger: 'Messenger' };
function srcName(k) { const t = String(k || '').trim(); return SRC[t.toLowerCase()] || (t ? t[0].toUpperCase() + t.slice(1) : 'Sin origen'); }

// Meta del mes: lo vendido, lo que falta y cuánto toca vender por día. Si el periodo elegido no cubre
// todo el mes (p. ej. «7 días» el día 20), no muestra una cifra incompleta.
function GoalCard({ goal, monthSales, full }) {
  const now = new Date(); const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  const missing = Math.max(0, goal - monthSales); const pct = Math.min(100, Math.round((monthSales / goal) * 100));
  return (
    <div className="bz-card" style={{ marginBottom: 16 }}>
      <h3><span className="t"><Target size={16} />Meta de ventas del mes</span>{full && <span className="bz-help">{D.money(monthSales)} de {D.money(goal)} · {pct} %</span>}</h3>
      {full ? <>
        <div className="bz-meter"><i style={{ width: `${pct}%` }} /></div>
        <p className="bz-help" style={{ marginTop: 8 }}>{missing ? `Faltan ${D.money(missing)} en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}: unos ${D.money(Math.ceil(missing / daysLeft))} por día.` : '¡Meta cumplida este mes! 🎉'}</p>
      </> : <p className="bz-help">Elige «30 días» o «90 días» arriba para ver el avance de todo el mes.</p>}
    </div>
  );
}
