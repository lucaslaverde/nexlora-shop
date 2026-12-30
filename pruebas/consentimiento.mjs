// El SÍ del chat vale solo para el pedido exacto del resumen, y una sola vez.
import { build } from 'esbuild'; import { pathToFileURL } from 'node:url'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.location = { hash: '', search: '', pathname: '/', origin: 'http://x', href: 'http://x/' }; globalThis.window = globalThis; 
const out = join(mkdtempSync(join(tmpdir(), 'nx-')), 'a.mjs');
await build({ stdin: { contents: "export { think } from './src/assistant/brain.js'; export { budgetIn } from './src/assistant/pc.js'; export { nucleoState } from './src/stores/nucleo.js'; export { initialState } from './src/store.jsx';", resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', outfile: out, loader: { '.css': 'empty' }, define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env': '{}' }, jsx: 'automatic', logLevel: 'error', banner: { js: "import{createRequire}from'module';const require=createRequire(import.meta.url);" } });
const { think, nucleoState, initialState } = await import(pathToFileURL(out)); let ok = 0, mal = 0; const check = (c, m) => { c ? ok++ : mal++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const hasta = () => { const st = nucleoState(initialState()), cv = { channel: 'web', server: true, status: 'abierta', messages: [] }; const di = t => think(st, cv, t); for (const m of ['quiero el Núcleo Juego', 'Laura Gómez', '3001234567', 'Bogotá, calle 100 # 15-20', 'transferencia']) di(m); return { di, cv }; };
const pide = r => r.some(x => x.order), resumen = r => r.some(x => /Resumen/.test(x.text));
{ const { di } = hasta(); const r = di('Sí, acepto.'); check(pide(r) && r.find(x => x.order).order.customer.city === 'Bogotá', 'con SÍ se crea'); }
{ const { di, cv } = hasta(); di('si'); const r = di('si'); check(!pide(r), 'un segundo SÍ no lo repite'); check(resumen(r), 'y vuelve a mostrar el resumen'); }
for (const m of ['si, pero cambia la direccion a calle 50 # 10-20', 'si pero mejor a Cali', 'si tengo una duda']) { const { di } = hasta(); check(!pide(di(m)), `«${m}» no crea el pedido`); }
{ const { di } = hasta(); const r = di('mejor a Medellín, calle 50 # 10-20'); check(resumen(r) && /Medellín/.test(r.at(-1).text), 'si cambia la dirección, muestra otro resumen'); check(pide(di('si')), 'y el SÍ nuevo sí vale'); }
{ const { di, cv } = hasta(); cv.session.cart[0].qty = 3; const r = di('si'); check(!pide(r) && resumen(r), 'si cambia el carrito, vuelve a preguntar'); }
console.log(`${ok} bien, ${mal} mal`); process.exit(mal ? 1 : 0);
