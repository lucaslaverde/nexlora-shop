import React, { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { useAiStatus } from './claude.js';

// Ejecuta una tarea de IA con estado de carga y error legible.
export function useAi() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async fn => {
    setBusy(true); setError('');
    try { return await fn(); } catch (e) { setError(e.message || String(e)); return null; } finally { setBusy(false); }
  };
  return { busy, error, run, setError };
}

export function AiButton({ busy, children, ...p }) {
  return <button className="btn ai" disabled={busy || p.disabled} {...p}>{busy ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}{busy ? 'Pensando…' : children}</button>;
}

export function AiGate({ children, compact }) {
  const ai = useAiStatus();
  if (ai.server || ai.local) return children;
  return (
    <div className={'ai-gate' + (compact ? ' compact' : '')}>
      <Sparkles size={16} />
      <span>Para usar la IA, conecta tu clave de Claude en <a className="link" href="#/configuracion/ia">Configuración → IA</a>.</span>
    </div>
  );
}

export const AiError = ({ error }) => (error ? <p className="ai-err">⚠️ {error}</p> : null);
