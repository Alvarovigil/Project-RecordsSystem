VEREDICTO: APROBADO

BLOQUEA: nada.

Probado de nuevo, sobre F10+F11 sin commit, con Playwright contra mi propio `next dev` en el puerto 3394 (dist `.next-rv-qa`, sesión falsa apagada):
- **Scroll lateral:** no hay ni a 375, ni a 768, ni a 1024, ni a 1440. Lo he comprobado en cada paso de un scroll completo, y ningún elemento sale de la página sin una caja que lo recorte. Los carriles de R3 y de la actividad se desplazan dentro de su caja y `scrollX` sigue en 0.
- **404 y peticiones fallidas:** ninguna de la landing en ningún tamaño.
  - `tsc --noEmit` limpio.
  - Lo único que falló fue ajeno a la landing (ver MEJORA 1 y 2).
- **Consola:** sin errores ni avisos de hidratación. Solo quedan los avisos de siempre, que no son de F11: la precarga de la CSS de Inter en dev, y «GPU stall» de WebGL al hacer capturas.
- **Anclas:** probé todos los enlaces `#` del hero y de las píldoras del manifiesto a 390, 768 y 1440.
  - Todos aterrizan con el hash correcto y sin mover la página en horizontal.
  - Las hojas quedan justo bajo la cabecera gracias al `scroll-mt`: `top` = `--land-head`, que es 72 px en móvil y 112 px en tablet y escritorio.
  - #el-club queda a 64 y #proyecta a 0.
  - #ordena, la tercera tarjeta, a 390 se ve entera dentro del carril (42–370 px).
- **Enlaces:**
  - /explorar da 200, con título «Explorar · Rackr Club» y un h1.
  - En la landing **no queda ningún enlace a /demo** (grep y DOM limpios en los cuatro tamaños). Los hrefs son /instalar, /explorar, /entrar, /enlaces, mailto y las anclas.
  - /enlaces da 307 a /links, como se espera.
- **Marquee:**
  - Portadas: crucero de −36,6 px/s.
    - No se para con el ratón encima, como está pensado.
    - Con el ratón: arrastre, lanzamiento y vuelta al crucero.
    - Con el dedo: arrastre e inercia, y un gesto vertical sigue moviendo la página (`pan-y`, 185 px).
  - Actividad, a partir de 768: crucero de −37 px/s.
    - Con hover, −1,4 px/s (frena y se queda quieta) y vuelve a −36 al salir.
    - Con foco de teclado (Tab), −1,4 px/s, con anillo visible de 2 px; vuelve al perder el foco.
    - A 768 con el dedo también se arrastra y lanza, y el vertical pasa a la página.
    - A 390 es un carril nativo con snap (`x mandatory`), sin transform, y cada deslizamiento se ajusta a una tarjeta.
- **Tarjetas de dos estados** (las 3 de Colecciona y las 8 de Comparte):
  - Ratón (1440): el hover da `aria-pressed` true, el clic no lo invierte y al salir vuelve a false. R3 es una rejilla de 3 columnas.
  - Teclado:
    - Al entrar con Tab se enciende, con anillo de 2 px.
    - Enter y Espacio lo alternan.
    - Al salir con Tab vuelve a false y la siguiente tarjeta se enciende.
  - Toque: false → true → false en todas, a 390, 768 y 1024. A 390, la 8.ª de Comparte va oculta a propósito (`max-md:hidden`).
  - Carril de R3:
    - 390: tarjetas de 328 px y deslizamiento con snap (130 px → se ajusta a la 2.ª tarjeta, a 16 px del borde).
    - 768: carril con snap.
    - 1024: rejilla, sin carril.
- **Sticky de deseos:** recorrido completo a 1440 y a 390 en pasos de 40 px. Entra sin salto, se queda en 0 (18 y 16 muestras) y al soltarse sigue al scroll. No salta.
- **Portadas que caen:**
  - Midiendo la trayectoria fotograma a fotograma, **cada portada se hunde una sola vez**: 16 de 16 a 1440 y 4 de 4 a 390. Rebotan, atraviesan el logo y desaparecen.
  - Pasados 5 s quedan 0 en el DOM.
  - Con el logo en pantalla se ve el fundido (la opacidad baja hasta 0). Las que salen por abajo se retiran ya fuera de la vista, sin saltos.
  - Hay un tope de 6, y en el móvil brotan con un tap.
- **Parallax:** solo lo lleva la tarjeta de cristal del cierre.
  - A 1440 se mueve de +27 a −5 px.
  - A 390 no lleva ninguna transformación (apagado en móvil, correcto).
- **Canvas del logo:**
  - 1428×361 a DPR 1, con la proporción del SVG (3,95).
  - Reacciona al puntero.
  - **El halo de calor funciona:** cerca del puntero hay 10 veces más puntos claros (91 → 907) y lejos ninguno cambia.
  - Se enfría solo y a los 6 s es idéntico al de reposo.
- **CLS:** 0 al cargar. Con el scroll completo: 0,0001 (375), 0,0013 (768), 0,0007 (1024) y 0,0004 (1440).
- **Reduced-motion (390 y 1440):**
  - Las dos marquesinas se quedan quietas.
  - El pin pasa a `relative` y la sección mide 100 vh.
  - No cae nada, la tarjeta no tiene parallax y el canvas no reacciona.
  - No hay titulares invisibles ni scroll lateral.
- **Volver atrás:**
  - 390: de «Mirar sin cuenta» de Colecciona a /explorar.
  - 1440: del pie a /explorar.
  - Al volver recupera el scroll exacto (1963→1963 y 7423→7423), con el canvas presente, el marquee a −36 px/s y sin errores.
- **Tests:** `npx tsx --test lib/*.test.ts` da 56/56 en verde.

MEJORA:
1. **`/api/preview` devuelve 500 si Apple no responde.** Durante la batería hubo dos timeouts de conexión a `audio-ssl.itunes.apple.com` (10 s). El `fetch` de `app/api/preview/route.ts` no lleva try/catch, y la consola enseña «Failed to load resource: 500». La ruta no ha cambiado en F11. Fue la red, no la landing, pero conviene envolverlo y devolver un 502 limpio, quizá con un timeout corto. La landing pide una preview en cada carga.
2. **/explorar en headless:** los avatares de Google (`lh3.googleusercontent.com`) se bloquean por ORB. Seguramente es cosa del entorno, pero merece la pena ver si hay un fallback de iniciales cuando un avatar no carga.
3. **Cierre a 1440:**
   - Con la sección centrada, la tarjeta tapa la parte baja de «Tu gente.» (un 20 % de la línea; la «g» pierde el bucle).
   - Al seguir bajando llega al 37 %.
   - Es lo que describe el diseño («muerde y luego se come»), pero lo vería con Bowerbird.
4. **Carril de actividad en escritorio:** tiene foco y anillo, pero las flechas no lo mueven (`overflow-x: hidden`). Con teclado solo se leen las tarjetas que caben en pantalla. No es grave, porque es contenido de ejemplo y la segunda copia va `aria-hidden`.
5. **Pendiente de antes:** la fluidez en un móvil real con `next build`, por la estantería WebGL del hero. Con la página quieta abajo sigue habiendo un bucle de rAF activo (unos 33/s en headless).

DICE: La landing nueva pasa todo otra vez (cuatro tamaños, ratón, teclado, dedo, reduced-motion y volver atrás) sin un 404 ni un error suyo, y ya no queda ni un enlace a /demo. Lo único que tocaría es que el audio no dé un 500 cuando Apple tarda en responder.
