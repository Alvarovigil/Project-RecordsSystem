# F11 · Dirección de arte: la landing con la estructura de 108.supply (Bowerbird, 14 dic 2026)

**Encargo de Álvaro (literal).** «https://108.supply/ quiero que la hagas igual que esta, manteniendo únicamente la cabecera inicial nuestra, el resto como la referencia. Mírala al detalle en tamaños, estructuras y módulos dinámicos, ya que tiene parallax y funcionalidades distintas.»

**Qué se queda.** La cabecera: la marca fija (`StickyMark`), la estantería 3D (`ShelfBackdrop`), `EntryDoor variant="hero"` y el índice EL CLUB / COLECCIONA / PROYECTA / COMPARTE. Los cuatro anclajes (`#el-club`, `#colecciona`, `#proyecta`, `#comparte`) siguen existiendo: cada uno cae en un módulo nuevo.

**Qué se sustituye.** Todo lo de debajo (`Moments` + `Closing`) pasa a tener la estructura, el ritmo, las medidas y las mecánicas de 108.supply. **No** copiamos sus imágenes, textos, logos ni su verde lima (`#dcff02`). Todo el contenido es de Rackr: tokens, Inter y JetBrains Mono, `/logo.svg`, portadas reales de `public/covers/` y los mocks de `components/landing/Screens.tsx`.

**Material de referencia** (todo en el scratchpad de esta sesión, no en el repo):

```
/private/tmp/claude-501/-Users-alvarorodriguezvigil-Repositorios-Personal-Vinilos/cd1ca67b-69bd-425d-a957-34c69470ca76/scratchpad/ref108/
├── shots/desk/NNN_yY.png        44 capturas a 1440×900, una cada 180 px de scroll (rueda real, Lenis activo)
├── shots/mob/NNN_yY.png         49 capturas a 390×844 @2x, una cada 160 px
├── shots/modulos/d0X-*.png      hojas por módulo a 1440 (d01…d07)
├── shots/modulos/m0X-*.png      hojas por módulo a 390 (m01…m05)
├── shots/fullpage-desk.png / fullpage-mob.png
├── video/108-scroll-desk.mp4    el scroll completo grabado a 1440×900
├── video/108-scroll-mob.mp4     el scroll completo grabado a 390×844
├── measure-desk.json / measure-mob.json   medidas de DOM y getComputedStyle, y todas las variables :root
├── src/index.html + src/astro/*.js|css    el HTML y los 50 scripts y hojas de /_astro/
└── fotos/                       las 9 fotos de F9 con crédito (5 recuperadas de git) + hoja-fotos.png
```

---

## 0. Cómo está hecha 108.supply (lo que hay debajo de todo)

| Pieza | Qué es | Valores |
|---|---|---|
| Stack | Astro + GSAP 3 + ScrollTrigger + SplitText (dentro de `main.js`) + **Lenis** | `new Lenis({autoRaf:true, smoothWheel:true, autoResize:true})`, `lerp .1`. Solo se crea si **no** hay `prefers-reduced-motion`. En táctil, scroll nativo (`syncTouch` apagado). `lenis.on('scroll', ScrollTrigger.update)` |
| Tipos | Diatype (todo) y Geist Mono (etiquetas) | cuerpo 16/24 (15/22.5 en móvil), tracking −0.008em |
| Escala | `--text-h2 3rem/1 −.04em` (2rem en móvil) · `--text-h3 2.16rem/1.08 −.032em` (1.625rem) · display `clamp(2.75rem, 6vw, 6.5rem)/.88 −.045em` · etiqueta mono `.64rem`, mayúsculas, `+.064em` | |
| Espacios | `--section-xs 1.5rem · sm 5rem · md 7.5rem · lg 10rem · xl 15rem` · `--page-padding 1.5rem` (1rem móvil) · `--frame-padding .5rem` (.25rem móvil) | |
| Radios | `xs .25 · sm .5 · md .75 · lg 1.25rem` · pastilla `100vw` | |
| Curvas | `--ease-smooth cubic-bezier(.32,.72,0,1)` (hover, estados) · `--ease-out cubic-bezier(.22,1,.36,1)` · `--ease-in-out cubic-bezier(.65,0,.35,1)` | |
| Colores | Oscuro: `#000`, `#232323`, `#333`. Claro: `#fff`, `#eff1f0`, `#e3e7e5`. Tinta apagada: `#eff1f0` al 58 % (`#eff1f094`). Acento lima | |
| Oscuro / claro | `.inverted` cambia las variables de superficie y tinta. Las secciones claras son `.section-light`: blancas, `margin-inline: .5rem`, `border-radius: 1.25rem`, `z-index: 2`, montadas sobre el negro del `body` | |
| Barra | Pastillas flotantes a 20 px del borde superior. Se vuelve clara cuando su centro pasa sobre un `[data-nav="inverted"]` (las secciones claras) | |
| Reveal | `reveal.js`: bloques suben 48 px y aparecen en 1 s `expo.out`, `stagger .06`; títulos por **líneas enmascaradas** (`yPercent 150 → 0`, 1.2 s `power3.out`, `stagger .08`). Se disparan con IntersectionObserver (`rootMargin -8 %` abajo). Solo la primera vez por sesión (`sessionStorage`) se respetan los `data-reveal-delay` | |
| Parallax | `parallax.js`: `[data-parallax="k"]` → `y` de `+vh·k/2` a `−vh·k/2` entre `top bottom` y `bottom top`, `scrub .4`. En móvil, la mitad. `[data-parallax-media]` escala la imagen `1+2k` y la mueve `yPercent ±k·50` | |
| Huevos | Shift+G pinta la retícula de 12 columnas; un contador en el pie; sonidos | |

Alto total: **8 569 px a 1440** y **8 048 px a 390**.

---

## 1. Inventario de 108.supply, de arriba abajo

Posiciones absolutas medidas en el DOM (`top` desde el inicio del documento).

| # | Módulo | Fondo | 1440: top · alto | 390: top · alto | Mecánica principal |
|---|---|---|---|---|---|
| 0 | Hero (no se copia: va el nuestro) | tarjeta `#232323`, radio 20, inset 8 | 8 · 884 (98 vh) | 4 · 836 | slideshow con miniaturas, noticias apiladas, parallax de la foto |
| 1 | Intro: la frase con palabra que rueda | negro | 868 · 725 (81 vh) | 824 · 585 | líneas enmascaradas + odómetro de palabras cada 1.75 s |
| 2 | «Used by designers at»: logos | negro | 1 569 · 220 | 1 385 · 143 | marquesina arrastrable con inercia |
| 3 | «Website templates.» | **claro**, radio 20 | 1 789 · 970 (108 vh) | 1 528 · 1 378 | rejilla de tarjetas 4:3 con hover de capas |
| 4 | «Mockup Gem»: el drift | negro | 2 759 · **1 602** (178 vh) | 2 906 · 1 502 | sticky 100svh + 24 tarjetas flotando en elipse, movidas por el scroll |
| 5 | «Motion templates.» | **claro**, radio 20 | 4 361 · 1 620 (180 vh) | 4 408 · 1 318 | rejilla 4 col. de tarjetas 3:4 con vídeo |
| 6 | «Kind words.» | negro | 5 981 · 654 | 5 726 · 614 | testimonios en fila arrastrable |
| 7 | «One payment. Own it all.» | negro (dentro del pie) | 6 635 · 857 | 6 341 · 708 | tarjeta de cristal + cabezas que caen con física |
| 8 | Pie | negro | 7 492 · 1 078 | 7 049 · 1 000 | logo gigante de puntos en canvas, interactivo |

La alternancia es la clave del ritmo: **negro · negro · CLARO · negro (alto, sticky) · CLARO · negro · negro**. Las dos claras son hojas redondeadas que se montan sobre lo oscuro, como tarjetas sobre una mesa; entre ellas, el drift respira a pantalla completa.

---

## 2. Fichas de módulo: 108 → Rackr

Convenciones para Rackr:
- **Oscuro** = `bg-ink` (`#0a0a0a`), tinta `text-paper`, apagado `text-content-muted` (paper al 55 %).
- **Claro** = `bg-paper` (`#f5f3ee`), tinta `text-ink`, apagado `ink` al 55 %.
- El acento rojo (`--accent #f83a23`) **solo** marca lo vivo (la línea del escáner, el «ahora»). No sustituye al lima: los botones principales son `bg-paper text-ink` en oscuro y `bg-ink text-paper` en claro, como `EntryDoor`.
- Sin cursiva en ningún titular.

### Tokens nuevos que propongo (una vez, en `globals.css`, bloque de la landing)

```css
:root {
  --land-frame: 4px;            /* 108 frame-padding: .25rem móvil */
  --r-section: 20px;            /* radio de las hojas claras (108 radius-lg) */
  --land-s-xs: 16px;  --land-s-sm: 48px;  --land-s-md: 64px;  --land-s-lg: 96px;  --land-s-xl: 160px;
  --t-land-h2: 2rem;            /* 32, interlineado 1, tracking -0.04em */
  --t-land-h3: 1.625rem;        /* 26, 1.08, -0.032em */
  --t-land-display: clamp(2.75rem, 6vw, 6.5rem); /* .88, -0.045em */
  --t-land-label: 0.6875rem;    /* 11: la etiqueta mono de 108 es 10.24, por debajo de nuestro mínimo de 12 para lo legible: aquí es decorativa y va con aria-hidden; si se lee, 12 */
  --ease-smooth: cubic-bezier(.32,.72,0,1);
}
@media (min-width: 768px) {
  :root {
    --land-frame: 8px;
    --land-s-xs: 24px; --land-s-sm: 80px; --land-s-md: 120px; --land-s-lg: 160px; --land-s-xl: 240px;
    --t-land-h2: 3rem; --t-land-h3: 2.16rem;
  }
}
```
`--ease-out` ya es `cubic-bezier(.16,1,.3,1)`, que es exactamente `expo.out` de GSAP: sirve para todas las entradas. `power3.out` (títulos) = `cubic-bezier(.215,.61,.355,1)`.

**Tipografía.** Diatype → Inter (`font-sans`) a peso 400; Geist Mono → JetBrains Mono (`font-mono`). Las cifras de 108 se aplican tal cual sobre Inter; Inter es un pelo más ancha, así que el tracking de 108 (−0.04em en h2) le sienta bien.

**Motor.** No hay GSAP ni Lenis en el proyecto, y no hacen falta: `framer-motion` 11 ya está (`useScroll`, `useTransform`, `useAnimationFrame`, `useInView`). Lenis: **no** (ver §4).

---

### M1 · Intro → R1 «El club» (`id="el-club"`)

**108.** `section.intro.inverted`. `padding-block: 240px` (160 en móvil); `margin-top: -24px` (se mete por debajo del hero) y `margin-bottom: -24px`; `z-index 1`. Bloque centrado, `max-width 42.75rem` (684 px), `gap 3rem`. Titular h3: 34.56/37.3 px, −1.1 px de tracking, **tinta al 58 %**, con una frase en tinta plena: `«…Good starting points for [your next website], carefully made…»`. Debajo, cinco pastillas (`button-pill`: 48 px de alto, `padding .75em 1em`, `#232323`, radio total; hover: se invierten a tinta clara).
- **Entrada:** SplitText por líneas con máscara: cada línea `yPercent 150 → 0`, 1.2 s `power3.out`, `stagger 0.08`. Las pastillas: `fade`.
- **La palabra que rueda (odómetro):** cada 1.75 s, la palabra actual sale a `yPercent −130` y la siguiente entra desde `+130`, 0.7 s `power3.inOut`; el ancho del hueco se anima al de la palabra nueva (`fit`). Solo corre mientras está en pantalla y con la pestaña visible. Con reduced-motion se queda quieta.
- **Capturas:** `shots/modulos/d01-hero-a-intro.png` (desk 001–006), `m01-intro-logos.png`.

**Rackr.** El manifiesto, con el anclaje `#el-club`.

> Rackr Club es un sitio para coleccionistas de vinilos.
> Tu colección ordenada y a mano, y la de los demás
> para descubrir **[tu próximo disco]**.

Palabras que ruedan (todas verdad, ninguna promesa nueva): «tu próximo disco · el que te falta · la colección de un amigo · un sello que no conocías · algo que no sabías que buscabas». La última es la frase de `rackr-para-que-existe`.

- Tamaño `--t-land-h3`, `text-content-muted` y la frase rodante en `text-paper`.
- Pastillas (`h-12 rounded-full bg-surface-pill px-4 text-body`, hover `bg-paper text-ink`): **Escanear · Tu colección · Deseos · Amigos**, que bajan a R3, R3, R4 y R5. Son la versión de abajo del índice del hero.
- **CLS:** en 108 el ancho de la palabra se anima dentro de la línea y empuja «carefully made»: eso es un desplazamiento de diseño sin interacción. En Rackr la frase rodante va **sola en su línea**, centrada, en una caja del ancho de la palabra más larga (`inline-grid`, todas las palabras apiladas en la misma celda, solo una visible). Cero desplazamiento.
- Implementación: un componente `RotatingWords` con `AnimatePresence` (y 130 % → 0 → −130 %, 0.7 s `--ease-in-out`), `useInView` para pausar.

### M2 · Logos de clientes → R2 «Portadas»

**108.** `section.cl`. Alto 220 (143 en móvil), `padding-bottom 120` (64). Etiqueta mono «USED BY DESIGNERS AT» al 58 %, centrada. Debajo, una fila de logos SVG a escala 0.72 (cada `li` con `padding-inline 32px`, alto 58).
- **Mecánica (`words-marquee.js`):** avanza sola a **36 px/s** hacia la izquierda; se puede **arrastrar** (pointer capture, `touch-action: pan-y`): la velocidad del arrastre se mezcla (`v = v·.6 + dx/dt·.4`), al soltar sale lanzada (tope ±4 000 px/s) y vuelve a la velocidad de crucero con amortiguación `·1.6/s`, conservando el sentido del último gesto. Un toque corto (< 6 px) abre el enlace. Bucle sin costura: dos copias y módulo del ancho de media pista. Se detiene fuera de pantalla. Con reduced-motion, velocidad de crucero 0 (solo arrastre).
- **Capturas:** `d02-logos-y-entrada-clara.png`, móvil `m01-intro-logos.png`.

**Rackr.** Los logos que no tenemos se sustituyen por lo único honesto: **portadas reales** (`COVERS` + `public/covers/`, 44 portadas). Es la evolución de `CoverMarquee`, que ya existe.
- Etiqueta mono: «ALGUNAS PORTADAS DE LA COLECCIÓN DE EJEMPLO». Si `data/vinilos.json` es la colección de Álvaro, mejor «DE LA ESTANTERÍA DE ÁLVARO», que es verdad y es más cálida. **Que lo confirme él.** Nunca «usado por…».
- **Una sola fila** (no dos como hoy), portadas de 72 px en móvil y 96 px en escritorio, radio 3 px, `gap` dentro del padding como ahora. Es una franja de respiro, igual de baja que la de logos: ~140/220 px de módulo.
- Se añade lo que hoy no tiene: el **arrastre con inercia** de 108 (mismas constantes). En el móvil se arrastra con el dedo sin bloquear el scroll vertical (`touch-action: pan-y`).
- Decoración: `aria-hidden`, `alt=""`.

### M3 · «Website templates.» → R3 «Colecciona» (`id="colecciona"`)

**108.** Hoja clara: `section-light`, `margin-inline 8px` (4 en móvil), radio 20, `padding 24 0 120` (16 0 64). Se monta sobre el negro: al entrar, sus dos esquinas redondeadas superiores cortan el fondo oscuro.
- **Fila meta** (mono 10 px, mayúsculas): izquierda «WEBSITE TEMPLATES», centro las plataformas, derecha «004 SO FAR». Va pegada a 24 px del borde de la hoja.
- **Cabecera:** `padding 160 24 80` (96 16 48). h2 48/48, −1.92 px: primera línea en tinta, segunda **en tinta al 58 %** («Launch on any platform.»). El conjunto es un enlace: en hover la línea apagada pasa a tinta plena (0.3 s).
- **Rejilla:** 3 columnas, `gap 48 24` (1 columna en móvil, `gap 32`). Tarjeta: medio 4:3, radio 12, fondo `#eff1f0` (superficie 2); dentro, el pantallazo en un marco con un margen del 5 % del ancho (`5cqw`, container queries) y radio 8. Debajo: nombre (tinta) + categoría (apagado) a la izquierda; a la derecha una pista de una línea de alto con el precio.
- **Hover (solo `hover:hover` y `pointer:fine`):** el fondo del medio se oscurece a superficie 3 (0.4 s `ease-smooth`); se funde una segunda captura encima (0.4 s); aparecen las etiquetas de plataforma una a una (`opacity` y `translateY .25rem → 0`, 60 ms de escalón); la pista de la derecha sube un renglón y cambia el precio por «View · Buy» (0.45 s). `:active` escala a 0.99.
- Debajo de la rejilla: pastilla «View all websites» (tamaño de `button-pill`, fondo superficie 2).
- **Capturas:** `d02-logos-y-entrada-clara.png` (la hoja entrando), `d03-webs-tarjetas.png` (rejilla, con una tarjeta en hover), móvil `m02-webs.png`.

**Rackr.** La hoja clara de **Colecciona**: el efecto wow de Álvaro (escanear y ver la información del disco) y su primera idea (busca y ordena tus vinilos).
- Hoja `bg-paper text-ink`, `mx-[var(--land-frame)]`, `rounded-[var(--r-section)]`, `relative z-[2]`.
- Fila meta: «TU COLECCIÓN» · «ESCANEA · FICHA · ORDENA» · «3 PASOS».
- Titular `--t-land-h2`: «Escanea el código.» / apagado: «Y aparece el disco, con todo.»
- **Tres tarjetas**, cada una con una pantalla real dentro del marco (el `Device` sin carcasa, recortado al 4:3, o la pantalla entera en 3:4 si se prefiere que se vea más: ver móvil):

| Tarjeta | Estado de reposo | Estado de hover / toque | Pie (izq.) | Pista (der.) |
|---|---|---|---|---|
| **Escanear** | `ScreenScan` paso 0: la cámara sobre la funda y la línea roja leyendo el código | paso 1: la bandeja con la prensa encontrada (`TrayCard`) | «Escanear» / «Apunta al código de barras» | «01» → «Ver» |
| **La ficha** | `ScreenRecord` arriba: la funda de Rumours sobre su color, título, artista y los datos (1977 · US · Warner Bros. · BSK 3010) | la pantalla se desplaza hasta la tracklist, cara A y cara B | «La ficha» / «Canciones, año, sello y edición» | «02» → «Ver» |
| **Ordena** | la estantería (`ShelfHeader` + rejilla de portadas reales) ordenada por artista | se reordena por año, con animación de layout (`layout` de framer-motion) | «Ordena y busca» / «Por artista, año, sello o género» | «03» → «Ver» |

- Debajo: pastilla `bg-ink/[0.06]` «Pruébalo sin cuenta» → `/demo` (existe). Es el «View all» honesto.
- Sin etiquetas de plataforma: su equivalente son tres chips de datos sobre la ficha («1977», «Warner Bros.», «BSK 3010») que entran con el mismo escalón de 60 ms en hover.

### M4 · Drift «Mockup Gem» → R4 «Proyecta» (`id="proyecta"`)

**108.** `section.drift`, 1 602 px de alto (178 vh) a 1440: un `pin` con `position: sticky; top: 0; height: 100svh` y un `::after` de **78 vh** que da el recorrido. Centrado en el pin: h2 «Mockup Gem» + apagado «Your design in a real photo», y dos botones (principal y secundario), `gap 32`.
- **24 piezas** (12 en móvil, `nth-child(n+13){display:none}`), 4:3, radio 12 (8 en móvil), ancho `clamp(7.5rem, 14vw, 15rem)` (`clamp(5.5rem, 28vw, 8rem)` en móvil), absolutas en el centro, `opacity 0` al inicio, `will-change: transform`.
- **El algoritmo (`MockupDrift.js`)**, por pieza `t` de `c` (la mitad en cada anillo, `l = c/2`):
  - `fase = frac(t%l · .43 + floor(t/l) · .5)`; `ángulo = (t%l)/l · 2π + floor(t/l) · .6`; `cerca = .6 + (t%3)·.12`; `giro = ±(2 + t%4)°`.
  - Cada fotograma: `o = frac(fase + h + g)`, `s = |2o − 1|`, `radio = cerca + (1.4 − cerca) · s^2.2`, `a = ángulo + (o − .5)·π·1.15`.
  - Posición `x = cos(a)·radio·(W/2)·(W<768 ? 1.3 : 1)`, `y = sin(a)·radio·(H/2)`; giro `giro·(1 − s)`; escala `.72 + .4·min(1, (radio − cerca)/.8)`; `z-index = round(escala·10)`.
  - Resultado: las piezas nacen cerca del centro, pequeñas e inclinadas, salen en espiral hacia los bordes creciendo y enderezándose, y vuelven a entrar. Parece una galaxia que respira.
- **Motores:** `g` avanza solo, `+0.006` por segundo (deriva constante). `h` persigue a `m` con un muelle (`h += (m − h)·min(1, dt·3.2)`), y `m` sale del scroll: mientras la sección entra (`top bottom → top top`) va de −0.25 a 0; durante el pin, `progreso · 0.65`. Así el scroll **empuja la galaxia** y al parar sigue girando despacio.
- **Entrada:** al llegar a `top 80%`, las piezas aparecen (opacidad 1.2 s `power2.out`, `stagger .04`). Un degradado inferior (45 % de alto, del negro al transparente) sube de 0 a 1 entre `top + 50vh` y `top + 76vh`: es lo que funde la galaxia antes de que llegue la siguiente hoja clara.
- Solo calcula mientras el pin está en pantalla (IntersectionObserver, margen 10 %). Con reduced-motion: un solo fotograma, todo visible y quieto, sin sticky.
- **Capturas:** `d04-drift.png` (12 pasos, desk 012–023), móvil `m03-drift.png`.

**Rackr.** La lista de deseos, «Proyecta»: **las portadas que quieres flotan alrededor de la frase**. Las piezas son **portadas reales** (1:1, radio 3 px: una funda es cuadrada), no fotos ni mockups.
- Centro: h2 «Los que quieres, a mano.» / apagado «Tu lista de deseos va contigo, también a la tienda.» (frases de `Moments` hoy). Botones: principal `EntryDoor`-estilo «Entrar gratis» (`bg-paper text-ink`) y secundario pastilla «Cómo funciona» que abre `rackr:about`.
- 24 portadas en escritorio, 12 en el móvil. Ancho `clamp(6.5rem, 12vw, 12.5rem)` / `clamp(5rem, 24vw, 7rem)`. Las de `WISHED` en `Screens.tsx` (dune, billie, motomami, arms, lux, sunday) van en el anillo interior.
- **Un detalle propio, opcional:** al 55 % del recorrido, la portada más cercana al centro se ilumina y aparece debajo del titular `GotItToast` («Ya lo tengo», con el tic rojo: lo único vivo). Es el gesto de pasar un deseo a la colección. Con reduced-motion, el toast se ve fijo.
- Implementación: `useScroll({ target, offset: ["start end", "start start"] })` para la entrada y otro con `["start start", "end end"]` para el pin; `useAnimationFrame` con el mismo muelle y la misma fórmula; transform en el estilo del nodo (sin re-render de React por fotograma). El degradado de salida es `--scrim` (ya existe), animado con `useTransform`.
- Alto: `sticky h-[100svh]` + un `after` de `78vh`. Sin `100vh` (en iOS salta con la barra).

### M5 · «Motion templates.» → R5 «Comparte» (`id="comparte"`)

**108.** Segunda hoja clara, misma piel que M3. `padding 24 0 120`; cabecera igual (160/80). Rejilla de **4 columnas** a 1440 (5 a ≥1680, 3 a ≤1023, **2 en móvil**), `gap 48 20` (móvil `32 16`), 8 tarjetas (6 en móvil). Medio 4:3 claro con un marco **3:4 negro** dentro, en el que corre un vídeo en bucle. Insignia «NEW» lima arriba a la izquierda. Pie: nombre + «Figma Motion & Jitter» y precio.
- **Vídeo (`card-videos.js`):** el vídeo base se carga y reproduce solo cuando la tarjeta está a menos de 200 px de la pantalla; se pausa al salir. En hover entra un segundo vídeo sincronizado al fotograma del primero (corrige deriva con `playbackRate ±25 %`) y se funde encima. En táctil, `data-tap-swap`: un toque alterna. Con reduced-motion, solo se reproduce en hover.
- Hay además en la misma hoja de estilos un «deck» (`dk-*`): un paquete de cartas 3:4 con perspectiva que se arrastra en horizontal, con canto y sombra. Es la mecánica perfecta para un rack.
- **Capturas:** `d05-motion.png`, móvil `m04-motion.png`.

**Rackr.** La tercera idea de Álvaro: **sigue a tus amigos y a otros coleccionistas; comparte colecciones y aumenta la tuya.** La hoja clara de la gente y los racks.
- Fila meta: «LA GENTE» · «AMIGOS · COLECCIONISTAS · RACKS» · «DATOS DE EJEMPLO».
- Titular: «Sigue a tus amigos.» / apagado «Y a quien tenga tus gustos.»
- **8 tarjetas** (6 en el móvil), medio 4:3 claro con marco 3:4 en `ink`:
  - **Racks (5):** dentro del marco, el rack como un **mazo de fundas** (la mecánica `dk-` de 108): las 4 portadas reales en abanico ligero. Hover (o arrastre en táctil): el abanico se abre y se ven todas. Pie: nombre del rack / dueño · nº de discos. Se usan los de `Screens.tsx` («Cara B · Luci Arroyo · 17 discos», «Sonido de sótano · Inés Camarena · 13 discos») y se completan con la misma lógica.
  - **Personas (2):** `PersonRow` grande (iniciales en `Face`, nunca una cara de stock) y el botón «Seguir» → «Siguiendo» (`FragmentFollow`), que en hover/toque cambia.
  - **«Quién lo tiene» (1):** `FragmentWhoHasIt`: el orden de prioridades de Rackr delante de un disco (amigo, luego rack).
- Insignia arriba a la izquierda, donde 108 pone «NEW»: **«EJEMPLO»**, mono, `bg-ink text-paper`. En todas. No es letra pequeña: es la etiqueta del módulo.
- Debajo: pastilla «Explorar racks» → `/explorar` (si pide sesión, entonces «Entrar gratis»).
- Cuando haya racks públicos reales y estables, esta rejilla se puede alimentar con ellos (con permiso de sus dueños) y la insignia desaparece.

### M6 · «Kind words.» → R6 «Así se ve el club»

**108.** `section.kw.inverted`, `padding 80 0 120` (48 0 64). Cabecera en fila (`space-between`, alineada abajo; en móvil, centrada en columna): h3 «Kind words.» / apagado «3,700+ templates in good hands.»; a la derecha, dos laureles («12 Featured on Webflow», «25 Featured on Land-book», 14 px). Debajo, una fila de **testimonios** arrastrable (la misma `words-marquee`, 36 px/s): cajas `clamp(17rem, 30vw, 28rem)` (80 vw en móvil), `padding 24`, radio 20, `#232323`; cita a 20 px; abajo avatar 40 px + nombre y cargo; en hover el cargo sube y aparece la web.
- **Capturas:** `d06-kind-words.png`, móvil `m05-kw-aab-pie.png` (las dos primeras).

**Rackr.** **Nunca testimonios, cifras ni laureles inventados.** El equivalente honesto es **la actividad del club, claramente de muestra**: lo que verás en el feed cuando entres.
- h3 «Así se ve el club.» / apagado «Actividad de ejemplo, con discos de verdad.»
- Donde 108 pone laureles, dos datos que **ya** dice la landing y son verdad: «Gratis» y «Sin anuncios», en el mismo formato (dos líneas, 14 px). Nada de números.
- Fila arrastrable de **tarjetas de actividad**, con la forma de `ActivityView`/feed (una sola primitiva, la del producto): portada real 48 px + frase + hora relativa en apagado. Ejemplos con los nombres de muestra de `Screens.tsx`:
  - «Luci Arroyo añadió *Rumours* a Cara B» (el título del disco va en peso, nunca en cursiva)
  - «Bruno Sáez tiene *At Last*, que está en tu lista de deseos»
  - «Inés Camarena empezó a seguirte»
  - «Luci Arroyo compartió el rack Cara B»
  - «Tienes 3 discos en común con Bruno Sáez»
  - «*Dune: Part Two* pasó de tu lista a tu colección»
- Cada tarjeta lleva la etiqueta «EJEMPLO» en mono, discreta, arriba a la derecha. Aquí se cubren las dos piezas de la tercera idea: **compartir** colecciones y **aumentar** la tuya.
- Caja: radio `--r-lg` (14 px, la tarjeta única de Rackr), `bg-fill-subtle`, `p-6`, ancho `clamp(17rem, 30vw, 28rem)` / `80vw`.

### M7 · «One payment. Own it all.» → R7 Cierre «Tu colección. Tu gente.»

**108.** `section.aab`, `padding 160 24` (96 16), centrada. Titular display `clamp(2.75rem, 6vw, 6.5rem)`, interlineado .88, tracking −.045em: primera línea apagada (ha entrado con el reveal), segunda en tinta; `margin-bottom: −.26em` para que la tarjeta muerda la base del titular. Tarjeta de cristal: ancho `min(100%, 22.875rem)` (366 px), `padding 24`, radio 20, `background: surface-2 al 48 %`, `backdrop-filter: blur(12px) saturate(1.4)`. Dentro: nombre y precio; una lista de 5 ventajas en un recuadro (`surface-3` al 56 %, radio 12) con checks lima; botón principal a todo el ancho; nota de pago.
- **Interacción (`AllAccessBanner.js`):** al mover el ratón por la sección, cada vez que el puntero recorre más de `max(160px, 11 vw)` (y han pasado 160 ms) **brota una cabeza** de su colección de criaturas: escala 0 → 1 con `elastic.out(1, .5)` en 0.6 s, sale hacia arriba (`vy −380`), gira (120–220°/s) y cae con gravedad 2 600 px/s² hasta **rebotar en los puntos del logo del pie**, que se hunden donde aterriza. Máximo 6 a la vez. En táctil, un toque fuera de botones suelta una. Con reduced-motion, nada.
- **Capturas:** `d07-aab-y-pie.png` (las 4 primeras), móvil `m05-kw-aab-pie.png`.

**Rackr.** El cierre, con el lema de la marca en español: **«Tu colección. / Tu gente.»** (`SITE_TAGLINE` es «Your records. Your people.»). Primera línea apagada, segunda en `paper`. Tamaño `--t-land-display`.
- Tarjeta de cristal, la de `Glass` de `Screens.tsx` llevada a 366 px: «Rackr Club» a la izquierda, **«Gratis»** a la derecha. Lista con checks en `paper` (no en rojo):
  1. Escanea el código y el disco entra en tu colección
  2. Canciones, año, sello y edición de cada uno
  3. Busca y ordena tus vinilos
  4. Tu lista de deseos, siempre a mano
  5. Sigue a tus amigos y a otros coleccionistas
  6. Comparte tus racks
- Botón: `EntryDoor variant="closing"` a todo el ancho. Debajo, en mono apagado: «Sin anuncios · Hecho por gente con demasiados discos».
- **Lo que brota son portadas**, no cabezas: una portada real de 64–96 px que salta, gira y cae sobre el logo de puntos del pie. Mismas constantes; máximo 6; en táctil, un toque. Es la versión juguete de «aumenta tu colección».
- Fondo, opcional: `09-cierre.webp` (el plato naranja) muy al fondo, `--photo-filter-deep` y desenfocado, para que el cristal tenga algo que desenfocar. Si no, negro puro como 108.

### M8 · Pie → R8 Pie

**108.** `footer-layout`: `padding 120 24 24` (64 16 24). Arriba, una retícula de 12 columnas: boletín (col. 1–4) y tres columnas de enlaces (5–6, 7–8, 9–10). Abajo, fila de datos en 12 columnas: ©2026 y «Made in Poland»; Instagram; **«Your device: MacOS · 1440x900»** (lo calcula en vivo con el `userAgent` y `devicePixelRatio`); «Fonts used: Diatype, Geist Mono»; logos de pago. Detrás, **el logo 108 gigante en puntos** (`canvas`, 99.2 % del ancho, `translateY(8.5%)`, cortado por abajo): cada punto es un muelle que el puntero empuja y que se tiñe del acento al pasar; donde caen las cabezas, se abolla. Hovers de texto que ruedan (©2026 → fecha de build).
- **Capturas:** `d07-aab-y-pie.png` (las 4 últimas), móvil `m05-kw-aab-pie.png` (la última).

**Rackr.**
- Columna 1, en lugar del boletín (Rackr no tiene): **«Instala la app»** con el QR que ya existe (`/qr-instalar.svg`) en escritorio; en el móvil, el botón que lleva a `/instalar`.
- Enlaces: Entrar · Probar sin cuenta (`/demo`) · Instalar (`/instalar`) · Sobre el proyecto (evento `rackr:about`) · Enlaces (`/enlaces`) · Contacto (`mailto:rackr.club@gmail.com`, el que ya da `AboutProject`).
- Fila de datos: «© 2026 Rackr Club» · «Hecho por gente con demasiados discos» · **«Tu dispositivo: iOS · 1170×2532»** (calculado, como en 108: es simpático y es verdad) · «Tipos: Inter, JetBrains Mono».
- **El logo RackrClub en puntos**, sacado de los trazados de `/logo.svg`, interactivo con el puntero y con el dedo; los puntos que se encienden van en `paper` (no en rojo). Sustituye a la marca de agua al 6 % de hoy.
- En el móvil, el final de página termina por encima de la pastilla de música de `SoundGate`: `pb-[calc(var(--safe-bottom)+88px)]`, como ahora.

### Qué no tiene sentido en Rackr y qué lo sustituye

| 108 | Por qué no | Rackr |
|---|---|---|
| «Used by designers at» con logos | no tenemos clientes ni marcas | marquesina de **portadas reales** (R2) |
| Rejillas de plantillas con precio | no vendemos nada | **pantallas reales de la app** (R3) y **racks/personas de ejemplo** con la insignia «EJEMPLO» (R5) |
| «Kind words» + «3,700+» + laureles | serían testimonios y cifras inventadas | **actividad de ejemplo** marcada como tal, y «Gratis» / «Sin anuncios» en lugar de laureles (R6) |
| «One payment. Own it all.» + precio y pago | es gratis | **«Tu colección. Tu gente.»** con lo que hace Rackr y «Gratis» (R7) |
| Boletín «Get 10% off» | no hay boletín ni descuentos | **instalar la app** (R8) |
| Criaturas que caen | son su personaje | **portadas que caen** (R7) |
| Slideshow y noticias del hero | el hero es el nuestro | nada |
| Barra de pastillas con buscador | tenemos `StickyMark` y la esquina con «Entrar» | se queda la nuestra (ver §4, color sobre hojas claras) |
| Shift+G, contador del pie | huevos de su marca | fuera |

---

## 3. El ritmo resultante (orden de la página Rackr)

| # | Módulo Rackr | Ancla | Fondo | Alto aprox. 1440 / 390 | Mecánica |
|---|---|---|---|---|---|
| — | Hero (intacto) | — | estantería 3D | 100 svh | — |
| R1 | Manifiesto con palabra que rueda | `#el-club` | ink | 725 / 585 | líneas enmascaradas + odómetro |
| R2 | Portadas | — | ink | 220 / 140 | marquesina arrastrable |
| R3 | Colecciona: escanea, ficha, ordena | `#colecciona` | **paper**, radio 20 | ~1 000 / ~1 500 | tarjetas con dos estados |
| R4 | Proyecta: los deseos flotando | `#proyecta` | ink | 178 vh / 178 vh | sticky + galaxia de portadas |
| R5 | Comparte: racks y gente | `#comparte` | **paper**, radio 20 | ~1 300 / ~1 300 | mazos de fundas, seguir |
| R6 | Así se ve el club | — | ink | 654 / 614 | actividad de ejemplo arrastrable |
| R7 | Tu colección. Tu gente. | — | ink | 857 / 708 | cristal + portadas que caen |
| R8 | Pie | — | ink | ~1 080 / ~1 000 | logo de puntos interactivo |

Los efectos wow de Álvaro quedan donde más se ven: **escanear y la ficha** (R3, tarjetas 1 y 2, con la tracklist de Rumours), y sus tres ideas en orden: **busca y ordena** (R3), **los que quieres** (R4), **sigue y comparte** (R5 y R6).

---

## 4. Decisiones de conjunto

**Lenis: no.** 108 solo lo usa para suavizar la rueda en escritorio; en táctil ya es nativo. En Rackr el móvil manda y el scroll tiene que sentirse de sistema. Todo lo que en 108 cuelga de Lenis funciona igual con `useScroll` sobre el scroll nativo. Si Álvaro echa de menos el planeo en escritorio, se puede añadir después **solo** con `pointer: fine` y `smoothWheel`, nunca en táctil.

**La marca sobre las hojas claras.** `StickyMark` ya va en `mix-blend-difference`, así que sobre `paper` se vuelve oscura sola. Lo que no funciona sobre una hoja clara es la banda negra degradada que hay debajo de la marca: se oculta cuando el centro de la marca está sobre un elemento `[data-land-light]` (la lógica `is-light` de 108, con un IntersectionObserver en vez de un listener de scroll). La esquina de escritorio («Your records. Your people.» y «Entrar») cambia a tinta igual.

**Entradas.** Un solo `Reveal` (el que hay) con los valores de 108: subida 48 px, 1 s `--ease-out`, escalón 60 ms; y un `RevealLines` para titulares: líneas enmascaradas, `y 150% → 0`, 1.2 s `cubic-bezier(.215,.61,.355,1)`, escalón 80 ms. Solo la primera visita de la sesión.

**Parallax.** El de 108 es suave: `±vh·0.075` en escritorio, la mitad en el móvil. Se usa en las imágenes de las tarjetas (el marco interior se desplaza un poco dentro del medio) y en el titular del cierre. Ya tenemos `useParallax.ts` y `--parallax`: se ajustan a esos valores.

---

## 5. El móvil: una app nativa, no un escritorio encogido

1. **Las hojas claras son hojas.** Margen de 4 px y radio 20 arriba: se leen como sheets de iOS apilándose sobre el negro. Su fila meta se queda con izquierda y derecha (el centro se oculta, como en 108).
2. **Las tarjetas de R3 son pantallas, no miniaturas.** En el móvil el medio pasa a **3:4** y el marco interior enseña la pantalla entera de `Device` (sin carcasa) al ancho de la columna. Un toque cambia de estado (el `tap-swap` de 108) con un pequeño indicador de dos puntos debajo; nada depende de hover.
3. **Carriles con scroll nativo.** R2 y R6 se arrastran con el dedo con `touch-action: pan-y` y la inercia del dedo; R6 en el móvil usa `scroll-snap` nativo (cajas de 80 vw, `scroll-padding-inline: var(--gutter)`, se asoma la siguiente). Nada roba el scroll vertical.
4. **El drift no secuestra.** El sticky es de 100 svh y el recorrido extra de 78 vh, igual que en 108; las portadas son 12, a `clamp(5rem, 24vw, 7rem)`, y el cálculo solo corre con la sección en pantalla.
5. **R5 a dos columnas**, 6 tarjetas, `gap 32 16`. Los mazos se abren con un arrastre horizontal corto (como el deck de 108) y el botón «Seguir» tiene 44 px de zona táctil.
6. **Zonas seguras y la pastilla de música.** Nada fijo choca con `--safe-bottom` ni con `SoundGate`; el pie termina por encima.
7. **Táctil = sin hover.** Toda la información que en escritorio aparece en hover (los «Ver», las etiquetas) en el móvil o ya se ve o no hace falta.
8. **Tamaños.** Titulares a 32 (h2) y 26 (h3); cuerpo 15; nada legible por debajo de 12. Botones de 48 px de alto.
9. **El coste.** La estantería WebGL del hero ya pesa: R4 y el canvas del pie solo animan en pantalla, con `requestAnimationFrame` pausado fuera, y el canvas a `devicePixelRatio ≤ 2`.

---

## 6. Lo que hay que respetar

**`prefers-reduced-motion`.** Por módulo:
- R1: la frase rodante muestra la primera opción, quieta; los titulares aparecen sin máscara.
- R2: sin avance automático; se arrastra a mano (como hoy).
- R3: sin parallax; los dos estados se ven por toque, con fundido corto (≤ 150 ms) o sin él.
- R4: **sin sticky** (como en 108: el `position: sticky` solo va con `no-preference`), un único fotograma con las portadas en su sitio y el toast visible.
- R5/R6: estáticos; los mazos se ven abiertos.
- R7: no brotan portadas.
- R8: el logo de puntos dibujado, sin reaccionar.

**CLS cercano a 0.**
- Todo lo que se mueve, se mueve con `transform` y `opacity`. Ni `top`, ni `height`, ni `width` animados (de ahí el cambio en la palabra rodante).
- Cada medio con `aspect-ratio` (4:3, 3:4, 1:1); cada `Image` con `width`/`height`; el canvas del pie con su proporción fija (437/1393 en 108; la de `logo.svg` en Rackr).
- El sticky de R4 con alto fijo (`100svh` + `78vh`) desde el HTML del servidor; las portadas en absoluto dentro.
- Las máscaras de línea reservan su alto (el texto ya está maquetado cuando se divide; se divide después de `document.fonts.ready`).
- Las fuentes con `next/font` (ya), que genera los fallback ajustados.
- Ningún contenido se inserta encima de otro después de cargar.

**Otras reglas.**
- En la interfaz nunca se nombra al proveedor del catálogo ni de las previas: se dice «el catálogo».
- Sin cursiva en titulares (los títulos de disco en las frases de actividad van en peso, no en cursiva).
- Tokens siempre (`design-system-first`); primitivas compartidas (`primitivas-una-sola-forma`): personas con `PersonRow`, racks con `RackRow`/mazo, discos con las piezas de `Screens.tsx`.
- No se inventan testimonios, cifras, logos ni reseñas. Todo lo que tiene gente lleva «EJEMPLO».

---

## 7. Fotos

108 casi no usa fotografía debajo del hero: lo visual son los productos. Rackr hace lo mismo con **portadas y pantallas de la app**, así que esta estructura necesita **pocas fotos**:

| Uso | Foto | Estado |
|---|---|---|
| R7, fondo muy oscuro y desenfocado del cristal (opcional) | `09-cierre.webp` (plato naranja, Jakob Rosen) | ya está en `public/landing/` |
| R3, fondo de la tarjeta «Ordena» si se quiere calidez (opcional, desenfocada 28 px detrás de la pantalla) | `08-estanteria.webp` (Kai Sha) | **borrada del árbol**, recuperada de git a `scratchpad/ref108/fotos/` |
| R5, fondo de la cabecera de la hoja o de una tarjeta «Quién lo tiene» (opcional) | `04-comparte.webp` (Caleb Wright) o `05-tienda.webp` (Jacob Skowronek) | 04 recuperada de git; 05 en `public/landing/` |

Las 9 fotos de F9, con su crédito en `git show HEAD:public/landing/CREDITOS.md`, están juntas en `scratchpad/ref108/fotos/` con una hoja de contacto (`hoja-fotos.png`). No se ha metido nada en `public/`.

**Búsquedas de Unsplash propuestas** por si se quieren más (no he podido descargarlas: la consulta a Unsplash quedó bloqueada por los permisos de la sesión):
- `hand holding vinyl record barcode` / `scanning barcode phone record` → para un detalle de «escanear» en R3, si se quiere una foto real de la mano con el móvil.
- `vinyl record shelf night lamp` → fondo cálido para «Ordena».
- `friends listening to records living room` (sin caras protagonistas) → R5/R6, «tu gente».
- `crate digging hands record fair` → R4 alternativo o R5.
- `record sleeve close up texture` → texturas para el cristal de R7.
Criterio, el de F9: luz cálida, de noche, sin caras de frente (para no sugerir usuarios reales) y sin rojos que compitan con el acento.

---

## 8. Orden de trabajo sugerido

1. Tokens de §1 y el `Reveal`/`RevealLines` con los valores de 108.
2. R3 y R5 (las hojas claras): fijan el ritmo y llevan el contenido. Con capturas a 390, 1024, 1440 y 1920.
3. R1 y R2.
4. R4 (el drift), con su medición de rendimiento en un móvil real.
5. R6, R7, R8.
6. QA: reduced-motion módulo a módulo, CLS en Lighthouse (móvil, red lenta), y que los cuatro enlaces del índice del hero aterrizan donde deben.
