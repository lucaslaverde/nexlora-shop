// Lista de espera del botón «Avísame cuando vuelva» (etiqueta espera-<producto>).
// Cuando el producto ya tiene stock, se escribe por WhatsApp con un toque y la persona pasa a «avisado».
import React from 'react';
import { MessageCircle, Mail, BellRing } from 'lucide-react';
import { useStore } from '../store.jsx';
import { log } from '../crm/engine.js';
import { totalStock } from '../commerce/pricing.js';
import { Card, Badge } from '../ui.jsx';

export const waitingFor = (st, p) => (st.customers || []).filter(c => c.tags.includes('espera-' + p.slug));

// Personas que esperan un producto que ya volvió (para «Para hoy»).
export const readyToNotify = st => (st.products || []).filter(p => totalStock(p) > 0).reduce((a, p) => a + waitingFor(st, p).length, 0);

const waPhone = ph => { const d = String(ph || '').replace(/\D/g, ''); return d.length === 10 ? '57' + d : d; };

export default function WaitList({ productIds, title = 'Lista de espera', compact }) {
  const { state, mutate } = useStore();
  const prods = state.products.filter(p => !productIds || productIds.includes(p.id));
  const rows = prods.flatMap(p => waitingFor(state, p).map(c => ({ p, c })));
  if (!rows.length) return compact ? null : <Card title={title}><p className="muted sm" style={{ margin: 0 }}>Nadie está esperando. Cuando un producto se agota, la tienda muestra «Avísame» y quien lo pida aparece aquí.</p></Card>;
  const store = state.settings.storeName;
  const link = p => location.href.split('#')[0] + '#/tienda/producto/' + p.slug;
  const msg = (c, p) => `¡Hola ${c.name.split(' ')[0]}! Te escribo de ${store}: volvió ${p.title} 🙌 Como nos pediste que te avisáramos, aquí está antes de que se vuelva a acabar: ${link(p)}`;
  const done = (c, p) => mutate(st => { const x = st.customers.find(y => y.id === c.id); if (!x) return; x.tags = x.tags.filter(t => t !== 'espera-' + p.slug); if (!x.tags.includes('avisado-' + p.slug)) x.tags.push('avisado-' + p.slug); log(st, 'whatsapp_enviado', x.id, { plantilla: `Volvió ${p.title}`, flujo: 'Avísame cuando vuelva' }); });
  return (
    <Card title={<><BellRing size={16} /> {title} ({rows.length})</>} pad={false}>
      <table className="table"><tbody>{rows.map(({ p, c }) => {
        const back = totalStock(p) > 0;
        const href = c.phone ? `https://wa.me/${waPhone(c.phone)}?text=${encodeURIComponent(msg(c, p))}` : c.email ? `mailto:${c.email}?subject=${encodeURIComponent('Volvió ' + p.title)}&body=${encodeURIComponent(msg(c, p))}` : null;
        return (
          <tr key={c.id + p.id}>
            <td><b>{c.name}</b><div className="muted sm">{c.phone || c.email}</div></td>
            {!productIds || productIds.length > 1 ? <td className="muted sm">{p.title}</td> : null}
            <td className="r">{back && href ? <a className="btn sm-btn" href={href} target="_blank" rel="noreferrer" onClick={() => done(c, p)}>{c.phone ? <MessageCircle size={14} /> : <Mail size={14} />}Avisar</a> : <Badge tone="gray">esperando stock</Badge>}</td>
          </tr>
        );
      })}</tbody></table>
    </Card>
  );
}
