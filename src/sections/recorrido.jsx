// Sección «Recorrido 3D»: el producto se queda fijo en pantalla y se abre por piezas mientras el cliente desliza.
// El 3D vive en public/demos/recorrido3d (pieza.html) dentro de un iframe del mismo sitio: solo se carga al acercarse
// y, si el equipo no puede con 3D, queda la imagen con los mismos textos y botón.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { safeLink } from '../blog.js';
import { T, Btn, EditCtx } from './registry.jsx';

export const MODELOS_3D = {
  'Audífonos (se desarman)': { id: 'audifonos', tono: '#2f5d50', fondo: '#dfe6e3' },
  'Perfume (se abre y rocía)': { id: 'perfume', tono: '#c9781f', fondo: '#4a2530' },
  'Lámpara (se imprime y enciende)': { id: 'lampara', tono: '#f2ede4', fondo: '#c5ccd4' },
  'Edificio (se abre por pisos)': { id: 'torre', tono: '', fondo: '#a9c0cf' },
  'Mi modelo (archivo GLB)': { id: 'propio', tono: '', fondo: '#e4e5e7' },
};
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : d);
const oscuroDe = c => { const n = parseInt(c.slice(1), 16), f = x => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255) < 0.2; };
const suave = (p, a, b) => { const t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
const scrollDe = el => { for (let e = el?.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowY)) return e; return null; };

function Recorrido3D({ s }) {
  const { editing } = useContext(EditCtx);
  const caja = useRef(null), marco = useRef(null), textos = useRef(null), ultimo = useRef(0);
  const m = MODELOS_3D[s.modelo] || Object.values(MODELOS_3D)[0];
  const fondo = hex(s.fondo, m.fondo), pasos = s.items || [];
  const [cerca, setCerca] = useState(false), [listo, setListo] = useState(false), [error, setError] = useState(''), [oscuro, setOscuro] = useState(oscuroDe(fondo)), [alto, setAlto] = useState(0), [angosto, setAngosto] = useState(false), [quieta, setQuieta] = useState(false);
  const base = import.meta.env.BASE_URL || '/';
  const cfg = { modelo: m.id, tono: hex(s.tono, m.tono), fondo, marca: s.marca || '', glb: s.glb || '', etiquetas: s.etiquetas !== false, nombres: String(s.nombres || '').split(',').map(x => x.trim()).filter(Boolean),
    dx: angosto ? 0 : s.lado === 'derecha' ? -0.17 : 0.17, dy: angosto ? -0.13 : 0, zoom: angosto ? 1.45 : m.id === 'audifonos' ? 1.55 : 1.12 };
  // Foto mientras carga: la propia o la de muestra. Si cambiaron colores o marca, la de muestra no coincide y solo sale si el 3D falla.
  const deMuestra = m.id !== 'propio' && ((!hex(s.tono) && !hex(s.fondo) && !s.marca) || error) ? `${base}demos/recorrido3d/portada-${m.id}.jpg` : '';
  const foto = s.foto || deMuestra;
  const firma = JSON.stringify(cfg);
  const enviar = d => marco.current?.contentWindow?.postMessage(d, location.origin);

  useEffect(() => { setOscuro(oscuroDe(fondo)); }, [fondo]);
  useEffect(() => { setError(''); enviar({ nx3d: cfg }); enviar({ nx3dp: ultimo.current }); }, [firma]);
  useEffect(() => {
    const oir = e => {
      if (e.origin !== location.origin || !marco.current || e.source !== marco.current.contentWindow) return;
      const k = e.data?.nx3d;
      if (k === 'lista') { enviar({ nx3d: cfg }); enviar({ nx3dp: ultimo.current }); }
      if (k === 'listo') { setListo(true); setError(''); }
      if (k === 'luz') setOscuro(!!e.data.oscuro);
      if (k === 'error') { setListo(false); setError(e.data.motivo || 'No se pudo cargar'); }
    };
    addEventListener('message', oir); return () => removeEventListener('message', oir);
  }, [firma]);
  useEffect(() => {
    const el = caja.current, sc = scrollDe(el); let pedido = 0;
    // En las miniaturas (catálogo de secciones y de temas) queda la foto: no se gasta 3D ni se alarga la página.
    if (el.closest('[inert]')) { setQuieta(true); return undefined; }
    const medir = () => { pedido = 0;
      // El editor encoge la vista de PC con zoom: z pasa de píxeles de pantalla a píxeles de la sección.
      const r = el.getBoundingClientRect(), z = r.width / el.offsetWidth || 1,
        pad = sc ? parseFloat(getComputedStyle(sc).paddingTop) || 0 : 0, libre = sc ? sc.clientHeight - pad : innerHeight;
      // En la vista de PC del editor el lienzo es alto y angosto: se respeta la forma de una pantalla de PC.
      const h = z < 0.99 ? Math.min(libre, r.width * 0.62) : libre, y0 = sc ? sc.getBoundingClientRect().top + pad : 0;
      setAlto(sc ? Math.round(h / z) : 0); setAngosto(r.width / h < 0.95);
      if (r.top - y0 < h * 2 && r.bottom - y0 > -h) setCerca(true);
      const p = Math.min(1, Math.max(0, (y0 - r.top) / Math.max(1, r.height - h))); ultimo.current = p; enviar({ nx3dp: p });
      const hijos = textos.current?.children || [], n = hijos.length - 1;
      [...hijos].forEach((c, i) => {
        const a = i ? 0.16 + (i - 1) * 0.84 / n : -1, b = i ? 0.16 + i * 0.84 / n : n ? 0.13 : 2;
        const v = Math.min(i ? suave(p, a, a + 0.05) : 1, i === n ? 1 : 1 - suave(p, b - 0.05, b));
        c.style.opacity = v; c.style.visibility = v > 0.02 ? 'visible' : 'hidden';
      });
    };
    const pide = () => { pedido ||= requestAnimationFrame(medir); };
    medir(); const blanco = sc || window; blanco.addEventListener('scroll', pide, { passive: true }); addEventListener('resize', pide);
    const ro = new ResizeObserver(pide); ro.observe(el);
    return () => { cancelAnimationFrame(pedido); blanco.removeEventListener('scroll', pide); removeEventListener('resize', pide); ro.disconnect(); };
  }, [pasos.length]);

  const largo = Math.min(8, Math.max(3, +s.largo || 5));
  return (
    <div ref={caja} className={'sf-r3d' + (oscuro ? ' oscuro' : '') + (s.lado === 'derecha' ? ' der' : '') + (angosto ? ' angosto' : '') + (quieta ? ' quieta' : '')} style={{ '--r3-alto': alto ? alto + 'px' : undefined, '--r3-largo': largo, background: fondo }}>
      <div className="sf-r3d-fijo">
        {!listo && foto && <img className="sf-r3d-foto" src={foto} alt="" loading="lazy" />}
        {cerca && <iframe ref={marco} className={listo ? 'on' : ''} src={`${base}demos/recorrido3d/pieza.html`} title={'Vista 3D: ' + (s.title || 'producto')} tabIndex={-1} aria-hidden="true" />}
        {error && editing && <p className="sf-r3d-error">No se ve el 3D: {error}.</p>}
        <div className="sf-r3d-textos" ref={textos}>
          <div><T k="title" as="h2" /><T k="text" as="p" /><Btn k="button" linkKey="link" /></div>
          {pasos.map((_, i) => <div key={i}><T path={['items', i, 'title']} as="h3" /><T path={['items', i, 'text']} as="p" />{i === pasos.length - 1 && s.button ? <a className="sf-btn" href={safeLink(s.link, '#/tienda')}>{s.button}</a> : null}</div>)}
        </div>
      </div>
    </div>
  );
}

export const RECORRIDO_SECTIONS = {
  'recorrido-3d': {
    name: 'Recorrido 3D al deslizar', cat: 'Destacado', C: Recorrido3D, pad: [0, 0],
    fields: [
      { key: 'modelo', label: 'Modelo', type: 'select', options: Object.keys(MODELOS_3D) },
      { key: 'glb', label: 'Enlace https de tu archivo GLB (solo con «Mi modelo»; cada pieza separada se abre sola)', type: 'text' },
      { key: 'tono', label: 'Color del producto', type: 'color' }, { key: 'fondo', label: 'Color del fondo', type: 'color' },
      { key: 'marca', label: 'Marca en el frasco (solo perfume)', type: 'text' },
      { key: 'foto', label: 'Foto mientras carga el 3D (opcional, con el mismo fondo)', type: 'image' },
      { key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' },
      { key: 'items', label: 'Momentos del recorrido', type: 'items', sub: [{ key: 'title', label: 'Título' }, { key: 'text', label: 'Texto' }], blank: { title: 'Otro momento', text: 'Qué ve el cliente aquí.' } },
      { key: 'button', label: 'Botón', type: 'text' }, { key: 'link', label: 'Enlace', type: 'link' },
      { key: 'etiquetas', label: 'Mostrar el nombre de cada pieza', type: 'toggle' }, { key: 'nombres', label: 'Nombres de las piezas (separados por coma, opcional)', type: 'text' },
      { key: 'lado', label: 'Textos a la', type: 'select', options: ['izquierda', 'derecha'] }, { key: 'largo', label: 'Duración (pantallas)', type: 'range', min: 3, max: 8 },
    ],
    defaults: { modelo: Object.keys(MODELOS_3D)[0], glb: '', tono: '', fondo: '', marca: '', foto: '', title: 'Míralo por dentro', text: 'Desliza y se abre pieza por pieza.', items: [{ title: 'Cada pieza, con su nombre', text: 'Cuenta aquí qué hace especial a tu producto.' }, { title: 'Listo para usar', text: 'Cierra con la razón para comprarlo.' }], button: 'Comprar', link: '#/tienda', etiquetas: true, nombres: '', lado: 'izquierda', largo: 5 },
  },
};
