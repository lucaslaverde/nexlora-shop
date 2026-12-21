// Buscador de la tienda: sin tildes, singular/plural, tolera errores de escritura y ordena por relevancia.
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ\s]/g, ' ');
const stem = w => (w.length > 5 && /[^aeiou]es$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) ? w.slice(0, -1) : w);
const wordsOf = t => norm(t).split(/\s+/).filter(Boolean).map(stem);
// Distancia de edición con tope (incluye letras cambiadas de lugar).
function near(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let p2 = null, p1 = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p1[j] + 1, c[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      low = Math.min(low, c[j]);
    }
    if (low > max) return false;
    p2 = p1; p1 = c;
  }
  return p1[b.length] <= max;
}
const hit = (list, w, fuzzy) => {
  let best = 0;
  for (const x of list) {
    if (x === w) return 3;
    if (x.startsWith(w)) best = Math.max(best, 2);
    else if (w.length > 3 && x.includes(w)) best = Math.max(best, 1.5);
    else if (fuzzy && w.length >= 4 && near(w, x, w.length >= 8 ? 2 : 1)) best = Math.max(best, 1);
  }
  return best;
};
// Devuelve { score: Map(id → puntos), fuzzy: true si solo hubo resultados parecidos }.
export function searchProducts(products, q, collectionTitle = () => '') {
  const words = wordsOf(q);
  if (!words.length) return null;
  const rows = products.map(p => ({ id: p.id, title: wordsOf(p.title), mid: wordsOf([p.type, p.vendor, (p.tags || []).join(' '), p.sku, collectionTitle(p), ...(p.options || []).flatMap(o => o.values || [])].join(' ')), low: wordsOf(p.description) }));
  const run = fuzzy => {
    const m = new Map();
    for (const r of rows) {
      let total = 0, all = true;
      for (const w of words) {
        const s = Math.max(hit(r.title, w, fuzzy) * 10, hit(r.mid, w, fuzzy) * 4, hit(r.low, w, false));
        if (!s) { all = false; break; }
        total += s;
      }
      if (all) m.set(r.id, total);
    }
    return m;
  };
  const exact = run(false);
  if (exact.size) return { score: exact, fuzzy: false };
  return { score: run(true), fuzzy: true };
}
