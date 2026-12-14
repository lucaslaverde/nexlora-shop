import React, { useContext, useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { ProductCard, ShopCtx } from '../sections/registry.jsx';
import { parseBody, inline, publishedPosts, postUrl, postDate, readingMinutes, headings, slugId } from '../blog.js';

const Inline = ({ text }) => inline(text).map((x, i) => x.t === 'b' ? <strong key={i}>{x.v}</strong> : x.t === 'i' ? <em key={i}>{x.v}</em> : x.t === 'a' ? <a key={i} className="sf-link" href={x.href} {...(/^https?:/.test(x.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{x.v}</a> : <React.Fragment key={i}>{x.v}</React.Fragment>);

function EmbeddedProduct({ slug }) {
  const { state } = useStore();
  const p = state.products.find(x => x.slug === slug && x.status === 'activo');
  if (!p) return null;
  return <div className="sf-post-product"><ProductCard p={p} /></div>;
}

// Cuerpo del artículo (también lo usa la vista previa del administrador).
export function PostBody({ body }) {
  return (
    <div className="sf-article">
      {parseBody(body).map((b, i) => {
        switch (b.t) {
          case 'h2': return <h2 key={i} id={slugId(b.v)}><Inline text={b.v} /></h2>;
          case 'h3': return <h3 key={i}><Inline text={b.v} /></h3>;
          case 'p': return <p key={i}><Inline text={b.v} /></p>;
          case 'ul': return <ul key={i}>{b.items.map((t, k) => <li key={k}><Inline text={t} /></li>)}</ul>;
          case 'ol': return <ol key={i}>{b.items.map((t, k) => <li key={k}><Inline text={t} /></li>)}</ol>;
          case 'quote': return <blockquote key={i}><Inline text={b.v} /></blockquote>;
          case 'img': return <figure key={i}><img src={b.src} alt={b.alt} loading="lazy" />{b.alt && <figcaption>{b.alt}</figcaption>}</figure>;
          case 'video': return <div key={i} className="sf-video"><iframe src={`https://www.youtube-nocookie.com/embed/${b.id}`} title="Video" loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen /></div>;
          case 'product': return <EmbeddedProduct key={i} slug={b.slug} />;
          case 'hr': return <hr key={i} />;
          default: return null;
        }
      })}
    </div>
  );
}

export function PostCard({ p, big }) {
  return (
    <a className={'sf-post' + (big ? ' big' : '')} href={postUrl(p)}>
      {p.cover ? <img src={p.cover} alt="" loading="lazy" /> : <span className="sf-post-ph" />}
      <span className="sf-post-txt">
        <small>{(p.tags || [])[0] || 'Blog'} · {postDate(p)}</small>
        <b>{p.title}</b>
        {p.excerpt && <span className="sf-muted">{p.excerpt}</span>}
      </span>
    </a>
  );
}

export function BlogIndex() {
  const { state } = useStore();
  const posts = publishedPosts(state);
  const tags = [...new Set(posts.flatMap(p => p.tags || []))];
  const [tag, setTag] = useState('');
  const list = posts.filter(p => !tag || (p.tags || []).includes(tag));
  const [first, ...rest] = list;
  return (
    <div className="sf-wrap sf-blog">
      <header className="sf-blog-head">
        <h1 className="sf-h1">{state.settings.blogTitle || 'Blog'}</h1>
        <p className="sf-lead">{state.settings.blogIntro || `Ideas, guías y novedades de ${state.settings.storeName}.`}</p>
        {tags.length > 1 && <div className="sf-chips-in">{['', ...tags].map(t => <button key={t || 'all'} className={tag === t ? "on" : ""} onClick={() => setTag(t)}>{t || 'Todo'}</button>)}</div>}
      </header>
      {!first ? <p className="sf-muted center" style={{ padding: '60px 0' }}>Pronto publicaremos nuestra primera entrada.</p> : <>
        <PostCard p={first} big />
        {rest.length > 0 && <div className="sf-grid" style={{ '--cols': 3, marginTop: 40 }}>{rest.map(p => <PostCard key={p.id} p={p} />)}</div>}
      </>}
    </div>
  );
}

export function BlogPost({ slug, post: override }) {
  const { state } = useStore();
  const shop = useContext(ShopCtx);
  const post = override || publishedPosts(state).find(p => p.slug === slug);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!post || override) return;
    // Datos estructurados para Google (artículo).
    const el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'nx-post-ld';
    el.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title, image: post.cover || undefined, datePublished: post.publishAt || post.createdAt, dateModified: post.updatedAt, author: { '@type': 'Person', name: post.author || state.settings.storeName }, publisher: { '@type': 'Organization', name: state.settings.storeName }, description: post.seo?.description || post.excerpt });
    document.getElementById('nx-post-ld')?.remove(); document.head.appendChild(el);
    return () => el.remove();
  }, [post?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!post) return <div className="sf-wrap center" style={{ padding: '120px 0' }}><h1 className="sf-h2">Entrada no encontrada</h1><a className="sf-btn" href="#/tienda/blog">Ver el blog</a></div>;
  const toc = headings(post.body);
  const related = publishedPosts(state).filter(p => p.id !== post.id).sort((a, b) => (b.tags || []).filter(t => (post.tags || []).includes(t)).length - (a.tags || []).filter(t => (post.tags || []).includes(t)).length).slice(0, 3);
  const url = location.href;
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: post.title, url }); } catch { /* cancelado */ } return; }
    navigator.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  return (
    <article className="sf-post-page">
      <div className="sf-wrap sf-narrow">
        <a className="sf-link sm" href="#/tienda/blog">← Blog</a>
        <p className="sf-eyebrow" style={{ marginTop: 18 }}>{(post.tags || []).join(' · ') || 'Blog'}</p>
        <h1 className="sf-h1">{post.title || 'Sin título'}</h1>
        {post.excerpt && <p className="sf-lead">{post.excerpt}</p>}
        <p className="sf-post-meta">{post.author && <>{post.author} · </>}{postDate(post)} · {readingMinutes(post.body)} min de lectura</p>
      </div>
      {post.cover && <div className="sf-wrap"><img className="sf-post-cover" src={post.cover} alt="" /></div>}
      <div className="sf-wrap sf-narrow">
        {toc.length >= 3 && <nav className="sf-toc" aria-label="En este artículo"><b>En este artículo</b>{toc.map(h => <a key={h.id} href={'#' + h.id} onClick={e => { e.preventDefault(); document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth' }); }}>{h.text}</a>)}</nav>}
        <PostBody body={post.body} />
        <div className="sf-post-foot">
          <div className="sf-chips-in">{(post.tags || []).map(t => <span key={t} className="sf-tag">{t}</span>)}</div>
          <button className="sf-btn ghost" onClick={share}>{copied ? 'Enlace copiado ✓' : 'Compartir'}</button>
        </div>
      </div>
      {related.length > 0 && <div className="sf-wrap" style={{ marginTop: 56 }}><h2 className="sf-h2">Sigue leyendo</h2><div className="sf-grid" style={{ '--cols': 3 }}>{related.map(p => <PostCard key={p.id} p={p} />)}</div></div>}
      {shop?.count > 0 && <div className="sf-wrap center" style={{ marginTop: 40 }}><button className="sf-btn" onClick={shop.open}>Ver mi carrito ({shop.count})</button></div>}
    </article>
  );
}
