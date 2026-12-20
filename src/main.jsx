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
// La fuente se precarga en index.html y se activa aquí (sin código dentro del HTML, por la política de seguridad).
{ const f = document.getElementById('nx-font'); if (f) f.rel = 'stylesheet'; }

// Contra el «clickjacking»: si otra página mete la tienda o el panel en un marco, no se muestra.
// (La vista previa del propio panel es del mismo sitio y sigue funcionando.)
const framedByOther = (() => { if (window.top === window.self) return false; try { return window.top.location.origin !== location.origin; } catch { return true; } })();

// Solo el modo demo (y el panel, por si restablece) usa los catálogos de plantilla: la tienda pública no los descarga.
const mode = initialMode();
const ready = mode === 'public' ? Promise.resolve() : loadTemplate(currentStore().template).catch(() => {});
if (framedByOther) {
  const msg = document.createElement('p'); msg.style.cssText = 'font:16px system-ui;padding:24px';
  const a = document.createElement('a'); a.href = location.href; a.target = '_top'; a.rel = 'noopener'; a.textContent = 'Abrir aquí';
  msg.append('Por seguridad, esta página solo se abre directamente. ', a);
  document.getElementById('root').replaceChildren(msg);
} else {
  ready.then(() => createRoot(document.getElementById('root')).render(<StoreProvider><App /></StoreProvider>));
}
