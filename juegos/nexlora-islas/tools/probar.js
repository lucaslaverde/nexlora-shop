// Pruebas: cada nivel cumple las reglas con su solución y tiene solución única.
const G = require('../js/gen.js'); global.window = {}; require('../js/levels.js');
let fails = 0, total = 0; const counts = [];
for (const W of window.NX_LEVELS) W.levels.forEach((L, li) => {
  total++; const p = { w: L.w, h: L.h, islands: L.i.map(([x, y, n]) => ({ x, y, n })) };
  const edges = G.candidates(p); const val = new Array(edges.length).fill(0); const deg = new Array(p.islands.length).fill(0);
  let ok = true;
  for (const [a, b, c] of L.s) { const k = edges.findIndex(e => (e.a === a && e.b === b) || (e.a === b && e.b === a)); if (k < 0 || c < 1 || c > 2) ok = false; else { val[k] = c; deg[a] += c; deg[b] += c; } }
  edges.forEach((e, i) => { if (val[i]) for (const x of e.cross) if (val[x]) ok = false; });
  p.islands.forEach((s, i) => { if (deg[i] !== s.n || s.n < 1 || s.n > 8) ok = false; });
  if (!G.connected(p.islands.length, edges, val)) ok = false;
  const r = G.countSolutions(p, 3000000);
  if (r.count !== 1 || !r.complete) ok = false;
  counts.push(`${W.id}${li + 1}:${p.islands.length}`);
  if (!ok) { fails++; console.log('FALLA', W.id, li + 1, r.count, r.complete); }
});
// Prueba cruzada del solucionador contra fuerza bruta en puzzles pequeños
let cross = 0;
for (let s = 0; s < 150; s++) {
  const p = G.build(5, 5, 5, G.rngFrom('bf' + s), 0.3); const edges = G.candidates(p); if (edges.length > 9) continue;
  let n = 0; const val = new Array(edges.length).fill(0);
  (function rec(k) { if (k === edges.length) { const deg = new Array(p.islands.length).fill(0); edges.forEach((e, i) => { deg[e.a] += val[i]; deg[e.b] += val[i]; }); if (deg.every((d, i) => d === p.islands[i].n) && edges.every((e, i) => !val[i] || e.cross.every(x => !val[x])) && G.connected(p.islands.length, edges, val)) n++; return; } for (let v = 0; v <= 2; v++) { val[k] = v; rec(k + 1); } val[k] = 0; })(0);
  const r = G.countSolutions(p); if (Math.min(n, 2) !== r.count) { cross++; console.log('DISCREPA', s, n, r.count); }
}
console.log(counts.join(' '));
console.log(`niveles: ${total}, fallas: ${fails}, discrepancias solucionador: ${cross}`);
process.exit(fails || cross ? 1 : 0);
