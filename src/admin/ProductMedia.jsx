// Fotos del producto como en Shopify: varias, arrastrar para ordenar (la primera es la principal),
// subir desde el computador o el celular (se comprimen solas), pegar un enlace y texto alternativo.
import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, Star, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../store.jsx';
import { Card, Btn } from '../ui.jsx';
import { productImages, storeImage } from './media.js';
import { colorOptionName } from '../commerce/colorMedia.js';
// Foto del diseñador original (MakerWorld): sirve de referencia, pero no es la pieza que imprime la tienda.
export const isDesignerPhoto = src => /makerworld|bblmw\.com/.test(String(src || ''));

export default function ProductMedia({ p, setP }) {
  const { server } = useStore();
  const imgs = productImages(p);
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState('');
  const [url, setUrl] = useState('');
  const [over, setOver] = useState(false);
  const [drag, setDrag] = useState(null);
  const [sel, setSel] = useState(0);
  const fileRef = useRef(null);
  const commit = list => setP({ ...p, images: list, image: list[0]?.src || '' });
  const addFiles = async (files, asMain = false) => {
    setErr(''); const list = [...files]; if (!list.length) return;
    setBusy(list.length);
    const out = [];
    for (const f of list) {
      try { out.push({ src: await storeImage(f, server), alt: '' }); } catch (e) { setErr(e.message); }
      setBusy(n => n - 1);
    }
    if (out.length) commit(asMain ? [...out, ...productImages(p)] : [...productImages(p), ...out]);
  };
  const mainFileRef = useRef(null);
  const designer = isDesignerPhoto(imgs[0]?.src);
  const addUrl = () => {
    const u = url.trim(); if (!u) return;
    if (!/^https:\/\/\S+$/.test(u)) return setErr('El enlace debe empezar por https://');
    commit([...imgs, { src: u, alt: '' }]); setUrl(''); setErr('');
  };
  const move = (from, to) => { if (to < 0 || to >= imgs.length || from === to) return; const l = [...imgs]; const [x] = l.splice(from, 1); l.splice(to, 0, x); commit(l); setSel(to); };
  const remove = i => { commit(imgs.filter((_, k) => k !== i)); setSel(0); };
  const setAlt = (i, alt) => commit(imgs.map((x, k) => (k === i ? { ...x, alt } : x)));
  const cur = imgs[sel] || imgs[0];
  const cname = colorOptionName(p);
  const usedBy = cur ? (p.variants || []).filter(v => v.image === cur.src).map(v => Object.values(v.options || {}).join(' / ')) : [];
  return (
    <Card title={`Fotos${imgs.length ? ` (${imgs.length})` : ''}`} actions={<Btn icon={ImagePlus} onClick={() => fileRef.current?.click()}>Subir fotos</Btn>}>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
      <input ref={mainFileRef} type="file" accept="image/*" hidden onChange={e => { addFiles(e.target.files, true); e.target.value = ''; }} />
      {designer && <div className="pm-designer"><b>📷 Esta ficha usa la foto de referencia del diseñador.</b> Con una foto tuya de la pieza impresa el cliente confía más. La tuya queda como principal y las de referencia se conservan detrás.<div><Btn variant="primary" icon={ImagePlus} onClick={() => mainFileRef.current?.click()}>Subir mi foto como principal</Btn></div></div>}
      <div className={'pm-grid' + (over ? ' over' : '')}
        onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { if (e.dataTransfer.files?.length) { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); } }}>
        {imgs.map((im, i) => (
          <button key={im.src + i} type="button" className={'pm-item' + (i === 0 ? ' main' : '') + (i === sel ? ' sel' : '') + (drag === i ? ' dragging' : '')}
            draggable onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)}
            onDragOver={e => { if (drag !== null) e.preventDefault(); }} onDrop={e => { if (drag !== null) { e.preventDefault(); move(drag, i); setDrag(null); } }}
            onClick={() => setSel(i)} aria-label={`Foto ${i + 1}${i === 0 ? ' (principal)' : ''}`}>
            <img src={im.src} alt={im.alt || ''} loading="lazy" />
            {i === 0 && <span className="pm-badge">Principal</span>}
            {isDesignerPhoto(im.src) && <span className="pm-badge pm-ref">Referencia</span>}
          </button>
        ))}
        {Array.from({ length: busy }).map((_, i) => <div key={'b' + i} className="pm-item pm-busy"><span className="gate-spin" /></div>)}
        <button type="button" className="pm-item pm-add" onClick={() => fileRef.current?.click()}><ImagePlus size={22} /><span>{imgs.length ? 'Agregar' : 'Sube o arrastra fotos aquí'}</span></button>
      </div>
      {cur && (
        <div className="pm-edit">
          <div className="row" style={{ gap: 6 }}>
            <Btn icon={ChevronLeft} onClick={() => move(sel, sel - 1)} disabled={sel === 0}>Antes</Btn>
            <Btn icon={ChevronRight} onClick={() => move(sel, sel + 1)} disabled={sel >= imgs.length - 1}>Después</Btn>
            {sel > 0 && <Btn icon={Star} onClick={() => move(sel, 0)}>Hacer principal</Btn>}
            <Btn icon={Trash2} variant="danger" onClick={() => remove(sel)}>Quitar</Btn>
          </div>
          <label className="field"><span>Texto alternativo de la foto {sel + 1} <small className="muted">(lo leen Google y los lectores de pantalla)</small></span>
            <input className="input" value={cur.alt || ''} onChange={e => setAlt(sel, e.target.value)} placeholder={`${p.title || 'Producto'} — vista frontal`} /></label>
          {cname && <label className="field"><span>Color de esta foto</span>
            <select className="input" value={cur.color || ''} onChange={e => commit(imgs.map((x, k) => (k === sel ? { ...x, color: e.target.value || undefined } : x)))}>
              <option value="">Todos los colores</option>
              {p.options.find(o => o.name === cname).values.map(c => <option key={c} value={c}>{c}</option>)}
            </select></label>}
          {usedBy.length > 0 && <p className="muted sm" style={{ margin: 0 }}>Se muestra al elegir: {usedBy.join(', ')}</p>}
        </div>
      )}
      <div className="row pm-url">
        <Link2 size={16} className="muted" />
        <input className="input" value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && addUrl()} placeholder="O pega el enlace de una foto (https://…)" aria-label="Enlace de una foto" />
        <Btn onClick={addUrl} disabled={!url.trim()}>Agregar</Btn>
      </div>
      {err && <p className="ai-err">⚠️ {err}</p>}
      <p className="muted sm" style={{ margin: 0 }}>Arrastra para ordenar. La primera es la principal. {server?.mode === 'owner' ? 'Se guardan en tu servidor.' : 'En la demo se guardan comprimidas en este navegador; con el servidor conectado van a la nube.'}</p>
    </Card>
  );
}
