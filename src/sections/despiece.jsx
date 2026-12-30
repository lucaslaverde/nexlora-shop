// Sección «Despiece realista»: fotogramas renderizados con luz real que avanzan al deslizar (como las páginas de Apple).
// Carpeta en public/: info.json { n, formatos: { ancho: { w, h }, alto: { w, h } }, fondo, etiquetas: [{ t, de, a, ancho: [[x, y]…], alto: [[x, y]…] }] }
// más ancho/000.webp… y alto/000.webp… (celular). Sin red o sin fotogramas queda la primera imagen con los textos.
import React, { useEffect, useRef, useState } from 'react';
import { safeLink } from '../blog.js';
import { T, Btn } from './registry.jsx';

const suave = (p, a, b) => { const t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
const scrollDe = el => { for (let e = el?.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowY)) return e; return null; };
const ruta = c => (import.meta.env.BASE_URL || '/') + String(c || '').replace(/[^a-z0-9/_-]/gi, '').replace(/^\/+|\/+$/g, '');
const num = i => String(i).padStart(3, '0');

function Despiece({ s }) {
  const caja = useRef(null), lienzo = useRef(null), textos = useRef(null), rotulos = useRef(null);
  const [info, setInfo] = useState(null), [quieta, setQuieta] = useState(false), [alto, setAlto] = useState(0), [angosto, setAngosto] = useState(false);
  const base = ruta(s.carpeta), pasos = s.items || [];
  useEffect(() => { let off = false; fetch(base + '/info.json').then(r => r.json()).then(d => { if (!off) setInfo(d); }).catch(() => {}); return () => { off = true; }; }, [base]);

  useEffect(() => {
    const el = caja.current; if (!el || !info) return undefined;
    if (el.closest('[inert]')) { setQuieta(true); return undefined; }
    const sc = scrollDe(el), cv = lienzo.current, ctx = cv.getContext('2d'), n = info.n;
    let modo = '', fotos = [], pedido = 0, vivo = true, ultimo = -1, meta = 0, actual = 0, cola = [], activas = 0;
    const lista = i => fotos[i]?.complete && fotos[i].naturalWidth > 0;
    const cercana = i => { for (let d = 0; d < n; d++) { if (lista(i - d)) return i - d; if (lista(i + d)) return i + d; } return -1; };
    // Primero saltos grandes (se puede deslizar enseguida) y después se rellenan los huecos.
    const bajar = () => { while (vivo && activas < 6 && cola.length) { const i = cola.shift(); if (fotos[i]) continue; activas++; const im = new Image(); fotos[i] = im; im.onload = im.onerror = () => { activas--; if (vivo) { pide(); bajar(); } }; im.src = `${base}/${modo}/${num(i)}.webp`; } };
    const elegir = m => { if (m === modo) return; modo = m; fotos = []; ultimo = -1; const orden = [0]; for (const paso of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += paso) orden.push(i); cola = [...new Set(orden)]; bajar(); };
    const pintar = () => {
      pedido = 0; if (!vivo) return;
      const r = el.getBoundingClientRect(), z = r.width / el.offsetWidth || 1, pad = sc ? parseFloat(getComputedStyle(sc).paddingTop) || 0 : 0;
      const libre = sc ? sc.clientHeight - pad : innerHeight, h = z < 0.99 ? Math.min(libre, r.width * 0.62) : libre, y0 = sc ? sc.getBoundingClientRect().top + pad : 0;
      const est = r.width / h < 0.95; setAlto(sc ? Math.round(h / z) : 0); setAngosto(est); elegir(est ? 'alto' : 'ancho');
      const p = Math.min(1, Math.max(0, (y0 - r.top) / Math.max(1, r.height - h)));
      const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
      meta = p; actual = quieto || Math.abs(meta - actual) < 0.0008 ? meta : actual + (meta - actual) * 0.22;
      const W = cv.clientWidth, H = cv.clientHeight, k = Math.min(2, devicePixelRatio || 1), f = info.formatos[modo];
      if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); ultimo = -1; }
      const i = Math.round(actual * (n - 1)), v = cercana(i), esc = Math.max(W / f.w, H / f.h), ox = (W - f.w * esc) / 2, oy = (H - f.h * esc) / 2;
      if (v >= 0 && v !== ultimo) { ctx.drawImage(fotos[v], ox * k, oy * k, f.w * esc * k, f.h * esc * k); ultimo = v; cv.dataset.foto = v; }
      [...(rotulos.current?.children || [])].forEach((c, j) => { const e = info.etiquetas[j], pos = e[modo]?.[i]; const o = pos ? Math.min(suave(i, e.de, e.de + 5), 1 - suave(i, e.a - 5, e.a)) : 0; c.style.opacity = o; if (pos) c.classList.toggle('izq', ox + pos[0] * f.w * esc + 24 + c.firstChild.offsetWidth > W); if (pos) c.style.transform = `translate(${(ox + pos[0] * f.w * esc).toFixed(1)}px, ${(oy + pos[1] * f.h * esc).toFixed(1)}px)`; });
      const hijos = [...(textos.current?.children || [])], m = hijos.length - 1;
      hijos.forEach((c, j) => { const a = j ? 0.14 + (j - 1) * 0.86 / m : -1, b = j ? 0.14 + j * 0.86 / m : m ? 0.12 : 2; const o = Math.min(j ? suave(actual, a, a + 0.04) : 1, j === m ? 1 : 1 - suave(actual, b - 0.04, b)); c.style.opacity = o; c.style.visibility = o > 0.02 ? 'visible' : 'hidden'; });
      if (actual !== meta) pide();
    };
    const pide = () => { pedido ||= requestAnimationFrame(pintar); };
    pintar(); const blanco = sc || window; blanco.addEventListener('scroll', pide, { passive: true }); addEventListener('resize', pide);
    const ro = new ResizeObserver(() => { ultimo = -1; pide(); }); ro.observe(el);
    return () => { vivo = false; cancelAnimationFrame(pedido); blanco.removeEventListener('scroll', pide); removeEventListener('resize', pide); ro.disconnect(); };
  }, [info, base, pasos.length]);

  return (
    <div ref={caja} className={'sf-r3d sf-desp' + (info?.oscuro ? ' oscuro' : '') + (angosto ? ' angosto' : '') + (quieta ? ' quieta' : '')} style={{ '--r3-alto': alto ? alto + 'px' : undefined, '--r3-largo': Math.min(9, Math.max(3, +s.largo || 6)), background: info?.fondo || '#d9dcde' }}>
      <div className="sf-r3d-fijo">
        <img className="sf-desp-foto" src={`${base}/${angosto ? 'alto' : 'ancho'}/000.webp`} alt="" />
        <canvas ref={lienzo} role="img" aria-label={s.title} />
        <div className="sf-desp-rot" ref={rotulos} aria-hidden="true">{(info?.etiquetas || []).map((e, i) => <span key={i} style={{ opacity: 0 }}><i>{e.t}</i></span>)}</div>
        <div className="sf-r3d-textos" ref={textos}>
          <div><T k="title" as="h1" /><T k="text" as="p" /><div className="sf-desp-btns"><Btn k="button" linkKey="link" />{s.button2 && <a className="sf-desp-b2" href={safeLink(s.link2, '#/tienda')}>{s.button2}</a>}</div></div>
          {pasos.map((_, i) => <div key={i}><T path={['items', i, 'title']} as="h2" /><T path={['items', i, 'text']} as="p" />{i === pasos.length - 1 && s.button ? <a className="sf-btn" href={safeLink(s.link, '#/tienda')}>{s.button}</a> : null}</div>)}
        </div>
      </div>
    </div>
  );
}

export const DESPIECE_SECTIONS = {
  despiece: {
    name: 'Despiece realista al deslizar', cat: 'Destacado', C: Despiece, pad: [0, 0],
    fields: [
      { key: 'carpeta', label: 'Carpeta de fotogramas (la prepara Nexlora)', type: 'text' },
      { key: 'title', label: 'Título', type: 'text' }, { key: 'text', label: 'Texto', type: 'textarea' },
      { key: 'button', label: 'Botón', type: 'text' }, { key: 'link', label: 'Enlace', type: 'link' },
      { key: 'button2', label: 'Segundo botón', type: 'text' }, { key: 'link2', label: 'Enlace del segundo botón', type: 'link' },
      { key: 'items', label: 'Momentos del recorrido', type: 'items', sub: [{ key: 'title', label: 'Título' }, { key: 'text', label: 'Texto' }], blank: { title: 'Otro momento', text: 'Qué ve el cliente aquí.' } },
      { key: 'largo', label: 'Duración (pantallas)', type: 'range', min: 3, max: 9 },
    ],
    defaults: { carpeta: 'nucleo/pc', title: 'Míralo por dentro', text: 'Desliza y se abre pieza por pieza.', button: 'Ver productos', link: '#/tienda/coleccion/todo', button2: '', link2: '', largo: 6, items: [{ title: 'Pieza por pieza', text: 'Cuenta aquí qué hace especial a tu producto.' }] },
  },
};
