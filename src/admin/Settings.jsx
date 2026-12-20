import React from 'react';
import { Store, CreditCard, Truck, Receipt, Globe, Languages, Users, Bell, FileText, Gem, Plus, Trash2, RotateCcw, ShoppingCart, HandCoins, Calculator, Sparkles , Database } from 'lucide-react';
import ServerSettings from '../server/ServerSettings.jsx';
import NotifySettings from './NotifySettings.jsx';
import WompiSettings from './WompiSettings.jsx';
import { BillingSettings } from './Invoices.jsx';
import { IaSettings } from '../ai/IaSettings.jsx';
import { useStore, money } from '../store.jsx';
import { Card, PageHead, Field, Toggle, Btn, Soon, Combo } from '../ui.jsx';
import { ShippingTab, CodTab } from './ShippingSettings.jsx';


const TABS = [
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
  { id: 'notificaciones', label: 'Notificaciones', icon: Bell },
  { id: 'politicas', label: 'Políticas', icon: FileText },
  { id: 'plan', label: 'Plan', icon: Gem },
];


export default function SettingsPage({ tab }) {
  const { state, mutate, reset } = useStore();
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
        <Card title="Datos de prueba"><div className="row between"><p className="muted">Vuelve a cargar los datos de prueba de {state.settings.storeName}. Borra todo lo que hayas cambiado en esta tienda.</p><Btn icon={RotateCcw} variant="danger" onClick={() => confirm('¿Restablecer todos los datos de prueba?') && reset()}>Restablecer</Btn></div></Card>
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
        <Soon title="Generar políticas con IA" text="Textos legales base según tu país." />
      </Card>
    </>); break;
    case 'usuarios': body = (
      <Card title="Usuarios y permisos">
        {S.staff.map((u, i) => <div key={i} className="row between setting-row"><b>{u.name}</b><span className="muted">{u.role}</span></div>)}
        <Soon icon={Users} title="Invitar equipo" text="Roles con permisos por sección (pedidos, productos, editor)." />
      </Card>
    ); break;
    case 'dominios': body = <Card title="Dominios"><p className="muted">Dirección actual: la de GitHub Pages de esta prueba.</p><Soon icon={Globe} title="Conectar o comprar un dominio" text="tutienda.com con certificado SSL automático." /></Card>; break;
    case 'mercados': body = <Card title="Mercados e idiomas"><Soon icon={Languages} title="Vender en varios países" text="Precios por país, monedas y tienda traducida." /></Card>; break;
    case 'notificaciones': body = <NotifySettings />; break;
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
