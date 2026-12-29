// Nexlora Business · datos. Usa la misma sesión y las mismas funciones de Nexo (src/nexo/web/data.js);
// aquí solo se suma lo nuevo: contactos únicos, embudo, notas, publicaciones y estadísticas. Todo pasa por RLS.
import { sb, errText, getConfig } from '../server/client.js';
import { session } from '../nexo/web/data.js';
export * from '../nexo/web/data.js';

const must = ({ data, error }) => { if (error) throw new Error(errText(error)); return data; };
const rpc = async (name, args) => { const c = await sb(); return must(await c.rpc(name, args)); };

// ---------- Contactos ----------
const CT = 'id, shop_id, name, phones, emails, keys, verified, claimed, tags, stage, owner, source, city, last_at, created_at';
export async function contacts(shop) {
  const c = await sb();
  return must(await c.from('biz_contacts').select(CT).eq('shop_id', shop).is('merged_into', null).order('last_at', { ascending: false }).limit(1000));
}
export async function contact(id) { const c = await sb(); return must(await c.from('biz_contacts').select(CT + ', merged_into').eq('id', id).maybeSingle()); }
export async function addContact(row) { const c = await sb(); return must(await c.from('biz_contacts').insert(row).select(CT).single()); }
export async function saveContact(id, patch) { const c = await sb(); return must(await c.from('biz_contacts').update(patch).eq('id', id).select(CT).single()); }
// Trae los clientes del CRM del panel (solo el dueño puede leerlo). No repite a nadie que ya esté por celular o correo.
export const tail = p => String(p || '').replace(/\D/g, '').slice(-10);
export async function panelCustomers(shop) {
  const c = await sb();
  const row = must(await c.from('shop_admin').select('data').eq('shop_id', shop).maybeSingle());
  return Array.isArray(row?.data?.customers) ? row.data.customers : [];
}
export function importPlan(customers, existing) {
  const phones = new Set(existing.flatMap(x => [...x.phones, ...(x.claimed?.phones || [])]).map(tail).filter(p => p.length >= 7));
  const mails = new Set(existing.flatMap(x => [...x.emails, ...(x.claimed?.emails || [])]).map(m => String(m).toLowerCase()));
  const out = [];
  for (const k of customers) {
    const ph = tail(k.phone); const em = String(k.email || '').trim().toLowerCase();
    if (!k.name && !ph && !em) continue;
    if ((ph.length >= 7 && phones.has(ph)) || (em && mails.has(em))) continue;
    if (ph.length >= 7) phones.add(ph); if (em) mails.add(em);
    out.push({ name: String(k.name || '').slice(0, 80), phone: k.phone ? String(k.phone) : '', email: em, tags: (Array.isArray(k.tags) ? k.tags : []).slice(0, 20).map(String), city: String(k.city || '').slice(0, 60) });
  }
  return out;
}
// Lee un CSV de Excel o Google Sheets (separado por coma, punto y coma o tabulador) y reconoce las columnas por su título.
export function parseContactsCsv(buf) {
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('windows-1252').decode(buf); }
  if (t.startsWith('PK')) throw new Error('Ese es un archivo de Excel: guárdalo como CSV y vuelve a subirlo.');
  const first = t.split(/\r?\n/)[0]; const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"' && !c) q = true;
    else if (ch === sep) { row.push(c); c = ''; }
    else if (ch === '\n') { row.push(c); rows.push(row); row = []; c = ''; }
    else if (ch !== '\r') c += ch;
  }
  if (c || row.length) { row.push(c); rows.push(row); }
  const low = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const head = (rows.shift() || []).map(low); const col = re => head.findIndex(h => re.test(h));
  const at = { name: col(/^(nombre|name|cliente|contacto)/), phone: col(/^(celular|telefono|phone|whatsapp|movil|numero)/), email: col(/^(correo|email|e-mail|mail)/), city: col(/^(ciudad|city)/), tags: col(/^(etiqueta|tag)/) };
  if (at.phone < 0 && at.email < 0) throw new Error('El archivo necesita una columna «Celular» o «Correo» en la primera fila.');
  const get = (r, k) => at[k] < 0 ? '' : String(r[at[k]] || '').trim().replace(/^'/, '');
  return rows.map(r => ({ name: get(r, 'name'), phone: get(r, 'phone').split(/[,/]/)[0].trim(), email: get(r, 'email').split(/[\s,;]+/)[0], city: get(r, 'city'), tags: get(r, 'tags').split(/[,;|]/).map(x => x.trim().toLowerCase()).filter(Boolean) })).filter(x => x.phone || x.email).slice(0, 5000);
}
// Lo del panel entra como «dice ser»: un supervisor lo confirma antes de unir chats o mostrar pedidos.
export async function addContacts(shop, rows, onProgress) {
  const c = await sb(); let n = 0;
  for (let i = 0; i < rows.length; i += 200) { n += must(await c.rpc('biz_import', { p_shop: shop, p_rows: rows.slice(i, i + 200) })) || 0; onProgress?.(n); }
  return n;
}
// Código de un solo uso para conectar la tienda con NexSocial (solo el dueño; vence en 10 min).
export async function nexsocialCode(shop) { const c = await sb(); return must(await c.rpc('nexsocial_link_create', { p_shop: shop })); }
export async function delContact(id) { const c = await sb(); must(await c.from('biz_contacts').delete().eq('id', id)); }
export async function contactThreads(contactId) {
  const c = await sb();
  const ids = must(await c.from('biz_contact_threads').select('thread_id').eq('contact_id', contactId)).map(x => x.thread_id);
  if (!ids.length) return [];
  return must(await c.from('chat_threads').select('id, channel, address, name, contact, last_at, last_preview, status, unread').in('id', ids).order('last_at', { ascending: false }));
}
export async function threadContacts(shop) { const c = await sb(); return must(await c.from('biz_contact_threads').select('thread_id, contact_id').eq('shop_id', shop).limit(5000)); }
export const contactOrders = id => rpc('biz_contact_orders', { p_contact: id });
export const duplicates = id => rpc('biz_duplicates', { p_contact: id });
export const merge = (keep, drop) => rpc('biz_merge', { p_keep: keep, p_drop: drop });
export const confirmData = (id, kind, value) => rpc('biz_confirm', { p_contact: id, p_kind: kind, p_value: value });

// ---------- Notas ----------
export async function contactNotes(contactId) { const c = await sb(); return must(await c.from('biz_notes').select('*').eq('contact_id', contactId).order('created_at', { ascending: false }).limit(200)); }
export async function addContactNote(row) { const c = await sb(); const u = (await c.auth.getUser()).data.user; return must(await c.from('biz_notes').insert({ ...row, by_user: u.id }).select().single()); }
export async function delContactNote(id) { const c = await sb(); must(await c.from('biz_notes').delete().eq('id', id)); }

// ---------- Embudo ----------
export async function deals(shop) { const c = await sb(); return must(await c.from('biz_deals').select('*').eq('shop_id', shop).order('pos').limit(2000)); }
export async function addDeal(row) { const c = await sb(); return must(await c.from('biz_deals').insert(row).select().single()); }
export async function saveDeal(id, patch) { const c = await sb(); return must(await c.from('biz_deals').update(patch).eq('id', id).select().single()); }
export async function delDeal(id) { const c = await sb(); const r = must(await c.from('biz_deals').delete().eq('id', id).select('id')); if (!r?.length) throw new Error('No tienes permiso para borrar esta oportunidad.'); }

// ---------- Ajustes del negocio ----------
export const DEFAULT_STAGES = [{ id: 'nuevo', name: 'Nuevo' }, { id: 'interesado', name: 'Interesado' }, { id: 'cotizado', name: 'Cotizado' }, { id: 'ganado', name: 'Ganado', won: true }, { id: 'perdido', name: 'Perdido', lost: true }];
export async function settings(shop) { const c = await sb(); return must(await c.from('biz_settings').select('*').eq('shop_id', shop).maybeSingle()) || { shop_id: shop, stages: DEFAULT_STAGES, goals: {}, social: {} }; }
export async function saveSettings(shop, patch) {
  const c = await sb();
  const has = must(await c.from('biz_settings').select('shop_id').eq('shop_id', shop).maybeSingle());
  return has ? must(await c.from('biz_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('shop_id', shop).select().single())
    : must(await c.from('biz_settings').insert({ shop_id: shop, ...patch }).select().single());
}

// ---------- Publicaciones ----------
export async function posts(shop) { const c = await sb(); return must(await c.from('biz_posts').select('*').eq('shop_id', shop).order('scheduled_at', { ascending: true, nullsFirst: true }).limit(500)); }
export async function addPost(row) { const c = await sb(); return must(await c.from('biz_posts').insert(row).select().single()); }
export async function savePost(id, patch) { const c = await sb(); const r = must(await c.from('biz_posts').update(patch).eq('id', id).select()); if (!r?.length) throw new Error('Esta publicación ya no se puede cambiar (se está publicando o ya salió).'); return r[0]; }
export async function delPost(id) { const c = await sb(); must(await c.from('biz_posts').delete().eq('id', id)); }
const SAFE = n => String(n || 'foto').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(0, 60) || 'foto';
// Las fotos de las publicaciones van al mismo almacén de Nexo (privado); al publicar, el servidor las firma.
// Las fotos se guardan como JPEG de hasta 1440 px: Instagram solo acepta JPEG y así pesan menos.
async function toJpeg(file) {
  const img = await createImageBitmap(file).catch(() => null); if (!img) throw new Error('No se pudo leer la foto.');
  const k = Math.min(1, 1440 / Math.max(img.width, img.height)); const w = Math.round(img.width * k), h = Math.round(img.height * k);
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }); const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h); img.close?.();
  return new Promise((ok, no) => cv.toBlob(b => b ? ok({ blob: b, ratio: +(w / h).toFixed(3) }) : no(new Error('No se pudo preparar la foto.')), 'image/jpeg', 0.88));
}
export async function uploadPostMedia(shop, file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) throw new Error('Usa una foto JPG, PNG o WebP.');
  if (file.size > 25 * 2 ** 20) throw new Error('La foto pesa más de 25 MB.');
  const { blob, ratio } = await toJpeg(file);
  const c = await sb();
  const name = SAFE(file.name).replace(/\.[a-z0-9]+$/i, '') + '.jpg';
  const path = `${shop}/publicaciones/${Date.now().toString(36)}-${name}`;
  must(await c.storage.from('nexo-media').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
  return { path, mime: 'image/jpeg', name: file.name, ratio };
}
// Función «business»: publicar ahora y saber qué redes están listas.
async function bizFn(qs, body) {
  const s = await session(); if (!s) throw new Error('Inicia sesión de nuevo.');
  let r; try { r = await fetch(`${getConfig()?.url || ''}/functions/v1/business?${qs}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token, apikey: getConfig().key }, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new Error('No hay conexión con el servidor.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok && !out.results) throw new Error(out.error || 'El servidor respondió ' + r.status);
  return out;
}
export const publishNow = id => bizFn('accion=publicar', { post: id });
// Cuándo aceptó NexSocial el código de esta tienda (null = nunca o no se sabe).
export async function nexsocialStatus(shop) { try { return await rpc('nexsocial_link_status', { p_shop: shop }); } catch { return null; } }
export async function metaStatus(shop) { try { return await bizFn('accion=estado&shop=' + encodeURIComponent(shop)); } catch { return null; } }

// ---------- Inicio y estadísticas ----------
export const today = shop => rpc('biz_today', { p_shop: shop });
export const stats = (shop, days) => rpc('biz_stats', { p_shop: shop, p_days: days });
// Embudo de anuncios (chats que llegaron desde un anuncio de Meta). Si la base aún no lo tiene, no rompe la pantalla.
export const adsStats = (shop, days) => rpc('biz_ads', { p_shop: shop, p_days: days }).catch(() => null);

// ---------- Tiempo real de Business ----------
export async function liveBiz(shop, onContact, onDeal) {
  const c = await sb();
  const ch = c.channel('biz-' + Math.random().toString(36).slice(2))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'biz_contacts', filter: `shop_id=eq.${shop}` }, p => onContact?.(p.new, p.eventType, p.old))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'biz_deals', filter: `shop_id=eq.${shop}` }, p => onDeal?.(p.new, p.eventType, p.old))
    .subscribe();
  return () => c.removeChannel(ch);
}

// ---------- Descargas CSV (seguras para Excel) ----------
// Una celda que empieza por = + - @ (o tab/salto) se abre como fórmula en Excel: se le antepone ' para que sea texto.
// Sin ambigüedad para Excel (que en español separa con «;»): dentro de la celda no quedan «;», tabuladores, saltos ni comillas,
// y si empieza como fórmula se antepone «'».
const cell = v => { const t = String(v ?? '').replace(/;/g, ',').replace(/[\t\r\n]+/g, ' ').replace(/"/g, '”').trim(); return `"${/^[=+\-@]/.test(t) ? "'" + t : t}"`; };
export function downloadCsv(name, rows) {
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Formatos ----------
export const money = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');
export const moneyShort = n => { n = Number(n) || 0; return n >= 1e6 ? '$' + (n / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + ' mil' : '$' + Math.round(n); };
export const phoneOut = p => { const m = /^\+57(3\d{2})(\d{3})(\d{4})$/.exec(p || ''); return m ? `${m[1]} ${m[2]} ${m[3]}` : p; };
export const waLink = p => `https://wa.me/${String(p || '').replace(/\D/g, '')}`;
export const minutes = m => m == null ? '—' : m < 1 ? 'menos de 1 min' : m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${(m / 60).toLocaleString('es-CO', { maximumFractionDigits: 1 })} h` : `${Math.round(m / 1440)} d`;
