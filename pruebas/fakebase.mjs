// Mini "Supabase" local para pruebas: GoTrue (auth) + PostgREST sobre PGlite con el esquema real.
// Solo implementa lo que usa Nexlora Shop. Uso: node fakebase.mjs <ruta-proyecto> [puerto]
import { PGlite } from '@electric-sql/pglite';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const ROOT = process.argv[2]; const PORT = +(process.argv[3] || 54321);
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key, email text unique, password text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
`);
await db.exec(readFileSync(ROOT + '/supabase/schema.sql', 'utf8'));

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub, email) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000) })}.firma`;
const claims = auth => { try { const p = JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()); return p.sub ? p : null; } catch { return null; } };
const session = u => ({ access_token: jwt(u.id, u.email), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + u.id, user: userObj(u) });
const userObj = u => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], created_at: new Date().toISOString() });

let queue = Promise.resolve();
const serial = fn => (queue = queue.then(fn, fn));
// Llave de servicio de prueba (como SUPABASE_SERVICE_ROLE_KEY): las funciones del servidor la usan.
const SERVICE_KEY = process.env.FAKE_SERVICE_KEY || 'fake-service-key';
async function asRole(sub, fn, svc = false) {
  return serial(async () => {
    await db.exec(`begin; select set_config('request.jwt.claim.sub', '${svc ? '' : sub || ''}', true); set local role ${svc ? 'service_role' : sub ? 'authenticated' : 'anon'};`);
    try { const r = await fn(); await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; }
  });
}
const PK = { shops: ['id'], shop_admin: ['shop_id'], shop_public: ['shop_id'], inventory: ['shop_id', 'product_id', 'variant_id'], codes: ['shop_id', 'code'], records: ['shop_id', 'kind', 'id'] };
const JSONCOLS = new Set(['data']);
const col = c => { const m = c.match(/^(\w+)->>(\w+)$/); return m ? `${m[1]}->>'${m[2]}'` : `"${c.replace(/"/g, '')}"`; };
function where(params, args) {
  const conds = [];
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    const [op, ...rest] = v.split('.'); const val = rest.join('.');
    if (op === 'eq') { args.push(val); conds.push(`${col(k)} = $${args.length}`); }
    else if (op === 'in') { const list = val.replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')); args.push(list); conds.push(`${col(k)}::text = any($${args.length})`); }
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
      const sets = Object.keys(body).map(k => { args.push(JSONCOLS.has(k) ? JSON.stringify(body[k]) : body[k]); return `"${k}" = $${args.length}`; });
      return (await db.query(`update public.${table} set ${sets.join(', ')}` + where(params, args) + returning, args)).rows;
    }
    if (method === 'DELETE') return (await db.query(`delete from public.${table}` + where(params, args) + returning, args)).rows;
    if (method === 'POST') {
      const rows = Array.isArray(body) ? body : [body]; const out = [];
      for (const r of rows) {
        const a = []; const cols = Object.keys(r);
        const vals = cols.map(k => { a.push(JSONCOLS.has(k) ? JSON.stringify(r[k]) : r[k]); return `$${a.length}`; });
        let q = `insert into public.${table} (${cols.map(c => `"${c}"`).join(', ')}) values (${vals.join(', ')})`;
        if (/merge-duplicates/.test(prefer)) q += ` on conflict (${PK[table].join(', ')}) do update set ${cols.map(c => `"${c}" = excluded."${c}"`).join(', ')}`;
        out.push(...(await db.query(q + returning, a)).rows);
      }
      return out;
    }
  });
}

async function rpcCall(fn, body, sub, svc = false) {
  const { rows: defs } = await db.query(`select p.proargnames from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn]);
  if (!defs.length) throw Object.assign(new Error(`Could not find the function public.${fn} in the schema cache`), { status: 404 });
  const names = defs[0].proargnames || [];
  const args = names.map(n => { const v = body[n]; return v !== null && typeof v === 'object' ? JSON.stringify(v) : v ?? null; });
  return asRole(sub, async () => (await db.query(`select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, args)).rows[0].r, svc);
}

const send = (res, status, data, extra = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range', ...extra });
  res.end(data === undefined ? '' : JSON.stringify(data));
};
export const stats = { rpc: {}, rest: 0 };
createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204);
  const url = new URL(req.url, 'http://x'); let raw = ''; for await (const ch of req) raw += ch;
  let body = {}; try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
  const sub = claims((req.headers.authorization || '').replace(/^Bearer /, ''))?.sub || null;
  try {
    // ---- auth ----
    if (url.pathname === '/auth/v1/signup') {
      const { rows } = await db.query('select * from auth.users where email = $1', [body.email]);
      if (rows.length) return send(res, 422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
      const u = { id: randomUUID(), email: body.email }; await db.query('insert into auth.users values ($1,$2,$3)', [u.id, u.email, body.password]);
      return send(res, 200, session(u));
    }
    if (url.pathname === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'refresh_token') { const id = String(body.refresh_token).slice(2); const { rows } = await db.query('select * from auth.users where id::text = $1', [id]); return rows[0] ? send(res, 200, session(rows[0])) : send(res, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' }); }
      const { rows } = await db.query('select * from auth.users where email = $1 and password = $2', [body.email, body.password]);
      if (!rows[0]) return send(res, 400, { error: 'invalid_grant', error_code: 'invalid_credentials', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
      return send(res, 200, session(rows[0]));
    }
    if (url.pathname === '/auth/v1/user') { const { rows } = await db.query('select * from auth.users where id::text = $1', [sub || '']); return rows[0] ? send(res, 200, userObj(rows[0])) : send(res, 401, { msg: 'invalid' }); }
    if (url.pathname === '/auth/v1/logout') return send(res, 204);
    // ---- rpc ----
    const m = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (m) { stats.rpc[m[1]] = (stats.rpc[m[1]] || 0) + 1; return send(res, 200, await rpcCall(m[1], body, sub, req.headers.apikey === SERVICE_KEY)); }
    // ---- Edge Functions: se pasan a la función local (FN_IA=http://127.0.0.1:8000, etc.) ----
    const fnm = url.pathname.match(/^\/functions\/v1\/(\w+)$/);
    if (fnm) {
      const target = process.env['FN_' + fnm[1].toUpperCase()];
      if (!target) return send(res, 404, { message: 'función no disponible en la prueba' });
      const r = await fetch(target, { method: req.method, headers: { 'content-type': req.headers['content-type'] || 'application/json', authorization: req.headers.authorization || '' }, body: req.method === 'GET' ? undefined : raw });
      return send(res, r.status, await r.json().catch(() => ({})));
    }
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
