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
const baseTag = { name: 'nx-base', transformIndexHtml: (html, ctx) => html.replace('%NX_BASE%', ctx.server ? '/' : BASE) };

export default defineConfig({ root, plugins: [react(), baseTag], base: './' });
