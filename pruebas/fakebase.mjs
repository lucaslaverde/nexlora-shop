// Mini "Supabase" local para pruebas: GoTrue (auth) + PostgREST sobre PGlite con el esquema real.
// Solo implementa lo que usa Nexlora Shop. Uso: node fakebase.mjs <ruta-proyecto> [puerto]
import { PGlite } from '@electric-sql/pglite';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const ROOT = process.argv[2]; const PORT = +(process.argv[3] || 54321);
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; create table auth.users (id uuid primary key, email text unique, password text, email_confirmed_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);
await db.exec(readFileSync(ROOT + '/supabase/schema.sql', 'utf8'));

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub, email, amr = 'password') => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, email, role: 'authenticated', aud: 'authenticated', amr: [{ method: amr, timestamp: Math.floor(Date.now() / 1000) }], exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000) })}.firma`;
// Token como el que trae el enlace de recuperación (para las pruebas): GET /prueba/token-recuperacion?email=
globalThis.tokenRecuperacion = (id, email) => jwt(id, email, 'recovery');
const claims = auth => { try { const p = JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()); return p.sub ? p : null; } catch { return null; } };
const session = u => ({ access_token: jwt(u.id, u.email), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + u.id, user: userObj(u) });
const userObj = u => ({ recovery_sent_at: globalThis.recuperar?.[u.email] || null, id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], created_at: new Date().toISOString() });

let queue = Promise.resolve();
const serial = fn => (queue = queue.then(fn, fn));
const sq = (q, a) => serial(() => db.query(q, a));
async function asRole(sub, fn) {
  return serial(async () => {
    await db.exec(`begin; select set_config('request.jwt.claim.sub', '${sub || ''}', true); set local role ${sub ? 'authenticated' : 'anon'};`);
    try { const r = await fn(); await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; }
  });
}
const PK = { shops: ['id'], shop_admin: ['shop_id'], shop_public: ['shop_id'], inventory: ['shop_id', 'product_id', 'variant_id'], codes: ['shop_id', 'code'], records: ['shop_id', 'kind', 'id'],
  chat_threads: ['id'], chat_messages: ['id'], chat_tasks: ['id'], chat_quick: ['id'], nexo_profiles: ['user_id'], nexo_push: ['id'], shop_members: ['shop_id', 'user_id'],
  biz_contacts: ['id'], biz_contact_threads: ['thread_id'], biz_deals: ['id'], biz_notes: ['id'], biz_posts: ['id'], biz_settings: ['shop_id'] };
const JSONB = new Set(['contact', 'meta', 'media', 'claimed', 'stages', 'goals', 'social', 'results']);
const JSONCOLS = new Set(['data']);
const col = c => { const m = c.match(/^(\w+)->>(\w+)$/); return m ? `${m[1]}->>'${m[2]}'` : `"${c.replace(/"/g, '')}"`; };
function where(params, args) {
  const conds = [];
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    const [op, ...rest] = v.split('.'); const val = rest.join('.');
    if (op === 'eq') { args.push(val); conds.push(`${col(k)} = $${args.length}`); }
    else if (['lt', 'gt', 'lte', 'gte', 'neq'].includes(op)) { args.push(val); conds.push(`${col(k)} ${{ lt: '<', gt: '>', lte: '<=', gte: '>=', neq: '<>' }[op]} $${args.length}`); }
    else if (op === 'in') { const list = val.replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); args.push(list); conds.push(`${col(k)}::text = any($${args.length})`); }
    else if (op === 'is' && ['null', 'true', 'false'].includes(val)) conds.push(`${col(k)} is ${val}`);
    else throw new Error('filtro no soportado ' + k + '=' + v);
  }
  return conds.length ? ' where ' + conds.join(' and ') : '';
}
const sel = s => (!s || s === '*' ? '*' : s.split(',').map(x => `"${x.trim()}"`).join(', '));
const orderBy = o => (o ? ' order by ' + o.split(',').map(x => { const [c, d] = x.split('.'); return `"${c}" ${d === 'desc' ? 'desc' : 'asc'}`; }).join(', ') : '');

async function rest(method, table, params, body, sub, headers) {
  if (!PK[table]) throw Object.assign(new Error('tabla desconocida'), { status: 404 });
  const args = []; const prefer = headers['prefer'] || '';
  const returning = /return=representation/.test(prefer) ? ' returning ' + sel(params.get('select')) : '';
  return asRole(sub, async () => {
    if (method === 'GET') {
      let q = `select ${sel(params.get('select'))} from public.${table}` + where(params, args) + orderBy(params.get('order'));
      if (params.get('limit')) q += ` limit ${+params.get('limit')}`; if (params.get('offset')) q += ` offset ${+params.get('offset')}`;
      return (await db.query(q, args)).rows;
    }
    if (method === 'PATCH') {
      const sets = Object.keys(body).map(k => { args.push(JSONCOLS.has(k) || JSONB.has(k) || (body[k] !== null && typeof body[k] === 'object' && !Array.isArray(body[k])) ? JSON.stringify(body[k]) : body[k]); return `"${k}" = $${args.length}`; });
      return (await db.query(`update public.${table} set ${sets.join(', ')}` + where(params, args) + returning, args)).rows;
    }
    if (method === 'DELETE') return (await db.query(`delete from public.${table}` + where(params, args) + returning, args)).rows;
    if (method === 'POST') {
      const rows = Array.isArray(body) ? body : [body]; const out = [];
      for (const r of rows) {
        const a = []; const cols = Object.keys(r);
        const vals = cols.map(k => { a.push(JSONCOLS.has(k) || JSONB.has(k) || (r[k] !== null && typeof r[k] === 'object' && !Array.isArray(r[k])) ? JSON.stringify(r[k]) : r[k]); return `$${a.length}`; });
        let q = `insert into public.${table} (${cols.map(c => `"${c}"`).join(', ')}) values (${vals.join(', ')})`;
        if (/merge-duplicates/.test(prefer)) q += ` on conflict (${PK[table].join(', ')}) do update set ${cols.map(c => `"${c}" = excluded."${c}"`).join(', ')}`;
        out.push(...(await db.query(q + returning, a)).rows);
      }
      return out;
    }
  });
}

async function rpcCall(fn, body, sub) {
  const { rows: defs } = await sq(`select p.proargnames from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn]);
  if (!defs.length) throw Object.assign(new Error(`Could not find the function public.${fn} in the schema cache`), { status: 404 });
  const names = defs[0].proargnames || [];
  const args = names.map(n => { const v = body[n]; return v !== null && typeof v === 'object' ? JSON.stringify(v) : v ?? null; });
  return asRole(sub, async () => (await db.query(`select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, args)).rows[0].r);
}

const send = (res, status, data, extra = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range', ...extra });
  res.end(data === undefined ? '' : JSON.stringify(data));
};
export const stats = { rpc: {}, rest: 0 };
createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204);
  const url = new URL(req.url, 'http://x'); let raw = ''; for await (const ch of req) raw += ch;
  const body = raw ? JSON.parse(raw) : {};
  const sub = claims((req.headers.authorization || '').replace(/^Bearer /, ''))?.sub || null;
  try {
    // ---- auth ----
    if (url.pathname === '/auth/v1/signup') {
      const { rows } = await sq('select * from auth.users where email = $1', [body.email]);
      if (rows.length) return send(res, 422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
      const u = { id: randomUUID(), email: body.email }; await sq('insert into auth.users values ($1,$2,$3)', [u.id, u.email, body.password]);
      return send(res, 200, session(u));
    }
    if (url.pathname === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'refresh_token') { const id = String(body.refresh_token).slice(2); const { rows } = await sq('select * from auth.users where id::text = $1', [id]); return rows[0] ? send(res, 200, session(rows[0])) : send(res, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' }); }
      const { rows } = await sq('select * from auth.users where email = $1 and password = $2', [body.email, body.password]);
      if (!rows[0]) return send(res, 400, { error: 'invalid_grant', error_code: 'invalid_credentials', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
      return send(res, 200, session(rows[0]));
    }
    if (url.pathname === '/prueba/token-recuperacion') { const { rows } = await sq('select * from auth.users where email = $1', [url.searchParams.get('email')]); return rows[0] ? send(res, 200, { access_token: globalThis.tokenRecuperacion(rows[0].id, rows[0].email), refresh_token: 'r-' + rows[0].id }) : send(res, 404, {}); }
    if (url.pathname === '/auth/v1/recover') { (globalThis.recuperar ||= {})[String(body.email || '').toLowerCase()] = new Date().toISOString(); return send(res, 200, {}); }
    if (url.pathname === '/auth/v1/user' && req.method === 'PUT') {
      if (!sub) return send(res, 401, { msg: 'invalid' });
      if (body.password) await sq('update auth.users set password = $2 where id::text = $1', [sub, body.password]);
      const { rows } = await sq('select * from auth.users where id::text = $1', [sub]); return send(res, 200, userObj(rows[0]));
    }
    if (url.pathname === '/auth/v1/user') { const { rows } = await sq('select * from auth.users where id::text = $1', [sub || '']); return rows[0] ? send(res, 200, userObj(rows[0])) : send(res, 401, { msg: 'invalid' }); }
    if (url.pathname === '/auth/v1/logout') return send(res, 204);
    // Enlace de un solo uso (QR de Nexo): token_hash = 'tok-<id del usuario>'
    if (url.pathname === '/auth/v1/verify') {
      const id = String(body.token_hash || '').replace(/^tok-/, ''); const { rows } = await sq('select * from auth.users where id::text = $1', [id]);
      return rows[0] ? send(res, 200, session(rows[0])) : send(res, 403, { msg: 'Token has expired or is invalid' });
    }
    // Función «nexo» mínima: enviar (chat web) y aprobar QR. La lógica real se prueba en nexoedge2.mjs.
    if (url.pathname === '/functions/v1/nexo') {
      if (req.method === 'GET') return send(res, 200, { ok: true, push: null });
      if (!sub) return send(res, 401, { ok: false, error: 'Inicia sesión.' });
      if (body.action === 'qr-approve') { const r = await serial(() => db.query(`select public.nexo_qr_set($1, $2, $3) r`, [body.id, sub, 'tok-' + sub])); return r.rows[0].r ? send(res, 200, { ok: true }) : send(res, 410, { ok: false, error: 'El código venció.' }); }
      if (body.action === 'send') {
        const slug = url.searchParams.get('tienda');
        const r = await serial(() => db.query(`select s.id, public.nexo_srv_role(s.id, $2) role from public.shops s where slug = $1`, [slug, sub]));
        if (!r.rows[0]?.role) return send(res, 403, { ok: false, error: 'Sin permiso sobre esta tienda.' });
        const m = await serial(() => db.query(`select public.nexo_srv_out($1, $2, 'out', $3, '', 'ok', $4, $5, $6) r`, [r.rows[0].id, body.thread, body.text, JSON.stringify({ by: body.by || 'Yo' }), sub, body.replyTo || null]));
        return send(res, 200, { ok: true, message: m.rows[0].r, thread: body.thread });
      }
      if (body.action === 'ping') return send(res, 200, { ok: true });
      return send(res, 400, { ok: false, error: 'acción' });
    }
    // ---- rpc ----
    const m = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (m) { stats.rpc[m[1]] = (stats.rpc[m[1]] || 0) + 1; return send(res, 200, await rpcCall(m[1], body, sub)); }
    // ---- tablas ----
    const t = url.pathname.match(/^\/rest\/v1\/(\w+)$/);
    if (t) {
      stats.rest++;
      const rows = await rest(req.method, t[1], url.searchParams, body, sub, req.headers);
      if (/vnd\.pgrst\.object/.test(req.headers.accept || '')) return rows.length === 1 ? send(res, 200, rows[0]) : send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
      return send(res, req.method === 'POST' && !/representation/.test(req.headers.prefer || '') ? 201 : 200, rows, { 'content-range': `0-${Math.max(0, rows.length - 1)}/*` });
    }
    send(res, 404, { message: 'no existe' });
  } catch (e) {
    send(res, e.status || 400, { code: e.code || 'P0001', message: e.message, details: null, hint: null });
  }
}).listen(PORT, () => console.log('fakebase en http://localhost:' + PORT));

// Para la prueba: consultas directas como superusuario.
createServer(async (req, res) => {
  let raw = ''; for await (const ch of req) raw += ch;
  try { const r = await serial(() => db.query(raw)); send(res, 200, r.rows); } catch (e) { send(res, 400, { message: e.message }); }
}).listen(PORT + 1);
