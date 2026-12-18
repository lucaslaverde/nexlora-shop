// Descarga el catálogo público de popkids.com.co (products.json + colecciones) desde el navegador.
import { createRequire } from 'module'; const puppeteer = createRequire(new URL('../../package.json', import.meta.url))('puppeteer-core');
import fs from 'fs';
const D = './';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const pg = await b.newPage();
await pg.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36');
await pg.goto('https://popkids.com.co/', { waitUntil: 'domcontentloaded', timeout: 60000 });
const get = async path => {
  for (let t = 0; t < 8; t++) {
    const r = await pg.evaluate(async p => { const x = await fetch(p); return { s: x.status, t: await x.text() }; }, path);
    if (r.s === 200 && r.t.startsWith('{')) return JSON.parse(r.t);
    console.log('reintento', path, r.s); await new Promise(z => setTimeout(z, 15000 * (t + 1)));
  }
  throw new Error('no ' + path);
};
const prods = (await get('/products.json?limit=250')).products;
console.log('productos', prods.length);
const cols = (await get('/collections.json?limit=250')).collections;
console.log('colecciones', cols.length);
const members = {};
for (const c of cols) {
  if (!c.products_count) continue;
  await new Promise(z => setTimeout(z, 1500));
  members[c.handle] = (await get(`/collections/${c.handle}/products.json?limit=250`)).products.map(p => p.handle);
  console.log(c.handle, members[c.handle].length);
}
fs.writeFileSync(D + 'catalogo.json', JSON.stringify({ prods, cols, members }));
await b.close();
console.log('ok');
