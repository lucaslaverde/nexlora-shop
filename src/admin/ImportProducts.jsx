// Importar productos desde CSV (el de Shopify o una tabla sencilla de Excel), con vista previa antes de guardar.
import React, { useRef, useState } from 'react';
import { Upload, X, FileSpreadsheet, Download } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { Btn } from '../ui.jsx';
import { parseCsv, rowsToProducts, toCsv, download } from './csv.js';

const SAMPLE = [['titulo', 'precio', 'precio_antes', 'costo', 'stock', 'sku', 'tipo', 'marca', 'etiquetas', 'coleccion', 'imagen', 'descripcion'],
  ['Audífonos inalámbricos', '159900', '199900', '70000', '25', 'AUD-01', 'Audífonos', 'Mi marca', 'audio, regalo', '', 'https://…/foto.jpg', 'Batería de 30 horas.']];

export default function ImportProducts({ onClose }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const [res, setRes] = useState(null);
  const [name, setName] = useState('');
  const [mode, setMode] = useState('update');
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const ref = useRef(null);
  const read = async f => {
    setErr(''); setDone(''); setName(f.name);
    if (!/\.(csv|txt)$/i.test(f.name)) return setErr('Sube un archivo .csv (en Excel: Guardar como → CSV UTF-8).');
    const rows = parseCsv(await f.text());
    if (!rows.length) return setErr('El archivo no tiene filas.');
    setRes(rowsToProducts(rows, state));
  };
  const exists = p => state.products.find(x => x.slug === p.slug);
  const nNew = res ? res.products.filter(p => !exists(p)).length : 0;
  const nUpd = res ? res.products.length - nNew : 0;
  const go = () => {
    mutate(st => {
      for (const p of res.products) {
        const i = st.products.findIndex(x => x.slug === p.slug);
        if (i < 0) st.products.unshift(p);
        else if (mode === 'update') { const old = st.products[i]; st.products[i] = { ...old, ...p, id: old.id, images: p.images.length ? p.images : old.images, image: p.image || old.image, supplierId: p.supplierId ?? old.supplierId, description: p.description || old.description }; }
      }
    });
    setDone(`Listo: ${nNew} nuevos${mode === 'update' ? ` y ${nUpd} actualizados` : nUpd ? `, ${nUpd} omitidos porque ya existían` : ''}.`);
    setRes(null);
  };
  return (
    <div className="modal-bg" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal imp" role="dialog" aria-label="Importar productos">
        <div className="modal-h"><h3 style={{ margin: 0 }}>Importar productos</h3><button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
        {done ? <><p className="imp-ok">✓ {done}</p><div className="row end"><Btn variant="primary" onClick={onClose}>Ver productos</Btn></div></> : <>
          <div className="imp-drop" onClick={() => ref.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) read(f); }}>
            <FileSpreadsheet size={28} />
            <b>{name || 'Arrastra tu archivo CSV o haz clic para elegirlo'}</b>
            <span className="muted sm">Sirve el CSV que exporta Shopify (Productos → Exportar) tal cual, con variantes, fotos, costos y SEO. También una tabla sencilla de Excel.</span>
            <input ref={ref} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} />
          </div>
          <button className="link sm" onClick={() => download('plantilla-productos.csv', toCsv(SAMPLE))}><Download size={13} /> Descargar plantilla sencilla</button>
          {err && <p className="ai-err">⚠️ {err}</p>}
          {res && <>
            <div className="stat-strip imp-strip">
              <div><span>Productos</span><b>{res.products.length}</b></div>
              <div><span>Nuevos</span><b>{nNew}</b></div>
              <div><span>Ya existen</span><b>{nUpd}</b></div>
              <div><span>Variantes</span><b>{res.products.reduce((a, p) => a + (p.variants?.length || 1), 0)}</b></div>
              <div><span>Fotos</span><b>{res.products.reduce((a, p) => a + p.images.length, 0)}</b></div>
            </div>
            {res.warn.length > 0 && <details className="imp-warn"><summary>{res.warn.length} aviso{res.warn.length === 1 ? '' : 's'}</summary><ul>{res.warn.slice(0, 50).map((w, i) => <li key={i}>{w}</li>)}</ul></details>}
            <div className="imp-prev"><table className="table"><thead><tr><th>Producto</th><th>Estado</th><th>Variantes</th><th className="r">Precio</th><th /></tr></thead><tbody>
              {res.products.slice(0, 8).map(p => <tr key={p.slug}><td><div className="prod">{p.image ? <img src={p.image} alt="" /> : <span className="imp-noimg" />}<div><b>{p.title}</b><div className="muted sm">{p.sku || p.slug}</div></div></div></td><td className="muted">{p.status}</td><td>{p.variants?.length || '—'}</td><td className="r">{money(p.price, S)}</td><td>{exists(p) ? <span className="badge blue">ya existe</span> : <span className="badge green">nuevo</span>}</td></tr>)}
            </tbody></table>{res.products.length > 8 && <p className="muted sm pad">…y {res.products.length - 8} más.</p>}</div>
            {nUpd > 0 && <div className="ios-seg" style={{ marginBottom: 10 }}><button className={mode === 'update' ? 'on' : ''} onClick={() => setMode('update')}>Actualizar los que ya existen</button><button className={mode === 'skip' ? 'on' : ''} onClick={() => setMode('skip')}>Dejarlos como están</button></div>}
            <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" icon={Upload} disabled={!res.products.length} onClick={go}>Importar {res.products.length} producto{res.products.length === 1 ? '' : 's'}</Btn></div>
          </>}
        </>}
      </div>
    </div>
  );
}
