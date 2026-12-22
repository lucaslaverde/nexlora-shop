// Prueba de Nexo en el navegador (modo demo): elegir WhatsApp o chat, chat en la bandeja,
// noticias con campana y aviso, canales y respuestas automáticas.
// Requiere: npx vite preview --port 4317 (o URL0=...)   ·   Uso: node pruebas/nexo.mjs
import { correr } from './base.mjs';

const preparar = async (p, fn) => { await p.evaluate((k, f) => { const s = JSON.parse(localStorage.getItem(k)); new Function('s', f)(s); localStorage.setItem(k, JSON.stringify(s)); ['g1', 'g2', 'g3', 'g4'].forEach(g => localStorage.setItem('nx-game-done-' + g, '1')); }, p.key, fn); await p.reload({ waitUntil: 'load' }); await new Promise(r => setTimeout(r, 900)); };
const SHOTS = process.env.SHOTS;

await correr({
  ...Object.fromEntries([false, true].map(movil => ['Chat de la tienda: elegir WhatsApp o chat aquí · ' + (movil ? 'celular' : 'computador'), async ({ abrir, check, sleep }) => {
    const p = await abrir({ movil });
    await preparar(p, "s.settings.assistant.enabled = true; s.settings.assistant.mode = 'automatico'; s.settings.checkout = { ...s.settings.checkout, whatsapp: '57 300 123 4567' }; s.settings.assistant.launcher = 'elegir';");
    await p.ir('/tienda'); await sleep(800);
    await p.evaluate(() => document.querySelectorAll('.gm-layer, .fm-layer').forEach(e => e.remove()));
    await p.click('.ch-bubble'); await sleep(300);
    check(!!await p.$('.nx-choose'), 'al tocar la burbuja ofrece elegir el canal');
    const wa = await p.$eval('.nx-opt.wa', a => a.href).catch(() => '');
    check(wa.startsWith('https://wa.me/573001234567'), 'el botón de WhatsApp abre el número de la tienda');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/elegir-${movil ? 'cel' : 'pc'}.png` });
    await p.clic('.nx-opt.app'); await sleep(300);
    await p.escribir('.ch-panel form input', '¿Cuánto vale el envío a Medellín?'); await p.keyboard.press('Enter'); await sleep(700);
    const msgs = await p.$$eval('.ch-msg', ms => ms.map(m => m.className + '|' + m.innerText));
    check(msgs.some(m => m.includes(' me|') && m.includes('Medellín')), 'el mensaje del cliente aparece en el chat');
    check(msgs.filter(m => m.includes('bot')).length >= 2, 'el asistente responde al instante');
    const st = await p.estado(); const cv = (st.conversations || []).find(c => c.channel === 'web' && c.messages.some(m => /Medellín/.test(m.text)));
    check(!!cv, 'la conversación llega a la bandeja del panel (canal web)');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/chat-${movil ? 'cel' : 'pc'}.png` });
    check(!p.errs.length, 'sin errores: ' + p.errs.join(' | '));
  }])),

  'Noticias: crear, publicar, aviso y campana': async ({ abrir, check, sleep }) => {
    const p = await abrir();
    await p.ir('/noticias'); await sleep(400);
    check((await p.texto()).includes('Aún no hay noticias'), 'la página de noticias abre vacía');
    await p.clic('.btn', 'Nueva noticia'); await sleep(400);
    await p.escribir('input[maxlength="80"]', 'Llegó la colección de Navidad 🎄');
    await p.escribir('textarea[maxlength="240"]', 'Cafés de edición limitada solo hasta el 31.');
    await p.clic('.nx-kinds button', 'Oferta');
    await p.clic('.btn', 'Publicar'); await sleep(600);
    let st = await p.estado(); const n = st.news?.[0];
    check(n?.status === 'publicada' && n.kind === 'oferta' && n.title.includes('Navidad'), 'la noticia queda publicada');
    await p.ir('/tienda'); await sleep(400);
    await p.evaluate(() => document.querySelectorAll('.gm-layer, .fm-layer').forEach(e => e.remove()));
    await sleep(3000);
    check(!!await p.$('.nx-pop'), 'al cliente le salta el aviso «🔔 Oferta»');
    check((await p.$eval('.nx-bell i', e => e.textContent).catch(() => '')) === '1', 'la campana muestra 1 sin ver');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/aviso.png` });
    await p.clic('.nx-pop-body'); await sleep(400);
    check(!await p.$('.nx-bell i'), 'al tocarla deja de contar como no vista');
    st = await p.estado();
    check(st.news[0].stats.views === 1 && st.news[0].stats.clicks === 1, 'cuenta 1 vista y 1 clic');
    await p.reload({ waitUntil: 'load' }); await sleep(3500);
    check(!await p.$('.nx-pop'), 'el aviso no vuelve a salir a la misma persona');
    await p.click('.nx-bell'); await sleep(300);
    check((await p.$$('.nx-news-it')).length === 1, 'la campana guarda la lista de novedades');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/campana.png` });
    check(!p.errs.length, 'sin errores: ' + p.errs.join(' | '));
  },

  'Canales y respuestas automáticas': async ({ abrir, check, sleep }) => {
    const p = await abrir();
    await p.ir('/configuracion/canales'); await sleep(600);
    const t = await p.texto();
    check(t.includes('WhatsApp oficial') && t.includes('SMS (Twilio)') && t.includes('Respuestas automáticas'), 'la pestaña Canales muestra WhatsApp, SMS, correo y respuestas automáticas');
    const sim = await p.$$eval('.nx-sim .bubble', b => b.map(x => x.innerText));
    check(sim.length === 2 && sim.some(s => /Gracias por escribir/.test(s)) && sim.some(s => /precios están en la tienda: http/.test(s)), 'el simulador responde bienvenida + palabra clave con enlace: ' + sim.join(' // '));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/canales.png`, fullPage: true });
    await p.ir('/conversaciones'); await sleep(500);
    const opts = await p.$$eval('select[aria-label=Canal] option', o => o.map(x => x.textContent));
    check(opts.includes('SMS') && opts.includes('Correo'), 'la bandeja filtra por SMS y correo');
    check(!p.errs.length, 'sin errores: ' + p.errs.join(' | '));
  },
});
