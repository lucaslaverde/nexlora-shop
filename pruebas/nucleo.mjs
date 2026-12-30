// Tienda Núcleo: despiece realista, fichas y chat tipo WhatsApp que termina en pedido.
import { correr, sleep, URL0 } from './base.mjs';
const FOTOS = process.env.FOTOS;
const chat = async (p, t) => { const n = await p.$$eval('.pc-b:not(.yo):not(.pc-esc)', l => l.length); await p.escribir('.pc-tel form input', t); await p.keyboard.press('Enter'); await p.waitForFunction(n => document.querySelectorAll('.pc-b:not(.yo):not(.pc-esc)').length > n && !document.querySelector('.pc-esc'), { timeout: 12000 }, n).catch(() => {}); await sleep(400); return p.$$eval('.pc-b:not(.yo):not(.pc-esc)', (l, n) => l.slice(n).map(e => e.innerText).join('\n'), n); };
const recorrido = (movil) => async ({ abrir, check }) => {
  const p = await abrir({ store: 'nucleo', movil }); const malas = []; p.on('response', r => { if (r.status() >= 400 || (/\.webp|info\.json/.test(r.url()) && !/image|json/.test(r.headers()['content-type'] || ''))) malas.push(r.url()); });
  await p.ir('/tienda'); await p.waitForSelector('.sf-desp canvas', { timeout: 15000 }); await sleep(4000);
  for (const q of [0, .28, .47, .7, 1]) {
    await p.evaluate(q => { const e = document.querySelector('.sf-desp'), r = e.getBoundingClientRect(); window.scrollTo({ top: scrollY + r.top + (r.height - innerHeight) * q, behavior: 'instant' }); }, q); await sleep(1500);
    const d = await p.evaluate(() => { const c = document.querySelector('.sf-desp canvas'); return { f: +c.dataset.foto, txt: [...document.querySelectorAll('.sf-r3d-textos > div')].filter(e => +e.style.opacity > .5).map(e => e.innerText.split('\n')[0]), rot: [...document.querySelectorAll('.sf-desp-rot > span')].filter(e => +e.style.opacity > .5).map(e => { const r = e.querySelector('i').getBoundingClientRect(); return [e.innerText, r.left | 0, r.right | 0]; }), w: innerWidth }; });
    check(Math.abs(d.f - q * 119) < 3 && d.txt.length === 1, `en ${q}: foto ${d.f}, «${d.txt}», ${d.rot.map(r => r.join(' ')).join(' | ')}`);
    check(d.rot.every(r => r[1] >= 0 && r[2] <= d.w), 'los nombres caben en la pantalla');
    if (FOTOS) await p.screenshot({ path: `${FOTOS}/${movil ? 'm' : 'd'}-${String(q * 100 | 0).padStart(3, '0')}.png` });
  }
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } }); await sleep(800);
  check(await p.evaluate(() => [...document.images].filter(i => i.complete && !i.naturalWidth && i.offsetParent).length) === 0 && !malas.length, 'ninguna imagen rota ' + malas.slice(0, 2));
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no se sale de ancho'); check(!p.errs.length, 'sin errores ' + (p.errs[0] || ''));
  if (FOTOS) { await p.evaluate(() => { const e = document.querySelector('.sf-desp'); scrollTo(0, e.offsetTop + e.offsetHeight); }); await sleep(700); await p.screenshot({ path: `${FOTOS}/${movil ? 'm' : 'd'}-lista.png` }); }
};
await correr({
  'Recorrido en computador': recorrido(false), 'Recorrido en celular': recorrido(true),
  'Ficha y créditos': async ({ abrir, check }) => {
    const p = await abrir({ store: 'nucleo' }); await p.ir('/tienda/producto/nucleo-juego'); await sleep(900); const t = await p.texto();
    check(/3[.,]890[.,]000/.test(t) && t.includes('RTX 4060') && /imagen de referencia/i.test(t), 'precio, piezas y aviso de imagen de referencia'); if (FOTOS) await p.screenshot({ path: FOTOS + '/ficha.png' });
    await p.ir('/tienda/p/creditos'); await sleep(600); check((await p.texto()).includes('Yolala3d'), 'los créditos se ven');
  },
  'WhatsApp de prueba: de la duda al pedido': async ({ abrir, check }) => {
    const p = await abrir({ store: 'nucleo', movil: true }); await p.ir('/tienda/whatsapp'); await p.waitForSelector('.pc-tel'); check((await p.texto()).includes('simulador'), 'dice que es un simulador');
    const antes = (await p.estado()).orders.length; const pasos = ['hola', 'quiero un pc para jugar', 'tengo 4 millones', 'cuanto vale el envio a bogota', 'dale lo quiero', 'Laura Gómez', '3001234567', 'Bogotá', 'Calle 100 # 15-20', 'transferencia', 'si']; const log = [];
    for (const m of pasos) { const r = await chat(p, m); log.push('YO: ' + m + '\nNICO: ' + r); if (!r) check(false, 'sin respuesta a «' + m + '»'); if (/Pedido #/.test(r)) break; }
    if (process.env.VER) console.log(log.join('\n')); check(/Núcleo Juego/.test(log[2]), 'recomienda el equipo de 4 millones'); check(/59[.,]000/.test(log[3]), 'dice el envío a Bogotá');
    const st = await p.estado(); check(st.orders.length === antes + 1 && /Pedido #/.test(log.at(-1)), 'el pedido queda creado'); if (FOTOS) await p.screenshot({ path: FOTOS + '/chat.png' });
    await p.reload(); await sleep(1200); check((await p.texto()).includes('Pedido #'), 'al volver, la conversación sigue'); check(!p.errs.length, 'sin errores ' + (p.errs[0] || ''));
  },
});
