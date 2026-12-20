import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Trash2, Server } from 'lucide-react';
import { getKey, setKey, testKey, AI_MODEL, useAiStatus, moveKeyToServer, removeServerKey } from './claude.js';
import { useAi, AiButton, AiError } from './AiBits.jsx';
import { Card, Field, Btn, Badge } from '../ui.jsx';

export function IaSettings() {
  const st = useAiStatus();
  const [k, setK] = useState(getKey());
  const [ok, setOk] = useState('');
  const ai = useAi();
  const saved = st.local;
  const masked = saved ? getKey().slice(0, 10) + '…' + getKey().slice(-4) : '';
  return (
    <>
      <Card title="IA de Nexlora (Claude)" actions={st.server || saved ? <Badge tone="green">conectada</Badge> : <Badge>sin conectar</Badge>}>
        <p className="muted sm" style={{ marginTop: 0 }}>Con tu clave de Claude se activan: crear secciones y páginas completas desde una descripción, escribir descripciones y SEO de productos, armar segmentos en lenguaje normal, preguntarle a tus datos y sugerir respuestas en los chats. Modelo: <b className="mono">{AI_MODEL}</b>.</p>
        {st.server ? (
          <div className="row between setting-row"><div><b className="mono">sk-ant-…{String(st.hint).replace('…', '')}</b><p className="muted sm">Guardada en tu servidor. Nadie la puede leer desde el navegador.</p></div>
            <div className="row"><AiButton busy={ai.busy} onClick={async () => { const r = await ai.run(testKey); if (r) setOk('Conexión correcta ✓'); }}>Probar conexión</AiButton>
              <Btn icon={Trash2} variant="danger" onClick={() => ai.run(async () => { await removeServerKey(); setOk('Clave borrada del servidor.'); return true; })}>Quitar clave</Btn></div></div>
        ) : saved ? (
          <div className="row between setting-row"><div><b className="mono">{masked}</b><p className="muted sm">Guardada solo en este navegador.</p></div>
            <div className="row"><AiButton busy={ai.busy} onClick={async () => { const r = await ai.run(testKey); if (r) setOk('Conexión correcta ✓'); }}>Probar conexión</AiButton>
              <Btn icon={Trash2} variant="danger" onClick={() => { setKey(''); setK(''); setOk(''); }}>Quitar clave</Btn></div></div>
        ) : (
          <>
            <Field label="Clave de la API de Claude" hint="La consigues en platform.claude.com → API keys. Empieza por sk-ant-."><input className="input mono" type="password" autoComplete="off" value={k} onChange={e => setK(e.target.value)} placeholder="sk-ant-…" /></Field>
            <div className="row"><Btn icon={KeyRound} variant="primary" disabled={!k.trim().startsWith('sk-ant-')} onClick={() => { setKey(k); }}>Guardar en este navegador</Btn></div>
          </>
        )}
        {ok && <p className="ok-msg">{ok}</p>}
        <AiError error={ai.error} />
      </Card>
      {st.shopId && saved && !st.server && (
        <Card title="Más seguro: guardar la clave en el servidor">
          <p className="muted sm" style={{ marginTop: 0 }}>La clave sale de este navegador y la usa solo tu servidor (Supabase). Necesita que el SQL nuevo esté corrido y la función «ia» publicada; si falta algo, te lo dice y la IA sigue funcionando como ahora.</p>
          <AiButton busy={ai.busy} onClick={async () => { const r = await ai.run(async () => { await moveKeyToServer(); return true; }); if (r) { setK(''); setOk('La clave quedó en el servidor y se borró de este navegador.'); } }}><Server size={14} /> Pasar la clave al servidor</AiButton>
        </Card>
      )}
      <Card title="Seguridad de la clave">
        <ul className="kb">
          <li><ShieldCheck size={14} /> {st.server ? <>La clave está <b>en tu servidor</b>: el navegador nunca la ve y cada uso tiene tope (30 por hora, 200 por día).</> : <>La clave se guarda <b>solo en este navegador</b> (no en el código, no en GitHub, no en los datos de la tienda) y se usa solo en el panel. La tienda pública nunca la ve.</>}</li>
          <li>Crea en Anthropic una clave <b>solo para Nexlora</b> y ponle un <b>límite de gasto mensual</b> en la consola.</li>
          <li>Cada uso tiene un costo pequeño en tu cuenta de Anthropic. Las tareas usan poco esfuerzo; crear una página completa es lo más costoso.</li>
        </ul>
      </Card>
    </>
  );
}
