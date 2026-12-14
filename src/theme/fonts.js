// Carga bajo demanda las fuentes de Google del tema y pone el CSS propio (con alcance) en la página.
import { useEffect } from 'react';
import { scopeCss } from './themes.js';

const loaded = new Set(['Inter', 'Playfair Display', 'Space Grotesk', 'DM Serif Display']); // ya vienen en index.html
const SYSTEM = new Set(['Georgia', 'system-ui']);
export function loadFont(name) {
  if (!name || loaded.has(name) || SYSTEM.has(name) || typeof document === 'undefined') return;
  loaded.add(name);
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@400;500;600;700;800&display=swap`;
  document.head.appendChild(l);
}

export function useThemeFonts(theme, scope = '.sf') {
  useEffect(() => { loadFont(theme?.headingFont); loadFont(theme?.bodyFont); }, [theme?.headingFont, theme?.bodyFont]);
  useEffect(() => {
    const id = 'nx-theme-css' + (scope === '.sf' ? '' : scope.replace(/[^a-z0-9]/gi, ''));
    let el = document.getElementById(id);
    const css = theme?.customCss ? scopeCss(theme.customCss, scope) : '';
    if (!css) { el?.remove(); return; }
    if (!el) { el = document.createElement('style'); el.id = id; document.head.appendChild(el); }
    el.textContent = css;
  }, [theme?.customCss, scope]);
}
