// Prueba la función «business» (comprobar y arreglar canales, estado para publicar) con Supabase, Meta y Twilio simulados.
// Uso: node pruebas/businessedge.mjs
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { BUENO, responder } from './metafalsa.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const SB = 'http://sb.test', SHOP = '11111111-1111-4111-8111-111111111111', HOOK = SB + '/functions/v1/nexo?tienda=t';
let m, nexo, sec; const reset = () => { m = BUENO(); m.hook = HOOK; m.tw.url = HOOK + '&canal=sms'; nexo = { whatsapp: { phoneId: '111', wabaId: '222' }, messenger: { pageId: '333' }, instagram: { igId: '444' }, sms: { sid: m.tw.sid, from: m.tw.number } };
  sec = { wa_token: 'EAAG-sistema', fb_page_token: 'EAAG-pagina', wa_app_secret: m.secret, twilio_token: m.tw.token }; };
const RANK = { due: 5, sup: 3, ana: 2, otro: 0 }; const urls = [];
const res = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
// NexSocial falso: canjea el permiso contra la «base» como lo hace el de verdad.
let ns, posts, tickets; const nsReset = () => { ns = { linked: true, user: 'mitienda', calls: 0, out: {} }; posts = {}; tickets = new Map(); };
const POST = '99999999-9999-4999-8999-999999999999';
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url); urls.push(String(url));
  if (u.origin === 'http://ns.test') {
    ns.calls++; if (ns.caido) throw new Error('red'); const b = JSON.parse(init.body); ns.keys = Object.keys(b); const o = tickets.get(b.ticket); tickets.delete(b.ticket);
    if (!o) return res({ error: 'El permiso no es válido o ya caducó' }, 401);
    if (o.action === 'status') return res({ connected: ns.linked, username: ns.linked ? ns.user : null });
    if (!ns.linked) return res({ error: 'Ninguna cuenta de NexSocial tiene conectada esta tienda.' }, 409);
    ns.out[o.ref] = o; return res({ id: 'nxb_' + o.ref, url: 'http://ns.test/post/nxb_' + o.ref }, 201);
  }
  if (u.origin === SB && ns) {
    if (u.pathname.endsWith('/rpc/nexsocial_ticket_create')) { const a = JSON.parse(init.body); const t = 't' + Math.random(); tickets.set(t, a.p_payload); return res(t); }
    if (u.pathname.endsWith('/rpc/nexo_srv_internal_ok')) return res(JSON.parse(init.body).p_key === 'interna');
    if (u.pathname.endsWith('/nexsocial_links')) return res(ns.nunca ? [] : [{ id: 1 }]);
    if (u.pathname.startsWith('/storage/v1/object/sign/')) return res({ signedURL: '/object/sign/nexo-media/x.jpg?token=z' });
    if (u.pathname.endsWith('/biz_posts')) {
      const g = k => u.searchParams.get(k); let l = Object.values(posts).filter(p => (!g('id') || g('id') === 'eq.' + p.id) && (!g('status') || g('status') === 'eq.' + p.status));
      if (g('networks')) { const w = g('networks').slice(4, -1).split(','); l = l.filter(p => p.networks.some(n => w.includes(n))); }
      if (init.method === 'PATCH') l.forEach(p => Object.assign(p, JSON.parse(init.body))); return res(l);
    }
  }
  if (u.origin !== SB) { const r = responder(m, url, init); if (r) return r; throw new Error('fetch inesperado ' + url); }
  const who = (init.headers?.Authorization || '').replace('Bearer ', '');
  if (u.pathname === '/auth/v1/user') return who in RANK ? res({ id: who }) : res({}, 401);
  if (u.pathname.endsWith('/rpc/nx_shop_rank')) return res(RANK[who] ?? 0);
  if (u.pathname.endsWith('/shops')) return res([{ slug: 't' }]);
  if (u.pathname.endsWith('/shop_admin')) return res([{ nexo }]);
  if (u.pathname.endsWith('/shop_secrets')) { if (init.method === 'PATCH') { sec.fb_page_token = JSON.parse(init.body).value; return new Response(''); } return res(Object.entries(sec).map(([name, value]) => ({ name, value }))); }
  throw new Error('ruta falsa ' + url);
};
let handler; const ENV = { NEXSOCIAL_URL: 'http://ns.test',  SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x', SUPABASE_ANON_KEY: 'anon' };
globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { handler = h; } };
const out = await build({ entryPoints: [ROOT + 'supabase/functions/business/index.ts'], bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'error' });
const file = join(mkdtempSync(join(tmpdir(), 'biz-')), 'fn.mjs'); writeFileSync(file, out.outputFiles[0].text); await import(pathToFileURL(file));
const post = async (accion, body, who = 'due') => { const r = await handler(new Request(`${SB}/functions/v1/business?accion=${accion}`, { method: 'POST', headers: { Authorization: 'Bearer ' + who }, body: JSON.stringify({ shop: SHOP, ...body }) })); return { status: r.status, ...(await r.json()) }; };
const chk = canal => post('comprobar', { canal });
const estado = async () => (await handler(new Request(`${SB}/functions/v1/business?accion=estado&shop=${SHOP}`, { headers: { Authorization: 'Bearer ana' } }))).json();
const bad = r => r.items.filter(x => x.s !== 'ok').map(x => `${x.k}:${x.s}`).join();
const caso = async (canal, name, edit, want, re) => { reset(); edit?.(); const r = await chk(canal); const text = (r.items || []).map(x => x.fix || '').join(' '); ok(r.ok && bad(r) === want && (!re || re.test(text)), `${canal}: ${name} → ${r.state} [${bad(r)}] ${text.slice(0, 90)}`); return r; };

reset();
for (const who of ['sup', 'ana', 'otro']) ok((await post('comprobar', { canal: 'whatsapp' }, who)).status === 403, `${who}: no puede comprobar canales`);
ok((await post('comprobar', { canal: 'whatsapp' }, 'nadie')).status === 401, 'sin sesión → 401');
ok((await post('arreglar', { que: 'unir-pagina' }, 'sup')).status === 403, 'un supervisor no puede arreglar');
ok((await chk('otro')).status === 400 && (await post('arreglar', { que: 'x' })).status === 400, 'canal o arreglo raro → rechazado');

await caso('whatsapp', 'todo bien', null, '');
await caso('whatsapp', 'sin datos', () => { nexo = {}; sec = {}; }, 'datos:mal', /Faltan/);
await caso('whatsapp', 'token vencido', () => { sec.wa_token = 'viejo'; }, 'numero:mal', /venció o quedó mal copiado/);
await caso('whatsapp', 'identificador que no existe', () => { nexo.whatsapp.phoneId = '3001112233'; }, 'numero:mal', /no el número de teléfono/);
await caso('whatsapp', 'pegó el identificador de la cuenta', () => { nexo.whatsapp.phoneId = '222'; }, 'numero:mal', /no el de la cuenta/);
await caso('whatsapp', 'número sin registrar', () => { m.phone.status = 'PENDING'; }, 'numero:mal', /WhatsApp Manager/);
await caso('whatsapp', 'sin clave secreta', () => { delete sec.wa_app_secret; }, 'secreto:mal', /no entra ningún mensaje/);
await caso('whatsapp', 'clave secreta de otra app', () => { sec.wa_app_secret = 'b'.repeat(32); }, 'secreto:mal', /No es la de la app/);
await caso('whatsapp', 'token temporal', () => { m.exp = Date.now() / 1000 + 3600; }, 'vence:aviso', /Nunca/);
await caso('whatsapp', 'falta un permiso', () => { m.scopes = ['whatsapp_business_messaging']; }, 'permisos:mal', /whatsapp_business_management/);
await caso('whatsapp', 'webhook sin configurar', () => { m.subs = []; }, 'webhook:mal', /pega la URL/);
await caso('whatsapp', 'webhook a otra dirección', () => { m.hook = 'https://otro'; }, 'webhook:mal', /otra dirección/);
await caso('whatsapp', 'webhook sin «messages»', () => { m.subFields = ['calls']; }, 'webhook:mal', /messages/);
await caso('whatsapp', 'sin identificador de la cuenta', () => { nexo.whatsapp.wabaId = ''; }, 'cuenta:mal', /misma pantalla/);
ok((await caso('whatsapp', 'Meta caído', () => { m.caido = true; }, 'numero:duda', /vuelve a comprobar/)).state === 'duda', 'Meta caído nunca sale como conectado');
const u1 = await caso('whatsapp', 'cuenta sin unir', () => { m.wabaApps = []; }, 'cuenta:mal', /Arreglar/);
ok(u1.items.at(-1).act === 'unir-whatsapp' && (await post('arreglar', { que: 'unir-whatsapp' })).ok && bad(await chk('whatsapp')) === '', '«Arreglar» une la cuenta de WhatsApp y queda conectada');

await caso('facebook', 'todo bien', null, '');
await caso('facebook', 'sin identificador', () => { nexo.messenger = {}; }, 'pagina:mal', /identificador de la página/);
await caso('facebook', 'token del usuario del sistema', () => { sec.fb_page_token = 'EAAG-sistema'; }, '');
ok(sec.fb_page_token === 'EAAG-pagina', 'el token del usuario del sistema se cambia por el de la página');
await caso('facebook', 'usuario sin acceso a la página', () => { sec.fb_page_token = 'EAAG-sistema'; m.pageAccess = false; }, 'pagina:mal', /Asignar activos/);
ok(sec.fb_page_token === 'EAAG-sistema', 'sin acceso no se cambia el token');
await caso('facebook', 'sin permiso de publicar', () => { m.scopes = m.scopes.filter(x => x !== 'pages_manage_posts'); }, 'permisos-publicar:mal', /pages_manage_posts/);
await caso('facebook', 'página sin unir', () => { m.pageFields = ['feed']; }, 'cuenta:mal', /Arreglar/);
ok((await post('arreglar', { que: 'unir-pagina' })).ok && m.pageFields.join() === 'feed,messages' && bad(await chk('facebook')) === '', '«Arreglar» une la página y conserva lo que ya tenía');

await caso('instagram', 'todo bien', null, '');
const ig = await caso('instagram', 'sin identificador', () => { nexo.instagram = {}; }, 'instagram:mal', /@nexlora3d/);
ok(ig.items.find(x => x.use)?.use.igId === '444', 'sugiere la cuenta de Instagram unida a la página');
await caso('instagram', 'sin Instagram unido', () => { m.ig = null; }, 'instagram:mal', /profesional/);
await caso('instagram', 'sin webhook de Instagram', () => { m.subs = ['page']; }, 'webhook:mal');

await caso('sms', 'todo bien', null, '');
await caso('sms', 'SID de otra clave', () => { nexo.sms.sid = 'SK' + 'c'.repeat(32); }, 'cuenta:mal', /empieza por «AC»/);
await caso('sms', 'Auth Token malo', () => { sec.twilio_token = '0'.repeat(32); }, 'cuenta:mal', /no reconoce/);
await caso('sms', 'cuenta suspendida', () => { m.tw.status = 'suspended'; }, 'cuenta:mal', /suspendida/);
await caso('sms', 'cuenta de prueba', () => { m.tw.type = 'Trial'; }, 'prueba:aviso', /verifiques/);
await caso('sms', 'sin número', () => { nexo.sms.from = ''; }, 'numero:mal', /Conseguir número/);
await caso('sms', 'número de otra cuenta', () => { nexo.sms.from = '+13050000000'; }, 'numero:mal', /no está en tu cuenta/);
await caso('sms', 'número sin SMS', () => { m.tw.sms = false; }, 'numero:mal', /no puede enviar SMS/);
ok((await caso('sms', 'número sin conectar a Nexo', () => { m.tw.url = ''; }, 'webhook:mal', /Arreglar/)).items.at(-1).act === 'unir-sms', 'ofrece conectar el número');
await caso('sms', 'Twilio caído', () => { m.caido = true; }, 'cuenta:duda');

// Estado para el calendario: solo «conectada» si Meta lo confirma
reset(); let e = await estado(); ok(e.facebook === true && e.instagram === true, 'estado: con todo bien, las dos redes pueden publicar');
reset(); sec.fb_page_token = 'viejo'; e = await estado(); ok(e.facebook === false && e.instagram === false && /venció/.test(e.why.facebook), 'estado: con el token vencido NO dice conectada y explica por qué');
reset(); m.scopes = m.scopes.filter(x => x !== 'instagram_content_publish'); sec.wa_app_secret = m.secret = 'd'.repeat(32); e = await estado(); ok(e.facebook === true && e.instagram === false && /instagram_content_publish/.test(e.why.instagram), 'estado: sin permiso de publicar en Instagram, solo Facebook queda lista');
reset(); m.secret = sec.wa_app_secret = 'e'.repeat(32); m.caido = true; e = await estado(); ok(e.facebook === null, 'estado: si Meta no responde, no se sabe (no «conectada»)');
reset(); nexo = {}; sec = {}; e = await estado(); ok(e.facebook === false && !e.why.facebook, 'estado: sin datos, sin conectar y sin alarma');
ok(!m.posts.some(p => /messages |feed|photos|media/.test(p)), 'comprobar nunca envía mensajes ni publica');
ok(!urls.some(u => u.startsWith(SB) && /EAAG|[a-f]{32}/.test(u)), 'ninguna clave viaja en las direcciones del servidor');
// ---------- NexSocial ----------
const nuevo = o => { nsReset(); posts[POST] = { id: POST, shop_id: SHOP, body: 'Hola', networks: ['nexsocial'], media: [{ path: `${SHOP}/publicaciones/a.jpg`, ratio: 1.5 }], status: 'programada', results: {}, scheduled_at: 'x', ...o }; };
const pub = (who = 'sup') => post('publicar', { post: POST }, who);
const vencidas = async k => (await handler(new Request(`${SB}/functions/v1/business?accion=vencidas`, { method: 'POST', headers: { 'x-nexo-internal': k }, body: '{}' }))).status;
reset(); nuevo(); let r = await pub(); ok(r.ok && posts[POST].status === 'publicada' && posts[POST].results.nexsocial.url.endsWith(POST) && ns.out[POST].photos[0].ratio === 1.5, 'publica en NexSocial con su foto y guarda el enlace');
ok(ns.keys.join() === 'ticket', 'a NexSocial solo le llega el permiso');
nuevo(); ok((await pub('ana')).status === 403 && !ns.calls, 'un analista no publica');
nuevo({ networks: [] }); ok((await pub()).status === 400 && posts[POST].status === 'programada', 'sin redes no se da por publicada');
nuevo(); ns.linked = false; r = await pub(); ok(!r.ok && posts[POST].status === 'fallida' && /conectada/.test(r.results.nexsocial.error), 'sin cuenta conectada queda «No salió» con el motivo');
nuevo(); ns.caido = true; r = await pub(); ok(!r.ok && /no se repite/.test(r.results.nexsocial.error), 'si NexSocial no responde, lo dice');
nuevo({ networks: ['facebook', 'nexsocial'], results: { facebook: { id: 'ya' } } }); { const n = m.posts.length; r = await pub(); ok(r.ok && m.posts.length === n && r.results.facebook.id === 'ya' && ns.out[POST], 'al reintentar no repite la red que ya había salido'); }
nuevo(); ok(await vencidas('mala') === 403 && !ns.calls && await vencidas('interna') === 200 && posts[POST].status === 'publicada', 'la programada solo para NexSocial sale sola a su hora');
nuevo(); e = await estado(); ok(e.nexsocial === true && e.nexsocialUser === 'mitienda', 'estado: dice con qué cuenta de NexSocial está conectada');
const SHOP2 = SHOP.replace(/^1/, '2'); const est2 = async () => (await handler(new Request(`${SB}/functions/v1/business?accion=estado&shop=${SHOP2}`, { headers: { Authorization: 'Bearer ana' } }))).json();
ns.nunca = true; ns.calls = 0; ok((await est2()).nexsocial === false && !ns.calls, 'estado: si nunca se conectó, ni pregunta'); ns.nunca = false;
ns.linked = false; ok((await est2()).nexsocial === false, 'estado: si se desconectó en NexSocial, deja de decir conectada'); ns.caido = true; ok((await est2()).nexsocial === null, 'estado: si NexSocial no responde, no se sabe');
console.log(fails ? `\n${fails} FALLAS` : '\nBUSINESS EDGE OK'); process.exit(fails ? 1 : 0);
