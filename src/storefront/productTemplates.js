// Plantillas de la página de producto (como las plantillas JSON de Shopify): qué bloques van en la
// columna de compra, en qué orden, cómo se ve la galería y qué va debajo. Cada producto puede usar
// la predeterminada u otra (por ejemplo, una «Landing» para el producto estrella).

export const PRODUCT_BLOCKS = {
  eyebrow: { name: 'Colección (antetítulo)' },
  title: { name: 'Título' },
  rating: { name: 'Estrellas de reseñas' },
  price: { name: 'Precio' },
  photoNote: { name: 'Aviso de foto de referencia' },
  options: { name: 'Opciones (color, tamaño…)' },
  tiers: { name: 'Descuentos por cantidad' },
  limited: { name: 'Edición limitada' },
  description: { name: 'Descripción' },
  specs: { name: 'Ficha técnica' },
  credit: { name: 'Créditos del diseño' },
  buy: { name: 'Cantidad y «Agregar al carrito»', fields: [{ key: 'buyNow', label: 'Botón «Comprar ahora»', type: 'toggle' }], defaults: { buyNow: false } },
  details: { name: 'Descripción y fichas en plegables', fields: [{ key: 'open', label: 'Descripción abierta', type: 'toggle' }], defaults: { open: false } },
  metas: { name: 'Metacampos (material, cuidados…)', fields: [{ key: 'title', label: 'Título (opcional)', type: 'text' }, { key: 'which', label: 'Qué mostrar', type: 'metafield' }], defaults: { title: '', which: 'todos' } },
  stock: { name: 'Aviso de pocas unidades' },
  delivery: { name: 'Fecha de entrega' },
  trust: { name: 'Sellos de confianza', fields: [{ key: 'items', label: 'Sellos', type: 'items', sub: [{ key: 'icon', label: 'Ícono' }, { key: 'text', label: 'Texto' }] }], defaults: { items: [{ icon: '🚚', text: 'Envío a toda Colombia' }, { icon: '🛡️', text: 'Garantía y retracto según la ley' }, { icon: '💳', text: 'Contra entrega o transferencia' }] } },
  accordion: { name: 'Pestañas desplegables', fields: [{ key: 'items', label: 'Pestañas', type: 'items', sub: [{ key: 'q', label: 'Título' }, { key: 'a', label: 'Contenido' }] }], defaults: { items: [{ q: 'Envíos y entregas', a: 'Despachamos a toda Colombia. Te enviamos la guía por WhatsApp apenas sale.' }, { q: 'Cambios y garantía', a: 'Tienes 5 días hábiles de retracto y garantía legal. Escríbenos o radica una PQR.' }] } },
  text: { name: 'Texto libre', fields: [{ key: 'text', label: 'Texto', type: 'textarea' }], defaults: { text: 'Hecho con cuidado en Colombia.' } },
  whatsapp: { name: 'Botón «Pregunta por WhatsApp»', fields: [{ key: 'label', label: 'Texto del botón', type: 'text' }], defaults: { label: 'Pregúntanos por WhatsApp' } },
  share: { name: 'Compartir' },
};
export const BELOW_BLOCKS = {
  reviews: { name: 'Reseñas' },
  related: { name: 'También te puede gustar', fields: [{ key: 'title', label: 'Título', type: 'text' }], defaults: { title: 'También te puede gustar' } },
  features: { name: 'Beneficios (3 columnas)', fields: [{ key: 'items', label: 'Beneficios', type: 'items', sub: [{ key: 'icon', label: 'Ícono' }, { key: 'title', label: 'Título' }, { key: 'text', label: 'Texto' }] }], defaults: { items: [{ icon: '✨', title: 'Calidad', text: 'Revisamos cada pieza antes de enviarla.' }, { icon: '📦', title: 'Empaque seguro', text: 'Llega protegida a tu casa.' }, { icon: '💬', title: 'Te acompañamos', text: 'Resolvemos tus dudas por WhatsApp.' }] } },
};

export const LAYOUT = {
  gallery: [['izquierda', 'Galería a la izquierda'], ['derecha', 'Galería a la derecha'], ['arriba', 'Galería grande arriba']],
  thumbs: [['abajo', 'Miniaturas abajo'], ['lado', 'Miniaturas al lado'], ['cuadricula', 'Todas las fotos en cuadrícula']],
};

const b = (type, extra = {}) => ({ type, on: true, settings: structuredClone(PRODUCT_BLOCKS[type]?.defaults || BELOW_BLOCKS[type]?.defaults || {}), ...extra });
const STD = ['eyebrow', 'title', 'rating', 'price', 'photoNote', 'options', 'tiers', 'limited', 'description', 'specs', 'credit', 'buy', 'stock', 'delivery'];

export const DEFAULT_TEMPLATE = { id: 'default', name: 'Predeterminada', gallery: 'izquierda', thumbs: 'abajo', sticky: false, mobileBar: false, blocks: STD.map(t => b(t)), below: [b('reviews'), b('related')] };

// Como la ficha del tema Prestige de Shopify (POP KIDS): título → precio → talla → color → cantidad →
// Agregar al carrito → Comprar ahora, y debajo los plegables Descripción, Características y Recomendaciones.
export const PRESTIGE_TEMPLATE = { id: 'tp-prestige', name: 'Moda (como Prestige)', gallery: 'izquierda', thumbs: 'lado', sticky: true, mobileBar: true,
  blocks: [b('title'), b('price'), b('options'), b('buy', { settings: { buyNow: true } }), b('stock'), b('details'), b('whatsapp')], below: [b('related')] };

export const PRESET_TEMPLATES = [
  DEFAULT_TEMPLATE,
  PRESTIGE_TEMPLATE,
  { id: 'tp-landing', name: 'Producto estrella (landing)', gallery: 'izquierda', thumbs: 'cuadricula', sticky: true, mobileBar: true,
    blocks: ['eyebrow', 'title', 'rating', 'price', 'options', 'tiers', 'buy', 'delivery', 'trust', 'description', 'accordion', 'whatsapp', 'share'].map(t => b(t)), below: [b('features'), b('reviews'), b('related')] },
  { id: 'tp-minimal', name: 'Minimalista', gallery: 'derecha', thumbs: 'lado', sticky: true, mobileBar: false,
    blocks: ['title', 'price', 'options', 'buy', 'description', 'specs', 'accordion'].map(t => b(t)), below: [b('related')] },
  { id: 'tp-regalo', name: 'Regalo / temporada', gallery: 'arriba', thumbs: 'abajo', sticky: false, mobileBar: true,
    blocks: ['title', 'rating', 'price', 'text', 'options', 'buy', 'delivery', 'trust', 'description', 'whatsapp'].map(t => b(t, t === 'text' ? { settings: { text: '🎁 Ideal para regalar: lo empacamos listo para entregar.' } } : {})), below: [b('features'), b('reviews'), b('related')] },
];

export const newBlock = type => b(type);
export function templateFor(state, product) {
  const list = state.productTemplates?.length ? state.productTemplates : [DEFAULT_TEMPLATE];
  return list.find(t => t.id === product?.template) || list.find(t => t.id === 'default') || list[0];
}
