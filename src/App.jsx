import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useStore } from './store.jsx';
import { initialMode } from './server/client.js';
import ServerGate from './server/ServerGate.jsx';

// Quien visita la tienda no baja el panel ni el editor.
const bringStore = () => import('./storefront/Storefront.jsx');
const Storefront = lazy(bringStore);
const Editor = lazy(() => import('./editor/Editor.jsx'));
const AdminShell = lazy(() => import('./AdminShell.jsx'));
if (initialMode() === 'public') bringStore().catch(() => {}); // a la vez que los datos, no después

function Cargando() { return <div className="nx-load" role="status" aria-label="Cargando"><i /><i /><i /></div>; }

export function useHash() {
  const [h, setH] = useState(() => location.hash.slice(1) || '/');
  useEffect(() => { const f = () => setH(location.hash.slice(1) || '/'); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return h;
}

export default function App() {
  const hash = useHash();
  const { server } = useStore();
  let [path] = hash.split('?');
  const wrap = x => <Suspense fallback={<Cargando />}>{x}</Suspense>;
  if (server.mode !== 'demo' && server.status !== 'ready') return <ServerGate />;
  // Un cliente con el enlace público solo ve la tienda (nunca el panel ni el editor).
  if (server.mode === 'public' && !path.startsWith('/tienda')) path = '/tienda';
  if (path.startsWith('/tienda/') || path === '/tienda') return wrap(<Storefront path={path.replace(/^\/tienda/, '')} />);
  if (path.startsWith('/vista-previa')) return wrap(<Storefront path={path.replace(/^\/vista-previa/, '')} preview />);
  if (path.startsWith('/editor/')) return wrap(<Editor pageId={path.split('/')[2]} viewPath={path.split('/').slice(3).join('/')} />);
  return wrap(<AdminShell path={path} />);
}
