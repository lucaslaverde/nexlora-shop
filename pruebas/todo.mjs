// Corre todas las pruebas a la vez (cada una en su proceso y las de servidor en su propio puerto).
// Requiere npx vite preview --port 4317. Uso: node pruebas/todo.mjs [nombres separados por coma]
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const TMP = tmpdir().replace(/\\/g, '/');
const T = f => ROOT + '/pruebas/' + f;
const viejo = TMP + '/nx-esquema-viejo.sql';
// Esquema de antes de las migraciones de diciembre (fijo: main ya las incluye).
writeFileSync(viejo, execFileSync('git', ['show', '073db0b:supabase/schema.sql'], { cwd: ROOT, maxBuffer: 1e8 }));

const ALL = {
  logica: [['logica.mjs']], compra: [['compra.mjs']], privacidad: [['privacidad.mjs']], panel: [['panel.mjs']], editor: [['editor.mjs']], popkids: [['popkids.mjs', TMP]], perfumes: [['perfumes.mjs']], descuentos: [['descuentos-shopify.mjs']], cuotas: [['cuotas-odoo.mjs']], proyecto3d: [['proyecto3d.mjs']], recorrido3d: [['recorrido3d.mjs']], crm: [['crm.mjs']], cuentas: [['cuentas.mjs']],
  drop: [['e2e-drop.mjs', process.env.URL0 || 'http://localhost:4317/', TMP]], base: [['dbtest.mjs', ROOT]], wompi: [['wompitest.mjs', ROOT]], feed: [['feed.mjs', ROOT]], encargo: [['encargo.mjs']],
  seguridad: [['seguridad.mjs']], formimagen: [['formimagen.mjs']], popups: [['popups.mjs']], cotizador: [['cotizador.mjs', process.env.URL0 || 'http://localhost:4317/'], +(process.env.PUERTO_BASE || 54321) + 400], ambar: [['ambar-real.mjs', process.env.URL0 || 'http://localhost:4317/'], +(process.env.PUERTO_BASE || 54321) + 300],
  migracion: [['migtest.mjs', ROOT, viejo]], servidor: [['e2e5.mjs', process.env.URL0 || 'http://localhost:4317/'], +(process.env.PUERTO_BASE || 54321)], pago: [['e2ewompi.mjs', process.env.URL0 || 'http://localhost:4317/'], +(process.env.PUERTO_BASE || 54321) + 10], auditor: [['auditar.mjs', TMP + '/nx-auditoria.json']],
};
const want = process.argv[2]?.split(',') || Object.keys(ALL);
const node = (args, env) => spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env } });
const t0 = Date.now();
const run = async name => {
  const [[file, ...args], port] = ALL[name];
  let fake;
  if (port) { fake = node([T('fakebase.mjs'), ROOT, String(port)]); await new Promise(r => setTimeout(r, 6000)); }
  const p = node([T(file), ...args], port ? { PUERTO: String(port) } : {});
  let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  const limit = setTimeout(() => p.kill(), 180000); // con todo en paralelo la máquina va lenta
  const code = await new Promise(r => p.on('close', r)); clearTimeout(limit); fake?.kill();
  const fails = out.split('\n').filter(l => /FAIL|✗|se cortó|Error:/.test(l)).slice(0, 8);
  console.log(`${code === 0 ? 'BIEN' : 'MAL '} ${name.padEnd(10)} ${String((out.match(/^ *(OK|✓|ok)\b/gm) || []).length).padStart(3)} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  if (code !== 0) console.log(fails.length ? fails.map(l => '     ' + l.slice(0, 200)).join('\n') : out.slice(-600));
  if (name === 'auditor') console.log(out);
  return code === 0;
};
// Dos oleadas: el auditor usa muchos hilos y, a la vez que las demás, las hacía fallar por lentitud.
const res = [...await Promise.all(want.filter(x => x !== 'auditor').map(run)), ...(want.includes('auditor') ? [await run('auditor')] : [])];
console.log(`\n${res.filter(Boolean).length} de ${res.length} suites bien · ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(res.every(Boolean) ? 0 : 1);
