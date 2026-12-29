// Cómo se nombra a quien escribe. En WhatsApp la dirección puede ser el identificador de Meta («US.1349…»),
// cuando el cliente usa nombre de usuario y no muestra su celular: eso nunca se enseña como si fuera un número.
export const hiddenPhone = th => th?.channel === 'whatsapp' && !!th.address && !/^\+?\d+$/.test(th.address);
export const phoneOf = th => (hiddenPhone(th) ? '' : String(th?.address || ''));
export const addressLabel = th => (hiddenPhone(th) ? (th.contact?.username ? '@' + th.contact.username : 'Número oculto')
  : th?.channel === 'whatsapp' || th?.channel === 'sms' ? '+' + String(th.address || '').replace(/^\+/, '') : th?.address || '');
export const threadName = (th, none = 'Visitante') => th?.name || (hiddenPhone(th) ? (th.contact?.username ? '@' + th.contact.username : 'Cliente de WhatsApp') : th?.address) || none;
