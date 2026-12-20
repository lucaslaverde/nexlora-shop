// Plantillas de tienda (catálogos grandes): se descargan solo cuando hacen falta (modo demo o crear
// una tienda), para que la tienda publicada cargue rápido.
const T = {};
const LOADERS = { popkids: () => import('./popkids.js'), nova: () => import('./nova.js'), print3d: () => import('./print3d.js') };
export async function loadTemplate(id) { if (LOADERS[id] && !T[id]) T[id] = await LOADERS[id](); return T[id]; }
export const tpl = id => T[id] || null;
export function templateBuilder(id) {
  const m = T[id];
  if (!m) return null;
  return { popkids: m.popkidsState, nova: m.novaState, print3d: m.print3dState }[id] || null;
}
