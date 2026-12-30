// Varias tiendas en una sola cuenta (lo que Shopify no tiene: allá cada tienda es una cuenta aparte).
// En modo demo cada tienda guarda sus datos aparte en este navegador; con servidor, cada tienda
// es una fila de `shops` del mismo dueño y se cambia sin cerrar sesión.
const LIST = 'nx-stores'; const CUR = 'nx-store-current';
export const DEFAULT_STORES = [
  { id: 'aurora', name: 'Café Aurora', color: '#7a3e1d', template: 'aurora' },
  { id: 'popkids', name: 'POP KIDS', color: '#ff3d7f', template: 'popkids' },
  { id: 'nova', name: 'NOVA Gadgets', color: '#0a84ff', template: 'nova' },
  { id: 'print3d', name: 'Nexlora 3D', color: '#ff5a1f', template: 'print3d' },
  { id: 'market', name: 'Nexlora Market', color: '#0f766e', template: 'market' },
  { id: 'nucleo', name: 'Núcleo Computadores', color: '#d6452b', template: 'nucleo' },
  { id: 'perfumes', name: 'Ámbar Perfumería', color: '#b08d57', template: 'perfumes' },
];
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } };

export function listStores() {
  // Las tiendas de prueba nuevas aparecen aunque el navegador ya tenga una lista guardada.
  try { const l = JSON.parse(get(LIST) || 'null'); if (Array.isArray(l) && l.length) return [...l, ...DEFAULT_STORES.filter(d => !l.some(x => x.id === d.id))]; } catch { /* */ }
  return DEFAULT_STORES;
}
export const currentStore = () => { const id = get(CUR); const l = listStores(); return l.find(x => x.id === id) || l[0]; };
export const storageKey = (base, id) => (id === 'aurora' ? base : base + ':' + id);
export function switchStore(id) { set(CUR, id); location.hash = '#/'; location.reload(); }
export function addStore(name, template = 'vacia') {
  const id = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) + '-' + Math.random().toString(36).slice(2, 5);
  const colors = ['#2ec5ff', '#7c5cff', '#20c997', '#ff8a3d', '#e64980'];
  set(LIST, JSON.stringify([...listStores(), { id, name, color: colors[listStores().length % colors.length], template }]));
  return id;
}
// Con servidor: qué tienda del dueño está abierta.
export const currentShopId = () => get('nx-shop-current');
export const setCurrentShopId = id => set('nx-shop-current', id);
