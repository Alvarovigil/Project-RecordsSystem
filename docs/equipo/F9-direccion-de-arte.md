# F9 · Dirección de arte: la landing de «El club» hacia abajo (Bowerbird, 12 dic 2026)

**Encargo.** Subir de nivel todo lo que va desde «El club» hasta el pie de `components/Landing.tsx`. La cabecera no se toca: la marca fija, la estantería 3D, `EntryDoor variant="hero"` y el índice de cuatro palabras se quedan como están. Es un upgrade, no un rediseño. Se mantienen la paleta, el logo, los textos (salvo donde se indica la frase exacta), los tres pilares y los mocks reales de `Screens.tsx`.

**Referencias guardadas:** `.crane/referencias/F9-fotos-elegidas.jpg` (las 9 fotos con el tratamiento propuesto) y `.crane/referencias/F9-fotos-candidatas.jpg` (las 32 candidatas que se han mirado).

---

## La idea en una línea

**La tienda de discos a medianoche:** cada capítulo es una foto de verdad, cálida y apagada, de gente con discos, y encima flota un trozo de la app real, como si el móvil estuviera en esa habitación.

Hoy la página explica el producto. Con este cambio se ve dónde se usa: en la tienda, en el salón y delante de la estantería. Lo único nítido de cada imagen es la interfaz. La foto pone el ambiente y la app pone la prueba.

---

## Lo que se reutiliza (no se inventa)

| Pieza | De dónde | Para qué |
|---|---|---|
| `ink #0a0a0a`, `paper #f5f3ee`, `accent #f83a23` | `tailwind.config.ts`, `app/globals.css :root` | Todo. El acento sigue marcando solo lo vivo: la línea del escáner, el punto de «ahora», el tic de «Ya lo tengo» |
| `/logo.svg` | `public/` | Firma de M1 y marca de agua del pie |
| `Reveal` | `components/landing/Reveal.tsx` | Todas las entradas (opacidad y `translateY(26px)`, 1100 ms, ya respeta `prefers-reduced-motion`) |
| `Device` + `ScreenScan` / `ScreenWishlist` / `ScreenClub` | `components/landing/Device.tsx`, `Screens.tsx` | Bloque de producto de cada pilar (M4) |
| `COVERS` + `src()` | `Device.tsx` | Marquee de portadas (M2) |
| `Grain` | `Landing.tsx` | Grano encima de cada foto |
| `EntryDoor variant="closing"` | `components/landing/EntryDoor.tsx` | CTA del cierre |
| `rounded-lg` (14 px), `bg-fill-subtle`, `shadow-popover`, `backdrop-blur-xl` + blanco al 12 % | tokens | Tarjetas y fragmentos flotantes. Una sola tarjeta (ver `design-cards-y-superficies`) |
| `text-micro`, `text-body`, `.mono`, `.hit` | `globals.css` | Etiquetas, cuerpo y zona táctil de 44 px |

**Fragmentos de UI flotantes.** No se dibujan aparte. Se sacan de `Screens.tsx` como exportaciones pequeñas, con las mismas clases, para que el producto y la landing no puedan separarse:
- `FragmentScanResult`: la tarjeta de la bandeja del escáner (portada de 3 px de radio, título, «año · país · sello · nº de catálogo») con la línea roja de escaneo encima.
- `FragmentGotIt`: la píldora «Ya lo tengo» con su tic (ya existe en `ScreenWishlist`, la de `bg-[#1b1b1b]` con `rounded-full`).
- `FragmentWhoHasIt`: la fila «Quién lo tiene», con avatares de 44 px y nombre (la fila con `bg-fill-subtle` y `rounded-lg` de `ScreenClub`).
- `FragmentRackChip`: la ficha de un rack (nombre y número de discos) en cristal.

Los datos (portadas, nombres) son **los mismos de los mocks actuales**. No se inventan cifras, usuarios ni reseñas nuevos.

---

## Tokens nuevos

En `app/globals.css`, dentro de `:root` y junto a `--mark-max`, porque son decisiones de diseño y no de componente. Se exponen en `tailwind.config.ts` como el resto.

```css
:root {
  /* paneles a sangre de la landing: en el móvil no hay radio (la foto llega al borde) */
  --r-panel: 0px;
  /* tratamiento de foto: una noche, no un filtro */
  --photo-filter: saturate(0.72) contrast(1.06) brightness(0.78);
  --photo-filter-deep: saturate(0.6) contrast(1.04) brightness(0.5);   /* foto de fondo con texto encima */
  --photo-blur: 14px;                                                   /* fondo de las tarjetas de pilar */
  --scrim: linear-gradient(to top, rgb(var(--ink-rgb)) 0%, rgb(var(--ink-rgb) / 0.72) 32%, rgb(var(--ink-rgb) / 0) 68%);
  --grain-photo: 0.06;                                                  /* el grano de Grain sobre fotos (sobre ink es 0.035) */
  /* tipografía de la landing */
  --t-land-xl: clamp(2.5rem, 1.6rem + 4.2vw, 5.5rem);    /* 40 → 88: titulares de sección */
  --t-land-lg: clamp(1.625rem, 1.3rem + 1.4vw, 2.5rem);  /* 26 → 40: la frase grande (ya es la escala actual) */
  --t-land-md: clamp(1.0625rem, 1rem + 0.3vw, 1.1875rem); /* 17 → 19: cuerpo de la landing (ya es la escala actual) */
  --marquee-d: 90s;
  --parallax: 1;                                                        /* 0 con reduced-motion */
}
@media (min-width: 768px) { :root { --r-panel: 28px; } }
@media (prefers-reduced-motion: reduce) { :root { --parallax: 0; } }
```

Tailwind: `borderRadius.panel`, `fontSize['land-xl' | 'land-lg' | 'land-md']` (interlineado 0.95, 1.18 y 1.6; tracking -0.025em, -0.01em y 0).

**Sin serif.** Flora titula en serif, pero `--font-serif` no está cargada (caería en Georgia) y la identidad es Inter más mono. Los titulares van en Inter a 88 px con tracking negativo, que es lo que da el peso.

**Etiquetas.** Las de sección dejan de ir en `uppercase tracking-[0.14em]`. Pasan a `mono text-micro text-paper/55`, en minúscula de frase («El club», «Lo que no es»). Las mayúsculas se quedan solo en las cuatro palabras de pilar, que ya lo son en el índice del hero, con tracking -0.015em.

**Retícula a 1440.** El contenedor pasa a `max-w-[1280px]`, con 12 columnas, 24 px de medianil y 80 px de margen. Los paneles a sangre van a `inset-x-6` (24 px), fuera del contenedor.
**Retícula a 390.** Margen de 20 px (`px-5`). Lo que es foto llega al borde (0 px). Los carruseles tienen `scroll-padding-inline: 20px` y dejan asomar la tarjeta siguiente.

---

## La secuencia, módulo a módulo

Orden nuevo: **M1 El club → M2 Lo que no es + marquee → M3 Tres cosas (tarjetas) → M4 Colecciona / Proyecta / Comparte (producto) → M5 Panel a sangre → M6 Para quién → M7 Cierre y pie.**

Los `id` se conservan (`el-club` en M1 y `colecciona` / `proyecta` / `comparte` en cada M4), así que el índice del hero sigue funcionando. Todo vive dentro del `div.landing-hides.bg-ink` actual.

### M1 · El club: la habitación

**Objetivo.** Decir qué es esto antes de decir qué hace, y que la primera imagen después del hero sea gente, no interfaz.

**390.**
- Foto 01 a sangre, `min-h-[100svh]` (mínimo 640 px), `object-cover`, `object-position: 62% 40%` para que la cara y los cascos queden en el tercio superior derecho.
- `--photo-filter` encima, `--scrim` desde abajo y `Grain` con `--grain-photo`.
- El texto va anclado abajo con `pb-28` (la píldora de música): etiqueta «El club» y logo de 58 px de alto. Debajo, la frase en `land-lg` (26 px) con `max-w-[16ch]`.
- Debajo de la foto, ya sobre ink y a 32 px: el párrafo principal en `land-md`, `text-paper/75`, y el secundario en `text-body`, `text-paper/50`.

**1440.**
- Panel de `inset-x-6`, 88vh (máximo 920 px), `rounded-panel` (28) y `overflow-hidden`.
- Foto 01 con `object-position: 70% 35%`.
- Texto en las columnas 1–6, abajo a la izquierda con 64 px de margen interior: logo de 92 px y frase en `land-lg` (40 px) con `max-w-[22ch]`.
- Los dos párrafos salen del panel. Van debajo, en las columnas 1–5 y 7–11, en dos columnas como hoy.

**UI encima.** Ninguna. Es el único módulo sin interfaz y es a propósito: primero la habitación.

**Texto.** El actual sin cambios: «El sitio donde vive tu colección de vinilos.», «Un catálogo que no hay que teclear…» y «Todo lo de aquí dentro sale de la misma idea…».

**Movimiento.**
- Parallax de la foto: `translate3d(0, calc(var(--parallax) * p * -8%), 0)`, donde `p` es el progreso del panel en la ventana, de -1 a 1. La imagen va escalada a 1.12 para que nunca se vea el borde.
- El texto entra con `Reveal`. Con reduced-motion la foto queda fija.

### M2 · Lo que no es + la estantería que no para

**Objetivo.** Convertir la lista con divisores en la rejilla de rasgos de Flora (bloque 4) y cambiar los logos de clientes, que no tenemos, por lo único honesto que tenemos: portadas.

**390.**
- Etiqueta «Lo que no es».
- Rejilla 2×2 con `gap-px` sobre `bg-paper/[0.08]`, para que el hueco haga de línea. Cada celda es `bg-ink`, con `p-5` y un mínimo de 148 px de alto: título en `text-heading` (17) en paper y la línea en `text-sub`, `text-paper/60`.
- Debajo, la frase del muro en `land-md`, `text-paper/75`.
- Después, el marquee a sangre: una fila de portadas de 112 px, `rounded-[3px]`, `gap-3`.

**1440.**
- Rejilla de 4 columnas en una sola fila, en las columnas 1–12. Las celdas miden 180 px de alto y tienen 28 px de padding.
- Frase centrada debajo, `max-w-[40ch]`.
- Marquee de dos filas de 168 px que van en sentidos contrarios. Los bordes se funden en ink con `mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)`.

**Texto (cambia el formato y queda más corto).**
- **No es una tienda.** Aquí no se compra ni se vende nada.
- **No es una libreta.** Ni una app de notas con portadas bonitas.
- **Sin anuncios.** Y sin recomendaciones automáticas.
- **Sin notas.** Nadie puntúa los discos del uno al diez.
- Frase de cierre (la actual): «Tu colección no es un muro que se mueve solo: si pasas dos meses sin entrar, te espera exactamente igual de ordenada.»

**Movimiento.**
- Las celdas entran con `Reveal`, con 60 ms de retraso entre una y otra.
- Marquee con `@keyframes marquee { to { transform: translate3d(-50%,0,0) } }`, la lista duplicada y `var(--marquee-d)` en `linear infinite`. Se pausa con `:hover` y cuando no está en pantalla (`animation-play-state` desde un IntersectionObserver).
- Con reduced-motion, sin animación: la fila pasa a `overflow-x-auto` con snap, para recorrerla a mano.
- Las portadas son `aria-hidden` y llevan `alt=""`. Son decorado.

### M3 · Y se resume en tres cosas: las tarjetas

**Objetivo.** Es el bloque 2 de Flora y el centro del glow-up: tres tarjetas altas, cada una con foto desenfocada, un fragmento real flotando encima, la palabra y la frase.

**Cabecera de sección (bloque 1 de Flora).**
- Centrada. Titular en `land-xl`: «Y se resume en tres cosas.» Debajo, un subtítulo en `land-md`, `text-paper/55`, `max-w-[36ch]`: **«Lo que haces con el disco que tienes en la mano, con el que te falta y con el del de al lado.»**
- A 390 va alineada a la izquierda, no centrada, como el título de una pantalla de app.

**Tarjeta.**
- `aspect-[3/4]`, `rounded-lg` (14) y `overflow-hidden`, con borde `ring-1 ring-paper/[0.08]`.
- Fondo: foto del pilar con `filter: var(--photo-filter-deep) blur(var(--photo-blur))` y `scale(1.15)`, más `--scrim` y `Grain`.
- Arriba a la izquierda, a 20 px: el numeral `01` en `mono text-micro text-accent`. Es el único rojo de la tarjeta y se conserva del diseño actual.
- Centro óptico, al 42 % de alto: el fragmento de UI a escala 1, con `shadow-popover` y un ligero `rotate(-2deg)` en Colecciona y `rotate(2deg)` en Comparte para que no parezcan pegados. En Proyecta va recto.
- Abajo, a 24 px: la palabra en mayúsculas a 30 px con tracking -0.015em y, debajo, la frase (`lead`) en `text-body`, `text-paper/75`, `max-w-[26ch]`.
- Toda la tarjeta es un enlace a `#colecciona` / `#proyecta` / `#comparte`. Encima de la palabra lleva la flecha «Ver cómo →» en `text-sub`, `text-paper/60`, con zona `.hit`.

| Tarjeta | Foto | Fragmento |
|---|---|---|
| 01 Colecciona | 02 (cajón en B/N) | `FragmentScanResult` con la línea roja del escáner barriendo la portada |
| 02 Proyecta | 03 (muro de portadas iluminadas) | `FragmentGotIt`: la píldora «Ya lo tengo» con el tic en accent |
| 03 Comparte | 04 (dos personas en la tienda) | `FragmentWhoHasIt`: dos filas, «Quién lo tiene» |

**390.**
- Carrusel horizontal `snap-x snap-mandatory` con `overflow-x-auto` y sin barra de scroll.
- Cada tarjeta mide `w-[82vw] max-w-[340px]` (unos 320×427) y lleva `snap-start`, con `gap-3`. La siguiente asoma unos 50 px.
- Debajo, un contador `1 / 3` en `mono text-micro text-paper/55` (no puntos: es más legible y no pide precisión al dedo).

**1440.**
- Tres columnas de 4/12 dentro de las 1280: unos 410×547 cada una, con `gap-6`.
- El fragmento crece a escala 1.1.

**Movimiento.**
- Las tarjetas entran con `Reveal`, con 0, 90 y 180 ms de retraso.
- Con `(hover: hover)`, al pasar por encima la foto del fondo pasa de `scale(1.15)` a `scale(1.2)` y el fragmento sube 6 px (`translateY(-6px)`), en 320 ms con `--ease-out`.
- El fragmento se anima solo mientras está visible: la línea del escáner y el tic, como ya hacen los mocks. Con reduced-motion queda fijo.

### M4 · Colecciona / Proyecta / Comparte: el producto (×3)

**Objetivo.** Es el bloque 3 de Flora (texto a un lado, la app grande al otro). La estructura actual ya lo es. Se eleva el escenario del móvil y desaparece la lista con divisores.

**Escenario del Device.**
- Panel `rounded-panel` con la foto del pilar a `filter: var(--photo-filter-deep) blur(40px)`, `scale(1.2)` y opacidad 0.9.
- Encima, un degradado radial de `ink/0` en el centro a `ink/80` en los bordes y `Grain`. El `Device` va centrado. El móvil queda «en la habitación», con la luz de la foto detrás.

**390.**
- Orden de lectura: numeral y kicker, la palabra en `land-xl` (40), el lead en `land-lg` y después el escenario.
- El escenario va a sangre, 560 px de alto, con el `Device` a escala 0.62 (unos 256×537).
- Debajo: el cuerpo en `land-md`, `text-paper/70`.
- Los tres puntos pasan a un carrusel snap de tres tarjetas `Card` (`rounded-lg bg-fill-subtle p-5`, `w-[72vw] max-w-[280px]`, mínimo 148 px de alto). Cada una lleva la etiqueta en `mono text-micro text-paper/55` y el texto en `text-body`, `text-paper/85`.
- Al final, el aside.

**1440.**
- 12 columnas. El texto va en las columnas 1–5. El escenario va en las 7–12 (unos 616 px de ancho) con 760 px de alto y `md:sticky md:top-[12vh]`, alternando el lado como hoy (`flip`). El `Device` va a escala 0.72.
- Los tres puntos son tres `Card` apiladas con `gap-3`, no una lista con líneas.

**El aside.** Deja de llevar el borde rojo (`border-[#f83a23]/60`): el acento es para lo vivo y no para decorar una cita. Pasa a `land-lg` en paper, sin borde, precedido de un guion largo en `text-paper/40`. Es la frase que dirías en voz alta, y el tamaño basta.

**Texto.** Todo el actual (`PILLARS`).

**Movimiento.**
- El escenario no lleva transform: la regla del sticky que ya está comentada en el código se mantiene. El `Reveal` va dentro.
- La foto del escenario hace un parallax muy suave (`-4%`) en un hijo interior, nunca en el elemento sticky.

### M5 · Panel a sangre: la tienda

**Objetivo.** Es el bloque 5 de Flora: un respiro de imagen grande después de los tres capítulos, con la app flotando en la escena. Dice lo que el producto no hace (algoritmo) mientras enseña la tienda donde se usa.

**390.**
- Foto 05 a sangre, 680 px de alto, `object-position: 40% 60%` (los cajones en primer plano), `--photo-filter`, `--scrim` arriba y abajo y `Grain`.
- Tres fragmentos flotan en cascada: `FragmentRackChip` arriba a la izquierda (top 18 %, left 20 px), `FragmentGotIt` a la derecha (top 40 %, right 20 px) y `FragmentWhoHasIt` abajo a la izquierda (top 60 %, `w-[76%]`).
- El titular va abajo del todo, con `pb-28`.

**1440.**
- Panel de `inset-x-6`, 820 px de alto, `rounded-panel`, foto a `object-position: center 58%`.
- Los fragmentos se reparten en el tercio derecho (columnas 8–12) a tres alturas.
- El titular va en las columnas 1–6, abajo a la izquierda.

**Texto (nuevo titular a partir de frases existentes).**
- Titular, `land-xl`: **«Sin algoritmo.»**
- Debajo, en `land-md` y `text-paper/75`, la frase actual de Comparte: «Lo que añaden aparece tal cual, por orden de llegada. Nadie decide por ti qué merece verse.»

**Movimiento.**
- La foto hace parallax (`-6%`) y los tres fragmentos se mueven a velocidades distintas (`-2%`, `-8%`, `-12%`). Con eso basta para dar profundidad.
- Solo `transform`. Se calcula en un `requestAnimationFrame` compartido (el mismo patrón que `StickyMark`) y queda en 0 con `--parallax: 0`.
- En táctil, el factor baja a la mitad.

### M6 · Para quién: tres arquetipos

**Objetivo.** Es el bloque 6 de Flora (tarjetas horizontales de casos), pero sin clientes: tres arquetipos, sin nombre ni cita firmada.

**Tarjeta.**
- Foto a sangre dentro de una `rounded-lg`, con `--photo-filter`, `--scrim` y `Grain`.
- Texto abajo a la izquierda, a 24 px, en `land-lg` (26 → 32), `max-w-[18ch]`.
- Ni avatar, ni nombre, ni comillas.

**390.** Carrusel snap con tarjetas `w-[84vw] max-w-[340px] aspect-[4/5]`, y el contador `1 / 3` debajo.
**1440.** Tres columnas de 4/12 con `aspect-[4/3]` (unos 410×307). El titular de sección va encima, a la izquierda.

**Texto (la frase actual partida en tres; la primera tarjeta lleva el arranque).**
- Titular de sección, `land-xl`: **«Para quien…»**
- 1 · foto 06 (lomos): **«…ordena por sello.»**
- 2 · foto 07 (cascos, tienda): **«…ordena por lo que le apetece un martes.»**
- 3 · foto 08 (estantería en penumbra): **«…lleva doce años sin prestar un disco.»**

**Movimiento.** `Reveal` escalonado. Con hover, la foto pasa de `scale(1)` a `scale(1.04)`.

### M7 · Cierre y pie

**Objetivo.** Es el bloque 7 de Flora: una gran foto que se funde en negro, la puerta, y el logo gigante como firma.

**390.**
- Foto 09 (el disco ámbar), 620 px de alto, a sangre, `object-position: 50% 45%`, `--photo-filter` y una máscara `linear-gradient(to bottom, #000 30%, transparent 100%)` para que se disuelva en ink sin que se vea el corte.
- Encima, en el tercio inferior y centrado: el titular en `land-xl` y `EntryDoor variant="closing"`, que conserva su altura táctil.
- Debajo, la línea «Gratis · Sin anuncios · Cancela cuando quieras (no hay nada que cancelar)» en `mono text-micro text-paper/55`, sin mayúsculas forzadas.

**1440.** Igual pero a 900 px de alto, con la foto en `inset-x-6` y `rounded-t-panel`. Abajo no hay radio: se funde.

**Texto.** Titular nuevo, sacado de la idea que ya está en la página: **«Tu colección, entera y en orden.»**

**Pie.**
- `/logo.svg` a `w-full` dentro del contenedor (unos 350 px a 390 y 1280 a 1440), opacidad 0.06, en `overflow-hidden` con `h-[0.62em]`: se ve el 62 % superior, cortado por el borde inferior, como Flora.
- Encima, la fila actual: «Rackr Club» y «Hecho por gente con demasiados discos», en `mono text-micro text-paper/55`, sin uppercase.
- Se mantiene `pb-[calc(var(--safe-bottom)+88px)]` en el móvil por la píldora de música.

**Movimiento.** La foto hace parallax `-6%`. El logo de agua no se mueve: es suelo.

---

## Fotos (Unsplash, licencia libre)

Las 9 se han comprobado una a una: la página dice «foto HD gratuita» (no es Unsplash+) y la imagen responde 200. Las medidas son a `w=1000`.

| # | Módulo | Autor | Página | Imagen directa | Formato | Recorte / punto focal |
|---|---|---|---|---|---|---|
| 01 | M1 El club | Sou Jest (@soujest) | https://unsplash.com/photos/GZOaEaTmFwY | https://images.unsplash.com/photo-1787326367443-782538b75c40 | 3:2 horizontal | Mujer con cascos junto a estantería y tocadiscos, luz cálida. 390: `62% 40%`. 1440: `70% 35%` |
| 02 | M3/M4 Colecciona | Daria Glakteeva (@olenichek) | https://unsplash.com/photos/JckUNUN8Yzg | https://images.unsplash.com/photo-1727044114229-adcc53e4b3f1 | 2:3 vertical | Cajón de tienda en B/N. Centro `50% 55%`. Ya es B/N: con `--photo-filter-deep` queda gris cálido |
| 03 | M3/M4 Proyecta | Siborey Sean (@siborey) | https://unsplash.com/photos/IKxiSpca55M | https://images.unsplash.com/photo-1776572116885-602508c52b4b | 3:2 horizontal | Muro de portadas retroiluminadas en ámbar. En 3:4 se recorta al centro, `50% 50%` |
| 04 | M3/M4 Comparte | Caleb Wright (@calecrunchy) | https://unsplash.com/photos/My1m0TB6j-I | https://images.unsplash.com/photo-1701374930136-21e7fe1d23ab | 2:3 vertical | Uno busca en el cajón y otro mira de espaldas. `45% 45%` |
| 05 | M5 Panel | Jacob Skowronek (@jakobethekid) | https://unsplash.com/photos/z4ru4Dm5J5M | https://images.unsplash.com/photo-1770344653483-6cfbfd136f92 | 3:2 horizontal | Filas de cajones en penumbra. 390: `40% 60%`. 1440: `center 58%` |
| 06 | M6 «…ordena por sello» | antonio massara (@antoniomassara) | https://unsplash.com/photos/QqHcjoMkX0Y | https://images.unsplash.com/photo-1789629580625-eda239a6d56c | 10:7 horizontal | Lomos de fundas, con los números de catálogo legibles. `35% 50%` |
| 07 | M6 «…lo que le apetece un martes» | Wiktoria Skrzekotowska (@wswierzgon) | https://unsplash.com/photos/vHUejRizoPc | https://images.unsplash.com/photo-1695989573979-c1230d823e29 | vertical | Chica con cascos entre carteles en una tienda de Ámsterdam. `50% 35%`. **Saturación a 0.45**: la sudadera es roja y no puede competir con el acento |
| 08 | M6 «…doce años sin prestar un disco» | Kai Sha (@noudlakh) | https://unsplash.com/photos/MG73bCzGqcE | https://images.unsplash.com/photo-1777573361234-6ca30219ecb8 | 9:16 vertical | Estantería llena en una habitación en penumbra. `60% 45%` |
| 09 | M7 Cierre | Jakob Rosen (@jakobnoahrosen) | https://unsplash.com/photos/KA1WM_yQGF8 | https://images.unsplash.com/photo-1616714109948-c74fe5029a4d | 2:3 vertical | Vinilo ámbar con el brazo puesto. A 1440 se recorta en panorámica al centro del disco, `50% 45%` |

**Suplentes, también verificadas:**
- Para M1: Sou Jest, https://unsplash.com/photos/g9FSpTwuaWg (`photo-1787326367662-b65e4efe94f0`), la misma escena en vertical.
- Para M6-2: Sou Jest, https://unsplash.com/photos/WlJRR3ayj_4 (`photo-1787326367422-584144bb0979`). Ojo: es la misma modelo que la foto 01 y por eso no es la primera opción.
- Para M5: Lance Anderson, https://unsplash.com/photos/EQxATL-40iY (`photo-1569369474757-e79d23bb1a2e`), una tienda cálida y abierta en Reikiavik.
- Para M5: Dick Hoogerdijk, https://unsplash.com/photos/mI80ylVcd20 (`photo-1712044962053-53c322cb878b`), en vertical.

**Cómo se sirven.**
- Se descargan una vez a `public/landing/` (`club.jpg`, `colecciona.jpg`, …) a 2400 px de lado largo y se sirven con `next/image` con `sizes`: (`(min-width:768px) 33vw, 82vw` en tarjetas y `100vw` en paneles), `loading="lazy"` y `placeholder="blur"`.
- No se añade `images.unsplash.com` a `remotePatterns`: una petición a un tercero en cada visita es peor para la carga y para la privacidad, y las fotos de Unsplash pueden retirarse.
- Los créditos van en `public/landing/CREDITOS.md`, con la tabla de arriba.
- Todas llevan `alt=""` y `aria-hidden`. Son ambiente, y el texto que va encima ya dice lo que importa.

---

## Lo que se evita

- **Cursiva de énfasis en los titulares** (el recurso de Flora no se copia), **serif** y **fondos crema**. La página sigue siendo noche.
- **Uppercase con tracking ancho** como etiqueta por defecto. Solo quedan las cuatro palabras de pilar, como en el índice del hero.
- **Prueba social inventada**: ni logos de «clientes», ni cifras («+10.000 discos»), ni testimonios ni estrellas. El marquee es de portadas y los «para quién» son arquetipos sin nombre.
- **Nombrar al proveedor del catálogo** (ni Discogs ni iTunes) en textos, `alt` ni créditos visibles.
- **Stock corporativo**: nada de sonrisas a cámara, manos genéricas con iPhone, oficinas ni luz blanca de estudio. Todas las fotos elegidas son interiores con luz cálida o B/N.
- **Acento como atmósfera.** El rojo no tiñe fotos, no subraya citas (se quita el borde del aside) y no hace de fondo. Se queda en el numeral de pilar, la línea del escáner y el tic.
- **Fotos nítidas detrás de texto.** Cuando hay texto encima, la foto va a `--photo-filter-deep` o con `--scrim`. Se comprueba AA (4,5:1) con el texto sobre el punto más claro de cada recorte.
- **Animar lo que no sea `transform` u `opacity`.** Nada de animar `filter: blur`, `height` ni `background-position`. El desenfoque es estático.
- **Parallax en el elemento sticky** de M4. Va siempre en un hijo.
- **Carruseles con flechas pequeñas o puntos** en el móvil. Se usa snap nativo, asoma la tarjeta siguiente y un contador legible.
- **Reflow del escritorio en el móvil.** A 390 cada módulo tiene su forma de app: foto a sangre, carruseles y orden de lectura propio.
- **Tocar la cabecera**, es decir, el hero, `StickyMark`, `ShelfBackdrop` y `EntryDoor variant="hero"`.

## Para verificar al construir

- Capturas a 390×844 y 1440×900 de cada módulo, también con `prefers-reduced-motion: reduce`.
- La marca fija con `mix-blend-difference` tiene que seguir leyéndose sobre cada foto, sobre todo sobre el ámbar de 03 y 09.
- La píldora de música no puede tapar el titular de M1, M5 ni M7.
- Peso total de las 9 fotos por debajo de 1,6 MB en AVIF a 1440 y ninguna por encima de 250 KB.
- Ningún scroll lateral a 360 fuera de los carruseles.
