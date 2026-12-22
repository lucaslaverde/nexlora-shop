// Libro de Excel (formato XML de Excel 2003, .xls) con varias hojas, sin librerías y sin internet.
// Excel, LibreOffice y Google Sheets lo abren. Los números quedan como números para poder sumar.
const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Un texto que empieza por = + - @ se guarda como texto (Excel no lo ejecuta como fórmula).
const cell = v => typeof v === 'number' && Number.isFinite(v)
  ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>`
  : `<Cell><Data ss:Type="String">${x(String(v ?? '').replace(/^([=+\-@])/, "'$1"))}</Data></Cell>`;

export function workbook(sheets) {
  const body = sheets.map(({ name, head, rows }) =>
    `<Worksheet ss:Name="${x(name).slice(0, 31)}"><Table>` +
    `<Row>${head.map(h => `<Cell ss:StyleID="h"><Data ss:Type="String">${x(h)}</Data></Cell>`).join('')}</Row>` +
    rows.map(r => `<Row>${r.map(cell).join('')}</Row>`).join('') +
    `</Table></Worksheet>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
    `<Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#EFEDE8" ss:Pattern="Solid"/></Style></Styles>${body}</Workbook>`;
}

export function downloadXls(name, xml) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([xml], { type: 'application/vnd.ms-excel' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Todo el CRM en un libro: contactos, oportunidades y recordatorios.
export function crmWorkbook(st) {
  const name = id => st.customers.find(c => c.id === id)?.name || '';
  const stage = d => st.pipelines?.find(p => p.id === d.pipelineId)?.stages.find(s => s.id === d.stageId)?.name || d.stageId;
  const pipe = d => st.pipelines?.find(p => p.id === d.pipelineId)?.name || d.pipelineId;
  const day = iso => (iso ? String(iso).slice(0, 10) : '');
  return workbook([
    { name: 'Contactos', head: ['Nombre', 'Correo', 'Teléfono', 'Ciudad', 'Etiquetas', 'Origen', 'Creado'],
      rows: st.customers.map(c => [c.name, c.email, c.phone, c.city, (c.tags || []).join(', '), c.source, day(c.createdAt)]) },
    { name: 'Oportunidades', head: ['Contacto', 'Oportunidad', 'Pipeline', 'Etapa', 'Valor', 'Actualizada'],
      rows: (st.deals || []).map(d => [name(d.contactId), d.title, pipe(d), stage(d), Number(d.value) || 0, day(d.updatedAt)]) },
    { name: 'Recordatorios', head: ['Qué hacer', 'Contacto', 'Vence', 'Estado', 'Hecho el'],
      rows: (st.tasks || []).map(t => [t.title, name(t.contactId), day(t.due), t.done ? 'Hecho' : 'Pendiente', day(t.doneAt)]) },
  ]);
}
