import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { useAiStatus, saveKey, removeKey, testKey, AI_MODEL } from './claude.js';
import { useAi, AiButton, AiError } from './AiBits.jsx';
import { Card, Field, Btn, Badge } from '../ui.jsx';

export function IaSettings() {
  const st = useAiStatus();
  const [k, setK] = useState('');
  const [ok, setOk] = useState('');
  const [saving, setSaving] = useState(false);
  const ai = useAi();
  const valid = /^sk-ant-[A-Za-z0-9_-]+$/.test(k.trim());
  const save = async v => {
    setSaving(true); setOk(''); ai.setError('');
    try { await (v ? saveKey(v) : removeKey()); setK(''); setOk(v ? 'Clave guardada en el servidor.' : 'Clave borrada del servidor.'); }
    catch (e) { ai.setError(e.message || String(e)); }
    setSaving(false);
  };
  return (
    <>
      <Card title="IA de Nexlora (Claude)" actions={st.ready ? <Badge tone="green">conectada</Badge> : <Badge>sin conectar</Badge>}>
        <p className="muted sm" style={{ marginTop: 0 }}>Con tu clave de Claude se activan: crear secciones y páginas completas desde una descripción, escribir descripciones y SEO de productos, armar segmentos en lenguaje normal, preguntarle a tus datos y sugerir respuestas en los chats. Modelo: <b className="mono">{AI_MODEL}</b>.</p>
        {!st.shopId ? (
          <p className="muted sm">La IA funciona en el panel con tu cuenta (servidor conectado). En la demo está apagada para que ninguna clave quede guardada en el navegador.</p>
        ) : st.ready ? (
          <div className="row between setting-row"><div><b className="mono">sk-ant-{st.hint}</b><p className="muted sm">Guardada en tu servidor. Nadie la puede leer desde el navegador, ni siquiera desde este panel.</p></div>
            <div className="row"><AiButton busy={ai.busy} onClick={async () => { const r = await ai.run(testKey); if (r) setOk('Conexión correcta ✓'); }}>Probar conexión</AiButton>
              <Btn icon={Trash2} variant="danger" disabled={saving} onClick={() => save('')}>Quitar clave</Btn></div></div>
        ) : (
          <>
            <Field label="Clave de la API de Claude" hint="La consigues en platform.claude.com → API keys. Empieza por sk-ant-."><input className="input mono" type="password" autoComplete="off" value={k} onChange={e => setK(e.target.value)} placeholder="sk-ant-…" /></Field>
            <div className="row"><Btn icon={KeyRound} variant="primary" disabled={!valid || saving} onClick={() => save(k)}>{saving ? 'Guardando…' : 'Guardar en el servidor'}</Btn></div>
          </>
        )}
        {st.migrated && <p className="ok-msg">La clave que estaba en este navegador se pasó al servidor y se borró del navegador.</p>}
        {ok && <p className="ok-msg">{ok}</p>}
        <AiError error={ai.error} />
      </Card>
      <Card title="Seguridad de la clave">
        <ul className="kb">
          <li><ShieldCheck size={14} /> La clave se guarda <b>en tu servidor</b> (Supabase), no en el navegador, ni en el código, ni en GitHub. Solo la usa la función «ia» del servidor; la tienda pública nunca la ve.</li>
          <li>Cada uso pasa por tu sesión de dueño y tiene un tope: <b>30 por hora y 200 por día</b>, para que nadie pueda gastar sin límite.</li>
          <li>Crea en Anthropic una clave <b>solo para Nexlora</b> y ponle un <b>límite de gasto mensual</b> en la consola.</li>
          <li>Cada uso tiene un costo pequeño en tu cuenta de Anthropic. Las tareas usan poco esfuerzo; crear una página completa es lo más costoso.</li>
        </ul>
      </Card>
    </>
  );
}
