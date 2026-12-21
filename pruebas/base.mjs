// Base para las pruebas en Chrome: cada caso corre en su propio navegador limpio y todos a la vez.
import { createRequire } from 'module';
export const puppeteer = createRequire(new URL('../package.json', import.meta.url))('puppeteer-core');
export const URL0 = process.env.URL0 || 'http://localhost:4317/';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function correr(casos) {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
  let ok = 0, bad = 0; const t0 = Date.now(); const solo = process.env.SOLO; const cola = Object.entries(casos).filter(([n]) => !solo || n.includes(solo));
  const uno = async ([name, fn]) => {
    const out = []; const check = (c, m) => { c ? ok++ : bad++; out.push(`  ${c ? '✓' : '✗'} ${m}`); };
    const ctx = await b.createBrowserContext();
    const abrir = async ({ store = 'aurora', movil = false, juegos = false } = {}) => {
      const p = await ctx.newPage();
      await p.setViewport(movil ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1366, height: 900 });
      p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept().catch(() => {}));
      await p.goto(URL0 + 'nx-config.js');
      await p.evaluate((s, j) => { localStorage.setItem('nx-store-current', s); if (!j) ['g1', 'g2', 'g3', 'g4'].forEach(g => localStorage.setItem('nx-game-' + g, '1')); }, store, juegos);
      p.key = store === 'aurora' ? 'nexlora-shop-v5' : 'nexlora-shop-v5:' + store;
      p.ir = async h => { if (p.url().startsWith(URL0) && !p.url().includes('nx-config')) await p.evaluate(x => { location.hash = x; }, h); else await p.goto(URL0 + '#' + h, { waitUntil: 'load' }); await sleep(450); };
      p.estado = async () => { await sleep(500); return p.evaluate(k => JSON.parse(localStorage.getItem(k)), p.key); };
      p.texto = () => p.evaluate(() => document.body.innerText);
      p.clic = async (sel, txt) => { await p.waitForFunction((s, t) => [...document.querySelectorAll(s)].some(e => e.offsetParent !== null && (!t || (e.innerText || e.getAttribute('aria-label') || '').toLowerCase().includes(t.toLowerCase()))), { timeout: 4000 }, sel, txt || '').catch(() => {}); const h = await p.evaluateHandle((s, t) => [...document.querySelectorAll(s)].find(e => e.offsetParent !== null && (!t || (e.innerText || e.getAttribute('aria-label') || '').toLowerCase().includes(t.toLowerCase()))), sel, txt || ''); const e = h.asElement(); if (!e) throw new Error('no está: ' + sel + ' ' + (txt || '')); await e.scrollIntoView(); await e.click(); await sleep(200); };
      p.escribir = async (sel, v) => { const e = await p.waitForSelector(sel, { timeout: 4000 }); await e.click({ count: 3 }); await e.type(v); };
      await p.goto(URL0 + '#/', { waitUntil: 'load' }); await sleep(900);
      return p;
    };
    try { await fn({ abrir, check, sleep }); } catch (e) { bad++; out.push('  ✗ SE CORTÓ: ' + e.message.slice(0, 200)); }
    await ctx.close(); console.log(`${name}\n${out.join('\n')}`);
  };
  await Promise.all([1, 2, 3, 4, 5].map(async () => { while (cola.length) await uno(cola.shift()); }));
  await b.close(); console.log(`\n${ok} bien, ${bad} mal · ${Math.round((Date.now() - t0) / 1000)} s`); process.exit(bad ? 1 : 0);
}
