# F10 · Revisión de dirección de arte (Bowerbird, 14 dic 2026)

Capturas revisadas en `/private/tmp/claude-501/-Users-alvarorodriguezvigil-Repositorios-Personal-Vinilos/cd1ca67b-69bd-425d-a957-34c69470ca76/scratchpad/shots/f10/` (390, 768, 1440 y 390 con reduced-motion). También he leído `components/landing/Moment.tsx`, `Moments.tsx` y `ScreenScan` en `Screens.tsx`. No he levantado servidor ni he tocado código.

**Lectura general.** La simplificación funciona: se entiende a la primera, hay aire y la ficha de Rumours es un acierto. Pero el wow que pidió Álvaro, el escaneo, no es lo más potente de la página. Tiene el mismo molde y el mismo tamaño que la lista de deseos, va sobre una niebla gris, y el momento en que el disco «aterriza» es un fundido. La noche de F9 sigue en el marquee, en 03 y en el cierre. En 01, 01b y 02 se pierde.

```
VEREDICTO: BLOQUEADO

BLOQUEA:
- 01 Escanear · 1440 y 768 · f10-1440-01-escaneando.png, f10-1440-01-leido.png, f10-768-01-escaneando.png.
  El escaneo usa la misma plantilla que 01b y 02: titular a un lado y un móvil de unos 340 px en un panel de
  media página. Encima, la foto de «colecciona» con 28 px de desenfoque se queda en niebla gris. A 1440 hay tres
  módulos seguidos que parecen el mismo, y el wow pesa lo mismo que la lista de deseos.
  Cómo debería quedar: el escaneo tiene un escenario propio, el más grande de la página. A lg, un panel a sangre
  (inset-x-6, rounded-panel, como el cierre) con el titular arriba o anclado abajo a la izquierda, y el móvil a
  1,2–1,3× de la escala actual. La foto de «colecciona» debe verse como habitación (tratamiento «night», blur
  ≤8 px y luz cálida, como en 03), no como bruma. La línea roja y el destello del obturador son lo único con
  acento en esa pantalla. 01b y 02 se quedan en su molde de medias, y así el escaneo queda por encima.

- 01 Aterriza · todos los tamaños · f10-*-01-leido.png → f10-*-01-aterriza.png.
  El disco no aterriza. La cámara se funde en negro y la colección aparece con The Vandalist ya colocado
  (crossfade de opacidad en ScreenScan). Es justo el remate del wow y no se ve.
  Cómo debería quedar: la portada de la bandeja (TrayCard) viaja hasta el primer hueco de la rejilla, con
  elemento compartido o layoutId, y en el mismo gesto el resto de discos se aparta y el contador pasa de 47 a
  48. La cámara puede fundirse detrás, pero la portada no debe desaparecer en ningún fotograma. Con
  reduced-motion queda el estado final, como ahora.

- 01 Leído · 390 · f10-390-01-leido.png.
  La píldora de música tapa «Añadir 1 a Mi Colección», el botón que cierra el wow en el tamaño que más importa.
  Cómo debería quedar: en móvil, el escenario deja libres los 112 px de abajo (la regla pb-28 de F9) o sube el
  dispositivo, de modo que la bandeja y los dos botones queden siempre por encima de la píldora en los
  fotogramas de lectura.

MEJORA:
- La cabecera fija no tiene velo. El logo se monta sobre los titulares (f10-390-01-leido.png «tus vinilos»,
  f10-390-01b-ficha.png, f10-768-01b-ficha.png) y sobre las portadas (f10-1440-01-escaneando.png). La cabecera no
  se toca: basta un degradado ink→0 de unos 96 px detrás, que solo aparezca al hacer scroll.
- Titular de 01 (para copy). «Busca y ordena tus vinilos.» no nombra el gesto del wow. El verbo debería ser
  apuntar o escanear, y lo de ordenar puede ir en la línea de abajo.
- La cámara enfoca la portada de The Vandalist mientras el texto dice «contraportada». Una contraportada
  desenfocada, con lista de canciones y logos, es más creíble y conserva el color.
- El dispositivo cambia de un estado a otro. En el escaneo y en la ficha hay isla dinámica. En «aterriza» y en
  la lista de deseos no la hay (f10-1440-01-aterriza.png, f10-1440-02-titular.png). Tiene que ser el mismo
  móvil siempre.
- 03 a 390 (f10-390-03-escena.png). Después de la última tarjeta quedan unos 350 px de foto que se funde en
  negro antes del cierre. Hay que bajar la altura del escenario o bajar la tercera tarjeta al 70 %. Además, la
  foto de la tienda no tiene gente justo donde se habla de personas. Si hay una candidata de F9 con alguien
  rebuscando en los cajones, debería ir esa.
- 02 · tic. La marca de 24 px se pierde a 1440. Puede crecer un poco con un pequeño rebote, y la portada de Dune
  puede salir hacia arriba, hacia el toast, en lugar de desaparecer sin más.
- Fuera de alcance. El botón «Entrar con Google» del cierre sigue siendo cuadrado. En el fotograma
  f10-1440-00-marquee.png, «SOBRE EL PROYECTO» del hero se pisa con el cuerpo de 01.
- Lo que se queda: la ficha de Rumours sobre su propia luz crema es el mejor escenario de la página. También se
  quedan el marquee de dos filas, la escena de 03 con parallax y el cierre con el giradiscos a sangre. Su
  tono, su recorte y su luz están al nivel de F9.

DICE: Más simple y más claro, bien, pero el escaneo todavía pesa lo mismo que la lista de deseos y el disco no aterriza. Dale el escenario más grande, deja que la portada vuele a la colección y lo apruebo.
