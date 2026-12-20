import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Raíz fija con barras normales y letra de disco en mayúscula: en Windows, si la ruta
// llega distinta, Vite puede empaquetar dos copias del mismo módulo y romper el contexto de React.
const root = fileURLToPath(new URL('.', import.meta.url))
  .split('\\').join('/')
  .replace(/^([a-z]):/, (m, d) => d.toUpperCase() + ':')
  .replace(/\/$/, '');

// Carpeta donde se publica (GitHub Pages: /nexlora-shop/). Con dominio propio: NX_BASE=/ npm run build.
const BASE = process.env.NX_BASE || '/nexlora-shop/';
// Política de seguridad (CSP). En desarrollo, la básica (Vite mete scripts propios); en la página publicada,
// la estricta: scripts solo de este sitio y de las medidas (Meta, Google), nada de plugins, formularios
// solo a este sitio. GitHub Pages no deja poner cabeceras; con otro hosting, public/_headers la refuerza.
const CSP_DEV = "object-src 'none'; base-uri 'self'; form-action 'self'";
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://connect.facebook.net https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https: wss:",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com https://maps.google.com https://www.google.com",
  "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", 'upgrade-insecure-requests',
].join('; ');
const baseTag = { name: 'nx-base', transformIndexHtml: (html, ctx) => html.replace('%NX_BASE%', ctx.server ? '/' : BASE).replace('%NX_CSP%', ctx.server ? CSP_DEV : CSP) };

export default defineConfig({ root, plugins: [react(), baseTag], base: './' });
