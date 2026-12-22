// Noticias: publica novedades, ofertas y avisos que le saltan al cliente en la tienda
// (aviso emergente + campana con contador). Con vistas y clics.
import React, { useState } from 'react';
import { Plus, Trash2, Eye, MousePointerClick, Pin, Send, Copy } from 'lucide-react';
import { useStore } from '../store.jsx';
import { Card, PageHead, Field, Toggle, Btn, Badge, Empty, Combo } from '../ui.jsx';
import { NEWS_KINDS, newNews, liveNews, ago } from '../nexo/news.js';
import '../nexo/nexo.css';

const TRow = ({ label, checked, onChange }) => <div className="row between setting-row"><span>{label}</span><Toggle checked={checked} onChange={onChange} label={label} /></div>;
const toLocal = iso => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');
const fromLocal = v => (v ? new Date(v).toISOString() : '');

export default function News({ id }) {
  const { state, mutate } = useStore();
  const list = [...(state.news || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const live = new Set(liveNews(state.news).map(n => n.id));
  const sel = list.find(n => n.id === id);
  const add = () => { const n = newNews(); mutate(st => { (st.news ||= []).unshift(n); }); location.hash = '#/noticias/' + n.id; };
  if (sel) return <Editor n={sel} live={live.has(sel.id)} />;
  return (
    <div className="page">
      <PageHead title="Noticias" subtitle="Lo que publiques le salta al cliente en la tienda con una campanita y un aviso «🔔 Nuevo». Ideal para lanzamientos, ofertas relámpago y avisos." actions={<Btn variant="primary" icon={Plus} onClick={add}>Nueva noticia</Btn>} />
      {!list.length ? <Card><Empty title="Aún no hay noticias" text="Crea la primera: un lanzamiento, una oferta o un aviso de envíos." action={<Btn variant="primary" icon={Plus} onClick={add}>Nueva noticia</Btn>} /></Card> : (
        <Card>
          <div className="nx-admin-list">
            {list.map(n => { const k = NEWS_KINDS[n.kind] || NEWS_KINDS.novedad; const ctr = n.stats?.views ? Math.round((n.stats.clicks / n.stats.views) * 100) : 0; return (
              <a key={n.id} className="nx-admin-it" href={'#/noticias/' + n.id}>
                {n.image ? <img src={n.image} alt="" /> : <span className="nx-news-em" style={{ '--k': k.color }}>{k.emoji}</span>}
                <span className="grow"><b>{n.title || 'Sin título'}</b><small className="muted">{k.label} · {ago(n.publishedAt || n.createdAt)}{n.endsAt ? ` · hasta ${new Date(n.endsAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}` : ''}</small></span>
                {n.pin && <Pin size={14} />}
                <span className="muted sm nx-stat"><Eye size={13} /> {n.stats?.views || 0}</span>
                <span className="muted sm nx-stat"><MousePointerClick size={13} /> {n.stats?.clicks || 0}{n.stats?.views ? ` (${ctr} %)` : ''}</span>
                <Badge tone={live.has(n.id) ? 'green' : n.status === 'publicada' ? 'orange' : 'gray'}>{live.has(n.id) ? 'En la tienda' : n.status === 'publicada' ? 'Programada / vencida' : 'Borrador'}</Badge>
              </a>
            ); })}
          </div>
        </Card>
      )}
      <Card title="Cómo se ve">
        <p className="muted sm">En la tienda aparece una campana con el número de novedades sin ver. La noticia más nueva con «Aparece sola» salta como aviso a los 2 segundos, una sola vez por persona. No sale en el checkout.</p>
        <TRow checked={state.settings.newsBell !== false} onChange={v => mutate(st => { st.settings.newsBell = v; })} label="Mostrar la campana de novedades en la tienda" />
      </Card>
    </div>
  );
}

function Editor({ n, live }) {
  const { state, mutate } = useStore();
  const set = patch => mutate(st => { const x = st.news.find(y => y.id === n.id); Object.assign(x, patch); });
  const k = NEWS_KINDS[n.kind] || NEWS_KINDS.novedad;
  const links = [['', 'Sin enlace'], ['/', 'Inicio de la tienda'], ['/buscar', 'Catálogo'], ...state.products.filter(p => p.status === 'activo').map(p => ['/producto/' + p.slug, 'Producto · ' + p.title]), ...(state.collections || []).map(c => ['/coleccion/' + c.slug, 'Colección · ' + c.title])];
  const publish = () => set({ status: 'publicada', publishedAt: new Date().toISOString() });
  return (
    <div className="page">
      <PageHead back="#/noticias" title={n.title || 'Nueva noticia'} subtitle={live ? 'Está en la tienda ahora.' : n.status === 'publicada' ? 'Publicada, pero fuera de las fechas.' : 'Borrador: el cliente aún no la ve.'}
        actions={<>
          <Btn icon={Trash2} onClick={() => { if (confirm('¿Borrar esta noticia?')) { mutate(st => { st.news = st.news.filter(x => x.id !== n.id); }); location.hash = '#/noticias'; } }}>Borrar</Btn>
          <Btn icon={Copy} onClick={() => { const c = { ...structuredClone(n), ...newNews(), kind: n.kind, title: n.title + ' (copia)', body: n.body, image: n.image, link: n.link, cta: n.cta }; mutate(st => { st.news.unshift(c); }); location.hash = '#/noticias/' + c.id; }}>Duplicar</Btn>
          {n.status === 'publicada' ? <Btn onClick={() => set({ status: 'borrador' })}>Quitar de la tienda</Btn> : <Btn variant="primary" icon={Send} disabled={!n.title.trim()} onClick={publish}>Publicar</Btn>}
        </>} />
      <div className="grid-2 nx-news-edit">
        <Card title="Contenido">
          <div className="field"><span>Tipo</span><div className="nx-kinds">{Object.entries(NEWS_KINDS).map(([id, v]) => <button key={id} className={n.kind === id ? 'on' : ''} style={{ '--k': v.color }} onClick={() => set({ kind: id })}>{v.emoji} {v.label}</button>)}</div></div>
          <Field label="Título" hint="Corto y con gancho: «Llegó la colección de Navidad 🎄»."><input className="input" maxLength={80} value={n.title} onChange={e => set({ title: e.target.value })} /></Field>
          <Field label="Texto (opcional)"><textarea className="input" rows={3} maxLength={240} value={n.body} onChange={e => set({ body: e.target.value })} /></Field>
          <Field label="Imagen (opcional)" hint="Pega el enlace de una foto o elige la de un producto."><Combo value={n.image} onChange={v => set({ image: v })} options={[...new Set(state.products.map(p => p.image).filter(Boolean))].slice(0, 40).map(u => ({ value: u, label: state.products.find(p => p.image === u)?.title || u }))} placeholder="https://…" /></Field>
          <Field label="Al tocarla, lleva a"><select className="input" value={links.some(([v]) => v === n.link) ? n.link : '__otro'} onChange={e => set({ link: e.target.value === '__otro' ? 'https://' : e.target.value })}>{links.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="__otro">Otra dirección…</option></select>
            {!links.some(([v]) => v === n.link) && <input className="input" value={n.link} onChange={e => set({ link: e.target.value })} style={{ marginTop: 6 }} />}</Field>
          {n.link && <Field label="Texto del botón"><input className="input" maxLength={24} value={n.cta || ''} onChange={e => set({ cta: e.target.value })} /></Field>}
        </Card>
        <div>
          <Card title="Vista previa">
            <div className="nx-pop static" style={{ '--k': k.color }}>
              <div className="nx-pop-body">{n.image ? <img src={n.image} alt="" /> : <span className="nx-news-em">{k.emoji}</span>}
                <span><em>🔔 {k.label} · {state.settings.storeName}</em><b>{n.title || 'Título de la noticia'}</b>{n.body && <small>{n.body}</small>}{n.link && <u>{n.cta || 'Ver ahora'} →</u>}</span></div>
            </div>
          </Card>
          <Card title="Cuándo y cómo">
            <TRow checked={!!n.popup} onChange={v => set({ popup: v })} label="Aparece sola como aviso (una vez por persona)" />
            <TRow checked={!!n.pin} onChange={v => set({ pin: v })} label="Fijar arriba en la campana" />
            <div className="grid-2">
              <Field label="Desde (opcional)"><input className="input" type="datetime-local" value={toLocal(n.startsAt)} onChange={e => set({ startsAt: fromLocal(e.target.value) })} /></Field>
              <Field label="Hasta (opcional)"><input className="input" type="datetime-local" value={toLocal(n.endsAt)} onChange={e => set({ endsAt: fromLocal(e.target.value) })} /></Field>
            </div>
            <p className="muted sm"><Eye size={13} /> {n.stats?.views || 0} vieron el aviso · <MousePointerClick size={13} /> {n.stats?.clicks || 0} lo tocaron</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
