import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useStore } from './store.jsx';
import { currentRoute, enableCleanRoutes } from './router.js';
import { defaultSlug } from './server/client.js';
import Storefront from './storefront/Storefront.jsx';
import ServerGate from './server/ServerGate.jsx';

// El panel y el editor pesan mucho: se descargan solo cuando se abren (la tienda carga más rápido).
const AdminShell = lazy(() => import('./AdminShell.jsx'));
const Editor = lazy(() => import('./editor/Editor.jsx'));
const Loading = () => <div className="gate"><div className="gate-spin" /></div>;

// Ruta actual: del # (panel, editor y enlaces viejos) o de la dirección normal de la tienda pública.
export function useHash() {
  const [h, setH] = useState(() => currentRoute());
  useEffect(() => {
    const f = () => setH(currentRoute());
    window.addEventListener('hashchange', f); window.addEventListener('nx-route', f); window.addEventListener('popstate', f);
    return () => { window.removeEventListener('hashchange', f); window.removeEventListener('nx-route', f); window.removeEventListener('popstate', f); };
  }, []);
  return h;
}

export default function App() {
  const hash = useHash();
  const { server } = useStore();
  // Tienda pública: direcciones normales (/producto/…) en vez de #/tienda/… (dentro de un iframe, no).
  const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();
  // Solo con tienda principal en nx-config.js (NX_DEFAULT_STORE): ahí se publican las páginas /producto/…
  if (server.mode === 'public' && server.status === 'ready' && !embedded && defaultSlug()) enableCleanRoutes();
  // La página publicada se quita apenas la tienda en vivo (o un error) toma su lugar.
  if (server.status !== 'loading') document.getElementById('nx-pre')?.remove();
  let [path] = hash.split('?');
  if (server.mode !== 'demo' && server.status !== 'ready') return <ServerGate />;
  // Un cliente con el enlace público solo ve la tienda (nunca el panel ni el editor).
  if (server.mode === 'public' && !path.startsWith('/tienda')) path = '/tienda';
  if (path.startsWith('/tienda/') || path === '/tienda') return <Storefront path={path.replace(/^\/tienda/, '')} />;
  if (path.startsWith('/vista-previa')) return <Storefront path={path.replace(/^\/vista-previa/, '')} preview />;
  if (path.startsWith('/editor/')) return <Suspense fallback={<Loading />}><Editor pageId={path.split('/')[2]} /></Suspense>;
  return <Suspense fallback={<Loading />}><AdminShell path={path} /></Suspense>;
}

