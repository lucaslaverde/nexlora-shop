// Si algo falla al dibujar, nunca queda la pantalla en blanco: se explica y se puede seguir.
import React from 'react';

// Después de publicar una versión nueva, una pestaña vieja pide archivos que ya no existen: se recarga sola una vez.
const isOldTab = e => /dynamically imported module|Importing a module|module script|Loading chunk|preload CSS/i.test(e?.message || '');
export function reloadOnce() {
  try { const t = +sessionStorage.getItem('nx-reload') || 0; if (Date.now() - t < 60000) return false; sessionStorage.setItem('nx-reload', String(Date.now())); } catch { return false; }
  location.reload(); return true;
}
export default class ErrorBoundary extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { console.error(err, info?.componentStack); if (isOldTab(err)) reloadOnce(); }
  componentDidUpdate(prev) { if (this.state.err && prev.where !== this.props.where) this.setState({ err: null }); }
  render() {
    const { err } = this.state; if (!err) return this.props.children;
    const shop = location.hash.startsWith('#/tienda') || new URLSearchParams(location.search).has('tienda');
    return (
      <div role="alert" style={{ minHeight: this.props.where ? 320 : '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 460 }}>
          <h1 style={{ fontSize: 24 }}>{shop ? 'Algo no cargó bien' : 'Esta pantalla tuvo un problema'}</h1>
          <p>{shop ? 'Tu carrito sigue guardado. Recarga la página para continuar.' : 'Tus datos guardados siguen ahí. Recarga; si vuelve a pasar, copia el detalle y repórtalo.'}</p>
          <p style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button className="btn primary" onClick={() => location.reload()}>Recargar</button>
            <button className="btn" onClick={() => { location.hash = shop ? '#/tienda' : '#/'; this.setState({ err: null }); }}>Ir al inicio</button>
          </p>
          {!shop && <details><summary>Detalle técnico</summary><pre style={{ whiteSpace: 'pre-wrap', textAlign: 'left', fontSize: 12 }}>{String(err?.stack || err).slice(0, 900)}</pre></details>}
        </div>
      </div>
    );
  }
}
