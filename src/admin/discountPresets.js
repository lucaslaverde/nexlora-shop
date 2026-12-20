// Plantillas de descuentos como las que trae Shopify. Se agregan APAGADAS: no cambian ningún precio
// hasta que el dueño las revise y las active. Cada una guarda `preset` para no duplicarla.
import { uid } from '../seed.js';
import { isAuto } from '../commerce/collections.js';

const ALL = { producto: true, pedido: true, envio: true };
const ONLY_SHIP = { producto: false, pedido: false, envio: true };

// La primera colección manual de la tienda (las automáticas no se pueden elegir en un descuento).
const firstCol = state => state.collections.find(c => !isAuto(c))?.id;

export const PRESETS = [
  { id: 'bienvenida', group: 'Código', title: 'Bienvenida 10 %', text: '10 % en el primer pedido, una vez por cliente.',
    make: () => ({ code: 'BIENVENIDA10', type: 'porcentaje', value: 10, scope: 'todo', once: true, combinesWith: ONLY_SHIP }) },
  { id: 'monto-minimo', group: 'Código', title: '$10.000 desde $100.000', text: 'Un valor fijo menos cuando la compra pasa de un monto.',
    make: () => ({ code: 'AHORRA10K', type: 'fijo', value: 10000, scope: 'todo', minSubtotal: 100000, combinesWith: ONLY_SHIP }) },
  { id: 'vip', group: 'Código', title: 'VIP 20 % (50 usos)', text: 'Para influenciadores o clientes fieles, con tope de usos.',
    make: () => ({ code: 'VIP20', type: 'porcentaje', value: 20, scope: 'todo', limit: 50, combinesWith: ONLY_SHIP }) },
  { id: 'envio-codigo', group: 'Código', title: 'Código de envío gratis', text: 'El cliente lo escribe y no paga envío.',
    make: () => ({ code: 'ENVIOGRATIS', type: 'envio', value: 0, combinesWith: ALL }) },
  { id: '2x1', group: 'Automático', title: '2x1', text: 'Lleva 2 y paga 1: la unidad más barata sale gratis.',
    make: () => ({ auto: true, title: '2x1', type: 'bxgy', buyQty: 1, getQty: 1, value: 100, scope: 'todo', combinesWith: ONLY_SHIP }) },
  { id: '3x2', group: 'Automático', title: '3x2', text: 'Lleva 3 y paga 2.',
    make: () => ({ auto: true, title: '3x2', type: 'bxgy', buyQty: 2, getQty: 1, value: 100, scope: 'todo', combinesWith: ONLY_SHIP }) },
  { id: 'segunda-50', group: 'Automático', title: 'Segunda unidad a mitad de precio', text: 'La segunda unidad con 50 % menos.',
    make: () => ({ auto: true, title: 'Segunda unidad a mitad de precio', type: 'bxgy', buyQty: 1, getQty: 1, value: 50, scope: 'todo', combinesWith: ONLY_SHIP }) },
  { id: 'coleccion-15', group: 'Automático', title: '15 % en una colección', text: 'Se aplica solo a los productos de la colección que elijas.',
    make: state => ({ auto: true, title: '15 % en la colección', type: 'porcentaje', value: 15, scope: 'colecciones', targets: firstCol(state) ? [firstCol(state)] : [], combinesWith: ONLY_SHIP }) },
  { id: 'envio-auto', group: 'Automático', title: 'Envío gratis automático', text: 'Sin código, desde un monto y en los departamentos que elijas.',
    make: () => ({ auto: true, title: 'Envío gratis desde $200.000', type: 'envio', value: 0, minSubtotal: 200000, shipDepartments: [], combinesWith: ALL }) },
  { id: 'escalonado', group: 'Automático', title: 'Escalonado por cantidad', text: '1 = 5 %, 2 = 10 %, 3 o más = 15 % en una colección.',
    make: state => ({ title: 'Entre más llevas, más ahorras', type: 'escalonado', automatic: true, collections: firstCol(state) ? [firstCol(state)] : [], tiers: [{ qty: 1, pct: 5 }, { qty: 2, pct: 10 }, { qty: 3, pct: 15 }], combinable: false, value: 0, minSubtotal: 0 }) },
];

// ¿Ya existe en la tienda? Por la marca `preset` o porque ya hay un descuento con el mismo código.
export function presetExists(state, p) {
  if (state.discounts.some(d => d.preset === p.id)) return true;
  const code = p.make(state).code;
  return !!code && state.discounts.some(d => d.code && d.code.toUpperCase() === code);
}

export function buildPreset(state, p) {
  const base = p.make(state);
  return {
    id: uid('d'), preset: p.id, code: '', title: '', auto: false, scope: 'todo', targets: [], minSubtotal: 0, minQty: 0, limit: null, once: false,
    uses: 0, startsAt: new Date().toISOString(), endsAt: null, ...base, active: false,
  };
}
