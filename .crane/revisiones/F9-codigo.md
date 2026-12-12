# F9 · Revisión de código (Weaver), segunda pasada

Contra HEAD 437c438, con todos los cambios sin commit de F9, después de que frontend aplicara los bloqueos de la primera pasada.

Comprobaciones:
- `npx tsc --noEmit`: limpio.
- eslint sobre `Landing.tsx`, `components/landing/*` y `tailwind.config.ts`: 0 errores.
- `npx tsx --test lib/*.test.ts`: 48/48.
- `NEXT_DIST_DIR=.next-rv-codigo npm run build`: OK. Después se revirtieron `next-env.d.ts` y `tsconfig.json` y se borró `.next-rv-codigo`.
- `next start` sobre ese build, `curl /`: el texto de M1 a M7 sale en el HTML del servidor. El titular del cierre lleva espacios duros.
- Sin cambios en `data/vinilos.json`, `public/covers/`, `next.config`, `package.json` ni el lockfile. `.claude/launch.json` es un archivo sin seguimiento anterior a F9.
- El hero no se ha tocado. `Reveal` cambia solo para que lo que ya está en pantalla al montarse (el scroll restaurado al volver atrás) aparezca sin transición.
- Fotos: 9 WebP, unos 805 KB en total, la más pesada de 178 KB (05). Sin `priority` y con `sizes` en todas. `CREDITOS.md` está actualizado con las nuevas medidas y el tratamiento horneado.

Lo que bloqueaba, resuelto:
- `Screens.tsx`: `TrayCard`, `GotItToast`, `PersonRow` y `RackRow` se dibujan una sola vez. Las usan los tres `Screen*` y los `Fragment*`, que solo añaden `Glass` y su bucle. Ya no queda markup copiado.
- Colores: el acento va por token (`bg-accent`, `text-accent`, `shadow-scan` → `--glow-accent` desde `--accent-rgb`). La píldora va por `--surface-pill` y `--shadow-pill`. Se aprovecha para quitar también el `#f83a23` de `Device.tsx` (TabBar).

Mejoras aplicadas: `useParallax` lee todo antes de escribir. El móvil del escenario va en dos `Screen` alternados por CSS, así que no salta al hidratar. Los `sizes` ya no usan svh. Las medidas de los paneles pasan a tokens `--land-*`. El pie usa `md:`.

```
VEREDICTO: APROBADO
BLOQUEA (archivo:línea, qué falla y cómo debería quedar):
- (nada)
MEJORA:
- components/landing/PillarChapter.tsx:67 — `rounded-[46px]` es un radio suelto. Debería salir del mismo valor que usa `Device` para su marco (exportarlo o pasarlo a token), o los dos acabarán separándose.
- components/landing/PillarChapter.tsx:68-73 — dos `Screen` por capítulo: el SSR lleva el mock dos veces (más DOM y texto duplicado para quien lea el HTML). Se acepta a cambio de que no salte al hidratar. Si pesa, se puede pintar uno y escalarlo con una variable CSS por breakpoint.
- components/landing/Rail.tsx:115 — con `focusable`, la región sigue con `tabIndex=0` también donde ya es rejilla y no hay scroll (md/lg): es una parada de tabulador vacía. Mejor quitar el `tabIndex` desde el breakpoint `from`.
- components/landing/useParallax.ts:50-52 — `factor` (reduced-motion y puntero) se lee una sola vez. Si cambia en caliente, se queda el valor viejo. Es menor.
- components/landing/CoverMarquee.tsx:58 — `rounded-[3px]` de las portadas: pasarlo a token como el resto (se repite en 37 sitios del repo; eso es para otra tarea).
- `npm audit --omit=dev`: `cross-spawn` crítica, ya estaba antes de F9 y solo afecta a Windows. Hay que hacer `npm audit fix` en otra tarea.

DICE: Arreglado: una sola pieza por fragmento y el rojo por token. Compila, pasa los tests y sale entera del servidor. Aprobado.
```
