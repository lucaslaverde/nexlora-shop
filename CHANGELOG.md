# Cambios de Nexlora Shop

## 21 de diciembre de 2026, noche (rama de trabajo, no publicado)

- Editor de la tienda: el panel izquierdo ya no corta los estilos, colores ni nombres; buscador dentro del editor (secciones, bloques y ajustes del tema).
- Tema: nuevos ajustes de tamaño del logo, tamaño de botones, títulos centrados, color de precios y animación al cargar.
- Pestaña «Ventanas» en el editor: editar los popups y paneles laterales (textos, imagen, color, cuándo salen, regalo) y verlos encima de la tienda; encender o apagar juegos con premio.
- Buscador de módulos en el menú lateral del panel (también encuentra las pestañas de Configuración).
- Chat de la tienda a la derecha (se puede pasar a la izquierda) con botón «Seguir por WhatsApp» que abre wa.me con el resumen de la conversación; número y opciones en Asistente de chat.
- Pantallas que decían «Próximamente» ahora tienen contenido: campos personalizados de producto (Contenido → Metaobjetos), guía de dominio propio, mercados, equipo y responsables, imagen para redes sociales, públicos para anuncios (CSV) y afiliados con enlace y comisión.
- Celular: el carrito muestra un ícono en pantallas pequeñas para que el nombre de la tienda no se corte.

## 2026-12-20 · Descuentos, envíos, contraentrega, temas, apps y revisión del panel

Rama: `claude/nexlora-lista-para-vender-aj2mph`. Sin publicar: la tienda en vivo no cambió.
Lo guardado antes se lee igual; sin los campos nuevos la tienda cobra exactamente como antes.

### Tienda online
- **Temas por tipo de negocio** (Tienda online › Temas): 8 temas completos (Sazón: comida; Tostado: café y artesanal; Pasarela: moda; Circuito: tecnología; Glow: belleza; Recreo: niños; Casa: hogar; Agenda: servicios). Cada uno trae estilo y página de inicio armada con los productos, el logo y el pie de página de la tienda.
  - «Instalar tema completo» deja la página de inicio como borrador; lo publicado no cambia hasta publicar en Personalizar.
  - Antes de cambiar se guarda una copia en «Mis temas» (estilo + página de inicio) para volver con un clic.
  - «Usar solo el estilo» no toca las secciones. Las 12 paletas anteriores siguen como «Paletas de estilo».
- **Editar código** (Tienda online › Editar código): `config/settings_data.json`, `assets/theme.css`, `templates/index.json` y un `.html` + `.css` por cada sección de código. Vista previa en vivo, Ctrl/Cmd + S, versiones para volver atrás, descarga de archivos. Se valida antes de guardar y se bloquea `@import`, `<script>`, `javascript:` y `expression(`.

### Descuentos
- Una sola lista con filtros (activos, programados, apagados, vencidos o agotados, con código, automáticos) y buscador.
- «Crear descuento» con los 4 tipos de Shopify (monto en productos, compra X lleva Y, monto en el pedido, envío gratis) más el escalonado.
- Editor: método (código o automático), valor, a qué aplica, requisito mínimo, usos, **combinaciones** (productos, pedido, envío) y fechas.
- Envío gratis automático por monto mínimo y, si se quiere, solo en ciertos departamentos.
- 10 plantillas listas que entran **apagadas** (no cambian precios hasta activarlas).
- Las direcciones viejas `#/descuentos/codigos` y `#/descuentos/automaticos` siguen funcionando como filtros.

### Escalonados
- Lista con los escalones en grande, aviso y botón «Quitar repetidos» (se queda el que está en vivo o el más usado).
- Aviso cuando dos escalonados en vivo se pisan en la misma colección.
- Editor con validación (unidades distintas, % que sube) y ejemplo en vivo de lo que paga el cliente.
- «Crear escalonado» ya no guarda una copia vacía en cada clic.

### Envíos y contraentrega
- Envíos: resumen, zonas en tabla, editor por zona con buscador de departamentos (un departamento elegido en otra zona se mueve), «Resto del país» y simulador de cuánto paga un cliente.
- Contraentrega: por zona (o por departamento), pedido mínimo nuevo (`minTotal`), máximo, recargo opcional al cliente (`fee`, se muestra antes de confirmar) y costo de recaudo aparte.

### Apps
- Gratis: Lista de deseos, Vistos recientemente, Pedido mínimo, Opción de regalo.
- De pago (14 días de prueba; el cobro del plan aún no está conectado): Se compran juntos, Etiquetas inteligentes.
- Wompi y Meta Pixel / Google Analytics ya no dicen «Próximamente»: llevan a su configuración.

### Checkout
- El código de descuento se aplica en un clic con el total al día; mientras llega, el botón dice «Calculando el total…». No deja confirmar con un código escrito sin aplicar.
- Muestra el envío gratis automático y el recargo de contraentrega. Nota de regalo y pedido mínimo cuando esas apps están activas.
- Arreglo en la tienda de prueba: un pedido con «recoger en tienda» cobraba el envío.

### Servidor (escrito y probado en local, sin correr en Supabase)
- `supabase/schema.sql`: `nx_class`, `nx_combines`, combinaciones en `nx_price`, envío gratis automático, contraentrega con mínimo y recargo, y `place_order` guarda `codFee` y el envío automático.
- Hay que correrlo antes de publicar estas funciones en las tiendas que usan el servidor.

### Pruebas
- Base de datos (PGlite): 600 carritos al azar con la tienda y el servidor dando lo mismo, y 600 más con combinaciones, envío automático y recargo (0 diferencias).
- Navegador: descuentos en las 4 tiendas (91 revisiones), temas y editor de código (19), escalonados (7), apps de punta a punta en Café Aurora (19), checkout con servidor local (11 de 12; la que falla es la barra de envío gratis, pendiente).
- Revisión de 78 pantallas en las 4 tiendas (312) y 652 botones en Café Aurora.

## 21 de diciembre de 2026 (rama de trabajo, no publicado)
- **Dropshipping** (Proveedores → Dropshipping): proveedores de Colombia comparados (Dropi recomendado), regla de margen con precios terminados en 900, catálogo de ejemplo para traer productos en borrador, mis productos de proveedor, pedidos al proveedor (copiar, WhatsApp, vista previa de API, «Ya se lo pedí») y conexiones sin guardar llaves en el navegador. El pedido automático está apagado y bloqueado.
- **Nexlora Market**: quinta tienda de prueba, multicategoría, con 28 productos de proveedor y pedidos de ejemplo.
- **Tema Bazar** (Tienda multicategoría) en la biblioteca de temas.
- Nexlora 3D, POP KIDS y NOVA sin cambios.
