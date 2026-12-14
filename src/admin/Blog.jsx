import React, { useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Copy, Eye, Pencil, BookOpen, Bold, Italic, Heading2, Heading3, List, ListOrdered, Quote, Link2, Image as ImageIcon, ShoppingBag, Youtube, Minus, ArrowLeft, Menu as MenuIcon } from 'lucide-react';
import { useStore } from '../store.jsx';
import { uid } from '../seed.js';
import { Card, Btn, Badge, Empty, Field, TagPicker } from '../ui.jsx';
import { UploadImage } from '../editor/Editor.jsx';
import { storeImage } from './media.js';
import { ShopCtx, themeVars, themeAttrs } from '../sections/registry.jsx';
import { PostBody } from '../storefront/Blog.jsx';
import { POST_STATUS, newPost, slugId, isLive, postDate, readingMinutes } from '../blog.js';

const fakeShop = { add: () => {}, count: 0, open: () => {}, qtyOf: () => 0, lines: [] };
const TONE = { borrador: 'gray', publicado: 'green', programado: 'blue' };
const localInput = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

export default function Blog() {
  const { state, mutate } = useStore();
  const posts = state.blog || [];
  const [editing, setEditing] = useState(null);
  const inMenu = state.menus?.[0]?.items?.some(i => i.link === '#/tienda/blog');
  const create = () => {
    const id = uid('post');
    mutate(st => { st.blog ||= []; st.blog.unshift(newPost(id, st.settings.storeName)); });
    setEditing(id);
  };
  if (editing && posts.some(p => p.id === editing)) return <PostEditor id={editing} onBack={() => setEditing(null)} />;
  const sorted = [...posts].sort((a, b) => String(b.publishAt || b.updatedAt).localeCompare(String(a.publishAt || a.updatedAt)));
  return (
    <div className="stack">
      {!inMenu && posts.some(p => isLive(p)) && (
        <Card><div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}><span>Tu blog aún no aparece en el menú de la tienda.</span>
          <Btn icon={MenuIcon} onClick={() => mutate(st => st.menus[0].items.push({ label: 'Blog', link: '#/tienda/blog' }))}>Agregar «Blog» al menú</Btn></div></Card>
      )}
      <Card pad={false} title="Entradas del blog" actions={<div className="row" style={{ gap: 6 }}>
        <a className="btn" href="#/tienda/blog" target="_blank" rel="noreferrer"><Eye size={15} /> Ver blog</a>
        <Btn variant="primary" icon={Plus} onClick={create}>Nueva entrada</Btn></div>}>
        {!sorted.length ? <Empty icon={BookOpen} title="Aún no tienes entradas" text="Escribe guías, ideas de regalo o novedades. Ayudan a que te encuentren en Google y puedes poner productos dentro del texto." action={<Btn variant="primary" icon={Plus} onClick={create}>Escribir la primera</Btn>} /> : (
          <table className="table"><thead><tr><th>Entrada</th><th>Estado</th><th>Fecha</th><th>Etiquetas</th><th /></tr></thead>
            <tbody>{sorted.map(p => (
              <tr key={p.id}>
                <td><button className="link-btn blog-row" onClick={() => setEditing(p.id)}>{p.cover ? <img src={p.cover} alt="" /> : <span className="blog-ph"><BookOpen size={16} /></span>}<b>{p.title || 'Sin título'}</b></button></td>
                <td><Badge tone={TONE[p.status]}>{POST_STATUS.find(s => s[0] === p.status)?.[1]}{p.status === 'programado' && isLive(p) ? ' · ya salió' : ''}</Badge></td>
                <td className="muted">{p.status === 'borrador' ? 'Editado ' + new Date(p.updatedAt).toLocaleDateString('es-CO') : postDate(p)}</td>
                <td className="muted sm">{(p.tags || []).join(', ')}</td>
                <td className="r"><div className="row end">
                  <button className="icon-btn" title="Editar" onClick={() => setEditing(p.id)}><Pencil size={16} /></button>
                  {isLive(p) && <a className="icon-btn" title="Ver" href={'#/tienda/blog/' + p.slug} target="_blank" rel="noreferrer"><Eye size={16} /></a>}
                  <button className="icon-btn" title="Duplicar" onClick={() => mutate(st => { const c = { ...structuredClone(p), id: uid('post'), title: p.title + ' (copia)', slug: p.slug + '-copia', status: 'borrador', publishAt: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; st.blog.unshift(c); })}><Copy size={16} /></button>
                  <button className="icon-btn" title="Eliminar" onClick={() => confirm(`¿Eliminar «${p.title || 'Sin título'}»?`) && mutate(st => { st.blog = st.blog.filter(x => x.id !== p.id); })}><Trash2 size={16} /></button>
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

function PostEditor({ id, onBack }) {
  const { state, mutate, server } = useStore();
  const post = state.blog.find(p => p.id === id);
  const ta = useRef(null);
  const [view, setView] = useState('dividido');
  const [pickProduct, setPickProduct] = useState(false);
  const [busy, setBusy] = useState(false);
  const edit = fn => mutate(st => { const p = st.blog.find(x => x.id === id); if (p) { fn(p); p.updatedAt = new Date().toISOString(); } });
  const set = (k, v) => edit(p => { p[k] = v; });
  const allTags = useMemo(() => [...new Set((state.blog || []).flatMap(p => p.tags || []))], [state.blog]);
  const slugTaken = post.slug && state.blog.some(p => p.id !== id && p.slug === post.slug);
  const problems = [!post.title.trim() && 'Ponle un título', !post.body.trim() && 'Escribe el texto', slugTaken && 'Esa dirección ya la usa otra entrada', post.status === 'programado' && !post.publishAt && 'Elige la fecha de publicación'].filter(Boolean);

  // Inserta formato alrededor de la selección (o en una línea nueva).
  const wrap = (before, after = before, placeholder = 'texto') => {
    const el = ta.current; const v = post.body; const a = el?.selectionStart ?? v.length; const b = el?.selectionEnd ?? v.length;
    const sel = v.slice(a, b) || placeholder;
    set('body', v.slice(0, a) + before + sel + after + v.slice(b));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + before.length, a + before.length + sel.length); });
  };
  const line = (prefix, placeholder = '') => {
    const el = ta.current; const v = post.body; const a = el?.selectionStart ?? v.length; const b = el?.selectionEnd ?? a;
    const start = v.lastIndexOf('\n', a - 1) + 1;
    const sel = v.slice(start, b);
    const lines = (sel || placeholder).split('\n').map((l, i) => (typeof prefix === 'function' ? prefix(i) : prefix) + l.replace(/^(#{1,3}\s|>\s?|[-*]\s|\d+[.)]\s)/, ''));
    set('body', v.slice(0, start) + lines.join('\n') + v.slice(b));
    requestAnimationFrame(() => el?.focus());
  };
  const block = text => {
    const el = ta.current; const v = post.body; const a = el?.selectionEnd ?? v.length;
    const pre = v.slice(0, a).replace(/\n*$/, ''); const post2 = v.slice(a).replace(/^\n*/, '');
    const nv = (pre ? pre + '\n\n' : '') + text + '\n\n' + post2;
    set('body', nv);
    requestAnimationFrame(() => { el?.focus(); const pos = (pre ? pre.length + 2 : 0) + text.length + 2; el?.setSelectionRange(pos, pos); });
  };
  const link = () => { const url = prompt('Enlace (https://… o una página de tu tienda, ej: #/tienda/coleccion/todo)'); if (url) wrap('[', `](${url.trim()})`, 'texto del enlace'); };
  const video = () => { const url = prompt('Pega el enlace del video de YouTube'); if (url) block(url.trim()); };
  const image = async file => {
    if (!file) return; setBusy(true);
    try { const url = await storeImage(file, server); mutate(st => { st.files ||= []; st.files.unshift({ url, at: new Date().toISOString(), name: file.name }); }); block(`![${file.name.replace(/\.\w+$/, '')}](${url})`); }
    catch (e) { alert(e.message); }
    setBusy(false);
  };
  const tools = [
    [Heading2, 'Título de sección', () => line('## ', 'Título de sección')], [Heading3, 'Subtítulo', () => line('### ', 'Subtítulo')],
    [Bold, 'Negrita', () => wrap('**')], [Italic, 'Cursiva', () => wrap('*')],
    [List, 'Lista', () => line('- ', 'Elemento')], [ListOrdered, 'Lista numerada', () => line(i => `${i + 1}. `, 'Paso')],
    [Quote, 'Cita', () => line('> ', 'Una frase destacada')], [Link2, 'Enlace', link],
    [ShoppingBag, 'Producto', () => setPickProduct(v => !v)], [Youtube, 'Video de YouTube', video], [Minus, 'Separador', () => block('---')],
  ];
  const publish = () => {
    if (problems.length) return alert('Antes de publicar: ' + problems.join(' · '));
    edit(p => { p.status = 'publicado'; p.publishAt ||= new Date().toISOString(); if (!p.slug) p.slug = slugId(p.title) || p.id; });
  };
  const t = state.theme;
  const seoTitle = post.seo?.title || `${post.title || 'Título de la entrada'} · ${state.settings.storeName}`;
  const seoDesc = post.seo?.description || post.excerpt || 'Escribe un resumen: es lo que la gente ve en Google antes de entrar.';
  return (
    <div className="stack">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row" style={{ gap: 10 }}><Btn icon={ArrowLeft} onClick={onBack}>Entradas</Btn><Badge tone={TONE[post.status]}>{POST_STATUS.find(s => s[0] === post.status)?.[1]}</Badge><span className="muted sm">{readingMinutes(post.body)} min de lectura · se guarda solo</span></div>
        <div className="row" style={{ gap: 6 }}>
          <div className="ios-seg">{[['escribir', 'Escribir'], ['dividido', 'Lado a lado'], ['vista', 'Vista previa']].map(([v, l]) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{l}</button>)}</div>
          {post.status === 'borrador' ? <Btn variant="primary" onClick={publish}>Publicar</Btn> : <Btn onClick={() => set('status', 'borrador')}>Pasar a borrador</Btn>}
        </div>
      </div>
      <div className="blog-grid">
        <div className="stack">
          <Card>
            <input className="input blog-title" placeholder="Título de la entrada" value={post.title} onChange={e => edit(p => { const auto = !p.slug || p.slug === slugId(p.title); p.title = e.target.value; if (auto && p.status === 'borrador') p.slug = slugId(e.target.value); })} />
            <div className={'blog-edit ' + view}>
              {view !== 'vista' && <div className="blog-write">
                <div className="blog-tools" role="toolbar" aria-label="Formato">
                  {tools.map(([I, label, fn]) => <button key={label} type="button" className="icon-btn" title={label} aria-label={label} onClick={fn}><I size={16} /></button>)}
                  <label className={'icon-btn' + (busy ? ' busy' : '')} title="Imagen" aria-label="Imagen"><ImageIcon size={16} /><input type="file" accept="image/*" hidden onChange={e => image(e.target.files[0])} /></label>
                </div>
                {pickProduct && <div className="blog-pick">{state.products.filter(p => p.status === 'activo').slice(0, 60).map(p => <button key={p.id} type="button" onClick={() => { block(`[[producto:${p.slug}]]`); setPickProduct(false); }}>{p.image && <img src={p.image} alt="" />}<span>{p.title}</span></button>)}</div>}
                <textarea ref={ta} className="input blog-body" value={post.body} onChange={e => set('body', e.target.value)} placeholder={'Empieza a escribir…\n\nUsa los botones de arriba para títulos, listas, fotos, videos o para meter un producto que se puede comprar desde el artículo.'} />
              </div>}
              {view !== 'escribir' && <div className="blog-preview">
                <ShopCtx.Provider value={fakeShop}>
                  <div className={'sf' + (t.glass ? ' sf-glass' : '')} style={themeVars(t)} {...themeAttrs(t)} inert="">
                    <div className="sf-wrap" style={{ padding: '20px 4px' }}>
                      <p className="sf-eyebrow">{(post.tags || []).join(' · ') || 'Blog'}</p>
                      <h1 className="sf-h2">{post.title || 'Título de la entrada'}</h1>
                      {post.cover && <img className="sf-post-cover" src={post.cover} alt="" />}
                      <PostBody body={post.body || '*Aquí verás tu artículo tal como sale en la tienda.*'} />
                    </div>
                  </div>
                </ShopCtx.Provider>
              </div>}
            </div>
          </Card>
        </div>
        <div className="stack">
          <Card title="Publicación">
            <Field label="Estado"><select className="input" value={post.status} onChange={e => edit(p => { p.status = e.target.value; if (p.status === 'publicado') p.publishAt ||= new Date().toISOString(); if (!p.slug) p.slug = slugId(p.title) || p.id; })}>{POST_STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            {post.status !== 'borrador' && <Field label={post.status === 'programado' ? 'Sale el' : 'Fecha'} hint={post.status === 'programado' ? 'Aparece sola en la tienda a esa hora.' : ''}><input className="input" type="datetime-local" value={localInput(post.publishAt)} onChange={e => set('publishAt', e.target.value ? new Date(e.target.value).toISOString() : '')} /></Field>}
            <Field label="Autor"><input className="input" value={post.author || ''} onChange={e => set('author', e.target.value)} /></Field>
            <Field label="Etiquetas"><TagPicker value={post.tags || []} options={allTags} onChange={v => set('tags', v)} placeholder="Ej: Guías, Regalos" /></Field>
            {problems.length > 0 && post.status !== 'borrador' && <p className="ai-err sm">{problems.join(' · ')}</p>}
          </Card>
          <Card title="Portada">
            {post.cover ? <img className="blog-cover" src={post.cover} alt="" /> : <div className="img-ph">Sin portada</div>}
            <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}><UploadImage onDone={u => set('cover', u)} />{post.cover && <Btn onClick={() => set('cover', '')}>Quitar</Btn>}</div>
            <input className="input" style={{ marginTop: 8 }} placeholder="…o pega la URL de una imagen (https://)" value={post.cover} onChange={e => set('cover', /^https:\/\//.test(e.target.value) || !e.target.value ? e.target.value : post.cover)} />
          </Card>
          <Card title="Resumen">
            <textarea className="input" rows={3} maxLength={300} value={post.excerpt} onChange={e => set('excerpt', e.target.value)} placeholder="Una o dos frases. Sale en la lista del blog y en Google." />
          </Card>
          <Card title="Google (SEO)">
            <div className="seo-prev"><span className="seo-url">{(state.settings.storeUrl || 'tutienda.com').replace(/^https?:\/\//, '').split('?')[0]} › blog › {post.slug || 'entrada'}</span><b>{seoTitle.slice(0, 65)}</b><span>{seoDesc.slice(0, 160)}</span></div>
            <Field label={`Título para Google (${(post.seo?.title || '').length}/65)`}><input className="input" maxLength={70} value={post.seo?.title || ''} placeholder={seoTitle} onChange={e => edit(p => { p.seo = { ...p.seo, title: e.target.value }; })} /></Field>
            <Field label={`Descripción (${(post.seo?.description || '').length}/160)`}><textarea className="input" rows={2} maxLength={170} value={post.seo?.description || ''} placeholder={post.excerpt || ''} onChange={e => edit(p => { p.seo = { ...p.seo, description: e.target.value }; })} /></Field>
            <Field label="Dirección" hint={slugTaken ? 'Ya existe otra entrada con esta dirección.' : ''}><input className="input mono" value={post.slug} onChange={e => set('slug', slugId(e.target.value))} /></Field>
          </Card>
        </div>
      </div>
    </div>
  );
}
