// Facturación en Colombia: régimen, numeración de comprobantes y tope de 3.500 UVT.
export const UVT_2026 = 52374; // Resolución DIAN 000238 de 2025
export const REGIMES = {
  no_iva: { label: 'Persona natural no responsable de IVA', note: 'Vendedor no responsable de IVA. Este comprobante no es factura electrónica (art. 1.6.1.4.3 DUR 1625 de 2016).' },
  iva: { label: 'Responsable de IVA (factura electrónica)', note: 'Documento de soporte del pedido. La factura electrónica válida es la que emite tu proveedor autorizado por la DIAN.' },
  simple: { label: 'Régimen Simple de Tributación (factura electrónica)', note: 'Documento de soporte del pedido. La factura electrónica válida es la que emite tu proveedor autorizado por la DIAN.' },
};
export const billingOf = S => ({ regime: 'no_iva', prefix: 'CV', ...(S.billing || {}) });
export const invoiceNo = (o, S) => `${billingOf(S).prefix}-${String(o.number).padStart(5, '0')}`;
// Ventas brutas del año (pedidos pagados, sin reembolsos): sirve para vigilar el tope de facturación.
export const yearSales = (st, y = new Date().getFullYear()) => st.orders.filter(o => o.payment === 'pagado' && new Date(o.createdAt).getFullYear() === y).reduce((a, o) => a + o.total - (o.refunded || 0), 0);

