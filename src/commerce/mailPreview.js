// Vista previa del correo «Recibimos tu pedido» tal como lo arma el servidor (supabase/schema.sql:
// nx_mail_req + nx_mail_events). Sirve para revisarlo en el panel sin enviar nada a clientes.
const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cop = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO');

export function orderMailPreview(settings, o) {
  const st = settings; const L = st.legal || {};
  const nm = String(o.customer?.name || '').trim().split(' ')[0];
  const items = '<table style="width:100%;border-collapse:collapse;font-size:14px">' + (o.items || []).map(i => `<tr><td style="padding:6px 0">${i.qty} × ${esc(i.title)}</td><td style="text-align:right">${cop(i.price * i.qty)}</td></tr>`).join('') + '</table>';
  const bank = String(st.checkout?.bankInfo || '');
  const payTxt = { contraentrega: 'contra entrega (te escribimos para confirmar)', wompi: 'en línea con Wompi (tarjeta, PSE o Nequi). Si no alcanzaste a pagar, hazlo desde «Ver mi pedido».', transferencia: 'transferencia' + (bank ? ' a ' + esc(bank) + '. Escribe el número de pedido en la referencia.' : '') }[o.paymentMethod] || 'acordado por WhatsApp';
  const url = st.storeUrl || '';
  const body = `<p>Hola ${esc(nm)}, recibimos tu pedido <b>#${o.number}</b>. Esta es tu constancia.</p>${items}`
    + `<p>Envío: ${!o.shipping ? 'gratis' : cop(o.shipping)}<br><b>Total: ${cop(o.total)}</b><br>Pago: ${payTxt}</p>`
    + (url ? `<p><a href="${esc(url)}#/tienda/pedido/${o.number}/…" style="background:#111;color:#fff;padding:10px 16px;border-radius:999px;text-decoration:none">Ver mi pedido</a></p>` : '<p style="color:#b45309">(Sin «Dirección pública de la tienda», el correo sale sin el botón «Ver mi pedido».)</p>')
    + '<p style="font-size:13px;color:#666">Tienes derecho de retracto: 5 días hábiles desde que recibes (no aplica a piezas hechas a tu medida). Te devolvemos el dinero en máximo 15 días calendario.</p>';
  const foot = esc(L.name || st.storeName) + (L.doc ? ` · ${esc(L.docType || 'CC')} ${esc(L.doc)}` : '') + ` · ${esc(L.city || 'Medellín')}, Colombia`;
  return '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1c1c1e">'
    + `<h2 style="margin:0 0 4px">${esc(st.storeName)}</h2><hr style="border:0;border-top:1px solid #eee">` + body
    + `<hr style="border:0;border-top:1px solid #eee;margin-top:24px"><p style="font-size:12px;color:#888">${foot}<br>¿Algo no salió bien? Responde este correo o radica una PQR en la tienda. Superintendencia de Industria y Comercio: <a href="https://www.sic.gov.co">www.sic.gov.co</a></p></div>`;
}

export function sampleOrder(state) {
  const ps = (state.products || []).filter(p => p.status === 'activo').slice(0, 2);
  const items = ps.map((p, i) => ({ title: p.title, qty: i + 1, price: p.variants?.[0]?.price ?? p.price }));
  const sub = items.reduce((a, i) => a + i.price * i.qty, 0);
  const ship = sub >= (state.settings.shipping?.freeFrom || Infinity) ? 0 : 11500;
  return { number: 1001, customer: { name: 'Ana Ejemplo' }, items, shipping: ship, total: sub + ship, paymentMethod: 'contraentrega' };
}
