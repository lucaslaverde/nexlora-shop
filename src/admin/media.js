// Fotos de productos: se comprimen en el navegador (WebP) antes de guardarlas.
// · Con servidor (dueño conectado): se suben a Supabase Storage, carpeta de la tienda, y se guarda solo la URL.
// · En la demo: se guardan dentro de los datos del navegador, más pequeñas (el espacio es limitado).
import { sb } from '../server/client.js';

export const productImages = p => {
  const list = (p.images || []).filter(i => i?.src);
  if (!list.length && p.image) return [{ src: p.image, alt: '' }];
  return list;
};

async function toBlob(file, max, q) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return await new Promise(r => c.toBlob(r, 'image/webp', q));
}
const toDataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });

export async function storeImage(file, server) {
  if (!/^image\//.test(file.type)) throw new Error(`«${file.name}» no es una imagen.`);
  if (file.size > 25 * 1024 * 1024) throw new Error(`«${file.name}» pesa más de 25 MB.`);
  if (server?.mode === 'owner' && server.shop?.id) {
    const blob = await toBlob(file, 1600, 0.84);
    const c = await sb();
    const path = `${server.shop.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.webp`;
    const { error } = await c.storage.from('media').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' });
    if (error) throw new Error('No se pudo subir la foto: ' + error.message);
    return c.storage.from('media').getPublicUrl(path).data.publicUrl;
  }
  return toDataUrl(await toBlob(file, 900, 0.74));
}
