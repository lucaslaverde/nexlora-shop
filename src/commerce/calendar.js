// Calendario colombiano: festivos, días hábiles (plazos legales) y horario permitido para
// mensajes publicitarios (Ley 2300 de 2023: lunes a viernes 7 a. m.–7 p. m., sábados 8 a. m.–3 p. m.,
// nunca domingos ni festivos). Los festivos ya vienen trasladados a lunes (Ley Emiliani).
const FESTIVOS = new Set([
  '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01', '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29',
  '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16', '2026-12-08', '2026-12-25',
  '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26', '2027-05-01', '2027-05-10', '2027-05-31', '2027-06-07', '2027-07-05',
  '2027-07-20', '2027-08-07', '2027-08-16', '2027-10-18', '2027-11-01', '2027-11-15', '2027-12-08', '2027-12-25',
]);
// Fecha y hora en Colombia (UTC-5 todo el año), sin depender de la zona del navegador.
const co = d => { const x = new Date(new Date(d).getTime() - 5 * 36e5); return { ymd: x.toISOString().slice(0, 10), dow: x.getUTCDay(), h: x.getUTCHours() + x.getUTCMinutes() / 60 }; };
export const isHoliday = d => FESTIVOS.has(co(d).ymd);
export const isBusinessDay = d => { const c = co(d); return c.dow !== 0 && c.dow !== 6 && !FESTIVOS.has(c.ymd); };

// Suma días hábiles (lunes a viernes sin festivos): plazos de PQR, garantías y retracto.
export function addBusinessDaysCO(from, n) {
  let t = new Date(from).getTime(); let k = 0;
  while (k < n) { t += 864e5; if (isBusinessDay(t)) k++; }
  return new Date(t);
}
export function businessDaysBetween(from, to) {
  let t = new Date(from).getTime(); const end = new Date(to).getTime(); let k = 0;
  if (end <= t) { let n = 0; while (t > end) { t -= 864e5; if (isBusinessDay(t)) n--; } return n; }
  while (t + 864e5 <= end) { t += 864e5; if (isBusinessDay(t)) k++; }
  return k;
}

// ¿Se puede enviar publicidad ahora? Los mensajes del pedido (confirmación, guía) no tienen límite.
export function marketingWindow(d = Date.now()) {
  const c = co(d);
  if (c.dow === 0 || FESTIVOS.has(c.ymd)) return { ok: false, why: 'Hoy es domingo o festivo: la Ley 2300 de 2023 no permite publicidad.' };
  if (c.dow === 6) return c.h >= 8 && c.h < 15 ? { ok: true } : { ok: false, why: 'Los sábados solo se permite publicidad de 8:00 a. m. a 3:00 p. m. (Ley 2300 de 2023).' };
  return c.h >= 7 && c.h < 19 ? { ok: true } : { ok: false, why: 'Entre semana solo se permite publicidad de 7:00 a. m. a 7:00 p. m. (Ley 2300 de 2023).' };
}

// Siguiente momento en que se permite publicidad (revisa hora por hora, máximo 5 días).
export function nextMarketingTime(d = Date.now()) {
  let t = Math.ceil(d / 36e5) * 36e5;
  for (let i = 0; i < 120 && !marketingWindow(t).ok; i++) t += 36e5;
  return new Date(t);
}
