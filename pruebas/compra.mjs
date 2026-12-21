// Compra en la tienda, de punta a punta (demo). Requiere npx vite preview --port 4317. Uso: node pruebas/compra.mjs
import { correr, URL0 } from './base.mjs';
const simple = s => s.products.find(p => p.status === 'activo' && !(p.variants || []).length && p.stock > 3 && p.stock < 200);
await correr({
  'Boletín': async ({ abrir, check }) => {
    const p = await abrir(); await p.ir('/tienda');
    const n0 = (await p.estado()).customers.length;
    await p.escribir('.sf-news input[type=email]', 'nueva.persona@gmail.com'); await p.clic('.sf-news button');
    const s = await p.estado(); const c = s.customers.find(x => x.email === 'nueva.persona@gmail.com');
    check(s.customers.length === n0 + 1 && c?.marketing && c.tags.includes('boletin'), 'el correo del boletín queda en el CRM con permiso');
    check(/Quedaste en la lista/.test(await p.texto()), 'confirma en pantalla');
  },
  'Páginas que faltaban': async ({ abrir, check }) => {
    const p = await abrir({ store: 'nova' });
    for (const [r, t] of [['terminos', /Términos y condiciones/], ['privacidad', /tratamiento de datos/], ['envios-y-devoluciones', /retracto/], ['contacto', /Escríbenos/], ['nosotros', /NOVA/]]) { await p.ir('/tienda/p/' + r); const x = await p.texto(); check(t.test(x) && !/No encontramos esta/.test(x), '/p/' + r + ' existe'); }
    await p.ir('/tienda/p/contacto'); await p.escribir('.sf-contact input[aria-label="Tu nombre"]', 'Ana Ruiz'); await p.escribir('.sf-contact input[aria-label="Correo o celular"]', '3001112233'); await p.escribir('.sf-contact textarea', '¿Tienen garantía en los audífonos?'); await p.clic('.sf-contact button');
    const s = await p.estado(); check(s.tasks.some(t => /Responder a Ana Ruiz/.test(t.title)), 'el mensaje de contacto crea la tarea de responder');
    await p.ir('/tienda/esto-no-existe'); check(/No encontramos esta página/.test(await p.texto()) && (await p.$$('.sf-card')).length > 0, 'la página 404 ofrece productos');
  },
  'Contraseña': async ({ abrir, check, sleep }) => {
    const p = await abrir(); await p.ir('/tienda-online/preferencias');
    await p.clic('button[role=switch][aria-label="Protección con contraseña"]'); await p.escribir('input[aria-label="Contraseña de la tienda"]', 'cafe2026'); await p.clic('button', 'Guardar'); await sleep(700);
    await p.ir('/tienda'); check(/Muy pronto abrimos/.test(await p.texto()), 'la tienda queda tapada');
    await p.escribir('.sf-pass input', 'cualquiera'); await p.clic('.sf-pass button'); await p.waitForSelector('.sf-pass .sf-err', { timeout: 8000 }).catch(() => {}); check(/no es la contraseña/.test(await p.texto()) && !(await p.$('.sf-header')), 'una contraseña falsa NO entra');
    await p.escribir('.sf-pass input', 'cafe2026'); await p.clic('.sf-pass button'); await p.waitForSelector('.sf-header', { timeout: 6000 }).catch(() => {}); check(!!(await p.$('.sf-header')), 'la correcta sí entra');
  },
  'Carrito': async ({ abrir, check, sleep }) => {
    const p = await abrir(); const s = await p.estado(); const x = simple(s);
    await p.ir('/tienda/producto/' + x.slug);
    for (let i = 0; i < x.stock + 3; i++) { const b = await p.$('.sf-buy .sf-qty button:last-child:not([disabled])'); if (!b) break; await b.click(); }
    check((await p.$eval('.sf-buy .sf-qty span', e => +e.textContent)) === x.stock, `la cantidad se detiene en lo que hay (${x.stock})`);
    await p.clic('.sf-buy .sf-btn'); await sleep(300);
    check(await p.evaluate(() => document.querySelector('.sf-drawer')?.contains(document.activeElement)), 'el foco entra al carrito');
    check(await p.$eval('.sf-line-q .sf-qty button:last-child', e => e.disabled), 'el carrito tampoco deja pasar del stock');
    await p.keyboard.press('Escape'); await sleep(200); check(!(await p.$('.sf-drawer')), 'Escape cierra el carrito');
    await p.clic('.sf-cart-btn'); await p.clic('.sf-line-q .sf-linkbtn'); check(/vacío/.test(await p.texto()), '«Quitar» vacía la línea');
    await p.clic('.sf-undo button'); check(!!(await p.$('.sf-line')), '«Deshacer» la devuelve');
    await p.evaluate(() => localStorage.setItem('nx-store-current', 'nova')); await p.reload(); await sleep(900);
    const own = await p.evaluate(() => [localStorage.getItem('nexlora-shop-cart'), localStorage.getItem('nexlora-shop-cart:nova')]);
    check(JSON.parse(own[0]).length === 1, 'cada tienda tiene su propio carrito');
  },
  'Agotado en el carrito': async ({ abrir, check, sleep }) => {
    const p = await abrir(); const x = simple(await p.estado());
    await p.evaluate(id => localStorage.setItem('nexlora-shop-cart', JSON.stringify([{ productId: id, qty: 900 }])), x.id); await p.goto(URL0 + '?a=1#/tienda/checkout'); await sleep(900);
    check(/Solo quedan/.test(await p.texto()), 'avisa que no alcanza el stock'); await p.clic('button', 'Ajustar mi pedido'); 
    check(!/Solo quedan/.test(await p.texto()), 'un clic ajusta el pedido');
  },
  'Carrito por enlace': async ({ abrir, check }) => {
    const p = await abrir(); const x = simple(await p.estado());
    await p.ir('/tienda/checkout?carrito=' + x.id + '*2'); check((await p.texto()).includes(x.title) && !(await p.evaluate(() => location.hash)).includes('carrito'), 'el enlace de recuperación abre el carrito lleno');
  },
  'Checkout completo en celular': async ({ abrir, check, sleep }) => {
    const p = await abrir({ movil: true }); const x = simple(await p.estado());
    await p.ir('/tienda/producto/' + x.slug); await p.clic('.sf-buy .sf-btn'); await p.clic('.sf-drawer a.sf-btn', 'Finalizar'); await sleep(400);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde a lo ancho');
    check(await p.evaluate(() => [...document.querySelectorAll('.sf-form input,.sf-form select')].every(e => /checkbox|radio/.test(e.type) || parseFloat(getComputedStyle(e).fontSize) >= 16)), 'el iPhone no hará zoom en los campos');
    check(/Elige el departamento/.test(await p.texto()), 'no inventa el costo de envío sin departamento');
    await p.escribir('input[aria-label="Nombre completo"]', 'Laura Prueba'); await p.escribir('input[aria-label="Correo"]', 'laura@gmial.com'); await p.clic('.sf-hint button');
    check((await p.$eval('input[aria-label="Correo"]', e => e.value)) === 'laura@gmail.com', 'corrige gmial.com → gmail.com');
    await p.escribir('input[type=tel]', '12345'); await p.escribir('input[list=sf-ciudades]', 'Pereira'); await sleep(200);
    check(/10 dígitos/.test(await p.texto()), 'avisa del celular incompleto'); check((await p.$eval('.sf-dept', e => e.value)) === 'Risaralda', 'Pereira elige sola Risaralda');
    await p.escribir('input[type=tel]', '3001234567'); await p.escribir('input[aria-label="Dirección"]', 'Calle 10 # 43-21'); check(/llega entre el/.test(await p.texto()), 'dice cuándo llega');
    await p.reload(); await sleep(900); check((await p.$eval('input[aria-label="Dirección"]', e => e.value)) === 'Calle 10 # 43-21', 'al recargar no se pierde lo escrito');
    await p.evaluate(() => { [...document.querySelectorAll('.sf-consent input')].pop().click(); document.querySelector('.sf-consent-req input').click(); }); const n0 = (await p.estado()).orders.length;
    await p.clic('.sf-form button.sf-btn', 'Confirmar pedido'); await sleep(700); const t = await p.texto();
    const s = await p.estado(); const o = s.orders[s.orders.length - 1]; check(s.orders.length === n0 + 1 && o.department === 'Risaralda', 'el pedido quedó en el panel');
    check(/Gracias por tu compra/.test(t) && t.includes(x.title) && /Te escribimos por WhatsApp para confirmar/.test(t), 'la página de gracias muestra el pedido y qué sigue');
    check(s.products.find(q => q.id === x.id).stock === x.stock - 1, 'descontó el stock');
    const me = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('nx-mis-datos|'))))); check(me?.city === 'Pereira' && !me.docNumber, 'recuerda los datos si el cliente quiere, sin el documento');
  },
  'Catálogo': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'print3d' }); await p.ir('/tienda/coleccion/todo');
    check((await p.$$('.sf-grid .sf-card')).length === 24 && /Viste 24 de/.test(await p.texto()), 'muestra 24 y «Ver más»'); await p.clic('.sf-more button'); check((await p.$$('.sf-card')).length === 48, 'carga 24 más');
    await p.escribir('.sf-search input', 'lanpara'); await sleep(400); check(/más parecido/.test(await p.texto()) && (await p.$$('.sf-card')).length > 0, '«lanpara» encuentra lámparas');
    await p.escribir('.sf-search input', 'macetas'); await sleep(400); const n = (await p.$$('.sf-card')).length; check(n > 0 && /q=macetas/.test(await p.evaluate(() => location.hash)), 'la búsqueda queda en el enlace');
    await p.evaluate(() => scrollTo(0, 500)); await sleep(150); const y = await p.evaluate(() => scrollY); await p.clic('.sf-card-title'); check((await p.evaluate(() => scrollY)) === 0 && !!(await p.$('.sf-product')), 'la ficha abre arriba');
    await p.goBack(); await sleep(500); check((await p.$eval('.sf-search input', e => e.value)) === 'macetas' && Math.abs((await p.evaluate(() => scrollY)) - y) < 30, 'al volver conserva búsqueda y posición');
  },
  'Ficha': async ({ abrir, check, sleep }) => {
    const p = await abrir({ store: 'popkids' }); const s = await p.estado(); const x = s.products.find(q => q.status === 'activo' && (q.images || []).length > 3);
    await p.ir('/tienda/producto/' + x.slug); await sleep(500);
    await p.clic('.sf-gal-zoom'); check(!!(await p.$('.sf-zoom')), 'la foto se amplía'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Escape'); await sleep(200); check(!(await p.$('.sf-zoom')), 'Escape la cierra');
    const ld = await p.evaluate(() => JSON.parse(document.getElementById('nx-ld')?.textContent || '{}')); check(ld['@graph']?.some(g => g['@type'] === 'Product' && g.offers), 'datos de producto para Google');
    const q = await abrir({ store: 'print3d' }); const y = (await q.estado()).products.find(z => z.status === 'activo'); await q.ir('/tienda/producto/' + y.slug); await q.select('.sf-eta-to select', 'Amazonas'); await sleep(200); check(/Envío \$/.test(await q.$eval('.sf-eta-to', e => e.innerText)), 'calcula el envío a Amazonas en la ficha');
    check((await p.$$('.sf-crumbs li')).length >= 2, 'ruta de navegación'); check(!p.errs.length, 'sin errores ' + p.errs[0]);
  },
});
