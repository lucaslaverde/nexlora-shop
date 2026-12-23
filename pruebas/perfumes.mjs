// Prueba de Ámbar Perfumería (reventa): ruleta con datos antes de girar, encuesta de aromas,
// ofertas (escalonado, 3x2 en decants, códigos), tarjeta de sellos y avisos en la página.
// Requiere: npx vite preview --port 4317   ·   Uso: node pruebas/perfumes.mjs
import { correr } from './base.mjs';

const sinRuleta = p => p.evaluate(() => localStorage.setItem('nx-game-done-am-ruleta', '1'));

await correr({
  ...Object.fromEntries([false, true].map(movil => ['Ruleta de bienvenida (estilo Devier) · ' + (movil ? 'celular' : 'computador'), async ({ abrir, check, sleep }) => {
    {
      const p = await abrir({ store: 'perfumes', movil });
      await p.ir('/tienda'); await sleep(7500);
      check(!!await p.$('.gm-layer .gm-wheel'), `${movil ? 'celular' : 'computador'}: se abre sola a los 6 s`);
      await p.click('.gm-spin'); await sleep(300);
      check(/nombre/i.test(await p.$eval('.gm-err', e => e.textContent).catch(() => '')), 'sin datos no deja girar y explica qué falta');
      await p.type('.gm-data input[aria-label=Nombre]', 'Laura Test'); await p.type('.gm-data input[aria-label=Correo]', 'laura' + (movil ? 'm' : '') + '@ejemplo.com'); await p.type('.gm-data input[aria-label=Celular]', '3001234567');
      await p.click('.gm-spin'); await sleep(6500);
      const code = await p.$eval('.gm-code', e => e.textContent).catch(() => '');
      check(/[A-Z]{3,}-/.test(code), 'entrega un código: ' + code);
      const st = await p.estado(); const c = st.customers.find(x => x.email === 'laura' + (movil ? 'm' : '') + '@ejemplo.com');
      check(c && c.phone && st.discounts.some(d => d.contactId === c.id), 'la clienta queda en el CRM con su código personal');
      check(!p.errs.length, 'sin errores: ' + p.errs.join(' | '));
    }
  }])),
  'Encuesta: encuentra tu aroma': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'perfumes' }); await sinRuleta(p);
    await p.ir('/tienda/p/encuentra-tu-aroma'); await sleep(1500);
    check(!!await p.$('.sf-scent'), 'la página de la encuesta abre');
    await p.clic('.sf-scent-opts button', 'Para él'); await sleep(500);
    await p.clic('.sf-scent-opts button', 'Maderas'); await p.clic('.sf-scent-opts button', 'Especiados'); await p.clic('.sf-scent-nav .sf-btn', 'Siguiente'); await sleep(400);
    await p.clic('.sf-scent-opts button', 'De noche'); await sleep(500);
    await p.clic('.sf-scent-opts button', 'Que se note'); await sleep(800);
    const recs = await p.$$eval('.sf-scent-res .sf-card', cs => cs.map(c => c.querySelector('h3, .sf-card-title, a[href*=producto]:not(.sf-card-img)')?.innerText || c.innerText));
    check(recs.length === 4, 'recomienda 4 perfumes: ' + recs.join(' · '));
    check(!recs.some(t => /Yara|Eclaire|Good Girl|La Vie|Libre|Cloud|Donna|J'adore|Rosé|Bombshell|Light Blue|Coco|Her —|Gardenia|Vanilla 28/.test(t)), 'no recomienda perfumes de mujer a quien busca para él');
    await p.escribir('.sf-scent-mail input[aria-label="Tu nombre"]', 'Pedro'); await p.escribir('.sf-scent-mail input[aria-label="Tu correo"]', 'pedro@ejemplo.com');
    await p.click('.sf-scent-mail input[type=checkbox]'); await p.clic('.sf-scent-mail .sf-btn'); await sleep(400);
    const st = await p.estado(); const c = st.customers.find(x => x.email === 'pedro@ejemplo.com');
    check(c && c.tags.includes('aroma:amaderado') && c.tags.includes('uso:noche'), 'sus gustos quedan como etiquetas en el CRM: ' + (c?.tags || []).join(', '));
  },
  'Ofertas: escalonado, 3x2 en decants y códigos': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'perfumes' }); await sinRuleta(p);
    // Carrito armado a mano: 2 frascos de 100 ml (escalonado 8 %) y 3 decants (3x2).
    const prices = await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); const f = id => s.products.find(x => x.id === id); const v = (id, n) => f(id).variants.find(x => x.id === id + 'v' + n).price; return { a: v('f4', 2), b: v('f6', 2), d: ['f1', 'f2', 'f3'].map(id => f(id).variants.find(x => x.id === id + 'v0')?.price).filter(Boolean) }; }, p.key);
    await p.evaluate(() => { const k = 'nexlora-shop-cart:perfumes'; localStorage.setItem(k, JSON.stringify([{ productId: 'f4', variantId: 'f4v2', qty: 1 }, { productId: 'f6', variantId: 'f6v2', qty: 1 }])); });
    await p.ir('/tienda/checkout'); await sleep(1500);
    let t = await p.texto();
    const tier = Math.round((prices.a + prices.b) * 0.08);
    check(/Lleva 2 perfumes|Ahorras|8\s?%/.test(t), 'el escalonado de 2 perfumes se aplica solo');
    await p.escribir('.sf-code-row input', 'BIENVENIDA10'); await p.clic('.sf-code-row button'); await sleep(900);
    t = await p.texto();
    check(/BIENVENIDA10/.test(t) && !/no existe|no es válido/i.test(t), 'el código BIENVENIDA10 se acepta (pedido > $150.000)');
    // Reglas de Shopify: el escalonado de Ámbar no se combina con códigos, así que el cliente recibe el que más ahorra (10 % > 8 %).
    const off10 = Math.round((prices.a + prices.b) * 0.10);
    check(t.replace(/\./g, '').includes(String(prices.a + prices.b - off10)) && !t.replace(/\./g, '').includes(String(prices.a + prices.b - tier - off10)), `no se suman: queda el mejor, el 10 % del código (${off10})`);
    // Con un solo frasco no hay descuento por cantidad: ahí el código sí rebaja.
    await p.evaluate(() => { const k = 'nexlora-shop-cart:perfumes'; localStorage.setItem(k, JSON.stringify([{ productId: 'f4', variantId: 'f4v2', qty: 1 }])); });
    await p.reload({ waitUntil: 'load' }); await sleep(1500);
    await p.escribir('.sf-code-row input', 'BIENVENIDA10'); await p.clic('.sf-code-row button'); await sleep(900);
    check((await p.texto()).replace(/\./g, '').includes(String(Math.round(prices.a * 0.1))), 'con un solo frasco el código sí descuenta el 10 %');
    if (!prices.d.length) { // CON_DECANTS apagado: no se ofrecen en ninguna parte
      for (const r of ['/tienda', '/tienda/coleccion/nicho']) { await p.ir(r); await sleep(1500); check(!/decant/i.test(await p.texto()), 'sin decants en ' + r); }
      return;
    }
    await p.evaluate(() => { const k = 'nexlora-shop-cart:perfumes'; localStorage.setItem(k, JSON.stringify([{ productId: 'f1', variantId: 'f1v0', qty: 1 }, { productId: 'f2', variantId: 'f2v0', qty: 1 }, { productId: 'f3', variantId: 'f3v0', qty: 1 }])); });
    // El 3x2 viene apagado en la plantilla (aún no distingue decants de frascos): la prueba lo enciende para revisar el cálculo.
    await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.discounts.find(d => d.code === 'DECANTS3X2').active = true; localStorage.setItem(k, JSON.stringify(s)); }, p.key);
    await p.reload({ waitUntil: 'load' }); await sleep(1500);
    await p.escribir('.sf-code-row input', 'DECANTS3X2'); await p.clic('.sf-code-row button'); await sleep(900);
    t = await p.texto();
    const cheapest = Math.min(...prices.d);
    check(t.replace(/\./g, '').includes(String(cheapest)) && /DECANTS3X2/.test(t), `3x2: el decant más barato ($${cheapest}) sale gratis`);
    console.log('    pago:', t.slice(t.lastIndexOf('Tu pedido'), t.lastIndexOf('Tu pedido') + 600).replace(/\n/g, ' | '));
  },
  'Tarjeta de sellos': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'perfumes' }); await sinRuleta(p);
    await p.evaluate(() => { const k = 'nexlora-shop-cart:perfumes'; localStorage.setItem(k, JSON.stringify([{ productId: 'f5', variantId: 'f5v2', qty: 1 }])); });
    await p.ir('/tienda/checkout'); await sleep(1500);
    check(!!await p.$('.sf-loyal'), 'la tarjeta se ve en el pago (con las reglas)');
    await p.escribir('input[type=email]', 'am1@example.com'); await sleep(700);
    const on = await p.$$eval('.sf-loyal-stamps li.on', x => x.length);
    check(on === 2, `Valeria (2 compras pagadas) ve 2 sellos (${on})`);
    check(/10 % de descuento|10% de descuento/.test(await p.$eval('.sf-loyal', e => e.innerText)), 'le muestra su premio de 10 %');
    await p.clic('.sf-loyal-btn'); await sleep(1200);
    const val = (await p.$eval('.sf-codes', e => e.innerText)).match(/SELLO-[A-Z0-9-]+/)?.[0] || '';
    check(/^SELLO-/.test(val), 'con un clic se crea y aplica su código: ' + val);
    const st = await p.estado(); const d = st.discounts.find(x => x.code === val);
    check(d && d.value === 10 && d.limit === 1, 'el código es personal, de 1 uso y del 10 %');
    check(!p.errs.length, 'sin errores: ' + p.errs.join(' | '));
  },
  'Primera compra (5 perfumes)': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'perfumes' }); await sinRuleta(p);
    await p.ir('/proveedores/primera-compra'); await sleep(1200);
    const rows = await p.$$eval('.kit-table tbody tr', r => r.length);
    check(rows === 5, 'trae 5 perfumes para empezar (' + rows + ')');
    check(await p.$$eval('.kit-table .badge', b => b.length) === 5, 'los 5 costos salen marcados «estimado»');
    check(/estimado/i.test(await p.$eval('.kit-warn', e => e.innerText).catch(() => '')), 'avisa que la ganancia no es real hasta poner la factura');
    // Costo real de factura del Khamrah y comisión del 3 %: la ganancia se recalcula.
    const costIn = (await p.$$('.kit-table tbody tr'))[0];
    const inp = await costIn.$('input[aria-label="Costo de factura"]'); await inp.click({ count: 3 }); await inp.type('80000'); await sleep(300);
    const fee = await p.$('.kit-costs input'); await fee.click({ count: 3 }); await fee.type('3'); await sleep(500);
    let st = await p.estado(); const k0 = st.starterKit.items[0];
    const esperado = Number(k0.sell) - 80000 - Math.round(Number(k0.sell) * 0.03);
    const txt = await (await p.$$('.kit-table tbody tr'))[0].evaluate(e => e.innerText.replace(/\./g, ''));
    check(txt.includes(String(esperado)), `ganancia del Khamrah con costo real y 3 % de comisión: $${esperado}`);
    check(await p.$$eval('.kit-table .badge', b => b.length) === 4, 'ese costo deja de ser «estimado»');
    // Proveedor nuevo para todos (se crea desde el selector) y órdenes de compra.
    for (let i = 0; i < 5; i++) { const c = (await p.$$('.kit-table tbody tr'))[i]; const pi = await c.$('.picker input'); await pi.click(); await pi.type(i ? 'Distribuidora Medellín' : 'Distribuidora Medellín'); await sleep(250); await p.keyboard.press('Enter'); await sleep(350); }
    st = await p.estado();
    check(st.suppliers.filter(x => x.name === 'Distribuidora Medellín').length === 1 && st.starterKit.items.every(i => i.supplierId), 'el proveedor se crea una vez y queda en las 5 líneas');
    await p.clic('button', 'Crear órdenes de compra'); await sleep(900);
    st = await p.estado(); const po = st.purchaseOrders.find(x => x.notes === 'Primera compra');
    check(po && po.status === 'borrador' && po.items.reduce((a, i) => a + i.qty, 0) === 10, 'crea 1 orden de compra en borrador con los 10 frascos');
    await p.ir('/proveedores/primera-compra'); await sleep(800);
    await p.clic('button', 'Guardar costos en los productos'); await sleep(900);
    st = await p.estado(); const kh = st.products.find(x => x.id === 'f1');
    check(kh.cost === 80000 && kh.costEstimated === false, 'el costo real queda guardado en el producto');
    check(!p.errs.length, 'sin errores: ' + p.errs.join(' | '));
  },
  'Avisos en la página': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'perfumes' }); await sinRuleta(p);
    await p.ir('/tienda'); await sleep(24000);
    check(!!await p.$('.sf-nudge'), 'sale un aviso en la página');
  },
});
