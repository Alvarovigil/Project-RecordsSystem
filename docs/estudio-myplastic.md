# Estudio: lo que Plastic resuelve bien y cómo lo hacemos nuestro

14 dic 2026 · fuentes: la grabación de Álvaro (7 min, iPhone, de 0:00 a 7:00) y la web myplastic.app.
Hojas de capturas con su minuto en `docs/estudio-myplastic/` (01-escaner … 08-artista).

**Prioridad de este documento: el móvil.** Rackr tiene que tener una UX perfecta en el teléfono: el pulgar, las hojas que suben, el escáner. Todo lo de abajo está ordenado y escrito pensando en el móvil. El escritorio es una experiencia aparte, menor y más estética, y va en una sección corta al final.

Reglas que se mantienen: **es una mejora, no un rediseño** (nada se rehace desde cero); se usa una sola primitiva por objeto; se trabaja primero con tokens y primitivas; **nunca se nombra al proveedor del catálogo** («el catálogo»). De Plastic copiamos **patrones**, nunca su marca, sus textos, sus ilustraciones ni sus pantallas tal cual.

---

## 1. Qué hace Plastic, en una página

| Zona | Qué hay | Minuto |
|---|---|---|
| Barra inferior | 4 pestañas: Colección · Radar (descubrir) · **Escanear (en el centro)** · Perfil. La pestaña activa lleva una píldora detrás | todo |
| Radar (inicio) | Una tarjeta grande de «inmersión en un género», **«Tal día como hoy»** (discos que cumplen años, con la marca «47 años hoy»), novedades en vinilo y reediciones con su fecha de prensado. Un filtro en hoja: géneros, estilos, restablecer, guardar | 0:00–0:18, 2:37 |
| Escáner | Antes de la cámara pregunta **«¿Qué vas a escanear?» Un disco / Un montón**. La primera vez enseña las **3 formas de leer un disco** (portada, código de barras, galleta) con pestañas, una ilustración que se mueve y unas chapitas con lo que ganas. Después pide el permiso con una frase que explica para qué. En la cámara: el modo arriba, el tipo de lectura en una píldora (auto · código · portada), un disparador grande y **un contador de «por revisar»** al lado | 0:25–0:58 |
| Ficha de disco | Portada con el vinilo asomando, título, artista ›, chapas (aniversario, año, géneros). **Tres pestañas: Disco · Edición · Notas**. Abajo y fijos, dos botones para el pulgar: **Colección · Deseos** | 2:40–3:54 |
| Disco | Lista de canciones, cada una con su play, «ver todas», «escuchar en…», la historia del disco y la fecha exacta de salida | 2:45 |
| Edición | Sello, número de catálogo, año y país, formato, notas de la edición, **precio bajo/medio/alto**, barra de **lo quieren / lo tienen**, valoración, matrices, créditos, fotos. «Ver otras ediciones» abre una hoja con buscador y filtros (popular, vinilo, país, año, sello) | 3:37–3:53 |
| Notas («tu copia») | Nota libre, en qué listas está, precio de compra, estado del disco y de la funda, estrellas, fecha en que lo añadiste, «gestionar campos» y «mostrar al añadir» | 3:54 |
| Al guardar | Confeti + **hoja «Añadido a la colección»** con esos mismos campos, todos opcionales, un «Listo» y «No volver a mostrar» | 3:00, 6:26 |
| Menú «…» de la ficha | Compartir, ver en el catálogo, poner en el muro, cambiar el diseño, cambiar la portada. La primera vez sale un **globo que lo señala** («abre este menú para…») | 3:01–3:06 |
| Color del vinilo | «Haz una foto de tu disco» → «Analizando…» → pinta el vinilo de su color. Si no ve un disco, lo dice y deja reintentar | 3:11–3:33 |
| Colección | Arriba: buscar, filtrar, estadísticas y +. Debajo, **secciones con flecha**: todos los discos, recién añadidos, artistas, géneros, carpetas, deseos. Cada sección vacía dice qué hacer («Aún no quieres nada: guarda desde un escaneo o una búsqueda») | 4:00–4:19 |
| Carpeta nueva | Nombre + pestañas «Todos / En la carpeta (n)», buscador y chapas de género; se tocan las portadas para meterlas | 4:08 |
| Girar el móvil | «Gira el teléfono para ver tus discos en una estantería» → lomos; pellizcar para verlos como un índice. Vista de uno en uno con «1/1» | 4:22–4:42 |
| Artista | Foto, biografía, «1 en tu colección», y raíles por tipo con su número (álbumes, sencillos, directos, recopilatorios, no oficiales). Miembros con iniciales (actual/antiguo), grupos, «a sus fans también les gusta». Esqueleto mientras carga | 5:10–5:31 |
| Página pública | En el perfil, «Estadísticas / Página pública», con **la vista previa de cómo se verá** antes de crearla. **Reservar el nombre** con la disponibilidad en vivo y una sugerencia si está cogido. **Asistente de 3 pasos** (qué se ve · tu muro · sobre ti) con «Saltar», contador de caracteres y redes validadas al escribir. Final: «¡Ya está en el aire!» con el enlace, copiar y compartir | 0:59–2:04 |
| Ajustes | Lista agrupada a la iOS: Cuenta, Preferencias (moneda, con buscador), Colección (catálogo conectado), Datos (caché, **exportar a CSV**, desactivado con la pista «añade discos para exportarlos»), Avisos, Ayúdanos (sugerencia, valorar, invitar), Legal. En «Cuenta»: usuario, cerrar sesión, **borrar la cuenta** | 2:08–2:29 |
| Escuchar | Pide el micrófono explicando para qué → «Escuchando…» con un visualizador de píxeles → reconoce la canción → **letra sincronizada en grande**. Hoja de ajustes: portada, letra, visuales, sensibilidad, modos y colores (tema o portada). Atajo en el Centro de control | 5:38–7:00 |

Lo que no se ve en el vídeo pero dice la web: vinilo, CD y casete en la misma estantería; copia propia de la colección (no depender del catálogo); ordenar por apellido, año, sello; enlaces a los servicios de streaming; gratis hasta 20 discos y 20 escaneos.

## 2. Por qué se entiende tan bien (los principios, no las pantallas)

1. **Una pregunta antes de la herramienta.** El escáner no abre la cámara a ciegas: primero pregunta qué vas a hacer (un disco o un montón) y la primera vez te enseña cómo. Así, la cámara ya llega con el contexto.
2. **Explicar el permiso antes de que lo pida el sistema.** Las frases de cámara y micrófono dicen *para qué*, no solo *qué*.
3. **Cada vacío tiene una salida.** Ninguna pantalla vacía es solo un mensaje: siempre trae una acción principal y otra secundaria.
4. **Lo importante, abajo y fijo.** Las dos decisiones de la ficha (lo tengo · lo quiero) no se mueven del pulgar mientras haces scroll.
5. **Tres capas de información con nombre.** El disco (la obra), la edición (el objeto) y tu copia (lo tuyo). Se separan en pestañas en lugar de apilarse en un scroll infinito.
6. **Guardar es un momento.** Confeti, confirmación y la ocasión de añadir detalles, que se puede apagar para siempre.
7. **Vista previa antes de comprometerte.** La página pública se ve antes de crearla, y el nombre se comprueba mientras se escribe.
8. **Asistentes cortos con «Saltar».** Tres pasos numerados («1 de 3»), cada uno opcional, con el botón principal desactivado mientras no haya nada válido.
9. **Ayudas que salen una vez.** El globo sobre el «…» y el tutorial del escáner se ven la primera vez y luego desaparecen.
10. **Las secciones de la colección son puertas.** Recientes, artistas, géneros y deseos se ven en pequeño, con una flecha que lleva a la lista entera.

## 3. Rackr hoy, frente a eso

| | Rackr hoy | Hueco |
|---|---|---|
| Escáner | Lee códigos de barras y va **acumulando en una bandeja** (ya es un «montón»). Tiene linterna, vibración y edición elegida por código | No pregunta el modo, no enseña nada la primera vez y el permiso salta sin explicación. No lee la portada ni la galleta |
| Ficha (`RecordSheet`) | Escuchar el fragmento, guardar en un rack, compartir, deseos, «quién más lo tiene», cambiar la portada, borrar. Datos de la edición en `RecordSpecsCard` | Todo va en un solo scroll. Las acciones no están fijas abajo. No hay capa de «tu copia» (nota, estado, precio). No hay selector de ediciones |
| Guardar | Un aviso («toast») con deshacer | No hay momento ni ocasión de añadir detalles |
| Colección (`MobileShelf`) | Una estantería en acordeón 3D muy propia, racks, cuadrícula y búsqueda | No hay «puertas» por artistas, géneros, recientes ni deseos |
| Vacíos | «Tu colección está vacía» con buscar y escanear: va bien encaminado | Falta repasarlos uno por uno |
| Aniversarios | No hay | `RecordSpecs.released` ya trae la fecha cuando el catálogo la tiene |
| Perfil público | Ya existe `/u/handle` con racks | No hay asistente, ni vista previa, ni comprobación del nombre en vivo con sugerencia (el onboarding solo dice «ya está cogido») |
| Ajustes | Página corta | Exportar, borrar la cuenta, grupos claros |
| Artista | Hero, «En tu colección», discografía | Separar por tipo con su número; miembros |
| Escuchar | Fragmentos y un mini reproductor con controles en la pantalla de bloqueo | No reconoce lo que suena |

**Lo que Rackr ya hace mejor y no se toca:** la estantería 3D y su identidad visual, los racks como objeto social, «quién más lo tiene» y el puente con la comunidad. Plastic es una herramienta de catálogo y Rackr es un club. Lo que se trae tiene que servir al club.

## 4. Propuesta para el móvil, por tandas

Cada punto lleva el **porqué**, el **qué** concreto y **dónde** se toca. «Coste» se mide en lo que añade al sistema, no en horas.

### Tanda 1 · ya (poco coste, se nota mucho, sin tocar la base de datos)

**1. El escáner llega con contexto** (`BarcodeScanner.tsx`)
- **Primera vez:** una hoja de 2 pasos antes de abrir la cámara.
  - Paso 1: «Apunta al código de barras: lo leemos solos. Si tienes varios, ve pasándolos: se quedan en la bandeja».
  - Paso 2: la explicación del permiso («Usamos la cámara solo para leer el código, nada se guarda») y el botón que lo pide.
  - Después no vuelve a salir (`localStorage`).
- **En la cámara:**
  - Un marco con esquinas que se ajusta al código.
  - El **contador de la bandeja** siempre visible junto al disparador o al pie («3 por revisar»), que hoy está escondido.
  - Vibración y un tic visual en cada lectura. Ya hay `haptic`; falta el tic.
- **Al cerrar con discos en la bandeja:** «¿Guardar los 3 o descartarlos?». No se pierde nada sin preguntar.
- **Coste:** solo interfaz y una bandera local.

**2. La ficha del disco, con las decisiones abajo** (`RecordSheet.tsx`)
- **Barra fija al pie, al alcance del pulgar**, con dos botones del mismo peso.
  - Si no lo tienes: **«Lo tengo» · «Lo quiero»**.
  - Si ya lo tienes: **«En 2 racks ›» · «Compartir»**.
  - Hoy esas acciones se van con el scroll.
- **Un segmentado de tres secciones** en lugar de un solo scroll: **Disco** (canciones y escucha) · **Edición** (`RecordSpecsCard`, sello, número de catálogo, formato) · **Tuyo** (en qué racks está y cuándo lo añadiste; lo demás en la tanda 2).
  - Primitiva nueva: `ui/Segmented`, reutilizable en el perfil, en actividad y en el escáner.
- **Chapas bajo el título:** año · género · y, si toca, **«Cumple 47 años hoy»** o «Cumple 47 este mes» (punto 4).
- **Coste:** reordenar lo que ya existe, más una primitiva.

**3. Guardar como momento** (el aviso que ya existe, al guardar desde la ficha, el catálogo o el escáner)
- Un pequeño estallido o pulso sobre la portada (respetando `prefers-reduced-motion`), vibración `success` y el aviso con «Deshacer» + **«Elegir rack»**.
- Sin la hoja de campos todavía: esa va en la tanda 2, porque necesita columnas.
- **Coste:** mínimo.

**4. Aniversarios: «tal día como hoy»**
- En la ficha: la chapa del punto 2.
- En la colección: una fila arriba, **«Cumplen años hoy»**, solo si hay alguno. Si no, no se ve nada.
- **La fecha:** se usa `released` del catálogo (en la caché `0009_discogs_cache`). Si solo hay año, solo «este año» y nunca se inventa el día.
  - Conviene leer la fecha en lote para la colección. Si sale caro, primero solo en la ficha.
- Encaja con «la app nunca dice algo que no sabe» (F8).

**5. Vacíos con salida, repasados uno a uno**
- Primitiva `ui/EmptyState`: icono o ilustración propia · una frase · acción principal · secundaria.
- Lugares:
  - la colección vacía;
  - el rack vacío (el suyo o el de otro);
  - los deseos;
  - la búsqueda sin resultados («Prueba con el código de barras» → abre el escáner);
  - la actividad;
  - el explorar sin red.
- Las frases se escriben en la voz de Rackr, no en la de Plastic.

**6. Ayudas que salen una vez** (primitiva `ui/Coachmark`)
- Un globo pequeño señalando, una vez por persona y dispositivo. Tres sitios como mucho:
  - el **«…» de la ficha** (compartir, portada, borrar);
  - **el gesto de la estantería** (deslizar o tocar para abrir);
  - **el botón de escanear**.
- Se cierra al tocar cualquier sitio y nunca bloquea.

**7. Ajustes agrupados** (`app/(app)/ajustes/page.tsx`)
- Grupos: **Cuenta** (con qué entras, nombre de usuario, cerrar sesión, **borrar la cuenta**, con confirmación escrita) · **Tu colección** (**exportar a CSV**; si está vacía, desactivado con la pista «Añade discos para poder exportarlos») · **App** (instalar, avisos) · **Ayúdanos** (sugerencia, invitar a alguien) · **Legal**.
- Borrar la cuenta es además un requisito de Apple para la app nativa (ver `docs/app-nativa.md`).
- **Coste:** el CSV es una ruta de servidor que lee lo que ya hay. Borrar la cuenta necesita una ruta con la clave de servicio.

### Tanda 2 · siguiente (necesita columnas o más pantalla)

**8. «Tu copia»: nota, estado y precio**
- Columnas opcionales en la relación persona–disco (no en `releases`): `note`, `media_condition`, `sleeve_condition`, `paid`, `added_at`. `added_at` puede que ya se derive.
- Escala de estado corta y conocida: M · NM · VG+ · VG · G.
- Aparecen en la pestaña **Tuyo**.
- Y, opcional, en una **hoja al guardar** («Guardado en Colección»: nota, rack, estado, precio · **Listo** · «No volver a preguntar»).
  - Por defecto, **apagada para el que guarda en lote desde el escáner**: al escanear un montón no se pregunta nada.

**9. Selector de ediciones**
- Desde la pestaña Edición: «Ver otras ediciones (126)» abre una hoja con buscador y chapas (formato · país · año · sello).
- Tocar una cambia **tu copia** a esa edición.
- El escáner ya conoce las ediciones posibles de un código (`results`/`pick`): se reutiliza esa misma fila.

**10. La colección como puertas**
- Debajo de la estantería (que sigue siendo lo primero), secciones horizontales con «›»: **Recién añadidos · Artistas · Géneros · Deseos**, cada una con la primitiva `Rail` que ya existe.
- La lista entera usa la cuadrícula actual con un filtro puesto.
- No sustituye a los racks, los complementa.
- **Ordenar:** por artista (apellido), año, fecha en que lo añadiste y sello, en una hoja.

**11. El perfil público, con asistente y vista previa**
- Al elegir nombre (onboarding y ajustes): **comprobar mientras se escribe** y, si está cogido, **sugerir** uno libre que se toca para usarlo.
- Un asistente de 3 pasos («1 de 3»), cada uno con «Saltar»:
  1. qué se ve: racks, colección, deseos;
  2. tus tres discos (lo que el onboarding ya quería);
  3. foto, una línea (con contador) y enlaces validados al escribir.
- Al terminar: «Tu página ya está en el aire», con el enlace, copiar y compartir (`lib/platform.share`).
- Encaja con el pendiente «Onboarding, trabajado a fondo».

**12. Artista con la discografía por tipo**
- Raíles «Álbumes (9) · Sencillos (57) · Directos (9)…», con «En tu colección» primero.
- Los discos que no tienen portada llevan un hueco digno, no una imagen rota.
- Esqueletos mientras carga (ya hay `Skeleton`).

**13. Girar el móvil = la estantería de lomos**
- Rackr ya tiene `RotateLock` y un estante 3D. La idea es la invitación: la primera vez que la colección supera unos 12 discos, una ayuda dice «Gira el móvil para verla como una estantería».
- Que sea pellizcable como un índice queda para más adelante.

### Tanda 3 · más adelante (cuesta de verdad; decidir antes)

- **Leer la portada con la cámara.** Hace falta reconocimiento de imagen: un servicio externo o un índice propio de portadas. Es lo que más valor da en tienda («apunta y ya»), pero tiene coste por petición.
  - Primer paso barato: **leer el número de catálogo de la galleta o de la funda** con el texto del sistema (en nativo) y buscarlo en el catálogo.
- **Modo escucha.** Micrófono → reconocer la canción → letra y visualizador. Es precioso y encaja con «Sonando», pero depende de un servicio de reconocimiento y de los derechos de las letras.
  - Una versión propia y barata: **visualizador a pantalla completa cuando suena un fragmento de Rackr**, con la paleta de la portada (`palette` ya existe). Sin micrófono y sin letras.
- **Color real del vinilo con una foto** (como «Analizando…»). Bonito, pero es un nicho.
- **Precios de mercado** (bajo/medio/alto, lo quieren / lo tienen). Depende de lo que el catálogo deje mostrar. Si se hace, siempre «según el catálogo» y con la fecha.
- **CD y casete en la misma estantería.** Rackr nació para el vinilo. Decidirlo como producto, no como tarea.

## 5. Escritorio (aparte, corto)

El escritorio no lleva la batuta: es la versión tranquila, para mirar.
- Ficha del disco en **dos columnas**: portada grande y fija a la izquierda, y el segmentado Disco · Edición · Tuyo a la derecha, con las mismas primitivas que el móvil. Las acciones van en la cabecera, no en una barra fija.
- **Aniversarios** y «Cumplen años hoy» como un raíl más en Explorar.
- La **vista previa de la página pública** al lado del formulario (en el móvil son pasos; aquí, lado a lado).
- La exportación CSV y el borrado de la cuenta, en el mismo ajustes de una columna estrecha.
- Nada del escáner ni de girar el móvil: en el escritorio, el «Añadir» es el buscador.

## 6. Lo que no se trae

- La pantalla de inicio tipo revista («Radar»). Rackr ya tiene Explorar con racks y personas, y la home es la estantería. Como mucho, prestar el raíl de aniversarios.
- El confeti a lo grande. En Rackr, un gesto pequeño y propio.
- Los límites de la versión gratuita (20 discos, 20 escaneos) y la mejora a Pro.
- Las letras de las canciones: tienen derechos.
- Cualquier texto, ilustración o nombre de Plastic.

## 7. Orden recomendado para el glow-up

1. Primitivas `Segmented`, `EmptyState` y `Coachmark` (y documentarlas en el sistema).
2. Ficha: barra fija + segmentado + chapas (incluido el aniversario).
3. Escáner: tutorial y permiso, contador visible, confirmar al cerrar.
4. Guardar como momento.
5. Vacíos, uno por uno.
6. Ajustes: grupos + CSV + borrar la cuenta.
7. Verificar a 390 (y a 360 y 430) en la app instalada; después, mirar que el escritorio no se rompa.
