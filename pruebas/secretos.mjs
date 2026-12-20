// Revisa que no haya llaves ni secretos en el código antes de subirlo a GitHub.
// Uso:  node pruebas/secretos.mjs            (archivos del repo)
//       node pruebas/secretos.mjs --historia (también todo el historial de git)
// Si encuentra algo, muestra el archivo y el tipo de llave (nunca la llave completa) y termina con error.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PATTERNS = [
  ['clave de Claude (Anthropic)', /sk-ant-[A-Za-z0-9_-]{20,}/g],
  ['token personal de Supabase', /sbp_[a-f0-9]{30,}/g],
  ['llave secreta de Supabase', /sb_secret_[A-Za-z0-9_-]{16,}/g],
  ['clave de Brevo', /xkeysib-[a-f0-9]{30,}(-[A-Za-z0-9]{10,})?/g],
  ['llave privada de Wompi', /prv_(prod|test)_[A-Za-z0-9]{10,}/g],
  ['secreto de Wompi', /(prod|test)_(integrity|events)_[A-Za-z0-9]{16,}/g],
  ['token de GitHub', /\b(ghp|gho|ghs|ghu)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}/g],
  ['llave de AWS', /\bAKIA[0-9A-Z]{16}\b/g],
  ['llave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['llave de servicio de Supabase (JWT)', /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g],
];
// Valores de prueba o de ejemplo: se permiten.
const OK_WORDS = /prueba|equivocad|ejemplo|example|fake|e2e|vieja|xxxx|local|demo|dummy/i;
// Ejemplos públicos de la documentación de Wompi que usa la prueba de firmas.
const OK_FILES = [[/^pruebas\/wompitest\.mjs$/, 'secreto de Wompi']];
const SKIP = /(^|\/)(node_modules|dist|\.git)\/|package-lock\.json$|\.(png|jpe?g|webp|gif|ico|woff2?|ttf|glb|stl|3mf|zip|pdf)$/i;

const jwtIsService = t => { try { return /service_role/.test(Buffer.from(t.split('.')[1], 'base64url').toString()); } catch { return false; } };
const mask = v => v.slice(0, 8) + '…' + `(${v.length} caracteres)`;

function scan(name, content, where) {
  const hits = [];
  for (const [kind, re] of PATTERNS) {
    for (const m of content.matchAll(re)) {
      const v = m[0];
      if (OK_WORDS.test(v)) continue;
      if (OK_FILES.some(([f, k]) => f.test(name) && k === kind)) continue;
      if (kind.includes('JWT') && !jwtIsService(v)) continue; // las llaves públicas (anon) sí pueden estar
      hits.push({ name, kind, where, v: mask(v) });
    }
  }
  return hits;
}

const sh = c => execSync(c, { encoding: 'utf8', maxBuffer: 1 << 30 });
let hits = [];
for (const f of sh('git ls-files').split('\n').filter(Boolean)) {
  if (SKIP.test(f)) continue;
  let txt; try { txt = readFileSync(f, 'utf8'); } catch { continue; }
  hits.push(...scan(f, txt, 'archivo actual'));
}
if (process.argv.includes('--historia')) {
  let file = '', commit = '';
  for (const line of sh('git log -p --all --no-color --unified=0').split('\n')) {
    if (line.startsWith('commit ')) commit = line.slice(7, 14);
    else if (line.startsWith('+++ b/')) file = line.slice(6);
    else if (line.startsWith('+') && !SKIP.test(file)) hits.push(...scan(file, line, 'historial ' + commit));
  }
}
const seen = new Set(); hits = hits.filter(h => { const k = h.name + h.kind + h.v + h.where; if (seen.has(k)) return false; seen.add(k); return true; });
if (hits.length) {
  console.log('FAIL Se encontraron posibles secretos. Quítalos del código y cambia (rota) esas llaves:');
  for (const h of hits) console.log(`  - ${h.kind} en ${h.name} (${h.where}): ${h.v}`);
  process.exit(1);
}
console.log('OK   Sin llaves ni secretos en el código' + (process.argv.includes('--historia') ? ' ni en el historial' : ''));
