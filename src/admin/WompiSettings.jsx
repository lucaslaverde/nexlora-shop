// Configuración → Pagos → Wompi. La llave pública va en el documento de la tienda (es pública);
// los dos secretos van a shop_secrets (solo escritura): nadie los vuelve a leer desde el navegador.
import React, { useEffect, useState } from 'react';
import { CreditCard, Copy, KeyRound } from 'lucide-react';
import { rpc, errText, getConfig } from '../server/client.js';
import { useStore } from '../store.jsx';
import { Card, Field, Toggle, Btn, Badge } from '../ui.jsx';
import { wompiMode } from '../commerce/wompi.js';

const SECRETS = [
  { name: 'wompi_integrity', label: 'Secreto de integridad', prefix: '_integrity_', hint: 'Empieza por test_integrity_ (pruebas) o prod_integrity_ (producción).' },
  { name: 'wompi_events', label: 'Secreto de eventos', prefix: '_events_', hint: 'Empieza por test_events_ o prod_events_. Con él comprobamos que cada aviso de pago viene de verdad de Wompi.' },
];

export default function WompiSettings() {
  const { state, mutate, server } = useStore();
  const owner = server.mode === 'owner' && server.shop?.id;
  const w = state.settings.payments?.wompi || {};
  const mode = wompiMode(w.publicKey);
  const [status, setStatus] = useState(null);
  const [vals, setVals] = useState({});
  const [msg, setMsg] = useState('');
  const set = patch => mutate(st => { st.settings.payments = { ...(st.settings.payments || {}) }; st.settings.payments.wompi = { ...(st.settings.payments.wompi || {}), ...patch }; });
  const load = () => rpc('shop_secret_status', { p_shop: server.shop.id }).then(setStatus).catch(() => {});
  useEffect(() => { if (owner) load(); }, [owner]);

  const save = async (name, value = vals[name] || '') => {
    setMsg('Guardando…');
    try { await rpc('set_shop_secret', { p_shop: server.shop.id, p_name: name, p_value: value }); setVals(v => ({ ...v, [name]: '' })); await load(); setMsg(value ? 'Guardado en el servidor.' : 'Borrado.'); }
    catch (e) { setMsg('No se pudo: ' + errText(e)); }
  };
  const cfg = getConfig();
  const hook = owner && cfg?.url ? `${cfg.url.replace(/\/$/, '')}/functions/v1/wompi?tienda=${server.shop.slug}` : '';
  // El secreto guardado debe ser del mismo ambiente que la llave pública (la pista muestra solo el final).
  const ready = !!(mode && status?.wompi_integrity?.set && status?.wompi_events?.set);
  const keyErr = w.publicKey && !mode ? 'La llave pública empieza por pub_test_ o pub_prod_. (La que empieza por prv_ es privada: no la pegues aquí.)' : '';

  return (
    <Card title={<span className="row" style={{ gap: 6 }}><CreditCard size={16} /> Pagos en línea con Wompi</span>}>
      <div className="row between setting-row">
        <div>
          <b>Cobrar con tarjeta, PSE, Nequi y Bancolombia</b>
          <p className="muted sm">El cliente paga en la página segura de Wompi (Bancolombia) y vuelve a tu tienda. El pedido se marca como pagado solo cuando Wompi lo confirma con un aviso firmado, aunque tengas el panel cerrado.</p>
        </div>
        <Toggle checked={!!w.enabled} disabled={!owner} onChange={v => set({ enabled: v })} />
      </div>
      {!owner && <p className="muted sm">Se configura con la tienda conectada al servidor (Configuración → Servidor). En la demo no hay cobros reales.</p>}
      {owner && <>
        <div className="row" style={{ gap: 8, margin: '4px 0 12px' }}>
          {mode === 'test' && <Badge tone="yellow">Modo pruebas: no se cobra plata real</Badge>}
          {mode === 'prod' && <Badge tone="green">Producción: cobros reales</Badge>}
          {w.enabled && ready && <Badge tone="green">Listo en el checkout</Badge>}
          {w.enabled && !ready && <Badge tone="gray">Falta completar los pasos</Badge>}
        </div>
        <ol className="muted sm" style={{ lineHeight: 1.7, paddingLeft: 18 }}>
          <li>Crea tu cuenta en <a className="link" href="https://comercios.wompi.co/" target="_blank" rel="noopener">comercios.wompi.co</a> (con tu cédula o NIT y una cuenta bancaria a tu nombre).</li>
          <li>En Wompi entra a <b>Desarrolladores</b>. Arriba eliges <b>Sandbox</b> (pruebas) o <b>Producción</b>. Empieza con pruebas.</li>
          <li>Copia la <b>llave pública</b> y los secretos de <b>integridad</b> y de <b>eventos</b> del mismo ambiente, y pégalos abajo.</li>
          <li>En Wompi, en <b>URL de eventos</b>, pega la dirección de abajo y guarda.</li>
          <li>Haz una compra de prueba en tu tienda publicada con la tarjeta de pruebas de Wompi (4242 4242 4242 4242). Cuando todo funcione, repite los pasos 3 y 4 con las llaves de Producción.</li>
        </ol>
        <Field label="Llave pública" hint="Empieza por pub_test_ o pub_prod_. Es pública: va en la tienda.">
          <input className="input mono" value={w.publicKey || ''} placeholder="pub_test_…" onChange={e => set({ publicKey: e.target.value.trim() })} />
        </Field>
        {keyErr && <p className="sf-err sm" role="alert" style={{ color: 'var(--danger, #c0392b)' }}>{keyErr}</p>}
        {SECRETS.map(s => {
          const st = status?.[s.name];
          return (
            <Field key={s.name} label={<span className="row" style={{ gap: 6 }}><KeyRound size={14} /> {s.label}{st?.set ? <span className="muted sm"> · guardado ({st.hint})</span> : ''}</span>} hint={s.hint}>
              <div className="row" style={{ gap: 8 }}>
                <input className="input mono" type="password" autoComplete="off" value={vals[s.name] || ''} placeholder={st?.set ? 'Pega uno nuevo para cambiarlo' : `${mode || 'test'}${s.prefix}…`} onChange={e => setVals(v => ({ ...v, [s.name]: e.target.value.trim() }))} />
                <Btn onClick={() => save(s.name)} disabled={!vals[s.name]}>Guardar</Btn>
                {st?.set && <Btn variant="danger" onClick={() => confirm(`¿Borrar el ${s.label.toLowerCase()}? Los pagos en línea dejan de funcionar.`) && save(s.name, '')}>Borrar</Btn>}
              </div>
            </Field>
          );
        })}
        <Field label="URL de eventos (pégala en Wompi)" hint="Sin esto, Wompi no puede avisarnos y los pedidos se quedan sin marcar como pagados.">
          <div className="row" style={{ gap: 8 }}>
            <input className="input mono" readOnly value={hook} onFocus={e => e.target.select()} />
            <Btn icon={Copy} onClick={() => { navigator.clipboard?.writeText(hook); setMsg('Dirección copiada.'); }}>Copiar</Btn>
          </div>
        </Field>
        <p className="muted sm">El stock queda separado desde que el cliente hace el pedido. Si no paga, cancela el pedido para liberarlo.</p>
        {msg && <p className="muted sm" role="status">{msg}</p>}
      </>}
    </Card>
  );
}
