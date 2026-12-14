// Bandeja de PQR (peticiones, quejas y reclamos): radicado, plazo legal en días hábiles,
// historial y respuesta por WhatsApp o correo. Todo queda en la ficha del cliente.
import React, { useState } from 'react';
import { Scale, MessageCircle, Mail, Printer } from 'lucide-react';
import { useStore, fmtDate } from '../store.jsx';
import { Card, Badge, PageHead, Btn, Empty, Tabs, Field } from '../ui.jsx';
import { PQR_KINDS, PQR_STATUS, pqrOpen } from '../crm/pqr.js';
import { businessDaysBetween } from '../commerce/calendar.js';
import { log } from '../crm/engine.js';

const left = q => businessDaysBetween(Date.now(), q.due);
const tone = q => (!pqrOpen(q) ? 'gray' : left(q) < 0 ? 'red' : left(q) <= 3 ? 'yellow' : 'green');
const when = q => (!pqrOpen(q) ? PQR_STATUS[q.status] : left(q) < 0 ? `Vencida hace ${-left(q)} d. háb.` : left(q) === 0 ? 'Vence hoy' : `Quedan ${left(q)} d. háb.`);

export default function Pqr({ id }) {
  const { state } = useStore();
  const [tab, setTab] = useState('abiertas');
  const all = state.pqrs || [];
  if (id) return <PqrDetail q={all.find(x => x.id === id)} />;
  const list = all.filter(q => (tab === 'abiertas' ? pqrOpen(q) : tab === 'vencidas' ? pqrOpen(q) && left(q) < 0 : true));
  return (
    <div className="page">
      <PageHead title="Peticiones, quejas y reclamos" subtitle="La ley te da 15 días hábiles para responder (10 en consultas de datos personales). Responde siempre por escrito: es tu prueba si el cliente acude a la SIC." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'abiertas', label: 'Abiertas', count: all.filter(pqrOpen).length }, { id: 'vencidas', label: 'Vencidas', count: all.filter(q => pqrOpen(q) && left(q) < 0).length }, { id: 'todas', label: 'Todas', count: all.length }]} />
      {!list.length ? <Empty icon={Scale} title={tab === 'todas' ? 'Aún no hay PQR' : 'Nada pendiente'} text="Cuando un cliente radique una petición, queja, reclamo, garantía o retracto en la tienda, aparece aquí y te llega un aviso al celular." /> : (
        <Card pad={false}><table className="table"><thead><tr><th>Radicado</th><th>Tipo</th><th>Cliente</th><th>Pedido</th><th>Fecha</th><th>Plazo</th></tr></thead>
          <tbody>{list.map(q => (
            <tr key={q.id} style={{ cursor: "pointer" }} onClick={() => { location.hash = '#/pqr/' + q.id; }}>
              <td className="mono"><b>{q.radicado}</b></td><td>{PQR_KINDS[q.kind]?.label}</td><td>{q.name}</td><td>{q.orderNumber ? '#' + q.orderNumber : '—'}</td><td>{fmtDate(q.at)}</td><td><Badge tone={tone(q)}>{when(q)}</Badge></td>
            </tr>
          ))}</tbody></table></Card>
      )}
    </div>
  );
}

function PqrDetail({ q }) {
  const { state, mutate } = useStore();
  const [answer, setAnswer] = useState(q?.answer || '');
  if (!q) return <div className="page"><PageHead back="#/pqr" title="No encontramos esa PQR" /></div>;
  const S = state.settings;
  const set = (patch, note) => mutate(st => {
    const x = st.pqrs.find(y => y.id === q.id); Object.assign(x, patch);
    if (note) x.history.push({ at: new Date().toISOString(), by: 'tienda', text: note });
    if (!pqrOpen(x)) for (const t of st.tasks || []) if (t.pqrId === x.id) t.done = true;
    log(st, 'pqr_actualizada', x.contactId, { radicado: x.radicado, estado: PQR_STATUS[x.status] });
  });
  const body = `Hola ${q.name.split(' ')[0]}, te respondemos tu ${PQR_KINDS[q.kind].label.toLowerCase()} radicada con el número ${q.radicado}:\n\n${answer}\n\nSi no quedas conforme, puedes responder este mensaje o acudir a la Superintendencia de Industria y Comercio (www.sic.gov.co).\n\n${S.storeName}`;
  const wa = q.phone.replace(/\D/g, '');
  const respond = via => { set({ status: 'respondida', answer, answeredAt: new Date().toISOString(), answeredVia: via }, `Respuesta enviada por ${via}.`); };
  const order = q.orderId && state.orders.find(o => o.id === q.orderId);
  return (
    <div className="page">
      <PageHead back="#/pqr" title={`${PQR_KINDS[q.kind].label} ${q.radicado}`} subtitle={`Radicada el ${new Date(q.at).toLocaleString('es-CO', { timeZone: 'America/Bogota' })} · responder antes del ${new Date(q.due).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}`}
        actions={<><Badge tone={tone(q)}>{when(q)}</Badge><Btn icon={Printer} onClick={() => window.print()}>Imprimir</Btn></>} />
      <div className="grid-main">
        <div className="stack">
          <Card title="Lo que escribió el cliente"><p style={{ whiteSpace: 'pre-line', margin: 0 }}>{q.message}</p>{q.wants && <p className="muted sm">Solución que pide: <b>{q.wants}</b></p>}</Card>
          <Card title="Tu respuesta (por escrito)">
            <Field label="Respuesta" hint="Di qué vas a hacer y cuándo. Si niegas algo (por ejemplo, una garantía por mal uso), explica el motivo."><textarea className="input" rows={6} value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Ej.: Te enviamos una pieza nueva sin costo; sale el jueves con guía de Interrapidísimo." /></Field>
            <div className="row">
              {wa && <Btn icon={MessageCircle} variant="primary" disabled={!answer.trim()} onClick={() => { window.open(`https://wa.me/${wa.length === 10 ? '57' + wa : wa}?text=${encodeURIComponent(body)}`, '_blank', 'noopener'); respond('WhatsApp'); }}>Responder por WhatsApp</Btn>}
              {q.email && <Btn icon={Mail} disabled={!answer.trim()} onClick={() => { location.href = `mailto:${q.email}?subject=${encodeURIComponent('Respuesta a tu solicitud ' + q.radicado)}&body=${encodeURIComponent(body)}`; respond('correo'); }}>Responder por correo</Btn>}
              {pqrOpen(q) && q.status === 'radicada' && <Btn onClick={() => set({ status: 'tramite' }, 'Pasó a «En trámite».')}>Marcar en trámite</Btn>}
              {q.status === 'respondida' && <Btn onClick={() => set({ status: 'cerrada' }, 'Cerrada.')}>Cerrar</Btn>}
            </div>
          </Card>
          <Card title="Historial">{q.history.map((h, i) => <div key={i} className="row between setting-row"><span>{h.text}</span><span className="muted sm">{new Date(h.at).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}</span></div>)}</Card>
        </div>
        <div className="stack">
          <Card title="Cliente"><b>{q.name}</b><p className="muted sm" style={{ margin: '4px 0' }}>{q.email || 'sin correo'} · {q.phone || 'sin celular'}</p><a className="link" href={'#/clientes/' + q.contactId}>Ver ficha del cliente →</a></Card>
          {order ? <Card title={`Pedido #${order.number}`}><p className="muted sm" style={{ margin: 0 }}>{order.items.map(i => `${i.qty} × ${i.title}`).join(', ')}</p><a className="link" href={'#/pedidos/' + order.id}>Abrir pedido →</a></Card> : q.orderNumber ? <Card title={`Pedido #${q.orderNumber}`}><p className="muted sm">No está en el panel (revisa el número).</p></Card> : null}
          <Card title="Qué dice la ley">
            <p className="muted sm" style={{ margin: 0 }}>{{
              retracto: 'Retracto: 5 días hábiles desde la entrega. Devuelves TODO lo pagado en máximo 15 días calendario (Ley 2439 de 2024). No aplica a piezas personalizadas o hechas a medida.',
              garantia: 'Garantía: el cliente elige reparar o cambiar; si se repite el defecto, devolución del dinero. Respondes en 15 días hábiles; los envíos de la garantía los pagas tú.',
              reversion: 'Reversión del pago: si el pago fue electrónico y hubo fraude, no recibió o no es lo pedido, el banco reversa. Responde con tus pruebas de entrega.',
              datos: 'Datos personales: consulta en 10 días hábiles, reclamo en 15. Si pide borrar o no recibir mensajes, desactiva el marketing del cliente (ya lo hicimos si lo escribió).',
            }[q.kind] || 'Responde por escrito en máximo 15 días hábiles. Guarda la respuesta: es tu prueba ante la Superintendencia de Industria y Comercio.'}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
