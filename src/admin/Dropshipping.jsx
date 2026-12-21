// Dropshipping: conectar proveedores, traer sus productos con tu margen y pedirles lo que vendes.
// El pedido automático al proveedor está APAGADO y bloqueado: gasta dinero real, necesita la conexión
// en el servidor (las llaves nunca van en el navegador) y la aprobación del dueño.
import React, { useMemo, useState } from 'react';
import { Truck, Download, Search, Check, Copy, MessageCircle, Lock, Star, Calculator, PackageCheck, Link2, ShieldCheck, RefreshCw } from 'lucide-react';
import { useStore, money, fmtDate } from '../store.jsx';
import { Card, Badge, PageHead, Tabs, Btn, Field, Empty, Toggle } from '../ui.jsx';
import { PROVIDERS, SAMPLE_CATALOG, CATEGORY_LABEL, dropSettings, salePrice, ruleFor, marginPct, importItem, repriceAll, isDropship, forwardQueue, supplierMessage, apiPreview, providerById } from '../commerce/dropship.js';
import './dropship.css';

const TABS = [{ id: 'inicio', label: 'Cómo funciona' }, { id: 'catalogo', label: 'Catálogo del proveedor' }, { id: 'productos', label: 'Mis productos de proveedor' }, { id: 'pedidos', label: 'Pedidos al proveedor' }, { id: 'conexiones', label: 'Conexiones' }];

export default function Dropshipping({ tab = 'inicio' }) {
  const t = TABS.some(x => x.id === tab) ? tab : 'inicio';
  return (
    <div className="page">
      <PageHead back="#/proveedores" title="Dropshipping" subtitle="Vende productos de un proveedor que despacha directo a tu cliente. Tú pones el precio y te quedas con la diferencia." />
      <Tabs className="subnav-tabs" value={t} onChange={x => (location.hash = '#/proveedores/dropshipping' + (x === 'inicio' ? '' : '/' + x))} tabs={TABS} />
      {t === 'inicio' && <Overview />}
      {t === 'catalogo' && <Catalog />}
      {t === 'productos' && <MyProducts />}
      {t === 'pedidos' && <Forward />}
      {t === 'conexiones' && <Connections />}
    </div>
  );
}

function Overview() {
  const { state } = useStore();
  const S = state.settings;
  const mine = state.products.filter(isDropship);
  const q = forwardQueue(state);
  const pending = q.filter(r => !r.fw);
  return (
    <div className="stack">
      <div className="stat-strip">
        <div><span>Productos de proveedor</span><b>{mine.length}</b><small>{mine.filter(p => p.status === 'activo').length} a la venta</small></div>
        <div className={pending.length ? 'warn' : ''}><span>Pedidos por pedirle al proveedor</span><b>{pending.length}</b></div>
        <div><span>Ganancia en esos pedidos</span><b>{money(pending.reduce((a, r) => a + r.profit, 0), S)}</b><small>antes de envío y comisiones</small></div>
        <div><span>Pedido automático</span><b>Apagado</b><small>espera tu aprobación</small></div>
      </div>
      <Card title="Así funciona">
        <ol className="ds-steps">
          <li><b>Eliges productos</b> del catálogo del proveedor y los traes a tu tienda con tu margen. Llegan en borrador para que revises fotos y textos.</li>
          <li><b>Tu cliente compra</b> en tu tienda, como cualquier pedido (contra entrega, transferencia o en línea).</li>
          <li><b>Le pides al proveedor</b> que lo despache a tu cliente. Hoy lo haces con un clic que copia el pedido; cuando conectes el proveedor en el servidor y lo apruebes, se puede hacer solo.</li>
          <li><b>Te quedas con la diferencia</b> entre lo que pagó el cliente y lo que cobra el proveedor.</li>
        </ol>
        <p className="muted sm">Ante el cliente el vendedor eres tú: tus datos van en la política de datos, los términos y la garantía, aunque el producto lo despache otro. Por eso conviene vender solo lo que el proveedor garantiza y probar una unidad antes.</p>
      </Card>
      <Card title="Con quién empezar">
        <div className="ds-provs">
          {PROVIDERS.map(p => (
            <div key={p.id} className={'ds-prov' + (p.recommended ? ' rec' : '')}>
              <div className="row between"><b>{p.name}</b>{p.recommended ? <Badge tone="green"><Star size={11} /> Recomendado</Badge> : <Badge tone={p.model === 'prepago' ? 'purple' : 'blue'}>{p.model === 'prepago' ? 'Pagas antes' : 'Contra entrega'}</Badge>}</div>
              <p className="sm">{p.summary}</p>
              <dl className="ds-dl">
                <dt>Envíos</dt><dd>{p.shipping}</dd>
                <dt>Contra entrega</dt><dd>{p.cod}</dd>
                <dt>Costo</dt><dd>{p.cost}</dd>
                <dt>Conexión</dt><dd>{p.integration}</dd>
              </dl>
            </div>
          ))}
        </div>
        <p className="muted sm">Información pública revisada el 21 de diciembre de 2026. Las tarifas exactas no son públicas: pídelas por escrito antes de vender.</p>
      </Card>
      <MarginCard />
    </div>
  );
}

function MarginCard() {
  const { state, mutate } = useStore();
  const S = dropSettings(state);
  const set = patch => mutate(st => { st.settings.dropship = { ...dropSettings(st), rule: { ...dropSettings(st).rule, ...patch } }; });
  const [msg, setMsg] = useState('');
  const sample = [20000, 45000, 90000];
  return (
    <Card title={<span className="row" style={{ gap: 6 }}><Calculator size={16} /> Tu margen</span>}>
      <div className="grid-3">
        <Field label="Cómo subes el precio">
          <select className="input" value={S.rule.type} onChange={e => set({ type: e.target.value })}><option value="porcentaje">Porcentaje sobre el costo</option><option value="fijo">Valor fijo sobre el costo</option></select>
        </Field>
        <Field label={S.rule.type === 'fijo' ? 'Le sumas (COP)' : 'Le sumas (%)'}><input className="input" type="number" min="0" value={S.rule.value} onChange={e => set({ value: Math.max(0, +e.target.value) })} /></Field>
        <Field label="Ganancia mínima por unidad (COP)" hint="Para que los productos baratos también dejen plata."><input className="input" type="number" min="0" step="1000" value={S.rule.minProfit} onChange={e => set({ minProfit: Math.max(0, +e.target.value) })} /></Field>
      </div>
      <label className="row" style={{ gap: 8, marginTop: 6 }}><input type="checkbox" checked={S.rule.round === '900'} onChange={e => set({ round: e.target.checked ? '900' : 'none' })} /> Redondear a precios terminados en 900 (por ejemplo $ 39.900)</label>
      <div className="ds-examples">{sample.map(c => { const p = salePrice(c, S.rule); return <div key={c}><span className="muted sm">Costo {money(c, state.settings)}</span><b>{money(p, state.settings)}</b><span className="sm">ganas {money(p - c, state.settings)} · {marginPct(p, c)} %</span></div>; })}</div>
      <div className="row" style={{ gap: 8 }}>
        <Btn icon={RefreshCw} onClick={() => { let n = 0; mutate(st => { n = repriceAll(st); }); setMsg(n ? `${n} precio(s) actualizados con la regla nueva.` : 'Tus precios ya siguen esta regla.'); }}>Aplicar a mis productos de proveedor</Btn>
        {msg && <span className="muted sm">{msg}</span>}
      </div>
      <p className="muted sm">El envío, la comisión del proveedor y el recaudo de contra entrega se descuentan de esta ganancia. Revisa tu tabla con el proveedor.</p>
    </Card>
  );
}

function Catalog() {
  const { state, mutate } = useStore();
  const S = dropSettings(state);
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [prov, setProv] = useState('');
  const [done, setDone] = useState('');
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const imported = new Set(state.products.filter(isDropship).map(p => p.dropship.sourceId));
  const list = SAMPLE_CATALOG.filter(i => (!cat || i.category === cat) && (!prov || i.provider === prov) && (!q || norm(i.title).includes(norm(q))));
  const add = items => { let n = 0; mutate(st => { for (const i of items) if (!st.products.some(p => p.dropship?.sourceId === i.id)) { importItem(st, i); n++; } }); setDone(n ? `${n} producto(s) agregados en borrador. Revísalos en «Mis productos de proveedor».` : 'Ya los tenías.'); };
  return (
    <div className="stack">
      <div className="ds-note"><b>Catálogo de ejemplo.</b> Son productos y costos de muestra para probar el flujo y tu margen. Cuando conectes un proveedor, aquí aparece su catálogo real.</div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div className="ds-search"><Search size={15} /><input className="input" placeholder="Buscar en el catálogo" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar en el catálogo" /></div>
        <select className="input" style={{ maxWidth: 220 }} value={cat} onChange={e => setCat(e.target.value)} aria-label="Categoría"><option value="">Todas las categorías</option>{Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="input" style={{ maxWidth: 200 }} value={prov} onChange={e => setProv(e.target.value)} aria-label="Proveedor"><option value="">Todos los proveedores</option>{[...new Set(SAMPLE_CATALOG.map(i => i.provider))].map(k => <option key={k} value={k}>{providerById(k)?.name}</option>)}</select>
        <Btn variant="primary" icon={Download} disabled={!list.some(i => !imported.has(i.id))} onClick={() => add(list.filter(i => !imported.has(i.id)))}>Traer los {list.filter(i => !imported.has(i.id)).length} que ves</Btn>
      </div>
      {done && <p className="ds-ok"><Check size={14} /> {done}</p>}
      <div className="ds-grid">
        {list.map(i => {
          const price = salePrice(i.cost, ruleFor(S, i.category)); const has = imported.has(i.id);
          return (
            <div key={i.id} className="ds-item">
              <img src={i.image} alt="" loading="lazy" />
              <div className="ds-item-b">
                <span className="muted sm">{providerById(i.provider)?.name} · {CATEGORY_LABEL[i.category]}</span>
                <b>{i.title}</b>
                <div className="ds-nums"><span>Costo <b>{money(i.cost, state.settings)}</b></span><span>Vendes a <b>{money(price, state.settings)}</b></span></div>
                <div className="ds-nums sm"><span className="ds-gain">Ganas {money(price - i.cost, state.settings)}</span><span className="muted">Entrega {i.shipDays} días{i.intl ? ' · importado' : ''} · stock {i.stock}</span></div>
                {has ? <Badge tone="green"><Check size={11} /> En tu tienda</Badge> : <Btn icon={Download} onClick={() => add([i])}>Traer a mi tienda</Btn>}
              </div>
            </div>
          );
        })}
      </div>
      {!list.length && <Card><Empty icon={Search} title="Nada con esos filtros" text="Prueba otra palabra o quita un filtro." /></Card>}
    </div>
  );
}

function MyProducts() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const list = state.products.filter(isDropship);
  if (!list.length) return <Card><Empty icon={Truck} title="Aún no traes productos de proveedor" text="Elige en el catálogo y quedan en borrador para revisarlos." action={<a className="btn primary" href="#/proveedores/dropshipping/catalogo">Ver el catálogo</a>} /></Card>;
  const setStatus = (id, status) => mutate(st => { const p = st.products.find(x => x.id === id); if (p) p.status = status; });
  const drafts = list.filter(p => p.status === 'borrador');
  return (
    <Card pad={false} title={`${list.length} productos de proveedor`} actions={drafts.length ? <Btn variant="primary" icon={Check} onClick={() => mutate(st => st.products.forEach(p => { if (isDropship(p) && p.status === 'borrador') p.status = 'activo'; }))}>Poner a la venta los {drafts.length} en borrador</Btn> : null}>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Producto</th><th>Proveedor</th><th className="r">Costo</th><th className="r">Precio</th><th className="r">Ganas</th><th>Estado</th><th /></tr></thead>
          <tbody>{list.map(p => (
            <tr key={p.id}>
              <td><div className="row" style={{ gap: 8 }}><img className="rv-thumb" src={p.image} alt="" /><a href={'#/productos/' + p.id}>{p.title}</a></div></td>
              <td className="sm">{providerById(p.dropship.provider)?.name}<div className="muted sm">entrega {p.dropship.shipDays} días</div></td>
              <td className="r">{money(p.dropship.cost, S)}</td>
              <td className="r"><b>{money(p.price, S)}</b></td>
              <td className="r ds-gain">{money(p.price - p.dropship.cost, S)}<div className="muted sm">{marginPct(p.price, p.dropship.cost)} %</div></td>
              <td><Badge tone={p.status === 'activo' ? 'green' : 'gray'}>{p.status === 'activo' ? 'a la venta' : p.status}</Badge></td>
              <td className="r">{p.status === 'activo' ? <Btn onClick={() => setStatus(p.id, 'borrador')}>Pausar</Btn> : <Btn onClick={() => setStatus(p.id, 'activo')}>Vender</Btn>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </Card>
  );
}

function Forward() {
  const { state, mutate } = useStore();
  const S = state.settings;
  const D = dropSettings(state);
  const q = forwardQueue(state);
  const [open, setOpen] = useState(null); const [copied, setCopied] = useState('');
  const mark = (id, status) => mutate(st => { const d = dropSettings(st); st.settings.dropship = { ...d, forwarded: { ...d.forwarded, [id]: { status, at: new Date().toISOString(), by: 'manual' } } }; });
  const copy = async (txt, key) => { try { await navigator.clipboard?.writeText(txt); setCopied(key); setTimeout(() => setCopied(''), 2000); } catch { setCopied('no'); } };
  return (
    <div className="stack">
      <Card>
        <div className="row between setting-row">
          <div>
            <b className="row" style={{ gap: 6 }}><Lock size={15} /> Pedido automático al proveedor</b>
            <p className="muted sm">Cuando está prendido, cada venta se le pide sola al proveedor y él cobra de tu saldo o de tu recaudo. Gasta tu dinero, así que está apagado. Se puede prender cuando el proveedor esté conectado en el servidor y tú lo apruebes.</p>
          </div>
          <Toggle checked={false} disabled onChange={() => {}} />
        </div>
      </Card>
      {!q.length && <Card><Empty icon={PackageCheck} title="No hay pedidos con productos de proveedor" text="Cuando un cliente compre un producto traído de un proveedor, aparece aquí para pedírselo." /></Card>}
      {q.map(r => (
        <Card key={r.order.id} title={<span>Pedido #{r.order.number} <span className="muted sm">· {fmtDate(r.order.createdAt)}</span></span>} actions={r.fw ? <Badge tone="green">{r.fw.status === 'pedido' ? 'Pedido al proveedor' : r.fw.status}</Badge> : <Badge tone="yellow">Por pedir</Badge>}>
          <div className="ds-nums"><span>Cobraste <b>{money(r.sale, S)}</b></span><span>El proveedor cobra <b>{money(r.cost, S)}</b></span><span className="ds-gain">Ganas <b>{money(r.profit, S)}</b></span><span className="muted sm">{r.order.paymentMethod === 'contraentrega' ? 'Contra entrega' : r.order.payment}</span></div>
          {r.provs.map(pid => {
            const msg = supplierMessage(state, r, pid);
            const key = r.order.id + pid;
            return (
              <div key={pid} className="ds-fw">
                <div className="row between"><b>{providerById(pid)?.name}</b><span className="muted sm">{r.groups[pid].length} producto(s)</span></div>
                <pre className="ds-msg">{msg}</pre>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <Btn icon={Copy} onClick={() => copy(msg, key)}>{copied === key ? 'Copiado' : 'Copiar pedido'}</Btn>
                  <a className="btn" href={'https://wa.me/?text=' + encodeURIComponent(msg)} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Abrir en WhatsApp</a>
                  <Btn onClick={() => setOpen(open === key ? null : key)}>{open === key ? 'Ocultar' : 'Ver lo que iría por API'}</Btn>
                  {!r.fw && <Btn variant="primary" icon={Check} onClick={() => mark(r.order.id, 'pedido')}>Ya se lo pedí</Btn>}
                </div>
                {open === key && <pre className="ds-msg mono">{JSON.stringify(apiPreview(state, r, pid), null, 2)}</pre>}
              </div>
            );
          })}
        </Card>
      ))}
      {D.auto && <p className="ai-err">El pedido automático no debería estar prendido. Avísale al dueño.</p>}
    </div>
  );
}

function Connections() {
  const { server } = useStore();
  const owner = server?.mode === 'owner';
  return (
    <div className="stack">
      <Card title={<span className="row" style={{ gap: 6 }}><ShieldCheck size={16} /> Por qué las llaves no van aquí</span>}>
        <p className="sm" style={{ marginTop: 0 }}>Para pedirle al proveedor desde la tienda se usa una llave (token) de tu cuenta del proveedor. Con esa llave se pueden crear pedidos que gastan tu dinero, así que nunca se guarda en el navegador: va en el servidor, igual que las de Wompi y Brevo.</p>
        <p className="muted sm">{owner ? 'Tu tienda está conectada al servidor, pero todavía falta instalar ahí la conexión con proveedores. Queda para el siguiente paso, con tu aprobación.' : 'Esta tienda está en modo demo: puedes probar todo menos la conexión real.'}</p>
      </Card>
      <div className="ds-provs">
        {PROVIDERS.filter(p => p.api === 'token').map(p => (
          <div key={p.id} className="ds-prov">
            <div className="row between"><b><Link2 size={14} /> {p.name}</b><Badge tone="gray">Sin conectar</Badge></div>
            <p className="sm">{p.integration}</p>
            <ol className="muted sm ds-steps">
              {p.id === 'dropi' ? <>
                <li>Crea tu cuenta de dropshipper en Dropi (cédula, selfie y cuenta bancaria a tu nombre).</li>
                <li>En Dropi, entra a «Mis tiendas» y crea una tienda con la dirección de tu tienda de Nexlora.</li>
                <li>Dropi te muestra un token. No lo pegues en el chat ni aquí: se guardará en el servidor cuando activemos la conexión.</li>
              </> : <>
                <li>Crea tu cuenta en CJ Dropshipping.</li>
                <li>En su panel de desarrolladores genera tu llave de API.</li>
                <li>Los pedidos se crean sin pagar; pagar con tu saldo CJ solo se activaría con tu aprobación.</li>
              </>}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
