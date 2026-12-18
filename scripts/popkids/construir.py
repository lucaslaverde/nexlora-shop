# Construye src/stores/popkids-catalog.js con el catálogo REAL de popkids.com.co (Shopify, tema Prestige).
#
# Paso 1 (descargar, desde la carpeta scripts/popkids):
#   node catalogo.mjs   -> catalogo.json  (products.json + colecciones públicas, sin llaves)
#   node fichas.mjs     -> fichas.json    (plegables Características / Recomendaciones de cada ficha)
# Paso 2:  python construir.py <carpeta con catalogo.json y fichas.json>
#
# Fotos por color (igual que se resolvió en Odoo): Shopify solo enlaza a la variante la PRIMERA foto
# de cada color; las siguientes, hasta la próxima foto enlazada, son del mismo color (bloques en el
# orden de Shopify). Solo se quitan copias EXACTAS (misma URL), nunca fotos "parecidas".
# Inventario: la API pública solo dice disponible / agotado, no cantidades. Disponible = STOCK_DISPONIBLE
# unidades (provisional) hasta que se cargue el inventario real.
import json, re, sys, html, os

SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'stores', 'popkids-catalog.js')
STOCK_DISPONIBLE = 10
SKIP_COLS = {'all', 'black-week', 'tuallas', 'vestido-tutu'}
TOP = ['nina', 'ninos']

cat = json.load(open(os.path.join(SRC, 'catalogo.json'), encoding='utf8'))
try:
    fichas = json.load(open(os.path.join(SRC, 'fichas.json'), encoding='utf8'))
except FileNotFoundError:
    fichas = {}

def clean_url(u):
    return re.sub(r'\?.*$', '', u)

def text_of(body):
    t = re.sub(r'</p>\s*<p[^>]*>', '\n\n', body or '')
    t = re.sub(r'<br\s*/?>', '\n', t)
    t = re.sub(r'<[^>]+>', '', t)
    return html.unescape(t).strip()

def nice_title(t):
    # Shopify los tiene en MAYÚSCULAS; el tema Prestige los muestra en mayúsculas igual.
    small = {'de', 'con', 'y', 'en', 'a', 'el', 'la'}
    words = t.strip().lower().split()
    return ' '.join(w if (i and w in small) else w[:1].upper() + w[1:] for i, w in enumerate(words))

cols = {c['handle']: c for c in cat['cols']}
members = cat['members']
prod_cols = {}
for h, lst in members.items():
    if h in SKIP_COLS:
        continue
    for ph in lst:
        prod_cols.setdefault(ph, []).append(h)

products = []
report = []
for p in cat['prods']:
    opts = [o for o in p['options'] if not (o['name'] == 'Title' and o['values'] == ['Default Title'])]
    names = [o['name'] for o in opts]
    color_name = next((n for n in names if n.lower() in ('color', 'colour')), None)
    vmap = {}
    variants = []
    for v in p['variants']:
        o = {}
        for i, n in enumerate(names):
            o[n] = v.get('option%d' % (i + 1))
        vmap[v['id']] = o
        price = int(float(v['price']))
        cmp = int(float(v['compare_at_price'])) if v.get('compare_at_price') else None
        variants.append({'id': 'pkv%d' % v['id'], 'options': o, 'price': price, 'compareAt': cmp if cmp and cmp > price else None,
                         'stock': STOCK_DISPONIBLE if v['available'] else 0, 'sku': v.get('sku') or '', 'image': ''})
    # Fotos por bloques de color.
    images, seen, cur = [], set(), None
    first_color = opts[names.index(color_name)]['values'][0] if color_name else None
    for im in sorted(p['images'], key=lambda x: x['position']):
        key = clean_url(im['src'])
        if im['variant_ids'] and color_name:
            cs = {vmap[x][color_name] for x in im['variant_ids'] if x in vmap}
            if len(cs) == 1:
                cur = cs.pop()
        if key in seen:
            continue
        seen.add(key)
        entry = {'src': im['src'], 'alt': nice_title(p['title'])}
        if color_name:
            entry['color'] = cur or first_color
        images.append(entry)
    if color_name:
        for v in variants:
            c = v['options'][color_name]
            v['image'] = next((i['src'] for i in images if i.get('color') == c), '')
        counts = {}
        for i in images:
            counts[i['color']] = counts.get(i['color'], 0) + 1
        report.append('%s: %s' % (p['handle'], ', '.join('%s %d' % kv for kv in counts.items())))
    cl = prod_cols.get(p['handle'], [])
    top = next((t for t in TOP if t in cl), cl[0] if cl else 'nina')
    details = [{'q': q.capitalize() if q.isupper() else q, 'a': a} for q, a in (fichas.get(p['handle']) or {}).items() if q.lower() != 'descripción']
    prices = [v['price'] for v in variants]
    cmps = [v['compareAt'] for v in variants if v['compareAt']]
    products.append({
        'id': 'pk%d' % p['id'], 'title': nice_title(p['title']), 'slug': p['handle'],
        'price': min(prices), 'compareAt': max(cmps) if cmps else None, 'cost': 0,
        'sku': (variants[0]['sku'] or '')[:6], 'stock': sum(v['stock'] for v in variants),
        'status': 'activo', 'collection': top, 'collections': [c for c in cl if c != top],
        'type': nice_title(p['product_type'] or ''), 'tags': [t for t in p['tags'] if t], 'vendor': 'POP KIDS',
        'description': text_of(p['body_html']), 'details': details,
        'image': images[0]['src'] if images else '', 'images': images,
        'options': [{'name': o['name'], 'values': o['values']} for o in opts],
        'variants': variants, 'shopifyId': p['id'],
    })

collections = []
for h in ['ninos', 'nina'] + sorted(k for k in members if k not in SKIP_COLS and k not in TOP and members[k]):
    if h not in cols or not members.get(h):
        continue
    c = cols[h]
    img = (c.get('image') or {}).get('src') or next((x['image'] for x in products if x['slug'] in members[h] and x['image']), '')
    ids = {x['slug']: x['id'] for x in products}
    collections.append({'id': h, 'title': c['title'].strip(), 'description': text_of(c.get('body_html')), 'image': img, 'order': [ids[x] for x in members[h] if x in ids]})

about = (fichas.get('__quienes') or '').replace('Navegar a la siguiente sección', '').strip()
with open(OUT, 'w', encoding='utf8') as f:
    f.write('// GENERADO por scripts/popkids/construir.py desde el catálogo público de popkids.com.co. No editar a mano.\n')
    f.write('export const pkProducts = %s;\n' % json.dumps(products, ensure_ascii=False))
    f.write('export const pkCollections = %s;\n' % json.dumps(collections, ensure_ascii=False))
    f.write('export const pkAbout = %s;\n' % json.dumps(about, ensure_ascii=False))
print('productos', len(products), 'colecciones', len(collections), 'con fichas', sum(1 for p in products if p['details']))
print('\n'.join(report))
