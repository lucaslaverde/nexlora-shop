// Canales de venta: el catálogo de la tienda para Google (Shopping y anuncios), Meta (Facebook e
// Instagram Shopping) y TikTok Shop. Con la tienda en el servidor, la URL del catálogo se actualiza
// sola (la Edge Function «feed» lee lo publicado); en la demo se puede descargar el archivo.
import React, { useState, useMemo, useEffect } from 'react';
import { ShoppingBag, Copy, Download, AlertTriangle } from 'lucide-react';
import { useStore } from '../store.jsx';
import { getConfig } from '../server/client.js';
import { publicDoc } from '../server/sync.js';
import { feedItems, feedXml, feedCsv } from '../../supabase/functions/_shared/feed.js';
import { Card, Btn, Badge } from '../ui.jsx';

export const feedUrl = (srvUrl, slug, csv) => srvUrl && slug ? `${srvUrl.replace(/\/+$/, '')}/functions/v1/feed?tienda=${encodeURIComponent(slug)}${csv ? '&formato=csv' : ''}` : '';

const PLATFORMS = [
  { name: 'Google Merchant Center', where: 'Productos → Agregar productos → Archivo → «Agregar URL del archivo» (programar cada día).', fmt: 'xml' },
  { name: 'Meta (Facebook e Instagram)', where: 'Commerce Manager → Catálogo → Fuentes de datos → Feed de datos → URL programada.', fmt: 'csv' },
  { name: 'TikTok Shop / Catálogo de anuncios', where: 'TikTok Ads Manager → Activos → Catálogos → Agregar productos → Fuente de datos (URL).', fmt: 'xml' },
];

export default function SalesChannels() {
  const { state, server } = useStore();
  const [msg, setMsg] = useState('');
  const slug = server?.shop?.slug || '';
  const owner = server?.mode === 'owner' && !!slug;
  const srv = owner ? getConfig()?.url : '';
  // El enlace automático solo se muestra si la función «feed» ya responde en tu servidor.
  const [viva, setViva] = useState(false);
  useEffect(() => { if (!owner || !srv) return; let on = true; fetch(feedUrl(srv, slug), { method: 'HEAD' }).then(r => on && setViva(r.ok)).catch(() => {}); return () => { on = false; }; }, [owner, srv, slug]);
  const { items, skipped } = useMemo(() => {
    try { return feedItems(publicDoc(state), {}, { slug: slug || 'mi-tienda', base: state.settings.storeUrl }); } catch { return { items: [], skipped: [] }; }
  }, [state, slug]);
  const sinCodigo = items.filter(i => !i.identifier_exists).length;
  const copy = u => { try { navigator.clipboard.writeText(u); setMsg('Copiado: ' + u); } catch { setMsg(u); } };
  const download = fmt => {
    const body = fmt === 'csv' ? feedCsv(items) : feedXml(items, { title: state.settings.storeName, link: state.settings.storeUrl || '' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([fmt === 'csv' ? '\uFEFF' + body : body], { type: fmt === 'csv' ? 'text/csv' : 'application/xml' }));
    a.download = `catalogo-${slug || 'tienda'}.${fmt}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  return (
    <Card title="Vende en Google, Instagram y TikTok" actions={<Badge tone={items.length ? 'green' : 'gray'}>{items.length} productos listos</Badge>}>
      <p className="muted sm" style={{ marginTop: 0 }}>Tu catálogo en el formato que leen Google, Meta y TikTok: precio, oferta, fotos, stock y enlace directo a cada producto. {viva ? 'El enlace se actualiza solo cada vez que publicas.' : owner ? 'El enlace automático aún no está encendido: descarga el archivo y súbelo a cada plataforma.' : 'Conecta la tienda al servidor para tener una URL que se actualiza sola; mientras tanto puedes descargar el archivo.'}</p>
      {viva && <div className="feed-urls">
        {PLATFORMS.map(p => { const u = feedUrl(srv, slug, p.fmt === 'csv'); return (
          <div key={p.name} className="menu-row" style={{ alignItems: 'flex-start', gap: 8 }}>
            <ShoppingBag size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1, minWidth: 0 }}><b>{p.name}</b><div className="muted sm">{p.where}</div><code className="sm" style={{ wordBreak: 'break-all' }}>{u}</code></div>
            <Btn icon={Copy} onClick={() => copy(u)}>Copiar</Btn>
          </div>
        ); })}
      </div>}
      <div className="row"><Btn icon={Download} onClick={() => download('xml')} disabled={!items.length}>Descargar XML</Btn><Btn icon={Download} onClick={() => download('csv')} disabled={!items.length}>Descargar CSV</Btn></div>
      {sinCodigo > 0 && <p className="muted sm"><b>{sinCodigo}</b> de otra marca sin código de barras: Google los muestra menos. Escríbelo en cada producto.</p>}
      {!!skipped.length && <div className="muted sm" style={{ marginTop: 8 }}>
        <p style={{ margin: '4px 0' }}><AlertTriangle size={14} style={{ verticalAlign: '-2px' }} /> <b>{skipped.length}</b> {skipped.length === 1 ? 'producto no entra' : 'productos no entran'} al catálogo:</p>
        <ul style={{ margin: 0 }}>{skipped.slice(0, 8).map(s => <li key={s.id}>{s.title || s.id}: {s.why}</li>)}{skipped.length > 8 && <li>y {skipped.length - 8} más</li>}</ul>
      </div>}
      {msg && <p className="muted sm" style={{ wordBreak: 'break-all' }}>{msg}</p>}
      <p className="muted sm">Aparecer en los catálogos es gratis; los anuncios se pagan aparte. Usa fotos propias o con permiso: pueden rechazar las de otros. El envío y la devolución se configuran una vez en cada plataforma. Google pide verificar la dirección de la tienda (mejor con dominio propio).</p>
    </Card>
  );
}
