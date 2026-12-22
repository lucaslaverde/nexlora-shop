// Vistas y clics de las noticias en la tienda publicada: van a la bandeja del panel como «evento»
// (submit_inbox tiene su propio límite por hora) y el panel los suma en ingest().
import { rpc, publicSlug } from '../server/client.js';

const sent = new Set();
export function submitEvent(newsId, kind) {
  const k = newsId + ':' + kind;
  if (sent.has(k)) return; sent.add(k); // una vez por visita
  rpc('submit_inbox', { p_slug: publicSlug(), p_type: 'evento', p_data: { news: String(newsId).slice(0, 40), kind: kind === 'click' ? 'click' : 'view' } }).catch(() => {});
}

// En el panel: suma el evento a la noticia (solo si existe).
export function applyNewsEvent(st, it) {
  const n = (st.news || []).find(x => x.id === it.news);
  if (!n) return;
  n.stats ||= { views: 0, clicks: 0 };
  if (it.kind === 'click') n.stats.clicks++; else n.stats.views++;
}
