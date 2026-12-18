// Lee de cada ficha pública los plegables (Características, Recomendaciones…) y la página Quiénes somos.
import { createRequire } from 'module'; const puppeteer = createRequire(new URL('../../package.json', import.meta.url))('puppeteer-core');
import fs from 'fs';
const cat = JSON.parse(fs.readFileSync('catalogo.json', 'utf8'));
// Uso: node fichas.mjs  (lee catalogo.json de esta carpeta)
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const pg = await b.newPage();
await pg.setRequestInterception(true);
pg.on('request', r => (['image', 'media', 'font'].includes(r.resourceType()) ? r.abort() : r.continue()));
const out = {};
for (const p of cat.prods) {
  for (let t = 0; t < 4; t++) {
    try {
      const res = await pg.goto('https://popkids.com.co/products/' + p.handle, { waitUntil: 'domcontentloaded', timeout: 60000 });
      if (res.status() === 429) throw new Error('429');
      out[p.handle] = await pg.evaluate(() => { const seen = {}; for (const d of document.querySelectorAll('details.accordion__disclosure')) { const q = d.querySelector('summary').innerText.trim(); const c = d.querySelector('.accordion__content').cloneNode(true); c.querySelectorAll('br').forEach(x => x.replaceWith('\n')); c.querySelectorAll('p,li').forEach(x => x.append('\n')); const a = c.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); if (q && a && !seen[q]) seen[q] = a; } return seen; });
      console.log(p.handle, Object.keys(out[p.handle]).join(', ')); break;
    } catch (e) { console.log('reintento', p.handle, e.message); await new Promise(z => setTimeout(z, 20000 * (t + 1))); }
  }
  await new Promise(z => setTimeout(z, 3000));
}
await pg.goto('https://popkids.com.co/pages/quienes-somos', { waitUntil: 'domcontentloaded' });
out.__quienes = await pg.evaluate(() => document.querySelector('main').innerText);
fs.writeFileSync('fichas.json', JSON.stringify(out, null, 1));
await b.close(); console.log('ok');
