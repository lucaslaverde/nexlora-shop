import React, { useState } from 'react';
import { MessagesSquare, Store, CreditCard, Truck, Receipt, Globe, Languages, Users, Bell, FileText, Gem, Plus, Trash2, RotateCcw, ShoppingCart, HandCoins, Calculator, Sparkles , Database, Download, Upload, Link2 } from 'lucide-react';
import ServerSettings from '../server/ServerSettings.jsx';
import NotifySettings from './NotifySettings.jsx';
import NexSocialSettings from './NexSocialSettings.jsx';
import ChannelSettings from '../nexo/ChannelSettings.jsx';
import WompiSettings from './WompiSettings.jsx';
import { BillingSettings } from './Invoices.jsx';
import { IaSettings } from '../ai/IaSettings.jsx';
import { useStore, money } from '../store.jsx';
import { Card, PageHead, Field, Toggle, Btn, Soon, Combo } from '../ui.jsx';
import { ShippingTab, CodTab } from './ShippingSettings.jsx';


export const TABS = [
  { id: 'general', label: 'General', icon: Store },
  { id: 'servidor', label: 'Servidor y cuenta', icon: Database },
  { id: 'pagos', label: 'Pagos', icon: CreditCard },
  { id: 'checkout', label: 'Checkout', icon: ShoppingCart },
  { id: 'envios', label: 'Envíos por departamento', icon: Truck },
  { id: 'contraentrega', label: 'Contra entrega', icon: HandCoins },
  { id: 'rentabilidad', label: 'Rentabilidad', icon: Calculator },
  { id: 'ia', label: 'IA (Claude)', icon: Sparkles },
  { id: 'impuestos', label: 'Impuestos y facturación', icon: Receipt },
  { id: 'dominios', label: 'Dominios', icon: Globe },
  { id: 'mercados', label: 'Mercados e idiomas', icon: Languages },
  { id: 'usuarios', label: 'Usuarios y permisos', icon: Users },
  { id: 'canales', label: 'Canales de mensajes', icon: MessagesSquare },
  { id: 'notificaciones', label: 'Notificaciones', icon: Bell },
  { id: 'nexsocial', label: 'NexSocial', icon: Link2 },
  { id: 'politicas', label: 'Políticas', icon: FileText },
  { id: 'plan', label: 'Plan', icon: Gem },
];


// Copia de seguridad en un archivo (todo: productos, pedidos, clientes, diseño). Restaurar y restablecer, solo en la demo:
// con la tienda real conectada escribirían encima de los pedidos del servidor.
function BackupCard() {
  const { state, setState, reset, server } = useStore(); const demo = server.mode === 'demo';
  const [msg, setMsg] = useState('');
  const save = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'nexlora-shop', at: new Date().toISOString(), store: state.settings.storeName, state })], { type: 'application/json' }));
    a.download = `copia-${state.settings.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg('Copia descargada. Tiene datos de tus clientes: guárdala en un lugar privado.');
  };
  const restore = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    try {
      const d = JSON.parse(await file.text()); const st = d.app === 'nexlora-shop' && d.state;
      if (!st?.settings?.storeName || !Array.isArray(st.products) || !Array.isArray(st.orders) || !Array.isArray(st.pages)) throw new Error();
      if (!confirm(`¿Cambiar lo que hay en esta tienda por la copia de «${d.store}» del ${new Date(d.at).toLocaleDateString('es-CO')}? Tiene ${st.products.length} productos y ${st.orders.length} pedidos.`)) return;
      setState(prev => ({ ...prev, ...st })); setMsg('Copia restaurada.');
    } catch { setMsg('Ese archivo no es una copia de Nexlora Shop.'); }
  };
  return (
    <Card title="Copia de seguridad">
      <p className="muted sm" style={{ marginTop: 0 }}>{demo ? 'Esta tienda vive en este navegador: si borras los datos del navegador, se pierde. Descarga una copia de vez en cuando.' : 'El servidor guarda una copia diaria de los últimos 14 días. Aquí puedes bajar otra para ti.'}</p>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <Btn icon={Download} onClick={save}>Descargar copia</Btn>
        {demo && <label className="btn"><Upload size={16} />Restaurar una copia<input type="file" accept="application/json,.json" hidden onChange={restore} /></label>}
        {demo && <Btn icon={RotateCcw} variant="danger" onClick={() => confirm(`¿Volver a los datos de prueba de ${state.settings.storeName}? Se borra todo lo que hayas cambiado en esta tienda.`) && reset()}>Volver a los datos de prueba</Btn>}
      </div>
      {msg && <p className="sm" role="status">{msg}</p>}
    </Card>
  );
}

export default function SettingsPage({ tab }) {
  const { state, mutate } = useStore();
  const S = state.settings;
  const set = (k, v) => mutate(st => { st.settings[k] = v; });
  let body;
  switch (tab) {
    case 'general': body = (
      <>
        <Card title="Datos de la tienda">
          <div className="grid-2">
            <Field label="Nombre de la tienda"><input className="input" value={S.storeName} onChange={e => set('storeName', e.target.value)} /></Field>
            <Field label="Correo de contacto"><input className="input" value={S.email} onChange={e => set('email', e.target.value)} /></Field>
            <Field label="Moneda"><select className="input" value={S.currency} onChange={e => set('currency', e.target.value)}>{['COP', 'USD', 'MXN', 'EUR', 'ARS', 'CLP', 'PEN'].map(c => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Zona horaria"><select className="input" value={S.timezone} onChange={e => set('timezone', e.target.value)}>{['America/Bogota', 'America/Mexico_City', 'America/New_York', 'Europe/Madrid', 'America/Argentina/Buenos_Aires'].map(c => <option key={c}>{c}</option>)}</select></Field>
          </div>
        </Card>
        <BackupCard />
        <Card title="Medición (Meta y Google)">
          <p className="muted sm" style={{ marginTop: 0 }}>Pega los IDs y la tienda publicada empieza a medir visitas, productos agregados al carrito y compras. Tus propias visitas desde el panel no cuentan.</p>
          <div className="grid-2">
            <Field label="ID del Pixel de Meta" hint="Administrador de eventos de Meta → Orígenes de datos. Son solo números."><input className="input" inputMode="numeric" value={S.tracking?.metaPixel || ''} onChange={e => mutate(st => { st.settings.tracking = { ...(st.settings.tracking || {}), metaPixel: e.target.value.replace(/\D/g, '') }; })} placeholder="123456789012345" /></Field>
            <Field label="ID de Google Analytics 4" hint="Analytics → Administrar → Flujos de datos. Empieza por G-."><input className="input" value={S.tracking?.ga4 || ''} onChange={e => mutate(st => { st.settings.tracking = { ...(st.settings.tracking || {}), ga4: e.target.value.trim().toUpperCase() }; })} placeholder="G-XXXXXXXXXX" /></Field>
          </div>
        </Card>
      </>
    ); break;
    case 'pagos': body = (
      <>
      <WompiSettings />
      <Card title="Otros métodos de pago">
        <div className="row between setting-row"><div><b>Pago contra entrega</b><p className="muted sm">{S.cod?.enabled ? 'Activo. Las reglas están en «Contra entrega».' : 'Apagado'}</p></div><a className="btn" href="#/configuracion/contraentrega">Configurar</a></div>
        <div className="row between setting-row"><div><b>Transferencia bancaria</b><p className="muted sm">Activo en el checkout. El cliente ve estos datos al terminar su pedido.</p></div></div>
        <Field label="Datos para transferir" hint="Banco, tipo de cuenta, número y a nombre de quién. También sirve una llave Bre-B o tu Nequi."><input className="input" value={S.checkout?.bankInfo || ''} onChange={e => mutate(st => { st.settings.checkout = { ...(st.settings.checkout || {}), bankInfo: e.target.value }; })} placeholder="Bancolombia ahorros 000-000000-00 a nombre de …" /></Field>
      </Card>
      </>
    ); break;
    case 'checkout': {
      const ck = S.checkout || {};
      const setCk = (k, v) => mutate(st => { st.settings.checkout = { ...(st.settings.checkout || {}), [k]: v }; });
      body = (
        <>
          <Card title="Checkout a tu medida">
            <p className="muted sm">En otras plataformas personalizar el checkout suele exigir el plan más caro. Aquí viene incluido para todos.</p>
            <div className="row between setting-row"><div><b>Pedir por WhatsApp</b><p className="muted sm">Botón verde en el checkout: el pedido queda registrado en el panel y se abre el chat con el resumen listo.</p></div><Toggle checked={!!ck.whatsappOrder} onChange={v => setCk('whatsappOrder', v)} /></div>
            <Field label="Número de WhatsApp de la tienda (con indicativo, solo números)"><input className="input" value={ck.whatsapp || ''} onChange={e => setCk('whatsapp', e.target.value.replace(/[^\d]/g, ''))} placeholder="573001234567" /></Field>
            <div className="row between setting-row"><div><b>Teléfono obligatorio</b><p className="muted sm">Para coordinar la entrega.</p></div><Toggle checked={!!ck.requirePhone} onChange={v => setCk('requirePhone', v)} /></div>
            <div className="row between setting-row"><div><b>Notas del pedido</b><p className="muted sm">El cliente puede dejar indicaciones (portería, horario, regalo…).</p></div><Toggle checked={!!ck.orderNotes} onChange={v => setCk('orderNotes', v)} /></div>
            <Field label="Mensaje de confianza bajo el botón"><input className="input" value={ck.trustText || ''} onChange={e => setCk('trustText', e.target.value)} /></Field>
            <Field label="Texto extra en la página de gracias"><input className="input" value={ck.thanksText || ''} onChange={e => setCk('thanksText', e.target.value)} /></Field>
            <a className="link" href="#/tienda/checkout" target="_blank" rel="noreferrer">Ver el checkout →</a>
          </Card>
          <Card title="Datos que le pides al cliente">
            <p className="muted sm">Con el documento puedes facturar, validar contra entrega y no duplicar clientes. Pide solo lo que vas a usar: cada campo de más baja un poco la conversión.</p>
            <Field label="Documento de identidad (cédula, NIT, pasaporte…)"><select className="input" value={ck.document || 'no'} onChange={e => setCk('document', e.target.value)}><option value="no">No pedirlo</option><option value="opcional">Opcional</option><option value="obligatorio">Obligatorio</option></select></Field>
            <div className="row between setting-row"><div><b>Fecha de cumpleaños</b><p className="muted sm">Opcional para el cliente. Activa el flujo de cumpleaños con un regalo.</p></div><Toggle checked={!!ck.birthday} onChange={v => setCk('birthday', v)} /></div>
            <div className="row between setting-row"><div><b>Casillas de permiso de marketing</b><p className="muted sm">«Quiero recibir ofertas por WhatsApp» y «por correo». Sin marcar por defecto, como exige la ley de datos.</p></div><Toggle checked={ck.consent !== false} onChange={v => setCk('consent', v)} /></div>
            <p className="muted sm" style={{ margin: 0 }}>¿Más datos (talla, cómo nos conociste, empresa)? Créalos en <a className="link" href="#/apps/formularios">Apps → Formularios</a>.</p>
          </Card>
        </>
      );
      break;
    }
    case 'envios': body = <><ShippingTab /><Soon icon={Truck} title="Guías con transportadoras" text="Cotización en vivo y guía automática (Coordinadora, Servientrega, Interrapidísimo…)." /></>; break;
    case 'contraentrega': body = <CodTab />; break;
    case 'rentabilidad': {
      const P = S.profit;
      const setP = (k, v) => mutate(st => { st.settings.profit[k] = v; });
      body = (
        <Card title="Supuestos para calcular la ganancia real">
          <p className="muted sm" style={{ marginTop: 0 }}>Cada pedido muestra su ganancia: venta − costo de productos − envío que asumes − pasarela − recaudo − devoluciones esperadas.</p>
          <div className="grid-2">
            <Field label="Comisión de la pasarela (%)"><input className="input" type="number" step="0.01" value={P.gatewayPct} onChange={e => setP('gatewayPct', +e.target.value)} /></Field>
            <Field label="Comisión fija por transacción"><input className="input" type="number" value={P.gatewayFixed} onChange={e => setP('gatewayFixed', +e.target.value)} /></Field>
            <Field label="% de devoluciones en contra entrega"><input className="input" type="number" value={P.returnRatePct} onChange={e => setP('returnRatePct', +e.target.value)} /></Field>
            <Field label="Costo del flete de devolución"><input className="input" type="number" value={P.returnShippingCost} onChange={e => setP('returnShippingCost', +e.target.value)} /></Field>
          </div>
          <p className="muted sm">Las tarifas cambian: revísalas cada trimestre. La ganancia por pedido se ve en el detalle de cada pedido y el total en Medición.</p>
        </Card>
      );
      break;
    }
    case 'ia': body = <IaSettings />; break;
    case 'servidor': body = <ServerSettings />; break;
    case 'impuestos': body = (<>
      <BillingSettings />
      <Card title="Impuestos">
        <Field label="Tasa de IVA (%)"><input className="input" type="number" value={S.taxRate} onChange={e => set('taxRate', Number(e.target.value))} /></Field>
        <div className="row between setting-row"><div><b>Precios con impuestos incluidos</b><p className="muted sm">Se muestra "Incluye IVA" en el checkout</p></div><Toggle checked={S.taxIncluded} onChange={v => set('taxIncluded', v)} /></div>
      </Card>
    </>); break;
    case 'politicas': body = (<>
      <Card title="Datos del responsable (obligatorio en Colombia)">
        <p className="muted sm" style={{ marginTop: 0 }}>Salen en las páginas de Términos y Privacidad. Mientras un dato esté vacío, esa línea no aparece en la tienda.</p>
        <div className="grid-2">
          <Field label="Nombre o razón social"><input className="input" value={S.legal?.name || ''} onChange={e => mutate(st => { st.settings.legal = { ...(st.settings.legal || {}), name: e.target.value }; })} placeholder="Tu nombre completo o el de tu empresa" /></Field>
          <Field label="Documento"><div className="row" style={{ gap: 6 }}><select className="input" style={{ width: 90 }} value={S.legal?.docType || 'CC'} onChange={e => mutate(st => { st.settings.legal = { ...(st.settings.legal || {}), docType: e.target.value }; })}><option>CC</option><option>NIT</option></select><input className="input" inputMode="numeric" value={S.legal?.doc || ''} onChange={e => mutate(st => { st.settings.legal = { ...(st.settings.legal || {}), doc: e.target.value.replace(/[^\d-]/g, '') }; })} placeholder="Número" /></div></Field>
          <Field label="Dirección del taller"><input className="input" value={S.legal?.address || ''} onChange={e => mutate(st => { st.settings.legal = { ...(st.settings.legal || {}), address: e.target.value }; })} placeholder="Calle, número, barrio" /></Field>
          <Field label="Ciudad"><Combo value={S.legal?.city || 'Medellín'} options={['Medellín', 'Envigado', 'Itagüí', 'Bello', 'Sabaneta', 'Bogotá', 'Cali']} onChange={v => mutate(st => { st.settings.legal = { ...(st.settings.legal || {}), city: v }; })} ariaLabel="Ciudad" /></Field>
          <Field label="Correo para clientes"><input className="input" type="email" value={S.legal?.email || ''} onChange={e => mutate(st => { st.settings.legal = { ...(st.settings.legal || {}), email: e.target.value.trim() }; })} placeholder="hola@tutienda.com" /></Field>
          <Field label="WhatsApp de la tienda (con indicativo 57)"><input className="input" inputMode="numeric" value={S.checkout?.whatsapp || ''} onChange={e => mutate(st => { st.settings.checkout = { ...(st.settings.checkout || {}), whatsapp: e.target.value.replace(/\D/g, '').slice(0, 12) }; })} placeholder="573001234567" /></Field>
        </div>
      </Card>
      <Card title="Políticas de la tienda">
        {Object.entries(S.policies).map(([k, v]) => <Field key={k} label={k[0].toUpperCase() + k.slice(1)}><textarea className="input" rows={3} value={v} onChange={e => mutate(st => { st.settings.policies[k] = e.target.value; })} /></Field>)}
        <p className="muted sm">Estos textos los escribes tú: Nexlora no los cambia solo. Antes de vender, revísalos con tu contador o abogado.</p>
      </Card>
    </>); break;
    case 'usuarios': body = (
      <Card title="Equipo y responsables" actions={<Btn icon={Plus} onClick={() => mutate(st => { st.settings.staff.push({ name: 'Persona nueva', role: 'Ventas', email: '' }); })}>Agregar persona</Btn>}>
        <p className="muted sm">Quién atiende qué en tu tienda. Se usa para repartir conversaciones, tareas y pedidos. Hoy el panel tiene una sola cuenta con contraseña (la tuya): no compartas tu contraseña; cuando haya cuentas por persona, esta lista será la base.</p>
        {S.staff.map((u, i) => <div key={i} className="menu-row">
          <input className="input" value={u.name} onChange={e => mutate(st => { st.settings.staff[i].name = e.target.value; })} aria-label="Nombre" />
          <select className="input" value={u.role} onChange={e => mutate(st => { st.settings.staff[i].role = e.target.value; })} aria-label="Rol">{[...new Set([u.role, 'Dueño', 'Administrador', 'Ventas', 'Bodega y envíos', 'Marketing', 'Contabilidad'])].map(r => <option key={r}>{r}</option>)}</select>
          <input className="input" type="email" value={u.email || ''} placeholder="correo (opcional)" onChange={e => mutate(st => { st.settings.staff[i].email = e.target.value.trim(); })} aria-label="Correo" />
          <button className="icon-btn" disabled={S.staff.length <= 1} title="Quitar" onClick={() => mutate(st => { st.settings.staff.splice(i, 1); })}><Trash2 size={16} /></button>
        </div>)}
      </Card>
    ); break;
    case 'dominios': body = <DomainTab />; break;
    case 'mercados': body = <MarketsTab />; break;
    case 'canales': body = <ChannelSettings />; break;
    case 'notificaciones': body = <NotifySettings />; break;
    case 'nexsocial': body = <NexSocialSettings />; break;
    case 'plan': body = <Card title="Plan"><p>Estás en el <b>plan de prueba</b>. Los planes y cobros se definen más adelante.</p></Card>; break;
    default: body = null;
  }
  return (
    <div className="page">
      <PageHead title="Configuración" />
      <div className="settings">
        <nav className="settings-nav">{TABS.map(t => <a key={t.id} href={'#/configuracion/' + t.id} className={tab === t.id ? 'on' : ''}><t.icon size={16} />{t.label}</a>)}</nav>
        <div className="stack">{body}</div>
      </div>
    </div>
  );
}

// Dominio propio: guía para conectarlo a GitHub Pages (gratis, con candado https).
function DomainTab() {
  const { state, mutate } = useStore();
  const d = state.settings.domain || '';
  const clean = d.replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();
  const root = clean.replace(/^www\./, '');
  const copy = t => { try { navigator.clipboard.writeText(t); } catch { /* */ } };
  const Rec = ({ type, name, value }) => <tr><td><code>{type}</code></td><td><code>{name}</code></td><td><code>{value}</code></td><td><button className="btn sm" onClick={() => copy(value)}>Copiar</button></td></tr>;
  return <>
    <Card title="Dominio de tu tienda">
      <p className="muted">Dirección actual: <b>{location.host + location.pathname}</b> (GitHub Pages, gratis y con https).</p>
      <Field label="Tu dominio (por ejemplo tutienda.co)"><input className="input" value={d} placeholder="tutienda.co" onChange={e => mutate(st => { st.settings.domain = e.target.value.trim(); })} /></Field>
      <p className="muted sm">Escribirlo aquí no cambia nada en internet: es para que esta guía te muestre los datos exactos de tu dominio.</p>
    </Card>
    <Card title="Cómo conectarlo (unos 20 minutos)">
      <ol className="steps">
        <li><b>Compra el dominio</b> donde prefieras (por ejemplo Namecheap, GoDaddy o un proveedor .co). Cuesta más o menos lo mismo en todos; revisa el precio de renovación, no solo el del primer año.</li>
        <li><b>Crea estos registros DNS</b> en el panel de quien te vendió el dominio:
          <div className="table-wrap"><table className="table"><thead><tr><th>Tipo</th><th>Nombre</th><th>Valor</th><th /></tr></thead><tbody>
            {['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'].map(ip => <Rec key={ip} type="A" name="@" value={ip} />)}
            <Rec type="CNAME" name="www" value={location.host || 'tuusuario.github.io'} />
          </tbody></table></div>
        </li>
        <li><b>En GitHub</b>, abre el repositorio de la tienda → Settings → Pages → Custom domain, escribe <code>{root ? 'www.' + root : 'www.tutienda.co'}</code>, guarda y activa «Enforce HTTPS» cuando aparezca (puede tardar hasta un día).</li>
        <li><b>En Supabase</b> (si usas el servidor): Authentication → URL Configuration → Site URL, cambia la dirección por <code>https://{root ? 'www.' + root : 'www.tutienda.co'}/</code> para que los enlaces de los correos lleven a tu dominio.</li>
        <li><b>Prueba</b> abriendo tu dominio en el celular con los datos móviles (no el wifi de la casa) para ver lo mismo que tus clientes.</li>
      </ol>
      <p className="muted sm">Los cambios de DNS pueden tardar unas horas en verse en todo el mundo. Mientras tanto la dirección de GitHub sigue funcionando.</p>
    </Card>
  </>;
}

// Mercados: dónde vendes, en qué moneda e idioma.
function MarketsTab() {
  const m = { country: 'Colombia', language: 'Español' };
  return <>
    <Card title="Mercado principal">
      <div className="grid-2">
        <Field label="País"><input className="input" value={m.country} disabled /></Field>
        <Field label="Moneda"><input className="input" value="Peso colombiano (COP)" disabled /></Field>
        <Field label="Idioma de la tienda"><input className="input" value={m.language} disabled /></Field>
        <Field label="Formato de precios"><input className="input" value={(129900).toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })} disabled /></Field>
      </div>
      <p className="muted sm">Tus precios, envíos, contra entrega e impuestos están pensados para Colombia. Por eso país, moneda e idioma están fijos.</p>
    </Card>
    <Card title="Vender fuera de Colombia">
      <p className="muted">Hoy el checkout recibe direcciones en Colombia. Si alguien del exterior te escribe, véndele con un <a className="link" href="#/pedidos/borradores">pedido manual (borrador)</a> y cotiza el envío aparte.</p>
      <ul className="kb">
        <li><b>Pagos:</b> contra entrega solo funciona en Colombia; del exterior se paga por transferencia o en línea.</li>
        <li><b>Envío:</b> cotízalo con la transportadora antes de confirmar; los impuestos de importación los paga el cliente en su país.</li>
        <li><b>Dropshipping:</b> los proveedores internacionales (CJ, AliExpress) despachan a muchos países; revisa sus tiempos en Proveedores → Dropshipping.</li>
      </ul>
    </Card>
  </>;
}
