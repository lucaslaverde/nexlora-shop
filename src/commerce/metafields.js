// Metacampos de producto (como en Shopify): datos extra con nombre y tipo, definidos por tienda.
// Se guardan en p.meta = { clave: valor }. «Oferta» sale sola en la tarjeta y en la ficha mientras esté vigente.
export const META_TYPES = [
  ['texto', 'Texto corto'], ['texto_largo', 'Texto largo'], ['numero', 'Número'],
  ['fecha', 'Fecha'], ['si_no', 'Sí / No'], ['url', 'Enlace'],
];

export const DEFAULT_META = [
  { key: 'oferta', name: 'Oferta', type: 'texto', hint: 'Ej. «2x1», «-20 %», «Envío gratis». Sale como etiqueta en la tienda.', show: true },
  { key: 'oferta_hasta', name: 'Oferta válida hasta', type: 'fecha', hint: 'Después de esta fecha la etiqueta de oferta se esconde sola.' },
  { key: 'material', name: 'Material', type: 'texto', show: true },
  { key: 'cuidados', name: 'Cuidados', type: 'texto_largo', show: true },
  { key: 'edad', name: 'Edad recomendada', type: 'texto', show: true },
  { key: 'temporada', name: 'Temporada / colección', type: 'texto' },
  { key: 'garantia', name: 'Garantía', type: 'texto', show: true },
  { key: 'destacado', name: 'Producto destacado', type: 'si_no' },
];

export const metaDefs = state => state.metafieldDefs || DEFAULT_META;
export const metaKey = name => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '');

const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
// Texto de la oferta si está vigente (sin fecha = siempre).
export function activeOffer(p) {
  const o = p?.meta?.oferta; if (!o) return '';
  const until = p.meta.oferta_hasta;
  return !until || until >= todayStr() ? String(o) : '';
}

export function metaText(def, v) {
  if (v === undefined || v === null || v === '') return '';
  if (def.type === 'si_no') return v ? 'Sí' : 'No';
  if (def.type === 'fecha') { const d = new Date(v + 'T12:00:00'); return isNaN(d) ? v : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }); }
  return String(v);
}
