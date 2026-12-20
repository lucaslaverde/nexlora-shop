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
// Tienda pública: la página publicada ya trae el contenido de la ficha (para Google y para que se vea al
// instante). Se deja visible mientras llegan los datos en vivo, en vez de la pantalla de «Conectando…».
if (mode === 'public') { const pre = document.querySelector('#root > .nx-static'); if (pre) { pre.id = 'nx-pre'; document.getElementById('root').before(pre); } }

if (framedByOther) {
  const msg = document.createElement('p'); msg.style.cssText = 'font:16px system-ui;padding:24px';
  const a = document.createElement('a'); a.href = location.href; a.target = '_top'; a.rel = 'noopener'; a.textContent = 'Abrir aquí';
  msg.append('Por seguridad, esta página solo se abre directamente. ', a);
  document.getElementById('root').replaceChildren(msg);
} else {
  ready.then(() => createRoot(document.getElementById('root')).render(<StoreProvider><App /></StoreProvider>));
}
