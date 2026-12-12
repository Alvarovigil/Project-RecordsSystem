# F9 · Revisión de dirección de arte (Bowerbird, 12 dic 2026)

## Ronda 2 (12 dic 2026): reviso los bloqueos aplicados

Capturas a 390×844, 768×1024 y 1440×900, a DPR 2, en `/private/tmp/claude-501/-Users-alvarorodriguezvigil-Repositorios-Personal-Vinilos/cd1ca67b-69bd-425d-a957-34c69470ca76/scratchpad/arte/out2/`. Hojas de contacto: `../r2-1440.png`, `../r2-768.png`, `../r2-390a.png` y `../r2-390b.png`.

**Cómo quedan los cinco bloqueos:**
- **M4 · escenarios.** Resuelto. La luz de la foto se ve detrás del móvil: Proyecta se lee ámbar, Comparte cálido y Colecciona en gris neutro, no negro. El bisel recupera la silueta, y a 390 el escenario entra y sale del ink sin canto (`1440-m4b-a.png`, `1440-m4c-a.png`, `390-m4*-a.png`). Ya no hay caja gris.
- **M3 · tarjetas.** Resuelto. Ahora se reconocen los cajones, el muro ámbar y las dos personas, y los fragmentos siguen siendo lo único nítido (`1440-m3-a.png`). Es el nivel de las tarjetas de Flora.
- **M2 · marquee.** Resuelto. Cada mitad mide 3780 px, más que los viewports de 1440 y 1920, así que no hay hueco (`1440-marquee-gap.png` tomado al 97 % de la vuelta). Las portadas al .88 viven en la noche.
- **M6 · «martes».** Resuelto. La chica con los cascos ocupa el tercio derecho y el cartel queda de fondo (`1440-m6-a.png`, `768-m6-a.png`).
- **«Quién lo tiene».** Resuelto. No hay truncados en M3 a 1440 ni en M5 a 390 y 768.

**Mejoras ya aplicadas:**
- Fotos 01, 05 y 09 en alta: el disco de M7 está nítido.
- text-wrap: sin viudas en los titulares ni en los cuerpos que he revisado.
- Aside de M4 a land-card: la jerarquía vuelve.
- M7 fundido también por los lados.

```
VEREDICTO: APROBADO

BLOQUEA (módulo, tamaño, captura frente a referencia, y cómo debería quedar):
- (ninguno)

MEJORA:
- M2 a 768. Las cuatro celdas en fila miden unos 150 px y el texto se parte en 4–5 líneas («Ni una app de notas con
  portadas bonitas»). Mantener 2×2 hasta lg y pasar a 4 columnas desde 1024 (768-m2-a.png).
- M3 · numeral «03». El acento sobre el gris claro del fondo de Comparte se lee poco. Añadir un degradado
  superior suave (ink/.35 → 0 en el 20 % de arriba) solo detrás del numeral, o subirle el peso.
- Fuera de arte. El servidor de desarrollo enseña la insignia «1 Issue», con un árbol de React en consola
  (posible desajuste de hidratación). Es intermitente y no tiene efecto visual. Para código y QA.
- Sigue en pie, fuera de alcance. El botón «Entrar con Google» del cierre es cuadrado, y el mock de Comparte
  trunca «Inés Camarena · 13 di…».

DICE: Bloqueos resueltos: M4 y M3 ya enseñan la habitación, el marquee no se corta y «martes» tiene cara. Aprobado.
```

Limpieza de la ronda 2:
- Servidor 3374 parado y `.next-rv-arte` borrado.
- `next-env.d.ts` devuelto a HEAD.
- En `tsconfig.json` he quitado solo mis líneas de `.next-rv-arte`. Las de `.next-rv-ux` son de otro revisor y siguen ahí.

---

## Ronda 1

Reviso los cambios sin commit de la landing, desde «El club» hasta el pie, frente a `docs/equipo/F9-direccion-de-arte.md`, `.crane/referencias/F9-fotos-elegidas.jpg` y flora.ai.

Las capturas están en `/private/tmp/claude-501/-Users-alvarorodriguezvigil-Repositorios-Personal-Vinilos/cd1ca67b-69bd-425d-a957-34c69470ca76/scratchpad/arte/out/`:
- La landing: `1440-*.png` y `390-*.png`, a DPR 2. La letra `-a` es la llegada al módulo y `-b` su final.
- El fallo del marquee: `1440-marquee-gap.png`.
- Flora: `flora-1440-*.png` y `flora-390-*.png`. La hoja de contacto es `../flora-sheet.png`.

## Lo que está a la altura

- **M1 y M5 son el listón.** La habitación de M1 tiene una cara y luz cálida, y el titular pesa lo justo. M5 «Sin algoritmo.» es lo mejor de la página: la tienda se ve, y los tres fragmentos son nítidos, de cristal y creíbles, como un móvil que está de verdad en esa tienda. Si tapas el logo, solo puede ser Rackr.
- **La tipografía cumple.** Usa Inter con tracking negativo, `land-xl` llega a 88, las etiquetas van en mono y en minúscula de frase, y las mayúsculas se quedan solo en las cuatro palabras de pilar. No hay serif, cursiva ni crema.
- **Los fragmentos salen del producto.** Usan las mismas clases y los mismos datos, y quedan nítidos sobre la foto. La idea de que la foto pone el ambiente y la app pone la prueba funciona donde la foto se ve.
- **Retícula y móvil.** El contenedor es de 1280 con márgenes de 20 y 40, y no hay scroll lateral a 360. A 390, M1 llega a sangre, los carriles tienen snap, asoma la tarjeta siguiente y el contador `1 / 3` está bien. Se lee como una app y no como un reflow.

## Lo que no está a la altura

El problema es el que temía frontend, y va más allá de M4: **donde la foto va desenfocada, la oscuridad se la come.** Medí la luminancia media a 1440:
- Escenarios de M4: 25, 25 y 20 sobre 255, con el móvil incluido.
- M5: 50.
- M1: 41.

En Flora, las fotos desenfocadas (tarjetas de producto, «Start with Ivy») conservan color y medios tonos. Aquí son manchas grises, y un escenario que debería ser «la habitación detrás del móvil» se lee como una caja gris de marcador de posición. Parte de la culpa es mía: los valores (`--photo-filter-deep` más blur más viñeta al 80 %) salen de mi documento. Los corrijo abajo con números.

---

```
VEREDICTO: BLOQUEADO

BLOQUEA (módulo, tamaño, captura frente a referencia, y cómo debería quedar):

- M4 · escenario del Device (los tres capítulos), a 1440 y a 390.
  Capturas 1440-m4a/b/c-a.png y 390-m4*-a.png, frente a la foto 02, 03 y 04 de F9-fotos-elegidas.jpg y frente a M5.
  Problema: la luminancia media es de 20–25 sobre 255. La foto no se reconoce (Comparte es casi negro) y el bisel negro
  del móvil pierde la silueta contra el fondo. A 390 el escenario es una banda gris con canto duro arriba y abajo
  sobre el ink: parece una caja.
  Cómo debe quedar:
  · Token nuevo --photo-filter-stage: saturate(0.85) contrast(1.05) brightness(0.82), en vez de --photo-filter-deep.
  · --photo-blur-stage: 28px (ahora 40). Se quita opacity-90 y se mantiene scale(1.2).
  · Viñeta: radial-gradient(ellipse 70% 60% at 50% 45%, ink/0 0%, ink/0 35%, ink/0.7 100%).
  · A 390, una máscara vertical (transparent → #000 12% → #000 88% → transparent) para que el escenario
    entre y salga del ink sin canto.
  · Al Device, sombra 0 40px 120px rgb(0 0 0 / .55) y ring-1 ring-paper/10 en el bisel.
  · Objetivo: luminancia de 45–55 alrededor del móvil, como M5. La luz de la foto tiene que verse
    detrás del teléfono, y en Proyecta el ámbar tiene que leerse como ámbar.
  · Colecciona, que es en B/N, puede quedar neutro, pero no negro.

- M3 · tarjetas de «Y se resume en tres cosas», a 1440 y a 390.
  Capturas 1440-m3-a.png y 390-m3-a.png, frente a las tarjetas de producto de flora-1440-1/2.png.
  Problema: el fondo es una mancha gris sucia, sobre todo en 01 y 03, y no se adivina ninguna habitación.
  Es el centro del glow-up y hoy se lee como plantilla.
  Cómo debe quedar:
  · Token --photo-filter-card: saturate(0.85) contrast(1.05) brightness(0.7).
  · --photo-blur: 10px (ahora 14).
  · Scrim solo en el 55 % inferior, que es donde va el texto.
  · Objetivo: luminancia de unos 45 en el tercio superior y las formas de la foto reconocibles
    (cajones, muro ámbar, dos personas).
  · Comprobar AA del texto de abajo sobre el punto más claro.

- M2 · marquee de portadas, a 1440 y más.
  Captura 1440-marquee-gap.png.
  Problema: cada copia de la fila mide 1260 px, menos que el viewport, así que en cada vuelta queda un hueco
  vacío en el borde derecho: 180 px a 1440 y 660 px a 1920. En la fila 2 se ve nada más llegar
  (1440-m2-a.png, abajo a la derecha). La «estantería que no para» se corta.
  Cómo debe quedar:
  · Cada mitad del track tiene que medir 2560 px o más: repetir la fila dentro de cada copia, unas 3 veces.
  · Mantener translate de -50% y ajustar --marquee-d en proporción para que la velocidad no cambie
    (unos 180s si se triplica).

- M6 · tarjeta 2 «…ordena por lo que le apetece un martes», a 1440 (4:3).
  Captura 1440-m6-a.png, frente a la foto 07 de F9-fotos-elegidas.jpg.
  Problema: object-[50%_35%] deja fuera a la chica. Solo se ven la calavera del cartel «Halloween Fest»
  y el gorro: el arquetipo desaparece y el tono pasa a terror.
  Cómo debe quedar:
  · md:object-[85%_62%], con la cara y los cascos en el tercio derecho.
  · A 390 (4:5), object-[78%_58%].
  · Revisar la captura con la cara entera dentro, por encima del scrim.

- M3 y M5 · FragmentWhoHasIt con texto cortado.
  Capturas 1440-m3-a.png («Lo tiene en Rarezas de merca…», «Luci Arroyo · 1…») y 390-m5-a.png («17 disc…»).
  Problema: un fragmento de escaparate con puntos suspensivos parece roto, y es justo la prueba de producto.
  Cómo debe quedar:
  · En ThreeThings, w-[300px], que a escala 1.1 cabe en la tarjeta de 410.
  · En M5 a 390, w-[min(320px,calc(100%-40px))].
  · Ninguna línea del fragmento puede truncarse a 390 ni a 1440.

MEJORA:
- Resolución. 01 y 05 están a 2000 px y 09 a 1400 px, y se sirven en paneles de 1392 px CSS: en pantallas 2x se escalan.
  El disco de M7 se ve blando. Hay que reexportar 01, 05 y 09 a 2400–2800 px, como pedía el documento,
  sin pasar de 250 KB cada una.
- Ajuste de línea. Añadir text-wrap: balance a land-xl y land-lg, y text-wrap: pretty a land-md y a las celdas.
  Hoy hay viudas: «prensa.» en el cuerpo de Colecciona a 1440, el corte «en la / mano» en el subtítulo de M3,
  y «bonitas.», «diez.» y «automáticas.» solas en las celdas de M2 a 390.
- M4 · aside. A 40 px ocupa cinco líneas y pesa igual que el lead: la jerarquía se aplana.
  Bajarlo a text-land-card (32 como máximo) o abrirlo a max-w-[28ch].
- M2 a 1440. Las celdas de 180 px tienen el texto arriba y un vacío muerto debajo.
  Anclar el texto abajo (justify-end) o bajar a unos 148 px.
- M2 · portadas. A saturación completa son lo más brillante de la página. Bajarlas un poco (opacity .88)
  para que vivan en la noche sin teñirlas.
- M7 a 1440. La disolución solo enmascara en vertical, y los cantos laterales del panel (inset-x-6)
  bajan como líneas duras hacia el negro (1440-m7pie-a.png). Hay que fundir también los lados,
  o llevar esta foto a sangre.
- M6 · tarjeta 3, la estantería. Su luz azul fría es la única fría de la página. Calentarla un poco
  (sepia .15 sobre --photo-filter) o probar con la suplente.
- Tokens. En los fragmentos, el acento va como bg-[#f83a23], text-[#f83a23] y rgba(248,58,35,.55),
  y debería ir con bg-accent y text-accent. bg-[#1b1b1b] y text-[12px]/[13px] copian Screens, así que se aceptan
  por paridad, pero hay que tokenizarlos cuando se toque Screens. Las alturas de panel (560, 760, 620, 900, 720
  y 820) pueden pasar a --land-*.
- Fuera de alcance, para apuntar. El cierre a 1440 enseña el botón «Entrar con Google» cuadrado
  (la puerta de escritorio), en una página donde todo tiene radio.
- Fuera de alcance, para apuntar. El mock de Comparte trunca «Inés Camarena · 13 di…», y eso viene de antes.

DICE: M1 y M5 ya son el listón. Los escenarios de M4 y las tarjetas de M3 se comen la foto, y hay un hueco en el marquee y un recorte malo en «martes».
```

---

## Greps de «No pasan» (salida tal cual)

```
--- 1 italic/<em> en titulares
(sin resultados)

--- 2 uppercase + tracking
components/landing/PillarChapter.tsx:42:  <h2 … className="mt-5 text-land-xl uppercase tracking-[-0.015em] text-paper">       ← permitido (palabra de pilar, tracking negativo)
components/landing/Screens.tsx:232:      <p className="text-[12px] uppercase tracking-[0.2em] text-content-muted">Comunidad</p>  ← mock previo de la app, no es F9
components/landing/ThreeThings.tsx:82:   <h3 className="mt-2 text-display uppercase tracking-[-0.015em] text-paper">{word}</h3>  ← permitido
components/landing/SoundGate.tsx:378:    … text-[12px] uppercase tracking-[0.05em] …                                                ← cabecera/píldora, no se toca
components/landing/SoundGate.tsx:419:    … rounded-full px-4 uppercase                                                             ← idem
components/Landing.tsx:84:                … text-micro uppercase leading-tight tracking-[0.05em] …                                  ← hero, no se toca
components/Landing.tsx:129:               … text-[34px] uppercase tracking-[-0.01em] …                                              ← índice del hero, no se toca
components/Landing.tsx:141:               … text-micro uppercase tracking-[0.05em] …                                                ← hero, no se toca
components/landing/AboutProject.tsx:49:   … text-[13px] uppercase tracking-[0.05em] …                                               ← previo, no es F9
components/landing/AboutProject.tsx:74:   <p className="mono text-[12px] uppercase tracking-[0.14em] text-paper/50">               ← previo, no es F9
→ En los módulos F9 no hay ninguna etiqueta en uppercase con tracking ancho.

--- 3 fondos crema
Solo bg-paper en botones (AppDoor, EntryDoor, el botón «Listo» de Screens) y el flash del escáner (Screens:51).
Ningún fondo de sección o de tarjeta en crema.

--- 4 valores sueltos (color/tamaño) en components/landing/ (archivos F9)
CoverMarquee.tsx:48:  h-[112px] w-[112px] rounded-[3px] md:h-[168px] md:w-[168px]
WhatItIsNot.tsx:32:   min-h-[148px] md:min-h-[180px]
ThreeThings.tsx:21:   <FragmentWhoHasIt className="w-[264px]" />
ThreeThings.tsx:39:   w-[82vw] max-w-[340px]
ThreeThings.tsx:82:   tracking-[-0.015em]
ClubRoom.tsx:22:      min-h-[max(100svh,640px)] md:h-[88vh] md:max-h-[920px] md:min-h-[600px]
ClubRoom.tsx:38:      h-[58px] md:h-[92px]
StorePanel.tsx:25:    min-h-[720px] md:h-[820px]
StorePanel.tsx:37:    h-[420px] md:w-[min(34%,400px)]
Closing.tsx:19:       h-[620px] md:h-[900px]
ForWhom.tsx:31:       w-[84vw] max-w-[340px]
PillarChapter.tsx:42: tracking-[-0.015em]
PillarChapter.tsx:51: h-[560px] md:h-[760px]
PillarChapter.tsx:73: w-[72vw] max-w-[280px]
PillarChapter.tsx:101: min-h-[148px]
Screens.tsx (fragmentos F9, +323):
  30: w-[264px]   31: rounded-[3px]
  34: bg-[#f83a23]   35: rgba(248,58,35,0.55)          ← acento en hex: debería ser bg-accent
  42–44: text-[13px] / text-[12px]
  56: bg-[#1b1b1b] shadow-[0_10px_30px_rgba(0,0,0,0.6)]
  59: bg-[#1b1b1b] text-[#f83a23]                       ← acento en hex
  69–70, 98–99: text-[13px] / text-[12px]
→ Las medidas son las que fija el documento de arte (literales que acepto, pero mejor en --land-*). Los colores sueltos
  están en los fragmentos y copian Screens. El acento en hex no pasa como token, pero es MEJORA, no bloqueo.
```

## Limpieza

El servidor de desarrollo del puerto 3374 está parado, `.next-rv-arte` borrado, y `next-env.d.ts` y `tsconfig.json` restaurados (sin diff respecto a HEAD).
