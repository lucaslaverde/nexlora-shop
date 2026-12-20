// Editar código del tema, como en Shopify: archivos del tema a la izquierda, editor en el centro y
// vista previa en vivo a la derecha. Todo se valida antes de guardar y cada guardado deja una versión
// para volver atrás. La página de inicio se guarda como BORRADOR: la tienda en vivo cambia al publicar.
import React, { useEffect, useMemo, useState } from 'react';
import { FileJson, FileCode2, FileType, Save, RotateCcw, Plus, History, Eye, EyeOff, AlertTriangle, Check, Monitor, Smartphone, Download } from 'lucide-react';
import { useStore, fmtDate } from '../store.jsx';
import { uid } from '../seed.js';
import { SECTIONS } from '../sections/registry.jsx';
import { normalizeTheme, sanitizeTheme } from '../theme/themes.js';
import { useThemeFonts } from '../theme/fonts.js';
import { scanCode } from '../community/code.jsx';
import { Card, Btn, Badge } from '../ui.jsx';
import { ThemePreview } from './ThemeLibrary.jsx';
import './discounts.css';

const MAX = 200_000;
const pretty = o => JSON.stringify(o, null, 2);

// Los archivos salen del estado de la tienda y vuelven a él al guardar.
function filesOf(state) {
  const home = state.pages.find(p => p.kind === 'inicio');
  const { customCss = '', ...tokens } = normalizeTheme(state.theme);
  const files = [
    { path: 'config/settings_data.json', group: 'Config', icon: FileJson, lang: 'json', read: () => pretty(tokens), help: 'Colores, letras, botones, tarjetas y esquemas de color del tema.' },
    { path: 'assets/theme.css', group: 'Assets', icon: FileType, lang: 'css', read: () => customCss, help: 'CSS propio. Se aplica solo dentro de la tienda (no puede tocar el panel). Clases útiles: .sf-card, .sf-btn, .sec-hero, .sec-featured…' },
    { path: 'templates/index.json', group: 'Templates', icon: FileJson, lang: 'json', read: () => pretty((home?.sections || []).map(({ id, type, hidden, settings }) => ({ id, type, hidden: !!hidden, settings }))), help: `Secciones de la página de inicio, en orden. Tipos válidos: ${Object.keys(SECTIONS).filter(k => !SECTIONS[k].hidden).join(', ')}.` },
  ];
  (home?.sections || []).forEach((s, i) => {
    if (s.type !== 'custom-code') return;
    const n = String(i + 1).padStart(2, '0');
    files.push({ path: `sections/${n}-codigo.html`, group: 'Sections', icon: FileCode2, lang: 'html', sid: s.id, part: 'html', read: () => s.settings.html || '', help: 'HTML de tu sección de código. Corre aislado: no puede leer datos de la tienda ni de los clientes.' });
    files.push({ path: `sections/${n}-codigo.css`, group: 'Sections', icon: FileType, lang: 'css', sid: s.id, part: 'css', read: () => s.settings.css || '', help: 'CSS de esa sección. Usa var(--primario), var(--radio), var(--fuente-titulos)…' });
  });
  return files;
}

// Revisa el texto y devuelve el cambio que se aplicará (o el error, en palabras simples).
function check(file, text, state) {
  if (text.length > MAX) return { error: 'El archivo es muy grande (máximo 200 KB).' };
  if (file.path === 'config/settings_data.json') {
    let j; try { j = JSON.parse(text); } catch (e) { return { error: 'JSON con error: ' + e.message }; }
    try { return { apply: st => { st.theme = { ...normalizeTheme(sanitizeTheme(j)), customCss: st.theme.customCss || '' }; } }; } catch (e) { return { error: e.message }; }
  }
  if (file.path === 'assets/theme.css') {
    if (/<\/?style|<script|@import|expression\(|javascript:/i.test(text)) return { error: 'Ese CSS trae algo no permitido (@import, <script>, javascript: o expression).' };
    return { apply: st => { st.theme.customCss = text; } };
  }
  if (file.path === 'templates/index.json') {
    let j; try { j = JSON.parse(text); } catch (e) { return { error: 'JSON con error: ' + e.message }; }
    if (!Array.isArray(j)) return { error: 'Debe ser una lista [ … ] de secciones.' };
    const bad = j.findIndex(x => !x || typeof x !== 'object' || !SECTIONS[x.type] || (x.settings != null && (typeof x.settings !== 'object' || Array.isArray(x.settings))));
    if (bad >= 0) return { error: `La sección ${bad + 1} no es válida: revisa «type» (${String(j[bad]?.type || 'vacío')}) y que «settings» sea un objeto.` };
    const seen = new Set();
    const secs = j.map(x => { const id = typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) && !seen.has(x.id) ? x.id : uid('s'); seen.add(id); return { id, type: x.type, hidden: !!x.hidden, settings: { ...structuredClone(SECTIONS[x.type].defaults), ...(x.settings || {}) } }; });
    const blocked = secs.filter(s => s.type === 'custom-code' && !scanCode(s.settings).ok).length;
    return { apply: st => { const h = st.pages.find(p => p.kind === 'inicio'); if (h) { const prev = new Map(h.sections.map(s => [s.id, s])); h.sections = secs.map(s => ({ ...(prev.get(s.id) || {}), ...s })); } }, warn: blocked ? `${blocked} sección(es) de código no pasan la revisión de seguridad y no se mostrarán.` : '' };
  }
  if (file.sid) {
    const probe = { ...(state.pages.find(p => p.kind === 'inicio')?.sections.find(s => s.id === file.sid)?.settings || {}), [file.part]: text };
    const scan = scanCode(probe);
    return { apply: st => { const s = st.pages.find(p => p.kind === 'inicio')?.sections.find(x => x.id === file.sid); if (s) s.settings[file.part] = text; }, warn: scan.ok ? '' : 'Este código no pasa la revisión de seguridad: se guarda, pero la sección no se mostrará hasta corregirlo. ' + (scan.checks || []).filter(c => !c.ok).map(c => c.label).join(' · ') };
  }
  return { error: 'Archivo desconocido.' };
}

export default function ThemeCode() {
  const { state, mutate } = useStore();
  const files = useMemo(() => filesOf(state), [state]);
  const [path, setPath] = useState('assets/theme.css');
  const file = files.find(f => f.path === path) || files[0];
  const [drafts, setDrafts] = useState({});
  const [msg, setMsg] = useState(null);
  const [preview, setPreview] = useState(true);
  const [device, setDevice] = useState('desktop');
  const [showHist, setShowHist] = useState(false);
  const text = drafts[file.path] ?? file.read();
  const dirty = drafts[file.path] != null && drafts[file.path] !== file.read();
  const result = useMemo(() => (dirty ? check(file, text, state) : null), [dirty, file, text, state]);
  const history = (state.codeHistory || []).filter(h => h.path === file.path);

  // Vista previa en vivo: aplica el borrador a una copia del estado, sin guardar nada.
  const previewState = useMemo(() => {
    if (!result?.apply) return state;
    const copy = structuredClone({ theme: state.theme, pages: state.pages });
    try { result.apply(copy); } catch { return state; }
    return { ...state, ...copy };
  }, [result, state]);
  const homeSecs = previewState.pages.find(p => p.kind === 'inicio')?.sections || [];
  useThemeFonts(previewState.theme, '.tc-preview .sf');

  const save = () => {
    if (!dirty) return;
    if (result?.error) { setMsg({ tone: 'red', text: 'No se guardó. ' + result.error }); return; }
    const before = file.read();
    mutate(st => { result.apply(st); st.codeHistory = [{ id: uid('v'), path: file.path, at: new Date().toISOString(), text: before }, ...(st.codeHistory || [])].slice(0, 40); });
    setDrafts(d => { const n = { ...d }; delete n[file.path]; return n; });
    setMsg({ tone: result.warn ? 'yellow' : 'green', text: (result.warn ? result.warn + ' ' : '') + (file.path.startsWith('templates') || file.sid ? 'Guardado en el borrador de inicio. Publica desde Personalizar para que se vea en vivo.' : 'Guardado. Ya se ve en tu tienda.') });
  };
  useEffect(() => {
    const k = e => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  const addCodeSection = () => {
    mutate(st => { const h = st.pages.find(p => p.kind === 'inicio'); if (!h) return; const i = Math.max(0, h.sections.findIndex(s => s.type === 'footer')); h.sections.splice(i < 0 ? h.sections.length : i, 0, { id: uid('s'), type: 'custom-code', hidden: false, settings: structuredClone(SECTIONS['custom-code'].defaults) }); });
    setMsg({ tone: 'green', text: 'Nueva sección de código agregada al borrador de inicio, antes del pie de página.' });
  };
  const restore = h => { setDrafts(d => ({ ...d, [file.path]: h.text })); setShowHist(false); setMsg({ tone: 'blue', text: `Cargada la versión del ${fmtDate(h.at)}. Revisa y guarda para aplicarla.` }); };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([pretty({ nexloraThemeCode: 1, files: Object.fromEntries(files.map(f => [f.path, f.read()])) })], { type: 'application/json' }));
    a.download = 'tema-codigo.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const onKey = e => {
    if (e.key === 'Tab') { e.preventDefault(); const t = e.target; const s = t.selectionStart; const v = t.value; const nv = v.slice(0, s) + '  ' + v.slice(t.selectionEnd); setDrafts(d => ({ ...d, [file.path]: nv })); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 2; }); }
  };
  const lines = text.split('\n').length;
  const groups = [...new Set(files.map(f => f.group))];
  return (
    <div className="stack">
      <Card className="tc-card" pad={false}>
        <div className="tc-top">
          <div><b>Editar código</b> <span className="muted sm">· tema «{normalizeTheme(state.theme).name}»</span></div>
          <div className="row" style={{ gap: 6 }}>
            <Btn icon={Plus} onClick={addCodeSection}>Sección de código</Btn>
            <Btn icon={Download} onClick={download}>Descargar archivos</Btn>
            <Btn icon={preview ? EyeOff : Eye} onClick={() => setPreview(!preview)}>{preview ? 'Ocultar vista previa' : 'Vista previa'}</Btn>
          </div>
        </div>
        <div className={'tc-wrap' + (preview ? '' : ' nopreview')}>
          <nav className="tc-tree" aria-label="Archivos del tema">
            {groups.map(g => (
              <div key={g}><div className="tc-group">{g}</div>
                {files.filter(f => f.group === g).map(f => (
                  <button key={f.path} className={f.path === file.path ? 'on' : ''} onClick={() => { setPath(f.path); setMsg(null); setShowHist(false); }}>
                    <f.icon size={14} /><span>{f.path.split('/')[1]}</span>{drafts[f.path] != null && drafts[f.path] !== f.read() && <i className="tc-dot" title="Sin guardar" />}
                  </button>
                ))}
              </div>
            ))}
            {!files.some(f => f.sid) && <p className="muted sm" style={{ padding: '0 10px' }}>Agrega una «Sección de código» para escribir tu propio HTML.</p>}
          </nav>
          <div className="tc-editor">
            <div className="tc-bar">
              <span className="mono">{file.path}</span>
              <div className="row" style={{ gap: 6 }}>
                {history.length > 0 && <Btn icon={History} onClick={() => setShowHist(!showHist)}>Versiones ({history.length})</Btn>}
                <Btn icon={RotateCcw} disabled={!dirty} onClick={() => { setDrafts(d => { const n = { ...d }; delete n[file.path]; return n; }); setMsg(null); }}>Descartar</Btn>
                <Btn variant="primary" icon={Save} disabled={!dirty || !!result?.error} onClick={save}>Guardar</Btn>
              </div>
            </div>
            {showHist && <div className="tc-hist">{history.map(h => <button key={h.id} onClick={() => restore(h)}>Versión anterior del {fmtDate(h.at)} · {new Date(h.at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</button>)}</div>}
            <p className="muted sm tc-help">{file.help}</p>
            <div className="tc-code">
              <pre className="tc-lines" aria-hidden="true">{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
              <textarea className="mono" rows={Math.max(26, lines + 2)} wrap="off" spellCheck={false} value={text} onKeyDown={onKey} onChange={e => setDrafts(d => ({ ...d, [file.path]: e.target.value }))} aria-label={'Código de ' + file.path} />
            </div>
            {result?.error && <p className="tc-msg red"><AlertTriangle size={14} /> {result.error}</p>}
            {!result?.error && result?.warn && <p className="tc-msg yellow"><AlertTriangle size={14} /> {result.warn}</p>}
            {msg && <p className={'tc-msg ' + msg.tone}>{msg.tone === 'green' ? <Check size={14} /> : null} {msg.text}</p>}
            <p className="muted sm" style={{ margin: '6px 0 0' }}>Atajo: Ctrl/Cmd + S para guardar. Cada guardado deja una versión para volver atrás.{dirty ? <Badge tone="yellow">sin guardar</Badge> : null}</p>
          </div>
          {preview && <div className="tc-preview">
            <div className="ios-seg" style={{ marginBottom: 8 }}><button className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}><Monitor size={14} /> Escritorio</button><button className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}><Smartphone size={14} /> Celular</button></div>
            <ThemePreview theme={normalizeTheme(previewState.theme)} sections={homeSecs} device={device} height={620} />
            <p className="muted sm" style={{ marginBottom: 0 }}>Vista previa con lo que escribes, antes de guardar. Las secciones de código se ven en la tienda y en Personalizar.</p>
          </div>}
        </div>
      </Card>
    </div>
  );
}
