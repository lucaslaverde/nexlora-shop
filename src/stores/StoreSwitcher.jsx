// Cambiar de tienda en un clic (o con Alt+1, Alt+2…), sin cerrar sesión.
import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useStore } from '../store.jsx';
import { listStores, currentStore, switchStore, addStore, setCurrentShopId } from './registry.js';

export default function StoreSwitcher() {
  const { state, server } = useStore();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const owner = server.mode === 'owner';
  const stores = owner ? (server.shops || []).map((x, i) => ({ id: x.id, name: x.name, color: ['#ff3d7f', '#7c5cff', '#2ec5ff', '#20c997', '#ff8a3d'][i % 5] })) : listStores();
  const cur = owner ? server.shop?.id : currentStore().id;
  const go = id => { if (id === cur) return setOpen(false); if (owner) { setCurrentShopId(id); location.hash = '#/'; location.reload(); } else switchStore(id); };
  const create = () => {
    setOpen(false);
    if (owner) return server.newShop();
    const name = prompt('Nombre de la nueva tienda');
    if (name?.trim()) switchStore(addStore(name.trim()));
  };
  useEffect(() => {
    const k = e => { if (e.altKey && /^[1-9]$/.test(e.key) && stores[+e.key - 1]) { e.preventDefault(); go(stores[+e.key - 1].id); } };
    const out = e => { if (!box.current?.contains(e.target)) setOpen(false); };
    addEventListener('keydown', k); addEventListener('mousedown', out);
    return () => { removeEventListener('keydown', k); removeEventListener('mousedown', out); };
  });
  const me = stores.find(x => x.id === cur);
  const status = owner ? (server.error ? '⚠️ sin guardar' : server.saving ? 'Guardando…' : '● Guardado en el servidor') : `Modo demo · ${stores.length} tiendas`;
  return (
    <div className="sw" ref={box}>
      <button className="store-pill sw-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Cambiar de tienda">
        <i className="sw-dot" style={{ background: me?.color || 'var(--brand)' }}>{(state.settings.storeName || '?').slice(0, 1)}</i>
        <span className="sw-txt"><b>{state.settings.storeName}</b><span>{status}</span></span>
        <ChevronsUpDown size={15} />
      </button>
      {open && (
        <div className="sw-menu" role="menu">
          <div className="sw-h">Tus tiendas</div>
          {stores.map((x, i) => (
            <button key={x.id} role="menuitem" className={'sw-item' + (x.id === cur ? ' on' : '')} onClick={() => go(x.id)}>
              <i className="sw-dot" style={{ background: x.color }}>{x.name.slice(0, 1)}</i>
              <span>{x.name}</span>
              {x.id === cur ? <Check size={15} /> : i < 9 && <kbd>Alt {i + 1}</kbd>}
            </button>
          ))}
          <button className="sw-item sw-new" onClick={create}><Plus size={15} /> Nueva tienda</button>
        </div>
      )}
    </div>
  );
}
