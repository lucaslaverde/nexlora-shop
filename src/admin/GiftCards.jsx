// Tarjetas de regalo (como en Shopify): saldo prepagado con código único, historial de uso,
// vencimiento opcional, envío por WhatsApp o correo. Se usan como pago en los pedidos manuales.
import React, { useState } from 'react';
import { Gift, Plus, Copy, MessageCircle, Mail, Ban, Check } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { Card, Btn, Badge, Empty } from '../ui.jsx';

// Código de 16 caracteres sin letras que se confunden (0/O, 1/I).
export function newGiftCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = new Uint32Array(16); crypto.getRandomValues(b);
  const s = [...b].map(n => A[n % A.length]).join('');
  return s.match(/.{4}/g).join('-');
}
export const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const findGift = (st, code) => (st.giftCards || []).find(g => cleanCode(g.code) === cleanCode(code));
export function giftStatus(g) {
  if (!g.active) return ['desactivada', 'gray'];
  if (g.expiresAt && new Date(g.expiresAt) < new Date()) return ['vencida', 'orange'];
  if (g.balance <= 0) return ['usada', 'gray'];
  return ['activa', 'green'];
}
// Descuenta saldo (dentro de mutate). Devuelve lo que se pudo cobrar.
export function chargeGift(st, code, amount, ref) {
  const g = findGift(st, code);
  if (!g || giftStatus(g)[0] !== 'activa') return 0;
  const used = Math.min(g.balance, Math.max(0, amount));
  g.balance -= used;
  (g.uses ||= []).unshift({ at: new Date().toISOString(), amount: -used, ref });
  return used;
}
const last4 = c => '•••• ' + String(c).slice(-4);

export default function GiftCards() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const list = state.giftCards || [];
  const [f, setF] = useState(null);
  const [open, setOpen] = useState(null);
  const [adj, setAdj] = useState('');
  const create = () => {
    const amount = Math.round(Number(f.amount) || 0); if (amount <= 0) return;
    const g = { id: uid('gc'), code: newGiftCode(), initial: amount, balance: amount, customerId: f.customerId || '', note: f.note || '', expiresAt: f.expiresAt ? new Date(f.expiresAt + 'T23:59').toISOString() : null, active: true, createdAt: new Date().toISOString(), uses: [{ at: new Date().toISOString(), amount, ref: 'Emitida' }] };
    mutate(st => { (st.giftCards ||= []).unshift(g); });
    setF(null); setOpen(g.id);
  };
  const totalOut = list.filter(g => giftStatus(g)[0] === 'activa').reduce((a, g) => a + g.balance, 0);
  const msg = g => { const c = state.customers.find(x => x.id === g.customerId); return `¡Hola${c ? ' ' + c.name.split(' ')[0] : ''}! Tienes una tarjeta de regalo de ${S.storeName} por ${money(g.balance, S)} 🎁\nCódigo: ${g.code}${g.expiresAt ? `\nVence el ${fmtDate(g.expiresAt)}` : ''}\nÚsala escribiéndonos por WhatsApp o en tu próxima compra.`; };
  return (
    <div className="stack">
      <div className="stat-strip">
        <div><span>Tarjetas activas</span><b>{list.filter(g => giftStatus(g)[0] === 'activa').length}</b></div>
        <div><span>Saldo pendiente por usar</span><b>{money(totalOut, S)}</b><small>es dinero que ya recibiste</small></div>
        <div><span>Emitido en total</span><b>{money(list.reduce((a, g) => a + g.initial, 0), S)}</b></div>
      </div>
      <div className="row end"><Btn variant="primary" icon={Plus} onClick={() => setF({ amount: 50000, customerId: '', expiresAt: '', note: '' })}>Emitir tarjeta de regalo</Btn></div>
      {f && <Card title="Nueva tarjeta de regalo">
        <div className="grid-2">
          <label className="field"><span>Valor ({S.currency})</span><input className="input" type="number" min="1000" step="1000" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
          <label className="field"><span>Cliente (opcional)</span><select className="input" value={f.customerId} onChange={e => setF({ ...f, customerId: e.target.value })}><option value="">Sin cliente</option>{state.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="field"><span>Vence (opcional)</span><input className="input" type="date" value={f.expiresAt} onChange={e => setF({ ...f, expiresAt: e.target.value })} /></label>
          <label className="field"><span>Nota interna</span><input className="input" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} placeholder="Regalo de cumpleaños, compensación…" /></label>
        </div>
        <p className="muted sm">El código se crea solo (16 caracteres, imposible de adivinar).</p>
        <div className="row end"><Btn onClick={() => setF(null)}>Cancelar</Btn><Btn variant="primary" onClick={create}>Emitir</Btn></div>
      </Card>}
      {list.length ? <Card pad={false}><div className="table-wrap"><table className="table">
        <thead><tr><th>Código</th><th>Estado</th><th>Cliente</th><th>Emitida</th><th className="r">Saldo</th></tr></thead>
        <tbody>{list.map(g => { const [stt, tone] = giftStatus(g); const c = state.customers.find(x => x.id === g.customerId); const isOpen = open === g.id; return (
          <React.Fragment key={g.id}>
            <tr onClick={() => setOpen(isOpen ? null : g.id)} className={isOpen ? 'sel' : ''}>
              <td><b className="mono">{isOpen ? g.code : last4(g.code)}</b></td><td><Badge tone={tone}>{stt}</Badge></td><td>{c?.name || <span className="muted">—</span>}</td><td className="muted">{fmtDate(g.createdAt)}</td>
              <td className="r"><b>{money(g.balance, S)}</b><div className="muted sm">de {money(g.initial, S)}</div></td>
            </tr>
            {isOpen && <tr className="gc-detail"><td colSpan={5}>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <Btn icon={Copy} onClick={() => navigator.clipboard?.writeText(g.code)}>Copiar código</Btn>
                {c?.phone && <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${(d => (d.length === 10 ? '57' + d : d))(c.phone.replace(/\D/g, ''))}?text=${encodeURIComponent(msg(g))}`}><MessageCircle size={15} />Enviar por WhatsApp</a>}
                {c?.email && <a className="btn" href={`mailto:${c.email}?subject=${encodeURIComponent('Tu tarjeta de regalo de ' + S.storeName)}&body=${encodeURIComponent(msg(g))}`}><Mail size={15} />Enviar por correo</a>}
                <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><input className="input num" style={{ width: 120 }} type="number" value={adj} onChange={e => setAdj(e.target.value)} placeholder="+20000 / -5000" aria-label="Ajustar saldo" /><Btn icon={Check} disabled={!Number(adj)} onClick={() => { const n = Math.round(Number(adj)); mutate(st => { const x = st.giftCards.find(y => y.id === g.id); x.balance = Math.max(0, x.balance + n); (x.uses ||= []).unshift({ at: new Date().toISOString(), amount: n, ref: 'Ajuste manual' }); }); setAdj(''); }}>Ajustar saldo</Btn></span>
                {g.active ? <Btn icon={Ban} variant="danger" onClick={() => mutate(st => { st.giftCards.find(y => y.id === g.id).active = false; })}>Desactivar</Btn> : <Btn onClick={() => mutate(st => { st.giftCards.find(y => y.id === g.id).active = true; })}>Reactivar</Btn>}
              </div>
              {g.note && <p className="muted sm">Nota: {g.note}</p>}
              <div className="gc-uses">{(g.uses || []).map((u, i) => <div key={i}><span className="muted">{fmtDate(u.at)}</span><span>{u.ref}</span><b className={u.amount < 0 ? 'warn' : 'ok-txt'}>{u.amount > 0 ? '+' : ''}{money(u.amount, S)}</b></div>)}</div>
            </td></tr>}
          </React.Fragment>
        ); })}</tbody></table></div></Card>
        : !f && <Card><Empty icon={Gift} title="Sin tarjetas de regalo" text="Emítelas para regalos, compensaciones o para vender saldo prepagado. Tus clientes las usan como pago." /></Card>}
    </div>
  );
}
