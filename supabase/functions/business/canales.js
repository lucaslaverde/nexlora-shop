// Comprueba de verdad cada canal contra Meta y Twilio (solo lecturas oficiales) y explica en español qué falta.
// Cada punto: { k, s: 'ok' | 'mal' | 'aviso' | 'duda', t: qué se revisó, fix: qué hacer, act: arreglo de un clic, use: valor sugerido }.
// «duda» = no se pudo saber (sin conexión, Meta caído): nunca se muestra como conectado.
const GRAPH = 'https://graph.facebook.com';
const P = (k, s, t, fix = '', extra = {}) => ({ k, s, t, ...(fix ? { fix } : {}), ...extra });
export const stateOf = list => (list.some(x => x.s === 'mal') ? 'mal' : list.some(x => x.s === 'duda') ? 'duda' : 'ok');

async function ask(url, init = {}) {
  let r; try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) }); } catch { return { net: true }; }
  const d = await r.json().catch(() => null);
  if (r.status >= 500 || d === null) return { net: true };
  return r.ok && !d.error ? { d } : { e: d.error || d, status: r.status };
}
const graph = (c, path, token, init = {}) => ask(`${GRAPH}/${c.version}/${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });

// Traduce el error de Meta a qué hacer. `id` = cómo se llama el dato que se estaba buscando.
function metaFail(k, t, r, id) {
  const c = Number(r.e?.code);
  if (r.net || [1, 2, 4, 17, 32, 613, 80007].includes(c)) return P(k, 'duda', t, 'Meta no respondió en este momento. Espera unos minutos y vuelve a comprobar.');
  if (c === 190) return P(k, 'mal', t, 'El token venció o quedó mal copiado. Genera uno nuevo con el usuario del sistema y pégalo otra vez, completo y sin espacios.');
  if (c === 3 || c === 10 || (c >= 200 && c < 300)) return P(k, 'mal', t, `El token no tiene permiso sobre ${id}. En el usuario del sistema toca «Asignar activos», elige tu app y ${id}, y genera el token de nuevo.`);
  if (c === 100) return P(k, 'mal', t, `Meta no encuentra ${id} con ese identificador. Revisa que copiaste el identificador (no el número de teléfono ni el nombre) y que se lo asignaste al usuario del sistema.`);
  return P(k, 'mal', t, `Meta respondió: ${String(r.e?.error_user_msg || r.e?.message || 'error ' + r.status).slice(0, 200)}`);
}

// Datos del token y de la app: permisos, vencimiento y si la clave secreta es la de esa misma app.
async function tokenInfo(c, token) {
  const app = await graph(c, 'app?fields=id,name', token);
  if (!app.d?.id) return { bad: app };
  if (!c.appSecret) return { appId: app.d.id, items: [P('secreto', 'mal', 'Clave secreta de la app', 'Falta pegarla. Sin ella no entra ningún mensaje: es la prueba de que vienen de Meta. Está en tu app → Configuración de la app → Básica.')] };
  const appToken = `${app.d.id}|${c.appSecret}`;
  const dbg = await graph(c, 'debug_token?' + new URLSearchParams({ input_token: token }), appToken);
  if (dbg.net) return { appId: app.d.id, items: [metaFail('secreto', 'Clave secreta de la app', dbg, 'tu app')] };
  if (!dbg.d?.data) return { appId: app.d.id, items: [P('secreto', 'mal', 'Clave secreta de la app', `No es la de la app «${app.d.name || app.d.id}», que es la que creó el token. Cópiala de esa app → Configuración de la app → Básica → Mostrar.`)] };
  const info = dbg.d.data; const items = [P('secreto', 'ok', 'Clave secreta de la app')];
  const exp = Number(info.expires_at) || 0; const days = Math.floor((exp * 1000 - Date.now()) / 864e5);
  if (exp) items.push(P('vence', 'aviso', days < 1 ? 'El token vence en menos de un día' : `El token vence en ${days} ${days === 1 ? 'día' : 'días'}`, 'Cuando venza, el canal se desconecta. Genera uno con el usuario del sistema y elige «Nunca» si Meta te da la opción.'));
  return { appId: app.d.id, appToken, scopes: Array.isArray(info.scopes) ? info.scopes : null, granular: info.granular_scopes || [], items };
}
function scopesItem(info, need, k, t) {
  if (!info.scopes) return [];
  const miss = need.filter(x => !info.scopes.includes(x));
  return [miss.length ? P(k, 'mal', t, `Al token le faltan estos permisos: ${miss.join(', ')}. Genera uno nuevo marcándolos y pégalo otra vez.`) : P(k, 'ok', t)];
}
// ¿Meta sabe a dónde mandar los mensajes? (webhook de la app: URL de Nexo, activo y con «messages»)
async function hookItem(c, info, object, name) {
  if (!info.appToken) return [];
  const t = `Aviso de mensajes nuevos (webhook de ${name})`;
  const r = await graph(c, `${info.appId}/subscriptions`, info.appToken);
  if (!r.d) return [metaFail('webhook', t, r, 'tu app')];
  const s = (r.d.data || []).find(x => x.object === object);
  if (!s) return [P('webhook', 'mal', t, `Falta configurarlo. En tu app de Meta abre la configuración de webhooks de ${name}, pega la URL y el token de verificación de aquí y toca «Verificar y guardar».`)];
  if (s.callback_url !== c.hook) return [P('webhook', 'mal', t, 'Los mensajes van a otra dirección. Cambia la URL del webhook en Meta por la que ves aquí.')];
  if (s.active === false || !(s.fields || []).some(f => (f?.name || f) === 'messages')) return [P('webhook', 'mal', t, 'La URL está bien, pero falta suscribirse: en la lista de campos del webhook activa «messages».')];
  return [P('webhook', 'ok', t)];
}

const PHONE_BAD = ['PENDING', 'DISCONNECTED', 'BANNED', 'RESTRICTED', 'DELETED', 'MIGRATED', 'UNVERIFIED', 'OFFLINE'];
export async function checkWhatsapp(c) {
  if (!c.waToken || !c.phoneId) return [P('datos', 'mal', 'Datos de WhatsApp', !c.waToken && !c.phoneId ? 'Faltan el identificador del número y el token.' : !c.waToken ? 'Falta pegar el token y tocar «Guardar».' : 'Falta el identificador del número de teléfono.')];
  const n = await graph(c, `${c.phoneId}?fields=display_phone_number,verified_name,status`, c.waToken);
  if (!n.d) return [metaFail('numero', 'Número de WhatsApp', n, 'el número de WhatsApp')];
  const out = [];
  if (!n.d.display_phone_number) return [P('numero', 'mal', 'Número de WhatsApp', 'Ese identificador no es de un número de WhatsApp. En «Configuración de la API» copia el que dice «Identificador del número de teléfono», no el de la cuenta.')];
  const label = `Número ${n.d.display_phone_number}${n.d.verified_name ? ` (${n.d.verified_name})` : ''}`;
  out.push(PHONE_BAD.includes(n.d.status) ? P('numero', 'mal', label, `Meta lo tiene como «${n.d.status}»: todavía no puede enviar ni recibir. Termina de registrarlo en WhatsApp Manager → Números de teléfono.`) : P('numero', 'ok', label));
  const info = await tokenInfo(c, c.waToken);
  if (info.bad) return [...out, metaFail('token', 'Token de WhatsApp', info.bad, 'tu app')];
  out.push(...scopesItem(info, ['whatsapp_business_messaging', 'whatsapp_business_management'], 'permisos', 'Permisos del token'), ...info.items, ...await hookItem(c, info, 'whatsapp_business_account', 'WhatsApp'));
  // La cuenta de WhatsApp también debe estar unida a la app; si no, Meta no avisa aunque el webhook esté bien.
  const ids = info.granular?.find(g => g.scope === 'whatsapp_business_management')?.target_ids || [];
  const waba = c.wabaId || (ids.length === 1 ? String(ids[0]) : '');
  const t = 'Cuenta de WhatsApp unida a tu app';
  if (!waba) out.push(P('cuenta', 'mal', t, 'Pega el identificador de la cuenta de WhatsApp Business: sin él no sabemos si te entran los mensajes. Está en la misma pantalla que el del número.'));
  else {
    const s = await graph(c, `${waba}/subscribed_apps`, c.waToken);
    out.push(!s.d ? metaFail('cuenta', t, s, 'la cuenta de WhatsApp Business') : (s.d.data || []).some(a => String(a.whatsapp_business_api_data?.id) === String(info.appId)) ? P('cuenta', 'ok', t)
      : P('cuenta', 'mal', t, 'Falta este último paso para que entren los mensajes. Toca «Arreglar» y lo hacemos por ti.', { act: 'unir-whatsapp', waba }));
  }
  return out;
}

const PAGE_MSG = ['pages_messaging', 'pages_manage_metadata']; const PAGE_PUB = ['pages_manage_posts', 'pages_read_engagement'];
const IG_MSG = ['instagram_basic', 'instagram_manage_messages']; const IG_PUB = ['instagram_content_publish', 'pages_read_engagement'];
// El token tiene que ser el de la página. Si pegaron el del usuario del sistema, Meta entrega el de la página y se devuelve en `swap`.
async function pageToken(c) {
  const t = 'Página de Facebook';
  if (!c.pageToken || !c.pageId) return { item: P('pagina', 'mal', t, !c.pageToken && !c.pageId ? 'Faltan el identificador de la página y el token.' : !c.pageToken ? 'Falta pegar el token y tocar «Guardar».' : 'Falta el identificador de la página de Facebook (también lo necesita Instagram).') };
  const p = await graph(c, `${c.pageId}?fields=id,name`, c.pageToken);
  if (!p.d) return { item: metaFail('pagina', t, p, 'la página') };
  const me = await graph(c, 'me?fields=id', c.pageToken);
  if (!me.d) return { item: metaFail('pagina', t, me, 'la página') };
  const name = `Página «${p.d.name || c.pageId}»`;
  if (String(me.d.id) === String(c.pageId)) return { token: c.pageToken, item: P('pagina', 'ok', name) };
  const a = await graph(c, `${c.pageId}?fields=access_token`, c.pageToken);
  if (a.net) return { item: metaFail('pagina', t, a, 'la página') };
  if (!a.d?.access_token) return { item: P('pagina', 'mal', name, 'El token es de una persona o de un usuario del sistema sin acceso a la página. En «Asignar activos» dale la página con control total y genera el token de nuevo.') };
  return { token: a.d.access_token, swap: a.d.access_token, item: P('pagina', 'ok', name) };
}
export async function checkFacebook(c) {
  const p = await pageToken(c); if (!p.token) return { items: [p.item] };
  const info = await tokenInfo(c, p.token); const out = [p.item];
  if (info.bad) return { items: [...out, metaFail('token', 'Token de la página', info.bad, 'tu app')], swap: p.swap };
  out.push(...scopesItem(info, PAGE_MSG, 'permisos-mensajes', 'Permiso para responder mensajes'), ...scopesItem(info, PAGE_PUB, 'permisos-publicar', 'Permiso para publicar'), ...info.items, ...await hookItem(c, info, 'page', 'Messenger'));
  const t = 'Página unida a tu app'; const s = await graph(c, `${c.pageId}/subscribed_apps`, p.token);
  const mine = (s.d?.data || []).find(a => String(a.id) === String(info.appId));
  out.push(!s.d ? metaFail('cuenta', t, s, 'la página') : mine?.subscribed_fields?.includes('messages') ? P('cuenta', 'ok', t)
    : P('cuenta', 'mal', t, 'Falta este último paso para que entren los mensajes. Toca «Arreglar» y lo hacemos por ti.', { act: 'unir-pagina' }));
  return { items: out, swap: p.swap };
}
async function igAccount(c, token) {
  const t = 'Cuenta de Instagram';
  const r = await graph(c, `${c.pageId}?fields=instagram_business_account{id,username}`, token);
  if (!r.d) return metaFail('instagram', t, r, 'la página');
  const ig = r.d.instagram_business_account;
  if (!ig?.id) return P('instagram', 'mal', t, 'Tu página no tiene un Instagram profesional unido. En Instagram: Configuración → Tipo de cuenta → Cambiar a profesional; luego únelo a la página en Meta Business Suite → Configuración.');
  const who = '@' + (ig.username || ig.id);
  if (!c.igId) return P('instagram', 'mal', t, `Encontramos ${who} unido a tu página. Toca «Usar esta cuenta».`, { use: { igId: String(ig.id) } });
  if (String(ig.id) !== String(c.igId)) return P('instagram', 'mal', t, `El identificador no es el de ${who}, que es la cuenta unida a tu página. Toca «Usar esta cuenta».`, { use: { igId: String(ig.id) } });
  return P('instagram', 'ok', `Instagram ${who}`);
}
export async function checkInstagram(c) {
  const p = await pageToken(c); if (!p.token) return { items: [p.item] };
  const out = [p.item, await igAccount(c, p.token)];
  const info = await tokenInfo(c, p.token);
  if (info.bad) return { items: [...out, metaFail('token', 'Token de la página', info.bad, 'tu app')], swap: p.swap };
  out.push(...scopesItem(info, IG_MSG, 'permisos-mensajes', 'Permiso para responder mensajes'), ...scopesItem(info, IG_PUB, 'permisos-publicar', 'Permiso para publicar'), ...info.items, ...await hookItem(c, info, 'instagram', 'Instagram'));
  return { items: out, swap: p.swap };
}

// Para el calendario: ¿se puede publicar ya? true / false / null (no se pudo saber), con el motivo.
export async function publishReady(c) {
  const none = { ok: false, why: '' };
  if (!c.pageToken || !(c.pageId || c.igId)) return { facebook: none, instagram: none };
  const res = i => ({ ok: i.s === 'ok' ? true : i.s === 'duda' ? null : false, why: i.s === 'ok' ? '' : i.fix || i.t });
  const p = await pageToken(c);
  // Al publicar se usa el token guardado: si aún es el del usuario del sistema, falta tocar «Comprobar» en Canales.
  const item = p.swap ? P('pagina', 'mal', 'Página', 'Falta un paso: en Configuración → Canales toca «Comprobar conexión».') : p.item;
  if (item.s !== 'ok') return { facebook: c.pageId ? res(item) : none, instagram: c.igId ? res(item) : none };
  const info = c.appSecret ? await tokenInfo(c, p.token) : {};
  const perm = need => scopesItem(info, need, 'permisos', 'Permisos').find(x => x.s === 'mal');
  const ig = c.igId ? await igAccount(c, p.token) : null;
  return { facebook: res(perm(PAGE_PUB) || item), instagram: ig ? res(ig.s !== 'ok' ? ig : perm([...IG_PUB, 'instagram_basic']) || ig) : none };
}

export async function checkSms(c) {
  const T = 'Cuenta de Twilio';
  if (!c.smsSid || !c.smsToken) return [P('cuenta', 'mal', T, !c.smsSid && !c.smsToken ? 'Faltan el Account SID y el Auth Token.' : !c.smsToken ? 'Falta pegar el Auth Token y tocar «Guardar».' : 'Falta el Account SID.')];
  if (!/^AC[0-9a-fA-F]{32}$/.test(c.smsSid)) return [P('cuenta', 'mal', T, 'El Account SID empieza por «AC» y tiene 34 caracteres. Cópialo de la página de inicio de Twilio (Account Info); el que empieza por «SK» es otra clave.')];
  const base = `https://api.twilio.com/2010-04-01/Accounts/${c.smsSid}`; const h = { headers: { Authorization: 'Basic ' + btoa(`${c.smsSid}:${c.smsToken}`) } };
  const wait = k => P(k, 'duda', k === 'cuenta' ? T : 'Número de Twilio', 'Twilio no respondió en este momento. Espera unos minutos y vuelve a comprobar.');
  const a = await ask(`${base}.json`, h);
  if (a.net || a.status === 429) return [wait('cuenta')];
  if (!a.d) return [P('cuenta', 'mal', T, a.status === 401 || a.status === 404 || a.e?.code === 20003 ? 'Twilio no reconoce esos datos. Copia de nuevo el Account SID y el Auth Token de la misma cuenta (no los de prueba, «Test credentials»).' : `Twilio respondió: ${String(a.e?.message || a.status).slice(0, 200)}`)];
  if (a.d.status && a.d.status !== 'active') return [P('cuenta', 'mal', T, 'La cuenta está suspendida o cerrada. Entra a twilio.com para ver el motivo (casi siempre es saldo).')];
  const out = [P('cuenta', 'ok', T)];
  if (a.d.type === 'Trial') out.push(P('prueba', 'aviso', 'Tu cuenta de Twilio es de prueba', 'Solo puede escribirles a los números que verifiques en Twilio y agrega un texto de prueba. Para atender clientes, pásala a cuenta paga en twilio.com.'));
  if (!c.smsFrom) return [...out, P('numero', 'mal', 'Número de Twilio', 'Falta el número. Elige uno tuyo o busca uno abajo, en «Conseguir número».')];
  const l = await ask(`${base}/IncomingPhoneNumbers.json?` + new URLSearchParams({ PhoneNumber: c.smsFrom }), h);
  if (!l.d) return [...out, l.net || l.status === 429 ? wait('numero') : P('numero', 'mal', 'Número de Twilio', `Twilio respondió: ${String(l.e?.message || l.status).slice(0, 200)}`)];
  const n = (l.d.incoming_phone_numbers || []).find(x => x.phone_number === c.smsFrom);
  if (!n) return [...out, P('numero', 'mal', `Número ${c.smsFrom}`, 'Ese número no está en tu cuenta de Twilio. Escríbelo con + y el código del país (por ejemplo +13055550101) o elige uno de tu lista, abajo.')];
  if (!(n.capabilities?.sms ?? n.capabilities?.SMS)) return [...out, P('numero', 'mal', `Número ${c.smsFrom}`, 'Ese número no puede enviar SMS. Elige otro que diga «SMS».')];
  out.push(P('numero', 'ok', `Número ${c.smsFrom}`));
  out.push(n.sms_url === c.hook + '&canal=sms' ? P('webhook', 'ok', 'Los SMS que te escriban entran a Nexo') : P('webhook', 'mal', 'Los SMS que te escriban aún no entran a Nexo', 'Toca «Arreglar» y apuntamos el número a Nexo por ti.', { act: 'unir-sms', sid: n.sid }));
  return out;
}

// Arreglos de un clic. Solo unen lo del propio dueño con su propia app; no cuestan ni envían nada.
export async function joinWhatsapp(c) {
  const item = (await checkWhatsapp(c)).find(x => x.act === 'unir-whatsapp'); if (!item) return null;
  const r = await graph(c, `${item.waba}/subscribed_apps`, c.waToken, { method: 'POST' });
  return r.d ? null : metaFail('cuenta', 'Unir', r, 'la cuenta de WhatsApp Business').fix;
}
export async function joinPage(c) {
  const p = await pageToken(c); if (!p.token) return p.item.fix;
  const app = await graph(c, 'app?fields=id', p.token); const s = await graph(c, `${c.pageId}/subscribed_apps`, p.token);
  if (!app.d || !s.d) return metaFail('cuenta', 'Unir', app.d ? s : app, 'la página').fix;
  const had = (s.d.data || []).find(a => String(a.id) === String(app.d.id))?.subscribed_fields || []; // se conservan los que ya tenía
  const r = await graph(c, `${c.pageId}/subscribed_apps`, p.token, { method: 'POST', body: JSON.stringify({ subscribed_fields: [...new Set([...had, 'messages'])].join(',') }) });
  return r.d ? null : metaFail('cuenta', 'Unir', r, 'la página').fix;
}
