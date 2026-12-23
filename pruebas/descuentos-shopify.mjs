// Descuentos con las reglas de Shopify (guía del Cerebro). Sin navegador. Uso: node pruebas/descuentos-shopify.mjs
import { priceCart } from '../src/commerce/pricing.js';
let ok = 0, bad = 0;
const eq = (a, b, m) => { const c = JSON.stringify(a) === JSON.stringify(b); c ? ok++ : bad++; console.log((c ? '✓ ' : '✗ ') + m + (c ? '' : ` → ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`)); };
const P = (id, price, collection = 'ropa') => ({ id, price, collection, title: id });
const L = (p, qty, key = p.id) => ({ key, p, qty });
const NONE = { producto: false, pedido: false, envio: false };
const st = discounts => ({ discounts: discounts.map(d => ({ active: true, uses: 0, ...d })), settings: { shipping: { restPrice: 12000, zones: [] } } });
const a = P('a', 100000), b = P('b', 100000), c = P('c', 100000), m = P('m', 50000, 'perfumes');

// Ejemplo de la guía: $300.000 con 15 % de producto y 10 % de pedido → $229.500.
let s = st([
  { id: 'p15', auto: true, title: 'Oferta 15 %', type: 'porcentaje', value: 15, scope: 'colecciones', targets: ['ropa'], combinesWith: { producto: false, pedido: true, envio: true } },
  { id: 'o10', code: 'PEDIDO10', type: 'porcentaje', value: 10, combinesWith: { producto: true, pedido: true, envio: true } },
]);
let r = priceCart(s, [L(a, 1), L(b, 1), L(c, 1)], { code: 'PEDIDO10' });
eq(r.subtotal - r.discount, 229500, 'producto 15 % y luego pedido 10 % sobre lo rebajado = $229.500');

// Dos % de pedido que combinan: los dos sobre la misma base (10 % + 20 % = 30 %).
s = st([
  { id: 'x', code: 'DIEZ', type: 'porcentaje', value: 10, combinesWith: { producto: true, pedido: true, envio: true } },
  { id: 'y', code: 'VEINTE', type: 'porcentaje', value: 20, combinesWith: { producto: true, pedido: true, envio: true } },
]);
r = priceCart(s, [L(a, 1)], { code: 'DIEZ,VEINTE' });
eq([r.codeDiscount, r.codes.length], [30000, 2], 'dos códigos de pedido en % se suman sobre el subtotal (30 %)');

// Si no combinan: error y se queda el primero.
s.discounts[1].combinesWith = NONE;
r = priceCart(s, [L(a, 1)], { code: 'DIEZ,VEINTE' });
eq([r.codeDiscount, r.codeErrors.VEINTE], [10000, 'Este código no se combina con DIEZ.'], 'código que no combina con otro código → aviso');

// Producto + producto en el MISMO artículo: queda el mejor.
s = st([
  { id: 'q1', auto: true, title: '10 % ropa', type: 'porcentaje', value: 10, scope: 'colecciones', targets: ['ropa'], combinesWith: { producto: true, pedido: true, envio: true } },
  { id: 'q2', code: 'A25', type: 'porcentaje', value: 25, scope: 'productos', targets: ['a'], combinesWith: { producto: true, pedido: true, envio: true } },
]);
r = priceCart(s, [L(a, 1), L(b, 1)], { code: 'A25' });
eq([r.discount, r.autoDiscount, r.codeDiscount], [35000, 10000, 25000], 'en el mismo artículo gana el mejor; en otro artículo aplica el otro');

// Automático que no combina con el código: gana el que más ahorra.
s = st([
  { id: 'au', auto: true, title: 'Oferta 15 %', type: 'porcentaje', value: 15, combinesWith: { producto: false, pedido: false, envio: true } },
  { id: 'r5', code: 'RULETA5', type: 'porcentaje', value: 5, combinesWith: { producto: false, pedido: false, envio: true } },
  { id: 'r30', code: 'RULETA30', type: 'porcentaje', value: 30, combinesWith: { producto: false, pedido: false, envio: true } },
]);
r = priceCart(s, [L(a, 1)], { code: 'RULETA5' });
eq([r.discount, !!r.codeErrors.RULETA5, r.auto?.id], [15000, true, 'au'], 'código peor que el automático → se queda el automático y avisa');
r = priceCart(s, [L(a, 1)], { code: 'RULETA30' });
eq([r.discount, r.auto, r.codes[0]?.code], [30000, null, 'RULETA30'], 'código mejor que el automático → reemplaza al automático');

// Escalonado como automático de producto que se combina con códigos de pedido (si se marca).
s = st([
  { id: 'esc', type: 'escalonado', title: 'Entre más llevas', collections: ['perfumes'], tiers: [{ qty: 2, pct: 10 }, { qty: 3, pct: 15 }], combinesWith: { producto: false, pedido: true, envio: true } },
  { id: 'bv', code: 'BIENVENIDA10', type: 'porcentaje', value: 10, combinesWith: { producto: true, pedido: false, envio: true } },
]);
r = priceCart(s, [L(m, 3)], { code: 'BIENVENIDA10' });
eq([r.tierDiscount, r.codeDiscount], [22500, 12750], 'escalonado 15 % + código de pedido 10 % sobre lo rebajado');
s.discounts[0].combinesWith = { producto: false, pedido: false, envio: true };
r = priceCart(s, [L(m, 3)], { code: 'BIENVENIDA10' });
eq([r.tierDiscount, r.codeDiscount, !!r.codeErrors.BIENVENIDA10], [22500, 0, true], 'escalonado sin combinar → el código no se suma y avisa');

// 2x1 automático: lleva 4, 2 gratis; con máximo 1 uso por pedido, solo 1 gratis.
s = st([{ id: 'bx', auto: true, title: '2x1', type: 'bxgy', buyQty: 1, getQty: 1, value: 100, scope: 'todo' }]);
r = priceCart(s, [L(a, 4)], {});
eq(r.autoDiscount, 200000, '2x1 con 4 en el carrito = 2 gratis');
s.discounts[0].maxUses = 1;
eq(priceCart(s, [L(a, 4)], {}).autoDiscount, 100000, '2x1 con máximo 1 por pedido = 1 gratis');

// Fijo: una vez por pedido (por defecto) o a cada artículo.
s = st([{ id: 'f', code: 'MENOS20', type: 'fijo', value: 20000, scope: 'colecciones', targets: ['ropa'] }]);
eq(priceCart(s, [L(a, 3)], { code: 'MENOS20' }).codeDiscount, 20000, 'fijo una vez por pedido = $20.000');
s.discounts[0].perItem = true;
eq(priceCart(s, [L(a, 3)], { code: 'MENOS20' }).codeDiscount, 60000, 'fijo a cada artículo con 3 productos = $60.000');

// Máximo 5 códigos + 1 de envío; dos de envío no.
const many = Array.from({ length: 6 }, (_, i) => ({ id: 'k' + i, code: 'C' + i, type: 'fijo', value: 1000 }));
s = st([...many, { id: 'e1', code: 'ENVIO1', type: 'envio' }, { id: 'e2', code: 'ENVIO2', type: 'envio' }]);
r = priceCart(s, [L(a, 1)], { code: 'C0,C1,C2,C3,C4,C5,ENVIO1,ENVIO2', department: 'Antioquia' });
eq([r.codeDiscount, !!r.codeErrors.C5, r.shipping, !!r.codeErrors.ENVIO2], [5000, true, 0, true], 'máximo 5 códigos y 1 solo de envío');

// El mismo código escrito de varias formas (espacios, minúsculas, o más largo que 40 letras) cuenta una sola vez.
const C40 = 'A'.repeat(40);
s = st([{ id: 'l40', code: C40, type: 'porcentaje', value: 10, combinesWith: { producto: true, pedido: true, envio: true } }]);
r = priceCart(s, [L(a, 1)], { code: [C40, C40 + '1', ' ' + C40.toLowerCase() + '2 ', C40 + 'ZZ'].join(',') });
eq([r.codeDiscount, r.codes.length], [10000, 1], 'un código repetido con otro texto no se suma dos veces');

// Envío gratis que no combina con la oferta: gana la oferta.
s = st([
  { id: 'of', auto: true, title: 'Oferta', type: 'porcentaje', value: 10, combinesWith: { producto: false, pedido: false, envio: false } },
  { id: 'eg', code: 'ENVIOGRATIS', type: 'envio' },
]);
r = priceCart(s, [L(a, 1)], { code: 'ENVIOGRATIS', department: 'Antioquia' });
eq([r.discount, r.shipping > 0, /mejor combinación/.test(r.codeErrors.ENVIOGRATIS || '')], [10000, true, true], 'envío gratis sin combinar → gana la oferta y avisa');

// Mínimo de compra de un descuento de producto cuenta solo los productos de la promoción.
s = st([{ id: 'mn', code: 'PERF10', type: 'porcentaje', value: 10, scope: 'colecciones', targets: ['perfumes'], minSubtotal: 120000 }]);
r = priceCart(s, [L(m, 2), L(a, 1)], { code: 'PERF10' });
eq(!!r.codeErrors.PERF10, true, 'el mínimo de un descuento de producto mira solo los productos elegidos');

// El envío gratis se revisa contra todo lo puesto, sin importar el orden en que se escriban los códigos.
s = st([
  { id: 'eg2', code: 'ENVIOG', type: 'envio', combinesWith: { producto: true, pedido: true, envio: false } },
  { id: 'ex', code: 'EXCLUSIVO', type: 'porcentaje', value: 10, combinesWith: { producto: false, pedido: false, envio: false } },
]);
for (const ord of ['ENVIOG,EXCLUSIVO', 'EXCLUSIVO,ENVIOG']) {
  r = priceCart(s, [L(a, 1)], { code: ord, department: 'Antioquia' });
  eq([r.codeDiscount, r.shipping > 0, !!r.codeErrors.ENVIOG], [10000, true, true], `envío que no combina pierde en cualquier orden (${ord})`);
}
// Tope de códigos por intento: aunque manden 50, solo se revisan 10.
r = priceCart(s, [L(a, 1)], { code: Array.from({ length: 50 }, (_, i) => 'X' + i).join(',') });
eq(Object.keys(r.codeErrors).length, 10, 'solo se revisan 10 códigos por intento');

console.log(`\n${ok} bien, ${bad} mal`);
process.exit(bad ? 1 : 0);
