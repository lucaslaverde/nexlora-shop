import React, { useState } from 'react';
import { Plus, Upload, Download, Gift, Truck, Sparkles, Trash2 } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { uid } from '../seed.js';
import { writeProduct } from '../ai/features.js';
import VariantsEditor from './Variants.jsx';
import { hasVariants, totalStock, priceRange, variantLabel } from '../commerce/pricing.js';
import { useAi, AiButton, AiGate, AiError } from '../ai/AiBits.jsx';
import { Toggle } from '../ui.jsx';
import IndexFilters, { opt } from './IndexFilters.jsx';
import WaitList from './WaitList.jsx';
import ProductMedia from './ProductMedia.jsx';
import BulkEditor from './BulkEditor.jsx';
import ImportProducts from './ImportProducts.jsx';
import { productsCsv, download } from './csv.js';
import { Card, Badge, PageHead, Tabs, Btn, LinkBtn, Field, Soon, Empty, statusTone } from '../ui.jsx';

const SUBTABS = [{ id: 'todos', label: 'Productos' }, { id: 'colecciones', label: 'Colecciones' }, { id: 'inventario', label: 'Inventario' }, { id: 'tarjetas', label: 'Tarjetas de regalo' }];
const slugify = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export default function Products({ sub }) {
  const [imp, setImp] = useState(false);
  if (sub === 'masivo') return <BulkEditor />;
  if (sub && !['colecciones', 'inventario', 'tarjetas'].includes(sub)) return <ProductEdit id={sub} />;
  const tab = sub || 'todos';
  return (
    <div className="page">
      <PageHead title="Productos" actions={<><LinkBtn href="#/productos/masivo">Editar en masa</LinkBtn><Btn icon={Upload} onClick={() => setImp(true)}>Importar</Btn><Btn icon={Download} onClick={() => exportCsv()}>Exportar</Btn><LinkBtn variant="primary" icon={Plus} href="#/productos/nuevo">Agregar producto</LinkBtn></>} />
      <Tabs className="subnav-tabs" value={tab} onChange={t => (location.hash = '#/productos' + (t === 'todos' ? '' : '/' + t))} tabs={SUBTABS} />
      {imp && <ImportProducts onClose={() => setImp(false)} />}
      {tab === 'todos' && <ProductList />}
      {tab === 'colecciones' && <Collections />}
      {tab === 'inventario' && <Inventory />}
      {tab === 'tarjetas' && <Card><Soon icon={Gift} title="Tarjetas de regalo" text="Vende saldo prepagado con código único y saldo consultable." /></Card>}
    </div>
  );
}

let exportCsv = () => {};

function ProductList() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const [sel, setSel] = useState([]);
  const [open, setOpen] = useState([]);
  const sup = id => (state.suppliers || []).find(x => x.id === id);
  const col = id => state.collections.find(c => c.id === id);
  exportCsv = () => download(sel.length ? 'productos-seleccionados.csv' : 'productos.csv', productsCsv(state, sel.length ? state.products.filter(p => sel.includes(p.id)) : state.products));

  const bulk = st => { mutate(s => s.products.forEach(p => { if (sel.includes(p.id)) p.status = st; })); setSel([]); };
  const [act, setAct] = useState(null); const [actVal, setActVal] = useState('');
  const runAct = () => {
    const tags = actVal.split(',').map(t => t.trim()).filter(Boolean);
    mutate(s => s.products.forEach(p => {
      if (!sel.includes(p.id)) return;
      if (act === 'addTags') p.tags = [...new Set([...(p.tags || []), ...tags])];
      if (act === 'removeTags') p.tags = (p.tags || []).filter(t => !tags.includes(t));
      if (act === 'collection' && actVal) p.collection = actVal;
      if (act === 'supplier') p.supplierId = actVal || undefined;
    }));
    setAct(null); setActVal(''); setSel([]);
  };
  const duplicate = () => { mutate(s => { for (const id of sel) { const p = s.products.find(x => x.id === id); if (!p) continue; const c = structuredClone(p); c.id = uid('p'); c.title = p.title + ' (copia)'; c.slug = p.slug + '-copia-' + c.id.slice(-4); c.status = 'borrador'; c.sku = p.sku ? p.sku + '-C' : ''; c.variants = c.variants?.map(v => ({ ...v, id: uid('v'), sku: v.sku ? v.sku + '-C' : '' })); s.products.unshift(c); } }); setSel([]); };
  const del = () => { if (confirm(`¿Eliminar ${sel.length} producto${sel.length === 1 ? '' : 's'}? No se puede deshacer.`)) { mutate(s => { s.products = s.products.filter(p => !sel.includes(p.id)); }); setSel([]); } };
  const stockLevel = p => { const n = totalStock(p); return n <= 0 ? 'agotado' : n < 10 ? 'bajo' : 'ok'; };
  const margin = p => (p.price > 0 ? Math.round(((p.price - (p.cost || 0)) / p.price) * 100) : 0);
  const prices = [...state.products.map(p => p.price)].sort((a, b) => a - b);
  const t1 = prices[Math.floor(prices.length / 3)] || 0, t2 = prices[Math.floor(prices.length * 2 / 3)] || 0;
  const filters = [
    { key: 'status', label: 'Estado', options: opt(() => ['activo', 'borrador', 'archivado'], v => ({ activo: 'Activo', borrador: 'Borrador', archivado: 'Archivado' }[v])), test: (p, v) => v.includes(p.status) },
    { key: 'supplier', label: 'Proveedor', options: () => [...(state.suppliers || []).map(x => ({ value: x.id, label: x.name, dot: x.color })), { value: '_none', label: 'Sin proveedor' }], test: (p, v) => v.includes(p.supplierId || '_none') },
    { key: 'type', label: 'Tipo de producto', options: opt(() => state.products.map(p => p.type)), test: (p, v) => v.includes(p.type) },
    { key: 'vendor', label: 'Marca', options: opt(() => state.products.map(p => p.vendor)), test: (p, v) => v.includes(p.vendor) },
    { key: 'collection', label: 'Colección', options: () => state.collections.map(c => ({ value: c.id, label: c.title })), test: (p, v) => v.includes(p.collection) },
    { key: 'tags', label: 'Etiquetas', options: opt(() => state.products.flatMap(p => p.tags || [])), test: (p, v) => v.some(t => (p.tags || []).includes(t)) },
    { key: 'stock', label: 'Inventario', single: true, options: () => [{ value: 'ok', label: 'En stock (10 o más)' }, { value: 'bajo', label: 'Stock bajo (menos de 10)' }, { value: 'agotado', label: 'Agotado' }], test: (p, v) => v.includes(stockLevel(p)) },
    { key: 'price', label: 'Precio', single: true, options: () => [{ value: 'a', label: `Hasta ${money(t1, S)}` }, { value: 'b', label: `${money(t1, S)} – ${money(t2, S)}` }, { value: 'c', label: `Más de ${money(t2, S)}` }], test: (p, v) => v.includes(p.price <= t1 ? 'a' : p.price <= t2 ? 'b' : 'c') },
    { key: 'margin', label: 'Margen', single: true, options: () => [{ value: 'low', label: 'Bajo (menos de 40%)' }, { value: 'mid', label: 'Medio (40 a 60%)' }, { value: 'high', label: 'Alto (más de 60%)' }], test: (p, v) => v.includes(margin(p) < 40 ? 'low' : margin(p) <= 60 ? 'mid' : 'high') },
    { key: 'variants', label: 'Variantes', single: true, options: () => [{ value: 'si', label: 'Con variantes' }, { value: 'no', label: 'Sin variantes' }], test: (p, v) => v.includes(hasVariants(p) ? 'si' : 'no') },
  ];
  const sorts = [
    { key: 'title', label: 'Título', get: p => p.title, asc: 'A-Z', desc: 'Z-A', dir: 'asc' },
    { key: 'price', label: 'Precio', get: p => p.price, asc: 'Menor a mayor', desc: 'Mayor a menor' },
    { key: 'stock', label: 'Inventario', get: p => totalStock(p), asc: 'Menor a mayor', desc: 'Mayor a menor' },
    { key: 'margin', label: 'Margen', get: margin, asc: 'Menor a mayor', desc: 'Mayor a menor' },
    { key: 'type', label: 'Tipo de producto', get: p => p.type || '', asc: 'A-Z', desc: 'Z-A' },
    { key: 'supplier', label: 'Proveedor', get: p => sup(p.supplierId)?.name || '', asc: 'A-Z', desc: 'Z-A' },
  ];
  const views = [
    { id: 'activos', label: 'Activos', applied: { status: ['activo'] } },
    { id: 'borradores', label: 'Borradores', applied: { status: ['borrador'] } },
    { id: 'stock-bajo', label: 'Stock bajo', applied: { stock: ['bajo'] } },
    { id: 'agotados', label: 'Agotados', applied: { stock: ['agotado'] } },
    { id: 'archivados', label: 'Archivados', applied: { status: ['archivado'] } },
  ];
  const v0 = new URLSearchParams(location.hash.split('?')[1] || '').get('vista');
  return (
    <Card pad={false} className="ix-card">
      <IndexFilters entity="productos" items={state.products} filters={filters} sorts={sorts} views={views} initialView={v0} placeholder="Buscar por título, SKU, etiqueta o proveedor"
        search={p => [p.title, p.sku, p.type, p.vendor, (p.tags || []).join(' '), sup(p.supplierId)?.name, ...(p.variants || []).map(v => v.sku)].join(' ')}>
        {list => <>
          {sel.length > 0 && <div className="bulk bulk2">
            <b>{sel.length} seleccionado{sel.length === 1 ? '' : 's'}</b>
            <LinkBtn variant="primary" href={'#/productos/masivo?ids=' + sel.join(',')}>Editar en masa</LinkBtn>
            <Btn onClick={() => bulk('activo')}>Activar</Btn><Btn onClick={() => bulk('borrador')}>Borrador</Btn><Btn onClick={() => bulk('archivado')}>Archivar</Btn>
            <select className="input bulk-more" value="" onChange={e => { const v = e.target.value; if (v === 'dup') duplicate(); else if (v === 'del') del(); else { setAct(v); setActVal(v === 'collection' ? state.collections[0]?.id || '' : ''); } }} aria-label="Más acciones">
              <option value="">Más acciones…</option><option value="addTags">Agregar etiquetas</option><option value="removeTags">Quitar etiquetas</option><option value="collection">Mover a colección</option><option value="supplier">Asignar proveedor</option><option value="dup">Duplicar</option><option value="del">Eliminar</option>
            </select>
            {act && <span className="row bulk-act">
              {act === 'collection' ? <select className="input" value={actVal} onChange={e => setActVal(e.target.value)} aria-label="Colección">{state.collections.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
                : act === 'supplier' ? <select className="input" value={actVal} onChange={e => setActVal(e.target.value)} aria-label="Proveedor"><option value="">Sin proveedor</option>{(state.suppliers || []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                : <input className="input" autoFocus value={actVal} onChange={e => setActVal(e.target.value)} onKeyDown={e => e.key === 'Enter' && runAct()} placeholder="oferta, navidad" aria-label="Etiquetas" list="nx-all-tags" />}
              <datalist id="nx-all-tags">{[...new Set(state.products.flatMap(p => p.tags || []))].map(t => <option key={t} value={t} />)}</datalist>
              <Btn variant="primary" onClick={runAct}>Aplicar</Btn><Btn onClick={() => setAct(null)}>Cancelar</Btn>
            </span>}
            <Btn onClick={() => setSel([])}>Quitar selección</Btn>
          </div>}
          {list.length ? (
            <div className="table-wrap"><table className="table ix-table">
              <thead><tr><th style={{ width: 32 }}><input type="checkbox" checked={sel.length > 0 && list.every(p => sel.includes(p.id))} onChange={e => setSel(e.target.checked ? list.map(p => p.id) : [])} /></th><th>Producto</th><th>Estado</th><th>Inventario</th><th>Proveedor</th><th>Tipo</th><th className="r">Margen</th><th className="r">Precio</th></tr></thead>
              <tbody>{list.map(p => {
                const r = priceRange(p); const st = totalStock(p); const isOpen = open.includes(p.id); const sp = sup(p.supplierId); const m = margin(p);
                return (
                  <React.Fragment key={p.id}>
                    <tr onClick={() => (location.hash = '#/productos/' + p.id)} className={sel.includes(p.id) ? 'sel' : ''}>
                      <td onClick={e => e.stopPropagation()}><input type="checkbox" checked={sel.includes(p.id)} onChange={e => setSel(e.target.checked ? [...sel, p.id] : sel.filter(x => x !== p.id))} /></td>
                      <td><div className="prod"><img src={p.image} alt="" loading="lazy" /><div><b>{p.title}</b><div className="muted sm">{p.sku}{hasVariants(p) && <> · <button className="var-toggle" onClick={e => { e.stopPropagation(); setOpen(isOpen ? open.filter(x => x !== p.id) : [...open, p.id]); }}>{isOpen ? '▾' : '▸'} {p.variants.length} variantes</button></>}</div></div></div></td>
                      <td><Badge tone={statusTone(p.status)}>{p.status}</Badge></td>
                      <td><span className={'stock-pill ' + stockLevel(p)}>{st <= 0 ? 'Agotado' : `${st} en stock`}</span></td>
                      <td>{sp ? <a className="sup-pill" href={'#/proveedores/' + sp.id} onClick={e => e.stopPropagation()}><i style={{ background: sp.color }} />{sp.name.replace(/ \(ejemplo\)$/, '')}</a> : <span className="muted">—</span>}</td>
                      <td className="muted">{p.type || '—'}</td>
                      <td className={'r ' + (m < 40 ? 'warn' : '')}>{p.cost ? m + '%' : '—'}</td>
                      <td className="r"><b>{r.max > r.min ? `${money(r.min, S)} – ${money(r.max, S)}` : money(p.price, S)}</b>{p.compareAt > p.price && <div className="muted sm strike">{money(p.compareAt, S)}</div>}</td>
                    </tr>
                    {isOpen && p.variants.map(v => (
                      <tr key={v.id} className="var-sub" onClick={() => (location.hash = '#/productos/' + p.id)}>
                        <td /><td className="var-name">{variantLabel(v)}</td><td /><td className={v.stock < 5 ? 'warn' : ''}>{v.stock} en stock</td><td /><td className="muted sm">{v.sku}</td><td /><td className="r">{money(v.price, S)}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}</tbody>
            </table></div>
          ) : <Empty title="Ningún producto coincide" text="Prueba quitando un filtro o cambiando la búsqueda." action={<LinkBtn variant="primary" href="#/productos/nuevo">Agregar producto</LinkBtn>} />}
        </>}
      </IndexFilters>
    </Card>
  );
}

function ProductEdit({ id }) {
  const { state, mutate } = useStore();
  const isNew = id === 'nuevo';
  const existing = state.products.find(p => p.id === id);
  const [p, setP] = useState(() => existing ? structuredClone(existing) : { id: uid('p'), title: '', slug: '', price: 0, compareAt: null, cost: 0, sku: '', stock: 0, status: 'borrador', collection: state.collections[0]?.id || '', tags: [], image: '', description: '', vendor: state.settings.storeName, seoTitle: '', seoDesc: '' });
  const [saved, setSaved] = useState(false);
  const ai = useAi();
  if (!isNew && !existing) return <div className="page"><Empty title="Producto no encontrado" /></div>;
  const set = (k, v) => { setP({ ...p, [k]: v }); setSaved(false); };
  const save = () => {
    const clean = { ...p, slug: p.slug || slugify(p.title), price: Number(p.price) || 0, compareAt: p.compareAt ? Number(p.compareAt) : null, cost: Number(p.cost) || 0, stock: Number(p.stock) || 0 };
    if (hasVariants(clean)) { clean.price = Math.min(...clean.variants.map(v => Number(v.price) || 0)); clean.stock = totalStock(clean); }
    mutate(st => { const i = st.products.findIndex(x => x.id === clean.id); if (i >= 0) st.products[i] = clean; else st.products.unshift(clean); });
    setSaved(true);
    if (isNew) location.hash = '#/productos/' + clean.id;
  };
  const remove = () => { if (confirm('¿Eliminar este producto?')) { mutate(st => { st.products = st.products.filter(x => x.id !== p.id); }); location.hash = '#/productos'; } };
  const margin = p.price > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
  const S = state.settings;
  return (
    <div className="page">
      <PageHead back="#/productos" title={isNew ? 'Agregar producto' : p.title || 'Producto'} actions={<>{!isNew && <Btn icon={Trash2} variant="danger" onClick={remove}>Eliminar</Btn>}{!isNew && <LinkBtn href={'#/tienda/producto/' + p.slug} target="_blank">Ver en tienda</LinkBtn>}<Btn variant="primary" onClick={save} disabled={!p.title}>{saved ? 'Guardado ✓' : 'Guardar'}</Btn></>} />
      <div className="grid-main">
        <div className="stack">
          <Card>
            <Field label="Título"><input className="input" value={p.title} onChange={e => set('title', e.target.value)} placeholder="Camiseta de algodón" /></Field>
            <Field label="Descripción"><textarea className="input" rows={6} value={p.description} onChange={e => set('description', e.target.value)} /></Field>
            <AiGate compact>
              <div className="row">
                <AiButton busy={ai.busy} disabled={!p.title.trim()} onClick={async () => { const r = await ai.run(() => writeProduct(state, p)); if (r) { setP({ ...p, description: r.description, seoTitle: (r.seo_title || '').slice(0, 70), seoDesc: (r.seo_description || '').slice(0, 170), tags: [...new Set([...(p.tags || []), ...(r.tags || [])])].slice(0, 8) }); setSaved(false); } }}>Escribir con IA</AiButton>
                <span className="muted sm">Descripción, SEO y etiquetas. Revisa y guarda.</span>
              </div>
              <AiError error={ai.error} />
            </AiGate>
          </Card>
          <ProductMedia p={p} setP={np => { setP(np); setSaved(false); }} />
          <Card title="Precio">
            <div className="grid-3">
              <Field label="Precio"><input className="input" type="number" value={p.price} onChange={e => set('price', e.target.value)} /></Field>
              <Field label="Precio antes (tachado)"><input className="input" type="number" value={p.compareAt || ''} onChange={e => set('compareAt', e.target.value)} /></Field>
              <Field label="Costo por artículo"><input className="input" type="number" value={p.cost} onChange={e => set('cost', e.target.value)} /></Field>
            </div>
            <p className="muted sm">Margen: <b>{margin}%</b> · Ganancia: <b>{money(p.price - p.cost, S)}</b></p>
          </Card>
          <Card title="Inventario">
            <div className="grid-3">
              <Field label="SKU"><input className="input" value={p.sku} onChange={e => set('sku', e.target.value)} /></Field>
              {hasVariants(p) ? <Field label="Cantidad"><input className="input" disabled value={totalStock(p)} /><small className="muted">Suma de las variantes</small></Field> : <Field label="Cantidad"><input className="input" type="number" value={p.stock} onChange={e => set('stock', e.target.value)} /></Field>}
            </div>
          </Card>
          <VariantsEditor p={p} setP={np => { setP(np); setSaved(false); }} />
          <Card title="Edición limitada numerada">
            <div className="row between setting-row"><div><b>Mostrar «Tu unidad sería la N.º 001 / 500»</b><p className="muted sm">Crea urgencia real: cuenta las unidades vendidas y las que quedan.</p></div><Toggle checked={!!p.limited?.enabled} onChange={v => set('limited', { total: 500, label: 'Edición limitada', ...(p.limited || {}), enabled: v })} /></div>
            {p.limited?.enabled && <div className="grid-2"><Field label="Unidades de la edición"><input className="input" type="number" min="1" value={p.limited.total} onChange={e => set('limited', { ...p.limited, total: Math.max(1, +e.target.value) })} /></Field><Field label="Texto"><input className="input" value={p.limited.label} onChange={e => set('limited', { ...p.limited, label: e.target.value })} /></Field></div>}
          </Card>
          <Card title="Envío"><Soon icon={Truck} title="Peso y dimensiones" text="Para calcular tarifas reales con transportadoras." /></Card>
          <Card title="Vista previa en buscadores">
            <div className="serp"><div className="serp-t">{p.seoTitle || p.title || 'Título del producto'}</div><div className="serp-u">tutienda.com/productos/{p.slug || slugify(p.title || 'producto')}</div><div className="serp-d">{p.seoDesc || p.description?.slice(0, 150)}</div></div>
            <Field label="Título SEO"><input className="input" value={p.seoTitle || ''} onChange={e => set('seoTitle', e.target.value)} /></Field>
            <Field label="Descripción SEO"><textarea className="input" rows={2} value={p.seoDesc || ''} onChange={e => set('seoDesc', e.target.value)} /></Field>
          </Card>
        </div>
        <div className="stack">
          {!isNew && <WaitList productIds={[p.id]} title="Esperan que vuelva" compact />}
          <Card title="Estado"><select className="input" value={p.status} onChange={e => set('status', e.target.value)}><option value="activo">Activo</option><option value="borrador">Borrador</option><option value="archivado">Archivado</option></select></Card>
          <Card title="Organización">
            <Field label="Colección"><select className="input" value={p.collection} onChange={e => set('collection', e.target.value)}>{state.collections.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
            <Field label="Proveedor" hint={<a className="link" href="#/proveedores">Administrar proveedores</a>}><select className="input" value={p.supplierId || ''} onChange={e => set('supplierId', e.target.value || undefined)}><option value="">Sin proveedor</option>{(state.suppliers || []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
            <Field label="Tipo de producto"><input className="input" list="nx-types" value={p.type || ''} onChange={e => set('type', e.target.value)} placeholder="Audífonos, Camisetas…" /><datalist id="nx-types">{[...new Set(state.products.map(x => x.type).filter(Boolean))].map(t => <option key={t} value={t} />)}</datalist></Field>
            <Field label="Marca"><input className="input" value={p.vendor || ''} onChange={e => set('vendor', e.target.value)} /></Field>
            <Field label="Etiquetas (separadas por coma)"><input className="input" value={(p.tags || []).join(', ')} onChange={e => set('tags', e.target.value.split(',').map(t => t.trim()).filter(Boolean))} /></Field>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Collections() {
  const { state, mutate } = useStore();
  const [title, setTitle] = useState('');
  const add = () => { if (!title.trim()) return; mutate(st => st.collections.push({ id: slugify(title) || uid('col'), title: title.trim(), description: '' })); setTitle(''); };
  return (
    <Card pad={false}>
      <div className="toolbar"><input className="input" placeholder="Nombre de la nueva colección" value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} /><Btn variant="primary" icon={Plus} onClick={add}>Crear colección</Btn></div>
      <table className="table"><thead><tr><th>Colección</th><th>Productos</th><th>Descripción</th><th /></tr></thead>
        <tbody>{state.collections.map(c => (
          <tr key={c.id}>
            <td><b>{c.title}</b></td><td>{state.products.filter(p => p.collection === c.id).length}</td>
            <td><input className="input" value={c.description} onChange={e => mutate(st => { st.collections.find(x => x.id === c.id).description = e.target.value; })} /></td>
            <td className="r"><a className="link" href={'#/tienda/coleccion/' + c.id} target="_blank" rel="noreferrer">Ver</a></td>
          </tr>
        ))}</tbody></table>
      <div className="card-b"><Soon title="Colecciones automáticas" text="Reglas como 'precio menor a X' o 'etiqueta = oferta' que se llenan solas." /></div>
    </Card>
  );
}

function Inventory() {
  const { state, mutate } = useStore();
  return (
    <Card pad={false}>
      <table className="table"><thead><tr><th>Producto</th><th>SKU</th><th>Disponible</th><th>Ajustar</th></tr></thead>
        <tbody>{state.products.flatMap(p => (hasVariants(p) ? p.variants.map(v => ({ p, v })) : [{ p, v: null }])).map(({ p, v }) => {
          const adj = n => mutate(st => { const x = st.products.find(y => y.id === p.id); if (v) { const vv = x.variants.find(y => y.id === v.id); vv.stock = Math.max(0, vv.stock + n); x.stock = totalStock(x); } else x.stock = Math.max(0, x.stock + n); });
          const stock = v ? v.stock : p.stock;
          return (
            <tr key={p.id + (v?.id || '')}>
              <td><div className="prod"><img src={v?.image || p.image} alt="" /><div><b>{p.title}</b>{v && <div className="muted sm">{variantLabel(v)}</div>}</div></div></td><td className="muted">{v?.sku || p.sku}</td>
              <td className={stock < 10 ? 'warn' : ''}><b>{stock}</b></td>
              <td><div className="row"><Btn onClick={() => adj(-1)}>−1</Btn><Btn onClick={() => adj(1)}>+1</Btn><Btn onClick={() => adj(10)}>+10</Btn></div></td>
            </tr>
          );
        })}</tbody></table>
      <div className="card-b row between"><span className="muted sm">¿Algo se está acabando? Pídeselo a tu proveedor con la cantidad sugerida.</span><LinkBtn href="#/proveedores/reponer">Ver qué reponer</LinkBtn></div>
    </Card>
  );
}
