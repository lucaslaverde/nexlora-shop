// Conectar la tienda con NexSocial: genera un código de un solo uso que el dueño escribe en
// NexSocial › Configuración › Tienda de Nexlora Shop. NexSocial lee el catálogo público y deja publicar desde Business.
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

  // ¿NexSocial ya usó el código? Mientras hay uno vivo se pregunta cada 4 s; así se sabe si de verdad quedó.
  const [linked, setLinked] = useState(null);
  const look = () => rpc('nexsocial_link_status', { p_shop: server.shop.id }).then(r => setLinked(r?.linked_at || null)).catch(() => {});
  useEffect(() => { if (owner) look(); }, [owner]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!link || left <= 0) return; const t = setInterval(look, 4000); return () => clearInterval(t); }, [link, left > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (link && linked && linked > link.since) { setLink(null); setMsg('Listo: NexSocial aceptó el código.'); } }, [linked, link]);

  const create = async () => {
    setMsg('');
    try { const l = await rpc('nexsocial_link_create', { p_shop: server.shop.id }); setLink({ ...l, since: linked || '' }); }
    catch (e) { setMsg('No se pudo: ' + errText(e)); }
  };

  return (
    <Card title={<span className="row" style={{ gap: 6 }}><Link2 size={16} /> Conectar con NexSocial</span>}>
      <p className="muted sm">Etiqueta tus productos en publicaciones de NexSocial. Quien las vea podrá abrir el producto en tu tienda o escribirte por Nexo. NexSocial no cobra ni guarda pedidos: la venta sigue aquí. También puedes <a className="link" href="business.html#/publicar" target="_blank" rel="noopener">publicar allá desde Nexlora Business</a>, a la hora que elijas.</p>
      {!owner ? <p className="muted sm">Conéctate al servidor como dueño de la tienda para generar el código.</p> : <>
        <ol className="muted sm" style={{ lineHeight: 1.7, paddingLeft: 18 }}>
          <li>Abre <a className="link" href="https://nexsocial-sigma.vercel.app/settings?section=shop" target="_blank" rel="noopener">NexSocial › Configuración › Tienda de Nexlora Shop</a> y entra con la cuenta de tu negocio.</li>
          <li>Aquí toca «Generar código» y escríbelo allá en «Código de conexión».</li>
          <li>Toca «Conectar» en NexSocial. El código sirve una vez y vence en 10 minutos.</li>
        </ol>
        <p className="sm" role="status">{linked ? <>NexSocial aceptó tu código el <b>{new Date(linked).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}</b>. Si la desconectas allá, este aviso no cambia: revísalo en NexSocial.</> : 'Sin conectar: NexSocial aún no ha usado ningún código.'}</p>
        {link && left > 0 ? (
          <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 26, letterSpacing: 4 }}>{link.code.slice(0, 5)}-{link.code.slice(5)}</span>
            <Btn icon={Copy} onClick={() => navigator.clipboard?.writeText(link.code).then(() => setMsg('Copiado.'))}>Copiar</Btn>
            <span className="muted sm">Vence en {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
          </div>
        ) : <Btn variant="primary" onClick={create}>{link ? 'Generar otro código' : 'Generar código'}</Btn>}
        {link && left === 0 && <p className="muted sm">El código venció sin usarse. Genera otro.</p>}
      </>}
      {msg && <p className="sm" role="status">{msg}</p>}
    </Card>
  );
}
