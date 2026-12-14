// Clientes como en Shopify: crear/editar (con varias direcciones y notas) e importar desde CSV
// (el export de clientes de Shopify o una tabla sencilla).
import React, { useRef, useState } from 'react';
import { X, Plus, Trash2, FileSpreadsheet, Upload } from 'lucide-react';
import { useStore } from '../store.jsx';
import { uid } from '../seed.js';
import { DEPARTAMENTOS } from '../seed2.js';
import { findContact, log } from '../crm/engine.js';
import { Card, PageHead, Btn, Toggle, TagPicker } from '../ui.jsx';
import { parseCsv } from './csv.js';
import { DOC_TYPES, checkDoc, cleanDoc } from '../crm/fields.js';

const blank = () => ({ id: uid('c'), name: '', email: '', phone: '', docType: 'CC', docNumber: '', gender: '', city: '', department: '', tags: [], marketing: false, whatsappOk: false, note: '', birthday: '', addresses: [], source: 'Agregado a mano', createdAt: new Date().toISOString() });

export function CustomerForm({ id }) {
  const { state, mutate } = useStore();
  const isNew = !id || id === 'nuevo';
  const orig = state.customers.find(c => c.id === id);
  const [c, setC] = useState(() => (orig ? { addresses: [], note: '', ...structuredClone(orig) } : blank()));
  const [err, setErr] = useState('');
  const set = patch => { setC({ ...c, ...patch }); setErr(''); };
  const save = () => {
    if (!c.name.trim()) return setErr('Escribe el nombre.');
    if (c.email && !/^\S+@\S+\.\S+$/.test(c.email)) return setErr('El correo no se ve bien.');
    if (c.docNumber) { const e = checkDoc(c.docType || 'CC', c.docNumber); if (e) return setErr('Documento: ' + e); }
    const dup = findContact({ customers: state.customers.filter(x => x.id !== c.id) }, c);
    if (dup) return setErr(`Ya existe un cliente con ese correo o celular: ${dup.name}.`);
    mutate(st => {
      const i = st.customers.findIndex(x => x.id === c.id);
      const clean = { ...c, name: c.name.trim(), email: c.email.trim(), phone: c.phone.trim(), docType: c.docNumber ? c.docType || 'CC' : '', docNumber: c.docNumber ? cleanDoc(c.docType || 'CC', c.docNumber) : '', tags: c.tags.filter(Boolean) };
      if (i >= 0) st.customers[i] = clean; else { st.customers.push(clean); log(st, 'lead_creado', clean.id, { fuente: clean.source }); }
    });
    location.hash = '#/clientes/' + c.id;
  };
  const setAddr = (k, patch) => set({ addresses: c.addresses.map((a, j) => (j === k ? { ...a, ...patch } : a)) });
  return (
    <div className="page">
      <PageHead back={isNew ? '#/clientes' : '#/clientes/' + c.id} title={isNew ? 'Agregar cliente' : 'Editar ' + (orig?.name || 'cliente')} actions={<><a className="btn" href={isNew ? '#/clientes' : '#/clientes/' + c.id}>Cancelar</a><Btn variant="primary" onClick={save}>Guardar</Btn></>} />
      {err && <p className="ai-err">⚠️ {err}</p>}
      <div className="grid-main">
        <div className="stack">
          <Card title="Datos">
            <div className="grid-2">
              <label className="field"><span>Nombre completo</span><input className="input" value={c.name} onChange={e => set({ name: e.target.value })} autoFocus={isNew} /></label>
              <label className="field"><span>Celular / WhatsApp</span><input className="input" value={c.phone} onChange={e => set({ phone: e.target.value })} placeholder="300 000 0000" /></label>
              <label className="field"><span>Correo</span><input className="input" type="email" value={c.email} onChange={e => set({ email: e.target.value })} /></label>
              <label className="field"><span>Documento</span><div className="doc-in"><select className="input" value={c.docType || 'CC'} onChange={e => set({ docType: e.target.value })} aria-label="Tipo de documento">{DOC_TYPES.map(d => <option key={d.id} value={d.id} title={d.label}>{d.id}</option>)}</select><input className="input" value={c.docNumber || ''} onChange={e => set({ docNumber: e.target.value })} placeholder="1020304050" aria-label="Número de documento" /></div></label>
              <label className="field"><span>Género (opcional)</span><select className="input" value={c.gender || ''} onChange={e => set({ gender: e.target.value })}><option value="">Sin dato</option><option value="mujer">Mujer</option><option value="hombre">Hombre</option><option value="otro">Otro</option></select></label>
              <label className="field"><span>Cumpleaños (opcional)</span><input className="input" type="date" value={c.birthday || ''} onChange={e => set({ birthday: e.target.value })} /></label>
              <label className="field"><span>Ciudad</span><input className="input" value={c.city} onChange={e => set({ city: e.target.value })} /></label>
              <label className="field"><span>Departamento</span><select className="input" value={c.department || ''} onChange={e => set({ department: e.target.value })}><option value="">—</option>{DEPARTAMENTOS.map(d => <option key={d}>{d}</option>)}</select></label>
            </div>
          </Card>
          <Card title="Direcciones" actions={<Btn icon={Plus} onClick={() => set({ addresses: [...c.addresses, { label: c.addresses.length ? 'Otra' : 'Casa', address: '', city: c.city, department: c.department || '' }] })}>Agregar dirección</Btn>}>
            {c.addresses.length ? c.addresses.map((a, k) => (
              <div key={k} className="addr-row">
                <input className="input" value={a.label} onChange={e => setAddr(k, { label: e.target.value })} aria-label="Nombre de la dirección" placeholder="Casa, oficina…" />
                <input className="input" value={a.address} onChange={e => setAddr(k, { address: e.target.value })} aria-label="Dirección" placeholder="Calle 10 # 43-21, apto 302" />
                <input className="input" value={a.city} onChange={e => setAddr(k, { city: e.target.value })} aria-label="Ciudad" placeholder="Ciudad" />
                <select className="input" value={a.department} onChange={e => setAddr(k, { department: e.target.value })} aria-label="Departamento"><option value="">Departamento</option>{DEPARTAMENTOS.map(d => <option key={d}>{d}</option>)}</select>
                <button className="icon-btn" aria-label="Quitar dirección" onClick={() => set({ addresses: c.addresses.filter((_, j) => j !== k) })}><Trash2 size={15} /></button>
              </div>
            )) : <p className="muted sm" style={{ margin: 0 }}>Sin direcciones guardadas. La primera se usa al crear pedidos a mano.</p>}
          </Card>
          <Card title="Nota interna"><textarea className="input" rows={3} value={c.note || ''} onChange={e => set({ note: e.target.value })} placeholder="Prefiere entregas en la tarde, cliente mayorista…" /></Card>
        </div>
        <div className="stack">
          <Card title="Permisos de marketing">
            <div className="row between setting-row"><div><b>Correo</b><p className="muted sm">Aceptó recibir promociones por correo.</p></div><Toggle checked={!!c.marketing} onChange={v => set({ marketing: v })} /></div>
            <div className="row between setting-row"><div><b>WhatsApp</b><p className="muted sm">Aceptó mensajes de promociones por WhatsApp.</p></div><Toggle checked={!!c.whatsappOk} onChange={v => set({ whatsappOk: v })} /></div>
            <p className="muted sm" style={{ margin: 0 }}>Solo marca lo que la persona aceptó de verdad.</p>
          </Card>
          <Card title="Etiquetas"><TagPicker value={c.tags} options={[...new Set((state.customers || []).flatMap(x => x.tags || []))].sort()} onChange={v => set({ tags: v })} placeholder="vip, mayorista…" ariaLabel="Etiquetas del cliente" /></Card>
        </div>
      </div>
    </div>
  );
}

const g = (r, ...ks) => { for (const k of ks) { const h = Object.keys(r).find(x => x.toLowerCase() === k.toLowerCase()); if (h && r[h]) return r[h].trim(); } return ''; };
const yes = v => /^(yes|true|si|sí|1|subscribed)$/i.test(String(v || '').trim());

export function rowsToCustomers(rows) {
  const out = []; const warn = [];
  rows.forEach((r, i) => {
    const name = g(r, 'nombre', 'name') || [g(r, 'First Name'), g(r, 'Last Name')].filter(Boolean).join(' ');
    const email = g(r, 'Email', 'correo'); const phone = g(r, 'Phone', 'Default Address Phone', 'celular', 'telefono', 'teléfono', 'whatsapp');
    if (!name && !email && !phone) { warn.push(`Fila ${i + 2}: vacía, se omite.`); return; }
    const addr = [g(r, 'Address1', 'Default Address Address1', 'direccion', 'dirección'), g(r, 'Address2', 'Default Address Address2')].filter(Boolean).join(', ');
    const city = g(r, 'City', 'Default Address City', 'ciudad'); const dep = g(r, 'Province', 'Default Address Province Code', 'departamento');
    const docNumber = g(r, 'documento', 'cedula', 'cédula', 'nit', 'document', 'Document Number').replace(/[.\s]/g, ''); const docType = (g(r, 'tipo_documento', 'tipo documento', 'Document Type') || (docNumber ? 'CC' : '')).toUpperCase();
    out.push({ name: name || (email ? email.split('@')[0] : 'Cliente'), email, phone, docType, docNumber, birthday: g(r, 'cumpleaños', 'cumpleanos', 'birthday', 'fecha_nacimiento'), city, department: dep, tags: g(r, 'Tags', 'etiquetas').split(',').map(t => t.trim()).filter(Boolean),
      marketing: yes(g(r, 'Accepts Email Marketing', 'acepta_marketing', 'marketing')), whatsappOk: yes(g(r, 'Accepts SMS Marketing', 'acepta_whatsapp')), note: g(r, 'Note', 'nota'),
      addresses: addr ? [{ label: 'Principal', address: addr, city, department: dep }] : [] });
  });
  return { list: out, warn };
}

export function ImportCustomers({ onClose }) {
  const { state, mutate } = useStore();
  const [res, setRes] = useState(null); const [err, setErr] = useState(''); const [done, setDone] = useState('');
  const ref = useRef(null);
  const read = async f => { setErr(''); if (!/\.(csv|txt)$/i.test(f.name)) return setErr('Sube un archivo .csv.'); const rows = parseCsv(await f.text()); if (!rows.length) return setErr('El archivo no tiene filas.'); setRes(rowsToCustomers(rows)); };
  const known = c => findContact(state, c);
  const go = () => {
    let nNew = 0, nUpd = 0;
    mutate(st => {
      for (const x of res.list) {
        const c = findContact(st, x);
        if (c) { nUpd++; for (const k of ['email', 'phone', 'city', 'department', 'note']) if (x[k] && !c[k]) c[k] = x[k]; c.tags = [...new Set([...c.tags, ...x.tags])]; if (x.marketing) c.marketing = true; if (x.whatsappOk) c.whatsappOk = true; if (x.addresses.length && !(c.addresses || []).length) c.addresses = x.addresses; }
        else { nNew++; st.customers.push({ id: uid('c'), ...x, source: 'Importado', createdAt: new Date().toISOString() }); }
      }
    });
    setDone(`Listo: ${nNew} nuevos y ${nUpd} actualizados (sin duplicar por correo o celular).`); setRes(null);
  };
  return (
    <div className="modal-bg" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal imp" role="dialog" aria-label="Importar clientes">
        <div className="modal-h"><h3 style={{ margin: 0 }}>Importar clientes</h3><button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
        {done ? <><p className="imp-ok">✓ {done}</p><div className="row end"><Btn variant="primary" onClick={onClose}>Ver clientes</Btn></div></> : <>
          <div className="imp-drop" onClick={() => ref.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) read(f); }}>
            <FileSpreadsheet size={28} /><b>Arrastra tu CSV de clientes o haz clic</b>
            <span className="muted sm">Sirve el export de clientes de Shopify o una tabla con columnas nombre, correo, celular, ciudad, etiquetas.</span>
            <input ref={ref} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} />
          </div>
          {err && <p className="ai-err">⚠️ {err}</p>}
          {res && <>
            <div className="stat-strip imp-strip"><div><span>Clientes</span><b>{res.list.length}</b></div><div><span>Nuevos</span><b>{res.list.filter(x => !known(x)).length}</b></div><div><span>Ya existen</span><b>{res.list.filter(known).length}</b></div><div><span>Aceptan marketing</span><b>{res.list.filter(x => x.marketing).length}</b></div></div>
            {res.warn.length > 0 && <details className="imp-warn"><summary>{res.warn.length} avisos</summary><ul>{res.warn.slice(0, 40).map((w, i) => <li key={i}>{w}</li>)}</ul></details>}
            <div className="imp-prev"><table className="table"><tbody>{res.list.slice(0, 8).map((x, i) => <tr key={i}><td><b>{x.name}</b><div className="muted sm">{x.phone || x.email}</div></td><td className="muted">{x.city}</td><td>{known(x) ? <span className="badge blue">ya existe</span> : <span className="badge green">nuevo</span>}</td></tr>)}</tbody></table></div>
            <div className="row end"><Btn onClick={onClose}>Cancelar</Btn><Btn variant="primary" icon={Upload} disabled={!res.list.length} onClick={go}>Importar {res.list.length}</Btn></div>
          </>}
        </>}
      </div>
    </div>
  );
}
