// Medición de la tienda publicada: Meta Pixel y Google Analytics 4.
// Solo corre en la tienda real (no en el panel ni en la vista previa) y solo si el dueño puso los IDs
// en Configuración → General → Medición. Eventos: vista de página, ver producto, agregar al carrito,
// iniciar compra y compra.
let ready = false; let cfg = {};

export const cookieChoice = () => { try { return localStorage.getItem('nx-cookies') || ''; } catch { return ''; } };
export const setCookieChoice = v => { try { localStorage.setItem('nx-cookies', v); } catch { /* */ } };

export function initTracking(settings) {
  if (cookieChoice() !== 'si') return; // sin consentimiento no se carga nada de terceros
  const t = settings?.tracking || {};
  const pixel = /^\d{6,20}$/.test(t.metaPixel || '') ? t.metaPixel : '';
  const ga = /^G-[A-Z0-9]{4,15}$/.test(t.ga4 || '') ? t.ga4 : '';
  if (ready || (!pixel && !ga)) return;
  ready = true; cfg = { pixel, ga };
  if (pixel) {
    /* eslint-disable */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', pixel);
  }
  if (ga) {
    const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ga; document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date()); window.gtag('config', ga, { send_page_view: false });
  }
}

export function track(event, data = {}) {
  if (!ready) return;
  try {
    if (event === 'page') {
      if (cfg.pixel) window.fbq('track', 'PageView');
      if (cfg.ga) window.gtag('event', 'page_view', { page_title: document.title, page_location: location.href });
    } else if (event === 'view') {
      if (cfg.pixel) window.fbq('track', 'ViewContent', { content_ids: [data.id], content_name: data.title, content_type: 'product', value: data.value, currency: 'COP' });
      if (cfg.ga) window.gtag('event', 'view_item', { currency: 'COP', value: data.value, items: [{ item_id: data.id, item_name: data.title, price: data.value }] });
    } else if (event === 'add') {
      if (cfg.pixel) window.fbq('track', 'AddToCart', { content_ids: [data.id], content_name: data.title, value: data.value, currency: 'COP' });
      if (cfg.ga) window.gtag('event', 'add_to_cart', { currency: 'COP', value: data.value, items: [{ item_id: data.id, item_name: data.title, price: data.value, quantity: data.qty || 1 }] });
    } else if (event === 'checkout') {
      if (cfg.pixel) window.fbq('track', 'InitiateCheckout', { value: data.value, currency: 'COP' });
      if (cfg.ga) window.gtag('event', 'begin_checkout', { currency: 'COP', value: data.value });
    } else if (event === 'purchase') {
      if (cfg.pixel) window.fbq('track', 'Purchase', { value: data.value, currency: 'COP', content_ids: data.ids });
      if (cfg.ga) window.gtag('event', 'purchase', { transaction_id: String(data.number), currency: 'COP', value: data.value, shipping: data.shipping || 0 });
    }
  } catch { /* la medición nunca rompe la tienda */ }
}
