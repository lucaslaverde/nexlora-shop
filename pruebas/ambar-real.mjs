// Ámbar en el servidor: el dueño crea la tienda con la plantilla, un cliente compra y hace el test de aromas, y todo llega al panel.
// Uso: node pruebas/fakebase.mjs <proyecto> 54621  ·  PUERTO=54621 node pruebas/ambar-real.mjs [http://localhost:4517/]
import { browser, page, text, sleep, setVal, click } from './lib.mjs';
const BASE = process.argv[2] || 'http://localhost:4317/'; const PT = +(process.env.PUERTO || 54621); const OUT = process.env.SALIDA;
const SRV = 'http://localhost:' + PT; const sql = async q => (await fetch('http://localhost:' + (PT + 1), { method: 'POST', body: q })).json();
let mal = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) mal++; };
const espera = async (p, re, ms = 12000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (re.test(await text(p).catch(() => ''))) return true; await sleep(250); } return false; };
const foto = (p, n, full) => OUT && p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 70, fullPage: !!full });
const campo = (p, l, v) => p.evaluate((l, v) => { const el = [...document.querySelectorAll('label')].find(x => x.textContent.trim().startsWith(l)).querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }, l, v);
const b = await browser(); const corte = setTimeout(() => { console.log('✗ se cortó por tiempo'); process.exit(1); }, 100000);
try {
  const d = await page(b);
  await d.goto(BASE); await d.evaluate(s => { localStorage.clear(); localStorage.setItem('nx-server', JSON.stringify({ url: s, key: 'sb_publishable_prueba' })); localStorage.setItem('nx-owner', '1'); }, SRV);
  await d.reload(); await espera(d, /Entra a tu tienda/); await click(d, '.gate-links button', 'Crear cuenta nueva'); await sleep(200);
  await campo(d, 'Correo', 'dueno@prueba.co'); await campo(d, 'Contraseña', 'clave-segura-123'); await click(d, '.gate-form button', 'Crear cuenta');
  ok(await espera(d, /Crea tu tienda/), 'cuenta creada'); await campo(d, 'Nombre de la tienda', 'Ámbar Perfumería'); await campo(d, 'Dirección', 'ambar'); await sleep(100);
  await d.evaluate(() => [...document.querySelectorAll('.gate-radio label')].find(l => /Ámbar/.test(l.textContent)).querySelector('input').click()); await sleep(100);
  await click(d, '.gate-form button', 'Crear tienda'); ok(await espera(d, /Guardado en el servidor/), 'tienda creada en el servidor');
  const [t] = await sql(`select s.slug, jsonb_array_length(a.data->'customers') c, jsonb_array_length(a.data->'products') p, a.data->'settings'->'checkout'->>'whatsapp' w, a.data::text ~* 'café aurora|@example' ej, p.data::text ~ '"cost"' costo, (select count(*)::int from records where shop_id = s.id) r from shops s join shop_admin a on a.shop_id = s.id join shop_public p on p.shop_id = s.id`);
  ok(t.slug === 'ambar' && t.p === 44 && t.c === 0 && t.r === 0 && t.w === '' && !t.ej, 'nace limpia: 44 perfumes, sin clientes, pedidos ni contactos de ejemplo ' + JSON.stringify(t));
  ok(!t.costo, 'los costos no salen al público');

  const c = await page(b, { w: 390, h: 844 }); const URL1 = `${BASE}?tienda=ambar&srv=${encodeURIComponent(SRV)}&k=sb_publishable_prueba`;
  await c.goto(BASE); await c.evaluate(() => { localStorage.setItem('nx-game-am-ruleta', '1'); localStorage.setItem('nx-game-done-am-ruleta', '1'); });
  const ir = async h => { await c.goto('about:blank'); await c.goto(URL1 + h); };
  await ir('#/tienda'); ok(await espera(c, /Compra por estilo/), 'el cliente ve la portada'); await foto(c, 'r-portada');
  const inicio = await text(c); ok(!/sellos|Navidad|café aurora|300 000/i.test(inicio), 'portada sin sellos, Navidad ni datos de ejemplo'); ok(/PQR/.test(inicio) && /Términos/.test(inicio), 'pie con PQR y términos');
  for (const [h, re] of [['terminos', /No somos distribuidores oficiales/], ['privacidad', /Ley 1581/], ['envios-y-devoluciones', /derecho de retracto/i]]) { await ir('#/tienda/p/' + h); const si = await espera(c, re); const x = await text(c); ok(si && !/\{\{|undefined/.test(x), 'página ' + h); }
  await foto(c, 'r-envios');
  await ir('#/tienda/coleccion/arabes'); ok(await espera(c, /Khamrah/), 'colección Árabes');
  const href = await c.evaluate(() => [...document.querySelectorAll('a[href*="/producto/"]')].find(a => /khamrah/.test(a.href)).hash);
  await ir(href); ok(await espera(c, /lo recibes entre/), 'la ficha da fecha de entrega'); ok(!/¡Quedan/.test(inicio + await text(c)), 'sin «¡Quedan N!»: se vende por encargo'); await foto(c, 'r-ficha');
  const eta = await c.evaluate(() => [...document.querySelectorAll('.sf-eta-line small')].map(x => x.textContent)); ok(eta[0] !== eta[1], 'el despacho no sale «hoy» si es por encargo: ' + eta.join(' → '));
  await click(c, '.sf-btn', 'Agregar al carrito'); await sleep(600); await ir('#/tienda/checkout'); await espera(c, /Confirmar pedido/);
  await setVal(c, 'input[placeholder^="Nombre completo"]', 'Ana Prueba'); await setVal(c, 'input[placeholder="Correo"]', 'ana@prueba.co'); await setVal(c, 'input[placeholder^="Celular"]', '3104445566');
  await setVal(c, 'input[placeholder^="Ciudad"]', 'Medellín'); await sleep(200); await setVal(c, 'input[placeholder^="Dirección"]', 'Calle 10 # 20-30'); await sleep(1500);
  const ck = await text(c); ok(/por encargo: hasta 5 días hábiles/.test(ck), 'el checkout avisa que es por encargo'); ok(!/30 días/.test(ck) && !/Tarjeta Ámbar/.test(ck), 'sin promesas falsas (30 días, sellos)');
  await foto(c, 'r-pago', true); const boton = await c.evaluate(() => [...document.querySelectorAll('.sf-checkout button')].find(x => /Confirmar pedido/.test(x.textContent)).textContent);
  await c.evaluate(() => document.querySelector('.sf-consent-req input').click()); await click(c, '.sf-checkout button', 'Confirmar pedido');
  ok(await espera(c, /Gracias por tu compra/), 'pedido hecho'); await foto(c, 'r-gracias');
  const [o] = await sql(`select data from records where kind = 'orders'`); ok(o && boton.includes(Number(o.data.total).toLocaleString('es-CO')), `total mostrado = total del servidor (${o?.data.total})`);
  const [st] = await sql(`select stock from inventory where product_id = 'f1' and variant_id = 'f1v2'`); ok(st.stock === 11, 'el servidor descontó el cupo (12 → 11)');
  await fetch(`${SRV}/rest/v1/rpc/submit_inbox`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p_slug: 'ambar', p_type: 'contacto', p_data: { formId: 'aroma-quiz', name: 'Luz', data: { nombre: 'Luz', correo: 'luz@prueba.co', gustos: 'aroma-quiz, aroma:floral, vip' } } }) });
  await d.reload(); let doc; for (let i = 0; i < 30; i++) { await sleep(500); [doc] = await sql(`select data->'customers' c from shop_admin`); if (doc.c.length >= 2) break; }
  const luz = doc.c.find(x => x.email === 'luz@prueba.co'); ok(doc.c.some(x => x.email === 'ana@prueba.co'), 'el pedido llega al panel con su cliente');
  ok(luz?.tags.includes('aroma:floral') && !luz.tags.includes('vip'), 'el test de aromas llega al CRM, solo con sus etiquetas: ' + luz?.tags);
  await d.goto(BASE + '#/pedidos'); ok(await espera(d, /Ana Prueba/), 'se ve en Pedidos'); await foto(d, 'r-panel');
  ok(!d.errors.length && !c.errors.length, 'sin errores de página ' + [...d.errors, ...c.errors].slice(0, 3));
} catch (e) { ok(false, 'Error: ' + e.message); } finally { clearTimeout(corte); await b.close(); }
console.log(mal ? mal + ' mal' : 'todo bien'); process.exit(mal ? 1 : 0);
