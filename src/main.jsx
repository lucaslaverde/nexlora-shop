import React from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store.jsx';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { initialMode } from './server/client.js';
import { currentStore } from './stores/registry.js';
import { loadTemplate } from './stores/templates.js';
import { startLiquid } from './liquid.js';
import { captureAuthHash } from './storefront/buyer.js';
// Mismo orden de siempre: primero los estilos de los componentes, luego los generales.
import './sections/prestige.css';
import './admin/discounts.css';
import './admin/dropship.css';
import './styles.css';
import './storefront/storefront.css';
import './storefront/phase3.css';
import './storefront/landing.css';
import './storefront/phase4.css';
import './admin/phase4.css';
import './storefront/print3d.css';
import './admin/phase3-admin.css';
import './glass.css';
import './admin/pro.css';
import './storefront/theme.css';

captureAuthHash(); // vuelta del correo de la cuenta del comprador (antes de pintar)
startLiquid();

// Enlaces del catálogo (Google/Meta/TikTok): ?producto=<slug> abre esa ficha. Los rastreadores ignoran
// lo que va después de «#», por eso el catálogo manda también el slug en la dirección.
// Solo si no hay ruta: así, al recargar en el carrito, no te devuelve a la ficha.
try {
  const prod = new URLSearchParams(location.search).get('producto');
  if (prod && /^[\w-]{1,120}$/.test(prod) && location.hash.length < 2) location.hash = '#/tienda/producto/' + prod;
} catch { /* */ }

// Sin internet: en producción la app queda guardada en el navegador (public/sw.js).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

const root = createRoot(document.getElementById('root'));
const start = () => root.render(<ErrorBoundary><StoreProvider><App /></StoreProvider></ErrorBoundary>);
if (initialMode() === 'demo') loadTemplate(currentStore().template).then(start, start); else start();
