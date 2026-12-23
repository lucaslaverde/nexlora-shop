# Nexlora Business · reconocimiento

Fuentes: páginas públicas de ayuda, precios y reseñas públicas (G2, Capterra, Trustpilot, Reddit) de cuatro
referentes: la suite de negocio de Meta, una suite de CRM con agencias (estilo «LeadConnector»), una
bandeja omnicanal (estilo «Respond») y la app de WhatsApp para empresas. Solo funciones y patrones, nada
de marca, textos ni diseño.

## El ciclo central
Un mensaje entra (cualquier canal) → alguien del equipo lo responde rápido → la persona queda como
contacto único con su historial → avanza en el embudo hasta comprar → el dueño ve qué canal y qué
publicación trajo la venta.

## Lo mejor de cada uno
| Referente | Qué copiar como patrón |
| --- | --- |
| Suite de Meta | Inicio con «lo que necesita tu atención»; bandeja con filtros por canal; calendario semanal/mensual de publicaciones con borradores y programadas; vista previa de la publicación por red; estadísticas por publicación. |
| Suite CRM | Contacto único con línea de tiempo de todo (mensajes, pedidos, notas, tareas); pipeline en tablero con valor por etapa; etiquetas y filtros guardados; atribución por fuente. |
| Bandeja omnicanal | Asignación y reparto; estado abierto/pendiente/cerrado; métricas de tiempo de primera respuesta y de resolución por asesor; unir contactos duplicados de distintos canales. |
| App de WhatsApp para empresas | Etiquetas de colores, respuestas rápidas con «/», catálogo para compartir, mensajes de ausencia y bienvenida, cuenta clara del gasto. |

## Lo que sus usuarios se quejan que falta (y cómo lo resolvemos)
| Queja frecuente | Nexlora Business |
| --- | --- |
| «La bandeja pierde mensajes o no sincroniza» | Tiempo real + respaldo por consulta cada 45 s (ya en Nexo). |
| «No sé cuánto me va a cobrar WhatsApp» | Contador del cupo gratis del mes visible en Inicio y Estadísticas. |
| «El CRM y la bandeja están separados / contactos duplicados» | El contacto se crea solo desde el chat; sugerencias de «posible duplicado» y botón Unir. |
| «Demasiado complejo, en inglés, pensado para agencias» | Español natural, 7 secciones, nada de jerga. |
| «No veo qué asesor responde lento» | Tiempo de primera respuesta por asesor y chats sin responder. |
| «No sé si mis publicaciones venden» | Embudo: publicación/anuncio → conversación → pedido. |
| «La app del celular es pobre comparada con la web» | Misma app (PWA) diseñada primero para celular. |
| «Permisos todo o nada» | 5 niveles (dueño, admin, supervisor, asesor, solo lectura) aplicados en la base de datos. |

## Pantallas
| ID | Pantalla | Ruta | Propósito | Estados |
| --- | --- | --- | --- | --- |
| S01 | Entrar | `#/` sin sesión | correo + contraseña (misma cuenta de Nexo) | error, cargando |
| S02 | Inicio | `#/inicio` | atención pendiente, ventas de hoy, cupo WhatsApp, próximas publicaciones | sin tienda, vacío, lleno |
| S03 | Bandeja | `#/bandeja` | la de Nexo (todos los canales + NexSocial) | vacía, chat abierto, celular |
| S04 | Contactos | `#/contactos` | lista con búsqueda, etiquetas, etapa | vacío, filtrado |
| S05 | Ficha de contacto | `#/contactos/<id>` | datos, línea de tiempo, pedidos, notas, unir | sin pedidos, duplicado sugerido |
| S06 | Embudo de ventas | `#/ventas` | tablero de oportunidades por etapa | vacío, arrastrar |
| S07 | Publicar | `#/publicar` | calendario semana/mes + lista | vacío, borrador, programada, fallida |
| S08 | Editor de publicación | modal | texto, foto, redes, fecha, vista previa | sin red conectada |
| S09 | Social | `#/social` | conexión NexSocial y redes de Meta, comunidad | sin conectar, conectado |
| S10 | Estadísticas | `#/estadisticas` | ventas, chats, respuesta por asesor, canales, cupo, publicaciones, embudo | sin datos, sin permiso |
| S11 | Ajustes | `#/ajustes` | tiendas, equipo y niveles, canales, plan | por nivel |

## Flujos (clics en el camino feliz)
- F01 Responder un WhatsApp: S02 → tocar «3 sin responder» → S03 chat → escribir → enviar (3 clics).
- F02 Ver todo de un cliente: S03 chat → «Ver contacto» → S05 (1 clic).
- F03 Programar publicación: S07 → «Nueva» → texto/foto/fecha → Programar (4 clics).
- F04 Mover oportunidad: S06 → arrastrar tarjeta o menú «Mover a» (1 gesto).
- F05 Unir duplicados: S05 → «Posible duplicado» → Unir (2 clics).
- F06 Ver qué asesor tarda: S10 → tarjeta «Tiempo de respuesta» (1 clic).

## Datos inferidos (se vuelven tablas en la arquitectura)
- Contacto: nombre, celulares, correos (cada uno verificado o no), etiquetas, etapa, valor, dueño, notas, origen.
- Vínculo contacto ↔ chat (un contacto, muchos chats de distintos canales).
- Oportunidad: contacto, título, valor, etapa, fecha de cierre, responsable.
- Publicación: texto, fotos, redes, fecha programada, estado, resultado por red (id, error, métricas).
- Conexión social: red, cuenta, estado (las claves solo en `shop_secrets`).

## Lo que no se clona
- La red y sus usuarios (Instagram/Facebook): solo por API oficial cuando Lucas conecte su app de Meta.
- Anuncios pagados: se miden (referencia del clic a WhatsApp) pero no se crean desde aquí en v1.
- Nada de WhatsApp Web no oficial ni números virtuales.

## Tamaño
M: 11 pantallas, 6 flujos, 5 entidades nuevas. Lo difícil: unir contactos de forma segura (no dejar que
alguien se haga pasar por otro), publicación programada con reintentos, y estadísticas rápidas en SQL.
