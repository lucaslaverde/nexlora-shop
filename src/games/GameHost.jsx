import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, money } from '../store.jsx';
import { ensureContact, issueCode, log, moveDeal, addTag } from '../crm/engine.js';
import { rpc, publicSlug } from '../server/client.js';
import { quietPage, claimAutoPopup } from '../storefront/popupGate.js';

// ------------------------------------------------------------------
// Juegos con premio para la tienda (lo aprendido de 113 widgets de Solitics):
// · El premio se decide ANTES de animar (como el winningOption que inyecta el CRM).
// · El código se entrega al final, cuando deja WhatsApp o correo (pedirlo al final duplica registros).
// · Cada paso es un evento medible: vista → jugada → premio → registro → canje → venta.
// ------------------------------------------------------------------

export const GAME_TYPES = { ruleta: 'Ruleta', raspa: 'Raspa y gana', caja: 'Caja misteriosa', quiz: 'Cuestionario' };
const KEY = id => 'nx-game-' + id;

export function pickPrize(prizes) {
  const total = prizes.reduce((s, p) => s + Math.max(0, Number(p.weight) || 0), 0);
  let r = Math.random() * total;
  for (const p of prizes) { r -= Math.max(0, Number(p.weight) || 0); if (r <= 0) return p; }
  return prizes[prizes.length - 1];
}
export const prizeText = (p, S) => (p.kind === 'porcentaje' ? `${p.value} % de descuento` : p.kind === 'fijo' ? `${money(p.value, S)} de descuento` : p.kind === 'envio' ? 'envío gratis' : 'sin premio');

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 0.4, rot: Math.random() * 360, hue: [32, 18, 45, 8, 200][i % 5] })), []);
  return <div className="gm-confetti" aria-hidden="true">{bits.map((b, i) => <i key={i} style={{ left: b.left + '%', animationDelay: b.delay + 's', transform: `rotate(${b.rot}deg)`, background: `hsl(${b.hue} 80% 55%)` }} />)}</div>;
}

// ---------- Ruleta ----------
// Premio fijo por correo (como en Devier): con el mismo correo siempre sale lo mismo, así girar otra vez no sirve.
export function pickPrizeFor(prizes, key) {
  let h = 2166136261;
  for (const ch of String(key || '').trim().toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const total = prizes.reduce((s, p) => s + Math.max(0, Number(p.weight) || 0), 0);
  let r = (h / 4294967296) * total;
  for (const p of prizes) { r -= Math.max(0, Number(p.weight) || 0); if (r < 0) return p; }
  return prizes[prizes.length - 1];
}
const shade = (hex, k) => { const n = parseInt(String(hex || '#888').replace('#', '').padEnd(6, '0').slice(0, 6), 16); const f = c => Math.max(0, Math.min(255, Math.round(c + (k > 0 ? (255 - c) * k : c * k)))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join(''); };
const ink = hex => { const n = parseInt(String(hex || '#888').replace('#', '').slice(0, 6), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 160 ? '#1d1d1f' : '#fff'; };

function Wheel({ game, prize, onDone, onStart, logo }) {
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const n = game.prizes.length; const seg = 360 / n;
  const waiting = useRef(false);
  const spin = async () => {
    if (spinning || waiting.current) return;
    waiting.current = true;
    let pz;
    try { pz = await (onStart ? onStart() : prize); } finally { waiting.current = false; }
    if (!pz) return; // faltan datos o el servidor no respondió
    setSpinning(true);
    const idx = game.prizes.findIndex(p => p.id === pz.id);
    // El centro del premio elegido termina bajo la flecha (arriba).
    setAngle(360 * 7 + (360 - (idx + 0.5) * seg) + (Math.random() - 0.5) * seg * 0.5);
    setTimeout(onDone, 5200);
  };
  const r = 100;
  const arcs = game.prizes.map((p, i) => {
    const a0 = (i * seg - 90) * Math.PI / 180; const a1 = ((i + 1) * seg - 90) * Math.PI / 180;
    const d = `M0 0 L${r * Math.cos(a0)} ${r * Math.sin(a0)} A${r} ${r} 0 ${seg > 180 ? 1 : 0} 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`;
    const mid = (i + 0.5) * seg;
    const flip = mid > 90 && mid < 270;
    const c = p.color || '#888';
    return <g key={p.id}>
      <defs><radialGradient id={'gmw' + game.id + i} cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset=".2" stopColor={shade(c, -.25)} /><stop offset=".7" stopColor={c} /><stop offset="1" stopColor={shade(c, .25)} /></radialGradient></defs>
      <path d={d} fill={`url(#gmw${game.id}${i})`} stroke="rgba(255,255,255,.85)" strokeWidth="1.2" />
      <text transform={`rotate(${mid}) translate(0 -64)${flip ? ' rotate(180)' : ''}`} textAnchor="middle" dominantBaseline="middle" fill={ink(c)} fontSize={n > 8 ? 8.5 : 10.5} fontWeight="800" letterSpacing=".3">{p.label}</text>
    </g>;
  });
  const lights = Array.from({ length: 24 }, (_, i) => { const a = (i * 15) * Math.PI / 180; return <circle key={i} cx={106 * Math.cos(a)} cy={106 * Math.sin(a)} r="2.6" className={'gm-light' + (i % 2 ? ' b' : '')} />; });
  return (
    <div className={'gm-wheel' + (spinning ? ' is-spinning' : '')}>
      <svg className="gm-rim" viewBox="-115 -115 230 230" aria-hidden="true">
        <defs><linearGradient id={'gmrim' + game.id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#d9d9d9" /><stop offset="1" stopColor="#9a9a9a" /></linearGradient></defs>
        <circle r="112" fill={`url(#gmrim${game.id})`} /><circle r="101" fill="#111" opacity=".18" />{lights}
      </svg>
      <div className="gm-pointer" />
      <svg className="gm-disc" viewBox="-101 -101 202 202" style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 5s cubic-bezier(.12,.7,.08,1)' : 'none' }} role="img" aria-label="Ruleta de premios">
        {arcs}
      </svg>
      <div className="gm-hub">{logo ? <img src={logo} alt="" /> : <span>🎁</span>}</div>
      <button type="button" className="gm-btn gm-spin" onClick={spin} disabled={spinning}>{spinning ? 'Girando…' : game.texts.cta || 'Girar'}</button>
    </div>
  );
}

// ---------- Raspa y gana (canvas, se revela al 38 % raspado) ----------
function Scratch({ game, prize, onDone, onStart }) {
  const ref = useRef(null); const done = useRef(false); const started = useRef(false);
  useEffect(() => {
    const cv = ref.current; const ctx = cv.getContext('2d');
    const w = cv.width = cv.offsetWidth * 2; const h = cv.height = cv.offsetHeight * 2;
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#b9b9b9'); g.addColorStop(.5, '#e6e6e6'); g.addColorStop(1, '#a9a9a9');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#555'; ctx.font = `700 ${w / 13}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Raspa aquí', w / 2, h / 2 + w / 40);
    let down = false; let moves = 0;
    const pos = e => { const r = cv.getBoundingClientRect(); const t = e.touches?.[0] || e; return [(t.clientX - r.left) * 2, (t.clientY - r.top) * 2]; };
    const check = () => {
      const data = ctx.getImageData(0, 0, w, h).data; let clear = 0; let total = 0;
      for (let i = 3; i < data.length; i += 4 * 16) { total++; if (data[i] === 0) clear++; }
      if (!done.current && clear / total >= 0.38) { done.current = true; cv.classList.add('gone'); setTimeout(onDone, 500); }
    };
    const draw = e => {
      if (!down || done.current) return; e.preventDefault();
      if (!started.current) { started.current = true; onStart?.(); }
      const [x, y] = pos(e); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(x, y, w / 11, 0, Math.PI * 2); ctx.fill();
      if (++moves % 6 === 0) check();
    };
    const on = e => { down = true; draw(e); }; const off = () => { down = false; check(); };
    cv.addEventListener('pointerdown', on); cv.addEventListener('pointermove', draw); window.addEventListener('pointerup', off);
    cv.addEventListener('touchstart', on, { passive: false }); cv.addEventListener('touchmove', draw, { passive: false });
    return () => { cv.removeEventListener('pointerdown', on); cv.removeEventListener('pointermove', draw); window.removeEventListener('pointerup', off); cv.removeEventListener('touchstart', on); cv.removeEventListener('touchmove', draw); };
  }, []);
  return (
    <div className="gm-scratch">
      <div className="gm-scratch-prize" style={{ background: prize.color }}>{prize.kind === 'nada' ? '😅' : '🎁'} <b>{prize.label}</b></div>
      <canvas ref={ref} aria-label="Tarjeta para raspar" />
      <button className="gm-link" onClick={() => { if (!done.current) { done.current = true; onStart?.(); ref.current.classList.add('gone'); setTimeout(onDone, 400); } }}>Revelar sin raspar</button>
    </div>
  );
}

// ---------- Caja misteriosa ----------
function Boxes({ prize, onDone, onStart }) {
  const [open, setOpen] = useState(null);
  return (
    <div className="gm-boxes">
      {[0, 1, 2].map(i => (
        <button key={i} className={'gm-box' + (open === i ? ' open' : open != null ? ' dim' : '')} disabled={open != null} aria-label={`Caja ${i + 1}`}
          onClick={() => { onStart?.(); setOpen(i); setTimeout(onDone, 1100); }}>
          <span className="gm-lid" />{open === i ? <b>{prize.label}</b> : '?'}
        </button>
      ))}
    </div>
  );
}

// ---------- Cuestionario (preferencia → etiqueta + recomendación) ----------
function Quiz({ game, onDone, onStart }) {
  return (
    <div className="gm-quiz">
      {game.question.options.map(o => <button key={o.label} className="gm-opt" onClick={() => { onStart?.(); onDone(o); }}>{o.label}</button>)}
    </div>
  );
}

// ---------- El juego completo (sirve para la tienda y para la vista previa del panel) ----------
export function GamePlayer({ game, onClose, preview = false }) {
  const { state, mutate, server } = useStore();
  const [busy, setBusy] = useState(false);
  const S = state.settings;
  // «antes» (como Devier): los datos se piden dentro de la ruleta y solo entonces gira; el premio sale del correo.
  const before = game.type === 'ruleta' && game.ask === 'antes';
  const [prize, setPrize] = useState(() => pickPrize(game.prizes));
  const prizeRef = useRef(prize);
  const [info, setInfo] = useState({ name: '', birthday: '', email: '', phone: '' });
  const live0 = server.mode === 'public' && !preview;
  // Tienda real: sin datos no hay jugada (un tiquete anónimo se podría pedir muchas veces hasta sacar el premio mayor).
  // Ruleta «antes»: datos dentro de la ruleta. Raspa, caja y ruleta normal: paso previo. Cuestionario: datos al final.
  const askFirst = live0 && !before && game.type !== 'quiz';
  const [phase, setPhase] = useState(askFirst ? 'ask' : 'play'); // (ask →) play → result → done
  const [again, setAgain] = useState(false);
  const [answer, setAnswer] = useState(null);
  const [form, setForm] = useState({ contact: '', name: '', ok: true });
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const counted = useRef(false);
  // En la tienda real el premio lo sortea el servidor (play_game) cuando llegan los datos, y lo guarda por persona.
  const live = live0;
  const [ready, setReady] = useState(!askFirst);
  const takePrize = id => {
    const pz = game.prizes.find(p => p.id === id)
      || (id == null ? game.prizes.find(p => p.kind !== 'nada') : game.prizes.find(p => p.kind === 'nada'))
      || prizeRef.current;
    prizeRef.current = pz; setPrize(pz); return pz;
  };
  // Jugada en el servidor con los datos de la persona: devuelve el premio (y el código si ganó).
  const playLive = p_contact => {
    setBusy(true); setErr('');
    return rpc('play_game', { p_slug: publicSlug(), p_game: game.id, p_contact })
      .then(r => { const pz = takePrize(r?.prize); const c = r?.code || ''; setCode(c); setAgain(!!r?.again); try { if (c) sessionStorage.setItem('nx-code', c); } catch { /* */ } return pz; })
      .catch(er => { setErr(er.message); return null; })
      .finally(() => setBusy(false));
  };
  const start = () => { if (counted.current || preview) return; counted.current = true; try { localStorage.setItem('nx-game-done-' + game.id, '1'); } catch { /* */ } mutate(st => { const g = st.games.find(x => x.id === game.id); if (g) g.stats.plays++; }); };
  const won = prizeRef.current.kind !== 'nada';
  const rec = answer && state.products.find(p => p.id === answer.productId);
  const vars = s => (s || '').replace('{{premio}}', prizeText(prize, S)).replace('{{recomendacion}}', rec?.title || '');

  const finish = (contact, extra = {}) => {
    const prize = prizeRef.current; const won = prize.kind !== 'nada';
    if (preview) { setCode(won ? 'PREVIA-123' : ''); setPhase('done'); return; }
    if (live && (before || askFirst)) { setPhase('done'); return; } // ya se jugó en el servidor
    if (live) {
      if (!contact) { setErr('Escribe tu WhatsApp o correo para recibir el código.'); return; }
      const isMail = contact.includes('@');
      playLive({ name: extra.name || form.name, email: isMail ? contact : '', phone: extra.phone || (isMail ? '' : contact), birthday: extra.birthday || '', marketing: form.ok, answer: answer?.label || '', tag: answer?.tag || '' }).then(pz => { if (pz) setPhase('done'); });
      return;
    }
    let issued = '';
    mutate(st => {
      const g = st.games.find(x => x.id === game.id);
      let c = null;
      if (contact) {
        const isMail = contact.includes('@');
        c = ensureContact(st, { name: extra.name || form.name || (isMail ? contact.split('@')[0] : 'Jugador'), email: isMail ? contact : '', phone: extra.phone || (isMail ? '' : contact), birthday: extra.birthday || '', source: game.name, tags: ['juego-' + game.type], marketing: form.ok });
        if (answer?.tag) addTag(st, c.id, answer.tag);
        g.stats.leads++;
        log(st, 'juego_jugado', c.id, { juego: game.name, premio: won ? prize.label : 'sin premio', respuesta: answer?.label });
      }
      // Una sola vez por persona: si ya jugó, recibe el mismo código.
      const prev = c && won && st.discounts.find(d => d.origin === 'juego:' + game.id && d.contactId === c.id);
      if (prev) issued = prev.code;
      else if (won) {
        issued = issueCode(st, { kind: prize.kind, value: prize.value, days: game.codeDays || 7, contactId: c?.id || null, origin: 'juego:' + game.id, minSubtotal: game.minSubtotal || 0, prefix: 'GANA' });
        g.stats.wins++;
        if (c) {
          log(st, 'premio_entregado', c.id, { juego: game.name, premio: prize.label, codigo: issued });
          moveDeal(st, { pipelineId: 'leads', stageId: 'nuevo', contactId: c.id, title: `Ganó ${prize.label} en «${game.name}»` });
        }
      }
    });
    setCode(issued);
    try { sessionStorage.setItem('nx-code', issued); } catch { /* */ }
    setPhase('done');
  };
  const okInfo = () => {
    if (info.name.trim().length < 2) return 'Escribe tu nombre.';
    if (!/^\S+@\S+\.\S+$/.test(info.email.trim())) return 'Escribe un correo válido.';
    if (info.phone.replace(/\D/g, '').length < 10) return 'Escribe tu celular (10 dígitos).';
    return '';
  };
  const spinStart = () => {
    const e = okInfo(); if (e) { setErr(e + ' Así te enviamos tu premio.'); return null; }
    setErr('');
    if (live) {
      return playLive({ name: info.name.trim(), email: info.email.trim(), phone: info.phone.trim(), birthday: info.birthday || '', marketing: form.ok }).then(pz => { if (pz) start(); return pz; });
    }
    const pz = pickPrizeFor(game.prizes, info.email); prizeRef.current = pz; setPrize(pz); start(); return pz;
  };
  const submit = e => {
    e.preventDefault();
    const v = form.contact.trim();
    const okMail = /^\S+@\S+\.\S+$/.test(v); const okPhone = v.replace(/\D/g, '').length >= 10;
    if (!okMail && !okPhone) return setErr('Escribe un WhatsApp (10 dígitos) o un correo válido.');
    setErr(''); finish(v);
  };
  const askSubmit = e => {
    e.preventDefault();
    const v = form.contact.trim(); const isMail = /^\S+@\S+\.\S+$/.test(v);
    if (!isMail && v.replace(/\D/g, '').length < 10) return setErr('Escribe un WhatsApp (10 dígitos) o un correo válido.');
    playLive({ name: form.name, email: isMail ? v : '', phone: isMail ? '' : v, marketing: form.ok }).then(pz => { if (pz) { setReady(true); setPhase('play'); } });
  };

  return (
    <div className={'gm-card' + (before && phase === 'play' ? ' is-before' : '')} style={game.spinColor ? { '--gm-spin': game.spinColor } : undefined}>
      <button className="gm-x" onClick={onClose} aria-label="Cerrar">×</button>
      {phase === 'ask' && <>
        <h3 className="gm-title">{game.texts.title}</h3>
        {game.texts.subtitle && <p className="gm-sub">{game.texts.subtitle}</p>}
        <form className="gm-form" onSubmit={askSubmit}>
          <p className="gm-sub">Déjanos tus datos para jugar: ahí te enviamos tu premio.</p>
          <input aria-label="Tu nombre" placeholder="Tu nombre" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          <input aria-label="WhatsApp o correo" placeholder="WhatsApp o correo" value={form.contact} onChange={e => setForm({ ...form, contact: e.target.value })} />
          <label className="gm-check"><input type="checkbox" checked={form.ok} onChange={e => setForm({ ...form, ok: e.target.checked })} /> Acepto recibir ofertas (puedo darme de baja cuando quiera)</label>
          {err && <p className="gm-err" role="alert">{err}</p>}
          <button className="gm-btn" disabled={busy}>{busy ? 'Un momento…' : 'Jugar'}</button>
        </form>
      </>}
      {phase === 'play' && <>
        <h3 className="gm-title">{game.texts.title}</h3>
        {game.texts.subtitle && <p className="gm-sub">{game.texts.subtitle}</p>}
        <div className={before ? 'gm-before' : 'gm-plain'}>
        {!ready && <p className="gm-sub" role="status">{err || 'Preparando tu juego…'}</p>}
        {ready && game.type === 'ruleta' && <Wheel game={game} prize={prize} logo={S.favicon || S.logoImage} onStart={before ? spinStart : () => { start(); return prizeRef.current; }} onDone={() => (before ? finish(info.email.trim(), { name: info.name.trim(), phone: info.phone.trim(), birthday: info.birthday }) : setPhase(askFirst ? 'done' : 'result'))} />}
        {before && <form className="gm-form gm-data" onSubmit={e => e.preventDefault()}>
          <input aria-label="Nombre" placeholder="Nombre" autoComplete="name" value={info.name} onChange={e => setInfo({ ...info, name: e.target.value })} />
          <label className="gm-bday"><span>Fecha de nacimiento (opcional)</span><input type="date" aria-label="Fecha de nacimiento (opcional)" value={info.birthday} onChange={e => setInfo({ ...info, birthday: e.target.value })} /></label>
          {game.texts.birthday && <p className="gm-hint">🎂 {game.texts.birthday}</p>}
          <input aria-label="Correo" placeholder="Correo" type="email" autoComplete="email" value={info.email} onChange={e => setInfo({ ...info, email: e.target.value })} />
          <input aria-label="Celular" placeholder="Celular" type="tel" autoComplete="tel" value={info.phone} onChange={e => setInfo({ ...info, phone: e.target.value })} />
          <label className="gm-check"><input type="checkbox" checked={form.ok} onChange={e => setForm({ ...form, ok: e.target.checked })} /> Acepto recibir ofertas (puedo darme de baja cuando quiera)</label>
          {err && <p className="gm-err" role="alert">{err}</p>}
        </form>}
        </div>
        {ready && game.type === 'raspa' && <Scratch game={game} prize={prize} onStart={start} onDone={() => setPhase(askFirst ? 'done' : 'result')} />}
        {ready && game.type === 'caja' && <Boxes prize={prize} onStart={start} onDone={() => setPhase(askFirst ? 'done' : 'result')} />}
        {ready && game.type === 'quiz' && <Quiz game={game} onStart={start} onDone={o => { setAnswer(o); setPhase('result'); }} />}
      </>}
      {phase === 'result' && <>
        {won && !live && <Confetti />}
        <div className="gm-big">{live ? '✨' : won ? '🎉' : '🙌'}</div>
        <h3 className="gm-title">{live ? '¡Gracias por responder!' : won ? vars(game.texts.win) : vars(game.texts.lose)}</h3>
        {won && !live && game.minSubtotal > 0 && <p className="gm-sub">Válido en compras desde {money(game.minSubtotal, S)}.</p>}
        {(won || game.type === 'quiz') && (game.ask !== 'nunca' || server.mode === 'public') ? (
          <form className="gm-form" onSubmit={submit}>
            <p className="gm-sub">¿A dónde te enviamos {live ? 'tu resultado' : won ? 'tu código' : 'la recomendación'}?</p>
            <input aria-label="Tu nombre" placeholder="Tu nombre" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            <input aria-label="WhatsApp o correo" placeholder="WhatsApp o correo" value={form.contact} onChange={e => setForm({ ...form, contact: e.target.value })} />
            <label className="gm-check"><input type="checkbox" checked={form.ok} onChange={e => setForm({ ...form, ok: e.target.checked })} /> Acepto recibir ofertas (puedo darme de baja cuando quiera)</label>
            {err && <p className="gm-err">{err}</p>}
            <button className="gm-btn" disabled={busy}>{busy ? 'Un momento…' : game.texts.claim || 'Recibir mi código'}</button>
          </form>
        ) : <button className="gm-btn" onClick={() => (won ? finish(null) : onClose())}>{won ? (game.texts.claim || 'Ver mi código') : 'Seguir comprando'}</button>}
      </>}
      {phase === 'done' && <>
        {(before || live) && code && <Confetti />}
        <div className="gm-big">{before || live ? (code ? '🎉' : '🙌') : '✅'}</div>
        {(before || live) && <p className="gm-sub gm-won">{code ? vars(game.texts.win) : vars(game.texts.lose)}</p>}
        {again && <p className="gm-sub">Ya habías jugado: te guardamos tu resultado.</p>}
        {code ? <>
          <h3 className="gm-title">Tu código: <span className="gm-code">{code}</span></h3>
          <p className="gm-sub">{prizeText(prizeRef.current, S)} · válido {game.codeDays || 7} días{game.minSubtotal ? ` desde ${money(game.minSubtotal, S)}` : ''}. Ya quedó listo para tu checkout.</p>
          {rec && <p className="gm-sub">Te recomendamos <a className="sf-link" href={'#/tienda/producto/' + rec.slug} onClick={onClose}>{rec.title}</a>.</p>}
          <div className="gm-row"><button className="gm-btn ghost" onClick={() => navigator.clipboard?.writeText(code)}>Copiar</button><button className="gm-btn" onClick={onClose}>Ir a comprar</button></div>
        </> : <>
          <h3 className="gm-title">¡Listo!</h3>
          {rec && <p className="gm-sub">Para ti: <a className="sf-link" href={'#/tienda/producto/' + rec.slug} onClick={onClose}>{rec.title}</a></p>}
          <button className="gm-btn" onClick={onClose}>Seguir comprando</button>
        </>}
      </>}
    </div>
  );
}

// ---------- Anfitrión en la tienda: decide cuándo aparece cada juego ----------
const ls = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } };
// ¿Puede abrirse solo? Una vez, o de nuevo a los 7 días si la cerraron sin jugar (como en Devier).
const canAutoOpen = g => {
  if (ls('nx-game-done-' + g.id)) return false;
  const seen = ls(KEY(g.id));
  if (!seen) return true;
  return g.frequency === '7-dias' && Date.now() - Date.parse(seen) > 7 * 864e5;
};
export default function GameHost({ path }) {
  const { state, mutate } = useStore();
  const [open, setOpen] = useState(null);
  const [tz, setTz] = useState(0);
  const game = (state.games || []).find(g => g.active && canAutoOpen(g));
  useEffect(() => {
    if (!game || open || quietPage(path)) return;
    const show = () => {
      if (quietPage(path) || !claimAutoPopup('game:' + game.id)) return; // no encadenar ventanas
      setOpen(game.id); lsSet(KEY(game.id), new Date().toISOString());
      mutate(st => { const g = st.games.find(x => x.id === game.id); if (g) g.stats.views++; });
    };
    const t = game.trigger || {};
    const mobile = window.matchMedia('(max-width: 760px)').matches;
    const offs = [];
    const byScroll = pct => { const f = () => { if (scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight) >= pct) show(); }; addEventListener('scroll', f, { passive: true }); offs.push(() => removeEventListener('scroll', f)); };
    if (t.type === 'tiempo' || t.type === 'tiempo-scroll') { const id = setTimeout(show, (t.seconds ?? 6) * 1000); offs.push(() => clearTimeout(id)); }
    if (t.type === 'tiempo-scroll') byScroll((t.scroll ?? 40) / 100);
    if (t.type === 'scroll') byScroll(0.5);
    if (t.type === 'salida') {
      // Intención de salida: en computador, el mouse sale por arriba; en teléfono, a los 25 s.
      if (mobile) { const id = setTimeout(show, 25000); offs.push(() => clearTimeout(id)); } else { const f = e => { if (e.clientY <= 0) show(); }; document.addEventListener('mouseout', f); offs.push(() => document.removeEventListener('mouseout', f)); }
    }
    return () => offs.forEach(f => f());
  }, [game?.id, open, path]);
  // Los avisos de la página esperan mientras un juego está abierto.
  useEffect(() => { document.documentElement.toggleAttribute('data-nx-game', !!open); return () => document.documentElement.removeAttribute('data-nx-game'); }, [open]);
  const g = open && state.games.find(x => x.id === open);
  // Botón de regalo flotante: queda mientras no haya jugado (se puede esconder en esta visita).
  const teaser = !g && !quietPage(path) && (state.games || []).find(x => x.active && !ls('nx-game-done-' + x.id) && (ls(KEY(x.id)) || x.floating) && !sessionStorage.getItem('nx-game-tz-' + x.id));
  if (!g) {
    if (!teaser) return null;
    const best = Math.max(0, ...teaser.prizes.filter(p => p.kind === 'porcentaje').map(p => p.value));
    const label = teaser.texts.teaser || (best ? `Hasta ${best}%` : 'Tu regalo');
    return (
      <div className="gm-teaser gm-gift" key={tz}>
        <button className="gm-teaser-open" onClick={() => setOpen(teaser.id)} aria-label={'Abrir ' + teaser.name + ': ' + label}>
          <span className="gm-gift-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" /></svg></span>
          <span className="gm-gift-tag">{label}</span>
        </button>
        <button className="gm-teaser-x" aria-label="Esconder el regalo" onClick={() => { try { sessionStorage.setItem('nx-game-tz-' + teaser.id, '1'); } catch { /* */ } setTz(tz + 1); }}>×</button>
      </div>
    );
  }
  return (
    <div className={'gm-layer pos-' + (g.position || 'centro')} role="dialog" aria-modal="true" aria-label={g.name}>
      {g.position === 'centro' && <div className="gm-bg" onClick={() => setOpen(null)} />}
      <GamePlayer game={g} onClose={() => setOpen(null)} />
    </div>
  );
}
