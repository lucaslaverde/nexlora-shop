// Configuración → Servidor: conectar Supabase, ver el estado y compartir el enlace de la tienda.
import React, { useState } from 'react';
import { Database, Copy, LogOut, ShieldCheck, ExternalLink, Check } from 'lucide-react';
import { useStore } from '../store.jsx';
import { getConfig, saveConfig, setOwnerWanted, sb, publicLink, errText } from './client.js';
import { Card, Btn, Field, Badge } from '../ui.jsx';

export default function ServerSettings() {
  const { server } = useStore();
  const cfg = getConfig();
  const [f, setF] = useState({ url: cfg?.url || '', key: cfg?.key || '' });
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState('');
  const copySql = async () => { const m = await import('../../supabase/schema.sql?raw'); await navigator.clipboard?.writeText(m.default); setCopied('sql'); setTimeout(() => setCopied(''), 2500); };
  const site = location.origin + location.pathname;
  const copySite = async () => { await navigator.clipboard?.writeText(site); setCopied('site'); setTimeout(() => setCopied(''), 2500); };
  const connect = async () => {
    setMsg('');
    const url = f.url.trim().replace(/\/+$/, ''); const key = f.key.trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url)) return setMsg('La URL debe verse así: https://abcdxyz.supabase.co');
    if (/^sb_secret_/.test(key)) return setMsg('Esa es la clave SECRETA: no la pegues aquí ni la compartas. Usa la «publishable».');
    if (!/^(sb_publishable_|eyJ)/.test(key)) return setMsg('Usa la clave «publishable» (empieza por sb_publishable_) o la «anon». Nunca la secreta.');
    try {
      const r = await fetch(url + '/rest/v1/rpc/get_storefront', { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json', ...(key.startsWith('eyJ') ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify({ p_slug: '__prueba__' }) });
      if (r.status === 404) return setMsg('Conecta, pero falta instalar la base de datos: corre supabase/schema.sql en el SQL Editor.');
      if (!r.ok) return setMsg('El servidor respondió ' + r.status + '. Revisa la URL y la clave.');
    } catch (e) { return setMsg(errText(e)); }
    saveConfig({ url, key }); setOwnerWanted(true); location.reload();
  };
  const link = server.shop ? publicLink(server.shop.slug) : '';
  return (
    <>
      <Card title="Servidor y base de datos" actions={<Badge tone={server.mode === 'owner' ? 'green' : 'gray'}>{server.mode === 'owner' ? 'conectado' : 'modo demo'}</Badge>}>
        {server.mode === 'owner' ? (
          <>
            <p className="muted sm" style={{ marginTop: 0 }}>Tu tienda <b>{server.shop?.name}</b> se guarda en el servidor. Sesión: <b>{server.email}</b>. {server.saving ? 'Guardando…' : server.savedAt ? 'Todo guardado.' : ''}</p>
            {server.error && <p className="ai-err">⚠️ {server.error}</p>}
            <Field label="Enlace de tu tienda para clientes"><div className="row"><input className="input" readOnly value={link} onFocus={e => e.target.select()} /><Btn icon={Copy} onClick={() => navigator.clipboard?.writeText(link)}>Copiar</Btn></div></Field>
            <p className="muted sm">Los pedidos, juegos y reseñas de ese enlace llegan aquí solos (se revisa cada 15 segundos).</p>
            <div className="row">
              <Btn icon={LogOut} onClick={async () => { await (await sb()).auth.signOut(); location.reload(); }}>Cerrar sesión</Btn>
              <Btn onClick={() => { setOwnerWanted(false); location.href = location.pathname + '?demo'; }}>Usar el modo demo en este navegador</Btn>
            </div>
          </>
        ) : (
          <>
            <p className="muted sm" style={{ marginTop: 0 }}>Ahora todo vive en este navegador. Conecta un proyecto de <b>Supabase</b> para tener cuentas con contraseña, pedidos reales que te llegan desde cualquier teléfono y datos guardados en la nube.</p>
            <div className="free-box">
              <b>¿Es gratis?</b>
              <p>Sí. El plan gratis de Supabase no pide tarjeta, así que no te pueden cobrar sin que tú lo decidas. Incluye 2 proyectos, 500 MB de base de datos (decenas de miles de pedidos) y 1 GB de archivos. La única condición: si pasan 7 días sin que nadie use la tienda, el proyecto se pausa (no se borra) y se reactiva con un clic. Dejé listo un aviso automático en GitHub que la mantiene despierta.</p>
            </div>
            <ol className="muted sm steps setup-steps">
              <li><b>Crea el proyecto.</b> Entra a supabase.com con tu cuenta de GitHub, elige el plan <b>Free</b> y crea un proyecto llamado «nexlora-shop», región <b>São Paulo</b> (la más cercana). Guarda la contraseña de la base de datos en un lugar seguro. <a className="link" href="https://supabase.com/dashboard/new" target="_blank" rel="noreferrer">Abrir Supabase <ExternalLink size={12} /></a></li>
              <li><b>Instala la base de datos.</b> Copia la instalación, abre <b>SQL Editor → New query</b>, pégala y dale <b>Run</b>. Debe decir «Success». <Btn icon={copied === 'sql' ? Check : Copy} onClick={copySql}>{copied === 'sql' ? 'Copiado' : 'Copiar instalación'}</Btn></li>
              <li><b>Permite el enlace de tu tienda.</b> En <b>Authentication → URL Configuration</b>, en «Site URL» pega <code>{site}</code> <Btn icon={copied === 'site' ? Check : Copy} onClick={copySite}>{copied === 'site' ? 'Copiado' : 'Copiar'}</Btn></li>
              <li><b>Conecta.</b> En <b>Project Settings → API Keys</b> copia la <b>URL</b> del proyecto y la clave <b>publishable</b> (empieza por <code>sb_publishable_</code>) y pégalas aquí. La <b>secret</b> nunca va aquí.</li>
              <li><b>Crea tu cuenta y tu tienda.</b> Al conectar te pide correo y contraseña; luego eliges nombre, enlace y si empiezas vacía o con los datos de una plantilla.</li>
            </ol>
            <div className="grid-2">
              <Field label="URL del proyecto"><input className="input" placeholder="https://abcdxyz.supabase.co" value={f.url} onChange={e => setF({ ...f, url: e.target.value })} /></Field>
              <Field label="Clave publishable"><input className="input" placeholder="sb_publishable_…" value={f.key} onChange={e => setF({ ...f, key: e.target.value })} /></Field>
            </div>
            {msg && <p className="ai-err">⚠️ {msg}</p>}
            <div className="row end"><Btn variant="primary" icon={Database} onClick={connect}>Conectar y entrar</Btn></div>
          </>
        )}
      </Card>
      <Card title="Qué protege el servidor">
        <ul className="muted sm steps">
          <li><ShieldCheck size={14} /> Solo tú (con tu contraseña) ves y cambias tu panel; otra cuenta no puede ni leerlo.</li>
          <li><ShieldCheck size={14} /> El precio de cada pedido lo calcula el servidor: si alguien cambia un precio en su navegador, no le sirve.</li>
          <li><ShieldCheck size={14} /> El stock se descuenta en el servidor: dos personas no pueden comprar la última unidad.</li>
          <li><ShieldCheck size={14} /> Los códigos de descuento nunca se publican; los personales y de juegos solo los usa su dueño, una vez.</li>
          <li><ShieldCheck size={14} /> Límites contra abuso: pedidos repetidos, premios y reseñas.</li>
        </ul>
      </Card>
    </>
  );
}
