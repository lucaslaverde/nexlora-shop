// Fechas de entrega en hora de Colombia: hora de corte, sin domingos ni festivos (las transportadoras no recogen).
import { isHoliday } from './calendar.js';
import { workshopDays } from './print3d.js';

const co = d => new Date(new Date(d).getTime() - 5 * 36e5); // leer con getUTC*
const works = d => co(d).getUTCDay() !== 0 && !isHoliday(d);
export function addShipDays(from, n) {
  let t = new Date(from).getTime(); let k = 0;
  while (k < n) { t += 864e5; if (works(t)) k++; }
  return new Date(t);
}
// Minutos que faltan para la hora de corte de hoy (0 si ya pasó o si hoy no se despacha).
export function minutesToCutoff(state, now = Date.now()) {
  const c = co(now);
  if (!works(now)) return 0;
  return Math.max(0, (state.settings.shipping?.cutoffHour ?? 14) * 60 - (c.getUTCHours() * 60 + c.getUTCMinutes()));
}
// Día en que sale el pedido. En impresión 3D se imprime bajo pedido: depende de la cola del taller.
export function shipDay(state, now = Date.now(), hours = 0) {
  const start = minutesToCutoff(state, now) > 0 ? new Date(now) : addShipDays(now, 1);
  if (state.settings.print3d) return addShipDays(start, workshopDays(state, hours));
  // Tiendas por encargo: días hábiles para tener el producto antes de despachar (Configuración → Envíos).
  return addShipDays(start, Math.max(0, Number(state.settings.shipping?.prepDays) || 0));
}
export function deliveryRange(state, zoneDays, now = Date.now(), hours = 0) {
  const d = (zoneDays || '1-3').match(/\d+/g)?.map(Number) || [1, 3];
  // «24-48 h» son horas, no días.
  const n = /h(oras)?\b/i.test(zoneDays || '') && d[0] >= 12 ? d.map(x => Math.ceil(x / 24)) : d;
  const ship = shipDay(state, now, hours);
  return { ship, from: addShipDays(ship, n[0]), to: addShipDays(ship, n[1] ?? n[0]) };
}
const DEPT = 'nx-departamento';
export const savedDept = () => { try { return localStorage.getItem(DEPT) || ''; } catch { return ''; } };
export const saveDept = v => { try { if (v) localStorage.setItem(DEPT, v); } catch { /* */ } };
