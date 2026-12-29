// Prueba Nexlora Business en PGlite: contactos únicos, permisos por nivel, unir, pedidos, estadísticas y deshacer.
// Uso: node pruebas/businesstest.mjs "$(pwd -W)"
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const ROOT = process.argv[2] || '.';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  create schema net; create table net.salida (url text, body jsonb, headers jsonb); grant usage on schema net to public; grant insert on net.salida to public;
  create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql security definer as $$ insert into net.salida values (url, body, headers) returning 1::bigint $$;
`);
const SQL = readFileSync(ROOT + '/supabase/schema.sql', 'utf8');
await db.exec(SQL); await db.exec(SQL); ok(true, 'el esquema con Business se puede correr dos veces');
const MIG = readFileSync(ROOT + '/supabase/migraciones/2026-12-23-business.sql', 'utf8');
await db.exec(MIG); ok(true, 'la migración sola también se puede volver a correr');

const U = n => `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}-${n.repeat(12)}`;
const DUE = U('1'), SUP = U('2'), AGE = U('3'), LEC = U('4'), OTRO = U('5'), CLI = U('6');
const NOC = U('7');
await db.exec(`insert into auth.users (id, email) values ('${DUE}', 'lucas@x.co'), ('${SUP}', 'sup@x.co'), ('${AGE}', 'ana@x.co'), ('${LEC}', 'lee@x.co'), ('${OTRO}', 'otro@x.co'), ('${CLI}', 'Cliente@X.co')`);
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${NOC}', 'sinconfirmar@x.co', null)`);
const q = (sql, p = []) => db.query(sql, p);
const as = async (who, fn) => {
  const role = who === 'anon' ? 'anon' : who === 'srv' ? 'service_role' : 'authenticated';
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${['anon', 'srv'].includes(who) ? '' : who}', false); set role ${role};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
};
const err = async fn => { try { await fn(); return null; } catch (e) { return e.message; } };
const one = async (who, sql, p) => (await as(who, () => q(sql, p))).rows[0];
const rows = async (who, sql, p) => (await as(who, () => q(sql, p))).rows;

const shop = (await q(`insert into public.shops (owner_id, slug, name) values ('${DUE}', 'nexlora-3d', 'Nexlora 3D') returning id`)).rows[0].id;
const shopB = (await q(`insert into public.shops (owner_id, slug, name) values ('${OTRO}', 'otra', 'Otra') returning id`)).rows[0].id;
await q(`insert into public.shop_admin (shop_id, data) values ($1, '{"settings":{"nexo":{"whatsapp":{"replyOnly":true,"freeLimit":500}}}}'), ($2, '{}')`, [shop, shopB]);
await q(`insert into public.shop_members (shop_id, user_id, role, name) values ($1, '${SUP}', 'supervisor', 'Sofi'), ($1, '${AGE}', 'agente', 'Ana'), ($1, '${LEC}', 'lector', 'Leo')`, [shop]);

// ---------- Contactos desde los chats ----------
const wa = (await q(`select public.nexo_inbound($1, 'whatsapp', '+573001112233', 'Laura WA', 'Hola', 'w1', '{}')`, [shop])).rows[0];
const waTh = (await q(`select id from public.chat_threads where channel = 'whatsapp'`)).rows[0].id;
const c1 = (await q(`select c.* from public.biz_contacts c join public.biz_contact_threads ct on ct.contact_id = c.id where ct.thread_id = $1`, [waTh])).rows[0];
ok(c1 && c1.phones[0] === '+573001112233' && c1.keys.includes('tel:+573001112233') && c1.verified.includes('tel:+573001112233') && c1.name === 'Laura WA', 'un WhatsApp nuevo crea un contacto con su celular confirmado');
await q(`select public.nexo_inbound($1, 'whatsapp', '+573001112233', '', 'Otro mensaje', 'w2', '{}')`, [shop]);
ok((await q(`select count(*)::int n from public.biz_contacts where shop_id = $1`, [shop])).rows[0].n === 1, 'más mensajes del mismo número no crean otro contacto');

// SMS con el mismo número: el remitente de un SMS se puede falsificar → contacto aparte, con el dato «dicho»
await q(`select public.nexo_inbound($1, 'sms', '+573001112233', '', 'Soy Laura por SMS', 's1', '{}')`, [shop]);
const sms = (await q(`select c.* from public.biz_contacts c where source = 'sms'`)).rows[0];
ok(sms && sms.id !== c1.id && !sms.phones.length && sms.claimed.phones[0] === '+573001112233', 'un SMS con el mismo número NO se une solo (queda como dato por confirmar)');
// Chat web que dice ser Laura
await q(`insert into public.chat_threads (shop_id, channel, address, name, contact) values ($1, 'web', '', 'Laura', '{"phone":"3001112233","email":"laura@x.co"}')`, [shop]);
const web = (await q(`select * from public.biz_contacts where source = 'web'`)).rows[0];
ok(web && !web.phones.length && !web.emails.length && web.claimed.emails[0] === 'laura@x.co', 'el chat web nunca une por lo que el visitante escribe');
const dups = (await one(AGE, `select public.biz_duplicates($1) r`, [c1.id])).r;
ok(dups.length === 2 && dups.every(d => d.why === 'mismo celular'), 'el contacto de WhatsApp sugiere los dos posibles duplicados (mismo celular)');

// Cliente con cuenta de Nexo: correo confirmado por la cuenta
await q(`insert into public.chat_threads (shop_id, channel, address, name, customer_id) values ($1, 'web', '', 'Cliente', '${CLI}')`, [shop]);
const acc = (await q(`select * from public.biz_contacts where keys @> array['uid:${CLI}']`)).rows[0];
ok(acc && acc.emails[0] === 'cliente@x.co' && acc.keys.includes('mail:cliente@x.co') && acc.verified.includes('mail:cliente@x.co'), 'el chat de un cliente con cuenta trae su correo confirmado');
await q(`insert into public.chat_threads (shop_id, channel, address, name, customer_id) values ($1, 'web', '', 'Sin confirmar', '${NOC}')`, [shop]);
const noc = (await q(`select * from public.biz_contacts where keys @> array['uid:${NOC}']`)).rows[0];
ok(noc && !noc.emails.length && !noc.keys.some(k => k.startsWith('mail:')), 'una cuenta con el correo sin confirmar no aporta ese correo');
await q(`select public.nexo_inbound($1, 'whatsapp', '13001112233', 'Gringo', 'hi', 'w4', '{}')`, [shop]);
await q(`select public.nexo_inbound($1, 'whatsapp', '3546661234', 'Islandia', 'hæ', 'w5', '{}')`, [shop]);
ok((await q(`select phones from public.biz_contacts where name = 'Islandia'`)).rows[0]?.phones[0] === '+3546661234', 'un número internacional corto de WhatsApp se guarda tal cual (no se le pega el 57)');
ok((await q(`select count(*)::int n from public.biz_contacts where phones @> array['+13001112233']`)).rows[0].n === 1 && (await q(`select count(*)::int n from public.biz_contacts where phones @> array['+573001112233']`)).rows[0].n === 1, 'un número de otro país que termina igual NO se une con el colombiano');
const pedro = (await one(AGE, `insert into public.biz_contacts (shop_id, name, phones) values ($1, 'Pedro', array['320 777 8899']) returning id`, [shop])).id;
await q(`select public.nexo_inbound($1, 'whatsapp', '573207778899', 'Pedrito', 'hola', 'w3', '{}')`, [shop]);
ok((await q(`select ct.contact_id from public.biz_contact_threads ct join public.chat_threads t on t.id = ct.thread_id where t.address = '573207778899'`)).rows[0]?.contact_id === pedro, 'un WhatsApp de un celular que el equipo ya anotó se une a ese contacto');
ok((await q(`select count(*)::int n from public.biz_contacts where shop_id = $1`, [shopB])).rows[0].n === 0, 'nada se cruza entre tiendas');

// Si algo falla al unir, Nexo sigue funcionando
await q(`alter table public.biz_contacts add constraint romper check (name <> 'ROMPER')`);
const brk = await err(() => q(`select public.nexo_inbound($1, 'whatsapp', '573009998877', 'ROMPER', 'hola', 'w9', '{}')`, [shop]));
ok(brk === null && (await q(`select count(*)::int n from public.chat_messages where ext_id = 'w9'`)).rows[0].n === 1, 'si el contacto no se puede crear, el mensaje de Nexo igual entra');
await q(`alter table public.biz_contacts drop constraint romper`);

// La tienda inicia un WhatsApp a un número: no queda verificado hasta que la persona responda
const tf = (await one("srv", `select (public.nexo_thread_for($1, 'whatsapp', '573150001111', 'Prospecto')).id r`, [shop]).catch(e => ({ r: null, e: e.message })));
if (tf.r) {
  const pc = (await q(`select c.* from public.biz_contacts c join public.biz_contact_threads ct on ct.contact_id = c.id where ct.thread_id = $1`, [tf.r])).rows[0];
  ok(pc && !pc.verified.length && !pc.phones.length && pc.claimed.phones[0] === '+573150001111', 'un WhatsApp que inició la tienda NO deja el número como verificado');
  await q(`select public.nexo_inbound($1, 'whatsapp', '573150001111', '', 'Hola, sí soy yo', 'w6', '{}')`, [shop]);
  const pc2 = (await q(`select * from public.biz_contacts where id = $1`, [pc.id])).rows[0];
  ok(pc2.verified.includes('tel:+573150001111') && pc2.phones.includes('+573150001111'), 'cuando la persona responde desde ese número, queda verificado');
} else ok(false, 'nexo_thread_for: ' + tf.e);

// ---------- Permisos por nivel ----------
ok((await rows(LEC, `select id from public.biz_contacts`)).length >= 4, 'solo lectura ve los contactos');
ok(!!(await as(LEC, () => err(() => q(`update public.biz_contacts set name = 'x' where id = $1`, [c1.id]).then(r => { if (!r.affectedRows) throw new Error('0 filas'); })))), 'solo lectura no edita contactos');
ok(!(await rows(OTRO, `select id from public.biz_contacts where shop_id = $1`, [shop])).length, 'alguien de otra tienda no ve los contactos');
ok(!(await rows('anon', `select 1 from public.biz_contacts`).catch(() => [])).length, 'el público no ve contactos');
await as(AGE, () => q(`update public.biz_contacts set name = 'Laura Gómez', tags = array['VIP', ' vip ', 'mayorista'], phones = phones || '3105550000'::text where id = $1`, [c1.id]));
const c1b = (await q(`select * from public.biz_contacts where id = $1`, [c1.id])).rows[0];
ok(c1b.name === 'Laura Gómez' && c1b.tags.length === 2 && c1b.keys.includes('tel:+573105550000') && !c1b.verified.includes('tel:+573105550000') && c1b.verified.includes('tel:+573001112233'), 'el asesor edita nombre, etiquetas (limpias) y celulares; las identidades se recalculan');
ok(!!(await as(AGE, () => err(() => q(`update public.biz_contacts set keys = array['uid:${DUE}'] where id = $1`, [c1.id])))), 'nadie del equipo puede escribir identidades a mano');
ok(!!(await as(AGE, () => err(() => q(`update public.biz_contacts set merged_into = $2 where id = $1`, [c1.id, sms.id])))), 'nadie puede marcar uniones a mano');
ok(!!(await as(AGE, () => err(() => q(`select public.biz_merge($1, $2)`, [c1.id, sms.id])))), 'un asesor no une contactos');
const delA = await as(AGE, () => q(`delete from public.biz_contacts where id = $1`, [web.id]));
ok(delA.affectedRows === 0, 'un asesor no borra contactos');

// Traer clientes del panel: entran como «dice ser»
ok(!!(await as(SUP, () => err(() => q(`select public.biz_import($1, '[{"name":"X","phone":"3009990000"}]'::jsonb)`, [shop])))), 'solo el dueño trae clientes del panel');
const nImp = (await as(DUE, () => q(`select public.biz_import($1, $2::jsonb) n`, [shop, JSON.stringify([{ name: 'Panel Uno', phone: '3009990001', email: 'Uno@Correo.com', tags: ['vip'] }, { name: '', phone: '', email: '' }, { phone: '+5491155550000' }])]))).rows[0].n;
const imp = (await q(`select * from public.biz_contacts where source = 'panel' and shop_id = $1 order by created_at`, [shop])).rows;
ok(nImp === 3 && imp[0].phones.length === 0 && !imp[0].keys.length && imp[0].claimed.phones[0] === '+573009990001' && imp[0].claimed.emails[0] === 'uno@correo.com' && imp[0].tags[0] === 'vip', 'lo del panel no une chats ni da pedidos: queda «dice ser» hasta confirmar');
ok(imp.some(x => x.claimed.phones[0] === '+5491155550000'), 'un celular internacional del panel se guarda tal cual');

// Confirmar un dato dicho y unir
ok(!!(await as(AGE, () => err(() => q(`select public.biz_confirm($1, 'phone', '3001112233')`, [sms.id])))), 'un asesor no confirma datos (daría acceso a pedidos sin prueba)');
ok(await as(SUP, () => err(() => q(`select public.biz_confirm($1, 'phone', '3001112233')`, [sms.id]))) === null
  && (await q(`select phones, verified from public.biz_contacts where id = $1`, [sms.id])).rows[0].verified.includes('tel:+573001112233'), 'el supervisor confirma el celular dicho (por ejemplo, después de llamar)');
ok(!!(await as(SUP, () => err(() => q(`select public.biz_confirm($1, 'phone', '3110000000')`, [sms.id])))), 'no se puede «confirmar» un dato que la persona nunca dio');
ok(!!(await as(AGE, () => err(() => q(`insert into public.biz_notes (shop_id, contact_id, body, by_user, by_name) values ($1, $2, 'x', '${AGE}', 'El dueño')`, [shop, sms.id])))), 'nadie escribe el nombre del autor de una nota');
await as(SUP, () => q(`insert into public.biz_notes (shop_id, contact_id, body, by_user) values ($1, $2, 'Llamó por SMS', '${SUP}')`, [shop, sms.id]));
ok((await q(`select by_name from public.biz_notes limit 1`)).rows[0].by_name === 'Sofi', 'el autor de la nota lo pone el servidor');
await as(SUP, () => q(`select public.biz_merge($1, $2)`, [c1.id, sms.id]));
const merged = (await q(`select * from public.biz_contacts where id = $1`, [sms.id])).rows[0];
ok(merged.merged_into === c1.id && !merged.keys.length, 'el supervisor une: el otro queda marcado como unido y sin identidades');
ok((await q(`select count(*)::int n from public.biz_contact_threads where contact_id = $1`, [c1.id])).rows[0].n === 2
  && (await q(`select count(*)::int n from public.biz_notes where contact_id = $1`, [c1.id])).rows[0].n === 1, 'los chats y notas pasan al contacto que se queda');
ok(!!(await as(SUP, () => err(() => q(`select public.biz_merge($1, $2)`, [c1.id, sms.id])))), 'no se puede unir dos veces el mismo');

// ---------- Pedidos del contacto ----------
await q(`insert into public.records (shop_id, kind, id, data) values
  ($1, 'orders', 'o1', '{"number":1001,"total":120000,"payment":"pagado","customer":{"phone":"300 111 2233","email":""},"items":[{"title":"Llavero","qty":2}],"createdAt":"${new Date().toISOString()}","utm":{"source":"instagram","medium":"paid"}}'),
  ($1, 'orders', 'o2', '{"number":1002,"total":50000,"payment":"pendiente","customer":{"phone":"","email":"laura@x.co"},"items":[],"createdAt":"${new Date().toISOString()}"}'),
  ($2, 'orders', 'o3', '{"number":1,"total":9,"customer":{"phone":"3001112233"},"createdAt":"${new Date().toISOString()}"}')`, [shop, shopB]);
const ords = (await one(AGE, `select public.biz_contact_orders($1) r`, [c1.id])).r;
ok(ords.length === 1 && ords[0].number === 1001 && ords[0].items === 2, 'la ficha muestra los pedidos por celular confirmado (no los de otra tienda ni los del correo que solo «dijo»)');
await q(`insert into public.records (shop_id, kind, id, data) values ($1, 'orders', 'o4', '{"number":1004,"total":10,"customer":{"phone":"3105550000","address":"Calle privada"},"createdAt":"2020-01-01T00:00:00Z"}')`, [shop]);
ok((await one(AGE, `select public.biz_contact_orders($1) r`, [c1.id])).r.length === 1, 'un asesor NO ve pedidos por un número que solo escribió a mano');
ok((await one(SUP, `select public.biz_contact_orders($1) r`, [c1.id])).r.length === 2, 'el supervisor sí ve los pedidos del número que anotó el equipo');
ok(!!(await as(LEC, () => err(() => q(`select public.biz_contact_orders($1)`, [c1.id])))), 'solo lectura no ve pedidos');
ok(!!(await as(OTRO, () => err(() => q(`select public.biz_contact_orders($1)`, [c1.id])))), 'otra tienda no ve los pedidos');

// ---------- Oportunidades ----------
const deal = (await one(AGE, `insert into public.biz_deals (shop_id, contact_id, title, value, stage) values ($1, $2, 'Pedido mayorista', 800000, 'cotizado') returning id, won_at, created_by`, [shop, c1.id]));
ok(deal.created_by === AGE && !deal.won_at, 'el asesor crea una oportunidad');
await as(AGE, () => q(`update public.biz_deals set stage = 'ganado' where id = $1`, [deal.id]));
const won = (await q(`select won_at from public.biz_deals where id = $1`, [deal.id])).rows[0].won_at;
ok(!!won, 'al pasar a Ganado se anota la fecha');
ok(!!(await as(AGE, () => err(() => q(`insert into public.biz_deals (shop_id, contact_id, title) values ($1, $2, 'x')`, [shopB, c1.id])))), 'no se crean oportunidades en otra tienda');
const dB = (await q(`insert into public.biz_contacts (shop_id, name) values ($1, 'De B') returning id`, [shopB])).rows[0].id;
ok(!!(await as(AGE, () => err(() => q(`insert into public.biz_deals (shop_id, contact_id, title) values ($1, $2, 'x')`, [shop, dB])))), 'una oportunidad no puede apuntar a un contacto de otra tienda');
ok(!!(await as(SUP, () => err(() => q(`select public.biz_merge($1, $2)`, [c1.id, dB])))), 'no se une con un contacto de otra tienda');
ok(!!(await as(LEC, () => err(() => q(`insert into public.biz_deals (shop_id, title) values ($1, 'x')`, [shop])))), 'solo lectura no crea oportunidades');
const d2 = (await one(SUP, `insert into public.biz_deals (shop_id, title) values ($1, 'De Sofi') returning id`, [shop])).id;
ok((await as(AGE, () => q(`delete from public.biz_deals where id = $1`, [d2]))).affectedRows === 0, 'el asesor no borra oportunidades de otros');

// ---------- Publicaciones ----------
ok(!!(await as(AGE, () => err(() => q(`insert into public.biz_posts (shop_id, body) values ($1, 'hola')`, [shop])))), 'un asesor no publica');
const post = (await one(SUP, `insert into public.biz_posts (shop_id, body, scheduled_at, status) values ($1, 'Nuevo llavero 3D', now() + interval '1 day', 'programada') returning id`, [shop])).id;
ok(!!post, 'el supervisor programa una publicación');
ok(!!(await as(SUP, () => err(() => q(`insert into public.biz_posts (shop_id, body, status) values ($1, 'x', 'programada')`, [shop])))), 'programada sin fecha no se acepta');
ok(!!(await as(SUP, () => err(() => q(`insert into public.biz_posts (shop_id, body, status, scheduled_at) values ($1, 'x', 'publicada', now())`, [shop])))), 'el navegador no puede marcarla como publicada');
ok(!!(await as(SUP, () => err(() => q(`insert into public.biz_posts (shop_id, body, networks) values ($1, 'x', array['tiktok'])`, [shop])))), 'solo redes conocidas');
await q(`update public.biz_posts set status = 'publicada' where id = $1`, [post]);
ok((await as(SUP, () => q(`update public.biz_posts set body = 'cambio' where id = $1`, [post]))).affectedRows === 0, 'una publicación ya publicada no se edita desde el navegador');

// ---------- Ajustes ----------
ok(!!(await as(SUP, () => err(() => q(`insert into public.biz_settings (shop_id) values ($1)`, [shop])))), 'el supervisor no cambia los ajustes');
ok(await as(DUE, () => err(() => q(`insert into public.biz_settings (shop_id, goals) values ($1, '{"ventasMes":5000000}')`, [shop]))) === null, 'el dueño guarda metas y etapas');

// ---------- Estadísticas ----------
await q(`insert into public.chat_messages (shop_id, thread_id, dir, body, sender, created_at) values ($1, $2, 'out', 'Hola Laura', '${AGE}', now())`, [shop, waTh]);
ok(!!(await as(AGE, () => err(() => q(`select public.biz_stats($1, 30)`, [shop])))), 'el asesor no ve estadísticas del negocio');
const st = (await one(SUP, `select public.biz_stats($1, 30) r`, [shop])).r;
ok(st.sales.orders === 2 && Number(st.sales.total) === 170000 && st.sales.paidOrders === 1, 'ventas del periodo: 2 pedidos, 1 pagado');
ok(st.chats.inByChannel.whatsapp === 7 && st.chats.inByChannel.sms === 1, 'mensajes por canal');
ok(st.response.byAgent.length === 1 && st.response.byAgent[0].name === 'Ana' && st.response.answered === 1, 'tiempo de respuesta por asesor');
ok(st.whatsapp.limit === 500 && st.whatsapp.replyOnly === true && st.whatsapp.usedThisMonth === 1, 'cupo gratis de WhatsApp con el tope configurado');
ok(st.funnel.won === 1 && Number(st.funnel.wonValue) === 800000 && st.funnel.buyers === 1 && st.funnel.fromAds === 1, 'embudo: oportunidades ganadas, compradores y ventas desde anuncios');
ok(st.sales.byDay.length === 30, 'ventas por día del periodo');
const today = (await one(AGE, `select public.biz_today($1) r`, [shop])).r;
ok(today.sales === null && today.whatsapp === null && today.waiting >= 1, 'Inicio para el asesor: chats sin responder, sin montos del negocio');
const todayD = (await one(DUE, `select public.biz_today($1) r`, [shop])).r;
ok(todayD.sales.orders === 2 && todayD.whatsapp.limit === 500, 'Inicio para el dueño: ventas de hoy y cupo de WhatsApp');

// ---------- Embudo de anuncios ----------
await q(`select public.nexo_inbound($1, 'whatsapp', '573009998877', 'Desde anuncio', 'Hola, vi el anuncio', 'wad1', '{"referral":{"source":"ad","id":"123","headline":"Lámparas 3D -20%"}}')`, [shop]);
await q(`select public.nexo_inbound($1, 'whatsapp', '573009998877', 'Desde anuncio', 'otra vez', 'wad2', '{"referral":{"source":"ad","id":"123","headline":"Lámparas 3D -20%"}}')`, [shop]);
const ads = (await one(SUP, `select public.biz_ads($1, 30) r`, [shop])).r;
ok(ads.chats === 1 && ads.top[0].headline === 'Lámparas 3D -20%' && ads.top[0].n === 1 && ads.byChannel.whatsapp === 1, 'embudo de anuncios: chats desde un anuncio (una vez por chat) y cuál trae más');
ok(!!(await as(AGE, () => err(() => q(`select public.biz_ads($1, 30)`, [shop])))), 'el asesor no ve el embudo de anuncios');

// ---------- Programador de publicaciones ----------
await q(`delete from net.salida`);
await q(`select public.biz_publish_tick()`);
ok(!(await q(`select 1 from net.salida`)).rows.length, 'el programador no llama a nadie si no hay nada vencido');
await as(SUP, () => q(`insert into public.biz_posts (shop_id, body, networks, scheduled_at, status) values ($1, 'Promo', '{instagram}', now() - interval '1 minute', 'programada')`, [shop]));
await q(`insert into public.nexo_settings (key, value) values ('functions_url', 'https://x.supabase.co/functions/v1') on conflict (key) do update set value = excluded.value`);
await q(`select public.biz_publish_tick()`);
const call = (await q(`select url, headers from net.salida`)).rows;
ok(call.length === 1 && call[0].url.endsWith('/business?accion=vencidas') && (call[0].headers['x-nexo-internal'] || '').length >= 32, 'con algo vencido, el programador llama a la función con la clave interna');
ok(!!(await as(SUP, () => err(() => q(`select public.biz_publish_tick()`)))), 'nadie del equipo dispara el programador a mano');
ok(!!(await as(SUP, () => err(() => q(`update public.biz_posts set status = 'publicando' where shop_id = $1`, [shop]).then(r => { if (!r.affectedRows) throw new Error('0'); })))), 'nadie marca «publicando» desde el navegador');
await db.exec(readFileSync(ROOT + '/supabase/migraciones/2026-12-26-business-publicar-deshacer.sql', 'utf8'));
ok(!(await q(`select 1 from pg_proc where proname = 'biz_publish_tick'`)).rows.length, 'deshacer el programador lo quita');
await db.exec(readFileSync(ROOT + '/supabase/migraciones/2026-12-26-business-publicar.sql', 'utf8'));

// ---------- Días con hora de Colombia ----------
await db.exec(`set timezone to 'UTC'`);
await db.exec(readFileSync(ROOT + '/supabase/migraciones/2026-12-28-business-hora-colombia.sql', 'utf8')); // la migración inicial, corrida arriba, la reinicia
await q(`insert into public.records (shop_id, kind, id, data) values ($1, 'orders', 'noche', jsonb_build_object('number', 9, 'total', 777, 'createdAt', (((now() at time zone 'America/Bogota')::date - 2 + time '20:00') at time zone 'America/Bogota')::text))`, [shop]);
const diaNoche = async () => (await one(SUP, `select (x->>'total')::int t from jsonb_array_elements(public.biz_stats($1, 7)->'sales'->'byDay') x where x->>'day' = ((now() at time zone 'America/Bogota')::date - 2)::text`, [shop]))?.t;
ok(await diaNoche() === 777, 'una venta de las 8 p. m. cuenta en su día de Colombia');
await db.exec(readFileSync(ROOT + '/supabase/migraciones/2026-12-28-business-hora-colombia-deshacer.sql', 'utf8'));
ok(await diaNoche() !== 777, 'deshacer la hora de Colombia vuelve a la del servidor');
await db.exec(readFileSync(ROOT + '/supabase/migraciones/2026-12-28-business-hora-colombia.sql', 'utf8'));
ok(await diaNoche() === 777, 'la migración de la hora se puede volver a aplicar');
await q(`delete from public.records where id = 'noche'`);

// ---------- Deshacer ----------
await db.exec(readFileSync(ROOT + '/supabase/migraciones/2026-12-23-business-deshacer.sql', 'utf8'));
ok(!(await q(`select 1 from pg_tables where tablename like 'biz_%'`)).rows.length, 'deshacer quita las tablas de Business');
ok((await q(`select count(*)::int n from public.chat_threads`)).rows[0].n >= 5 && (await q(`select count(*)::int n from public.records`)).rows[0].n === 4, 'deshacer no toca chats ni pedidos');
await q(`select public.nexo_inbound($1, 'whatsapp', '573000000001', '', 'después', 'w10', '{}')`, [shop]);
ok(true, 'Nexo sigue recibiendo mensajes después de deshacer');
await db.exec(MIG); ok((await q(`select count(*)::int n from public.biz_contacts`)).rows[0].n >= 4, 'volver a aplicar crea los contactos de los chats que ya existían');

console.log(fails ? `\n${fails} FALLAS` : '\nTodo bien');
process.exit(fails ? 1 : 0);
