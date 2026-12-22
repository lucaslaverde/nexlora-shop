// Campana de noticias en la tienda: contador de no leídas, panel con la lista y un aviso que
// aparece solo («🔔 Nuevo …») la primera vez que el cliente ve una noticia. Lo leído se guarda en
// este dispositivo (mineKey: no se mezcla entre tiendas).
import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store.jsx';
import { liveNews, NEWS_KINDS, ago } from '../nexo/news.js';
import { mineKey } from './tools.js';
import { track } from './tracking.js';
import { submitEvent } from '../nexo/newsStats.js';
import '../nexo/nexo.css';

const K = () => mineKey('nx-news-seen');
const read = () => { try { return JSON.parse(localStorage.getItem(K()) || '{}'); } catch { return {}; } };
const write = v => { try { localStorage.setItem(K(), JSON.stringify(v)); } catch { /* */ } };

export default function NewsBell({ path, preview }) {
  const { state, server, mutate } = useStore();
  const news = useMemo(() => liveNews(state.news), [state.news]);
  const [seen, setSeen] = useState(read);
  const [open, setOpen] = useState(false);
  const [pop, setPop] = useState(null);
  const unread = news.filter(n => !seen[n.id]).length;
  const live = server?.mode === 'public';
  const stat = (n, kind) => { if (live) submitEvent(n.id, kind); else if (!preview) mutate(st => { const x = (st.news || []).find(y => y.id === n.id); if (x) { x.stats ||= { views: 0, clicks: 0 }; x.stats[kind === 'click' ? 'clicks' : 'views']++; } }); };
  // Aviso emergente: la noticia más nueva con «aparece sola», una vez por persona, a los 2,5 s.
  useEffect(() => {
    if (preview || path.startsWith('/checkout')) return;
    const n = news.find(x => x.popup && !seen[x.id] && !read()['pop:' + x.id]);
    if (!n) return;
    const t = setTimeout(() => { setPop(n); write({ ...read(), ['pop:' + n.id]: Date.now() }); stat(n, 'view'); }, 2500);
    return () => clearTimeout(t);
  }, [news.map(n => n.id).join(), path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!pop) return; const t = setTimeout(() => setPop(null), 12000); return () => clearTimeout(t); }, [pop]);
  if (!news.length || state.settings.newsBell === false) return null;
  const markAll = () => { const v = { ...read() }; news.forEach(n => { v[n.id] = Date.now(); }); write(v); setSeen(v); };
  const go = n => {
    const v = { ...read(), [n.id]: Date.now() }; write(v); setSeen(v); setPop(null); setOpen(false); stat(n, 'click');
    if (live) track('news', { id: n.id, title: n.title });
    if (n.link) { if (/^https?:/.test(n.link)) window.open(n.link, '_blank', 'noopener'); else location.hash = n.link.startsWith('#') ? n.link : '#/tienda' + (n.link.startsWith('/') ? n.link : '/' + n.link); }
  };
  const K2 = n => NEWS_KINDS[n.kind] || NEWS_KINDS.novedad;
  return (
    <>
      <button className={'nx-bell' + (unread ? ' ring' : '')} onClick={() => { setOpen(!open); setPop(null); }} aria-label={`Novedades${unread ? `: ${unread} sin ver` : ''}`} aria-expanded={open}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1z" /></svg>
        {unread > 0 && <i>{unread > 9 ? '9+' : unread}</i>}
      </button>
      {open && <div className="nx-news" role="dialog" aria-label="Novedades">
        <div className="nx-news-h"><b>Novedades</b>{unread > 0 && <button onClick={markAll}>Marcar todo como visto</button>}<button aria-label="Cerrar" onClick={() => setOpen(false)}>×</button></div>
        <div className="nx-news-list">
          {news.map(n => (
            <button key={n.id} className={'nx-news-it' + (seen[n.id] ? '' : ' new')} onClick={() => go(n)} style={{ '--k': K2(n).color }}>
              {n.image ? <img src={n.image} alt="" loading="lazy" /> : <span className="nx-news-em">{K2(n).emoji}</span>}
              <span className="nx-news-tx"><em>{K2(n).label} · {ago(n.publishedAt || n.createdAt)}</em><b>{n.title}</b>{n.body && <small>{n.body}</small>}</span>
            </button>
          ))}
        </div>
      </div>}
      {pop && !open && <div className="nx-pop" role="status" style={{ '--k': K2(pop).color }}>
        <button className="nx-pop-x" aria-label="Cerrar aviso" onClick={() => { setPop(null); }}>×</button>
        <button className="nx-pop-body" onClick={() => go(pop)}>
          {pop.image ? <img src={pop.image} alt="" /> : <span className="nx-news-em">{K2(pop).emoji}</span>}
          <span><em>🔔 {K2(pop).label} · {state.settings.storeName}</em><b>{pop.title}</b>{pop.body && <small>{pop.body}</small>}{pop.link && <u>{pop.cta || 'Ver ahora'} →</u>}</span>
        </button>
      </div>}
    </>
  );
}
