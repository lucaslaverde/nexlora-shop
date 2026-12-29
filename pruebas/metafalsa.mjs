// Meta y Twilio de mentira para probar la conexión de canales sin tocar cuentas reales. `m` es el escenario y se puede cambiar.
export const BUENO = () => ({ caido: false, appId: '9001', secret: 'a'.repeat(32), exp: 0,
  tokens: { 'EAAG-sistema': 'sistema', 'EAAG-pagina': 'pagina' }, scopes: ['whatsapp_business_messaging', 'whatsapp_business_management', 'pages_show_list', 'pages_messaging', 'pages_manage_metadata', 'pages_manage_posts', 'pages_read_engagement', 'instagram_basic', 'instagram_manage_messages', 'instagram_content_publish'],
  phone: { id: '111', display_phone_number: '+57 300 1112233', verified_name: 'Nexlora 3D', status: 'CONNECTED' }, waba: '222', wabaApps: ['9001'], page: { id: '333', name: 'Nexlora 3D' }, pageAccess: true, pageFields: ['messages'], ig: { id: '444', username: 'nexlora3d' },
  hook: '', subs: ['whatsapp_business_account', 'page', 'instagram'], subFields: ['messages'], posts: [],
  tw: { sid: 'AC' + 'c'.repeat(32), token: 'f'.repeat(32), type: 'Full', status: 'active', number: '+13055550101', sms: true, url: '' } });
const res = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const err = (code, message, status = 400) => res({ error: { code, message } }, status);
export function responder(m, url, init = {}) {
  const u = new URL(url); if (u.host !== 'graph.facebook.com' && u.host !== 'api.twilio.com') return null;
  if (m.caido) throw new Error('sin red');
  const post = init.method === 'POST'; if (post) m.posts.push(u.pathname + ' ' + (init.body || ''));
  if (u.host === 'api.twilio.com') {
    if (init.headers.Authorization !== 'Basic ' + btoa(`${m.tw.sid}:${m.tw.token}`)) return res({ code: 20003, message: 'Authenticate' }, 401);
    if (!u.pathname.includes('IncomingPhoneNumbers')) return res({ status: m.tw.status, type: m.tw.type });
    const q = u.searchParams.get('PhoneNumber'); const n = { sid: 'PN' + 'a'.repeat(32), phone_number: m.tw.number, sms_url: m.tw.url, capabilities: { sms: m.tw.sms } };
    return res({ incoming_phone_numbers: !q || q === m.tw.number ? [n] : [] });
  }
  const tok = (init.headers.Authorization || '').replace('Bearer ', ''); const path = u.pathname.split('/').slice(2).join('/'); const f = u.searchParams.get('fields') || '';
  if (tok.includes('|')) {
    if (tok !== `${m.appId}|${m.secret}`) return err(190, 'Error validating application');
    if (path === 'debug_token') return res({ data: { app_id: m.appId, scopes: m.scopes, expires_at: m.exp, is_valid: true } });
    if (path === `${m.appId}/subscriptions`) return res({ data: m.subs.map(object => ({ object, callback_url: m.hook, active: true, fields: m.subFields.map(name => ({ name, version: 'v26.0' })) })) });
  }
  const who = m.tokens[tok]; if (!who) return err(190, 'Invalid OAuth access token', 401);
  if (path === 'app') return res({ id: m.appId, name: 'App Nexlora' });
  if (path === 'me') return res({ id: who === 'pagina' ? m.page.id : '777' });
  if (path === m.phone.id) return res(m.phone);
  if (path === m.waba) return res({ id: m.waba });
  if (path === `${m.waba}/subscribed_apps`) { if (post) { m.wabaApps.push(m.appId); return res({ success: true }); } return res({ data: m.wabaApps.map(id => ({ whatsapp_business_api_data: { id } })) }); }
  if (path === `${m.page.id}/subscribed_apps`) { if (post) { m.pageFields = JSON.parse(init.body).subscribed_fields.split(','); return res({ success: true }); } return res({ data: m.pageFields ? [{ id: m.appId, subscribed_fields: m.pageFields }] : [] }); }
  if (path === m.page.id) return res(f === 'access_token' ? { id: m.page.id, ...(m.pageAccess ? { access_token: 'EAAG-pagina' } : {}) } : f.startsWith('instagram') ? { id: m.page.id, ...(m.ig ? { instagram_business_account: m.ig } : {}) } : m.page);
  return err(100, 'Unsupported get request');
}
