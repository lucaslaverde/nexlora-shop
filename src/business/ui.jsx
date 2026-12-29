// Piezas de interfaz de Nexlora Business.
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { X, AlertTriangle, Info, CheckCircle2, AlertCircle } from 'lucide-react';

export const BizCtx = createContext(null);
export const useBiz = () => useContext(BizCtx);

const COLORS = ['#6d5efc', '#16a37f', '#e0822b', '#d1477a', '#2f7fd8', '#8a54d8', '#1f9fb0', '#b5563a'];
export function Avatar({ name, size = 40 }) {
  const n = String(name || '?').trim();
  const ini = (n.replace(/^\+/, '').split(/\s+/).slice(0, 2).map(w => w[0]).join('') || '?').toUpperCase();
  let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return <span className="bz-avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38, background: COLORS[h % COLORS.length] }}>{ini}</span>;
}

// «dirty»: si hay algo escrito, cerrar con Escape, la X o tocando afuera pide confirmar.
export function Sheet({ title, onClose, children, footer, wide, dirty }) {
  const box = useRef(null);
  const close = () => { if (!dirty || confirm('¿Cerrar sin guardar? Se pierde lo que escribiste.')) onClose(); };
  const closeRef = useRef(close); closeRef.current = close;
  useEffect(() => {
    const prev = document.activeElement;
    const onKey = e => {
      if (e.key === 'Escape') return closeRef.current();
      if (e.key !== 'Tab' || !box.current) return; // el Tab da la vuelta dentro de la hoja
      const f = [...box.current.querySelectorAll('a[href], button, input, textarea, select')].filter(x => !x.disabled && x.getClientRects().length);
      const a = document.activeElement; if (!f.length) return;
      if (!box.current.contains(a) || (e.shiftKey ? a === f[0] : a === f[f.length - 1])) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
    };
    addEventListener('keydown', onKey);
    box.current?.querySelector('input, textarea, select, button:not([data-close])')?.focus({ preventScroll: true });
    return () => { removeEventListener('keydown', onKey); prev?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="bz-overlay" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div className={`bz-sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <div className="bz-sheet-h"><h2>{title}</h2><button className="bz-iconbtn" data-close onClick={close} aria-label="Cerrar"><X size={18} /></button></div>
        <div className="bz-sheet-b">{children}</div>
        {footer && <div className="bz-sheet-f">{footer}</div>}
      </div>
    </div>
  );
}

export function Note({ kind = 'warn', children }) {
  const I = kind === 'info' ? Info : kind === 'ok' ? CheckCircle2 : AlertTriangle;
  return <div className={`bz-note ${kind === 'warn' ? '' : kind}`}><I size={16} /><div>{children}</div></div>;
}
export function Empty({ icon: I, title, children, action }) {
  return <div className="bz-empty">{I && <I size={34} strokeWidth={1.6} />}<b>{title}</b>{children && <p>{children}</p>}{action}</div>;
}
export function Err({ msg, onClose }) {
  if (!msg) return null;
  return <div className="bz-alert" role="alert"><span>{msg}</span>{onClose && <button className="bz-iconbtn" style={{ width: 24, height: 24 }} onClick={onClose} aria-label="Cerrar"><X size={14} /></button>}</div>;
}

// Avisos cortos abajo de la pantalla.
let toastSet = null;
export const toast = (t, kind) => toastSet?.(t, kind);
export function Toaster() {
  const [t, setT] = useState(null);
  useEffect(() => { toastSet = (x, kind) => setT({ x, kind, k: Date.now() }); return () => { toastSet = null; }; }, []);
  useEffect(() => { if (!t) return; const id = setTimeout(() => setT(null), 2600); return () => clearTimeout(id); }, [t]);
  return t ? <div className={'bz-toast' + (t.kind === 'err' ? ' err' : '')} role={t.kind === 'err' ? 'alert' : 'status'} key={t.k}>{t.kind === 'err' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}{t.x}</div> : null;
}

// Gráfico de barras simple (con texto alternativo para lectores de pantalla).
export function Bars({ data, value, label, mint, fmt = v => v }) {
  const max = Math.max(1, ...data.map(value));
  const total = data.reduce((n, d) => n + value(d), 0);
  const [sel, setSel] = useState(null); const cur = data[sel]; // tocar o pasar por una barra dice el día y el valor
  return (
    <div>
      <p className="bz-help bz-bars-v" aria-live="polite">{cur ? <><b>{fmt(value(cur))}</b> · {label(cur)}</> : <>Total <b>{fmt(total)}</b></>}</p>
      <div className={`bz-bars ${mint ? 'mint' : ''}`} role="img" aria-label={`Total ${fmt(total)}`}>
        {data.map((d, i) => <button key={i} type="button" tabIndex={-1} className={sel === i ? 'on' : ''} onClick={() => setSel(i)} onMouseEnter={() => setSel(i)} onMouseLeave={() => setSel(null)} title={`${label(d)}: ${fmt(value(d))}`}><i style={{ height: `${(value(d) / max) * 100}%` }} /></button>)}
      </div>
      <div className="bz-axis"><span>{data[0] && label(data[0])}</span><span>{data.length > 2 && label(data[Math.floor(data.length / 2)])}</span><span>{data.length > 1 && label(data[data.length - 1])}</span></div>
    </div>
  );
}
export function HBar({ label, value, max, right, color }) {
  return <div className="bz-hbar"><span>{label}</span><div className="bz-meter"><i style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%`, background: color }} /></div><span>{right ?? value}</span></div>;
}

export const dayShort = d => new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
export function ago(d) {
  if (!d) return '';
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'ahora'; if (s < 3600) return `hace ${Math.floor(s / 60)} min`; if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `hace ${Math.floor(s / 86400)} d`;
  return new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}
export const CHANNEL = {
  web: { label: 'Chat web', color: '#6d5efc' }, whatsapp: { label: 'WhatsApp', color: '#25a35a' }, sms: { label: 'SMS', color: '#2f7fd8' },
  email: { label: 'Correo', color: '#e0822b' }, messenger: { label: 'Messenger', color: '#3b6ff5' }, instagram: { label: 'Instagram', color: '#d1477a' },
  nexsocial: { label: 'NexSocial', color: '#0f1430' }, manual: { label: 'Agregado a mano', color: '#8a90ab' }, panel: { label: 'Importado', color: '#8a90ab' },
};

export const go = path => { location.hash = '#' + path; };

// ---------- Instalar como app ----------
let installEvt = null; const installSubs = new Set();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installSubs.forEach(f => f()); });
addEventListener('appinstalled', () => { installEvt = null; installSubs.forEach(f => f()); });
export function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick(n => n + 1); installSubs.add(f); return () => installSubs.delete(f); }, []);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const install = async () => { const e = installEvt; if (!e) return false; e.prompt(); const r = await e.userChoice.catch(() => null); installEvt = null; tick(n => n + 1); return r?.outcome === 'accepted'; };
  return { installed: standalone, canPrompt: !!installEvt, ios, install };
}

