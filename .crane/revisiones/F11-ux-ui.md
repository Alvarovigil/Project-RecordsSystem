VEREDICTO: APROBADO

BLOQUEA:
- Nada. Los tres bloqueos de la ronda anterior están resueltos (probado en Chromium real a 390, 768 y 1440):
  1. **Teclado en las tarjetas:** las 11 tarjetas de dos estados (3 de Colecciona y 8 de Comparte) responden igual en los tres anchos. Con Tab se ve el segundo estado (aria-pressed=true), con Enter vuelve al primero y con Espacio regresa al segundo. Al salir con Tab vuelven a su sitio.
  2. **Foco en las hojas claras:** el anillo ahora es tinta al 75 %, de 2 px y separado 2 px. Se ve bien en las tarjetas, en «Mirar sin cuenta», en «Seguir» y en «Ver colecciones de otros».
  3. **Anclas:** las cuatro del índice y las tres pastillas del manifiesto dejan la hoja por debajo de la marca. La hoja queda a 72 px en el móvil, con la marca terminando en 40, y a 112 px en tableta y escritorio, con la marca en 50 y la esquina en 48. La fila meta («TU COLECCIÓN · 3 PASOS», «LA GENTE · DATOS DE EJEMPLO») sale entera y opaca.

MEJORA:
- **El foco se pierde en el carril a 390.** Con teclado, al pasar a «La ficha» el carril no se mueve: la tarjeta enfocada queda a 364–691 px en una pantalla de 390. Solo asoman 26 px y el anillo no se ve. Con «Ordena y busca» sí se mueve. El navegador no la desplaza porque ya se ve un trozo. Arreglo: que el `onFocus` de `SheetCard` haga `scrollIntoView({ inline: "start", block: "nearest" })` sobre su casilla del carril. A 768 y 1440 no pasa.
- **Que se entienda que el carril se desliza (390).** El gesto funciona: un deslizamiento avanza una tarjeta con snap limpio y siempre asoma la siguiente. Pero solo asoman unos 26 px, y los dos puntos de debajo de cada tarjeta parecen la paginación de un carrusel (2 puntos para 3 tarjetas). Hay dos arreglos: tarjetas de 78–80 vw, como pide la spec para R6, para que asome una cuarta parte de la siguiente; y que los puntos de estado no parezcan paginación (quitarlos en táctil, porque la pista «Toca → 01» ya lo dice, o meterlos dentro de la imagen).
- **«Tu gente.» a 390.** En el móvil no hay parallax y el cristal se come la mitad inferior de las minúsculas y el punto final, unos 11 px fijos. Se lee, pero parece un error. A 768 y 1440, con el parallax, la mordida va de 0 a unos 24 px mientras el título está en la zona de lectura y queda bien, como en 108. Propuesta: `-mb-[0.12em]` en el móvil y `-0.26em` desde md.
- **Las portadas que caen tapan el botón.** Chocan una vez y se van: rebotan contra los puntos del logo y se funden en menos de 1,5 s, o salen por abajo si el logo no está a la vista. Con reduced-motion no aparecen. Pero la capa va por encima de la tarjeta de cristal (z-20), así que tras un toque a 390 una portada pasa durante un segundo por encima de «Entrar con Google». Mejor ponerla detrás de la tarjeta.
- **La píldora de música a 1440:** cuando Colecciona queda abajo en pantalla, la píldora se sienta encima de la pista «03» de la tercera tarjeta. A 390 pasa por encima de titulares y botones solo mientras se hace scroll, que es aceptable para un reproductor flotante.
- **Pie a 1440:** la fila «Tu dispositivo · macOS» cae sobre el logo de puntos, y cuando el halo lo ilumina las primeras letras se leen peor. El halo en sí está bien: degradado, más fuerte junto al cursor y apagándose hacia fuera.
- Revisado y bien:
  - R3 es la rejilla de 108: tres tarjetas en fila a 1440. A 768 es un carril con dos tarjetas enteras y la tercera asomando. Las capturas son pantallas planas de la app, sin teléfono alrededor.
  - La tarjeta de cristal tiene el parallax suave de 108, entre unos +24 y −15 px en escritorio y apagado en el móvil.
  - «Sobre el proyecto» se aparta sobre las hojas claras y junto al pie: sin opacidad, sin clics y fuera del orden de tabulación.
  - Las portadas de Proyecta pasan por detrás del subtítulo con el velo y el texto se lee.
  - Con reduced-motion no hay parallax, no caen portadas y todos los titulares y textos se ven enteros a 390 y 1440.
- Capturas en `/private/tmp/claude-501/-Users-alvarorodriguezvigil-Repositorios-Personal-Vinilos/cd1ca67b-69bd-425d-a957-34c69470ca76/scratchpad/rv-ux/`.

DICE: Álvaro, la apruebo: ya se puede usar entera con teclado, el foco se ve en las hojas claras y el índice lleva a cada sección sin que el logo pise nada; quedan detalles de pulido en el móvil, como que el carrusel de «Colecciona» enseñe un poco más de la tarjeta siguiente y que la tarjeta final no tape media palabra de «Tu gente.».
