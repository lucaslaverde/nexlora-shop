import React from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store.jsx';
import App from './App.jsx';
import { startLiquid } from './liquid.js';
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
import './storefront/polish.css';

import { initialMode } from './server/client.js';
import { currentStore } from './stores/registry.js';
import { loadTemplate } from './stores/templates.js';

startLiquid();

// Solo el modo demo (y el panel, por si restablece) usa los catálogos de plantilla: la tienda pública no los descarga.
const mode = initialMode();
const ready = mode === 'public' ? Promise.resolve() : loadTemplate(currentStore().template).catch(() => {});
ready.then(() => createRoot(document.getElementById('root')).render(<StoreProvider><App /></StoreProvider>));
