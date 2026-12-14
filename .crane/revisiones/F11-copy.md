VEREDICTO: APROBADO

Los tres bloqueos de la ronda anterior están arreglados y las dos mejoras, aplicadas. El lema del hero «Your records. Your people.» no se ha tocado.

BLOQUEA:

Nada.

Comprobado:
- **«Ordena y busca»** (`CollectSheet.tsx`): el subtítulo ahora dice «Por artista, por año o por título». Ya no promete sello ni género.
- **`ScreenSort`** (`Screens.tsx`): los botones dicen «Artista · Año · Título». Coinciden con la tarjeta y con lo que hace la app.
- **Los tres «rack»**:
  - `ClubActivity.tsx`: «Compartió la colección Cara B»;
  - `ClubActivity.tsx`: «Guardó la colección Sonido de sótano»;
  - `PeopleSheet.tsx`: «Bruno Sáez y la colección Cara B».
  Ya no queda ningún «rack» en lo que se ve ni en lo que leen los lectores de pantalla. Solo aparece en nombres internos del código y en comentarios, que nadie ve.
- **Mejoras aplicadas**:
  - las etiquetas de «La ficha» dicen «Warner Bros. Records», igual que la pantalla;
  - el `aria-label` de la fila del club es «Gente de ejemplo en el club».
- **Textos tocados después de la revisión anterior** (`Footer`, `Closing`, `Sheet`, `SoundGate`): no hay nada nuevo que rompa las reglas. La lista final sigue siendo verdad y está en castellano llano.
- No se nombra Discogs ni iTunes en ningún texto visible ni `aria`.
- Toda la gente de ejemplo lleva «Ejemplo», y las hojas dicen «Datos de ejemplo» o «Gente de ejemplo».
- **No hay ningún enlace a /demo.** Los enlaces van a `/explorar`, `/entrar`, `/instalar`, `/enlaces`, `/coleccion`, al correo y a las anclas de la propia página.

MEJORA:

- **Portadas**. Sigue pendiente de Álvaro. Si los discos son suyos, se puede poner «De la estantería de Álvaro». Mientras tanto, «Algunas portadas de la colección de ejemplo» está bien.

DICE: Álvaro, la landing ya no promete nada que la app no haga y habla de «colecciones» en todas partes: por mi parte, aprobada.
