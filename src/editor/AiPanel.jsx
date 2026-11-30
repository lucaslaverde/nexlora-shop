import React, { useState } from 'react';
import { useStore } from '../store.jsx';
import { generateSections } from '../ai/features.js';
import { useAi, AiButton, AiGate, AiError } from '../ai/AiBits.jsx';

const IDEAS = [
  'Una sección de Navidad con cuenta regresiva hasta el 24 de diciembre y los cafés más vendidos',
  'Beneficios de suscribirse: café fresco cada mes, envío gratis y 10 % de descuento',
  'Página de regalos corporativos: cajas para empresas, pedidos desde 10 unidades y contacto por WhatsApp',
];

// Asistente de diseño con Claude: crea secciones o la página entera a partir de una descripción.
// Todo entra como borrador y se puede deshacer con Ctrl+Z.
export default function AiPanel({ page, sections, commit, endIndex, toast }) {
  const { state, mutate } = useStore();
  const [brief, setBrief] = useState('');
  const ai = useAi();
  const add = async () => {
    const r = await ai.run(() => generateSections(state, brief));
    if (!r?.sections.length) return;
    const next = [...sections]; next.splice(endIndex, 0, ...r.sections); commit(next);
    toast(`La IA agregó ${r.sections.length} ${r.sections.length === 1 ? 'sección' : 'secciones'}. Ctrl+Z para deshacer.`);
  };
  const whole = async () => {
    const r = await ai.run(() => generateSections(state, brief, { wholePage: true }));
    if (!r?.sections.length) return;
    commit(r.sections);
    if (r.seo?.title) mutate(st => { const p = st.pages.find(x => x.id === page.id); p.seo = { title: r.seo.title.slice(0, 70), description: (r.seo.description || '').slice(0, 170) }; });
    toast('La IA armó la página completa como borrador. Revísala y publica. Ctrl+Z para volver.');
  };
  return (
    <div className="pad stack">
      <h4>Diseñar con IA</h4>
      <AiGate>
        <textarea className="input" rows={5} value={brief} onChange={e => setBrief(e.target.value)} placeholder="Describe lo que quieres: «una portada para el lanzamiento del café de Nariño, con beneficios y preguntas frecuentes»" aria-label="Qué quieres crear" />
        <div className="chips" style={{ margin: 0 }}>{IDEAS.map(i => <button key={i} onClick={() => setBrief(i)}>{i.slice(0, 42)}…</button>)}</div>
        <AiButton busy={ai.busy} disabled={brief.trim().length < 8} onClick={add}>Agregar secciones</AiButton>
        <button className="btn" disabled={ai.busy || brief.trim().length < 8} onClick={whole}>Rehacer toda la página</button>
        <AiError error={ai.error} />
        <p className="muted sm">Usa tus productos, tus colecciones y las fotos que ya tienes. Todo queda como borrador: nada sale en vivo hasta que publiques.</p>
      </AiGate>
    </div>
  );
}
