// Conectar la tienda con NexSocial: genera un código de un solo uso que el dueño escribe en
// NexSocial › Configuración › Tienda de Nexlora Shop. NexSocial solo lee el catálogo público.
import React, { useEffect, useState } from 'react';
import { Copy, Link2 } from 'lucide-react';
import { rpc, errText } from '../server/client.js';
import { useStore } from '../store.jsx';
import { Card, Btn } from '../ui.jsx';

export default function NexSocialSettings() {
  const { server } = useStore();
  const owner = server.mode === 'owner' && server.shop?.id;
  const [link, setLink] = useState(null);
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!link) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [link]);
  const left = link ? Math.max(0, Math.round((new Date(link.expires_at).getTime() - now) / 1000)) : 0;

  const create = async () => {
    setMsg('');
    try { setLink(await rpc('nexsocial_link_create', { p_shop: server.shop.id })); }
    catch (e) { setMsg('No se pudo: ' + errText(e)); }
  };

  return (
    <Card title={<span className="row" style={{ gap: 6 }}><Link2 size={16} /> Conectar con NexSocial</span>}>
      <p className="muted sm">Etiqueta tus productos en publicaciones de NexSocial. Quien las vea podrá abrir el producto en tu tienda o escribirte por Nexo. NexSocial no cobra ni guarda pedidos: la venta sigue aquí.</p>
      {!owner ? <p className="muted sm">Conéctate al servidor como dueño de la tienda para generar el código.</p> : <>
        <ol className="muted sm" style={{ lineHeight: 1.7, paddingLeft: 18 }}>
          <li>Toca «Generar código».</li>
          <li>En NexSocial ve a <b>Configuración › Tienda de Nexlora Shop</b> y escríbelo.</li>
          <li>El código sirve una vez y vence en 10 minutos. Generar otro anula el anterior.</li>
        </ol>
        {link && left > 0 ? (
          <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 26, letterSpacing: 4 }}>{link.code.slice(0, 5)}-{link.code.slice(5)}</span>
            <Btn icon={Copy} onClick={() => navigator.clipboard?.writeText(link.code).then(() => setMsg('Copiado.'))}>Copiar</Btn>
            <span className="muted sm">Vence en {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
          </div>
        ) : <Btn variant="primary" onClick={create}>{link ? 'Generar otro código' : 'Generar código'}</Btn>}
        {link && left === 0 && <p className="muted sm">El código venció.</p>}
      </>}
      {msg && <p className="sm" role="status">{msg}</p>}
    </Card>
  );
}
