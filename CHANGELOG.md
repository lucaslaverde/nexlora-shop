# Cambios de Nexlora Shop

## 29 de diciembre de 2026 · Aviso de fotos con formatos distintos

- Al preparar una publicación con varias fotos, Business avisa cuáles tienen otro formato que la primera, porque NexSocial e Instagram las pueden recortar. Es solo un aviso: se puede publicar igual.

## 29 de diciembre de 2026 · Reacciones en Nexo

- El equipo puede reaccionar (👍 ❤️ 😂 🙏 🎉) a un mensaje del cliente en el chat de la tienda. Solo aparece si el cliente tiene cuenta de Nexo, porque es quien la ve; en WhatsApp, Instagram, SMS y correo no se muestra.

## 29 de diciembre de 2026 · Business publica en NexSocial

- El calendario de Business publica en la cuenta de NexSocial que conectó la tienda, ahora o a su hora. Función `business` v4 y migración `2026-12-29-nexsocial-publicar`: cada envío usa un permiso de un solo uso.
- Si una red falla y otra no, al reprogramar no se repite la que ya salió.

## 29 de diciembre de 2026 · Sin urgencia falsa en lo que se vende por encargo

- «Avisar que quedan pocas» (Tema) ahora también apaga el aviso emergente «¡Quedan N!» y la frase del asistente; antes solo apagaba el texto de la ficha y las tarjetas.
- Ámbar Perfumería e Impresión 3D lo traen apagado: se piden o se imprimen por encargo.
- Prueba nueva: `pruebas/encargo.mjs`.

## 29 de diciembre de 2026 · Vende en Google, Instagram y TikTok

- **Marketing → Vende en Google, Instagram y TikTok:** la función pública `feed` entrega el catálogo publicado en XML o CSV, con precio, oferta, foto, stock y enlace a la ficha con su color. Solo lee `get_storefront` con la clave pública.
- Las fotos salen en JPG (Meta no documenta WebP). Las de `ambar/p/*.webp` tienen su copia en `ambar/jpg/`: si cambias una, cambia las dos.
- En productos de otra marca no se manda tu SKU como código del fabricante.
- La plantilla Impresión 3D ya no hereda textos del café ni «Devolución gratis en 30 días».
- Prueba nueva: `pruebas/feed.mjs`.

## 29 de diciembre de 2026 · Formularios con imagen al lado

- Cada formulario puede llevar la imagen arriba, a la izquierda o a la derecha (`imagePos`), en ventana, sección o página. En celular y en el panel de la esquina pasa arriba sola. Se elige en Formularios o en el editor (Ventanas emergentes), y ahora la imagen se puede subir desde ahí.
- Prueba nueva: `pruebas/formimagen.mjs`.
- 20 funciones de cálculo con ruta de búsqueda fija (`2026-12-29-search-path.sql`). Van al final de `schema.sql`: si vuelves a crear una de ellas, corre otra vez ese bloque.

## 28 de diciembre de 2026 · WhatsApp con nombre de usuario

- Los clientes que ocultan su celular en WhatsApp ya entran a Nexo y se les puede responder. `chat_threads.wa_user` guarda el identificador de Meta; función `nexo` v7 y migración `2026-12-28-whatsapp-usuario.sql`.

## 28 de diciembre de 2026 · Seguridad

- Los enlaces de secciones, menús, pie, créditos y chat pasan por `safeLink`: `javascript:` y `data:` ya no funcionan. Usarlo en todo enlace nuevo que escriba alguien.
- La tienda pública ya no lleva equipo, remitente de correos, reglas y pedidos de dropshipping, precio de referencia ni lo que te cuesta cada envío.
- El CSV de públicos para anuncios guarda las fórmulas como texto.
- Los avisos al celular (ntfy) no llevan nada escrito por el cliente. Migración `2026-12-28-avisos-sin-texto-cliente.sql` (con su `-deshacer`).
- Prueba nueva: `pruebas/seguridad.mjs`.
- El precio del cotizador 3D lo calcula el servidor (`quote_3d`): los costos y el margen del taller ya no llegan a la tienda pública. La cuenta vive en dos sitios (`quoteEstimate` y `quote_3d`): si cambias una, cambia la otra; `pruebas/cotizador.mjs` comprueba que den igual. Migración `2026-12-28-cotizador-en-servidor.sql`.

## 28 de diciembre de 2026 · Conectar canales sin adivinar

- Configuración → Canales: pasos nuevos para Meta y Twilio, «Comprobar conexión» y «Arreglar». Nada dice «Conectado» si Meta o Twilio no lo confirman.
- Función `business` v3 (`canales.js`): acciones `comprobar` y `arreglar`, solo para el dueño. Migración `2026-12-28-nexsocial-estado.sql`.
- Detalle en `docs/business-rondas.md` (101 a 107).

## 28 de diciembre de 2026 · Ámbar Perfumería lista para vender

- `src/stores/perfumes-real.js`: la tienda que se crea en el servidor nace limpia (sin clientes, pedidos, contactos ni textos de ejemplo), con páginas legales, tarifas de envío y solo promesas que hoy se cumplen. La tarjeta de sellos va apagada: en la tienda publicada aún no reconoce al cliente.
- Envíos → «Días hábiles para tenerlo (por encargo)»: la ficha, el checkout y el chat cuentan esos días antes del despacho.
- Arreglado: los correos del test «Encuentra tu aroma» se perdían en las tiendas del servidor. El chat ya no inventa una cuenta de Bancolombia si falta la tuya.
- Enlace para compartir: `/ambar/`. Prueba nueva: `pruebas/ambar-real.mjs`.

## 28 de diciembre de 2026 · Recorrido 3D al deslizar

- Sección «Recorrido 3D al deslizar»: el producto se queda fijo y se abre por piezas mientras el cliente baja. Modelos de muestra: audífonos, perfume (con la marca en el vidrio), lámpara que se imprime y se enciende, y edificio que se abre por pisos. También acepta un archivo GLB propio y separa sus piezas sola.
- Tema de tienda «Vitrina 3D» con dos recorridos, catálogo y preguntas.
- Página de venta en `public/demos/recorrido3d/`. Con `?marca=Nombre` el frasco sale con la marca del cliente. El número de WhatsApp va en `pagina.js` (constante `WHATSAPP`); vacío, el botón copia el pedido.
- El 3D solo se carga al acercarse. Sin 3D queda una foto con los mismos textos; con «reducir movimiento» salta de un estado a otro.
- Ámbar Perfumería la trae en la portada, antes del test de aromas. En tiendas ya guardadas se agrega una sola vez, sin tocar pedidos ni cambios.
- Prueba nueva: `pruebas/recorrido3d.mjs`.

## 22 de diciembre de 2026 · Ruleta más segura

- El servidor elige el premio de todos los juegos (ruleta, raspa, cajas): al azar según el peso, guardado en `game_plays`. La página ya no manda el premio. Si los datos se piden antes de girar, `play_game` entrega premio y código; si se piden después, entrega un tiquete que se cobra con `claim_prize`. Una jugada por persona y juego: el mismo celular **o** el mismo correo recibe el mismo premio. Reemplaza la versión «premio por correo», que nunca se aplicó: con esa fórmula se podía calcular qué correo saca el premio mayor. Migración `supabase/migraciones/2026-12-22-ruleta-en-servidor.sql` (y su deshacer).

## 21 de diciembre de 2026 · Lo de Devier en Nexlora Shop + Ámbar Perfumería (sin publicar)

- Ruleta como la de Devier: los datos se piden antes de girar (nombre, cumpleaños opcional, correo, celular). Tiene aro con luces, logo en el centro y un premio fijo por correo. Se abre a los 6 s o al 40 % de la página, vuelve a salir a los 7 días y deja un botón flotante «Tu regalo».
- Avisos en la página (app «Avisos»): carrito pendiente, cuánto falta para el envío gratis, último producto visto, pocas unidades, agotado con alternativa, código sin usar, regalo del calendario y novedades. Sale uno a la vez y nunca encima de la ruleta.
- Tarjeta de sellos (app «Tarjeta de sellos»): 1 sello por compra pagada. Con 2 compras gana 10 %, con 4 gana 20 % y en la 7.ª lleva un regalo. Se ve en el carrito y en el pago, y el premio se aplica con un clic usando un código personal de 1 uso.
- Sección «Encuesta: encuentra tu aroma»: 4 preguntas que recomiendan perfumes del catálogo. Los gustos quedan como etiquetas en el CRM (aroma:…, uso:…).
- Calendario de adviento de POP: regalos dibujados con moño y una ventana bonita al abrirlos (foto, colores, tallas, código y agregar al carrito).
- Tienda de prueba nueva, Ámbar Perfumería (reventa): 16 perfumes de casas de ejemplo con frascos dibujados, decants de 10 ml, ruleta, avisos, sellos y encuesta. Ofertas: escalonado 2 = 8 % y 3 = 12 %, BIENVENIDA10, ENVIOAMBAR y DECANTS3X2. Prueba: `pruebas/perfumes.mjs`.

## 21 de diciembre de 2026 · Editor nuevo (sin publicar)

- Secciones en tres grupos: Encabezado, Plantilla y Pie de página, con filas compactas.
- «+» entre secciones al parar el mouse, en el lienzo y en la lista. El catálogo muestra cada sección con los colores de la tienda.
- La configuración del tema pasó a la tuerca: logo e icono, etiquetas, página de colección, colores, letras y botones.
- Navegación dentro del editor: un clic en un producto, colección o menú abre esa página ahí mismo. En modo Navegar, el banner también lleva a su enlace.
- Selector de página arriba: páginas, productos y colecciones.
- Al abrir un producto se editan precio, oferta, inventario, metacampos y los bloques de su plantilla.
- Etiquetas de descuento, oferta, agotado y pocas unidades: texto, color, forma y lugar.
- Página de colección: columnas, filtros, buscador, orden y portada.
- Deshacer también cubre la configuración, las plantillas y el producto abierto.
- Prueba nueva: `pruebas/editor.mjs`.

## 21 de diciembre de 2026 · POP KIDS (sin publicar)

- Al elegir un color en el catálogo se ve el frente de la prenda, no la espalda.
- Icono de la pestaña: la «O» verde de POP, como en su tienda.
- Logo de 125 px en computador y 80 px en celular, como popkids.com.co.
- Fotos, logo y video salen del CDN de Shopify: popkids.com.co/cdn a veces no responde y el logo quedaba en blanco.
- Las tiendas POP ya guardadas se actualizan solas sin perder lo editado (antes esta actualización no se guardaba).

## 21 de diciembre de 2026 · 50 rondas de mejora (publicado)

Cada punto es un problema encontrado, corregido y comprobado. En Supabase ya se aplicaron la migración del 20 de diciembre y el aviso de contacto (copia de seguridad previa hecha).

1. Boletín: los correos entran al CRM (antes decía «¡Gracias!» y los botaba) en los 3 formularios.
2. Políticas, contacto, nosotros y «no encontrada» existen aunque el dueño no las cree.
3. La contraseña de la tienda ahora sí se comprueba (antes entraba cualquiera).
4. No se puede agregar más de lo que hay en inventario.
5. Cada tienda tiene su propio carrito.
6. Carrito usable con teclado y lector de pantalla.
7. Quitar con «Deshacer»; las líneas agotadas se ajustan solas.
8. Enlace para recuperar el carrito en otro teléfono.
9. El checkout recuerda lo escrito y los datos de la compra anterior.
10. Revisión de celular y correo, con sugerencia si el correo está mal escrito.
11. Departamento obligatorio y lista de ciudades.
12. Resumen del pedido plegable en el celular.
13. El iPhone ya no hace zoom al tocar un campo de la tienda.
14. Fechas de entrega sin domingos ni festivos, en hora de Colombia.
15. Costo y fecha de envío en la ficha del producto.
16. Los filtros quedan en el enlace y se pueden compartir.
17. Al volver atrás se conserva la posición.
18. Buscador que aguanta tildes y errores de escritura.
19. Catálogo por partes con «Ver más».
20. Migas de navegación.
21. Datos para Google y para compartir en redes.
22. Botón de compartir producto.
23. Galería con deslizar y ampliar.
24. Página de gracias con resumen y pasos siguientes.
25. El cliente ya no descarga el panel: ~537 a ~185 KB comprimidos.
26. Silueta mientras carga.
27. Un error en una pantalla no tumba todo; una pestaña vieja se recarga sola.
28. «Restablecer» ya no puede borrar una tienda real.
29. Copia de seguridad: descargar y restaurar.
30. Aviso cuando el navegador no logra guardar.
31. Contraste automático según los colores del tema.
32. Movimiento reducido y foco visible.
33. El carrito lateral se cierra al cambiar de página (tapaba el checkout).
34. Precio tachado torcido: dos partes compartían el mismo nombre de estilo.
35. Marcar filtros con el teclado no pierde el foco.
36. «Desde» mayor que «hasta» en el precio se corrige solo.
37. Barra «Volver al panel» pequeña en el celular.
38. Preguntas frecuentes accesibles.
39. Cuenta regresiva: hora de Colombia; vencida o sin fecha no se muestra.
40. Videos: YouTube solo carga al tocarlo, sin cookies; acepta Shorts.
41. Fotos de portada y tarjetas en el tamaño justo.
42. Buscador del panel (Ctrl+K): sin tildes, SKU, celular, módulos; también en el celular.
43. **Grave:** al saltar de un producto a otro el formulario mostraba el anterior; igual en colecciones, proveedores, clientes y pedidos.
44. Pregunta antes de salir con cambios sin guardar (productos, colecciones, proveedores).
45. Las filas principales son enlaces: teclado y «abrir en otra pestaña».
46. Dos pestañas de la tienda comparten carrito sin pisarse.
47. **Grave:** en el celular el panel solo usaba dos tercios de la pantalla.
48. Buscador de listas, tablas y menús ordenados en el celular.
49. Nombres en casillas, íconos y botones para lectores de pantalla.
50. El cotizador 3D ya no sale en tiendas que no imprimen.

Pruebas nuevas: `auditar`, `compra`, `panel`, `logica` y `todo` (corre las 11 suites).
Aviso al celular del dueño cuando alguien escribe por la página de contacto (`supabase/migraciones/2026-12-21-aviso-contacto.sql`), sin apellido ni teléfono.

**Arreglo de seguridad del mismo día:** los datos que recuerda el checkout quedan separados por servidor y tienda (un enlace a otra tienda podía leerlos y enviarlos), no se envían sin que el cliente toque el formulario, la contraseña de la tienda se guarda con sal y cálculo lento, y el aviso de contacto ya no lleva el texto del cliente. Prueba nueva: `pruebas/privacidad.mjs`.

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
