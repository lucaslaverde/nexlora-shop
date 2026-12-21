# Diseño de Nexlora Islas: qué estudios se aplicaron

El juego anterior de islas no estaba en GitHub, así que este se hizo desde cero. La idea: un puzzle de puentes entre islas, fácil de entender en 10 segundos, que se pueda vender una vez y jugar mucho.

## 1. Reglas que se entienden solas
**Base:** Juul (2009), *Fear of Failing? The Many Meanings of Difficulty in Video Games*: el jugador acepta fallar si entiende por qué falló.
**En el juego:** 4 reglas cortas; la isla se pone verde al completarse y roja si le sobran puentes; un puente que cruzaría otro no se pone y se marca el que estorba.

## 2. Curva de dificultad suave
**Base:** Linehan, Bellord, Kirman, Morford y Roche (2014), *Learning curves: analysing pace and challenge in four successful puzzle games* (CHI PLAY): los puzzles exitosos presentan una idea nueva, la dejan practicar y solo después la mezclan.
**En el juego:** el nivel 1 tiene 4 islas y un tutorial que guía con el dedo; el tablero crece de 5×5 a 12×12 y de 4 a 32 islas a lo largo de 60 niveles; cada archipiélago abre al terminar 8 de 12 del anterior, así nadie se queda trabado en un solo nivel.

## 3. Flujo: ni aburrido ni frustrante
**Base:** Csikszentmihalyi (1990), *Flow*: el disfrute aparece cuando el reto está a la altura de la habilidad.
**En el juego:** todos los niveles tienen **una sola solución** (comprobado por programa, `tools/probar.js`), así se resuelven con lógica y nunca adivinando. Pistas limitadas que ayudan sin regalar el nivel.

## 4. Motivación: competencia, autonomía, progreso
**Base:** Ryan, Rigby y Przybylski (2006), *The Motivational Pull of Video Games: A Self-Determination Theory Approach* (Motivation and Emotion): lo que engancha de forma sana es sentirse capaz y elegir.
**En el juego:** estrellas por resolver sin pistas, mapa con progreso visible, se puede repetir cualquier nivel, sin cronómetro que castigue (el tiempo solo se muestra).

## 5. Hábito sin trampas
**Base:** Hamari, Koivisto y Sarsa (2014), *Does Gamification Work?* (HICSS): rachas y recompensas ayudan si acompañan algo que ya es valioso. Zendle y Cairns (2018, PLoS ONE) relacionan las cajas de botín con problemas de apuesta.
**En el juego:** reto diario igual para todos (como Wordle), racha de días y 1 pista de regalo por volver. **Sin cajas de botín, sin monedas, sin anuncios, sin compras dentro del juego.** Un solo pago por la versión completa.

## 6. Juega cualquiera, donde sea
Móvil y escritorio, arrastrar o tocar, Ctrl+Z para deshacer, español e inglés según el idioma del equipo, opción de menos animaciones (también respeta la preferencia del sistema), sonido y vibración apagables, números siempre visibles para quien no distingue colores.
