# F9 · QA (Woodpecker, 12 dic 2026)

Landing pública `/` desde «El club» hacia abajo (cambios sin commit). Dev server propio en :3372 (`NEXT_DIST_DIR=.next-rv-qa`, `NEXT_PUBLIC_FAKE_SESSION=0`). Playwright con Chromium a 375×812 y 768×1024 (táctil, UA de iPhone) y a 1440×900, cada uno con `reducedMotion` `no-preference` y `reduce`.

## Qué se ha probado y qué ha salido

| Prueba | Resultado |
|---|---|
| Scroll horizontal de la página (`scrollWidth − clientWidth`, medido en cada paso del scroll) | 0 px en los 6 casos |
| Índice del hero (#el-club, #colecciona, #proyecta, #comparte) | Aterrizan bien en los 3 tamaños. El título queda en 196 a 228 px, por debajo de la marca (que acaba en 40 o 50) y de su franja (68 o 78). #el-club empieza en 0 con el titular abajo, sin tapar |
| Tarjetas de «tres cosas» | Las tres llevan a su capítulo (hash correcto y título a la vista) |
| Carruseles (5 a 375) | Con gestos táctiles reales (CDP): contador 1/3 → 2/3 → 3/3 y vuelta a 1/3 correcto, también en el último, que no llega al borde. Teclado: el `ul` toma foco con Tab (Chrome) y avanza con flechas; en «tres cosas» se pasa de tarjeta con Tab |
| Marquee | Pausada fuera de pantalla (`is-paused`), en marcha dentro (se mueve unos 11 a 16 px en 800 ms) y pausada otra vez al pasar. Con reduce: `animation: none`, `overflow-x: auto` y sin copia |
| Fotos | 0 respuestas ≥400 en toda la sesión, ninguna `img` rota y las 9 fotos cargan. Todas con `loading="lazy"` y `placeholder="blur"`. Pesan 688 KB en total |
| CLS en un scroll completo | De 0,0001 a 0,003 (umbral 0,1). Los desplazamientos vienen de la línea del escáner animada y de la píldora, no de las fotos |
| Píldora de música a 375 y 768 | No tapa los titulares ni los botones de M1, M5 y M7 en su posición de reposo ni al final de la página |
| Botón de entrada del cierre | Táctil: «Instalar la app» → `/instalar`. Escritorio: «Entrar con Google» → autorización de Supabase/Google, cortada en la red y sin completar |
| Scroll rápido arriba y abajo ×6, rueda, redimensionar 1440→800→1440 y saltos directos a capítulos | Ningún `reveal` invisible dentro de la vista en ningún caso |
| Volver atrás (/ → /explorar → atrás) | Restaura el scroll. El bloque del cierre tarda 2,5 a 4 s en aparecer (ver MEJORA), pero aparece siempre |
| Consola | Sin `pageerror`. Hay un aviso de hidratación solo a 1440 (ver MEJORA): está en `<html data-no-install>` del layout y no lo causa F9 |
| Regresiones | `/`, `/demo`, `/explorar`, `/entrar` e `/instalar` responden 200. Hero sin cambios (el diff no lo toca y la captura está bien), «Sobre el proyecto» y la píldora de SoundGate siguen en su sitio. Ni «Discogs» ni «iTunes» aparecen en los componentes nuevos ni en CREDITOS.md |

Capturas y JSON en el scratchpad de la sesión (`qa9/`).

---

```
VEREDICTO: APROBADO
BLOQUEA (pasos, qué pasa, qué debería pasar):
- (nada)
MEJORA:
- Lazy en «tres cosas»: al cargar el hero, sin hacer scroll, ya se descargan 01-club (justo bajo el pliegue, es razonable) y las tres fotos desenfocadas de M3 (02, 03 y 04, a unos 3000 px). Llevan loading="lazy", pero entran en el margen de precarga de Chrome. Pesan poco (variante de 256 a 384 px). Si se quiere que el hero no baje ninguna foto, habría que retrasarlas con un IntersectionObserver. No es necesario.
- Volver atrás: tras /explorar → atrás, con el scroll restaurado al final, el bloque del cierre (titular y puerta) sigue a opacidad 0 al menos 2,5 s y aparece antes de 4 s. Reveal solo pasa a visible cuando su IntersectionObserver lo detecta, después de restaurar el scroll. Se podría mostrar ya visible lo que esté en vista al montar.
- Carrusel «tres cosas» con teclado a 375: con Tab desde la tarjeta 1, el foco pasa a la 2, que tiene solo 35 px a la vista (left 340, viewport 375). El rail no se desplaza y el contador sigue en 1/3; con el siguiente Tab salta a la 3. Lo arreglaría un scrollIntoView({inline:"start"}) en el focus de cada tarjeta.
- Carruseles sin nada enfocable («… en detalle» ×3, «Para quién es»): con teclado se recorren porque Chrome hace enfocables los contenedores con scroll. Safari no lo hace. Conviene añadir tabIndex={0} y role="region" (ya tienen aria-label).
- A 375, cuando el panel del cierre (M7) queda con su borde inferior en el borde de la pantalla, la píldora tapa en el centro la línea «Gratis · Sin anuncios · Cancela…» (31 px). Al seguir bajando se libera y al final de la página está limpio. Si se quiere que no pase nunca, el panel pediría un pb-28 como M1 y M5, en lugar de pb-6.
- Fuera de F9: a 1440 aparece el aviso de hidratación «data-no-install» en <html> (RootLayout), que en dev sale como «1 Issue». Lo pone el script de instalación antes de hidratar y conviene llevarlo a otra ronda (suppressHydrationWarning en <html> o ponerlo después de hidratar).
```

DICE: F9 aprobada: sin scroll lateral, CLS 0,003, fotos sin 404 y carruseles y anclas bien. Quedan pulidos: Reveal al volver y foco del carrusel.
