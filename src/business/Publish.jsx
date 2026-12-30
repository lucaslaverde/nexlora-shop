// Publicar: calendario de contenido. Borradores y programadas; sale sola por la API oficial de cada red conectada.
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, CalendarDays, Image as ImageIcon, Trash2, X, Clock, Sparkles, Share2, List, Send, Copy } from 'lucide-react';
import * as D from './data.js';
import { useBiz, Avatar, Sheet, Note, Empty, Err, toast } from './ui.jsx';

export const NETWORKS = {
  nexsocial: { label: 'NexSocial', max: 2200, color: '#0f1430' },
  instagram: { label: 'Instagram', max: 2200, color: '#d1477a', needsPhoto: true },
  facebook: { label: 'Facebook', max: 63206, color: '#3b6ff5' },
};
const ST = { borrador: 'Borrador', programada: 'Programada', publicando: 'Publicando', publicada: 'Publicada', fallida: 'No salió' };
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localInput = d => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export default function Publish({ q }) {
  const { shop, rank, threads, meta } = useBiz();
  const [posts, setPosts] = useState(null); const [err, setErr] = useState('');
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [edit, setEdit] = useState(null); const [view, setView] = useState(() => matchMedia('(max-width: 760px)').matches ? 'lista' : 'mes');
  const [dragId, setDragId] = useState(null); const [over, setOver] = useState('');
  useEffect(() => { D.posts(shop.id).then(setPosts).catch(e => setErr(e.message)); }, [shop.id]);
  // Una programada sale sola en el servidor: se refresca cada minuto y al volver a la pestaña.
  useEffect(() => {
    let on = true; const f = () => { if (document.visibilityState === 'visible') D.posts(shop.id).then(p => on && setPosts(p)).catch(() => {}); };
    const t = setInterval(f, 60000); document.addEventListener('visibilitychange', f);
    return () => { on = false; clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, [shop.id]);
  useEffect(() => { // enlaces: ?nueva=1 o ?ver=<id>
    if (!posts) return;
    if (q.get('nueva') && rank >= 3) { setEdit({}); history.replaceState(null, '', '#/publicar'); }
    const v = q.get('ver'); if (v) { const p = posts.find(x => x.id === v); if (p) setEdit({ post: p }); history.replaceState(null, '', '#/publicar'); }
  }, [posts]);
  const connected = Object.keys(NETWORKS).filter(k => meta?.[k] === true);
  // Mejor hora: cuando más te escriben tus clientes (últimos chats).
  const bestHour = useMemo(() => {
    const h = Array(24).fill(0); threads.forEach(t => { if (t.last_in_at) h[new Date(t.last_in_at).getHours()]++; });
    const max = Math.max(...h); return max >= 3 ? h.indexOf(max) : 19;
  }, [threads]);

  const days = useMemo(() => {
    const start = new Date(month); start.setDate(1 - ((start.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);
  const byDay = useMemo(() => { const m = {}; (posts || []).forEach(p => { const k = p.scheduled_at ? dayKey(new Date(p.scheduled_at)) : 'sin'; (m[k] ||= []).push(p); }); Object.values(m).forEach(l => l.sort((a, b) => (a.scheduled_at || '') > (b.scheduled_at || '') ? 1 : -1)); return m; }, [posts]);
  const upsert = p => setPosts(ps => [...(ps || []).filter(x => x.id !== p.id), p]);
  const newAt = d => { const x = new Date(d); x.setHours(bestHour, 0, 0, 0); if (x < new Date()) { x.setTime(Date.now() + 3600e3); x.setMinutes(0, 0, 0); } setEdit({ at: x }); };
  const reschedule = async (p, d) => {
    const at = new Date(p.scheduled_at || d); at.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
    if (at < new Date()) return setErr('No se puede mover al pasado.');
    try { upsert(await D.savePost(p.id, { scheduled_at: at.toISOString(), status: p.status === 'fallida' ? 'programada' : p.status })); toast('Movida al ' + at.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })); } catch (e) { setErr(e.message); }
  };
  const today = dayKey(new Date());
  const upcoming = (posts || []).filter(p => p.status !== 'publicada' || new Date(p.scheduled_at) > Date.now() - 7 * 864e5).sort((a, b) => (a.scheduled_at || '0') > (b.scheduled_at || '0') ? 1 : -1);

  return (
    <div className="bz-scroll"><div className="bz-page wide" style={{ maxWidth: 1320 }}>
      <div className="bz-head">
        <div><h1>Publicar</h1><p>Planea la semana en un rato: escribe, elige la hora y listo.</p></div>
        <div className="bz-head-act">
          <div className="bz-chips"><button className={`bz-chipbtn ${view === 'mes' ? 'on' : ''}`} onClick={() => setView('mes')}><CalendarDays size={13} /> Mes</button><button className={`bz-chipbtn ${view === 'lista' ? 'on' : ''}`} onClick={() => setView('lista')}><List size={13} /> Lista</button></div>
          {rank >= 3 && <button className="bz-btn" onClick={() => newAt(new Date())}><Plus size={16} />Nueva publicación</button>}
        </div>
      </div>
      {connected.length === 0 && <div style={{ marginBottom: 14 }}><Note kind="info">
        Aún no hay redes conectadas. Puedes planear desde ya; para que salgan solas a su hora, conecta NexSocial, Instagram o Facebook antes (pasos en <a className="bz-link" href="#/social">Social</a>).
      </Note></div>}
      <Err msg={err} onClose={() => setErr('')} />
      {posts === null ? <p className="bz-help">Cargando…</p> : view === 'mes' ? (
        <div className="bz-card flush">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '12px 14px' }}>
            <button className="bz-iconbtn" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))} aria-label="Mes anterior"><ChevronLeft size={18} /></button>
            <b style={{ fontSize: 16, minWidth: 150 }}>{(s => s[0].toUpperCase() + s.slice(1))(month.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }))}</b>
            <button className="bz-iconbtn" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))} aria-label="Mes siguiente"><ChevronRight size={18} /></button>
            <button className="bz-btn ghost sm" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Hoy</button>
            <span className="bz-help" style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}><Sparkles size={13} />Mejor hora para publicar: {bestHour}:00</span>
          </div>
          <div className="bz-cal">
            {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => <div key={d} className="bz-cal-h">{d}</div>)}
            {days.map(d => {
              const k = dayKey(d); const list = byDay[k] || []; const out = d.getMonth() !== month.getMonth(); const past = k < today;
              return (
                <div key={k} className={`bz-day ${out ? 'out' : ''} ${k === today ? 'today' : ''} ${over === k ? 'drop' : ''} ${!list.length ? 'empty-m' : ''}`}
                  onDragOver={e => { if (dragId && !past) { e.preventDefault(); setOver(k); } }} onDragLeave={() => setOver('')}
                  onDrop={e => { e.preventDefault(); setOver(''); const p = posts.find(x => x.id === dragId); setDragId(null); if (p) reschedule(p, d); }}>
                  <div className="bz-day-h"><span className="bz-day-n">{d.getDate()}</span>{rank >= 3 && !past && <button className="bz-iconbtn" onClick={() => newAt(d)} aria-label={`Nueva publicación el ${d.getDate()}`}><Plus size={14} /></button>}</div>
                  <div className="bz-day-evs" style={{ display: 'grid', gap: 4 }}>{list.map(p => (
                    <button key={p.id} className={`bz-ev ${p.status}`} draggable={rank >= 3 && ['borrador', 'programada', 'fallida'].includes(p.status)} onDragStart={() => setDragId(p.id)} onDragEnd={() => setDragId(null)} onClick={() => setEdit({ post: p })} title={p.body}>
                      <time>{new Date(p.scheduled_at).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}</time><span>{p.body || 'Foto'}</span>
                    </button>))}</div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bz-card flush">
          {upcoming.length === 0 && !(byDay.sin?.length) ? <Empty icon={CalendarDays} title="Nada en el calendario" action={rank >= 3 && <button className="bz-btn" onClick={() => newAt(new Date())}><Plus size={16} />Programar la primera</button>}>Las publicaciones constantes venden más: planea 3 por semana.</Empty>
            : <div className="bz-rows">{[...(byDay.sin || []), ...upcoming.filter(p => p.scheduled_at)].map(p => <PostRow key={p.id} p={p} onOpen={() => setEdit({ post: p })} />)}</div>}
        </div>
      )}
      {edit && <Editor key={edit.post?.id || (edit.copy ? 'copia' : 'nueva')} post={edit.post} copy={edit.copy} onCopy={p => { const x = new Date(); x.setDate(x.getDate() + 1); x.setHours(bestHour, 0, 0, 0); setEdit({ copy: p, at: x }); }} at={edit.at} bestHour={bestHour} connected={connected} onClose={() => setEdit(null)} onSaved={p => { upsert(p); setEdit(null); }} onDeleted={id => { setPosts(ps => ps.filter(x => x.id !== id)); setEdit(null); }} />}
    </div></div>
  );
}

function PostRow({ p, onOpen }) {
  return (
    <button className="bz-row" onClick={onOpen}>
      <span className="bz-time-ic" style={{ width: 40, height: 40, borderRadius: 12, background: p.status === 'fallida' ? '#fde8e8' : p.status === 'publicada' ? 'var(--bz-green-l)' : 'var(--bz-violet-l)', color: p.status === 'fallida' ? '#a51d22' : p.status === 'publicada' ? '#08765a' : '#4b3ed6' }}>{p.media?.length ? <ImageIcon size={17} /> : <CalendarDays size={17} />}</span>
      <span className="bz-row-b"><b>{p.body || 'Solo foto'}</b><small style={{ whiteSpace: 'normal' }}>{p.scheduled_at ? new Date(p.scheduled_at).toLocaleString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Sin fecha'} · {p.networks.map(n => NETWORKS[n]?.label).join(', ')}</small></span>
      <span className={`bz-chip ${p.status === 'publicada' ? 'mint' : p.status === 'fallida' ? 'red' : p.status === 'borrador' ? '' : 'violet'}`}>{ST[p.status]}</span>
    </button>
  );
}

// En un carrusel, estas redes le ponen a todas las fotos el formato de la primera.
const CROPS = ['nexsocial', 'instagram'];
// Números (desde 1) de las fotos con otro formato que la primera; hasta 3 % de diferencia no se nota.
const otherShape = media => { const r = media[0]?.ratio; return r ? media.flatMap((m, i) => m.ratio && Math.abs(m.ratio / r - 1) > 0.03 ? [i + 1] : []) : []; };
function Editor({ post, copy, onCopy, at, bestHour, connected, onClose, onSaved, onDeleted }) {
  const { shop, rank, meta } = useBiz();
  const locked = post && !['borrador', 'programada', 'fallida'].includes(post.status);
  const canEdit = rank >= 3 && !locked;
  const [body, setBody] = useState((post || copy)?.body || '');
  // Nuevas: las redes conectadas; si no hay ninguna, NexSocial para ir planeando.
  const [nets, setNets] = useState(() => (post || copy)?.networks || (connected.length ? connected : ['nexsocial']));
  const [when, setWhen] = useState(() => localInput(post?.scheduled_at ? new Date(post.scheduled_at) : at || new Date(Date.now() + 3600e3)));
  const [media, setMedia] = useState((post || copy)?.media || []);
  const [up, setUp] = useState(0); const [f0] = useState(() => JSON.stringify([body, nets, when, media.length]));
  const [urls, setUrls] = useState({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { media.forEach(m => { if (m.path && !urls[m.path]) D.signed(m.path).then(u => setUrls(x => ({ ...x, [m.path]: u }))).catch(() => {}); }); }, [media]);
  const max = nets.length ? Math.min(...nets.map(n => NETWORKS[n]?.max || 2200)) : 2200;
  const needsPhoto = nets.some(n => NETWORKS[n]?.needsPhoto) && !media.length;
  const crops = CROPS.filter(n => nets.includes(n)); const cropped = crops.length ? otherShape(media) : [];
  const addPhotos = async files => {
    setErr('');
    const all = [...files]; const list = all.slice(0, 10 - media.length);
    if (all.length > list.length) setErr('Máximo 10 fotos por publicación: se tomaron las primeras.');
    setUp(n => n + list.length); // mientras suben no se puede guardar: saldría sin esas fotos
    for (const f of list) {
      try { const m = await D.uploadPostMedia(shop.id, f); setMedia(ms => [...ms, m]); } catch (e) { setErr(e.message); }
      setUp(n => n - 1);
    }
  };
  const save = async status => {
    setErr('');
    const d = new Date(when);
    if (status === 'programada') {
      if (!body.trim() && !media.length) return setErr('Escribe algo o agrega una foto.');
      if (isNaN(d) || d < new Date(Date.now() - 60000)) return setErr('Elige una fecha y hora en el futuro.');
      if (body.length > max) return setErr(`El texto pasa el límite de ${max.toLocaleString('es-CO')} caracteres.`);
      if (needsPhoto) return setErr('Instagram necesita al menos una foto.');
    }
    if (!nets.length) return setErr('Elige al menos una red.');
    setBusy(true);
    const row = { body: body.slice(0, 5000), networks: nets, media, scheduled_at: isNaN(d) ? null : d.toISOString(), status };
    try { const p = post ? await D.savePost(post.id, row) : await D.addPost({ ...row, shop_id: shop.id }); toast(status !== 'programada' ? 'Borrador guardado' : 'Publicación programada'); onSaved(p); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  const readyNets = nets.filter(n => connected.includes(n));
  const already = Object.entries(post?.results || {}).filter(([k, v]) => v?.id && NETWORKS[k]).map(([k]) => k);
  const now = async () => {
    setErr('');
    if (!readyNets.length) return setErr('Conecta NexSocial, Instagram o Facebook para publicar ahora.');
    if (!body.trim() && !media.length) return setErr('Escribe algo o agrega una foto.');
    if (body.length > max) return setErr(`El texto pasa el límite de ${max.toLocaleString('es-CO')} caracteres.`);
    if (needsPhoto) return setErr('Instagram necesita al menos una foto.');
    if (!confirm(`¿Publicar ya en ${readyNets.filter(n => !already.includes(n)).map(n => NETWORKS[n].label).join(' y ')}? Lo verán tus seguidores.`)) return;
    setBusy(true);
    const row = { body: body.slice(0, 5000), networks: nets, media, scheduled_at: new Date().toISOString(), status: 'programada' };
    try {
      const p = post ? await D.savePost(post.id, row) : await D.addPost({ ...row, shop_id: shop.id });
      const r = await D.publishNow(p.id);
      const done = { ...p, status: r.ok ? 'publicada' : 'fallida', results: r.results || {} };
      toast(r.ok ? 'Publicada' : 'No se pudo publicar en todas las redes', r.ok ? undefined : 'err'); onSaved(done);
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const remove = async () => { if (!confirm('¿Borrar esta publicación?')) return; try { await D.delPost(post.id); onDeleted(post.id); toast('Borrada'); } catch (e) { setErr(e.message); } };
  const setBest = () => { const d = new Date(when); if (isNaN(d)) return; d.setHours(bestHour, 0, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); setWhen(localInput(d)); };
  const first = media[0] && urls[media[0].path];

  return (
    <Sheet wide dirty={canEdit && !busy && JSON.stringify([body, nets, when, media.length]) !== f0} title={locked ? (post.status === 'publicada' ? 'Publicación' : 'Publicando…') : post ? 'Editar publicación' : copy ? 'Copia de una publicación' : 'Nueva publicación'} onClose={onClose}
      footer={canEdit ? <>{post && <button className="bz-btn danger" onClick={remove} style={{ marginRight: 'auto' }}><Trash2 size={15} />Borrar</button>}
        {post && <button className="bz-btn ghost" onClick={() => onCopy({ body, networks: nets, media })} disabled={busy || up > 0}><Copy size={15} />Duplicar</button>}
        <button className="bz-btn ghost" onClick={() => save('borrador')} disabled={busy || up > 0}>Guardar borrador</button>
        {readyNets.some(n => !already.includes(n)) && <button className="bz-btn ghost" onClick={now} disabled={busy || up > 0}><Send size={15} />Publicar ahora</button>}
        <button className="bz-btn mint" onClick={() => save('programada')} disabled={busy || up > 0}><Clock size={15} />{up > 0 ? 'Subiendo fotos…' : busy ? 'Guardando…' : 'Programar'}</button></> : <>{post && rank >= 3 && <button className="bz-btn ghost" onClick={() => onCopy({ body, networks: nets, media })}><Copy size={15} />Duplicar</button>}<button className="bz-btn ghost" onClick={onClose}>Cerrar</button></>}>
      <div className="bz-grid k2 stack" style={{ alignItems: 'start' }}>
        <div className="bz-form">
          {post?.status === 'fallida' && <Note>No se pudo publicar: {Object.entries(post.results || {}).filter(([, v]) => v?.error).map(([k, v]) => `${NETWORKS[k]?.label || 'Error'}: ${v?.error || 'error'}`).join(' · ') || 'error de la red'}. Revisa y vuelve a programar.{already.length > 0 && ` Ya salió en ${already.map(k => NETWORKS[k].label).join(' y ')}: ahí no se repite.`}</Note>}
          {post?.status === 'publicada' && <Note kind="ok">Publicada {new Date(post.scheduled_at).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. {Object.entries(post.results || {}).map(([k, v]) => v?.url ? <a key={k} className="bz-link" href={v.url} target="_blank" rel="noopener noreferrer"> Ver en {NETWORKS[k]?.label}</a> : null)}</Note>}
          <div className="bz-field">Dónde
            <div style={{ display: 'grid', gap: 8 }}>{Object.entries(NETWORKS).map(([k, n]) => {
              const on = nets.includes(k);
              return <label key={k} className={`bz-net ${on ? 'on' : ''}`}><input type="checkbox" checked={on} disabled={!canEdit} onChange={() => setNets(on ? nets.filter(x => x !== k) : [...nets, k])} style={{ accentColor: 'var(--bz-violet)' }} />
                <span style={{ flex: 1 }}>{n.label}<small>{already.includes(k) ? 'Ya salió: no se repite' : connected.includes(k) ? (k === 'nexsocial' && meta?.nexsocialUser ? `Conectada: @${meta.nexsocialUser}` : 'Conectada') : 'Sin conectar: conéctala antes de la hora o no saldrá'}</small></span></label>;
            })}</div>
          </div>
          <label className="bz-field">Texto
            <textarea rows={6} value={body} onChange={e => setBody(e.target.value)} disabled={!canEdit} placeholder="¿Qué quieres contarles hoy? Un producto nuevo, una promoción, cómo se hace…" />
            <span className="bz-help" style={{ textAlign: 'right', color: body.length > max ? 'var(--bz-red)' : undefined }}>{body.length.toLocaleString('es-CO')} / {max.toLocaleString('es-CO')}</span>
          </label>
          <div className="bz-field">Fotos
            <div className="bz-thumbs">
              {media.map((m, i) => <div key={m.path} className="bz-thumb">{urls[m.path] && <img src={urls[m.path]} alt="" />}{canEdit && <button onClick={() => setMedia(media.filter((_, j) => j !== i))} aria-label="Quitar foto"><X size={12} /></button>}</div>)}
              {Array.from({ length: up }, (_, i) => <div key={'up' + i} className="bz-thumb loading" role="status" aria-label="Subiendo foto" />)}
              {canEdit && media.length + up < 10 && <label className="bz-thumb" style={{ display: 'grid', placeItems: 'center', cursor: 'pointer', border: '1.5px dashed #c9cde0', background: '#fafbfe' }} aria-label="Agregar fotos"><ImageIcon size={20} style={{ color: 'var(--bz-faint)' }} /><input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => { addPhotos(e.target.files); e.target.value = ''; }} /></label>}
            </div>
            {needsPhoto && <span className="bz-help" style={{ color: 'var(--bz-amber)' }}>Instagram necesita al menos una foto.</span>}
            {canEdit && cropped.length > 0 && <span className="bz-help" role="status" style={{ color: 'var(--bz-amber)' }}>{cropped.length > 1 ? `Las fotos ${cropped.slice(0, -1).join(', ')} y ${cropped.at(-1)} tienen` : `La foto ${cropped[0]} tiene`} otro formato que la primera: {crops.map(n => NETWORKS[n].label).join(' e ')} {cropped.length > 1 ? 'las' : 'la'} {crops.length > 1 ? 'pueden' : 'puede'} recortar. Usa fotos del mismo formato si no quieres que se corte nada.</span>}
          </div>
          <label className="bz-field">Cuándo
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} disabled={!canEdit} style={{ flex: 1, minWidth: 200 }} />
              {canEdit && <button className="bz-btn ghost sm" type="button" onClick={setBest}><Sparkles size={14} />Mejor hora ({bestHour}:00)</button>}</div>
            <span className="bz-help">La mejor hora es cuando más te escriben tus clientes.</span>
          </label>
          <Err msg={err} />
        </div>
        <div>
          <div className="bz-field" style={{ marginBottom: 8 }}>Vista previa</div>
          <div className="bz-preview">
            <div className="bz-preview-h"><Avatar name={shop.name} size={30} /><b>{shop.name}</b></div>
            {first ? <img src={first} alt="" /> : media.length ? <div style={{ aspectRatio: '1', background: '#eef0f7' }} /> : null}
            <p>{body || <span className="bz-help">Tu texto aparecerá aquí.</span>}</p>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
