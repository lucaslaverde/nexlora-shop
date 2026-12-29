// Espejo de Nexo: quién se une a un cliente existente y cómo se marcan los mensajes.
// Uso: node pruebas/nexomirror.mjs
import { applyServerMessages } from '../src/nexo/mirror.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const st = () => ({ customers: [{ id: 'c1', name: 'Laura', phone: '3001112233', email: 'laura@x.co', tags: [] }], conversations: [], events: [], deals: [], pipelines: [], automations: [], settings: {} });
const th = (channel, address, id = channel) => ({ id, channel, address, name: 'X', contact: {} });
const row = (id, t, dir = 'in', meta = {}) => ({ id, dir, body: 'hola ' + id, meta, status: 'ok', created_at: new Date(Date.now() + id).toISOString(), chat_threads: t });
let s = st(); applyServerMessages(s, [row(1, th('whatsapp', '573001112233'))]);
ok(s.conversations[0].contactId === 'c1', 'WhatsApp (número autenticado por Meta) se une a Laura');
s = st(); applyServerMessages(s, [row(1, th('sms', '573001112233'))]);
ok(s.conversations[0].contactId !== 'c1' && s.conversations[0].claimed?.phone === '573001112233', 'un SMS con el número de Laura NO se une a ella: queda «dice ser»');
s = st(); applyServerMessages(s, [row(1, th('email', 'laura@x.co'))]);
ok(s.conversations[0].contactId !== 'c1' && s.conversations[0].claimed?.email === 'laura@x.co', 'un correo con el correo de Laura NO se une a ella');
s = st(); const w = th('web', '', 'w1'); applyServerMessages(s, [row(1, w), row(2, w, 'bot', { browser: true, products: [{ x: 1 }, 'p1'] }), row(3, w, 'out', { by: 'Yo' })]);
const m = s.conversations[0].messages;
ok(m[1].from === 'bot-web' && m[1].browserBot && m[1].products.length === 1, 'la respuesta del navegador queda como «bot-web» (no es palabra de la tienda) y con productos limpios');
ok(m[2].from === 'asesor', 'la respuesta del asesor sí queda como de la tienda');
// WhatsApp sin celular visible (identificador de Meta)
const hid = { id: 'h1', channel: 'whatsapp', address: 'CO.573001112233', name: '', contact: { username: 'lau' } };
s = st(); applyServerMessages(s, [row(1, hid)]);
const hc = s.customers.find(c => c.id === s.conversations[0].contactId);
ok(hc.id !== 'c1' && !hc.phone && hc.name === '@lau', 'WhatsApp con usuario oculto: no se une a nadie ni guarda el identificador como celular');
applyServerMessages(s, [row(2, { ...hid, address: '573001112233' })]);
ok(s.conversations.length === 1 && s.conversations[0].contactId === 'c1', 'cuando Meta muestra el celular, la conversación pasa a la ficha de Laura');
s = st(); applyServerMessages(s, [row(1, hid)]); applyServerMessages(s, [row(2, { ...hid, address: '573009990000' })]);
ok(s.customers.find(c => c.id === s.conversations[0].contactId).phone === '3009990000', 'si nadie tenía ese celular, se guarda en su ficha');
process.exit(fails ? 1 : 0);
