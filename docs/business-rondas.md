# Nexlora Business · rondas de mejora

Cada ronda: el punto más débil que se encontró, el arreglo y cómo se probó.

1. Calendario decía «Diciembre De 2026»: solo la primera letra en mayúscula (captura).
2. Estadísticas decía «1 pedidos · 1 pagados»: singular/plural correcto.
3. Bandeja en el computador: la cabecera del chat se apretaba con el menú lateral; lista de 330 px (captura).
4. Celular: con un chat abierto se ocultan la barra superior y las pestañas, como en WhatsApp: más espacio para escribir.
5. Ventas en el celular: el tablero mostraba primero una etapa vacía; ahora pestañas por etapa y abre en la primera con oportunidades.
6. Contactos: el filtro «Nuevo · 4» repetía «Todos · 4»; solo se muestran etapas que filtran algo.
7. Tareas: no había dónde ver todas las tareas; sección Tareas (la misma de Nexo, sin duplicar código) con aviso de vencidas en el menú.
8. Difusiones: los supervisores no podían enviar difusiones desde Business; sección Difusiones (la de Nexo, respeta el modo «solo responder»).
9. Buscador global con Ctrl+K (y lupa en el celular): contactos por nombre o celular, chats, oportunidades y secciones, todo con el teclado.
10. Seguridad: las descargas CSV neutralizan celdas que empiezan por = + - @ (evita fórmulas maliciosas al abrir en Excel); una sola función para todas.
11. Contactos: el dueño trae de un clic los clientes del CRM del panel (sin repetir por celular o correo; quedan como datos anotados, no verificados).
12. Social: un texto prometía que la conexión con NexSocial «ya estaba acordada»; ahora dice la verdad (en preparación).
13. Seguridad: los clientes traídos del panel entran como «dice ser» (función biz_import, solo dueño) y el CSV neutraliza fórmulas tras cualquier separador.
14. Seguridad: CSV sin ambigüedad para Excel en español (sin «;», saltos ni comillas dentro de las celdas).
15. Producción: copia nx_backup(30), migración aplicada, disparadores sin permiso de API y search_path fijo (avisos de Supabase).
16. Social: el dueño conecta la tienda con NexSocial desde Business (código de un solo uso, cuenta regresiva y copiar).
17. Avisos de error en rojo con su ícono (antes salían con el de «listo»).
18. Publicar en Instagram y Facebook por la API oficial de Meta: función «business», programador cada 5 min (solo llama si hay algo vencido) y botón «Publicar ahora».
19. Las fotos se guardan como JPEG de hasta 1440 px (Instagram solo acepta JPEG; pesan menos).
20. Business sabe qué redes de Meta están listas (sin mostrar claves) y lo muestra en Social y en el calendario; textos honestos si no están conectadas.
21. Seguridad: la función solo firma fotos con ruta exacta <tienda>/publicaciones/<archivo>; el token de Meta va en la cabecera y los errores internos no se muestran.
22. Embudo de anuncios: Nexo guarda el origen del anuncio (referral de Meta) y Estadísticas muestra «Chats desde anuncios»: cuántos, qué anuncio trae más y cuántos compraron (función biz_ads, supervisor o más). El cambio de la función nexo queda en el repo para su próximo despliegue.
23. Seguridad: el enlace del anuncio solo se guarda y se muestra si es de un dominio de Meta (no se usa «ref», que cualquiera puede escribir).
24. Editor: las casillas de redes se veían deformes (la casilla estirada, el texto apretado); ahora casilla fija y texto a la izquierda.
25. Publicaciones nuevas marcan por defecto las redes de Meta conectadas (NexSocial aún no publica).
26. Estadísticas: texto claro bajo «Mensajes por canal» (barras = recibidos; respuestas enviadas aparte).
27. Contactos: los traídos del panel muestran su celular o correo con «sin confirmar» (antes solo «CRM del panel»).
28. Buscar (lista y Ctrl+K) también encuentra por celulares y correos sin confirmar.
29. Nexo v6 en producción: cada chat que llega desde un anuncio de Meta guarda su origen (solo enlaces de dominios de Meta), y alimenta «Chats desde anuncios».
30. Ventas: «ganado este mes» respeta los filtros (búsqueda y «Solo mías»), igual que las abiertas.
31. Ventas: las oportunidades abiertas con fecha de cierre pasada dicen «Cierre vencido» en rojo, y el resumen cuenta cuántas son.
32. Ventas: si la búsqueda o «Solo mías» no encuentran nada, lo dice y ofrece «Quitar filtros» (antes, columnas vacías).
33. Inicio: en «Por responder», los chats que llevan más de 1 hora esperando muestran el tiempo en rojo.
34. Inicio: la tarjeta de Tareas dice cuántas hay pendientes en total, no solo las 5 que muestra.
35. Ventas: los botones de cada tarjeta ya no se salen de la tarjeta cuando la columna es angosta.
36. Estadísticas: los orígenes de venta salen con su nombre (Instagram, WhatsApp, Tienda web…) en vez de «instagram», y el texto explica el origen sin jerga.
37. Ventas en el celular: la etapa elegida se desplaza sola a la vista dentro de la barra de etapas (antes quedaba cortada a la derecha).
38. Ventas: el resumen dice «Sin oportunidades abiertas» o «1 abierta» en vez de «0 abiertas por $0».
39. Publicar (lista): la fecha va abreviada y puede bajar de línea, así se ven completas la hora y las redes (antes «7:00 p. m…» cortado y sin redes en el celular).
40. Ajustes → Etapas del embudo: el tipo (Abierta, Ganada, Perdida) se lee completo; antes salía cortado.
41. Difusiones: «Desde contactos» llena los destinatarios con tus contactos (todos o por etiqueta), usando solo celulares o correos de la ficha, nunca los «sin confirmar»; con prueba en Chrome.
42. Inicio: «Por responder» muestra los mismos chats que cuenta «Esperando respuesta» (los que nadie ha respondido); antes usaba «no leídos» y no cuadraba (3 vs 2).
43. Inicio: «24 h» ya no se parte en dos líneas en el celular.
44. Publicar: con solo NexSocial marcado, el editor avisa que no sale sola y el botón dice «Guardar en el calendario» (antes «Programar», y se quedaba «Programada» para siempre).
45. Publicar (lista): las de solo NexSocial cuya hora ya pasó dicen «Publicar a mano» en ámbar, en vez de «Programada».
46. Buscador (Ctrl+K): las oportunidades también se encuentran por el nombre del cliente, muestran valor · etapa · cliente, y abren la ficha del cliente (antes solo por título y llevaban a Ventas); con prueba en Chrome.
47. Contactos: si nadie coincide con la búsqueda o los filtros, hay un botón «Quitar filtros».
48. Publicar (calendario): las de solo NexSocial con la hora vencida se ven en ámbar y dicen «Publicar a mano» al pasar el mouse, igual que en la lista.
49. Contactos: los filtros de etapa y de etiqueta van en una sola fila desplazable (en el celular ahorraban una fila entera de espacio).
50. Bandeja en el celular y la tableta: al abrir un chat ahora ocupa todo el ancho (antes quedaba metido en una columna de 330 px con una franja vacía a la derecha, y «Sin asignar» salía cortado); con prueba en Chrome.
51. Pruebas: nueva pasada en tamaño tableta (900 px) por todas las secciones; revisa que nada se salga de la pantalla y que el chat tenga espacio.
52. Tableta: las tarjetas de a tres (Social, Estadísticas) se acomodan de a dos y bajan la tercera; antes se salían de la pantalla y cortaban textos y etiquetas.
53. Tableta: la bandeja muestra la lista o el chat (con flecha para volver), como en el celular; antes el chat quedaba de 344 px apretado junto a la lista.
54. Tableta: en Ajustes → Etapas del embudo, el nombre de cada etapa se lee (antes los cuadros quedaban tan angostos que se veían vacíos); el tipo y los botones bajan a otra fila cuando no caben; con prueba en Chrome.
55. Estadísticas: la meta del mes ya no muestra una cifra incompleta cuando el periodo elegido es corto (con «7 días» el día 28 contaba solo una semana); pide elegir 30 o 90 días.
56. Estadísticas: la meta del mes dice el porcentaje, cuánto falta, los días que quedan y cuánto toca vender por día (o «¡Meta cumplida!»); con prueba en Chrome.
57. Ventas: las oportunidades abiertas que nadie ha tocado en más de 7 días dicen «Sin moverse hace N días» en ámbar, para hacerles seguimiento; con prueba en Chrome.
58. Inicio: nueva tarjeta «Ventas por seguir» con hasta 4 oportunidades abiertas con cierre vencido o quietas hace más de 7 días (el asesor ve solo las suyas); abre la ficha del cliente; con prueba en Chrome.
59. Inicio: sin tareas pendientes, la tarjeta de Tareas es una sola línea en vez de un bloque grande vacío.
60. Ficha de contacto: botones «Llamar» y «Correo» junto a WhatsApp cuando hay celular o correo (en el celular llaman o abren el correo directo).
61. Buscar sin tildes: «gomez» encuentra «Gómez» en Contactos, Ventas, la bandeja y al elegir contacto; con prueba en Chrome.
62. Oportunidades: editar una sin responsable ya no se la asigna sola a quien la edita, y el contacto elegido siempre se ve en la lista; con prueba.
63. Editar contacto: los errores se ven en la misma ventana (antes quedaban tapados detrás) y se revisan correos y celulares antes de guardar; con prueba.
64. Publicar: mientras suben las fotos no se puede guardar (antes la publicación podía quedar sin ellas); se ve el avance y avisa si son más de 10.
65. Publicar: sin redes marcadas el contador ya no muestra «∞»; con prueba.
66. Ventanas: cerrar con Escape, la X o tocando afuera con algo escrito pide confirmar (contacto, oportunidad y publicación); el Tab no se sale de la ventana; con prueba.
67. Inicio: la tarjeta de Tareas lleva a Tareas (antes una tarea sin chat abría la bandeja).
68. Nuevo contacto: avisa si el celular o correo ya existe y lleva a su ficha; con prueba.
69. Ventas en el computador: las 5 etapas caben completas en 1366 px y quedan alineadas con el título (antes «Perdido» salía cortado); con prueba.
70. Bandeja en el computador: la hora y el texto de cada chat ya no se cortan, y con la ficha abierta el encabezado del chat se lee en vez de quedar en cinco líneas.
71. Bandeja: «Míos» muestra lo mismo que cuenta (sin los cerrados) y se puede buscar el celular con espacios.
72. Tareas: se asignan a cualquiera del equipo, los filtros dicen cuántas hay y los errores se muestran; con prueba.
73. Solo lectura: ya no ve controles que no puede usar (nombre, etiquetas y tareas nuevas).
74. Difusiones: quita repetidos y direcciones que no sirven, y dice cuántas deja por fuera (antes recortaba a 200 sin avisar); con prueba.
75. Oportunidades: el valor se escribe con puntos de miles (850.000); con prueba.
76. Ficha de contacto: tocar una oportunidad la abre para editarla.
77. Ventas: cada tarjeta tiene «Escribirle por…», que abre el chat del cliente (o su WhatsApp si no hay chat); con prueba.
78. Ficha de contacto: «Recordar seguimiento» (mañana, 3 días, 1 semana) crea la tarea unida al chat; con prueba.
79. Contactos: filtros «Míos» y «Sin responsable», y «Mostrar más» (antes cortaba en 400 sin avisar). Ventas: descarga en CSV para supervisor o más.
80. Celular: nueva pasada del dueño por todas las secciones; la tabla de niveles cabe completa, el cuadro para responder ocupa una sola línea y borrar una nota pide confirmar.
81. Hora de Colombia: «Ventas de hoy», «Contactos nuevos» y los días de Estadísticas se contaban con la hora del servidor (desde las 7 p. m. «hoy» volvía a cero). Migración 2026-12-28-business-hora-colombia (con deshacer y prueba en PGlite); aplicada en producción el 28/12.
82. Al abrir dice «Cargando…» en vez de «Aún no hay contactos», «Tu embudo está vacío» o «Bandeja al día» antes de tiempo.
83. Con varias tiendas, una respuesta atrasada de la tienda anterior ya no se mezcla con la que está abierta; en Estadísticas tampoco al cambiar rápido de periodo.
84. Sin internet: aviso arriba; al volver trae los datos al día. Si la carga falla hay «Reintentar»; con prueba.
85. Estadísticas: tocar (o pasar por) una barra dice el día y el valor; en el celular antes no había forma de verlo; con prueba.
86. Estadísticas: ventas, ticket y conversaciones se comparan con el periodo anterior (▲ o ▼ %); con prueba.
87. Ventas: al pasar una oportunidad a Perdido pregunta el motivo y lo guarda como nota en la ficha (se puede omitir); con prueba.
88. Bandeja: «Crear oportunidad de venta» desde el chat, con el cliente ya puesto; con prueba.
89. Publicar: «Duplicar» una publicación (también las ya publicadas) para volver a usarla; con prueba.
90. Publicar: el calendario se refresca solo (antes una publicada seguía como «Programada» hasta recargar) y se puede copiar el texto de las que se publican a mano.
91. Buscador (Ctrl+K): «Nuevo contacto «…»» con el nombre, celular o correo ya puesto; con prueba.
92. Ajustes: respuestas rápidas del chat (crear y borrar) sin tener que ir a Nexo, para supervisor o más; con prueba.
93. Inicio: las tareas se marcan como hechas ahí mismo; con prueba.
94. Ficha de contacto: al escribir una etiqueta sugiere las que ya existen, para no repetirlas con otro nombre.
95. Etapas del embudo: avisa si hay cambios sin guardar, y las oportunidades de una etapa que ya no existe se ven en la primera (antes desaparecían del tablero).
96. Ventas: si mover una tarjeta falla, solo vuelve esa tarjeta (antes se perdían los cambios que otros hicieron en ese momento).
97. Traer clientes también desde un CSV de Excel o Google Sheets (solo el dueño; entran «sin confirmar» y sin repetir); con prueba.
98. Celular: «Más» muestra cuántas tareas atrasadas hay (antes el aviso quedaba escondido).
99. Contraste: los textos grises claros (barra de abajo, fechas de gráficos, títulos del buscador) ahora se leen bien.
100. Celulares pequeños (360 px): pasada por las secciones principales; Equipo y niveles ya no se sale; con prueba.

## Después de las 100: conectar canales y dueño nuevo en el celular (28/12)

101. Canales: «Conectado» salía solo por tener una clave pegada. Ahora «Comprobar conexión» le pregunta a Meta y a Twilio y muestra cada paso (bien, falta, ojo o sin comprobar) con qué hacer. Si cambias un dato o el proveedor no responde, deja de decir conectado.
102. Canales: tarjeta «Tu app de Meta» con los pasos vigentes de Meta (casos de uso, usuario del sistema, permisos exactos para mensajes y para publicar). El mismo token sirve para WhatsApp y la página: al comprobar se cambia por el de la página.
103. Canales: «Arreglar» une la cuenta de WhatsApp o la página con la app (sin eso Meta no avisa los mensajes) y apunta el número de Twilio a Nexo. El identificador de Instagram se encuentra solo.
104. Social, Publicar y Ajustes: «Conectada» solo si Meta lo confirma; si el token vence o falta un permiso, dice qué hacer.
105. NexSocial: Business y el panel saben cuándo NexSocial aceptó el código (función nexsocial_link_status, migración 2026-12-28-nexsocial-estado con deshacer).
106. Claves de canales: el navegador ofrecía guardarlas como contraseña de la cuenta; ahora se ocultan sin ser campo de contraseña.
107. Dueño nuevo a 390 y 360 px (contacto, embudo, publicación, estadísticas, Social): sin bloqueos; Contactos vacío ahora explica cómo agregar a mano.

Pruebas nuevas: `pruebas/businessedge.mjs` (función con Meta y Twilio simulados) y `pruebas/canalesweb.mjs canales|negocio` (Chrome, puertos 4405/54405 y 4415/54415).
Sin probar con cuentas reales: falta que Lucas conecte Meta y Twilio.

108. WhatsApp con nombre de usuario: Meta puede ocultar el celular y mandar solo su identificador (BSUID). Antes ese mensaje se perdía. Ahora entra, se le responde, el chat se une solo cuando aparece el celular y un cambio de número deja una nota interna. Migración 2026-12-28-whatsapp-usuario (con deshacer), función `nexo` v7. Probado con mensajes simulados.
109. Publicar: NexSocial ya publica de verdad, ahora o a su hora, en la cuenta que conectó la tienda. Business manda un permiso de un solo uso y NexSocial lee de la base la tienda, el texto y las fotos. Social y el editor dicen en qué cuenta sale. Si una red falla y otra no, al reprogramar no se repite la que ya salió (migración 2026-12-29-nexsocial-publicar).
110. Publicar: si una foto tiene otro formato que la primera, el editor avisa cuál es, porque NexSocial e Instagram la pueden recortar. No impide publicar; con solo Facebook no aparece.
