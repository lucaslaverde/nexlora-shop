// Respuestas automáticas de Nexo. Archivo compartido: lo usa la Edge Function «nexo» (WhatsApp y SMS,
// funciona aunque el panel esté cerrado) y el panel / la tienda (src/nexo/*). Sin dependencias.
//
// cfg = settings.nexo.auto = {
//   welcome: { on, text },                       // primer mensaje de alguien nuevo
//   away:    { on, text, days: [1..7], from: '08:00', to: '18:00', tz: 'America/Bogota' },
//   keywords: [{ id, on, words: ['precio', 'envío'], reply: '…', match: 'contiene' | 'exacta' }],
//   cooldownMin: 30                              // no repetir la misma respuesta a la misma persona antes de esto
// }

export const fold = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

// Hora local de la tienda (sin librerías): día 1=lunes … 7=domingo y minutos desde medianoche.
export function localClock(now = new Date(), tz = 'America/Bogota') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(p => [p.type, p.value]));
  const day = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[parts.weekday] || 1;
  return { day, min: Number(parts.hour) * 60 + Number(parts.minute) };
}
const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

export function isOpen(away, now = new Date()) {
  if (!away) return true;
  const { day, min } = localClock(now, away.tz || 'America/Bogota');
  const days = Array.isArray(away.days) && away.days.length ? away.days : [1, 2, 3, 4, 5, 6];
  if (!days.includes(day)) return false;
  const a = toMin(away.from) ?? 8 * 60; const b = toMin(away.to) ?? 18 * 60;
  return a <= b ? min >= a && min < b : min >= a || min < b; // también horarios que pasan la medianoche
}

export function render(text, vars = {}) {
  return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (vars[k] ?? ''));
}

// Decide qué responder a un mensaje entrante. Devuelve [{ kind, text, key }] (puede ser vacío).
// ctx = { first: bool, recent: [{ key, at }] (respuestas automáticas ya enviadas a esta persona), vars, now }
export function autoReplies(cfg, message, ctx = {}) {
  if (!cfg) return [];
  const out = []; const now = ctx.now || new Date();
  const cool = Math.max(0, Number(cfg.cooldownMin ?? 30)) * 6e4;
  const recently = key => (ctx.recent || []).some(r => r.key === key && now - new Date(r.at) < cool);
  const push = (kind, text, key) => { const t = render(text, ctx.vars).trim(); if (t && !recently(key)) out.push({ kind, text: t, key }); };
  const msg = fold(message);
  if (ctx.first && cfg.welcome?.on) push('bienvenida', cfg.welcome.text, 'welcome');
  for (const k of cfg.keywords || []) {
    if (k.on === false || !k.reply) continue;
    const words = (k.words || []).map(fold).filter(Boolean);
    const hit = k.match === 'exacta' ? words.includes(msg) : words.some(w => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(msg));
    if (hit) { push('palabra', k.reply, 'kw:' + (k.id || words[0])); break; } // una sola por mensaje
  }
  if (cfg.away?.on && !isOpen(cfg.away, now)) push('fuera de horario', cfg.away.text, 'away');
  return out.slice(0, 2);
}

export const DEFAULT_AUTO = {
  welcome: { on: true, text: '¡Hola! 👋 Gracias por escribir a {{tienda}}. Ya vimos tu mensaje y te respondemos en un momento.' },
  away: { on: true, text: 'Ahora estamos fuera de horario (lunes a sábado, 8 a. m. a 6 p. m.). Déjanos tu mensaje y te respondemos apenas abramos. 🌙', days: [1, 2, 3, 4, 5, 6], from: '08:00', to: '18:00', tz: 'America/Bogota' },
  keywords: [
    { id: 'precio', on: true, words: ['precio', 'cuanto vale', 'cuanto cuesta', 'valor'], reply: 'Todos los precios están en la tienda: {{enlace}} Si me dices qué producto te interesa, te ayudo. 😊' },
    { id: 'envio', on: true, words: ['envio', 'envian', 'domicilio', 'cuanto se demora', 'llega'], reply: 'Enviamos a toda Colombia 🚚 Escríbenos tu ciudad y te decimos el costo y el tiempo de entrega.' },
    { id: 'pedido', on: true, words: ['mi pedido', 'numero de guia', 'guia', 'rastrear'], reply: 'Puedes ver el estado de tu pedido aquí: {{enlace}}#/tienda/pedido (necesitas el número y tu correo o celular).' },
  ],
  cooldownMin: 30,
};
