VEREDICTO: APROBADO

Comprobaciones (14 dic 2026, tercera vuelta, solo el diff de esta ronda frente a lo aprobado; sin levantar servidor):
- `npx tsc --noEmit`: sin errores.
- `npx eslint components/Landing.tsx components/landing app/api/preview --max-warnings 0`: 0 avisos.
- `npx tsx --test lib/*.test.ts`: pasan los 56.
- **Sheet.tsx.** La vista previa ya va aparte del estado pulsado:
  - `preview` (hover de ratón o foco visible) y `on` (pulsado) son estados distintos; `shown = on || preview` mueve la imagen, las etiquetas, los puntos y la pista.
  - `aria-pressed={on}`: al llegar con Tab ya no dice «pulsado»; el primer Enter lo enciende.
  - `onBlur` solo apaga la vista previa. Lo que se pulsó con teclado o con el dedo sigue pulsado al salir.
  - `scrollIntoView({ inline: "start", block: "nearest" })` solo en `.land-rail` y solo con foco visible. El carril tiene `scroll-padding-inline`, así que la tarjeta queda alineada con el margen. En `lg` el carril es una rejilla sin scroll y la llamada no mueve nada.
  - `group-active:scale` ya lleva `motion-reduce:group-active:scale-100`.
- **Closing.tsx.**
  - Capas en orden: titular `z-10`, portadas `z-20`, tarjeta `z-30`.
  - La tarjeta descansa con `mb-[var(--land-rest)]` (0.17em), un token documentado en globals.css.
  - `tick` lee el rect de la raíz y el del canvas antes de escribir, y le pasa a `dent` coordenadas calculadas con ese rect.
- **DotLogo.tsx.** `build()` sale con `if (!cols || !rows) return` antes de `getImageData`. Ya no puede lanzar la excepción con 0 de ancho.
- **SoundGate.tsx.** Con `useOverLight` a la altura de la píldora, se vuelve `opacity-0 pointer-events-none` cuando pasa por encima de una hoja clara. `bg-ink/85` funciona porque `ink` es un color literal en tailwind.
- **Footer.tsx.** El velo es un degradado de tinta en el `<dl>` (`from-ink via-ink/80 to-transparent`, `pt-10`), con `pointer-events-none`. Los puntos que se encienden debajo ya no se comen las letras, y el puntero sigue llegando al logo.
- **`rounded-sleeve`.**
  - `--r-sleeve: 3px` está en globals.css y `sleeve: "var(--r-sleeve)"` en `borderRadius` de tailwind.config.ts.
  - Lo usan ClubActivity, PeopleSheet (3), WishDrift, Screens (3) y CoverMarquee. Las portadas que caen usan `var(--r-sleeve)` en línea.
  - En la landing no queda ningún `rounded-[3px]`.
- **app/api/preview/route.ts**, revisado con cuidado:
  - **El timeout se limpia** en `finally`, por cualquier salida: respuesta, error o aborto.
  - **No corta un stream lento.** El reloj cubre solo hasta que llegan las cabeceras: `await fetch` resuelve con ellas, y el `clearTimeout` va justo después. Después nadie llama a `abort()`, así que el cuerpo sigue el tiempo que haga falta.
  - **Errores.** Si no hay red, falla el DNS o pasan los 4 s, sale un 502 «upstream unavailable». Antes salía un 500 sin capturar. Un estado que no sea ok ni 206 sigue saliendo como 502.
  - **Fugas.** No hay timers colgados. Si el cliente se va a mitad del audio, Next cancela el cuerpo y undici cierra la conexión de arriba. Queda un detalle menor, que va en MEJORA.
  - **Cabeceras y Range, sin cambios.**
    - Se reenvía `Range`.
    - Se copian `content-length` y `content-range`.
    - Siguen `Content-Type: audio/mp4`, `Accept-Ranges` y `Cache-Control`.
    - Se respeta el estado de arriba (200 o 206).
    - La lista de hosts permitidos y el `https:` obligatorio siguen igual.

BLOQUEA:
- Nada.

MEJORA:
- **SoundGate: la píldora oculta sigue recibiendo el foco.** Con `opacity-0` y `pointer-events-none`, sus botones siguen en el orden de Tab. Si el foco llega ahí con una hoja debajo, está en un control invisible. Es raro, porque la píldora va antes del hero en el DOM, pero conviene `invisible` (visibility, con `transition-[opacity,visibility]`) o `inert` mientras esté apartada.
- **SoundGate, decisión de producto que conviene confirmar.** Mientras se recorre una hoja, que en el móvil son varias pantallas, la música sigue sonando y no hay forma de pararla. Si se acepta, vale; si no, que se aparte en vez de desaparecer.
- **route.ts.** En la rama 502 por estado (`!upstream.ok`), el cuerpo de arriba no se consume ni se cancela. La conexión queda abierta hasta que el recolector la libere. Basta con `upstream.body?.cancel()` antes del `return`.
- **route.ts.** Un `416` de arriba (Range fuera del archivo) sale como 502. El problema ya estaba antes; lo correcto sería pasarlo tal cual.
- **DotLogo/Closing.** `dent` sigue llamando a `cv.getBoundingClientRect()` en `toLocal`. En el bucle de `tick` eso ocurre después de escribir el `transform` de otras portadas, así que el layout forzado sigue ahí: Closing ya le da el rect bueno, pero DotLogo lo vuelve a medir. Pasa como mucho una vez por choque (hay 6 portadas como máximo) y no se nota. Para cerrarlo del todo, `dent` puede aceptar coordenadas locales o reutilizar el rect que guarda `move`/`build`.
- Sigue abierta la de la ronda anterior: DotLogo hace un `fill` por punto caliente. Mejor agrupar por tramos de calor.

DICE: Todo lo que pedí está hecho y bien hecho; el audio ya no se cuelga ni da un error feo si el servidor de Apple tarda, y sigue sonando entero aunque la conexión sea lenta. Lo que queda son retoques pequeños, el más útil que la píldora de música oculta no pueda recibir el foco.
