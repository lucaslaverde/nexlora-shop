import React, { useState } from 'react';
import { Megaphone, Plus, Send, Target, Share2 } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { marketingWindow } from '../commerce/calendar.js';
import { audience, sendCampaign, campaignResults, newCampaign, WA_DAILY_LIMIT, sentToday } from '../crm/campaigns.js';
import { segmentMembers } from '../crm/segments.js';
import { render } from '../crm/engine.js';
import { Card, PageHead, Btn, Field, Badge, Soon, Empty } from '../ui.jsx';

export default function Marketing() {
  const { state, mutate } = useStore();
  const pre = new URLSearchParams(location.hash.split('?')[1] || '').get('seg');
  const [open, setOpen] = useState(null);
  const create = () => { const c = newCampaign(); if (pre) c.segmentId = pre; mutate(st => st.campaigns.unshift(c)); setOpen(c.id); };
  return (
    <div className="page">
      <PageHead title="Campañas" subtitle="Escríbele a un segmento por WhatsApp o email y mide quién respondió y quién compró en los 7 días siguientes." actions={<Btn variant="primary" icon={Plus} onClick={create}>Crear campaña</Btn>} />
      <Card><p className="muted sm" style={{ margin: 0 }}>Solo se envía a quien <b>acepta marketing</b>. WhatsApp usa plantillas aprobadas por Meta y respeta el límite de <b>{WA_DAILY_LIMIT} conversaciones por día</b> (hoy van {sentToday(state)}). Los envíos de esta demo quedan en Conversaciones; los reales salen cuando se conecte la API oficial de WhatsApp.</p></Card>
      {state.campaigns.length ? state.campaigns.map(c => <Campaign key={c.id} c={c} open={open === c.id || c.status === 'borrador'} />) : <Card><Empty icon={Megaphone} title="Todavía no hay campañas" text="Crea una desde aquí o desde un segmento (Clientes → Segmentos → Crear campaña)." action={<Btn variant="primary" icon={Plus} onClick={create}>Crear campaña</Btn>} /></Card>}
      <div className="grid-2">
        <Soon icon={Target} title="Anuncios en Meta, Google y TikTok" text="Crear públicos personalizados desde tus segmentos." />
        <Soon icon={Share2} title="Programa de afiliados" text="Links con comisión para creadores." />
      </div>
    </div>
  );
}

function Campaign({ c }) {
  const { state, mutate } = useStore();
  const [err, setErr] = useState('');
  const S = state.settings;
  const edit = fn => mutate(st => fn(st.campaigns.find(x => x.id === c.id)));
  if (c.status === 'enviada') {
    const r = campaignResults(state, c);
    return (
      <Card title={c.name} actions={<Badge tone="green">enviada {fmtDate(c.sentAt)}</Badge>}>
        <p className="muted sm" style={{ marginTop: 0 }}>{c.channel === 'whatsapp' ? 'WhatsApp' : 'Email'} · segmento «{state.segments.find(s => s.id === c.segmentId)?.name}»{c.skipped ? ` · se saltaron ${c.skipped.sinPermiso} sin permiso, ${c.skipped.sinCanal} sin ${c.channel === 'whatsapp' ? 'WhatsApp' : 'correo'}${c.skipped.limite ? `, ${c.skipped.limite} por el límite diario` : ''}` : ''}</p>
        <div className="funnel">
          <div className="funnel-step"><b>{r.sent}</b><span>Enviados</span></div>
          <div className="funnel-step"><b>{r.replied}</b><span>Respondieron</span><small>{r.sent ? Math.round((r.replied / r.sent) * 100) : 0} %</small></div>
          <div className="funnel-step"><b>{r.buyers}</b><span>Compraron en 7 días</span><small>{r.sent ? Math.round((r.buyers / r.sent) * 100) : 0} %</small></div>
          <div className="funnel-step money"><b>{money(r.revenue, S)}</b><span>Ventas reales</span></div>
        </div>
      </Card>
    );
  }
  const seg = state.segments.find(s => s.id === c.segmentId);
  const aud = audience(state, c);
  const legal = marketingWindow();
  const tpl = state.templates.find(t => t.id === c.template);
  const preview = c.channel === 'whatsapp' ? render(tpl?.body, { nombre: 'Laura', tienda: S.storeName, codigo: c.codePct ? 'CAMP-AB12C' : '' }) : render(c.subject, { nombre: 'Laura' });
  return (
    <Card title="Nueva campaña" actions={<Badge>borrador</Badge>}>
      <div className="grid-2">
        <Field label="Nombre"><input className="input" value={c.name} onChange={e => edit(x => { x.name = e.target.value; })} /></Field>
        <Field label="Segmento"><select className="input" value={c.segmentId} onChange={e => edit(x => { x.segmentId = e.target.value; })}>{state.segments.map(s => <option key={s.id} value={s.id}>{s.name} ({segmentMembers(state, s).length})</option>)}</select></Field>
        <Field label="Canal"><select className="input" value={c.channel} onChange={e => edit(x => { x.channel = e.target.value; })}><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></Field>
        {c.channel === 'whatsapp'
          ? <Field label="Plantilla de WhatsApp"><select className="input" value={c.template} onChange={e => edit(x => { x.template = e.target.value; })}>{state.templates.map(t => <option key={t.id} value={t.id}>{t.name}{t.status !== 'aprobada' ? ' (sin aprobar)' : ''}</option>)}</select></Field>
          : <Field label="Asunto del email"><input className="input" value={c.subject} onChange={e => edit(x => { x.subject = e.target.value; })} placeholder="{{nombre}}, tu café te espera" /></Field>}
        <Field label="Código personal de descuento (%)" hint="0 = sin código. Cada persona recibe uno único, de un solo uso."><input className="input" type="number" min="0" max="50" value={c.codePct} onChange={e => edit(x => { x.codePct = +e.target.value; })} /></Field>
        <Field label="El código dura (días)"><input className="input" type="number" min="1" value={c.codeDays} onChange={e => edit(x => { x.codeDays = +e.target.value; })} /></Field>
      </div>
      {preview && <div className="wa-preview">{preview}</div>}
      <div className="aud">
        <b>{aud.ok.length} recibirán la campaña</b> de {aud.members.length} en «{seg?.name}».
        {aud.skipped.sinPermiso > 0 && <span> {aud.skipped.sinPermiso} no aceptan marketing.</span>}
        {aud.skipped.sinCanal > 0 && <span> {aud.skipped.sinCanal} no tienen {c.channel === 'whatsapp' ? 'WhatsApp' : 'correo'}.</span>}
        {aud.skipped.limite > 0 && <span> {aud.skipped.limite} quedan para mañana (límite diario).</span>}
        {aud.skipped.frecuencia > 0 && <span> {aud.skipped.frecuencia} ya recibieron un WhatsApp en las últimas 24 h (así evitas el error 131049 de Meta).</span>}
      </div>
      {err && <p className="ai-err">⚠️ {err}</p>}
      {!legal.ok && <p className="ai-err">⏰ {legal.why} Envíala dentro del horario permitido.</p>}
      <div className="row end">
        <Btn onClick={() => mutate(st => { st.campaigns = st.campaigns.filter(x => x.id !== c.id); })}>Descartar</Btn>
        <Btn variant="primary" icon={Send} disabled={!legal.ok || !aud.ok.length || (c.channel === 'whatsapp' && tpl?.status !== 'aprobada')} onClick={() => { try { setErr(''); mutate(st => sendCampaign(st, c.id)); } catch (e) { setErr(e.message); } }}>Enviar a {aud.ok.length}</Btn>
      </div>
      {c.channel === 'whatsapp' && tpl?.status !== 'aprobada' && <p className="muted sm">Esta plantilla todavía no está aprobada por Meta: elige otra o márcala aprobada en Automatizaciones → Plantillas.</p>}
    </Card>
  );
}
