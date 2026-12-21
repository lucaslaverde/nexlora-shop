import React, { useState } from 'react';
import { Plus, Trash2, ArrowUp, ArrowDown, Image, BookOpen } from 'lucide-react';
import { useStore } from '../store.jsx';
import { UploadImage } from '../editor/Editor.jsx';
import Blog from './Blog.jsx';
import { Card, PageHead, Tabs, Btn, Soon, Empty } from '../ui.jsx';

export default function Content({ sub }) {
  const tab = sub || 'menus';
  return (
    <div className="page">
      <PageHead title="Contenido" />
      <Tabs className="subnav-tabs" value={tab} onChange={t => (location.hash = '#/contenido/' + t)} tabs={[{ id: 'menus', label: 'Menús' }, { id: 'archivos', label: 'Archivos' }, { id: 'blog', label: 'Blog' }, { id: 'metaobjetos', label: 'Metaobjetos' }]} />
      {tab === 'menus' && <Menus />}
      {tab === 'archivos' && <Files />}
      {tab === 'blog' && <Blog />}
      {tab === 'metaobjetos' && <MetaFields />}
    </div>
  );
}

function Menus() {
  const { state, mutate } = useStore();
  const menu = state.menus[0];
  const edit = fn => mutate(st => fn(st.menus[0].items));
  const links = [{ label: 'Inicio', link: '#/tienda' }, { label: 'Blog', link: '#/tienda/blog' }, ...state.collections.map(c => ({ label: c.title, link: '#/tienda/coleccion/' + c.id })), ...state.pages.filter(p => p.slug).map(p => ({ label: p.title, link: '#/tienda/p/' + p.slug }))];
  return (
    <Card title={menu.title} actions={<Btn icon={Plus} onClick={() => edit(it => it.push({ label: 'Nuevo enlace', link: '#/tienda' }))}>Agregar enlace</Btn>}>
      <p className="muted sm">Este menú aparece en el encabezado de la tienda.</p>
      {menu.items.map((m, i) => (
        <div key={i} className="menu-row">
          <input className="input" aria-label={`Texto del enlace ${i + 1}`} value={m.label} onChange={e => edit(it => { it[i].label = e.target.value; })} />
          <select className="input" aria-label={`Destino de «${m.label}»`} value={m.link} onChange={e => edit(it => { it[i].link = e.target.value; })}>
            {!links.find(l => l.link === m.link) && <option value={m.link}>{m.link}</option>}
            {links.map(l => <option key={l.link} value={l.link}>{l.label}</option>)}
          </select>
          <button className="icon-btn" title="Subir" disabled={i === 0} onClick={() => edit(it => { [it[i - 1], it[i]] = [it[i], it[i - 1]]; })}><ArrowUp size={16} /></button>
          <button className="icon-btn" title="Bajar" disabled={i === menu.items.length - 1} onClick={() => edit(it => { [it[i + 1], it[i]] = [it[i], it[i + 1]]; })}><ArrowDown size={16} /></button>
          <button className="icon-btn" title="Quitar" onClick={() => edit(it => { it.splice(i, 1); })}><Trash2 size={16} /></button>
        </div>
      ))}
    </Card>
  );
}

function Files() {
  const { state, mutate } = useStore();
  const [url, setUrl] = useState('');
  const add = () => { if (!url.trim()) return; mutate(st => st.files.unshift({ url: url.trim(), at: new Date().toISOString() })); setUrl(''); };
  const all = [...state.files.map(f => f.url), ...state.products.map(p => p.image).filter(Boolean)];
  return (
    <Card title="Biblioteca de archivos" actions={<div className="row"><input className="input" value={url} onChange={e => setUrl(e.target.value)} placeholder="Pega la URL de una imagen" /><Btn icon={Plus} onClick={add}>Agregar</Btn></div>}>
      <div className="row" style={{ gap: 8, marginBottom: 8 }}><UploadImage onDone={() => {}} label="Subir desde el equipo" /><span className="muted sm">Haz clic en una imagen para copiar su enlace. Se comprimen solas (WebP).</span></div>
      {all.length ? <div className="files">{[...new Set(all)].map(u => <button key={u} onClick={() => navigator.clipboard?.writeText(u)} title="Copiar enlace"><img src={u} alt="" /></button>)}</div> : <Empty icon={Image} title="Sin archivos" />}
    </Card>
  );
}

// Campos personalizados de producto (ficha técnica): defines los campos una vez y llenas el valor de
// cada producto en una tabla. Se muestran en la ficha del producto, en el bloque «Ficha técnica».
const TYPES = { texto: 'Texto', numero: 'Número', lista: 'Lista de opciones' };
function MetaFields() {
  const { state, mutate } = useStore();
  const used = [...new Set(state.products.flatMap(p => (p.specs || []).map(([k]) => k)))];
  const defs = state.metafields || used.map(name => ({ id: 'mf-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, type: 'texto' }));
  const [q, setQ] = useState('');
  const saveDefs = fn => mutate(st => { st.metafields ||= structuredClone(defs); fn(st.metafields); });
  const val = (p, name) => (p.specs || []).find(([k]) => k === name)?.[1] ?? '';
  const setVal = (pid, name, v) => mutate(st => {
    const p = st.products.find(x => x.id === pid); p.specs ||= [];
    const i = p.specs.findIndex(([k]) => k === name);
    if (v === '' || v == null) { if (i >= 0) p.specs.splice(i, 1); } else if (i >= 0) p.specs[i] = [name, v]; else p.specs.push([name, v]);
  });
  const rename = (i, name) => saveDefs(d => {
    const old = d[i].name; d[i].name = name;
    // También se renombra en los productos que ya lo tienen.
    mutate(st => { for (const p of st.products) for (const sp of p.specs || []) if (sp[0] === old) sp[0] = name; });
  });
  const list = state.products.filter(p => !q || p.title.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  return <>
    <Card title="Campos personalizados de producto" actions={<Btn icon={Plus} onClick={() => saveDefs(d => d.push({ id: 'mf-' + Date.now().toString(36), name: 'Campo nuevo', type: 'texto' }))}>Agregar campo</Btn>}>
      <p className="muted sm">Datos propios de cada producto: material, medidas, ingredientes, garantía, talla… Se muestran en la ficha del producto (bloque «Ficha técnica» de la plantilla de producto) solo cuando el producto tiene valor.</p>
      {!defs.length && <Empty title="Aún no tienes campos" text="Agrega el primero, por ejemplo «Material» o «Medidas»." />}
      {defs.map((d, i) => (
        <div key={d.id} className="menu-row">
          <input className="input" value={d.name} onChange={e => rename(i, e.target.value)} aria-label="Nombre del campo" />
          <select className="input" value={d.type} onChange={e => saveDefs(x => { x[i].type = e.target.value; })} aria-label="Tipo">{Object.entries(TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {d.type === 'lista' ? <input className="input" value={(d.options || []).join(', ')} placeholder="Opciones separadas por coma" onChange={e => saveDefs(x => { x[i].options = e.target.value.split(',').map(t => t.trim()).filter(Boolean); })} aria-label="Opciones" /> : <span className="muted sm">{state.products.filter(p => val(p, d.name) !== '').length} productos con valor</span>}
          <button className="icon-btn" title="Quitar campo (los valores quedan en los productos hasta que los borres)" onClick={() => saveDefs(x => { x.splice(i, 1); })}><Trash2 size={16} /></button>
        </div>
      ))}
    </Card>
    {!!defs.length && <Card title="Valores por producto" actions={<input className="input" style={{ width: 220 }} placeholder="Buscar producto…" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar producto" />}>
      <div className="table-wrap"><table className="table meta-table">
        <thead><tr><th>Producto</th>{defs.map(d => <th key={d.id}>{d.name}</th>)}</tr></thead>
        <tbody>{list.map(p => <tr key={p.id}><td><b>{p.title}</b></td>{defs.map(d => <td key={d.id}>
          {d.type === 'lista' ? <select className="input" value={val(p, d.name)} onChange={e => setVal(p.id, d.name, e.target.value)}><option value="">—</option>{(d.options || []).map(o => <option key={o}>{o}</option>)}</select>
            : <input className="input" type={d.type === 'numero' ? 'number' : 'text'} value={val(p, d.name)} onChange={e => setVal(p.id, d.name, e.target.value)} aria-label={d.name + ' de ' + p.title} />}
        </td>)}</tr>)}</tbody>
      </table></div>
      {state.products.length > list.length && <p className="muted sm">Mostrando {list.length} de {state.products.length}. Usa el buscador para encontrar los demás.</p>}
    </Card>}
  </>;
}
