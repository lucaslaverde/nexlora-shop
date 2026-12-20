import React from 'react';
import { Store, CreditCard, Truck, Receipt, Globe, Languages, Users, Bell, FileText, Gem, Plus, Trash2, RotateCcw, ShoppingCart, HandCoins, Calculator, Sparkles , Database } from 'lucide-react';
import ServerSettings from '../server/ServerSettings.jsx';
import NotifySettings from './NotifySettings.jsx';
import WompiSettings from './WompiSettings.jsx';
import AboutPhotos from './AboutPhotos.jsx';
import { BillingSettings } from './Invoices.jsx';
import { IaSettings } from '../ai/IaSettings.jsx';
import { DEPARTAMENTOS } from '../seed2.js';
import { useStore, money } from '../store.jsx';
import { uid } from '../seed.js';
import { Card, PageHead, Field, Toggle, Btn, Soon, Combo } from '../ui.jsx';

const DAYS = ['1 día hábil', '1-2 días hábiles', '2-3 días hábiles', '2-4 días hábiles', '3-4 días hábiles', '3-5 días hábiles', '4-6 días hábiles', '5-8 días hábiles', '6-10 días hábiles'];
const HOURS = Array.from({ length: 24 }, (_, h) => [h, `${h % 12 || 12}:00 ${h < 12 ? 'a. m.' : 'p. m.'}`]);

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

const CARRIERS = ['Coordinadora', 'Servientrega', 'Interrapidísimo', 'TCC', 'Deprisa', 'Envía (la más barata)', '99 Minutos', 'FedEx'];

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
        {S.print3d && <AboutPhotos />}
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
    case 'envios': {
      const sh = S.shipping;
      const setSh = fn => mutate(st => fn(st.settings.shipping));
      const used = new Set(sh.zones.flatMap(z => z.departments));
      // Precio al cliente = lo que cobra la transportadora + tu manejo (empaque, ir a la oficina…).
      const H = Number(sh.handling ?? 0);
      const reprice = x => { const h = Number(x.handling ?? 0); for (const z of x.zones) if (z.carrierCost != null && z.carrierCost !== '') z.price = Number(z.carrierCost) + h; if (x.restCarrierCost != null && x.restCarrierCost !== '') x.restPrice = Number(x.restCarrierCost) + h; };
      body = (
        <>
          <Card title="Envío por departamento" actions={<Btn icon={Plus} onClick={() => setSh(x => x.zones.push({ id: uid('z'), name: 'Nueva zona', departments: [], price: 15000, days: '2-4 días' }))}>Agregar zona</Btn>}>
            <p className="muted sm" style={{ marginTop: 0 }}>La tienda, el carrito, el checkout y el asistente de chat cobran exactamente lo mismo, porque leen esta misma tabla. Cambias una tarifa aquí y cambia en todas partes.</p>
            <div className="ship-handling">
              <Field label="Tu manejo por envío (se suma a la tarifa de la transportadora)" hint="Empaque, cinta, ir a la oficina. Ej.: $2.000."><input className="input" type="number" min="0" value={sh.handling ?? ''} placeholder="2000" onChange={e => setSh(x => { x.handling = e.target.value === '' ? 0 : +e.target.value; reprice(x); })} /></Field>
              <p className="muted sm">Cotiza lo que te cobra cada transportadora en <a className="link" href="https://envia.com/es-CO/cotizador" target="_blank" rel="noreferrer">envia.com</a> (compara Coordinadora, Servientrega, Interrapidísimo, TCC, Deprisa y FedEx) y pon aquí la recomendada de cada zona.</p>
            </div>
            <div className="zone-cols muted sm"><span>Zona</span><span>Transportadora</span><span>Le cuesta a la tienda</span><span>Cobras al cliente</span><span>Entrega</span><span /></div>
            {sh.zones.map((z, i) => (
              <div key={z.id} className="zone">
                <div className="zone-h ship">
                  <input className="input" value={z.name} onChange={e => setSh(x => { x.zones[i].name = e.target.value; })} aria-label="Nombre de la zona" />
                  <select className="input" value={z.carrier || ''} onChange={e => setSh(x => { x.zones[i].carrier = e.target.value; })} aria-label="Transportadora recomendada"><option value="">—</option>{CARRIERS.map(c => <option key={c}>{c}</option>)}</select>
                  <input className="input" type="number" value={z.carrierCost ?? ''} placeholder="Tarifa" onChange={e => setSh(x => { x.zones[i].carrierCost = e.target.value === '' ? null : +e.target.value; reprice(x); })} aria-label="Lo que cobra la transportadora" />
                  <input className="input" type="number" value={z.price} disabled={z.carrierCost != null} title={z.carrierCost != null ? `Tarifa ${z.carrierCost} + manejo ${H}` : ''} onChange={e => setSh(x => { x.zones[i].price = +e.target.value; })} aria-label="Precio" />
                  <Combo value={z.days} options={DAYS} onChange={v => setSh(x => { x.zones[i].days = v; })} placeholder="Elige o escribe" ariaLabel="Tiempo de entrega" />
                  <button className="icon-btn" onClick={() => setSh(x => { x.zones.splice(i, 1); })} aria-label="Quitar zona"><Trash2 size={15} /></button>
                </div>
                <div className="chips" style={{ margin: '6px 0 0' }}>{DEPARTAMENTOS.filter(d => z.departments.includes(d) || !used.has(d)).map(d => <button key={d} className={z.departments.includes(d) ? 'on' : ''} onClick={() => setSh(x => { const zz = x.zones[i]; zz.departments = zz.departments.includes(d) ? zz.departments.filter(y => y !== d) : [...zz.departments, d]; })}>{d}</button>)}</div>
                {sh.freeFrom > 0 && <label className="row muted sm" style={{ gap: 6, marginTop: 6 }}><input type="checkbox" checked={!!z.noFree} onChange={e => setSh(x => { x.zones[i].noFree = e.target.checked; })} /> Sin envío gratis en esta zona (el envío cuesta demasiado)</label>}
              </div>
            ))}
            <div className="grid-3" style={{ marginTop: 12 }}>
              <Field label="Resto del país · tarifa transportadora"><input className="input" type="number" value={sh.restCarrierCost ?? ''} placeholder="Tarifa" onChange={e => setSh(x => { x.restCarrierCost = e.target.value === '' ? null : +e.target.value; reprice(x); })} /></Field>
              <Field label="Resto del país · cobras al cliente"><input className="input" type="number" value={sh.restPrice} disabled={sh.restCarrierCost != null} onChange={e => setSh(x => { x.restPrice = +e.target.value; })} /></Field>
              <Field label="Tiempo resto del país"><Combo value={sh.restDays} options={DAYS} onChange={v => setSh(x => { x.restDays = v; })} ariaLabel="Tiempo resto del país" /></Field>
              <Field label="Envío gratis desde (vacío = nunca)"><input className="input" type="number" value={sh.freeFrom || ''} onChange={e => setSh(x => { x.freeFrom = e.target.value ? +e.target.value : null; })} /></Field>
              <Field label="Hora de corte (pedidos antes salen hoy)"><select className="input" value={sh.cutoffHour ?? 14} onChange={e => setSh(x => { x.cutoffHour = +e.target.value; })}>{HOURS.map(([h, l]) => <option key={h} value={h}>{l}</option>)}</select></Field>
            </div>
            <div className="row between setting-row"><div><b>Recoger en tienda</b><p className="muted sm">{sh.pickup?.name}</p></div><Toggle checked={!!sh.pickup?.enabled} onChange={v => setSh(x => { x.pickup.enabled = v; })} /></div>
          </Card>
          <Soon icon={Truck} title="Guías con transportadoras" text="Cotización en vivo y guía automática (Coordinadora, Servientrega, Interrapidísimo…)." />
        </>
      );
      break;
    }
    case 'contraentrega': {
      const c = S.cod;
      const setC = fn => mutate(st => fn(st.settings.cod));
      body = (
        <Card title="Pago contra entrega">
          <div className="row between setting-row"><div><b>Ofrecer contra entrega</b><p className="muted sm">Cada pedido entra como «por confirmar», con su nivel de riesgo, y el flujo le manda la plantilla de confirmación.</p></div><Toggle checked={c.enabled} onChange={v => setC(x => { x.enabled = v; })} /></div>
          <div className="grid-2">
            <Field label="Monto máximo del pedido"><input className="input" type="number" value={c.maxTotal || ''} onChange={e => setC(x => { x.maxTotal = +e.target.value || null; })} /></Field>
            <Field label="Lo que te cobra la transportadora por recaudar"><input className="input" type="number" value={c.feeToStore} onChange={e => setC(x => { x.feeToStore = +e.target.value; })} /></Field>
          </div>
          <Field label="Departamentos SIN contra entrega">
            <div className="chips" style={{ margin: 0 }}>{DEPARTAMENTOS.map(d => <button key={d} className={c.blockedDepartments.includes(d) ? 'on' : ''} onClick={() => setC(x => { x.blockedDepartments = x.blockedDepartments.includes(d) ? x.blockedDepartments.filter(y => y !== d) : [...x.blockedDepartments, d]; })}>{d}</button>)}</div>
          </Field>
          <Field label="Mensaje para confirmar por WhatsApp" hint="Variables: {{nombre}} {{tienda}} {{pedido}} {{total}} {{ciudad}}"><textarea className="input" rows={3} value={c.confirmTemplate} onChange={e => setC(x => { x.confirmTemplate = e.target.value; })} /></Field>
          <p className="muted sm">Confirmar antes de despachar es lo que más baja las devoluciones. El riesgo de cada pedido sale de señales simples: cliente nuevo, rechazos anteriores, celular o dirección incompletos, monto muy alto y hora del pedido.</p>
        </Card>
      );
      break;
    }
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
