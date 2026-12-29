import React, { useState } from 'react';
import { Megaphone, Plus, Send, Target, Share2, Download, Trash2, Copy } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { marketingWindow } from '../commerce/calendar.js';
import { audience, sendCampaign, campaignResults, newCampaign, WA_DAILY_LIMIT, sentToday } from '../crm/campaigns.js';
import { segmentMembers } from '../crm/segments.js';
import { render } from '../crm/engine.js';
import { Card, PageHead, Btn, Field, Badge, Empty } from '../ui.jsx';
import SalesChannels from './SalesChannels.jsx';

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
      <SalesChannels />
      <div className="grid-2">
        <AdAudiences />
        <Affiliates />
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

// Públicos para anuncios: exporta un segmento (solo quienes aceptan marketing) en el formato que
// piden Meta, Google y TikTok para «públicos personalizados». El archivo se sube a mano en cada plataforma.
function AdAudiences() {
  const { state } = useStore();
  const segs = state.segments || [];
  const [sid, setSid] = useState(segs[0]?.id || '');
  const seg = segs.find(x => x.id === sid);
  const people = (seg ? segmentMembers(state, seg) : state.customers).filter(c => c.marketing || c.whatsappOk);
  const phone = p => { const d = String(p || '').replace(/\D/g, ''); return d ? (d.length === 10 ? '57' + d : d) : ''; };
  const download = () => {
    const esc = v => '"' + String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"'; // una fórmula se guarda como texto
    const rows = [['email', 'phone', 'fn', 'ln', 'ct', 'country'], ...people.map(c => { const [fn, ...ln] = String(c.name || '').split(' '); return [String(c.email || '').toLowerCase(), phone(c.phone), fn, ln.join(' '), c.city || '', 'CO']; })];
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'publico-' + (seg?.name || 'clientes').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.csv'; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <Card title="Públicos para anuncios">
      <p className="muted sm" style={{ marginTop: 0 }}>Descarga un segmento para crear un «público personalizado» en Meta, Google o TikTok (por ejemplo, para no mostrarle el anuncio a quien ya compró, o para buscar personas parecidas a tus mejores clientes).</p>
      <Field label="Segmento"><select className="input" value={sid} onChange={e => setSid(e.target.value)}><option value="">Todos los clientes</option>{segs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <div className="row between"><span><b>{people.length}</b> personas que aceptan marketing</span><Btn icon={Download} onClick={download} disabled={!people.length}>Descargar CSV</Btn></div>
      <p className="muted sm">Solo salen quienes aceptaron recibir publicidad. Sube el archivo en Administrador de anuncios → Públicos → Crear público personalizado → Lista de clientes. Las plataformas lo cifran al subirlo.</p>
    </Card>
  );
}

// Afiliados: cada creador tiene un código y un enlace con UTM. Las ventas pagadas que llegan por ese
// enlace (en los 7 días siguientes al clic) se le atribuyen y se calcula su comisión.
function Affiliates() {
  const { state, mutate } = useStore();
  const list = state.affiliates || [];
  const [msg, setMsg] = useState('');
  const base = location.href.split('#')[0].split('?')[0];
  const link = a => `${base}?utm_source=afiliado&utm_medium=referido&utm_campaign=${encodeURIComponent(a.code)}#/tienda`;
  const sales = a => state.orders.filter(o => o.payment === 'pagado' && o.utm?.source === 'afiliado' && String(o.utm?.campaign || '').toLowerCase() === a.code.toLowerCase());
  const edit = (i, k, v) => mutate(st => { st.affiliates[i][k] = v; });
  const add = () => mutate(st => { (st.affiliates ||= []).push({ id: 'af' + Date.now().toString(36), name: 'Creador nuevo', code: 'creador' + ((st.affiliates?.length || 0) + 1), pct: 10 }); });
  const copy = a => { try { navigator.clipboard.writeText(link(a)); setMsg('Enlace de ' + a.name + ' copiado.'); } catch { setMsg(link(a)); } };
  return (
    <Card title="Afiliados y creadores" actions={<Btn icon={Plus} onClick={add}>Agregar</Btn>}>
      <p className="muted sm" style={{ marginTop: 0 }}>Dale a cada creador su enlace. Las compras pagadas que lleguen por él en los 7 días siguientes cuentan para su comisión.</p>
      {!list.length && <p className="muted sm">Aún no tienes afiliados.</p>}
      {list.map((a, i) => { const ss = sales(a); const rev = ss.reduce((t, o) => t + o.total, 0); return (
        <div key={a.id} className="aff-row">
          <div className="grid-2">
            <Field label="Nombre"><input className="input" value={a.name} onChange={e => edit(i, 'name', e.target.value)} /></Field>
            <Field label="Código"><input className="input" value={a.code} onChange={e => edit(i, 'code', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} /></Field>
            <Field label="Comisión (%)"><input className="input" type="number" min="0" max="50" value={a.pct} onChange={e => edit(i, 'pct', Math.min(50, Math.max(0, +e.target.value)))} /></Field>
            <div className="field"><span>Resultados</span><div className="muted sm">{ss.length} ventas · {money(rev, state.settings)} · comisión {money(Math.round(rev * a.pct / 100), state.settings)}</div></div>
          </div>
          <div className="row"><Btn icon={Copy} onClick={() => copy(a)}>Copiar enlace</Btn><button className="icon-btn" title="Quitar afiliado" onClick={() => mutate(st => { st.affiliates.splice(i, 1); })}><Trash2 size={15} /></button></div>
        </div>
      ); })}
      {msg && <p className="muted sm">{msg}</p>}
      <p className="muted sm">La comisión se paga a mano (transferencia). Se calcula sobre el total pagado del pedido.</p>
    </Card>
  );
}
