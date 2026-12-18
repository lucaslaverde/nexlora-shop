// Tienda online → Secciones: editar la página desde el menú, como en Shopify, pero con listas de iPhone.
// Lista de secciones (encabezado, contenido y pie) → tocas una → ajustas sus campos; a la derecha
// ves la tienda real en un teléfono o un computador. Nada sale al público hasta que tocas «Publicar».
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, ChevronLeft, ChevronUp, ChevronDown, Eye, EyeOff, Plus, Trash2, Copy, Smartphone, Monitor, ExternalLink, Search } from 'lucide-react';
import { useStore, fmtDate } from '../store.jsx';
import { SECTIONS } from '../sections/registry.jsx';
import { newSection } from './OnlineStore.jsx';
import { FieldInput, ItemsField, OffBtn } from '../editor/Editor.jsx';
import { canHide, STYLE_FIELDS } from '../sections/registry.jsx';
import { scanCode } from '../community/code.jsx';
import { uid } from '../seed.js';

// Ícono y color por tipo de sección (como los íconos de Ajustes).
const LOOK = {
  announcement: ['📣', '#ff9500'], header: ['🧭', '#8e8e93'], hero: ['🖼️', '#007aff'], featured: ['🛍️', '#34c759'], 'collection-tiles': ['🗂️', '#5856d6'],
  'image-text': ['📰', '#30b0c7'], features: ['✨', '#ffcc00'], testimonials: ['💬', '#32ade6'], faq: ['❓', '#af52de'], newsletter: ['✉️', '#ff2d55'],
  countdown: ['⏱️', '#ff3b30'], cta: ['👉', '#007aff'], gallery: ['🌄', '#34c759'], logos: ['🏷️', '#636366'], 'rich-text': ['📝', '#a2845e'], video: ['🎬', '#ff3b30'],
  footer: ['⬇️', '#8e8e93'], 'custom-code': ['🧩', '#1c1c1e'], community: ['🧑‍💻', '#636366'], 'tier-promo': ['🔥', '#ff9500'], pyramid: ['🔺', '#af52de'], steps: ['👣', '#5ac8fa'],
  'store-card': ['🏬', '#34c759'], 'faq-cats': ['📚', '#5856d6'], 'game-embed': ['🎡', '#ff2d55'],
};
const look = t => LOOK[t] || ['▫️', '#8e8e93'];
const HEAD = ['announcement', 'header']; const FOOT = ['footer'];
const summary = s => { const v = s.settings || {}; return String(v.title || v.text || v.logo || v.eyebrow || '').replace(/<[^>]+>/g, '').slice(0, 60); };

export default function Sections({ pageId }) {
  const { state, mutate } = useStore();
  const pages = state.pages;
  const page = pages.find(p => p.id === pageId) || pages.find(p => p.kind === 'inicio') || pages[0];
  const [sel, setSel] = useState(null);
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState(false);
  const [device, setDevice] = useState('telefono');
  const [frameKey, setFrameKey] = useState(0);
  const deskRef = useRef(null);
  const [desk, setDesk] = useState({ k: 1, h: 700 });
  useEffect(() => {
    const el = deskRef.current; if (!el) return;
    const fit = () => setDesk({ k: Math.min(1, el.clientWidth / 1400), h: el.clientHeight });
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [device]);
  const [msg, setMsg] = useState('');
  const sections = page?.sections || [];
  const dirty = JSON.stringify(sections) !== JSON.stringify(page?.published?.sections || []);

  // La vista previa se recarga sola poco después de cada cambio.
  const sig = useMemo(() => JSON.stringify(sections) + JSON.stringify(state.theme), [sections, state.theme]);
  useEffect(() => { const t = setTimeout(() => setFrameKey(k => k + 1), 700); return () => clearTimeout(t); }, [sig]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 2600); return () => clearTimeout(t); }, [msg]);
  if (!page) return <div className="page"><p className="muted">No hay páginas.</p></div>;

  const save = next => mutate(st => { st.pages.find(p => p.id === page.id).sections = next; });
  const setSec = (id, fn) => save(sections.map(s => (s.id === id ? (() => { const c = structuredClone(s); fn(c); return c; })() : s)));
  const ops = {
    move: (id, d) => { const i = sections.findIndex(s => s.id === id); const j = i + d; if (j < 0 || j >= sections.length) return; const n = [...sections]; [n[i], n[j]] = [n[j], n[i]]; save(n); },
    hide: id => setSec(id, s => { s.hidden = !s.hidden; }),
    dup: id => { const i = sections.findIndex(s => s.id === id); const c = { ...structuredClone(sections[i]), id: uid('s') }; const n = [...sections]; n.splice(i + 1, 0, c); save(n); },
    del: id => { if (!confirm('¿Eliminar esta sección?')) return; save(sections.filter(s => s.id !== id)); setSel(null); },
    add: type => {
      const s = newSection(type); const n = [...sections];
      const footAt = n.findIndex(x => FOOT.includes(x.type));
      n.splice(HEAD.includes(type) ? 0 : footAt >= 0 ? footAt : n.length, 0, s);
      save(n); setAdding(false); setSel(s.id);
    },
  };
  const publish = () => {
    const bad = sections.find(s => s.type === 'custom-code' && !s.hidden && !scanCode(s.settings).ok);
    if (bad) { setSel(bad.id); setMsg('No se publicó: un bloque de código no pasa la revisión de seguridad.'); return; }
    mutate(st => {
      const p = st.pages.find(x => x.id === page.id);
      if (p.published) p.versions = [{ at: p.published.at, sections: p.published.sections }, ...(p.versions || [])].slice(0, 15);
      p.published = { sections: structuredClone(p.sections), at: new Date().toISOString() };
    });
    setMsg('¡Publicado! Tus clientes ya ven los cambios.');
  };
  const discard = () => { if (confirm('¿Descartar los cambios sin publicar?')) save(structuredClone(page.published?.sections || [])); };

  const s = sections.find(x => x.id === sel);
  const groups = [
    ['Encabezado', sections.filter(x => HEAD.includes(x.type))],
    ['Contenido de la página', sections.filter(x => !HEAD.includes(x.type) && !FOOT.includes(x.type))],
    ['Pie de página', sections.filter(x => FOOT.includes(x.type))],
  ];
  const previewPath = '#/vista-previa' + (page.slug ? '/p/' + page.slug : '');

  return (
    <div className="page">
      <div className="ios-split">
        <div>
          {!s ? (
            <>
              <h1 className="ios-title">Secciones</h1>
              <p className="muted" style={{ margin: '0 4px 12px' }}>Toca una sección para cambiar textos, fotos y botones. Muévelas con las flechas. A la derecha ves cómo queda.</p>
              <div className="ios-seg" role="tablist" aria-label="Página">
                {pages.map(p => <button key={p.id} className={p.id === page.id ? 'on' : ''} onClick={() => { setSel(null); location.hash = '#/tienda-online/secciones/' + p.id; }}>{p.title}</button>)}
              </div>
              <div className="ios-list" style={{ marginTop: 14 }}>
                <div className="ios-pub">
                  <span className={'ios-dotlive' + (dirty ? ' draft' : '')}><i />{dirty ? 'Tienes cambios sin publicar' : `Publicado${page.published?.at ? ' · ' + fmtDate(page.published.at) : ''}`}</span>
                  <span className="row">
                    {dirty && <button className="btn" onClick={discard}>Descartar</button>}
                    <button className="btn primary" disabled={!dirty} onClick={publish}>Publicar</button>
                  </span>
                </div>
              </div>
              {msg && <p className="muted" role="status" style={{ margin: '8px 6px 0' }}>{msg}</p>}
              {groups.map(([title, list]) => (
                <React.Fragment key={title}>
                  <div className="ios-nav"><div className="ios-group-h">{title}</div>{title === 'Contenido de la página' && <button className="ios-back" style={{ marginRight: 8 }} onClick={() => setEdit(!edit)}>{edit ? 'Listo' : 'Ordenar'}</button>}</div>
                  <div className="ios-list">
                    {list.map(x => {
                      const [ic, color] = look(x.type);
                      return (
                        <div key={x.id} className={'ios-row' + (x.hidden ? ' off' : '')} role="button" tabIndex={0} onClick={() => !edit && setSel(x.id)} onKeyDown={e => e.key === 'Enter' && setSel(x.id)}>
                          <span className="ios-ic" style={{ background: color }}>{ic}</span>
                          <span className="ios-row-t"><b>{SECTIONS[x.type]?.name || x.type}</b><small>{x.hidden ? 'Oculta' : summary(x) || ' '}</small></span>
                          {edit && title === 'Contenido de la página' ? (
                            <span className="row" onClick={e => e.stopPropagation()}>
                              <button className="ios-mini" aria-label="Subir" onClick={() => ops.move(x.id, -1)}><ChevronUp size={16} /></button>
                              <button className="ios-mini" aria-label="Bajar" onClick={() => ops.move(x.id, 1)}><ChevronDown size={16} /></button>
                              <button className="ios-mini red" aria-label="Eliminar" onClick={() => ops.del(x.id)}><Trash2 size={14} /></button>
                            </span>
                          ) : (
                            <>
                              <button className="ios-mini" aria-label={x.hidden ? 'Mostrar' : 'Ocultar'} title={x.hidden ? 'Mostrar' : 'Ocultar'} onClick={e => { e.stopPropagation(); ops.hide(x.id); }}>{x.hidden ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                              <ChevronRight size={18} className="ios-chev" />
                            </>
                          )}
                        </div>
                      );
                    })}
                    {title === 'Contenido de la página' && (
                      <button className="ios-row ios-add" onClick={() => setAdding(true)}><span className="ios-ic"><Plus size={18} /></span><span className="ios-row-t"><b>Agregar sección</b></span></button>
                    )}
                    {!list.length && title !== 'Contenido de la página' && <div className="ios-row" style={{ cursor: 'default' }}><span className="ios-row-t"><small>Sin secciones</small></span></div>}
                  </div>
                </React.Fragment>
              ))}
              <p className="muted sm" style={{ margin: '14px 6px' }}>¿Prefieres editar sobre la página? <a className="link" href={'#/editor/' + page.id}>Abrir el editor visual</a></p>
            </>
          ) : (
            <SectionDetail s={s} back={() => setSel(null)} setSec={setSec} ops={ops} />
          )}
        </div>
        <div className="ios-preview">
          <div className="ios-seg">
            <button className={device === 'telefono' ? 'on' : ''} onClick={() => setDevice('telefono')}><Smartphone size={14} style={{ verticalAlign: -2 }} /> Teléfono</button>
            <button className={device === 'pc' ? 'on' : ''} onClick={() => setDevice('pc')}><Monitor size={14} style={{ verticalAlign: -2 }} /> Computador</button>
            <a className="btn" href={'#/tienda' + (page.slug ? '/p/' + page.slug : '')} target="_blank" rel="noreferrer" style={{ height: 30, marginLeft: 6 }}><ExternalLink size={14} /> Ver en vivo</a>
          </div>
          <div className={device === 'telefono' ? 'ios-phone' : 'ios-desk'} ref={device === 'telefono' ? undefined : deskRef}>
            <iframe key={frameKey} title="Vista previa de la página" src={location.pathname + location.search + previewPath}
              style={device === 'telefono' ? undefined : { width: 1400, height: desk.h / desk.k, transform: `scale(${desk.k})`, transformOrigin: '0 0' }} />
          </div>
        </div>
      </div>
      {adding && <AddSheet onPick={ops.add} close={() => setAdding(false)} />}
    </div>
  );
}

function SectionDetail({ s, back, setSec, ops }) {
  const def = SECTIONS[s.type] || { fields: [] };
  const [ic, color] = look(s.type);
  const set = (k, v) => setSec(s.id, x => { x.settings[k] = v; });
  const simple = def.fields.filter(f => f.type !== 'items');
  const lists = def.fields.filter(f => f.type === 'items');
  return (
    <>
      <div className="ios-nav"><button className="ios-back" onClick={back}><ChevronLeft size={20} />Secciones</button></div>
      <div className="row" style={{ gap: 12, margin: '4px 4px 14px' }}>
        <span className="ios-ic" style={{ background: color, width: 44, height: 44, fontSize: 22, borderRadius: 12 }}>{ic}</span>
        <div><h1 className="ios-title" style={{ margin: 0 }}>{def.name || s.type}</h1>{def.desc && <p className="muted sm" style={{ margin: 0 }}>{def.desc}</p>}</div>
      </div>
      <div className="ios-list">
        <div className="ios-field inline"><span style={{ color: 'var(--text)', fontWeight: 500, fontSize: 15 }}>Mostrar en la página</span>
          <button className={'toggle' + (!s.hidden ? ' on' : '')} role="switch" aria-checked={!s.hidden} onClick={() => ops.hide(s.id)}><i /></button></div>
      </div>
      {simple.length > 0 && <><div className="ios-group-h">Contenido</div>
        <div className="ios-list">
          {simple.map(f => (
            <label key={f.key} className={'ios-field' + (f.type === 'toggle' ? ' inline' : '') + ((s.settings._off || []).includes(f.key) ? ' is-off' : '')}>
              <span>{f.label}{canHide(f) && <OffBtn off={(s.settings._off || []).includes(f.key)} label={f.label} onClick={() => { const o = s.settings._off || []; set('_off', o.includes(f.key) ? o.filter(x => x !== f.key) : [...o, f.key]); }} />}</span>
              <FieldInput f={f} value={s.settings[f.key]} onChange={v => set(f.key, v)} />
            </label>
          ))}
        </div></>}
      {lists.map(f => (
        <React.Fragment key={f.key}>
          <div className="ios-group-h">{f.label}</div>
          <div className="ios-list" style={{ padding: 12 }}><ItemsField f={f} items={s.settings[f.key]} onChange={v => set(f.key, v)} /></div>
        </React.Fragment>
      ))}
      <div className="ios-group-h">Estilo (colores, imágenes y espacios)</div>
      <div className="ios-list">
        {STYLE_FIELDS.map(f => (
          <label key={f.key} className={'ios-field' + (f.type === 'toggle' ? ' inline' : '')}>
            <span>{f.label}</span>
            <FieldInput f={f} value={s.settings[f.key]} onChange={v => set(f.key, v)} />
          </label>
        ))}
      </div>
      <div className="ios-group-h">Acciones</div>
      <div className="ios-list">
        <button className="ios-row" onClick={() => ops.move(s.id, -1)}><span className="ios-ic" style={{ background: '#8e8e93' }}><ChevronUp size={18} /></span><span className="ios-row-t"><b>Subir</b></span></button>
        <button className="ios-row" onClick={() => ops.move(s.id, 1)}><span className="ios-ic" style={{ background: '#8e8e93' }}><ChevronDown size={18} /></span><span className="ios-row-t"><b>Bajar</b></span></button>
        <button className="ios-row" onClick={() => ops.dup(s.id)}><span className="ios-ic" style={{ background: '#007aff' }}><Copy size={16} /></span><span className="ios-row-t"><b>Duplicar</b></span></button>
        <button className="ios-row" onClick={() => ops.del(s.id)} style={{ color: 'var(--danger)' }}><span className="ios-ic" style={{ background: '#ff3b30' }}><Trash2 size={16} /></span><span className="ios-row-t"><b>Eliminar sección</b></span></button>
      </div>
    </>
  );
}

function AddSheet({ onPick, close }) {
  const [q, setQ] = useState('');
  const cats = {};
  for (const [type, d] of Object.entries(SECTIONS)) {
    if (HEAD.includes(type) || FOOT.includes(type)) continue;
    if (q && !(d.name + ' ' + (d.cat || '')).toLowerCase().includes(q.toLowerCase())) continue;
    (cats[d.cat || 'Otras'] ||= []).push([type, d]);
  }
  return (
    <>
      <div className="ios-sheet-bg" onClick={close} />
      <div className="ios-sheet" role="dialog" aria-label="Agregar sección">
        <div className="ios-grab" />
        <div className="ios-nav"><b style={{ fontSize: 17 }}>Agregar sección</b><button className="ios-back" onClick={close}>Cerrar</button></div>
        <label className="row" style={{ background: 'var(--fill)', borderRadius: 11, padding: '0 10px', gap: 6 }}><Search size={16} className="muted" /><input className="input" style={{ background: 'none', boxShadow: 'none' }} placeholder="Buscar" value={q} onChange={e => setQ(e.target.value)} autoFocus /></label>
        {Object.entries(cats).map(([cat, list]) => (
          <React.Fragment key={cat}>
            <div className="ios-group-h">{cat}</div>
            <div className="ios-list">
              {list.map(([type, d]) => { const [ic, color] = look(type); return (
                <button key={type} className="ios-row" onClick={() => onPick(type)}><span className="ios-ic" style={{ background: color }}>{ic}</span><span className="ios-row-t"><b>{d.name}</b>{d.desc && <small>{d.desc}</small>}</span><Plus size={18} style={{ color: 'var(--brand)' }} /></button>
              ); })}
            </div>
          </React.Fragment>
        ))}
      </div>
    </>
  );
}
