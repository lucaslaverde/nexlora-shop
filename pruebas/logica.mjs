// Reglas sin navegador: fechas de entrega con festivos, buscador y datos del cliente. Uso: node pruebas/logica.mjs
import { deliveryRange, minutesToCutoff, addShipDays } from '../src/commerce/delivery.js';
import { searchProducts } from '../src/commerce/search.js';
import { CIUDADES, deptOfCity } from '../src/commerce/ciudades.js';
let ok = 0, bad = 0; const eq = (a, b, m) => { const c = JSON.stringify(a) === JSON.stringify(b); c ? ok++ : bad++; console.log((c ? '✓ ' : '✗ ') + m + (c ? '' : ` → ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`)); };
const co = s => new Date(s + '-05:00'); const d = x => new Date(x - 5 * 36e5).toISOString().slice(0, 10);
const st = { settings: { shipping: { cutoffHour: 14, zones: [] } } };
eq(d(addShipDays(co('2026-12-24T10:00'), 1)), '2026-12-26', 'el 25 de diciembre no cuenta (jueves → sábado)');
let r = deliveryRange(st, '1-3 días', co('2026-12-24T15:00')); eq([d(r.ship), d(r.from), d(r.to)], ['2026-12-26', '2026-12-28', '2026-12-30'], 'pedido el 24 después del corte: sale el 26, salta el domingo 27');
r = deliveryRange(st, '24-48 h', co('2026-12-21T09:00')); eq([d(r.from), d(r.to)], ['2026-12-22', '2026-12-23'], '«24-48 h» son 1 a 2 días');
eq(minutesToCutoff(st, co('2026-12-21T13:30')), 30, 'faltan 30 min para el corte'); eq(minutesToCutoff(st, co('2026-12-25T09:00')), 0, 'en festivo no hay despacho');
const P = [{ id: 'a', title: 'Lámpara luna', description: 'Luz cálida', tags: [] }, { id: 'b', title: 'Matera hexagonal', description: 'Para tus plantas con lámpara', tags: ['jardín'] }, { id: 'c', title: 'Llavero', description: 'x', tags: [] }];
const s = q => { const x = searchProducts(P, q); return [...x.score].sort((m, n) => n[1] - m[1]).map(y => y[0]).join(''); };
eq(s('lampara'), 'ab', 'primero el que lo dice en el nombre'); eq(s('LÁMPARAS'), 'ab', 'plural y tildes'); eq(s('lanpara'), 'a', 'error de escritura'); eq(s('jardin'), 'b', 'por etiqueta'); eq(s('zapatos'), '', 'sin resultados no inventa');
eq(deptOfCity('medellin'), 'Antioquia', 'Medellín → Antioquia'); eq(deptOfCity('Barbosa'), '', 'Barbosa existe en dos: no adivina'); eq(Object.keys(CIUDADES).length, 33, '32 departamentos + Bogotá');
console.log(`${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
