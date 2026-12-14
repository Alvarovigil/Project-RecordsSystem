# Rackr como app: web primero, tiendas después

Decidido el 14 dic 2026. Esto es lo que se hace, en qué orden y por qué.

## La decisión

1. **Hoy: la web instalable (PWA).** rackr.club se instala desde el navegador y funciona como una app. Todo el producto se construye y se pule aquí.
2. **Cuando esté estable: la App Store y Google Play con Capacitor.** Capacitor es un envoltorio nativo que abre la web dentro de una app de verdad.
3. **Escritorio nativo (Tauri o Electron): no.** La web en el ordenador ya cumple, y el escritorio es minoritario.

## Cómo será la app de las tiendas

- **Carga rackr.club en remoto**, no una copia empaquetada. Rackr usa el servidor (páginas de servidor, `/api/*`), así que no se puede exportar como archivos sueltos. A cambio, cada versión que se publica en la web llega a la app al momento, sin pasar por revisión.
- **Lo nativo que aporta**, que es también lo que Apple exige para aceptarla (norma 4.2: una app no puede ser solo una web metida en una caja):
  - el escáner con el lector de códigos del sistema;
  - las notificaciones push;
  - el audio con la pantalla bloqueada;
  - la vibración en iPhone;
  - la hoja de compartir del sistema;
  - abrir los enlaces de rackr.club directamente en la app (universal links / app links).
- **Entrar con Google cambia.** Google no deja iniciar sesión dentro de la vista web de una app. En la app se usará el inicio de sesión nativo de Google y la cuenta se le pasará a Supabase con `signInWithIdToken`. Ese cambio se hace en un solo archivo, `lib/auth.ts`.
- **Cuentas de desarrollador:** Apple cuesta 99 $ al año y Google 25 $, en un solo pago.

## Las cinco reglas que lo dejan barato (ya aplicadas)

| Regla | Dónde vive | Qué cambiará el día de la app |
|---|---|---|
| El login en un solo sitio | `lib/auth.ts` (las pantallas solo usan `useSession`) | `startGoogleSignIn` pasa a usar el inicio de sesión nativo |
| Lo del teléfono, detrás de una capa | `lib/platform.ts` | compartir, vibrar, la cámara y el audio de la pantalla de bloqueo pasan a los plugins de Capacitor |
| Todo tiene su dirección | `/disco/[slug]` es nuevo; ya existían las de rack, perfil, artista y lista | es lo que abrirán los enlaces universales |
| Nada depende de cosas que solo tiene el navegador | `isNativeApp()`: nada de «instálala», nada de service worker | — |
| Los enlaces compartidos llevan siempre a rackr.club | `publicUrl()`, nunca `window.location` | — |

**La norma para el código nuevo:** ningún componente llama a `navigator.*` para hablar con el dispositivo. Pasa por `lib/platform.ts`, y si hace falta algo nuevo se añade ahí con su versión web.

## Antes de dar el paso a las tiendas

- Pulir la PWA:
  - aviso de «hay versión nueva»;
  - capturas en el manifest;
  - pensar si `orientation: portrait` y `start_url: "/"` siguen siendo lo correcto.
- Que el producto esté estable en el móvil: la UX del móvil manda.
- Preparar la política de privacidad y la página de soporte, porque las dos tiendas las piden.
