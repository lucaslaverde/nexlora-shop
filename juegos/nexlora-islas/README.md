# Nexlora Islas · Puentes del archipiélago

Puzzle de lógica: une todas las islas con puentes. 60 niveles en 5 archipiélagos, reto diario, pistas, español e inglés, móvil y escritorio. Funciona sin internet y sin instalar nada.

## Probarlo
Abre `index.html` en el navegador (doble clic). No necesita servidor.

## Qué hay aquí
| Archivo | Qué hace |
|---|---|
| `index.html`, `css/juego.css`, `js/juego.js` | El juego |
| `js/gen.js` | Genera puzzles y comprueba que tengan **una sola solución** |
| `js/levels.js` | Los 60 niveles (generados, no editar a mano) |
| `js/config.js` | Edición `completa` o `demo`, enlace y precio de compra |
| `tools/generar-niveles.js` | Vuelve a crear los 60 niveles |
| `tools/probar.js` | Prueba que cada nivel cumpla las reglas y tenga solución única |
| `tools/capturas.js` | Juega el tutorial en un navegador sin ventana y saca capturas |
| `tools/empaquetar.js` | Crea `dist/nexlora-islas-completa.zip` y `dist/nexlora-islas-demo.zip` |
| `docs/DISENO.md` | Qué estudios se aplicaron y cómo |
| `docs/LANZAMIENTO.md` | Dónde venderlo, pasos, y revisión legal y de seguridad |

## Comandos
```bash
node tools/probar.js                                    # pruebas
node tools/generar-niveles.js                           # regenerar niveles
node tools/empaquetar.js https://TU-USUARIO.itch.io/nexlora-islas   # zips para itch.io con tu enlace de compra
```
