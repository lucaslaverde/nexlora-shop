# Lanzamiento de Nexlora Islas

## Qué está listo
- 60 niveles probados: cada uno cumple las reglas y tiene una sola solución.
- Reto diario, pistas, estrellas, rachas, español e inglés, móvil y escritorio.
- Dos paquetes: `dist/nexlora-islas-completa.zip` (60 niveles) y `dist/nexlora-islas-demo.zip` (24 niveles gratis y aviso de la versión completa).
- Capturas para la tienda en `docs/capturas/` (portada de 630×500 incluida).

## Dónde venderlo (sugerencia)
**itch.io**, porque acepta juegos HTML, cobra por ti y te deja poner precio mínimo.
1. Abre tu cuenta de creador en itch.io y configura cómo te pagan (lo haces tú: es tu cuenta y tus datos de pago).
2. Crea la página "Nexlora Islas" como juego HTML.
3. Sube `nexlora-islas-demo.zip` marcado "jugar en el navegador" (gratis).
4. Sube `nexlora-islas-completa.zip` como descarga **de pago** (sugerido US$2,99). El comprador lo abre con doble clic en `index.html`.
5. Cuando tengas el enlace de tu página, corre `node tools/empaquetar.js https://TU-USUARIO.itch.io/nexlora-islas` y vuelve a subir la demo: así el botón "Conseguirla" lleva a tu página.
6. Pega las capturas y este texto: *"Une todas las islas con puentes. 60 puzzles con una sola solución, un reto nuevo cada día y nada de anuncios."*

Después se puede llevar a CrazyGames o Poki (pagan por anuncios, piden su propio SDK) o a Google Play como app. No está hecho todavía.

## Revisión legal
| Tema | Estado |
|---|---|
| Arte, sonido y letras | Todo propio: el arte se dibuja con código, los sonidos se generan en el navegador y las letras son las del sistema. No hay recursos de terceros que licenciar. |
| Código | Propio, sin librerías externas. |
| Reglas del puzzle | Las reglas de los puzzles de puentes no tienen dueño. No se usa el nombre comercial de ninguna editorial de puzzles. |
| Nombre "Nexlora Islas" | Antes de invertir en publicidad, conviene buscarlo en el registro de marcas de la SIC. |
| Privacidad | No pide cuenta, no usa cookies ni rastreadores, no envía nada a internet. El progreso queda en el navegador y se borra desde Ajustes. La política está en Ajustes › Privacidad. Si un día se agregan anuncios o estadísticas, habrá que pedir consentimiento y ampliar la política (Ley 1581 de 2012 en Colombia y GDPR para Europa). |
| Menores | Apto para todo público: sin chat, sin compras dentro del juego, sin mecánicas de azar. |
| Impuestos | Lo que cobres en itch.io es ingreso tuyo: revisa con un contador cómo declararlo ante la DIAN. |

## Revisión de seguridad
- Política de seguridad de contenido (CSP) que bloquea scripts de afuera, conexiones de red, formularios y objetos incrustados.
- Sin `eval`, sin cargar nada de internet, sin datos de usuarios en `innerHTML`.
- Lo guardado en el navegador se lee con validación; si está dañado, el juego arranca limpio.
- El enlace de compra solo se acepta si empieza por `https://` y se abre con `noopener`.
- La demo no trae los niveles de pago dentro: `tools/empaquetar.js` los quita del paquete, así no se pueden abrir editando archivos.
