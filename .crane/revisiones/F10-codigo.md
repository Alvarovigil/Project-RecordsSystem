VEREDICTO: APROBADO

BLOQUEA:
(nada)

Comprobado:
- `npx tsc --noEmit`: limpio.
- `npx eslint components/Landing.tsx components/landing`: sin errores ni avisos.
- `npx tsx --test lib/*.test.ts`: 48/48.
- No queda ninguna referencia a lo borrado (ClubRoom, WhatItIsNot, ThreeThings, StorePanel, ForWhom, landing/Rail, PillarChapter, pillars, `land-lg`, `land-card`, `land-card-photo`/`-lift`, `scrim-low`, `photo-deep`, `photo-card`, `--photo-blur`, `--land-store-*`, `--land-cell-min`, `--land-frag-*`, `--land-club-min`, ni las 5 fotos). `photos.ts` importa justo las 4 que quedan y las 4 se usan. CREDITOS.md cuadra.
- Las anclas del índice del hero (`el-club`, `colecciona`, `proyecta`, `comparte`) existen.
- Todas las clases y variables CSS del bloque de la landing (desde ~954) tienen uso. `.land-rail` sigue vivo en CoverMarquee.
- Los tokens nuevos (`shadow-device-stage`, `rounded-panel`, `bg-surface-pill`, `border-line-strong`, opacidades 12/72/92) existen en tailwind/globals. `bg-[rgb(var(--ink-rgb)/0.8)]` pasa a ser `bg-ink/85`, y la sombra del Device pasa a ser un token: bien.
- Hidratación: `--device-scale` en CSS en vez de JS, y `reduced`/`atFoot` leídos en efectos. No hay desajustes.
- No aparece «Discogs» ni «iTunes» en la landing.

MEJORA:
1. components/landing/Moments.tsx: la landing está fuera de `app/(app)/layout.tsx`, así que no hereda `<MotionConfig reducedMotion="user">`. Con movimiento reducido, la cascada de ScreenRecord (Screens.tsx:302-306: opacidad e y:14 en 0,5 s) y la salida de Dune en ScreenWishlist (Screens.tsx:408, al pasar `reduced` de false a true tras montar) se siguen animando. Casi siempre ocurre fuera de pantalla, pero lo limpio es envolver `<Moments />` en `<MotionConfig reducedMotion="user">`, o poner `initial={false}` y `duration: 0` cuando `reduced` es true.
2. components/landing/Screens.tsx:528-535: el comentario dice que TrayCard y GotItToast los usan «las pantallas y los fragmentos». Ya no es así: cada uno se usa una sola vez y dentro del propio archivo. Quita el `export` de TrayCard, GotItToast, PersonRow y RackRow (nadie los importa) y actualiza el comentario.
3. components/landing/Screens.tsx:578 y 588: `PersonRow` y `RackRow` se llaman igual que las primitivas reales de `components/community/`. Que sean maquetas estáticas está bien, pero con el mismo nombre se confunden al buscar. Mejor `MockPersonRow`/`MockRackRow`, o sin exportar.
4. components/landing/Screens.tsx:291: el `844` está escrito a mano y es la `H` de Device.tsx. Exporta `H` (o `SCREEN_H`) desde Device y úsalo aquí.
5. components/landing/Device.tsx:208: `export { motion }` no lo importa nadie (ya venía de antes). Bórralo.
6. Comentarios que se han quedado viejos: globals.css, cabecera del bloque de la landing (~952: «from El club down… nine slightly different ones»); tailwind.config.ts:85 («from El club down (F9)»); `.cover-marquee` con «(M2)». No afectan al código, pero confunden.
7. Rendimiento en móvil (para que QA lo mire en un teléfono real): en el momento 03 hay tres `backdrop-blur-xl` (Glass) sobre una foto con parallax. Eso obliga a repintar el desenfoque en cada frame del scroll. Si da tirones en un iPhone medio, cambia el cristal por un fondo opaco (`bg-surface-pill`) o quita el parallax de la foto en `sharp`.
8. Las animaciones `layout` de framer (estantería en ScreenScan, deseos en ScreenWishlist) van dentro de un `scale(var(--device-scale))` de CSS. Framer mide en píxeles de pantalla y aplica en píxeles locales, así que el recorrido sale algo desajustado (por un factor de ~0,8). Si se nota un salto al final del movimiento, ese es el motivo.
9. Fuera de F10, ya venía de antes: `.cover-in` (globals.css ~1242) no tiene uso en ningún componente.
10. Copy y UX, no código: el índice del hero dice «El club / Colecciona / Proyecta / Comparte» y los momentos ahora se titulan de otra manera. «Proyecta» lleva a la lista de deseos. Que lo mire copy.

Los tamaños en px dentro de las pantallas del móvil (text-[13px], pt-[58px]…) son correctos: es la app maquetada a 390×844 y escalada, y ahí los tokens en rem (que cambian por breakpoint) la descuadrarían.

DICE: La landing nueva está bien hecha y no rompe nada. Lo que te apunto son detalles de limpieza: un par de animaciones que aún se mueven con el «reducir movimiento» activado y unos cuantos nombres y comentarios viejos.
