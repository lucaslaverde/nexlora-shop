// Fotos del taller para la página «Quiénes somos» de la tienda (hasta 3).
import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useStore } from '../store.jsx';
import { Card, Btn } from '../ui.jsx';
import { storeImage } from './media.js';

export default function AboutPhotos() {
  const { state, mutate, server } = useStore();
  const list = (state.settings.aboutPhotos || []).filter(Boolean);
  const ref = useRef(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const add = async files => {
    setErr(''); setBusy(true);
    try { const out = []; for (const f of [...files].slice(0, 3 - list.length)) out.push(await storeImage(f, server)); mutate(st => { st.settings.aboutPhotos = [...(st.settings.aboutPhotos || []), ...out].slice(0, 3); }); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <Card title="Página «Quiénes somos»" actions={<a className="link" href="#/tienda/nosotros" target="_blank" rel="noreferrer">Ver página</a>}>
      <p className="muted sm" style={{ marginTop: 0 }}>Cuenta que imprimes bajo pedido en tu taller, los materiales y cómo revisas cada pieza. Sube hasta 3 fotos tuyas: la impresora trabajando, piezas terminadas o el empaque.</p>
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={e => { add(e.target.files); e.target.value = ''; }} />
      <div className="pm-grid">
        {list.map((src, i) => <div key={src + i} className="pm-item"><img src={src} alt="" /><button type="button" className="pm-del" aria-label="Quitar foto" onClick={() => mutate(st => { st.settings.aboutPhotos = list.filter((_, k) => k !== i); })}><Trash2 size={14} /></button></div>)}
        {list.length < 3 && <button type="button" className="pm-item pm-add" disabled={busy} onClick={() => ref.current?.click()}><ImagePlus size={22} /><span>{busy ? 'Subiendo…' : 'Subir foto'}</span></button>}
      </div>
      {err && <p className="ai-err">{err}</p>}
      <div style={{ marginTop: 8 }}><Btn onClick={() => ref.current?.click()} disabled={busy || list.length >= 3} icon={ImagePlus}>Agregar fotos</Btn></div>
    </Card>
  );
}
