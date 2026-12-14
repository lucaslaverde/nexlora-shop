import { productImages } from './media.js';
import React from 'react';
import { Plus, Trash2, Layers } from 'lucide-react';
import { useStore, money } from '../store.jsx';
import { buildVariants, variantLabel } from '../commerce/pricing.js';
import { Card, Btn, Combo, TagPicker } from '../ui.jsx';

const COMMON = { Color: ['Negro', 'Blanco', 'Gris', 'Rojo', 'Azul', 'Verde', 'Amarillo', 'Naranja', 'Rosa', 'Morado', 'Café', 'Crema', 'Dorado', 'Plateado'], Talla: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], Tamaño: ['Pequeño', 'Mediano', 'Grande'], Material: ['PLA', 'PLA seda', 'PETG', 'TPU'] };

// Editor de variantes: hasta 3 opciones (Color, Talla, Material…) y la tabla de combinaciones,
// cada una con su precio, precio antes, stock, SKU e imagen (para «fotos por color»).
export default function VariantsEditor({ p, setP }) {
  const { state } = useStore();
  const opts = p.options || [];
  const apply = (options) => setP({ ...p, options, variants: buildVariants(options, p.variants || [], Number(p.price) || 0) });
  const setOptName = (i, name) => { const o = opts.map((x, j) => (j === i ? { ...x, name } : x)); apply(o); };
  const setOptValues = (i, values) => apply(opts.map((x, j) => (j === i ? { ...x, values: [...new Set(values)] } : x)));
  const addOpt = () => { if (opts.length >= 3) return; const names = ['Color', 'Talla', 'Material']; apply([...opts, { name: names.find(n => !opts.some(o => o.name === n)) || 'Opción', values: [] }]); };
  const delOpt = i => apply(opts.filter((_, j) => j !== i));
  // Nombres y valores que ya usas en otros productos, más los comunes.
  const usedNames = [...new Set([...Object.keys(COMMON), ...state.products.flatMap(x => (x.options || []).map(o => o.name))])];
  const usedValues = name => [...new Set([...state.products.flatMap(x => (x.options || []).filter(o => o.name === name).flatMap(o => o.values)), ...(COMMON[name] || [])])];
  const setV = (id, k, v) => setP({ ...p, variants: p.variants.map(x => (x.id === id ? { ...x, [k]: v } : x)) });
  const images = [...new Set([...productImages(p).map(i => i.src), ...(p.variants || []).map(v => v.image), ...(state.files || []).map(f => f.url)].filter(Boolean))].slice(0, 20);
  const vs = p.variants || [];
  return (
    <Card title="Variantes" actions={opts.length < 3 && <Btn icon={Plus} onClick={addOpt}>{opts.length ? 'Agregar opción' : 'Agregar tallas, colores…'}</Btn>}>
      {!opts.length && <p className="muted sm" style={{ margin: 0 }}><Layers size={14} /> Sin variantes: el producto se vende con un solo precio y un solo stock.</p>}
      {opts.map((o, i) => (
        <div key={i} className="opt-row">
          <Combo value={o.name} options={usedNames.filter(n => n === o.name || !opts.some(x => x.name === n))} onChange={v => v && setOptName(i, v)} placeholder="Color, Talla…" ariaLabel="Nombre de la opción" />
          <TagPicker value={o.values} options={usedValues(o.name)} onChange={v => setOptValues(i, v)} placeholder="Elige o escribe valores" ariaLabel={'Valores de ' + o.name} />
          <button className="icon-btn" onClick={() => delOpt(i)} aria-label="Quitar opción"><Trash2 size={15} /></button>
        </div>
      ))}
      {vs.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 12 }}><table className="table var-table">
          <thead><tr><th>Variante</th><th>Precio</th><th>Antes</th><th>Stock</th><th>SKU</th><th>Imagen</th></tr></thead>
          <tbody>{vs.map(v => (
            <tr key={v.id}>
              <td><b>{variantLabel(v)}</b></td>
              <td><input className="input" type="number" value={v.price} onChange={e => setV(v.id, 'price', Number(e.target.value))} aria-label="Precio" /></td>
              <td><input className="input" type="number" value={v.compareAt || ''} onChange={e => setV(v.id, 'compareAt', e.target.value ? Number(e.target.value) : null)} aria-label="Precio antes" /></td>
              <td><input className="input" type="number" min="0" value={v.stock} onChange={e => setV(v.id, 'stock', Math.max(0, Number(e.target.value)))} aria-label="Stock" /></td>
              <td><input className="input" value={v.sku || ''} onChange={e => setV(v.id, 'sku', e.target.value)} aria-label="SKU" /></td>
              <td><div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>{v.image && <img className="var-thumb" src={v.image} alt="" />}<select className="input" value={v.image || ''} onChange={e => setV(v.id, 'image', e.target.value)} aria-label="Imagen"><option value="">La del producto</option>{images.map((u, k) => <option key={u} value={u}>Foto {k + 1}{k < productImages(p).length ? '' : ' (otra)'}</option>)}</select></div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {vs.length > 0 && <p className="muted sm">{vs.length} combinaciones · stock total {vs.reduce((s, v) => s + (Number(v.stock) || 0), 0)} · precios de {money(Math.min(...vs.map(v => v.price)), state.settings)} a {money(Math.max(...vs.map(v => v.price)), state.settings)}. Al elegir una variante en la tienda cambian el precio, el stock y la foto.</p>}
    </Card>
  );
}
