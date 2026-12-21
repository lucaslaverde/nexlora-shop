// Ayudas compartidas de las pruebas de navegador.
import puppeteer from 'puppeteer-core';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const browser = () => puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
export async function page(b, { w = 1280, h = 900 } = {}) {
  const p = await (await b.createBrowserContext()).newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  await p.setViewport({ width: w, height: h });
  return p;
}
export const text = p => p.evaluate(() => document.body.innerText);
export const click = (p, sel, t = '') => p.evaluate((s, x) => { const el = [...document.querySelectorAll(s)].find(q => q.textContent.trim().includes(x)); if (!el) return false; el.click(); return true; }, sel, t);
export const setVal = (p, sel, v) => p.evaluate((s, val) => { const el = document.querySelector(s); if (!el) return false; const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true; }, sel, v);
