// Crea dist/nexlora-islas-completa.zip y dist/nexlora-islas-demo.zip, listos para subir a itch.io.
// Uso: node tools/empaquetar.js [url-de-compra]
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'); const dist = path.join(root, 'dist'); const urlCompra = process.argv[2] || '';
if (urlCompra && !/^https:\/\/[^\s"'<>]+$/.test(urlCompra)) { console.error('La URL de compra debe empezar por https://'); process.exit(1); }
const FILES = ['index.html', 'css/juego.css', 'js/gen.js', 'js/levels.js', 'js/juego.js', 'assets/icono.svg'];
fs.rmSync(dist, { recursive: true, force: true });
for (const ed of ['completa', 'demo']) {
  const dir = path.join(dist, ed); 
  for (const f of FILES) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(dir, f)); }
  const cfg = fs.readFileSync(path.join(root, 'js/config.js'), 'utf8').replace(/edicion: '[a-z]+'/, `edicion: '${ed}'`).replace(/urlCompra: '[^']*'/, `urlCompra: '${urlCompra}'`);
  fs.writeFileSync(path.join(dir, 'js/config.js'), cfg);
  if (ed === 'demo') { // la demo no lleva los niveles de pago
    global.window = {}; delete require.cache[require.resolve('../js/levels.js')]; require('../js/levels.js');
    const lv = window.NX_LEVELS.map((W, i) => (i < 2 ? W : { id: W.id, levels: [] }));
    fs.writeFileSync(path.join(dir, 'js/levels.js'), '/* Demo: solo los 2 primeros archipiélagos. */\nwindow.NX_LEVELS = ' + JSON.stringify(lv) + ';\n');
  }
  execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2])', path.join(dist, 'nexlora-islas-' + ed), dir]);
  console.log('listo:', 'dist/nexlora-islas-' + ed + '.zip');
}
