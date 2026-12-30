// Plantillas de tiendas de prueba: pesan (catálogos con cientos de fotos), así que solo se baja la que se usa.
// La tienda de un cliente no baja ninguna.
const LOAD = {
  popkids: () => import('./popkids.js').then(m => ({ make: m.popkidsState, version: m.POPKIDS_VERSION })),
  nova: () => import('./nova.js').then(m => ({ make: m.novaState })),
  print3d: () => import('./print3d.js').then(m => ({ make: m.print3dState })),
  market: () => import('./market.js').then(m => ({ make: m.marketState })),
  // `real`: la que se usa al crear la tienda en el servidor (sin datos de ejemplo).
  nucleo: () => import('./nucleo.js').then(m => ({ make: m.nucleoState })),
  perfumes: () => Promise.all([import('./perfumes.js'), import('./perfumes-real.js')]).then(([m, r]) => ({ make: m.perfumesState, real: r.ambarReal, version: m.PERFUMES_VERSION })),
};
const ready = {};
export async function loadTemplate(id) { if (LOAD[id] && !ready[id]) ready[id] = await LOAD[id](); return ready[id]; }
export const template = id => ready[id];
