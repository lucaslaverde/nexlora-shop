// CRM del panel: oportunidad a mano, recordatorio con fecha y contacto, aviso de atrasados,
// exportar a Excel (3 hojas) y que el panel abra sin internet. Requiere npx vite preview --port 4317. Uso: node pruebas/crm.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { browser, page, sleep, click, setVal } from './lib.mjs';
const U = process.env.URL0 || 'http://localhost:4317/';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await browser();
const p = await page(b);
p.on('dialog', d => d.accept());
const errs = [];
p.on('pageerror', e => errs.push(e.message));
const KEY = 'nexlora-shop-v5';
const st = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const go = async h => { await p.evaluate(x => { location.hash = x; }, h); await sleep(800); };

await p.goto(U + 'nx-config.js');
await p.evaluate(() => { localStorage.setItem('nx-store-current', 'aurora'); ['g1', 'g2', 'g3', 'g4'].forEach(g => { localStorage.setItem('nx-game-' + g, '1'); localStorage.setItem('nx-game-done-' + g, '1'); }); });
await p.goto(U + '#/');
await sleep(1800);

// 1. Oportunidad a mano en el pipeline de leads
await go('#/pipelines/leads');
const s0 = await st();
const contacto = s0.customers[0];
const antes = s0.deals.filter(d => d.pipelineId === 'leads').length;
ok(await click(p, 'button', 'Nueva oportunidad'), 'botón «Nueva oportunidad»');
await sleep(200);
await setVal(p, '.crm-form select[aria-label="Contacto"]', contacto.id);
await setVal(p, '.crm-form input[aria-label="Qué se vende"]', 'Prueba CRM: tienda online');
await setVal(p, '.crm-form input[aria-label="Valor"]', '2500000');
await sleep(150);
ok(await click(p, '.crm-form button', 'Guardar'), 'guardar oportunidad');
await sleep(700);
const s1 = await st();
const nueva = s1.deals.find(d => d.title === 'Prueba CRM: tienda online');
ok(s1.deals.filter(d => d.pipelineId === 'leads').length === antes + 1 && nueva?.value === 2500000 && nueva.contactId === contacto.id, 'la oportunidad queda guardada con contacto y valor');
ok(await p.evaluate(() => [...document.querySelectorAll('.kan-card')].some(c => c.innerText.includes('Prueba CRM: tienda online'))), 'aparece en el tablero');

// 2. Mover de etapa (respaldo del arrastre en celular)
const etapa2 = s1.pipelines.find(x => x.id === 'leads').stages[1].id;
await p.evaluate((t, v) => { const card = [...document.querySelectorAll('.kan-card')].find(c => c.innerText.includes(t)); const sel = card.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, v); sel.dispatchEvent(new Event('change', { bubbles: true })); }, 'Prueba CRM: tienda online', etapa2);
await sleep(600);
ok((await st()).deals.find(d => d.title === 'Prueba CRM: tienda online')?.stageId === etapa2, 'cambia de etapa');

// 3. Recordatorio con fecha de ayer y contacto → sale como atrasado y hay aviso
await go('#/pipelines/tareas');
const ayer = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
await setVal(p, '.crm-form input[aria-label="Qué hay que hacer"]', 'Prueba CRM: llamar por la cotización');
await setVal(p, '.crm-form input[aria-label="Fecha"]', ayer);
await setVal(p, '.crm-form select[aria-label="Contacto"]', contacto.id);
await sleep(150);
ok(await click(p, '.crm-form button', 'Agregar'), 'agregar recordatorio');
await sleep(700);
const tarea = (await st()).tasks.find(t => t.title === 'Prueba CRM: llamar por la cotización');
ok(tarea && tarea.contactId === contacto.id && tarea.due.length > 10, 'el recordatorio guarda fecha y contacto');
ok(await p.evaluate(() => [...document.querySelectorAll('.due.atrasada')].some(e => e.innerText.includes('atrasada'))), 'se marca como atrasado');
await go('#/pipelines/leads');
ok(await p.evaluate(() => !!document.querySelector('.crm-alert')), 'aviso de recordatorios atrasados en el pipeline');

// 4. Exportar a Excel: 3 hojas con los datos
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-'));
const cdp = await p.target().createCDPSession();
await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
ok(await click(p, 'button', 'Exportar a Excel'), 'botón «Exportar a Excel»');
let file = '';
for (let i = 0; i < 30 && !file; i++) { await sleep(200); file = fs.readdirSync(dir).find(f => f.endsWith('.xls')) || ''; }
const xml = file ? fs.readFileSync(path.join(dir, file), 'utf8') : '';
ok(/ss:Name="Contactos"/.test(xml) && /ss:Name="Oportunidades"/.test(xml) && /ss:Name="Recordatorios"/.test(xml), 'el Excel tiene las hojas Contactos, Oportunidades y Recordatorios');
ok(xml.includes('Prueba CRM: tienda online') && xml.includes('<Data ss:Type="Number">2500000</Data>') && xml.includes('Prueba CRM: llamar por la cotización'), 'el Excel trae la oportunidad (valor como número) y el recordatorio');

// 5. Sin internet: el panel vuelve a abrir desde la copia guardada
const swOk = await p.evaluate(async () => { if (!navigator.serviceWorker) return false; for (let i = 0; i < 40; i++) { if (navigator.serviceWorker.controller) return true; await new Promise(r => setTimeout(r, 250)); } return !!(await navigator.serviceWorker.getRegistration()); });
ok(swOk, 'la app queda guardada para usarse sin internet');
if (swOk) {
  await p.reload(); await sleep(1500);
  await p.setOfflineMode(true);
  await p.reload(); await sleep(2000);
  await go('#/pipelines/leads');
  ok(await p.evaluate(() => [...document.querySelectorAll('.kan-card')].some(c => c.innerText.includes('Prueba CRM: tienda online'))), 'sin internet abre el panel con las oportunidades');
  await p.setOfflineMode(false);
}

ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs[0] : ''));
console.log(`\n${n - bad}/${n} OK`);
await b.close();
process.exit(bad ? 1 : 0);
