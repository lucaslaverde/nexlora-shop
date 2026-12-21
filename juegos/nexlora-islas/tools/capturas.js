// Prueba el juego en un navegador sin ventana y guarda capturas.
// Uso: CHROME=/ruta/al/chrome node tools/capturas.js [carpeta-salida]
const path = require('path'); const fs = require('fs'); const http = require('http');
const { chromium } = require(process.env.PW || 'playwright-core');
const root = path.join(__dirname, '..'); const out = process.argv[2] || path.join(root, 'docs/capturas'); fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
(async () => {
  const url = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: process.env.CHROME });
  const errors = [];
  async function page(w, h, lang) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: lang === 'en' ? 'en-US' : 'es-CO', hasTouch: w < 600 });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(url); await p.waitForTimeout(400); return p;
  }
  const p = await page(390, 844, 'es');
  await p.screenshot({ path: out + '/1-inicio.png' });
  await p.click('#b-play'); await p.waitForTimeout(300); await p.screenshot({ path: out + '/2-tutorial.png' });
  // Juega el tutorial arrastrando según la solución
  const res = await p.evaluate(() => { const P = NXDebug.game(); return { edges: P.edges.length, sol: P.pz.sol }; });
  async function dragPair(a, b) {
    const ga = await p.$(`.isl[data-i="${a}"] circle.base`); const gb = await p.$(`.isl[data-i="${b}"] circle.base`);
    const A = await ga.boundingBox(), B = await gb.boundingBox();
    await p.mouse.move(A.x + A.width / 2, A.y + A.height / 2); await p.mouse.down();
    await p.mouse.move((A.x + B.x + A.width) / 2, (A.y + B.y + A.height) / 2, { steps: 4 }); await p.mouse.move(B.x + B.width / 2, B.y + B.height / 2, { steps: 4 }); await p.mouse.up();
  }
  for (const [a, b, c] of res.sol) for (let i = 0; i < c; i++) { await dragPair(a, b); await p.waitForTimeout(60); }
  await p.waitForTimeout(900); await p.screenshot({ path: out + '/3-ganaste.png' });
  const won = await p.evaluate(() => NXDebug.game().done);
  // Mapa y un nivel avanzado a medio resolver
  await p.evaluate(() => { const S = NXDebug.state(); for (let l = 0; l < 12; l++) S.done['coral-' + l] = { s: l % 3 + 1, t: 60 }; for (let l = 0; l < 9; l++) S.done['bruma-' + l] = { s: 3, t: 80 }; S.tutorial = true; document.querySelector('#m-win').hidden = true; NXDebug.go('map'); });
  await p.waitForTimeout(300); await p.screenshot({ path: out + '/4-archipielagos.png' });
  await p.click('.world.w-bruma'); await p.waitForTimeout(300); await p.screenshot({ path: out + '/5-niveles.png' });
  await p.evaluate(() => { NXDebug.start(2, 5); const P = NXDebug.game(); let n = 0; P.edges.forEach((e, k) => { const s = P.solMap.get(e.a < e.b ? e.a + '-' + e.b : e.b + '-' + e.a) || 0; if (s && n++ % 2 === 0) P.val[k] = s; }); });
  await p.click('#t-hint'); await p.waitForTimeout(250); await p.screenshot({ path: out + '/6-volcan.png' });
  await p.evaluate(() => NXDebug.daily()); await p.waitForTimeout(300); await p.screenshot({ path: out + '/7-reto-diario.png' });
  // Escritorio en inglés
  const d = await page(1280, 800, 'en');
  await d.screenshot({ path: out + '/8-escritorio-en.png' });
  await d.evaluate(() => { NXDebug.state().tutorial = true; NXDebug.start(4, 11); }); await d.waitForTimeout(300); await d.screenshot({ path: out + '/9-estelar-en.png' });
  // Cada nivel se puede ganar con su solución
  const all = await d.evaluate(() => { let ok = 0; for (let w = 0; w < 5; w++) for (let l = 0; l < 12; l++) { NXDebug.start(w, l); NXDebug.solve(); if (NXDebug.game().done) ok++; document.querySelector('#m-win').hidden = true; } return ok; });
  // Demo: los archipiélagos 3 a 5 piden la versión completa
  await d.waitForTimeout(900);
  await d.evaluate(() => { NX_CONFIG.edicion = 'demo'; NX_CONFIG.urlCompra = 'https://example.com/compra'; document.querySelector('#m-win').hidden = true; NXDebug.go('map'); });
  await d.click('.world.w-volcan'); await d.waitForTimeout(300); await d.screenshot({ path: out + '/10-demo-version-completa.png' });
  const paywall = await d.evaluate(() => !document.querySelector('#m-full').hidden && document.querySelector('#full-buy').href);
  // Portada para la tienda (630x500, la medida de itch.io)
  const c = await page(630, 500, 'es'); await c.screenshot({ path: out + '/portada-630x500.png' });
  console.log(JSON.stringify({ paywall, tutorialWon: won, levelsWinnable: all, errors }));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
