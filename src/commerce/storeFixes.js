// Arreglos de datos de tiendas ya creadas (no borran nada que el dueño haya escrito).
// Se aplican al abrir la tienda en el navegador, en el panel y en la tienda publicada; cuando el
// dueño abre su panel, el arreglo queda guardado en el servidor.

// Texto viejo por defecto bajo el botón del checkout: prometía «Devolución gratis en 30 días», que
// no coincide con la política (retracto de 5 días hábiles y envío de vuelta a cargo del cliente).
const OLD_TRUST = ['Pago seguro · Devolución gratis en 30 días · Atención por WhatsApp'];

export function trustTextFor(S) {
  const warranty = S.print3d ? 'Garantía de 6 meses' : 'Garantía legal';
  return `Pago seguro · ${warranty} · Retracto en 5 días hábiles · Atención por WhatsApp`;
}

export function fixStoreData(st) {
  if (!st?.settings) return st;
  const ck = st.settings.checkout;
  // Solo Nexlora 3D (impresión 3D): las demás tiendas conservan su texto hasta que su dueño lo revise.
  if (ck && st.settings.print3d && OLD_TRUST.includes(String(ck.trustText || '').trim())) ck.trustText = trustTextFor(st.settings);
  // Una sola vez por tienda (si el dueño lo quita después, no vuelve).
  const done = st.settings._fixes || [];
  if (st.settings.print3d && !done.includes('footer-nosotros')) {
    for (const pg of st.pages || []) for (const sec of [...(pg.sections || []), ...(pg.published?.sections || [])]) {
      if (sec.type !== 'footer') continue;
      const col = (sec.settings?.columns || []).find(c => /mis pedidos|pqr|contacto/i.test(c.links || ''));
      if (col && !/qui[eé]nes somos|nosotros/i.test(col.links)) col.links = 'Quiénes somos, ' + col.links;
    }
    st.settings._fixes = [...done, 'footer-nosotros'];
  }
  return st;
}

// Canales de contacto de la tienda (Configuración → Políticas y Checkout).
export function contactInfo(S, apps) {
  const wa = String(apps?.whatsapp?.phone || S.checkout?.whatsapp || '').replace(/\D/g, '');
  const okWa = wa.length >= 10 && wa !== '573000000000' ? wa : '';
  const email = String(S.legal?.email || S.email || '').trim();
  return { wa: okWa, email: /^\S+@\S+\.\S+$/.test(email) ? email : '', any: !!(okWa || /^\S+@\S+\.\S+$/.test(email)) };
}

// Quita «Atención por WhatsApp» del texto de confianza si la tienda aún no tiene WhatsApp.
export function trustShown(S, apps) {
  const t = String(S.checkout?.trustText || '');
  if (contactInfo(S, apps).wa) return t;
  return t.split('·').map(x => x.trim()).filter(x => x && !/whatsapp/i.test(x)).join(' · ');
}
