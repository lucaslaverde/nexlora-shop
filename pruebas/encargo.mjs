// Lo que se vende por encargo no muestra urgencia falsa («¡Quedan 3!»), y donde sí hay inventario el aviso sigue.
// Requiere: npx vite preview --port 4317   ·   Uso: node pruebas/encargo.mjs
import { correr } from './base.mjs';
const quedan = p => p.evaluate(() => (document.body.innerText.match(/¡Quedan[^\n]*/g) || []));
await correr({
  'Impresión 3D: ficha sin «¡Quedan N!»': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'print3d', movil: true });
    const slug = (await p.estado()).products.find(x => x.variants?.length && x.variants.reduce((a, v) => a + v.stock, 0) <= 5)?.slug;
    check(!!slug, 'hay una pieza con cupo corto: ' + slug);
    await p.ir('/tienda/producto/' + slug); let n = []; for (let i = 0; i < 22; i++) { await sleep(500); n.push(...await quedan(p)); }
    check(!n.length, 'en 11 s no sale urgencia ' + n[0]); check(!p.errs.length, 'sin errores: ' + p.errs.join(' | '));
  },
  'Con inventario de verdad el aviso sigue': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'perfumes', movil: true });
    await p.evaluate(() => localStorage.setItem('nx-game-done-am-ruleta', '1'));
    await p.ir('/tienda'); await sleep(2500); check((await quedan(p)).length > 0, 'la tienda de ejemplo con stock sí avisa');
  },
});
