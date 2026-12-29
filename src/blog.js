// Blog de la tienda: datos y formato del texto (sin React, lo usa también la sincronización).
// El cuerpo se escribe en un formato sencillo tipo Markdown, sin HTML: así nadie puede meter código.
//   ## Título · ### Subtítulo · **negrita** · *cursiva* · [texto](enlace) · - lista · 1. lista
//   > cita · ![descripción](imagen) · [[producto:slug]] · una línea con un enlace de YouTube · ---

export const POST_STATUS = [['borrador', 'Borrador'], ['publicado', 'Publicado'], ['programado', 'Programado']];

export const postUrl = p => '#/tienda/blog/' + p.slug;
export const isLive = (p, now = new Date()) => p.status === 'publicado' || (p.status === 'programado' && !!p.publishAt && new Date(p.publishAt) <= now);
export const publishedPosts = st => (st.blog || []).filter(p => isLive(p)).sort((a, b) => String(b.publishAt || b.createdAt).localeCompare(String(a.publishAt || a.createdAt)));
// Lo que viaja a la tienda pública: solo lo publicado (o programado, para que salga solo a su hora).
export const publicPosts = st => (st.blog || []).filter(p => p.status === 'publicado' || p.status === 'programado').map(p => ({ ...p, notes: undefined }));

export const postDate = p => new Date(p.publishAt || p.createdAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
export const readingMinutes = body => Math.max(1, Math.round(String(body || '').split(/\s+/).filter(Boolean).length / 200));

export function safeUrl(u, { image } = {}) {
  const s = String(u || '').trim();
  if (image) return /^https:\/\//i.test(s) || /^data:image\/(png|jpe?g|webp|gif);/i.test(s) ? s : '';
  return /^(https?:\/\/|mailto:|#\/)/i.test(s) ? s : '';
}

// Enlaces de botones: deja rutas, anclas y esquemas normales; corta javascript:, data: y parecidos.
// Se lee con URL, igual que el navegador, para que espacios o saltos escondidos no engañen el filtro.
export function safeLink(u, porDefecto = '#') {
  const s = String(u || '').trim(); if (!s) return porDefecto;
  try { return ['http:', 'https:', 'mailto:', 'tel:', 'sms:', 'whatsapp:'].includes(new URL(s, 'https://x.invalid/').protocol) ? s : porDefecto; } catch { return porDefecto; }
}

export function youtubeId(line) {
  const m = String(line).trim().match(/^https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})\S*$/i);
  return m ? m[1] : null;
}

// Texto en línea → partes: { t: 'text' | 'b' | 'i' | 'a', v, href }.
export function inline(text) {
  const out = []; const re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m;
  const s = String(text);
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ t: 'text', v: s.slice(last, m.index) });
    if (m[1] != null) out.push({ t: 'b', v: m[1] });
    else if (m[2] != null) out.push({ t: 'i', v: m[2] });
    else { const href = safeUrl(m[4]); out.push(href ? { t: 'a', v: m[3], href } : { t: 'text', v: m[3] }); }
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
}

// Cuerpo → bloques.
export function parseBody(body) {
  const lines = String(body || '').replace(/\r/g, '').split('\n');
  const blocks = []; let para = [];
  const flush = () => { if (para.length) { blocks.push({ t: 'p', v: para.join(' ') }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]; const l = raw.trim();
    if (!l) { flush(); continue; }
    let m;
    if ((m = l.match(/^\[\[producto:([\w-]+)\]\]$/i))) { flush(); blocks.push({ t: 'product', slug: m[1].toLowerCase() }); continue; }
    if ((m = l.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) { flush(); const src = safeUrl(m[2], { image: true }); if (src) blocks.push({ t: 'img', alt: m[1], src }); continue; }
    if (youtubeId(l)) { flush(); blocks.push({ t: 'video', id: youtubeId(l) }); continue; }
    if (/^(---|\*\*\*)$/.test(l)) { flush(); blocks.push({ t: 'hr' }); continue; }
    if ((m = l.match(/^(#{2,3})\s+(.*)$/))) { flush(); blocks.push({ t: m[1].length === 2 ? 'h2' : 'h3', v: m[2] }); continue; }
    if (/^#\s+/.test(l)) { flush(); blocks.push({ t: 'h2', v: l.replace(/^#\s+/, '') }); continue; }
    if (/^>\s?/.test(l)) {
      flush(); const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) { q.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
      i--; blocks.push({ t: 'quote', v: q.join(' ') }); continue;
    }
    if (/^([-*]|\d+[.)])\s+/.test(l)) {
      flush(); const ordered = /^\d/.test(l); const items = [];
      while (i < lines.length && /^([-*]|\d+[.)])\s+/.test(lines[i].trim())) { items.push(lines[i].trim().replace(/^([-*]|\d+[.)])\s+/, '')); i++; }
      i--; blocks.push({ t: ordered ? 'ol' : 'ul', items }); continue;
    }
    para.push(l);
  }
  flush();
  return blocks;
}

export const headings = body => parseBody(body).filter(b => b.t === 'h2').map(b => ({ text: b.v.replace(/\*+/g, ''), id: slugId(b.v) }));
export const slugId = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

export const newPost = (id, author = '') => ({
  id, title: '', slug: '', cover: '', excerpt: '', body: '', tags: [], author,
  status: 'borrador', publishAt: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  seo: { title: '', description: '' },
});

// Entradas de ejemplo para tiendas de demostración (no para la tienda real).
export const SAMPLE_POSTS = (products = []) => {
  const p = products.filter(x => x.status === 'activo');
  const now = Date.now();
  return [
    { id: 'post-demo-1', title: 'Cómo elegir el regalo perfecto (sin estrés)', slug: 'como-elegir-el-regalo-perfecto', cover: 'https://images.unsplash.com/photo-1513201099705-a9746e1e201f?w=1400&q=80&auto=format&fit=crop',
      excerpt: 'Una guía corta para acertar siempre: piensa en la persona, no en el precio.', tags: ['Guías', 'Regalos'], author: 'El equipo', status: 'publicado',
      publishAt: new Date(now - 3 * 864e5).toISOString(), createdAt: new Date(now - 4 * 864e5).toISOString(), updatedAt: new Date(now - 3 * 864e5).toISOString(), seo: { title: '', description: '' },
      body: `Elegir un regalo no tiene que ser difícil. Estas son las tres preguntas que nos hacemos antes de recomendar algo.\n\n## 1. ¿Qué usa todos los días?\n\nLo que se usa a diario se recuerda. Un objeto **útil y bonito** gana a uno caro que se queda guardado.\n\n## 2. ¿Qué le gusta de verdad?\n\n- Sus colores favoritos\n- Sus series, juegos o deportes\n- Algo de su ciudad o de un viaje\n\n> El mejor regalo es el que dice «me acordé de ti».\n\n${p[0] ? `[[producto:${p[0].slug}]]\n\n` : ''}## 3. ¿Puede ser personalizado?\n\nUn nombre, una fecha o una frase lo vuelven único. Mira [todo el catálogo](#/tienda/coleccion/todo) y elige con calma.` },
    { id: 'post-demo-2', title: '5 ideas para decorar tu escritorio', slug: '5-ideas-para-decorar-tu-escritorio', cover: 'https://images.unsplash.com/photo-1497032628192-86f99bcd76bc?w=1400&q=80&auto=format&fit=crop',
      excerpt: 'Pequeños cambios que hacen tu espacio más ordenado y con más personalidad.', tags: ['Ideas'], author: 'El equipo', status: 'publicado',
      publishAt: new Date(now - 9 * 864e5).toISOString(), createdAt: new Date(now - 10 * 864e5).toISOString(), updatedAt: new Date(now - 9 * 864e5).toISOString(), seo: { title: '', description: '' },
      body: `Tu escritorio dice mucho de ti. Con pocas piezas puedes cambiarlo por completo.\n\n## Ordena primero\n\nUn organizador para cables y otro para lápices liberan espacio al instante.\n\n${p[1] ? `[[producto:${p[1].slug}]]\n\n` : ''}## Agrega luz cálida\n\nUna lámpara pequeña cambia el ambiente de noche.\n\n## Un detalle personal\n\n1. Una figura de tu personaje favorito\n2. Una planta pequeña\n3. Una foto enmarcada` },
  ];
};
