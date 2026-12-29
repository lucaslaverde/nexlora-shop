// «Encuentra tu aroma»: encuesta corta de gustos → perfumes recomendados del catálogo.
// Cada producto se marca con etiquetas (floral, amaderado, citrico, oriental, fresco, gourmand,
// dia, noche, suave, intenso, mujer, hombre, unisex). Las respuestas quedan en el CRM como etiquetas
// «aroma:…» para mandar ofertas de lo que a cada persona le gusta.
import React, { useContext, useMemo, useState } from 'react';
import { useStore } from '../store.jsx';
import { ensureContact } from '../crm/engine.js';
import { rpc, publicSlug } from '../server/client.js';
import { ProductCard, EditCtx } from './registry.jsx';

export const SCENT_QUESTIONS = [
  { id: 'para', q: '¿Para quién es?', multi: false, opts: [['mujer', 'Para ella', '🌷'], ['hombre', 'Para él', '🌲'], ['unisex', 'Me da igual', '✨']] },
  { id: 'familia', q: '¿Qué aromas te gustan?', hint: 'Elige hasta dos.', multi: 2, opts: [['floral', 'Flores', '🌸'], ['citrico', 'Cítricos', '🍋'], ['amaderado', 'Maderas', '🪵'], ['oriental', 'Especiados y ámbar', '🕯️'], ['gourmand', 'Dulces (vainilla, café)', '🍯'], ['fresco', 'Frescos y acuáticos', '🌊']] },
  { id: 'momento', q: '¿Cuándo lo vas a usar?', multi: false, opts: [['dia', 'De día, a diario', '☀️'], ['noche', 'De noche y salidas', '🌙'], ['ambos', 'Para todo', '🔁']] },
  { id: 'intensidad', q: '¿Qué tan fuerte lo prefieres?', multi: false, opts: [['suave', 'Suave, cerca de la piel', '🫧'], ['media', 'Normal', '🙂'], ['intenso', 'Que se note y dure', '🔥']] },
];

// Puntaje: la familia pesa más; «para quién» descarta lo que no corresponde.
export function scentMatch(products, a) {
  const has = (p, t) => (p.tags || []).map(x => String(x).toLowerCase()).includes(t);
  return products.filter(p => p.status !== 'borrador' && p.status !== 'archivado').map(p => {
    if (a.para && a.para !== 'unisex' && !has(p, a.para) && !has(p, 'unisex')) return null;
    let n = 0;
    for (const f of a.familia || []) if (has(p, f)) n += 3;
    if (a.momento && a.momento !== 'ambos' && has(p, a.momento)) n += 1;
    if (a.momento === 'ambos' && has(p, 'dia') && has(p, 'noche')) n += 1;
    if (a.intensidad && a.intensidad !== 'media' && has(p, a.intensidad)) n += 1;
    if (a.intensidad === 'media' && !has(p, 'suave') && !has(p, 'intenso')) n += 1;
    return n > 0 ? { p, n } : null;
  }).filter(Boolean).sort((x, y) => y.n - x.n || (y.p.sold || 0) - (x.p.sold || 0)).map(x => x.p);
}

function ScentQuiz({ s }) {
  const { state, mutate, server } = useStore();
  const { editing } = useContext(EditCtx);
  const [i, setI] = useState(0);
  const [a, setA] = useState({});
  const [mail, setMail] = useState({ name: '', email: '', ok: false, sent: false, err: '' });
  const Q = SCENT_QUESTIONS;
  const done = i >= Q.length;
  const recs = useMemo(() => (done ? scentMatch(state.products, a).slice(0, s.count || 3) : []), [done, a, state.products, s.count]);
  const pick = (q, v) => {
    if (!q.multi) { setA(x => ({ ...x, [q.id]: v })); setTimeout(() => setI(n => n + 1), 220); return; }
    setA(x => { const cur = x[q.id] || []; const next = cur.includes(v) ? cur.filter(y => y !== v) : [...cur, v].slice(-q.multi); return { ...x, [q.id]: next }; });
  };
  const tags = () => ['aroma-quiz', ...(a.familia || []).map(f => 'aroma:' + f), a.momento && 'uso:' + a.momento, a.intensidad && 'intensidad:' + a.intensidad, a.para && 'para:' + a.para].filter(Boolean);
  const save = e => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(mail.email)) return setMail(m => ({ ...m, err: 'Revisa tu correo.' }));
    if (!mail.ok) return setMail(m => ({ ...m, err: 'Marca la casilla para recibir tus recomendaciones.' }));
    const summary = tags().join(', ');
    if (server?.mode === 'public') rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'contacto', p_data: { formId: 'aroma-quiz', data: { nombre: mail.name, correo: mail.email, gustos: summary }, page: location.hash.slice(0, 120), name: mail.name } }).catch(() => {});
    else mutate(st => { ensureContact(st, { name: mail.name, email: mail.email, tags: tags(), marketing: true, source: 'Encuesta de aromas', fields: { aromas: summary } }); });
    setMail(m => ({ ...m, sent: true, err: '' }));
  };
  const restart = () => { setI(0); setA({}); };
  if (editing) return <div className="sf-wrap"><div className="sf-scent"><div className="sf-scent-head"><small>{s.eyebrow}</small><h2 className="sf-h2">{s.title}</h2><p>{s.text}</p></div><div className="sf-img-ph" style={{ minHeight: 140 }}>🌸 4 preguntas → perfumes recomendados. En la tienda se responde aquí mismo.</div></div></div>;
  const q = Q[i];
  return (
    <div className="sf-wrap">
      <div className="sf-scent" style={s.image ? { '--scent-img': `url("${new URL(s.image, document.baseURI).href}")` } : undefined}>
        <div className="sf-scent-head">
          {s.eyebrow && <small>{s.eyebrow}</small>}
          <h2 className="sf-h2">{done ? (recs.length ? 'Tus aromas ideales' : 'Aún no tenemos uno así') : s.title}</h2>
          {!done && <p>{s.text}</p>}
          <div className="sf-scent-bar" aria-hidden="true"><i style={{ width: `${(Math.min(i, Q.length) / Q.length) * 100}%` }} /></div>
        </div>
        {!done ? (
          <div className="sf-scent-q" key={q.id}>
            <p className="sf-scent-n">Pregunta {i + 1} de {Q.length}</p>
            <h3>{q.q}</h3>{q.hint && <p className="sf-muted sf-small">{q.hint}</p>}
            <div className="sf-scent-opts" role="group" aria-label={q.q}>
              {q.opts.map(([v, label, icon]) => {
                const on = q.multi ? (a[q.id] || []).includes(v) : a[q.id] === v;
                return <button type="button" key={v} className={on ? 'on' : ''} aria-pressed={on} onClick={() => pick(q, v)}><span>{icon}</span>{label}</button>;
              })}
            </div>
            <div className="sf-scent-nav">
              {i > 0 && <button type="button" className="sf-btn ghost" onClick={() => setI(n => n - 1)}>Atrás</button>}
              {q.multi && <button type="button" className="sf-btn" disabled={!(a[q.id] || []).length} onClick={() => setI(n => n + 1)}>Siguiente</button>}
            </div>
          </div>
        ) : (
          <div className="sf-scent-res">
            <p className="sf-scent-sum">{(a.familia || []).map(f => Q[1].opts.find(o => o[0] === f)?.[1]).join(' + ')} · {Q[2].opts.find(o => o[0] === a.momento)?.[1]} · {Q[3].opts.find(o => o[0] === a.intensidad)?.[1]}</p>
            {recs.length ? <div className="sf-grid sf-scent-grid">{recs.map(p => <ProductCard key={p.id} p={p} />)}</div>
              : <p>Escríbenos y te conseguimos uno con ese perfil: trabajamos por encargo.</p>}
            {mail.sent ? <p className="sf-scent-ok">✓ Listo, {mail.name || 'gracias'}. Te avisaremos cuando llegue algo con tu perfil.</p> : (
              <form className="sf-scent-mail" onSubmit={save}>
                <b>{s.mailTitle}</b>
                <div className="sf-row"><input className="sf-input" placeholder="Tu nombre" aria-label="Tu nombre" value={mail.name} onChange={e => setMail(m => ({ ...m, name: e.target.value }))} /><input className="sf-input" type="email" placeholder="Tu correo" aria-label="Tu correo" value={mail.email} onChange={e => setMail(m => ({ ...m, email: e.target.value }))} /></div>
                <label className="sf-small"><input type="checkbox" checked={mail.ok} onChange={e => setMail(m => ({ ...m, ok: e.target.checked }))} /> Acepto recibir recomendaciones y ofertas por correo.</label>
                {mail.err && <p className="sf-err" role="alert">{mail.err}</p>}
                <button className="sf-btn">Guardar mis gustos</button>
              </form>
            )}
            <button type="button" className="sf-scent-again" onClick={restart}>Volver a empezar</button>
          </div>
        )}
      </div>
    </div>
  );
}

export const SCENT_SECTIONS = {
  'scent-quiz': {
    name: 'Encuesta: encuentra tu aroma', cat: 'Marketing', C: ScentQuiz,
    fields: [{ key: 'eyebrow', label: 'Antetítulo', type: 'text' }, { key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' }, { key: 'image', label: 'Foto de fondo', type: 'image' }, { key: 'count', label: 'Perfumes a recomendar', type: 'number' }, { key: 'mailTitle', label: 'Texto para guardar los gustos', type: 'text' }],
    defaults: { eyebrow: 'Test de 30 segundos', title: 'Encuentra tu aroma', text: 'Responde 4 preguntas y te decimos qué perfumes van contigo.', image: '', count: 3, mailTitle: '¿Te avisamos cuando lleguen perfumes con tu perfil?' },
  },
};
