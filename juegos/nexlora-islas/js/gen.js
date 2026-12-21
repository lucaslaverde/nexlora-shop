/* Nexlora Islas · generador y solucionador de puzzles de puentes.
   Funciona igual en el navegador (window.NXGen) y en Node (module.exports). */
(function (root) {
  'use strict';

  function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rngFrom(seed) {
    let a = typeof seed === 'string' ? hashStr(seed) : seed >>> 0;
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const key = (a, b) => (a < b ? a + '-' + b : b + '-' + a);

  // ---------- Generación: crece el archipiélago desde una isla ----------
  function build(w, h, target, rng, loopChance) {
    const grid = new Int16Array(w * h).fill(-1); // índice de isla
    const occ = new Uint8Array(w * h); // 1 = puente horizontal, 2 = vertical
    const isl = []; const sol = new Map();
    const at = (x, y) => y * w + x;
    const nearIsland = (x, y, ignore) => {
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h) { const g = grid[at(nx, ny)]; if (g >= 0 && g !== ignore) return true; } }
      return false;
    };
    const add = (x, y) => { grid[at(x, y)] = isl.length; isl.push({ x, y, n: 0 }); return isl.length - 1; };
    const link = (a, b, c) => {
      const A = isl[a], B = isl[b];
      if (A.y === B.y) { for (let x = Math.min(A.x, B.x) + 1; x < Math.max(A.x, B.x); x++) occ[at(x, A.y)] = 1; }
      else { for (let y = Math.min(A.y, B.y) + 1; y < Math.max(A.y, B.y); y++) occ[at(A.x, y)] = 2; }
      sol.set(key(a, b), c); A.n += c; B.n += c;
    };
    add(Math.floor(rng() * w), Math.floor(rng() * h));
    let tries = 0;
    while (isl.length < target && tries++ < 4000) {
      const a = Math.floor(rng() * isl.length); const [dx, dy] = DIRS[Math.floor(rng() * 4)];
      const A = isl[a]; const spots = []; let hit = -1;
      for (let k = 1; ; k++) {
        const x = A.x + dx * k, y = A.y + dy * k;
        if (x < 0 || y < 0 || x >= w || y >= h) break;
        const g = grid[at(x, y)]; if (g >= 0) { hit = g; break; }
        if (occ[at(x, y)]) break;
        if (k >= 2 && !nearIsland(x, y, -1)) spots.push([x, y]);
      }
      if (hit >= 0 && !sol.has(key(a, hit)) && rng() < loopChance) { link(a, hit, rng() < 0.3 ? 2 : 1); continue; }
      if (!spots.length) continue;
      const [x, y] = spots[Math.floor(rng() * spots.length)];
      const b = add(x, y); link(a, b, rng() < 0.35 ? 2 : 1);
    }
    return { w, h, islands: isl.map(i => ({ x: i.x, y: i.y, n: i.n })), solution: sol };
  }

  // ---------- Vecinos posibles (puentes candidatos) ----------
  function candidates(p) {
    const { w, h, islands } = p; const idx = new Map(); islands.forEach((s, i) => idx.set(s.y * w + s.x, i));
    const edges = [];
    islands.forEach((s, i) => {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        for (let k = 1; ; k++) {
          const x = s.x + dx * k, y = s.y + dy * k; if (x >= w || y >= h) break;
          const j = idx.get(y * w + x); if (j !== undefined) { edges.push({ a: i, b: j, horiz: dy === 0 }); break; }
        }
      }
    });
    edges.forEach(e => {
      const A = islands[e.a], B = islands[e.b];
      e.x0 = Math.min(A.x, B.x); e.x1 = Math.max(A.x, B.x); e.y0 = Math.min(A.y, B.y); e.y1 = Math.max(A.y, B.y);
    });
    // cruces
    edges.forEach(e => { e.cross = []; });
    for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
      const e = edges[i], f = edges[j]; if (e.horiz === f.horiz) continue;
      const H = e.horiz ? e : f, V = e.horiz ? f : e;
      if (V.x0 > H.x0 && V.x0 < H.x1 && H.y0 > V.y0 && H.y0 < V.y1) { e.cross.push(j); f.cross.push(i); }
    }
    return edges;
  }
  function crosses(e, f) {
    if (e.horiz === f.horiz) return false;
    const H = e.horiz ? e : f, V = e.horiz ? f : e;
    return V.x0 > H.x0 && V.x0 < H.x1 && H.y0 > V.y0 && H.y0 < V.y1;
  }

  // ---------- Reglas ----------
  function connected(n, edges, val) {
    if (!n) return true; const adj = Array.from({ length: n }, () => []);
    edges.forEach((e, i) => { if (val[i] > 0) { adj[e.a].push(e.b); adj[e.b].push(e.a); } });
    const seen = new Uint8Array(n); const st = [0]; seen[0] = 1; let c = 1;
    while (st.length) { const v = st.pop(); for (const u of adj[v]) if (!seen[u]) { seen[u] = 1; c++; st.push(u); } }
    return c === n;
  }

  // ---------- Solucionador: cuenta soluciones (hasta 2) ----------
  function countSolutions(p, limitNodes) {
    const edges = candidates(p); const n = p.islands.length; const E = edges.length;
    const need = p.islands.map(s => s.n); const has = new Int8Array(n);
    const inc = Array.from({ length: n }, () => []); edges.forEach((e, i) => { inc[e.a].push(i); inc[e.b].push(i); });
    const lastEdge = new Int32Array(n).fill(-1); inc.forEach((l, i) => { lastEdge[i] = l.length ? Math.max(...l) : -1; });
    const val = new Int8Array(E).fill(-1); let found = 0, nodes = 0, first = null; const limit = limitNodes || 300000;
    for (let i = 0; i < n; i++) if (lastEdge[i] < 0 && need[i] > 0) return { count: 0, edges };
    function capLeft(i) { let c = 0; for (const k of inc[i]) if (val[k] < 0) { let ok = true; for (const x of edges[k].cross) if (val[x] > 0) { ok = false; break; } if (ok) c += 2; } return c; }
    function rec(k) {
      if (found >= 2 || nodes > limit) return; nodes++;
      if (k === E) { if (connected(n, edges, val)) { found++; if (!first) first = Array.from(val); } return; }
      const e = edges[k];
      let blocked = false; for (const x of e.cross) if (val[x] > 0) { blocked = true; break; }
      const maxV = blocked ? 0 : Math.min(2, need[e.a] - has[e.a], need[e.b] - has[e.b]);
      for (let v = maxV; v >= 0; v--) {
        val[k] = v; has[e.a] += v; has[e.b] += v;
        let ok = true;
        for (const i of [e.a, e.b]) {
          if (lastEdge[i] === k && has[i] !== need[i]) { ok = false; break; }
          if (has[i] + capLeft(i) < need[i]) { ok = false; break; }
        }
        // las islas de los puentes que este bloquea siguen pudiendo completarse
        if (ok && v > 0) for (const x of e.cross) { const f = edges[x]; for (const i of [f.a, f.b]) if (has[i] + capLeft(i) < need[i]) { ok = false; break; } if (!ok) break; }
        if (ok) rec(k + 1);
        has[e.a] -= v; has[e.b] -= v; val[k] = -1;
        if (found >= 2 || nodes > limit) return;
      }
    }
    rec(0);
    return { count: found, complete: nodes <= limit, edges, first };
  }

  // Busca un puzzle con solución única (hasta agotar intentos)
  function makeUnique(spec, seed, maxTries) {
    const rng = rngFrom(seed); let best = null;
    for (let t = 0; t < (maxTries || 60); t++) {
      const p = build(spec.w, spec.h, spec.islands, rng, spec.loops == null ? 0.25 : spec.loops);
      if (p.islands.length < Math.min(spec.islands, 3)) continue;
      const r = countSolutions(p, spec.nodes || 250000);
      if (r.count === 1 && r.complete) { p.unique = true; return p; }
      if (!best || p.islands.length > best.islands.length) best = p;
    }
    best.unique = false; return best;
  }

  const api = { rngFrom, hashStr, build, candidates, crosses, connected, countSolutions, makeUnique, key };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NXGen = api;
})(typeof window !== 'undefined' ? window : globalThis);
