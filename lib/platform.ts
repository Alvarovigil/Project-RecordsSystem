/**
 * Todo lo que Rackr le pide al dispositivo, en un solo sitio.
 *
 * Rackr es una web que se instala (PWA) y algún día irá también en la App
 * Store y en Google Play, envuelta con Capacitor (ver docs/app-nativa.md).
 * Ese día, compartir, vibrar, la cámara, los controles de audio de la
 * pantalla de bloqueo o abrir un enlace fuera no los hará el navegador sino el
 * teléfono. Si cada pantalla llamara a `navigator.share` por su cuenta, ese
 * día habría que ir a buscarlas una por una (eran seis). Así, se cambia este
 * archivo y las pantallas no se enteran.
 *
 * La regla: **ningún componente llama a `navigator.*` para hablar con el
 * dispositivo**. Pasa por aquí. Si hace falta algo nuevo (notificaciones,
 * mantener la pantalla encendida…), se añade aquí, con su versión web.
 *
 * Solo cliente: todo se llama desde eventos o efectos, nunca al renderizar en
 * el servidor.
 */

import { SITE_URL } from "@/lib/site";

/* ------------------------------------------------------------- dónde */

type CapacitorGlobal = { isNativePlatform?: () => boolean; getPlatform?: () => string };

/**
 * ¿Estamos dentro de la app de las tiendas?
 *
 * Capacitor inyecta `window.Capacitor` antes de que cargue la página. Sin
 * dependencia: hoy no hay app nativa y esto devuelve `false` siempre, pero
 * cuando la haya, cada sitio que tenga que comportarse distinto ya pregunta
 * aquí.
 */
export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

/**
 * La dirección pública de algo de Rackr, para compartirla.
 *
 * Nunca `window.location.origin`: dentro de una app nativa el origen puede ser
 * `capacitor://localhost`, y en una vista previa de Vercel es una dirección
 * que caduca. Un enlace compartido tiene que llevar siempre a rackr.club.
 */
export function publicUrl(path = "/"): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/* ---------------------------------------------------------- compartir */

export type ShareResult = "shared" | "copied" | "cancelled" | "failed";

/**
 * La hoja de compartir del sistema, y si no la hay, el portapapeles.
 *
 * Devuelve qué pasó para que la pantalla diga lo justo: «Enlace copiado» solo
 * cuando se ha copiado, y nada cuando la persona canceló (cancelar no es un
 * error). Con `files`, intenta compartir la imagen; si el sistema no acepta
 * archivos, comparte el enlace.
 */
export async function share(data: {
  title: string;
  url: string;
  text?: string;
  files?: File[];
}): Promise<ShareResult> {
  const nav = typeof navigator === "undefined" ? null : navigator;
  if (nav?.share) {
    try {
      if (data.files?.length) {
        const withFiles: ShareData = {
          files: data.files,
          title: data.title,
          text: data.text ?? `${data.title} · ${data.url}`,
        };
        if (nav.canShare?.(withFiles)) {
          await nav.share(withFiles);
          return "shared";
        }
      }
      await nav.share({ title: data.title, text: data.text, url: data.url });
      return "shared";
    } catch (e) {
      // AbortError: la persona cerró la hoja. Cualquier otro fallo, al
      // portapapeles, que al menos deja el enlace en sus manos.
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    }
  }
  return (await copy(data.url)) ? "copied" : "failed";
}

/** ¿Hay hoja de compartir del sistema? (para decidir qué botón enseñar) */
export function canShareNatively(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.share);
}

/** lo que se le espera al portapapeles antes de probar por el otro camino */
const CLIPBOARD_WAIT = 400;

/**
 * Copiar texto. `true` solo si se copió.
 *
 * Hay navegadores que niegan el portapapeles (el que va dentro de otra app, sin
 * permiso o con la página sin foco) y alguno que no contesta. Entonces se copia
 * como antes, que pide menos. La espera es corta porque eso solo vale mientras
 * dura el toque de la persona.
 */
export async function copy(text: string): Promise<boolean> {
  try {
    const asked = navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    );
    const late = new Promise<boolean>((done) => setTimeout(() => done(false), CLIPBOARD_WAIT));
    if (await Promise.race([asked, late])) return true;
  } catch {
    /* sin portapapeles: página sin https, o navegador antiguo */
  }
  return copyBySelecting(text);
}

/**
 * La forma clásica: seleccionar un texto y pedir «copiar».
 *
 * Con un texto y no con un campo, para no mover el foco: ni teclado en el
 * móvil, ni salto de página, ni un botón que se queda marcado al devolvérselo.
 * Va dentro del diálogo abierto, que puede dejar inerte todo lo demás.
 */
function copyBySelecting(text: string): boolean {
  const at = document.activeElement;
  const field = at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement ? at : null;
  const caret = field && ([field.selectionStart, field.selectionEnd] as const);
  const selection = document.getSelection();
  const before = selection ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i)) : [];

  const mark = document.createElement("span");
  mark.textContent = text;
  mark.setAttribute("aria-hidden", "true");
  mark.style.cssText =
    "position:fixed;top:0;left:0;opacity:0;pointer-events:none;white-space:pre;user-select:text;-webkit-user-select:text";

  // lo que se copia se pone aquí: así vale aunque la selección no haya prendido
  let put = false;
  const onCopy = (e: ClipboardEvent) => {
    if (!e.clipboardData) return;
    e.clipboardData.setData("text/plain", text);
    e.preventDefault();
    e.stopImmediatePropagation();
    put = true;
  };

  (at?.closest("dialog,[role=dialog]") ?? document.body).appendChild(mark);
  document.addEventListener("copy", onCopy, true);
  try {
    const range = document.createRange();
    range.selectNodeContents(mark);
    selection?.removeAllRanges();
    selection?.addRange(range);
    return document.execCommand("copy") && put;
  } catch {
    return false;
  } finally {
    document.removeEventListener("copy", onCopy, true);
    selection?.removeAllRanges();
    mark.remove();
    before.forEach((r) => selection?.addRange(r));
    if (field && caret && caret[0] !== null) field.setSelectionRange(caret[0], caret[1]);
  }
}

/* ------------------------------------------------------ guardar archivo */

/**
 * Guardar un archivo en el dispositivo (una exportación, una imagen).
 *
 * En la web, la descarga de siempre. En la app nativa no hay «Descargas»:
 * irá a la hoja del sistema para guardarlo en Archivos o mandarlo.
 */
export function saveFile(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ----------------------------------------------------------- vibrar */

/**
 * Un toque en la mano.
 *
 * En la web solo vibra Android (Safari no tiene `vibrate`); en la app nativa
 * irá por el motor háptico del teléfono, que también llega a iPhone.
 */
export function haptic(kind: "tick" | "success" | "warning" = "tick"): void {
  const pattern = kind === "success" ? [18, 40, 24] : kind === "warning" ? [40, 60, 40] : 24;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* sin vibración no pasa nada */
  }
}

/* ----------------------------------------------------------- cámara */

/** ¿Se puede pedir la cámara en este dispositivo? */
export function canUseCamera(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

/**
 * La cámara trasera, como flujo de vídeo.
 *
 * El escáner pinta este flujo y busca el código de barras encima. En la app
 * nativa podrá cambiarse por el lector del sistema, que es más rápido y
 * enfoca mejor de cerca.
 */
export function openCamera(constraints: MediaStreamConstraints): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia(constraints);
}

/* ---------------------------------------------------------- micrófono */

/** ¿Se puede pedir el micro? (solo en páginas seguras) */
export const canUseMicrophone = canUseCamera;

/**
 * El micro, tal como oye la habitación.
 *
 * Los tres filtros van apagados: están hechos para llamadas, y a una canción
 * la tratan como ruido de fondo que hay que quitar.
 */
export function openMicrophone(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
}

/** Cómo está el permiso del micro; null si el navegador no lo dice. */
export async function microphonePermission(): Promise<PermissionStatus | null> {
  try {
    return await navigator.permissions.query({ name: "microphone" as PermissionName });
  } catch {
    return null;
  }
}

/**
 * ¿Hay que ir con cuidado con los datos? Ahorro de datos puesto, o el móvil sin
 * wifi. Hay navegadores que no lo dicen: en esos, no.
 */
export function sparingData(): boolean {
  if (typeof navigator === "undefined") return false;
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; type?: string } }).connection;
  return Boolean(net?.saveData) || net?.type === "cellular";
}

/* ------------------------------------------------- avisos y globo */

/**
 * El número en el icono de la app. En iPhone y Mac solo sale con los avisos
 * permitidos; en Android el punto lo pone el propio aviso.
 */
export function setIconBadge(n: number): void {
  if (typeof navigator === "undefined" || !("setAppBadge" in navigator)) return;
  void (n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

/** ¿Puede este navegador recibir avisos? En iPhone, solo con la app instalada. */
export function canPush(): boolean {
  return (
    typeof window !== "undefined" &&
    !isNativeApp() &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export const pushPermission = (): NotificationPermission =>
  canPush() ? Notification.permission : "denied";

/** Hay que llamarlo directamente desde un toque, o el iPhone no pregunta. */
export const askPushPermission = () => Notification.requestPermission();

export async function pushSubscription(): Promise<PushSubscription | null> {
  if (!canPush()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Apunta este aparato con la firma de Rackr; si estaba con otra, la cambia. */
export async function subscribePush(key: string): Promise<PushSubscription> {
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, no) => setTimeout(() => no(new Error("sin service worker")), 10_000)),
  ]);
  const old = await reg.pushManager.getSubscription();
  if (old) {
    const theirs = old.options.applicationServerKey;
    if (theirs && base64url(theirs) === key) return old;
    await old.unsubscribe();
  }
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

const base64url = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Quita de la pantalla de avisos del teléfono los que ya se han leído aquí. */
export async function clearShownNotifications(): Promise<void> {
  if (!canPush()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    (await reg?.getNotifications())?.forEach((n) => n.close());
  } catch {
    /* se quedan hasta que se toquen */
  }
}

/** Llega un aviso con la app abierta. Devuelve cómo dejar de escuchar. */
export function onPushArrived(fn: () => void): () => void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => {};
  const heard = (e: MessageEvent) => e.data === "aviso" && fn();
  navigator.serviceWorker.addEventListener("message", heard);
  return () => navigator.serviceWorker.removeEventListener("message", heard);
}

/** el lado corto de un teléfono, como mucho; de ahí para arriba es una tableta */
export const PHONE_MAX = 767;

/* ------------------------------------------------- pantalla encendida */

/**
 * Que la pantalla no se apague sola. Devuelve cómo soltarla.
 *
 * El sistema la suelta por su cuenta al cambiar de pestaña, así que se vuelve
 * a pedir al volver.
 */
export function keepAwake(): () => void {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return () => {};
  let lock: WakeLockSentinel | null = null;
  let done = false;
  const ask = async () => {
    if (done || document.visibilityState !== "visible") return;
    try {
      const got = await navigator.wakeLock.request("screen");
      if (done) void got.release();
      else lock = got;
    } catch {
      /* con poca batería el sistema dice que no */
    }
  };
  void ask();
  document.addEventListener("visibilitychange", ask);
  return () => {
    done = true;
    document.removeEventListener("visibilitychange", ask);
    void lock?.release();
  };
}

/** ¿Deja este navegador ocupar la pantalla entera? (en iPhone, no) */
export const canFullscreen = () => typeof document !== "undefined" && document.fullscreenEnabled;

export async function setFullscreen(on: boolean): Promise<void> {
  try {
    if (on) await document.documentElement.requestFullscreen();
    else if (document.fullscreenElement) await document.exitFullscreen();
  } catch {
    /* sin pantalla completa se ve igual, con la barra del navegador */
  }
}

/* ------------------------------------------- audio: lo que suena ahora */

/**
 * Lo que suena, en la pantalla de bloqueo y en los controles del sistema.
 *
 * Sin esto, una escucha previa sonaba con el móvil bloqueado y la pantalla de
 * bloqueo decía «rackr.club» sin portada ni botón de pausa; en escritorio,
 * las teclas de reproducir del teclado no hacían nada. Es la Media Session
 * API: funciona en la PWA (Android, iPhone, Chrome y Safari de escritorio) y
 * la app nativa la hereda.
 */
export function setNowPlaying(
  track: { title: string; artist: string; artwork?: string | null; album?: string },
  actions: { play?: () => void; pause?: () => void; stop?: () => void } = {},
): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  try {
    ms.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album ?? "",
      artwork: track.artwork
        ? [{ src: absolute(track.artwork), sizes: "512x512", type: "image/jpeg" }]
        : [],
    });
    ms.setActionHandler("play", actions.play ?? null);
    ms.setActionHandler("pause", actions.pause ?? null);
    ms.setActionHandler("stop", actions.stop ?? null);
  } catch {
    /* algún navegador no acepta todas las acciones: lo que sí acepta queda */
  }
}

/** Dice al sistema si está sonando o en pausa (el icono de los controles). */
export function setPlaybackState(state: "playing" | "paused" | "none"): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  navigator.mediaSession.playbackState = state;
  if (state === "none") navigator.mediaSession.metadata = null;
}

const absolute = (src: string) =>
  src.startsWith("http") || src.startsWith("data:")
    ? src
    : typeof window !== "undefined"
      ? new URL(src, window.location.origin).href
      : publicUrl(src);
