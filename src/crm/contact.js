// Mensaje de la página de contacto: contacto en el CRM + línea de tiempo + tarea para responder.
import { ensureContact, log, createTask } from './engine.js';
export const CONTACT_SOURCE = 'Página de contacto';
export function contactMessage(st, d, { untrusted = false } = {}) {
  const cut = (v, n) => String(v || '').trim().slice(0, n);
  const text = cut(d.message, 800);
  const c = ensureContact(st, { name: cut(d.name, 80) || 'Cliente', email: cut(d.email, 120), phone: cut(d.phone, 20), source: CONTACT_SOURCE, untrusted });
  log(st, 'contacto_web', c.id, { mensaje: text });
  createTask(st, { title: `✉️ Responder a ${c.name}: ${text.slice(0, 70)}${text.length > 70 ? '…' : ''}`, contactId: c.id });
  return c;
}
