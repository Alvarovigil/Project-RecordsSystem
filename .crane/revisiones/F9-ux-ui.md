# F9 · Landing de «El club» hacia abajo · Revisión UX/UI (Hummingbird)

Base: cambios sin commit (F9), contra `docs/equipo/F9-direccion-de-arte.md`. **Segunda pasada**, después de que frontend aplicara los bloqueos de tablet y las mejoras.

**Cómo se ha probado:**
- Dev propio en :3373 (`.next-rv-ux`, sin sesión).
- Cada módulo a la llegada y a mitad, a cinco tamaños: 375×812 táctil, 768×1024 y 834×1194 táctiles, 1024×768 y 1440×900.
- Tab por los carruseles a 768.
- Auditoría de letra y de scroll lateral en los cinco tamaños.
- Capturas en `scratchpad/shots/ux2/`. Las de la primera pasada siguen en `shots/ux/`.

```
VEREDICTO: APROBADO
BLOQUEA (módulo, tamaño, captura, qué falla, cómo debería quedar):
- (nada)
  Resueltos los tres de la primera pasada:
  - M3 a 768 y 834 (768-m3-a, 834-m3-a): ahora es un carrusel de tarjetas de 340 px. La tercera asoma, el contador está al 70 % y nada se corta.
  - M4 a 768 y 834 (768-m4a-a/b, 834-m4a-a, 834-m4b-b): va apilado. La palabra entra entera, el escenario mide 620 y las tres Card van en fila. El sticky de dos columnas empieza en lg (1024-m4a-a).
  - M6 a 768 y 834 (768-m6-a, 834-m6-a): carrusel 4/5 con las frases enteras.
MEJORA:
- M3 a 1024 (iPad en horizontal), z1024m3.png. Las tarjetas miden unos 299 px y el fragmento, con scale-110, unos 290: llega justo al borde. En Comparte, el avatar «BS» y «mercadillo» quedan cortados por el canto de la tarjeta, y The Vandalist roza el lado izquierdo. En la primera pasada di 1024 por bueno y no lo vi. No bloquea, porque se entiende, pero se nota. Arreglo: que el scale-110 empiece en xl (1280) y que en lg el fragmento lleve `max-w-[calc(100%-40px)]`.
- Píldora de música (375, 834): el fondo sigue casi transparente y el texto se lee a través al pasar por debajo («respondido ▶ en dos»). Ponerle ink/85 con blur.
- «Sobre el proyecto», fijo abajo a la izquierda (768 a 1440), se sigue montando sobre los textos y, al final, sobre «Rackr Club» del pie (834-m7-a). Ya pasaba antes de F9. Lo arregla una franja degradada debajo, o esconderlo cuando el pie está a la vista.
- Los carruseles de puntos de M4 son `role=region` con `tabIndex=0` también desde md, donde ya son una fila que no se desplaza. Son paradas de Tab que no hacen nada. Que solo sean enfocables cuando de verdad hay scroll (por debajo de md).
- Foco en la primera tarjeta del carrusel (768): entra medio por debajo del borde (y=877, 453 de alto en 1024). Con `scroll-margin-block` o `block: "center"` se vería entera.
- Las etiquetas mono siguen a 12 px (al 60 %). Para gente mayor, 13 px sería mejor. El contraste pasa AA, así que no bloquea.
- M6 a 768: la tercera tarjeta asoma solo unos 24 px. Con tarjetas de unos 300 px en la tablet asomaría más y se vería antes que hay otra.
- M1 a 375: la marca fija y el logo de 58 px siguen a la vez en pantalla.
```

Comprobado y bien en esta pasada:
- Sin scroll lateral a 375, 768, 834, 1024 ni 1440.
- Fragmentos sin puntos suspensivos («Luci Arroyo · 17 discos»). «Deshacer» ya va apagado y no parece un botón.
- Contador «1 / 3» en text-sub al 70 %. «Ver cómo →» en text-body.
- Teclado: Tab recorre las tres tarjetas y el carrusel se desplaza solo hasta la que tiene el foco; el contador pasa a «3 / 3». El anillo de foco se ve. El «levantar» sale también con `:focus-visible`.
- M7 en el móvil: el CTA y la línea de «Gratis…» quedan por encima de la píldora.
- 1440: los siete módulos limpios, igual que en la primera pasada.

DICE: Aprobada. La tablet ya tiene su propia forma y no se corta nada. Quedan detalles: la píldora transparente y los fragmentos justos a 1024.
