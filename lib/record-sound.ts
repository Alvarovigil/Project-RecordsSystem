import { previewSrc } from "@/lib/audio";
import type { Vinyl } from "@/lib/types";

/**
 * Por dónde puede sonar un disco, para cualquier pantalla.
 *
 * El fragmento guardado se buscó una vez, al guardar el disco, y si aquel día
 * no contestaron se quedó sin él. Así que detrás van las canciones del propio
 * disco, que el servidor busca al pulsar: una dirección y no una consulta
 * previa, para que el sonido arranque con el mismo toque. Esperando a una
 * respuesta, el iPhone ya no lo deja sonar.
 */
export type Source = {
  src: string;
  /** se busca al pulsar: puede contestar que no hay */
  searched: boolean;
};

/** cuántas canciones del disco se prueban antes de rendirse */
const SONGS = 3;

const isSong = (v: Vinyl) => v.id.includes("#");

export function sourcesOf(v: Vinyl): Source[] {
  const own = v.previewUrl ? [{ src: previewSrc(v.previewUrl), searched: false }] : [];
  // quien pulsa una canción quiere esa, y no otra
  if (isSong(v) || !v.artist || !v.title) return own;
  const q = new URLSearchParams({ artist: v.artist, album: v.title, listen: "1" });
  if (v.discogsId) q.set("id", String(v.discogsId));
  return [
    ...own,
    ...Array.from({ length: SONGS }, (_, n) => ({
      src: `/api/preview/album?${q}${n ? `&n=${n}` : ""}`,
      searched: true,
    })),
  ];
}

/** `none`: no tiene nada que escuchar. `later`: ahora mismo no se puede, y otra vez quizá sí */
export type Why = "none" | "later";

/** un <audio> no cuenta por qué ha fallado; el servidor sí */
async function isThere(src: string): Promise<"yes" | Why> {
  try {
    const r = await fetch(src, { method: "HEAD", redirect: "manual" });
    if (r.type === "opaqueredirect" || r.ok) return "yes";
    return r.status === 404 ? "none" : "later";
  } catch {
    return "later";
  }
}

type Audio = Pick<HTMLAudioElement, "src" | "play" | "addEventListener">;

/**
 * Hace sonar la primera que cargue, y se para ahí.
 *
 * Siempre en el mismo <audio>: es el que ha recibido el toque, y con otro
 * nuevo el iPhone no dejaría sonar la segunda. Devuelve cómo soltarlo: lo que
 * llegue después, un error viejo o una respuesta tardía, ya no toca nada.
 */
export function playFirst(
  audio: Audio,
  sources: Source[],
  on: { playing: () => void; blocked: () => void; failed: (why: Why) => void },
  ask: (src: string) => Promise<"yes" | Why> = isThere,
): () => void {
  let live = true;
  let at = -1;
  let sounded = false;
  /** ya se está mirando qué ha pasado con esta */
  let settling = false;

  const fail = (why: Why) => {
    if (!live) return;
    live = false;
    on.failed(why);
  };

  const start = (turn: number, again: boolean) =>
    audio.play().then(
      () => {
        if (!live || turn !== at) return;
        sounded = true;
        on.playing();
      },
      (e: { name?: string } | undefined) => {
        if (!live || turn !== at) return;
        // el navegador pide otro toque: se queda puesta, lista para él
        if (e?.name === "NotAllowedError") return on.blocked();
        // puede rechazarse mientras aún se abre: una vez más, cuando esté lista
        if (again)
          audio.addEventListener("canplay", () => void (live && turn === at && start(turn, false)), { once: true });
      },
    );

  const next = () => {
    if (at + 1 >= sources.length) return fail("later");
    at++;
    settling = false;
    audio.src = sources[at].src;
    void start(at, true);
  };

  audio.addEventListener("error", async () => {
    if (!live || settling) return;
    // se ha cortado a media canción: no se salta a otra
    if (sounded) return fail("later");
    settling = true;
    const { src, searched } = sources[at];
    if (!searched) return next();
    const there = await ask(src);
    if (!live) return;
    if (there === "yes") return next();
    // «no hay» solo si no había nada: si una existe y no carga, es que ahora no
    fail(there === "none" && at === 0 ? "none" : "later");
  });

  next();
  return () => {
    live = false;
  };
}
