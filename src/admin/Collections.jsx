// Colecciones como en Shopify: manuales (eliges productos) o automáticas (reglas que se llenan solas),
// con foto, descripción, SEO y vista previa de los productos que entran.
import React, { useState } from 'react';
import { Plus, Trash2, Wand2, Hand, ExternalLink } from 'lucide-react';
import { useStore } from '../store.jsx';
import { uid } from '../seed.js';
import { useDirty, Card, PageHead, Btn, Badge, Empty, Combo } from '../ui.jsx';
import { RULE_FIELDS, OPS, isAuto, productsIn, inCollection } from '../commerce/collections.js';

const slugify = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export function CollectionList() {
  const { state } = useStore();
  return (
    <Card pad={false}>
      <div className="row between pad"><span className="muted sm">{state.collections.length} colecciones · las automáticas se actualizan solas cuando cambian tus productos.</span><a className="btn primary" href="#/productos/colecciones/nueva"><Plus size={16} />Crear colección</a></div>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Colección</th><th>Tipo</th><th>Productos</th><th>Condiciones</th></tr></thead>
        <tbody>{state.collections.map(c => { const ps = productsIn(state, c.id); const img = c.image || ps[0]?.image; return (
          <tr key={c.id} onClick={() => (location.hash = '#/productos/colecciones/' + c.id)}>
            <td><div className="prod">{img ? <img src={img} alt="" loading="lazy" /> : <span className="imp-noimg" />}<div><a className="row-link" href={'#/productos/colecciones/' + c.id} onClick={e => e.stopPropagation()}><b>{c.title}</b></a><div className="muted sm">/{c.id}</div></div></div></td>
            <td>{isAuto(c) ? <Badge tone="purple">automática</Badge> : <Badge>manual</Badge>}</td>
            <td>{ps.length}</td>
            <td className="muted sm">{isAuto(c) ? c.rules.map(r => `${RULE_FIELDS.find(f => f.id === r.field)?.label} ${OPS[r.op]}${r.field === 'sale' ? '' : ' ' + r.value}`).join(c.match === 'any' ? ' o ' : ' y ') : '—'}</td>
          </tr>
        ); })}</tbody>
      </table></div>
    </Card>
  );
}

export function CollectionEdit({ id }) {
  const { state, mutate } = useStore();
  const isNew = id === 'nueva';
  const orig = state.collections.find(c => c.id === id);
  const [c, setC] = useState(() => orig ? structuredClone(orig) : { id: '', title: '', description: '', image: '', rules: [], match: 'all', seoTitle: '', seoDesc: '' });
  const [manual, setManual] = useState(() => state.products.filter(p => orig && !isAuto(orig) && inCollection(state, p, orig.id)).map(p => p.id));
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState(false);
  const mark = useDirty([c, manual]);
  if (!isNew && !orig) return <div className="page"><Empty title="Colección no encontrada" /></div>;
  const auto = isAuto(c) || c.auto;
  const set = patch => { setC({ ...c, ...patch }); setSaved(false); };
  const preview = auto ? state.products.filter(p => { const tmp = { ...state, collections: [{ ...c, id: '__x', rules: c.rules.length ? c.rules : [{ field: 'title', op: 'eq', value: '\u0000' }] }] }; return inCollection(tmp, p, '__x'); }) : state.products.filter(p => manual.includes(p.id));
  const save = () => {
    if (!c.title.trim()) return;
    const cid = c.id || slugify(c.title) || uid('col');
    const clean = { ...c, id: cid, rules: auto ? c.rules.filter(r => r.field === 'sale' || String(r.value).trim() !== '') : [] };
    delete clean.auto;
    mutate(st => {
      const i = st.collections.findIndex(x => x.id === cid);
      if (i >= 0) st.collections[i] = clean; else st.collections.push(clean);
      if (!auto) for (const p of st.products) {
        const want = manual.includes(p.id);
        const extra = new Set(p.collections || []);
        if (want && p.collection !== cid) extra.add(cid); else extra.delete(cid);
        if (!want && p.collection === cid) { /* la colección principal se cambia desde la ficha */ }
        p.collections = [...extra];
      }
    });
    mark(); setSaved(true);
    if (isNew) location.hash = '#/productos/colecciones/' + cid;
  };
  const remove = () => {
    const n = state.products.filter(p => p.collection === c.id).length;
    if (n) return alert(`${n} productos tienen esta colección como principal. Cámbiales la colección antes de borrarla.`);
    if (!confirm('¿Borrar la colección?')) return;
    mutate(st => { st.collections = st.collections.filter(x => x.id !== c.id); st.products.forEach(p => { p.collections = (p.collections || []).filter(x => x !== c.id); }); });
    location.hash = '#/productos/colecciones';
  };
  const setRule = (i, patch) => set({ rules: c.rules.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const vendors = [...new Set(state.products.map(p => p.vendor).filter(Boolean))];
  const types = [...new Set(state.products.map(p => p.type).filter(Boolean))];
  const tags = [...new Set(state.products.flatMap(p => p.tags || []))];
  const hits = q.trim() ? state.products.filter(p => !manual.includes(p.id) && p.title.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  return (
    <div className="page">
      <PageHead back="#/productos/colecciones" title={isNew ? 'Crear colección' : c.title}
        actions={<>{!isNew && <Btn icon={Trash2} variant="danger" onClick={remove}>Borrar</Btn>}{!isNew && <a className="btn" href={'#/tienda/coleccion/' + c.id} target="_blank" rel="noreferrer"><ExternalLink size={15} />Ver en tienda</a>}<Btn variant="primary" onClick={save} disabled={!c.title.trim()}>{saved ? 'Guardado ✓' : 'Guardar'}</Btn></>} />
      <div className="grid-main">
        <div className="stack">
          <Card>
            <label className="field"><span>Título</span><input className="input" value={c.title} onChange={e => set({ title: e.target.value })} placeholder="Ofertas de verano" /></label>
            <label className="field"><span>Descripción</span><textarea className="input" rows={3} value={c.description || ''} onChange={e => set({ description: e.target.value })} /></label>
          </Card>
          <Card title="Tipo de colección">
            <div className="col-type">
              <button className={!auto ? 'on' : ''} onClick={() => set({ rules: [], auto: false })}><Hand size={18} /><b>Manual</b><span>Tú eliges los productos uno por uno.</span></button>
              <button className={auto ? 'on' : ''} onClick={() => set({ auto: true, rules: c.rules.length ? c.rules : [{ field: 'tag', op: 'eq', value: '' }] })}><Wand2 size={18} /><b>Automática</b><span>Entran solos los productos que cumplen las condiciones.</span></button>
            </div>
            {auto && <>
              <div className="row" style={{ gap: 8, margin: '14px 0 8px' }}><span className="sm">Deben cumplir</span><div className="ios-seg"><button className={c.match !== 'any' ? 'on' : ''} onClick={() => set({ match: 'all' })}>todas las condiciones</button><button className={c.match === 'any' ? 'on' : ''} onClick={() => set({ match: 'any' })}>cualquiera</button></div></div>
              {c.rules.map((r, i) => { const f = RULE_FIELDS.find(x => x.id === r.field) || RULE_FIELDS[0]; return (
                <div key={i} className="rule-row">
                  <select className="input" value={r.field} onChange={e => { const nf = RULE_FIELDS.find(x => x.id === e.target.value); setRule(i, { field: nf.id, op: nf.ops[0], value: '' }); }} aria-label="Campo">{RULE_FIELDS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                  <select className="input" value={r.op} onChange={e => setRule(i, { op: e.target.value })} aria-label="Condición">{f.ops.map(o => <option key={o} value={o}>{OPS[o]}</option>)}</select>
                  {r.field === 'sale' ? <span className="muted sm">tiene precio antes (tachado)</span>
                    : r.field === 'supplier' ? <select className="input" value={r.value} onChange={e => setRule(i, { value: e.target.value })} aria-label="Valor"><option value="">Elige…</option>{(state.suppliers || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                    : !f.num && { tag: tags, type: types, vendor: vendors }[r.field] ? <Combo value={r.value} options={{ tag: tags, type: types, vendor: vendors }[r.field]} onChange={v => setRule(i, { value: v })} placeholder="Elige o escribe" ariaLabel="Valor" />
                    : <input className="input" type={f.num ? 'number' : 'text'} value={r.value} onChange={e => setRule(i, { value: e.target.value })} aria-label="Valor" placeholder={f.num ? '100000' : ''} />}
                  <button className="icon-btn" aria-label="Quitar condición" onClick={() => set({ rules: c.rules.filter((_, k) => k !== i) })}><Trash2 size={15} /></button>
                </div>
              ); })}
              <datalist id="rl-tag">{tags.map(t => <option key={t} value={t} />)}</datalist>
              <datalist id="rl-type">{types.map(t => <option key={t} value={t} />)}</datalist>
              <datalist id="rl-vendor">{vendors.map(t => <option key={t} value={t} />)}</datalist>
              <Btn icon={Plus} onClick={() => set({ rules: [...c.rules, { field: 'tag', op: 'eq', value: '' }] })}>Otra condición</Btn>
            </>}
            {!auto && <div className="do-search" style={{ marginTop: 12 }}><input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar productos para agregar" aria-label="Buscar productos para agregar" />
              {hits.length > 0 && <div className="do-results">{hits.map(p => <button key={p.id} onClick={() => { setManual([...manual, p.id]); setQ(''); setSaved(false); }}><img src={p.image} alt="" /><span><b>{p.title}</b></span></button>)}</div>}
            </div>}
          </Card>
          <Card title={`Productos (${preview.length})`} pad={false}>
            {preview.length ? <table className="table"><tbody>{preview.map(p => (
              <tr key={p.id}><td><div className="prod"><img src={p.image} alt="" loading="lazy" /><div><b>{p.title}</b><div className="muted sm">{p.type || ''}</div></div></div></td><td><Badge tone={p.status === 'activo' ? 'green' : 'gray'}>{p.status}</Badge></td>
                <td className="r">{!auto && (p.collection === c.id ? <span className="muted sm">principal</span> : <button className="icon-btn" aria-label={'Quitar ' + p.title} onClick={() => { setManual(manual.filter(x => x !== p.id)); setSaved(false); }}><Trash2 size={15} /></button>)}</td></tr>
            ))}</tbody></table> : <p className="muted pad">{auto ? 'Ningún producto cumple las condiciones todavía.' : 'Agrega productos con el buscador.'}</p>}
          </Card>
        </div>
        <div className="stack">
          <Card title="Foto de la colección">
            {(c.image || preview[0]?.image) && <img className="col-img" src={c.image || preview[0]?.image} alt="" />}
            <input className="input" value={c.image || ''} onChange={e => set({ image: e.target.value })} placeholder="Enlace de la foto (si no, usa la del primer producto)" aria-label="Foto de la colección" />
          </Card>
          <Card title="Buscadores (SEO)">
            <label className="field"><span>Título SEO</span><input className="input" value={c.seoTitle || ''} onChange={e => set({ seoTitle: e.target.value })} placeholder={c.title} /></label>
            <label className="field"><span>Descripción SEO</span><textarea className="input" rows={2} value={c.seoDesc || ''} onChange={e => set({ seoDesc: e.target.value })} /></label>
          </Card>
        </div>
      </div>
    </div>
  );
}
