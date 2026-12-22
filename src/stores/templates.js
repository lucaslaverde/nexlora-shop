// Plantillas de tiendas de prueba: pesan (catálogos con cientos de fotos), así que solo se baja la que se usa.
// La tienda de un cliente no baja ninguna.
const LOAD = {
  popkids: () => import('./popkids.js').then(m => ({ make: m.popkidsState, version: m.POPKIDS_VERSION })),
  nova: () => import('./nova.js').then(m => ({ make: m.novaState })),
  print3d: () => import('./print3d.js').then(m => ({ make: m.print3dState })),
  market: () => import('./market.js').then(m => ({ make: m.marketState })),
  perfumes: () => import('./perfumes.js').then(m => ({ make: m.perfumesState, version: m.PERFUMES_VERSION })),
};
const ready = {};
export async function loadTemplate(id) { if (LOAD[id] && !ready[id]) ready[id] = await LOAD[id](); return ready[id]; }
export const template = id => ready[id];
