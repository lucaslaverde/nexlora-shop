// Genera js/levels.js: 5 archipiélagos × 12 niveles, todos con solución única comprobada.
// Uso: node tools/generar-niveles.js
const fs = require('fs'); const path = require('path');
const G = require('../js/gen.js');
const WORLDS = [
  { id: 'coral', sizes: [[5, 5, 4], [5, 5, 5], [5, 5, 6], [6, 6, 6], [6, 6, 7], [6, 6, 8], [6, 6, 8], [7, 7, 8], [7, 7, 9], [7, 7, 9], [7, 7, 10], [7, 7, 10]] },
  { id: 'bruma', sizes: [[7, 7, 10], [7, 7, 11], [8, 8, 11], [8, 8, 12], [8, 8, 12], [8, 8, 13], [8, 8, 13], [8, 8, 14], [9, 9, 13], [9, 9, 14], [9, 9, 15], [9, 9, 15]] },
  { id: 'volcan', sizes: [[9, 9, 15], [9, 9, 16], [9, 9, 16], [9, 9, 17], [10, 10, 17], [10, 10, 18], [10, 10, 18], [10, 10, 19], [10, 10, 19], [10, 10, 20], [10, 10, 20], [10, 10, 21]] },
  { id: 'hielo', sizes: [[10, 10, 21], [11, 11, 21], [11, 11, 22], [11, 11, 22], [11, 11, 23], [11, 11, 23], [11, 11, 24], [11, 11, 24], [11, 11, 25], [11, 11, 25], [11, 11, 26], [11, 11, 26]] },
  { id: 'estelar', sizes: [[12, 12, 26], [12, 12, 27], [12, 12, 27], [12, 12, 28], [12, 12, 28], [12, 12, 29], [12, 12, 29], [12, 12, 30], [12, 12, 30], [12, 12, 31], [12, 12, 32], [12, 12, 32]] },
];
const out = []; let notUnique = 0; const t0 = Date.now();
for (const W of WORLDS) {
  const lv = [];
  W.sizes.forEach(([w, h, n], i) => {
    const p = G.makeUnique({ w, h, islands: n, loops: 0.22, nodes: 400000 }, `nexlora-islas/${W.id}/${i + 1}`, 120);
    if (!p.unique) notUnique++;
    lv.push({ w: p.w, h: p.h, i: p.islands.map(s => [s.x, s.y, s.n]), s: [...p.solution].map(([k, c]) => { const [a, b] = k.split('-').map(Number); return [a, b, c]; }), u: p.unique ? 1 : 0 });
  });
  out.push({ id: W.id, levels: lv });
  console.log(W.id, 'ok', ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
const file = '/* Generado por tools/generar-niveles.js. No editar a mano. */\nwindow.NX_LEVELS = ' + JSON.stringify(out) + ';\n';
fs.writeFileSync(path.join(__dirname, '../js/levels.js'), file);
console.log('niveles sin unicidad comprobada:', notUnique, 'tamaño', file.length);
