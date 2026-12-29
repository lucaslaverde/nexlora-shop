// Panel «Ventanas» del editor: editar las ventanas emergentes (formularios tipo popup o panel lateral)
// y los juegos con premio sin salir del editor, y verlas encima de la tienda antes de activarlas.
import React, { useState } from 'react';
import { Plus, Eye, ExternalLink, X } from 'lucide-react';
import { useStore } from '../store.jsx';
import { Toggle } from '../ui.jsx';
import { blankForm, IMAGE_POS } from '../crm/forms.js';
import { FormBody } from '../storefront/FormView.jsx';
import { themeVars, themeAttrs } from '../sections/registry.jsx';
import { FieldInput } from './Editor.jsx';

const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const isPop = f => ['popup', 'flyout'].includes(f.type);

export default function PopupsPanel({ q = '', preview, setPreview }) {
  const { state, mutate } = useStore();
  const forms = (state.forms || []).filter(isPop).filter(f => !q || norm(f.name + ' ' + f.title).includes(norm(q)));
  const games = (state.games || []).filter(g => !q || norm(g.name).includes(norm(q)));
  const [open, setOpen] = useState(forms[0]?.id || null);
  const edit = (id, fn) => mutate(st => { const f = st.forms.find(x => x.id === id); if (f) fn(f); });
  const create = () => {
    const f = { ...blankForm(), name: 'Ventana nueva' };
    mutate(st => { (st.forms ||= []).unshift(f); });
    setOpen(f.id); setPreview(f.id);
  };
  const live = (state.forms || []).filter(f => isPop(f) && f.active);
  return (
    <div className="pad stack pop-panel">
      <div>
        <h4>Ventanas emergentes</h4>
        <p className="muted sm">Se muestran encima de la tienda (popup) o en una esquina (panel lateral). {live.length > 1 ? 'Hay varias activas: en cada visita sale solo la primera que cumpla sus reglas.' : 'Solo se muestra una por visita.'}</p>
      </div>
      {forms.map(f => (
        <div key={f.id} className={'pop-item' + (open === f.id ? ' open' : '')}>
          <div className="pop-h" onClick={() => setOpen(open === f.id ? null : f.id)}>
            <span className={'dot ' + (f.active ? 'on' : '')} title={f.active ? 'Activa' : 'Apagada'} />
            <b>{f.name}</b>
            <span onClick={e => e.stopPropagation()}><Toggle checked={!!f.active} onChange={v => edit(f.id, x => { x.active = v; })} /></span>
          </div>
          {open === f.id && <div className="pop-b">
            <div className="row">
              <button className={'btn sm' + (preview === f.id ? ' primary' : '')} onClick={() => setPreview(preview === f.id ? null : f.id)}><Eye size={14} />{preview === f.id ? 'Ocultar vista' : 'Ver en la tienda'}</button>
              <a className="btn sm" href={'#/apps/formularios/' + f.id}><ExternalLink size={14} />Campos y respuestas</a>
            </div>
            <label className="field"><span>Nombre interno</span><input className="input" value={f.name} onChange={e => edit(f.id, x => { x.name = e.target.value; })} /></label>
            <label className="field"><span>Cómo aparece</span><select className="input" value={f.type} onChange={e => edit(f.id, x => { x.type = e.target.value; })}><option value="popup">Ventana en el centro</option><option value="flyout">Panel en la esquina</option></select></label>
            <label className="field"><span>Título</span><input className="input" value={f.title} onChange={e => edit(f.id, x => { x.title = e.target.value; })} /></label>
            <label className="field"><span>Texto</span><textarea className="input" rows={3} value={f.text} onChange={e => edit(f.id, x => { x.text = e.target.value; })} /></label>
            <label className="field"><span>Texto del botón</span><input className="input" value={f.button} onChange={e => edit(f.id, x => { x.button = e.target.value; })} /></label>
            <label className="field"><span>Mensaje al enviar</span><textarea className="input" rows={2} value={f.success} onChange={e => edit(f.id, x => { x.success = e.target.value; })} /><small className="muted">Puedes usar {'{{nombre}}'} y {'{{codigo}}'}.</small></label>
            <div className="field"><span>Imagen</span><FieldInput f={{ type: 'image' }} value={f.image} onChange={v => edit(f.id, x => { x.image = v; })} /></div>
            {f.image && f.type !== 'flyout' && <label className="field"><span>Dónde va la imagen</span><select className="input" value={f.imagePos || 'arriba'} onChange={e => edit(f.id, x => { x.imagePos = e.target.value; })}>{Object.entries(IMAGE_POS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><small className="muted">En el celular siempre va arriba.</small></label>}
            <div className="field"><span>Color del botón</span><FieldInput f={{ type: 'color' }} value={f.color} onChange={v => edit(f.id, x => { x.color = v; })} /></div>
            <h5>Cuándo aparece</h5>
            <div className="grid-2">
              <label className="field"><span>Después de (seg.)</span><input className="input" type="number" min="0" value={f.trigger?.delay ?? 0} onChange={e => edit(f.id, x => { x.trigger.delay = Math.max(0, +e.target.value); })} /></label>
              <label className="field"><span>Al bajar (%)</span><input className="input" type="number" min="0" max="100" value={f.trigger?.scroll ?? 0} onChange={e => edit(f.id, x => { x.trigger.scroll = Math.min(100, Math.max(0, +e.target.value)); })} /></label>
            </div>
            <label className="field"><span>En qué páginas</span><select className="input" value={f.trigger?.pages || 'todas'} onChange={e => edit(f.id, x => { x.trigger.pages = e.target.value; })}><option value="todas">Todas</option><option value="inicio">Solo inicio</option><option value="productos">Solo productos</option></select></label>
            <label className="field"><span>A quién</span><select className="input" value={f.trigger?.audience || 'nuevos'} onChange={e => edit(f.id, x => { x.trigger.audience = e.target.value; })}><option value="nuevos">Visitantes que aún no compran</option><option value="todos">Todos</option></select></label>
            <div className="row between"><span>Al intentar salir (computador)</span><Toggle checked={!!f.trigger?.exitIntent} onChange={v => edit(f.id, x => { x.trigger.exitIntent = v; })} /></div>
            <label className="field"><span>Si la cierran, volver a mostrar a los (días)</span><input className="input" type="number" min="0" value={f.trigger?.every ?? 7} onChange={e => edit(f.id, x => { x.trigger.every = Math.max(0, +e.target.value); })} /></label>
            <h5>Regalo</h5>
            <div className="row between"><span>Dar un código de descuento</span><Toggle checked={!!f.offer?.on} onChange={v => edit(f.id, x => { x.offer = { ...(x.offer || { pct: 10, days: 7 }), on: v }; })} /></div>
            {f.offer?.on && <div className="grid-2">
              <label className="field"><span>% de descuento</span><input className="input" type="number" min="1" max="90" value={f.offer.pct} onChange={e => edit(f.id, x => { x.offer.pct = Math.min(90, Math.max(1, +e.target.value)); })} /></label>
              <label className="field"><span>Válido (días)</span><input className="input" type="number" min="1" value={f.offer.days} onChange={e => edit(f.id, x => { x.offer.days = Math.max(1, +e.target.value); })} /></label>
            </div>}
          </div>}
        </div>
      ))}
      {!forms.length && <p className="muted sm">{q ? `No hay ventanas con «${q}».` : 'Aún no tienes ventanas emergentes.'}</p>}
      <button className="btn" onClick={create}><Plus size={15} />Nueva ventana emergente</button>

      <div>
        <h4>Juegos con premio</h4>
        <p className="muted sm">Ruleta, raspa y gana y similares. Salen como una pestaña pequeña en la esquina.</p>
      </div>
      {games.map(g => (
        <div key={g.id} className="pop-item">
          <div className="pop-h">
            <span className={'dot ' + (g.active ? 'on' : '')} />
            <b>{g.name}</b>
            <Toggle checked={!!g.active} onChange={v => mutate(st => { const x = st.games.find(y => y.id === g.id); if (x) x.active = v; })} />
          </div>
          <div className="pop-b">
            <label className="field"><span>Texto de la pestaña</span><input className="input" value={g.texts?.teaser || ''} placeholder="¡Gana un premio!" onChange={e => mutate(st => { const x = st.games.find(y => y.id === g.id); x.texts = { ...(x.texts || {}), teaser: e.target.value }; })} /></label>
            <a className="btn sm" href={'#/juegos/' + g.id}><ExternalLink size={14} />Premios y diseño del juego</a>
          </div>
        </div>
      ))}
      {!games.length && !q && <p className="muted sm">No hay juegos creados. <a className="link" href="#/juegos">Crear uno →</a></p>}
    </div>
  );
}

// Vista de la ventana encima del lienzo del editor (no cuenta vistas ni guarda envíos).
export function PopupPreview({ id, close }) {
  const { state } = useStore();
  const f = (state.forms || []).find(x => x.id === id);
  if (!f) return null;
  return (
    <div className={'ed-pop-prev ' + f.type} onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }}>
      <div className="sf" style={themeVars(state.theme)} {...themeAttrs(state.theme)}>
        <div className="sf-form-modal">
          <button className="sf-form-x" onClick={close} aria-label="Cerrar vista"><X size={16} /></button>
          <FormBody key={f.id + f.fields.length} form={f} preview variant="modal" />
        </div>
      </div>
      <span className="ed-pop-tag">Vista de la ventana · así la verán tus clientes</span>
    </div>
  );
}
