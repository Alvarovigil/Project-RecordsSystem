# Base de datos

Todo está escrito y versionado; solo falta un proyecto donde aplicarlo.

## Arrancar el proyecto

1. Crea un proyecto en [supabase.com](https://supabase.com) (región Europa).
2. Copia `.env.example` a `.env.local` y rellena `NEXT_PUBLIC_SUPABASE_URL` y
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API).
   `SUPABASE_SERVICE_ROLE_KEY` solo hace falta para importar discos al catálogo.
3. Aplica las migraciones, en orden:

   ```bash
   npx supabase link --project-ref <ref-del-proyecto>
   npx supabase db push
   ```

   O pégalas a mano en el SQL Editor, de la 0001 a la 0004.

4. Activa Google en Authentication → Providers, con la URL de retorno
   `https://<tu-dominio>/auth/callback` (y `http://localhost:3000/auth/callback`
   para desarrollo).

Mientras no existan esas variables, la app funciona sobre `localStorage`
exactamente igual que hasta ahora: `lib/data/index.ts` elige el backend.

## Qué hay en cada migración

| Fichero | Contenido |
|---|---|
| `0001_init.sql` | Tablas, tipos e índices. Incluye `list_items(release_id)`, el índice que sostiene el descubrimiento. |
| `0002_rules.sql` | Reglas que no pueden vivir en el cliente: alta de usuario (perfil + listas predefinidas), exclusividad de deseos, contadores, protección de listas predefinidas. |
| `0003_rls.sql` | Row Level Security. Todo niega por defecto; una lista privada no se filtra ni con un fallo en la interfaz. |
| `0004_bridge.sql` | El puente: `lists_with_release`, `friends_with_release` y búsqueda de personas. |
| `0005_catalogue_writes.sql` | Quién amplía el catálogo: con sesión puedes añadir un disco nuevo, nadie puede modificarlo después. |
| `0012_list_metrics.sql` | Las dos medidas de una lista: `list_likes`, y los contadores `save_count` / `like_count` en `lists` con los que se ordena la comunidad. |
| `0013_like_notifications.sql` | El aviso «le ha gustado tu lista» y el quinto verbo de `activity_for_me`. Lleva un `commit;` a propósito: un valor nuevo de enum no se puede usar en la misma transacción en la que se añade. |
| `0023_set_my_picks.sql` | «Tus tres» se guardan de una vez: o los nuevos o los de antes. |
| `0024_catalogo_del_servidor.sql` | El catálogo lo escribe solo el servidor. Necesita `SUPABASE_SERVICE_ROLE_KEY` y el código que la acompaña ya publicado. |
| `0025_racks_compartidos.sql` | Quien edita un rack privado lo ve, y su invitación se puede aceptar. |
| `0026_racks_con_enlace.sql` | Un rack «Con enlace» se abre con su dirección y no sale en ninguna lista. Necesita 0025 y el código que la acompaña ya publicado. |
| `0027_bloquear_y_denunciar.sql` | Bloquear corta lo que hay entre dos personas y no deja que vuelva a empezar. Las denuncias se leen en `/admin`. Necesita 0026. |
| `0028_recomendar.sql` | Recomendar un disco o un rack a quien te sigue, con sus topes. Necesita 0027. |
| `0029_traer_tu_coleccion.sql` | Traer tu colección desde un archivo: a trozos, se retoma y se deshace. Necesita 0027 y `SUPABASE_SERVICE_ROLE_KEY`. |
| `0030_nombre_al_nacer.sql` | Con qué nombre de usuario nace una cuenta. No toca las que ya hay. |
| `0031_reconocer.sql` | Cuántas canciones se reconocen, por persona y día y entre todos: es gratis hasta tres horas de sonido al mes. Necesita `SUPABASE_SERVICE_ROLE_KEY`. |
| `0032_reconocer_en_segundos.sql` | Ese tope, en segundos de sonido y no en consultas. Necesita 0031 y va antes de publicar. |
| `0034_avisos_al_movil.sql` | Los avisos en el móvil: qué aparatos los quieren, y la llamada a Rackr cuando entra uno. Necesita `SUPABASE_SERVICE_ROLE_KEY`. |
| `0035_compartir_deseos.sql` | La lista de deseos, con un enlace que se abre sin cuenta y sin dejar de ser privada, y mandársela a quien te sigue. Necesita 0034. |
| `0036_deseos_con_ficha.sql` | Con ese enlace, además, escuchar cada disco, abrir su ficha y guardárselo. Necesita 0035. |
| `0037_coleccion_compartida.sql` | Compartir la colección: varias personas ven una sola, y cada una guarda sus discos en la suya. A un rack ya no se invita a nadie. Necesita 0034. |
| `0038_cuenta_oficial.sql` | Rackr Club no se sigue ni se bloquea: lo suyo llega a todo el mundo y no cuenta como persona. Necesita 0034. |
| `0039_escribenos.sql` | «Escríbenos»: los mensajes que llegan desde la app. Sin ella, el formulario dice que no se ha podido enviar. |

Cada una dice en su cabecera qué hace falta antes y cómo deshacerla.

## Decisiones que conviene no deshacer

- **El catálogo es compartido y solo se escribe desde el servidor.** Si cada
  usuario tuviera su copia de cada disco, la pregunta "¿quién más lo tiene?"
  dejaría de tener respuesta.
- **Mi Colección es derivada** (biblioteca menos deseados) y no se almacena:
  no puede desincronizarse de lo que realmente tienes.
- **Las reglas de negocio están en triggers**, no en el cliente: cualquier
  cliente futuro (app móvil, script de importación) las hereda gratis.

## Panel de administración

Vive en `/admin`, detrás de una contraseña única (`ADMIN_PASSWORD`, mínimo 8
caracteres). La cookie de sesión guarda una firma HMAC, no la contraseña, es
`httpOnly` y caduca a las 8 horas.

Las lecturas del panel usan `SUPABASE_SERVICE_ROLE_KEY` porque tiene que ver
también lo privado para poder moderarlo. Sin esa variable, el panel entra pero
avisa de que no puede leer.

## El QR de /qr

`public/qr-instalar.svg` está generado a mano contra `https://rackr.club/instalar`
con corrección de errores alta. Si esa dirección cambia, hay que regenerarlo:

```bash
python3 -m pip install --user segno
python3 -c "import segno; segno.make('https://rackr.club/instalar', error='h').save('public/qr-instalar.svg', kind='svg', scale=1, border=0, dark='#0a0a0a', light=None, omitsize=True)"
```

Se guarda como fichero en vez de generarse en cada visita porque la URL es fija:
un códec de QR en el servidor sería una dependencia y un cálculo por carga para
producir siempre exactamente la misma imagen.
