// Noticias de la tienda: lo que el dueño publica (novedad, oferta, lanzamiento, aviso) y le salta
// al cliente como notificación en la página, con campana y contador de no leídas.
// Viven en state.news; a la tienda publicada solo viajan las vigentes (publicDoc).
import { uid } from '../seed.js';

export const NEWS_KINDS = {
  novedad: { label: 'Novedad', emoji: '✨', color: '#0a84ff' },
  oferta: { label: 'Oferta', emoji: '🔥', color: '#ff375f' },
  lanzamiento: { label: 'Lanzamiento', emoji: '🚀', color: '#5e5ce6' },
  aviso: { label: 'Aviso', emoji: '📣', color: '#ff9f0a' },
  regalo: { label: 'Regalo', emoji: '🎁', color: '#30d158' },
};

export const newNews = () => ({ id: uid('nw'), kind: 'novedad', title: '', body: '', image: '', link: '', cta: 'Ver ahora', popup: true, pin: false, status: 'borrador', startsAt: '', endsAt: '', createdAt: new Date().toISOString(), stats: { views: 0, clicks: 0 } });

export function liveNews(list, now = Date.now()) {
  return (list || []).filter(n => n.status === 'publicada' && n.title && (!n.startsAt || new Date(n.startsAt).getTime() <= now) && (!n.endsAt || new Date(n.endsAt).getTime() > now))
    .sort((a, b) => (b.pin - a.pin) || String(b.publishedAt || b.createdAt).localeCompare(String(a.publishedAt || a.createdAt)));
}
// Lo que viaja al público (sin estadísticas ni borradores).
export const publicNews = list => liveNews(list).slice(0, 20).map(({ stats, ...n }) => n);

export function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4);
  return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : m < 43200 ? `hace ${Math.floor(m / 1440)} d` : new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}
