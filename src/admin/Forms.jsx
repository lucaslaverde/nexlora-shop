// Apps → Formularios: crear formularios que capturan datos del cliente, verlos en vivo,
// medirlos (vistas → envíos → compras) y revisar las respuestas.
import React, { useState } from 'react';
import { Plus, ChevronUp, ChevronDown, Trash2, Copy, Download, FileText, Eye, Link as LinkIcon, GripVertical } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { FIELD_KINDS, FORM_TYPES, IMAGE_POS, blankForm, newField, formMetrics } from '../crm/forms.js';
import { cleanDoc } from '../crm/fields.js';
import { Card, PageHead, Badge, Btn, Field, Toggle, Tabs, Empty, TagPicker } from '../ui.jsx';
import { FormBody } from '../storefront/FormView.jsx';
import { FieldInput } from '../editor/Editor.jsx';
import { themeVars } from '../sections/registry.jsx';

const pct = n => (Math.round(n * 10) / 10).toLocaleString('es-CO') + ' %';
const shopLink = id => location.href.split('#')[0] + '#/tienda/f/' + id;

export default function Forms({ id, sub }) {
  if (id && sub === 'respuestas') return <Responses key={id} id={id} />;
  if (id) return <FormEditor key={id} id={id} />;
  return <FormList />;
}

function FormList() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const forms = state.forms || [];
  const all = forms.map(f => ({ f, m: formMetrics(state, f) }));
  const tot = all.reduce((a, { m }) => ({ views: a.views + m.views, submits: a.submits + m.submits, newC: a.newC + m.newContacts, rev: a.rev + m.revenue, orders: a.orders + m.orders }), { views: 0, submits: 0, newC: 0, rev: 0, orders: 0 });
  const create = () => { const f = blankForm(); mutate(st => { (st.forms ||= []).unshift(f); }); location.hash = '#/apps/formularios/' + f.id; };
  return (
    <div className="page">
      <PageHead back="#/apps" title="Formularios" subtitle="Captura celular, correo, documento y cumpleaños. Cada respuesta llena la ficha del cliente, le pone etiquetas y puede disparar un flujo." actions={<Btn variant="primary" icon={Plus} onClick={create}>Crear formulario</Btn>} />
      <div className="stat-strip">
        <div><span>Vistas</span><b>{tot.views.toLocaleString('es-CO')}</b></div>
        <div><span>Envíos</span><b>{tot.submits}</b><small>{tot.views ? pct(tot.submits / tot.views * 100) : '0 %'} de conversión</small></div>
        <div><span>Contactos nuevos</span><b>{tot.newC}</b></div>
        <div><span>Ventas atribuidas</span><b>{money(tot.rev, S)}</b><small>{tot.orders} pedidos pagados en 30 días</small></div>
      </div>
      {forms.length ? (
        <Card pad={false}>
          <div className="table-wrap"><table className="table ix-table">
            <thead><tr><th>Formulario</th><th>Tipo</th><th>Estado</th><th className="r">Vistas</th><th className="r">Envíos</th><th className="r">Conversión</th><th className="r">Nuevos</th><th className="r">Ventas</th></tr></thead>
            <tbody>{all.map(({ f, m }) => (
              <tr key={f.id} onClick={() => (location.hash = '#/apps/formularios/' + f.id)}>
                <td><div className="prod"><span className="soon-ic sm"><FileText size={16} /></span><div><b>{f.name}</b><div className="muted sm">{f.fields.length} campos{f.offer?.on ? ` · regalo ${f.offer.pct} %` : ''}</div></div></div></td>
                <td className="muted">{FORM_TYPES[f.type]}</td>
                <td onClick={e => e.stopPropagation()}><Toggle checked={!!f.active} onChange={v => mutate(st => { st.forms.find(x => x.id === f.id).active = v; })} /></td>
                <td className="r">{m.views.toLocaleString('es-CO')}</td>
                <td className="r"><b>{m.submits}</b></td>
                <td className="r">{m.views ? pct(m.rate) : '—'}</td>
                <td className="r">{m.newContacts}</td>
                <td className="r">{m.revenue ? <b>{money(m.revenue, S)}</b> : <span className="muted">—</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      ) : <Card><Empty icon={FileText} title="Aún no tienes formularios" text="Empieza con una bienvenida con descuento: es el que más contactos trae." action={<Btn variant="primary" onClick={create}>Crear formulario</Btn>} /></Card>}
      <Card title="Ideas que funcionan">
        <div className="grid-3 ideas">
          <div><b>Bienvenida con 10 %</b><p className="muted sm">Ventana a los 6 segundos o al salir. Pide WhatsApp y cumpleaños; el código queda puesto en el checkout.</p></div>
          <div><b>Completa tus datos</b><p className="muted sm">Página con enlace propio: mándala por WhatsApp a quien le falta el documento para facturar.</p></div>
          <div><b>Mayoristas</b><p className="muted sm">Incrustado en una página: pide NIT y volumen, etiqueta «mayorista-lead» y crea la tarea para el asesor.</p></div>
        </div>
      </Card>
    </div>
  );
}

function FormEditor({ id }) {
  const { state, mutate } = useStore();
  const [tab, setTab] = useState('contenido');
  const [copied, setCopied] = useState(false);
  const f = (state.forms || []).find(x => x.id === id);
  if (!f) return <div className="page"><Empty title="Formulario no encontrado" action={<a className="btn" href="#/apps/formularios">Volver</a>} /></div>;
  const S = state.settings;
  const m = formMetrics(state, f);
  const edit = fn => mutate(st => fn(st.forms.find(x => x.id === id)));
  const set = (k, v) => edit(x => { x[k] = v; });
  const setT = (k, v) => edit(x => { x.trigger = { ...x.trigger, [k]: v }; });
  const setF = (i, patch) => edit(x => { x.fields[i] = { ...x.fields[i], ...patch }; });
  const move = (i, d) => edit(x => { const j = i + d; if (j < 0 || j >= x.fields.length) return; [x.fields[i], x.fields[j]] = [x.fields[j], x.fields[i]]; });
  const dup = () => { const c = { ...structuredClone(f), id: uid('fm'), name: f.name + ' (copia)', active: false, stats: { views: 0, submits: 0, closes: 0 } }; mutate(st => st.forms.unshift(c)); location.hash = '#/apps/formularios/' + c.id; };
  const del = () => { if (!confirm(`¿Eliminar «${f.name}»? Las respuestas ya guardadas en los clientes se quedan.`)) return; mutate(st => { st.forms = st.forms.filter(x => x.id !== id); }); location.hash = '#/apps/formularios'; };
  const copy = () => { navigator.clipboard?.writeText(shopLink(f.id)); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const hasContact = f.fields.some(x => ['phone', 'email'].includes(x.kind));
  return (
    <div className="page">
      <PageHead back="#/apps/formularios" title={f.name} subtitle={FORM_TYPES[f.type] + (f.active ? ' · activo' : ' · apagado')}
        actions={<><a className="btn" href={'#/apps/formularios/' + f.id + '/respuestas'}>Respuestas ({m.submits})</a><Btn icon={Copy} onClick={dup}>Duplicar</Btn><Btn icon={Trash2} onClick={del}>Eliminar</Btn><span className="row" style={{ gap: 8 }}><span className="muted sm">Activo</span><Toggle checked={!!f.active} onChange={v => set('active', v)} /></span></>} />
      <div className="kpis">
        <div className="kpi"><span>Vistas</span><b>{m.views.toLocaleString('es-CO')}</b><small>{m.closes} cerraron sin llenar</small></div>
        <div className="kpi"><span>Envíos</span><b>{m.submits}</b><small>{m.views ? pct(m.rate) : '—'} de conversión</small></div>
        <div className="kpi"><span>Contactos nuevos</span><b>{m.newContacts}</b><small>{m.submits - m.newContacts} ya existían (se actualizaron)</small></div>
        <div className="kpi"><span>Ventas atribuidas</span><b>{money(m.revenue, S)}</b><small>{m.orders} pagados · {m.codesUsed}/{m.codes} códigos usados</small></div>
      </div>
      {!hasContact && <p className="ai-err">⚠️ Agrega un campo de celular o correo: sin eso no podemos crear el contacto.</p>}
      <div className="form-ed">
        <div className="stack">
          <Tabs value={tab} onChange={setTab} tabs={[{ id: 'contenido', label: 'Contenido' }, { id: 'campos', label: `Campos (${f.fields.length})` }, { id: 'mostrar', label: 'Cuándo se muestra' }, { id: 'regalo', label: 'Regalo y CRM' }]} />
          {tab === 'contenido' && <Card>
            <Field label="Nombre interno"><input className="input" value={f.name} onChange={e => set('name', e.target.value)} /></Field>
            <Field label="Tipo"><div className="seg-pick">{Object.entries(FORM_TYPES).map(([k, v]) => <button key={k} className={f.type === k ? 'on' : ''} onClick={() => set('type', k)}>{v}</button>)}</div></Field>
            {f.type === 'page' && <div className="link-box"><LinkIcon size={15} /><code>{shopLink(f.id)}</code><Btn onClick={copy}>{copied ? '¡Copiado!' : 'Copiar enlace'}</Btn></div>}
            {f.type === 'inline' && <p className="muted sm">Agrégalo a cualquier página desde <a className="link" href="#/tienda-online/secciones">Tienda online → Secciones</a> con la sección «Formulario (captura datos)».</p>}
            <Field label="Título"><input className="input" value={f.title} onChange={e => set('title', e.target.value)} /></Field>
            <Field label="Texto"><textarea className="input" rows={2} value={f.text} onChange={e => set('text', e.target.value)} /></Field>
            <div className="grid-2">
              <Field label="Texto del botón"><input className="input" value={f.button} onChange={e => set('button', e.target.value)} /></Field>
              <Field label="Color del botón (opcional)"><div className="row" style={{ flexWrap: 'nowrap' }}><input type="color" value={f.color || '#111111'} onChange={e => set('color', e.target.value)} aria-label="Color" /><input className="input" value={f.color || ''} onChange={e => set('color', e.target.value)} placeholder="El de la tienda" /></div></Field>
            </div>
            <div className="field"><span>Imagen (opcional)</span><FieldInput f={{ type: 'image' }} value={f.image || ''} onChange={v => set('image', v)} /></div>
            {f.image && <Field label="Dónde va la imagen"><div className="seg-pick">{Object.entries(IMAGE_POS).map(([k, v]) => <button type="button" key={k} className={(f.imagePos || 'arriba') === k ? 'on' : ''} onClick={() => set('imagePos', k)}>{v}</button>)}</div><small className="muted">{f.type === 'flyout' ? 'El panel de la esquina es angosto: ahí la imagen siempre va arriba.' : 'En el celular la imagen siempre va arriba.'}</small></Field>}
            <Field label="Mensaje al enviar">{<input className="input" value={f.success} onChange={e => set('success', e.target.value)} />}<small className="muted">Variables: {'{{nombre}}'} y {'{{codigo}}'}</small></Field>
          </Card>}
          {tab === 'campos' && <Card>
            <div className="ff-list">
              {f.fields.map((x, i) => (
                <div key={x.id} className="ff-item">
                  <GripVertical size={15} className="muted" />
                  <div className="ff-main">
                    <div className="row" style={{ flexWrap: 'nowrap' }}>
                      <input className="input" value={x.label} onChange={e => setF(i, { label: e.target.value })} aria-label="Pregunta" />
                      <Badge>{FIELD_KINDS[x.kind]?.label}</Badge>
                    </div>
                    {FIELD_KINDS[x.kind]?.options && <TagPicker value={x.options || []} onChange={v => setF(i, { options: v })} placeholder="Escribe una opción y pulsa Enter" ariaLabel="Opciones" />}
                    {FIELD_KINDS[x.kind]?.check && <input className="input sm" value={x.text ?? FIELD_KINDS[x.kind].text} onChange={e => setF(i, { text: e.target.value })} aria-label="Texto de la casilla" />}
                    <div className="muted sm">{FIELD_KINDS[x.kind]?.to ? 'Se guarda en la ficha del cliente' : 'Se guarda en «Respuestas de formularios» del cliente'}</div>
                  </div>
                  <label className="ff-req"><input type="checkbox" checked={!!x.required} onChange={e => setF(i, { required: e.target.checked })} />Obligatorio</label>
                  <div className="ff-tools">
                    <button className="icon-btn" aria-label="Subir" onClick={() => move(i, -1)}><ChevronUp size={15} /></button>
                    <button className="icon-btn" aria-label="Bajar" onClick={() => move(i, 1)}><ChevronDown size={15} /></button>
                    <button className="icon-btn" aria-label="Quitar campo" onClick={() => edit(z => { z.fields.splice(i, 1); })}><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="muted sm" style={{ margin: '14px 0 6px' }}>Agregar campo</div>
            <div className="chips">{Object.entries(FIELD_KINDS).map(([k, v]) => {
              const single = FIELD_KINDS[k].to && f.fields.some(x => x.kind === k);
              return <button key={k} disabled={single} title={single ? 'Ya está en el formulario' : ''} onClick={() => edit(z => { z.fields.push(newField(k)); })}>+ {v.label}</button>;
            })}</div>
            <p className="muted sm">Consejo: cada campo obligatorio de más baja la conversión. Pide lo mínimo aquí y el resto después con «Completa tus datos».</p>
          </Card>}
          {tab === 'mostrar' && <Card>
            {['popup', 'flyout'].includes(f.type) ? <>
              <div className="grid-2">
                <Field label="Aparece después de (segundos)"><input className="input" type="number" min="0" value={f.trigger.delay} onChange={e => setT('delay', Math.max(0, +e.target.value))} /></Field>
                <Field label="O al bajar en la página (%)"><input className="input" type="number" min="0" max="100" value={f.trigger.scroll} onChange={e => setT('scroll', Math.min(100, Math.max(0, +e.target.value)))} /></Field>
              </div>
              <div className="row between setting-row"><div><b>Al intentar salir</b><p className="muted sm">Cuando el mouse va a cerrar la pestaña (en computador).</p></div><Toggle checked={!!f.trigger.exitIntent} onChange={v => setT('exitIntent', v)} /></div>
              <div className="grid-2">
                <Field label="En qué páginas"><select className="input" value={f.trigger.pages} onChange={e => setT('pages', e.target.value)}><option value="todas">Todas</option><option value="inicio">Solo inicio</option><option value="productos">Solo productos</option></select></Field>
                <Field label="A quién"><select className="input" value={f.trigger.audience} onChange={e => setT('audience', e.target.value)}><option value="nuevos">Solo visitantes que no son clientes</option><option value="todos">Todos</option></select></Field>
              </div>
              <Field label="Si lo cierra, volver a mostrar después de (días)"><input className="input" type="number" min="0" value={f.trigger.every} onChange={e => setT('every', Math.max(0, +e.target.value))} /></Field>
              <p className="muted sm">Quien ya lo llenó no lo vuelve a ver. Solo se muestra una ventana por visita.</p>
            </> : <p className="muted" style={{ margin: 0 }}>{f.type === 'page' ? 'Se muestra en su propio enlace. Compártelo por WhatsApp, Instagram o en un código QR.' : 'Se muestra donde pongas la sección en tus páginas.'}</p>}
          </Card>}
          {tab === 'regalo' && <Card>
            <div className="row between setting-row"><div><b>Dar un código de descuento</b><p className="muted sm">Código único de un solo uso para quien aún no ha comprado. Queda aplicado en su checkout.</p></div><Toggle checked={!!f.offer?.on} onChange={v => set('offer', { ...f.offer, on: v })} /></div>
            {f.offer?.on && <div className="grid-2">
              <Field label="% de descuento"><input className="input" type="number" min="1" max="90" value={f.offer.pct} onChange={e => set('offer', { ...f.offer, pct: +e.target.value })} /></Field>
              <Field label="Válido por (días)"><input className="input" type="number" min="1" value={f.offer.days} onChange={e => set('offer', { ...f.offer, days: +e.target.value })} /></Field>
            </div>}
            <Field label="Etiquetas para el contacto"><TagPicker value={f.tags || []} options={[...new Set((state.customers || []).flatMap(c => c.tags || []))].sort()} onChange={v => set('tags', [...new Set(v.map(t => t.trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean))])} placeholder="bienvenida, mayorista-lead…" ariaLabel="Etiquetas para el contacto" /></Field>
            <p className="muted sm">Cada envío registra el evento «Llenó un formulario». Úsalo como disparador en <a className="link" href="#/automatizaciones">Automatizaciones</a> (por ejemplo, enviar el código por WhatsApp o crear una tarea para el asesor).</p>
          </Card>}
        </div>
        <div className="form-prev">
          <div className="muted sm row" style={{ marginBottom: 8 }}><Eye size={14} /> Vista previa (puedes probarla: no guarda nada)</div>
          <div className={'form-prev-stage sf ' + f.type} style={themeVars(state.theme)}>
            <div className={f.type === 'popup' || f.type === 'flyout' ? 'sf-form-modal' : ''}><FormBody key={JSON.stringify(f.fields.map(x => x.id))} form={f} preview variant={f.type === 'popup' || f.type === 'flyout' ? 'modal' : f.type} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Responses({ id }) {
  const { state } = useStore();
  const f = (state.forms || []).find(x => x.id === id);
  const subs = (state.formSubmissions || []).filter(s => s.formId === id);
  if (!f) return <div className="page"><Empty title="Formulario no encontrado" /></div>;
  const val = (x, v) => (v === undefined || v === '' ? '' : x.kind === 'document' ? (v.number ? `${v.type} ${cleanDoc(v.type, v.number)}` : '') : typeof v === 'boolean' ? (v ? 'Sí' : 'No') : String(v));
  const exportCsv = () => {
    const rows = [['fecha', 'contacto', ...f.fields.map(x => x.label), 'codigo', 'nuevo'], ...subs.map(s => [s.at.slice(0, 16).replace('T', ' '), state.customers.find(c => c.id === s.contactId)?.name || '', ...f.fields.map(x => val(x, s.data[x.id])), s.code || '', s.isNew ? 'si' : 'no'])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `respuestas-${f.name.toLowerCase().replace(/\W+/g, '-')}.csv`; a.click();
  };
  return (
    <div className="page">
      <PageHead back={'#/apps/formularios/' + id} title={'Respuestas · ' + f.name} subtitle={`${subs.length} envíos`} actions={<Btn icon={Download} onClick={exportCsv} disabled={!subs.length}>Exportar CSV</Btn>} />
      <Card pad={false}>
        {subs.length ? <div className="table-wrap"><table className="table ix-table">
          <thead><tr><th>Fecha</th><th>Contacto</th>{f.fields.map(x => <th key={x.id}>{x.label}</th>)}<th>Código</th></tr></thead>
          <tbody>{subs.map(s => { const c = state.customers.find(x => x.id === s.contactId); return (
            <tr key={s.id} onClick={() => c && (location.hash = '#/clientes/' + c.id)}>
              <td className="muted sm nowrap">{fmtDate(s.at)}</td>
              <td><b>{c?.name || '—'}</b>{s.isNew && <> <Badge tone="blue">nuevo</Badge></>}</td>
              {f.fields.map(x => <td key={x.id} className="sm">{val(x, s.data[x.id]) || <span className="muted">—</span>}</td>)}
              <td className="mono sm">{s.code || '—'}</td>
            </tr>
          ); })}</tbody>
        </table></div> : <Empty icon={FileText} title="Todavía no hay respuestas" text={f.active ? 'Cuando alguien lo llene, aparece aquí y en su ficha.' : 'Actívalo para que empiece a recibir respuestas.'} />}
      </Card>
    </div>
  );
}
