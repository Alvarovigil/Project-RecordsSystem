# F9 · Copy (Lyrebird), 12 dic 2026 · segunda vuelta

He vuelto a revisar el código (`components/landing/*`, `pillars.ts`) y la pantalla a 375 y 1440. El servidor de prueba en :3375 ya está parado y `.next-rv-copy` borrado.

Comprobado que está aplicado:
- M2: «Sin estrellas. / Nadie puntúa los discos del uno al diez.» Ya no choca con «app de notas».
- M5: «Lo que añade la gente a la que sigues aparece tal cual, por orden de llegada. Nadie decide por ti qué merece verse.» Ahora tiene sujeto. La tarjeta de Comparte conserva su versión corta, y ahí se entiende por el contexto.
- M4: los asides van sin raya. «No el álbum en abstracto: esa prensa.»
- M3: «…con el que te falta y con el que lleva el de al lado.»
- M7: «Tu colección, / entera / y en orden.» Ya no deja viuda (lleva espacios duros en «y en orden»).
- Fragmentos: «Luci Arroyo · 17 discos» e «Inés Camarena · 13 discos» se ven enteros sobre la foto. El único texto cortado que queda está dentro del móvil de Comparte, que es el comportamiento de la app.
- Ni Discogs ni iTunes. Ninguna cifra, nombre ni cita nuevos: los cuatro racks, las cuatro portadas y las personas ya estaban en la demo.

```
VEREDICTO: APROBADO
BLOQUEA (módulo, texto actual y cómo debería quedar):
- (nada)
MEJORA:
- M4 a 1440 · «COLECCIONA» a `land-xl` mide 555 px en una columna de 519 y se sale unos 36 px hacia el medianil. Con la ventana a 1440 no llega a tocar el escenario, pero en ventanas intermedias puede rozarlo. Es para arte y código: bajar un punto el tamaño o dejar que el titular ocupe la columna 6.
- Fuera de F9, para que conste: «Your records. Your people.» de la cabecera sigue en inglés.
```

DICE: Aprobado: los dos bloqueos y las mejoras están dentro y se leen bien. Solo queda que «COLECCIONA» se sale un poco de su columna a 1440.
