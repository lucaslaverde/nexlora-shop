// Generador de códigos QR (modo bytes, corrección M, versiones 1–20) sin librerías.
// Basado en el estándar ISO/IEC 18004. qrMatrix(texto) → matriz de booleanos; qrSvg(texto) → SVG.

const ECC_M = { // [bloques del grupo 1, bytes de datos por bloque g1, bloques g2, datos g2, ecc por bloque]
  1: [1, 16, 0, 0, 10], 2: [1, 28, 0, 0, 16], 3: [1, 44, 0, 0, 26], 4: [2, 32, 0, 0, 18], 5: [2, 43, 0, 0, 24],
  6: [4, 27, 0, 0, 16], 7: [4, 31, 0, 0, 18], 8: [2, 38, 2, 39, 22], 9: [3, 36, 2, 37, 22], 10: [4, 43, 1, 44, 26],
  11: [1, 50, 4, 51, 30], 12: [6, 36, 2, 37, 22], 13: [8, 37, 1, 38, 22], 14: [4, 40, 5, 41, 24], 15: [5, 41, 5, 42, 24],
  16: [7, 45, 3, 46, 28], 17: [10, 46, 1, 47, 28], 18: [9, 43, 4, 44, 26], 19: [3, 44, 11, 45, 26], 20: [3, 41, 13, 42, 26],
};
const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
  11: [6, 30, 54], 12: [6, 32, 58], 13: [6, 34, 62], 14: [6, 26, 46, 66], 15: [6, 26, 48, 70], 16: [6, 26, 50, 74], 17: [6, 30, 54, 78], 18: [6, 30, 56, 82], 19: [6, 30, 58, 86], 20: [6, 34, 62, 90] };

// Campo de Galois GF(256) con polinomio 0x11D
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function rsEcc(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) { const next = new Array(gen.length + 1).fill(0); for (let j = 0; j < gen.length; j++) { next[j] ^= gen[j]; next[j + 1] ^= mul(gen[j], EXP[i]); } gen = next; }
  const res = new Array(n).fill(0);
  for (const b of data) { const f = b ^ res.shift(); res.push(0); for (let j = 0; j < n; j++) res[j] ^= mul(gen[j + 1], f); }
  return res;
}

function encode(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let ver = 1;
  for (; ver <= 20; ver++) {
    const [b1, d1, b2, d2] = ECC_M[ver]; const cap = b1 * d1 + b2 * d2;
    if (4 + (ver < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8) break;
  }
  if (ver > 20) throw new Error('Texto demasiado largo para el QR');
  const [b1, d1, b2, d2, ecn] = ECC_M[ver]; const cap = b1 * d1 + b2 * d2;
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < cap; pad ^= 0xec ^ 0x11) data.push(pad);
  const blocks = []; let k = 0;
  for (let i = 0; i < b1 + b2; i++) { const len = i < b1 ? d1 : d2; const d = data.slice(k, k + len); k += len; blocks.push({ d, e: rsEcc(d, ecn) }); }
  const out = [];
  for (let i = 0; i < Math.max(d1, d2); i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
  for (let i = 0; i < ecn; i++) for (const b of blocks) out.push(b.e[i]);
  return { ver, codewords: out };
}

function bch(v, poly, n) { let x = v << n; const top = 31 - Math.clz32(poly); while (31 - Math.clz32(x) >= top) x ^= poly << (31 - Math.clz32(x) - top); return (v << n) | x; }

export function qrMatrix(text) {
  const { ver, codewords } = encode(text);
  const size = ver * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, v) => { m[y][x] = v; fixed[y][x] = true; };
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= size || y >= size) continue; const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  for (let i = 0; i < size; i++) { if (!fixed[6][i]) set(i, 6, i % 2 === 0); if (!fixed[i][6]) set(6, i, i % 2 === 0); }
  const al = ALIGN[ver];
  for (const ay of al) for (const ax of al) {
    if ((ax === 6 && ay === 6) || (ax === 6 && ay === size - 7) || (ax === size - 7 && ay === 6)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  // Reserva formato y versión
  for (let i = 0; i < 9; i++) { if (!fixed[8][i]) set(i, 8, false); if (!fixed[i][8]) set(8, i, false); }
  for (let i = 0; i < 8; i++) { set(size - 1 - i, 8, false); set(8, size - 1 - i, false); }
  set(8, size - 8, true);
  if (ver >= 7) { const v = bch(ver, 0x1f25, 12); for (let i = 0; i < 18; i++) { const bit = ((v >>> i) & 1) === 1; const a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, bit); set(b, a, bit); } }
  // Datos en zigzag
  const bits = []; for (const c of codewords) for (let i = 7; i >= 0; i--) bits.push((c >>> i) & 1);
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j; const up = ((right + 1) & 2) === 0; const y = up ? size - 1 - vert : vert;
      if (!fixed[y][x]) { m[y][x] = bi < bits.length ? bits[bi] === 1 : false; bi++; }
    }
  }
  const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  const drawFormat = (g, mask) => {
    const f = bch((0 << 3) | mask, 0x537, 10) ^ 0x5412; // corrección M = 00
    for (let i = 0; i <= 5; i++) g[i][8] = ((f >>> i) & 1) === 1;
    g[7][8] = ((f >>> 6) & 1) === 1; g[8][8] = ((f >>> 7) & 1) === 1; g[8][7] = ((f >>> 8) & 1) === 1;
    for (let i = 9; i < 15; i++) g[8][14 - i] = ((f >>> i) & 1) === 1;
    for (let i = 0; i < 8; i++) g[8][size - 1 - i] = ((f >>> i) & 1) === 1;
    for (let i = 8; i < 15; i++) g[size - 15 + i][8] = ((f >>> i) & 1) === 1;
    g[size - 8][8] = true;
  };
  const penalty = g => {
    let p = 0;
    for (let y = 0; y < size; y++) for (const line of [g[y], g.map(r => r[y])]) { let run = 1; for (let x = 1; x < size; x++) { if (line[x] === line[x - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = g[y][x]; if (c === g[y][x + 1] && c === g[y + 1][x] && c === g[y + 1][x + 1]) p += 3; }
    const dark = g.flat().filter(Boolean).length; p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
    return p;
  };
  let best = null, bestP = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const g = m.map((row, y) => row.map((v, x) => (fixed[y][x] ? v : v !== MASKS[mask](x, y))));
    drawFormat(g, mask);
    const p = penalty(g); if (p < bestP) { bestP = p; best = g; }
  }
  return best;
}

export function qrSvg(text, { dark = '#0b1324', light = '#ffffff', margin = 3 } = {}) {
  const g = qrMatrix(text); const n = g.length + margin * 2;
  let d = '';
  g.forEach((row, y) => row.forEach((v, x) => { if (v) d += `M${x + margin},${y + margin}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}
