// Prueba Nexo v2 en PGlite: equipo, cuentas de clientes, QR, invitaciones, notas, tareas.
// Uso: node pruebas/nexo2test.mjs "$(pwd -W)"
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const ROOT = process.argv[2] || '.';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  create schema net; create table net.salida (url text, body jsonb, headers jsonb); grant usage on schema net to public; grant insert on net.salida to public;
  create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql security definer as $$ insert into net.salida values (url, body, headers) returning 1::bigint $$;
`);
const SQL = readFileSync(ROOT + '/supabase/schema.sql', 'utf8');
await db.exec(SQL); await db.exec(SQL); ok(true, 'el esquema con Nexo v2 se puede correr dos veces');
ok(!(await db.query(`select 1 from public.nexo_settings where key = 'functions_url'`)).rows.length, 'el esquema no trae la URL de ningún proyecto (otra instalación no le enviaría su clave interna a Nexlora)');
await db.exec(`delete from public.nexo_settings; delete from net.salida;`); // el caso «sin URL» se prueba abajo
const U = n => `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}-${n.repeat(12)}`;
const DUE = U('1'), AGE = U('2'), CLI = U('3'), OTRO = U('4'), DUE2 = U('5');
await db.exec(`insert into auth.users values ('${DUE}', 'lucas@x.co'), ('${AGE}', 'ana@x.co'), ('${CLI}', 'cliente@x.co'), ('${OTRO}', 'otro@x.co'), ('${DUE2}', 'b@x.co')`);
const q = (sql, p = []) => db.query(sql, p);
const as = async (who, fn) => {
  const role = who === 'anon' ? 'anon' : who === 'srv' ? 'service_role' : 'authenticated';
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${['anon', 'srv'].includes(who) ? '' : who}', false); set role ${role};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
};
const err = async fn => { try { await fn(); return null; } catch (e) { return e.message; } };
const one = async (who, sql, p) => (await as(who, () => q(sql, p))).rows[0];

const shop = (await q(`insert into public.shops (owner_id, slug, name) values ('${DUE}', 'nexlora-3d', 'Nexlora 3D') returning id, code`)).rows[0];
const shopB = (await q(`insert into public.shops (owner_id, slug, name) values ('${DUE2}', 'otra', 'Otra') returning id, code`)).rows[0];
await q(`insert into public.shop_admin (shop_id, data) values ($1, '{}'), ($2, '{}')`, [shop.id, shopB.id]);
ok(/^[A-HJ-NP-Z2-9]{6}$/.test(shop.code) && shop.code !== shopB.code, 'cada tienda recibe un código corto distinto');
ok((await one('anon', `select public.nexo_shop_by_code($1) r`, [shop.code.toLowerCase()])).r.slug === 'nexlora-3d', 'el código encuentra la tienda (sin importar mayúsculas)');

ok(/no se puede cambiar/.test(await as(DUE, () => err(() => q(`update public.shops set code = $1 where id = $2`, [shopB.code, shop.id])))), 'un dueño no puede cambiar su código (ni copiar el de otra tienda)');
await q(`insert into public.shops (owner_id, slug, name) values ('${DUE2}', $1, 'Impostora')`, [shop.code.toLowerCase()]).catch(() => {});
ok((await one('anon', `select public.nexo_shop_by_code($1) r`, [shop.code])).r.name === 'Nexlora 3D', 'si otra tienda usa el código como dirección, gana el código real');

const nueva = await as(OTRO, () => err(() => q(`select public.create_shop('nueva-tienda', 'Nueva', '{}'::jsonb, '{}'::jsonb, '[]'::jsonb)`)));
ok(nueva === null, 'un cliente puede crear su tienda con create_shop (recibe código)' + (nueva ? ': ' + nueva : ''));
ok(/^[A-HJ-NP-Z2-9]{6}$/.test((await q(`select code from public.shops where slug = 'nueva-tienda'`)).rows[0]?.code || ''), 'la tienda creada desde el panel tiene código');

// Equipo
const tok = (await one(DUE, `select public.nexo_invite_create($1, 'agente', 'Ana') r`, [shop.id])).r;
ok(tok.length === 64, 'el dueño crea una invitación');
ok(!!(await as(AGE, () => err(() => q(`select public.nexo_invite_create($1, 'agente', 'x')`, [shop.id])))), 'alguien de afuera no puede invitar');
ok((await one('anon', `select public.nexo_invite_info($1) r`, [tok])).r.shop === 'Nexlora 3D', 'la invitación muestra la tienda antes de aceptar');
ok(!(await as(AGE, () => q('select * from public.chat_threads'))).rows.length, 'antes de aceptar, Ana no ve chats');
await as(AGE, () => q(`select public.nexo_invite_accept($1)`, [tok]));
ok(/venció|usó/.test(await as(OTRO, () => err(() => q(`select public.nexo_invite_accept($1)`, [tok])))), 'la invitación es de un solo uso');
const shops = (await one(AGE, `select public.nexo_my_shops() r`)).r;
ok(shops.length === 1 && shops[0].role === 'agente' && shops[0].code === shop.code, 'Ana ve la tienda en su lista con su rol');
ok(!(await as(AGE, () => q('select * from public.shop_admin'))).rows.length, 'el asesor NO ve los datos del panel (CRM, productos)');
ok(/dueño|administrador/.test(await as(AGE, () => err(() => q(`select public.nexo_invite_create($1, 'agente', 'x')`, [shop.id])))), 'un asesor no invita a otros');
const team = (await one(AGE, `select public.nexo_team($1) r`, [shop.id])).r;
ok(team.members.length === 2 && team.invites.length === 0, 'el equipo lista dueño y asesor (sin invitaciones para el asesor)');

// Chat web + notas internas
const st = (await one('anon', `select public.chat_start('nexlora-3d', 'Pepe', '{}') r`)).r;
await as('anon', () => q(`select public.chat_post('nexlora-3d', $1, $2, 'Hola', null)`, [st.thread, st.token]));
let th = (await one(AGE, 'select unread, last_preview, status from public.chat_threads where id = $1', [st.thread]));
ok(th.unread === 1 && th.last_preview === 'Hola', 'el asesor ve el chat con 1 sin leer y la vista previa');
await as(AGE, () => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'note', 'Cliente difícil')`, [shop.id, st.thread]));
await as(AGE, () => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'out', '¡Hola Pepe!')`, [shop.id, st.thread]));
const poll = (await one('anon', `select public.chat_poll('nexlora-3d', $1, $2, 0) r`, [st.thread, st.token])).r;
ok(poll.length === 2 && !poll.some(m => m.body === 'Cliente difícil'), 'el cliente NUNCA ve las notas internas');
ok((await one(AGE, `select sender from public.chat_messages where body = '¡Hola Pepe!'`)).sender === AGE, 'queda quién respondió (no se puede falsear)');
ok(!!(await as(AGE, () => err(() => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'in', 'falso')`, [shop.id, st.thread])))), 'el equipo no puede inventar mensajes del cliente');
ok(!!(await as(AGE, () => err(() => q(`insert into public.chat_messages (shop_id, thread_id, dir, body, sender) values ($1, $2, 'out', 'x', $3)`, [shop.id, st.thread, DUE])))), 'el equipo no puede firmar como otra persona');
th = (await one(AGE, 'select unread from public.chat_threads where id = $1', [st.thread]));
ok(th.unread === 0, 'al responder se limpian los no leídos');
await as(AGE, () => q(`update public.chat_threads set status = 'cerrado', assignee = $2, tags = '{vip}' where id = $1`, [st.thread, AGE]));
ok(/equipo/.test(await as(AGE, () => err(() => q(`update public.chat_threads set assignee = $2 where id = $1`, [st.thread, OTRO])))), 'no se puede asignar un chat a alguien de afuera');
ok(!!(await as(AGE, () => err(() => q(`update public.chat_threads set customer_id = $2 where id = $1`, [st.thread, OTRO])))), 'el equipo no puede pasar un chat a otra cuenta');
ok(!!(await as(AGE, () => err(() => q(`update public.chat_threads set shop_id = $2 where id = $1`, [st.thread, shopB.id])))), 'el equipo no puede mover un chat a otra tienda');
await as('anon', () => q(`select public.chat_post('nexlora-3d', $1, $2, 'Otra pregunta', null)`, [st.thread, st.token]));
ok((await one(DUE, 'select status from public.chat_threads where id = $1', [st.thread])).status === 'abierto', 'si el cliente vuelve a escribir, el chat cerrado se reabre');
ok(!(await as(DUE2, () => q('select * from public.chat_threads'))).rows.length, 'otra tienda no ve estos chats');
const wake = (await q(`select count(*)::int n from net.salida where url like '%canal=interno'`)).rows[0].n;
ok(wake === 0, 'sin URL configurada, la base no despierta a la función');
await q(`insert into public.nexo_settings values ('functions_url', 'https://x.supabase.co/functions/v1') on conflict (key) do update set value = excluded.value`);
await as('anon', () => q(`select public.chat_post('nexlora-3d', $1, $2, 'Tercera', null)`, [st.thread, st.token]));
const w = (await q(`select headers from net.salida where url like '%canal=interno' order by 1 desc limit 1`)).rows[0];
ok(w && w.headers['x-nexo-internal']?.length === 64, 'cada mensaje de cliente despierta la función con el secreto interno');
ok(!!(await as(DUE, () => err(() => q('select * from public.nexo_internal')))), 'nadie con sesión lee el secreto interno');

ok(!!(await as(AGE, () => err(() => q('delete from public.chat_messages where thread_id = $1', [st.thread])))) && !!(await as(AGE, () => err(() => q('delete from public.chat_threads where id = $1', [st.thread])))), 'nadie del equipo puede borrar chats ni mensajes');

// Tareas y respuestas rápidas
await as(AGE, () => q(`insert into public.chat_tasks (shop_id, thread_id, title, due_at) values ($1, $2, 'Llamar a Pepe', now() + interval '1 day')`, [shop.id, st.thread]));
ok((await one(DUE, 'select count(*)::int n from public.chat_tasks')).n === 1, 'el dueño ve la tarea que creó el asesor');
ok(!!(await as(DUE2, () => err(() => q(`insert into public.chat_tasks (shop_id, title) values ($1, 'x')`, [shop.id])))), 'otra tienda no crea tareas aquí');
await as(DUE, () => q(`insert into public.chat_quick (shop_id, shortcut, body) values ($1, 'envio', 'Enviamos a todo el país')`, [shop.id]));
ok((await one(AGE, 'select count(*)::int n from public.chat_quick')).n === 1, 'las respuestas rápidas son del equipo');

// Cliente con cuenta
await as(CLI, () => q(`insert into public.nexo_profiles (name, phone) values ('Carla', '3001112233')`));
const ct = (await one(CLI, `select public.nexo_me_start($1) r`, [shop.code])).r;
ok(!!ct, 'el cliente abre un chat con la tienda usando su código');
ok((await one(CLI, `select public.nexo_me_start('nexlora-3d') r`)).r === ct, 'el mismo cliente y la misma tienda = el mismo chat');
await as(CLI, () => q(`select public.nexo_me_post($1, 'Hola, soy Carla')`, [ct]));
ok(!!(await as(OTRO, () => err(() => q(`select public.nexo_me_post($1, 'hack')`, [ct])))), 'otra cuenta no puede escribir en ese chat');
await as(AGE, () => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'note', 'nota secreta')`, [shop.id, ct]));
await as(AGE, () => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'out', 'Hola Carla')`, [shop.id, ct]));
const cm = (await as(CLI, () => q('select body from public.chat_messages order by id'))).rows.map(r => r.body);
ok(cm.join('|') === 'Hola, soy Carla|Hola Carla', 'el cliente lee solo sus mensajes, sin notas internas');
ok(!(await as(OTRO, () => q('select * from public.chat_messages'))).rows.length, 'otra cuenta no lee nada');
const mt = (await one(CLI, 'select public.nexo_me_threads() r')).r;
ok(mt.length === 1 && mt[0].unread === 1 && mt[0].code === shop.code, 'el cliente ve su lista de chats con no leídos');
await as(CLI, () => q('select public.nexo_me_read($1)', [ct]));
ok((await one(CLI, 'select public.nexo_me_threads() r')).r[0].unread === 0, 'al abrir el chat se marcan leídos');
ok(!!(await as(CLI, () => err(() => q('select tags from public.chat_threads')))) || !(await as(CLI, () => q('select tags from public.chat_threads'))).rows.length, 'el cliente no ve etiquetas ni datos internos del chat');
const nm = (await one(DUE, 'select name, contact from public.chat_threads where id = $1', [ct]));
ok(nm.name === 'Carla' && nm.contact.account === true && nm.contact.email === 'cliente@x.co', 'la tienda ve nombre y correo verificado del cliente');

// Pasar un chat sin cuenta a la cuenta
const st2 = (await one('anon', `select public.chat_start('otra', 'Carla', '{}') r`)).r;
await as('anon', () => q(`select public.chat_post('otra', $1, $2, 'hola otra', null)`, [st2.thread, st2.token]));
ok(!!(await as(CLI, () => err(() => q(`select public.chat_claim('otra', $1, $2)`, [st2.thread, 'x'.repeat(64)])))), 'sin el token del chat no se puede reclamar');
await as(CLI, () => q(`select public.chat_claim('otra', $1, $2)`, [st2.thread, st2.token]));
ok((await one(CLI, 'select public.nexo_me_threads() r')).r.length === 2, 'el chat de la tienda pasa a la cuenta del cliente');
ok(!(await one('anon', `select public.chat_poll('otra', $1, $2, 0) r`, [st2.thread, st2.token])).r, 'después de pasarlo a la cuenta, el enlace viejo del navegador ya no abre el chat');
ok(/otra cuenta|no encontrado/.test(await as(OTRO, () => err(() => q(`select public.chat_claim('otra', $1, $2)`, [st2.thread, st2.token])))), 'un chat ya reclamado no se puede robar');

// QR
const qr = (await one('anon', `select public.nexo_qr_new('Chrome en Windows') r`)).r;
ok(qr.id && qr.secret.length === 64, 'el computador pide un QR');
ok((await one('anon', `select public.nexo_qr_poll($1, $2) r`, [qr.id, qr.secret])).r.estado === 'esperando', 'espera mientras nadie lo escanea');
ok(!!(await as('anon', () => err(() => q(`select public.nexo_qr_info($1)`, [qr.id])))), 'sin sesión no se puede abrir el QR');
ok((await one(DUE, `select public.nexo_qr_info($1) r`, [qr.id])).r.ua === 'Chrome en Windows', 'el celular ve en qué navegador va a entrar');
ok((await one('anon', `select public.nexo_qr_poll($1, $2) r`, [qr.id, qr.secret])).r.estado === 'escaneado', 'el computador sabe que ya lo escanearon');
ok(!!(await as(DUE, () => err(() => q(`select public.nexo_qr_set($1, $2, 'hash')`, [qr.id, DUE])))), 'nadie con sesión puede aprobar a mano (solo la función)');
await as('srv', () => q(`select public.nexo_qr_set($1, $2, 'hash-uno')`, [qr.id, DUE]));
ok((await one('anon', `select public.nexo_qr_poll($1, 'x') r`, [qr.id])).r.estado === 'vencido', 'sin el secreto del computador no se cobra el enlace');
const got = (await one('anon', `select public.nexo_qr_poll($1, $2) r`, [qr.id, qr.secret])).r;
ok(got.estado === 'listo' && got.token_hash === 'hash-uno', 'el computador recibe el enlace de un solo uso');
ok((await one('anon', `select public.nexo_qr_poll($1, $2) r`, [qr.id, qr.secret])).r.estado === 'vencido', 'el enlace sale una sola vez');
ok(!(await as('srv', () => q(`select public.nexo_qr_set($1, $2, 'otro') r`, [qr.id, OTRO]))).rows[0].r, 'un QR usado no se puede volver a aprobar');

// Invitación de un admin que luego sacan
const ADM = U('6'); await q(`insert into auth.users values ('${ADM}', 'adm@x.co')`);
const tokA = (await one(DUE, `select public.nexo_invite_create($1, 'admin', 'Adm') r`, [shop.id])).r;
await as(ADM, () => q(`select public.nexo_invite_accept($1)`, [tokA]));
const tokX = (await one(ADM, `select public.nexo_invite_create($1, 'agente', 'X') r`, [shop.id])).r;
ok(!!tokX, 'un admin puede invitar asesores');
await as(DUE, () => q(`select public.nexo_member_remove($1, $2)`, [shop.id, ADM]));
ok(!!(await as(OTRO, () => err(() => q(`select public.nexo_invite_accept($1)`, [tokX])))), 'si sacan al admin, sus invitaciones dejan de valer');

// Niveles del equipo: lector, asesor, supervisor, admin
const LEC = U('7'), SUP = U('8'), AD2 = U('9');
await q(`insert into auth.users values ('${LEC}', 'lec@x.co'), ('${SUP}', 'sup@x.co'), ('${AD2}', 'ad2@x.co')`);
const join = async (who, role, by = DUE) => { const t = (await one(by, `select public.nexo_invite_create($1, $2, 'x') r`, [shop.id, role])).r; await as(who, () => q(`select public.nexo_invite_accept($1)`, [t])); };
await join(LEC, 'lector'); await join(SUP, 'supervisor'); await join(AD2, 'admin');
ok((await as(LEC, () => q('select id from public.chat_threads where id = $1', [st.thread]))).rows.length === 1, 'el lector ve los chats');
ok(!!(await as(LEC, () => err(() => q(`insert into public.chat_messages (shop_id, thread_id, dir, body) values ($1, $2, 'out', 'x')`, [shop.id, st.thread])))), 'el lector NO puede escribir en un chat');
await as(LEC, () => q(`update public.chat_threads set status = 'cerrado' where id = $1`, [st.thread]));
ok((await q('select status from public.chat_threads where id = $1', [st.thread])).rows[0].status !== 'cerrado', 'el lector NO puede cambiar el estado del chat');
ok(!!(await as(LEC, () => err(() => q(`insert into public.chat_tasks (shop_id, title) values ($1, 'x')`, [shop.id])))), 'el lector NO crea tareas');
ok(/asignar/i.test(await as(DUE, () => err(() => q(`update public.chat_threads set assignee = $1 where id = $2`, [LEC, st.thread])))), 'no se le puede asignar un chat a un lector');
const tSup = (await one(SUP, `insert into public.chat_tasks (shop_id, title) values ($1, 'del supervisor') returning id`, [shop.id])).id;
const tAge = (await one(AGE, `insert into public.chat_tasks (shop_id, title) values ($1, 'de Ana') returning id`, [shop.id])).id;
await as(AGE, () => q('delete from public.chat_tasks where id = $1', [tSup]));
ok((await q('select 1 from public.chat_tasks where id = $1', [tSup])).rows.length === 1, 'el asesor NO borra tareas de otros');
await as(AGE, () => q('delete from public.chat_tasks where id = $1', [tAge]));
ok(!(await q('select 1 from public.chat_tasks where id = $1', [tAge])).rows.length, 'el asesor sí borra sus propias tareas');
await as(SUP, () => q('delete from public.chat_tasks where id = $1', [tSup]));
ok(!(await q('select 1 from public.chat_tasks where id = $1', [tSup])).rows.length, 'el supervisor borra cualquier tarea');
ok(!!(await as(AGE, () => err(() => q(`insert into public.chat_quick (shop_id, shortcut, body) values ($1, 'hola', 'x')`, [shop.id])))), 'el asesor NO crea respuestas rápidas');
const qr1 = (await one(SUP, `insert into public.chat_quick (shop_id, shortcut, body) values ($1, 'nivelsup', 'Enviamos gratis') returning id`, [shop.id])).id;
ok((await as(AGE, () => q('select 1 from public.chat_quick where id = $1', [qr1]))).rows.length === 1, 'el asesor sí usa las respuestas rápidas');
await as(AGE, () => q('delete from public.chat_quick where id = $1', [qr1]));
ok((await q('select 1 from public.chat_quick where id = $1', [qr1])).rows.length === 1, 'el asesor NO borra respuestas rápidas');
ok(!!(await as(SUP, () => err(() => q(`select public.nexo_invite_create($1, 'agente', 'x')`, [shop.id])))), 'el supervisor no invita');
ok(/administradores/.test(await as(AD2, () => err(() => q(`select public.nexo_invite_create($1, 'admin', 'x')`, [shop.id])))), 'un admin no crea otros admin');
await as(AD2, () => q(`select public.nexo_member_role($1, $2, 'supervisor')`, [shop.id, LEC]));
ok((await q('select role from public.shop_members where user_id = $1', [LEC])).rows[0].role === 'supervisor', 'un admin sube a un lector a supervisor');
ok(!!(await as(AD2, () => err(() => q(`select public.nexo_member_role($1, $2, 'admin')`, [shop.id, SUP])))), 'un admin no nombra admins');
ok(!!(await as(SUP, () => err(() => q(`select public.nexo_member_role($1, $2, 'lector')`, [shop.id, AGE])))), 'un supervisor no cambia niveles');
ok(!!(await as(AD2, () => err(() => q(`select public.nexo_member_role($1, $2, 'admin')`, [shop.id, AD2])))), 'nadie se sube el nivel a sí mismo');
const tokAd2 = (await one(AD2, `select public.nexo_invite_create($1, 'agente', 'y') r`, [shop.id])).r;
await as(DUE, () => q(`select public.nexo_member_role($1, $2, 'lector')`, [shop.id, AD2]));
ok(!!(await as(OTRO, () => err(() => q(`select public.nexo_invite_accept($1)`, [tokAd2])))) && !(await q(`select 1 from public.shop_invites where created_by = $1 and used_at is null`, [AD2])).rows.length, 'al bajar a un admin, sus invitaciones abiertas se borran');
ok((await q('select role from public.shop_members where user_id = $1', [AD2])).rows[0].role === 'lector', 'el dueño baja a un admin a lector');
ok(!!(await as(AD2, () => err(() => q(`delete from public.chat_messages where thread_id = $1`, [st.thread])))) || (await q('select count(*)::int n from public.chat_messages where thread_id = $1', [st.thread])).rows[0].n > 0, 'nadie del equipo borra mensajes');

// Salir del equipo
ok(/permiso/i.test(await as(OTRO, () => err(() => q(`select public.nexo_member_remove($1, $2)`, [shop.id, AGE])))), 'alguien de afuera no puede sacar a nadie del equipo');
await as(DUE, () => q(`select public.nexo_member_remove($1, $2)`, [shop.id, AGE]));
ok(!(await as(AGE, () => q('select * from public.chat_threads'))).rows.length, 'al quitar a Ana del equipo deja de ver los chats');
ok((await one(DUE, `select count(*)::int n from public.chat_threads where assignee = $1`, [AGE])).n === 0, 'sus chats asignados quedan sin asignar');

console.log(fails ? `\n${fails} FALLARON` : '\nNEXO V2 OK');
process.exit(fails ? 1 : 0);
