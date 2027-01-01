"use client";

import { LISTENING } from "@/lib/listening";
import { useCallback, useEffect, useRef, useState } from "react";
import Button, { Spinner } from "@/components/ui/Button";
import RetryImg from "@/components/ui/RetryImg";
import Sheet from "@/components/ui/Sheet";
import { useEnter, useIsVisitor } from "@/hooks/useSession";
import { canUseMicrophone, haptic, openMicrophone } from "@/lib/platform";
import { CLIP_SECONDS, RecogniseError, recognise, recogniseAvailable, type Song } from "@/lib/recognise";
import { cleanName, mainArtist, songQuery } from "@/lib/song-query";
import Tooltip from "@/components/ui/Tooltip";

/**
 * Buscar un disco por cómo suena: la mitad que comparten el móvil y el
 * escritorio. `useSongSearch` lleva el micro, `SongSheet` lo enseña mientras
 * escucha y `HeardSong` dice, encima de los resultados, qué canción era.
 */

/** antes de tocar, y con todas las letras mientras escucha */
export const LISTEN_HINT = "Se envían unos segundos; no se guardan en Rackr";
const LISTEN_NOTE = 
  "Se envían unos segundos a un servicio externo para reconocer la canción. No se guardan en Rackr.";

type Problem = "unheard" | "blocked" | "no-mic" | "offline" | "session" | "limit" | "off" | "failed";
type State = "idle" | "opening" | "listening" | "asking" | Problem;

/** más que esto no es escuchar, es que algo se ha quedado colgado */
const TOO_LONG = 40_000;

/**
 * `query` es lo que hay en el campo; `onQuery` lo cambia por el disco que ha
 * sonado, y `searchNow` lo busca sin esperar, aunque sea corto («U2»).
 */
export function useSongSearch(
  active: boolean,
  query: string,
  onQuery: (q: string) => void,
  searchNow: () => void,
) {
  /** la canción reconocida y lo que se ha buscado por ella */
  const [heard, setHeard] = useState<{ song: Song; q: string } | null>(null);
  // en cuanto se escribe otra cosa, los resultados ya no son de la canción
  if (heard && heard.q !== query) setHeard(null);
  const [available, setAvailable] = useState(false);
  const [state, setState] = useState<State>("idle");
  /** lo que dice quien ha fallado: si el límite es de hoy o de este mes solo lo sabe él */
  const [said, setSaid] = useState<string | null>(null);
  const [sound, setSound] = useState<AnalyserNode | null>(null);
  const visitor = useIsVisitor();
  /** suelta lo que haya abierto ahora mismo */
  const release = useRef<(() => void) | null>(null);
  const ask = useRef(onQuery);
  const now = useRef(searchNow);
  useEffect(() => {
    ask.current = onQuery;
    now.current = searchNow;
  });
  const show = useCallback((song: Song, q: string) => {
    setHeard({ song, q });
    ask.current(q);
  }, []);
  // con la frase ya en el campo
  useEffect(() => {
    if (heard) now.current();
  }, [heard]);

  useEffect(() => {
    // al abrir el buscador, no en cada página que lo lleva dentro
    if (!LISTENING || !active || !canUseMicrophone()) return;
    let gone = false;
    void recogniseAvailable().then((yes) => !gone && setAvailable(yes));
    return () => {
      gone = true;
    };
  }, [active]);

  const letGo = useCallback(() => {
    release.current?.();
    release.current = null;
    setSound(null);
  }, []);
  const stop = useCallback(() => {
    letGo();
    setState("idle");
  }, [letGo]);

  /** siempre desde un toque: Safari no abre ni el micro ni el sonido sin él */
  const start = useCallback(async () => {
    letGo();
    if (visitor) return setState("session");
    if (!navigator.onLine) return setState("offline");
    setSaid(null);
    setState("opening");

    const abort = new AbortController();
    let ctx: AudioContext;
    try {
      ctx = new AudioContext();
    } catch {
      return setState("failed");
    }
    let stream: MediaStream | null = null;
    const deaf = () => {
      stream?.getTracks().forEach((t) => t.stop());
      if (ctx.state !== "closed") void ctx.close().catch(() => {});
    };
    release.current = () => {
      abort.abort();
      deaf();
    };
    const over = () => abort.signal.aborted;
    const end = (next: State) => {
      if (over()) return;
      letGo();
      setState(next);
    };

    void ctx.resume().catch(() => {});
    try {
      stream = await openMicrophone();
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      return end(name === "NotAllowedError" ? "blocked" : name === "NotFoundError" ? "no-mic" : "failed");
    }
    // cerraron, o se fueron a otra app, mientras el sistema preguntaba
    if (over()) return stream.getTracks().forEach((t) => t.stop());
    if (document.hidden) return end("idle");

    // desenchufado, o una llamada que se queda con el micro
    stream.getTracks().forEach((t) => t.addEventListener("ended", () => end("failed")));
    const late = setTimeout(() => end("failed"), TOO_LONG);
    // lo que hacía falta oír ya está: se suelta el micro sin esperar respuesta
    const enough = setTimeout(() => {
      if (over()) return;
      deaf();
      setSound(null);
      setState("asking");
    }, CLIP_SECONDS * 1000 + 500);
    try {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.7;
      ctx.createMediaStreamSource(stream).connect(analyser);
      setSound(analyser);
      setState("listening");
      const song = await recognise(stream, { signal: abort.signal });
      if (over()) return;
      end(song ? "idle" : "unheard");
      if (song) {
        haptic("success");
        show(song, songQuery(song));
      }
    } catch (e) {
      if (over()) return;
      const why = reasonOf(e);
      if (e instanceof RecogniseError && (why === "limit" || why === "failed")) setSaid(e.message);
      end(why);
    } finally {
      clearTimeout(late);
      clearTimeout(enough);
    }
  }, [letGo, show, visitor]);

  // al cerrar el buscador, al irse a otra pantalla o a otra app: micro suelto
  useEffect(() => {
    if (!active) return;
    const away = () => {
      if (document.hidden && release.current) stop();
    };
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
      stop();
    };
  }, [active, stop]);

  const artist = heard && mainArtist(heard.song.artist);
  return {
    // hace falta cuenta
    available: available && !visitor,
    state,
    said,
    sound,
    start,
    stop,
    heard: heard?.song ?? null,
    /** si el álbum no sale, queda preguntar por quien canta */
    widen: heard && artist && query !== artist ? { artist, search: () => show(heard.song, artist) } : null,
  };
}

function reasonOf(e: unknown): Problem {
  if (!navigator.onLine) return "offline";
  return e instanceof RecogniseError ? e.reason : "failed";
}

const PROBLEMS: Record<Problem, { title: string; body: string; again: boolean }> = {
  unheard: {
    title: "No la hemos reconocido",
    body: "Acércate a la música y prueba otra vez, mejor cuando suene la voz.",
    again: true,
  },
  blocked: {
    title: "El micro está bloqueado",
    body: "Dale permiso a Rackr en los ajustes del navegador y prueba otra vez.",
    again: true,
  },
  "no-mic": { title: "No encontramos ningún micro", body: "Conecta uno y prueba otra vez.", again: true },
  offline: { title: "Sin conexión", body: "Para reconocer la canción hace falta internet.", again: true },
  session: { title: "Entra para buscar por sonido", body: "Para esto necesitas una cuenta.", again: false },
  limit: {
    title: "Por ahora no puedes escuchar más",
    body: "Puedes buscar por el nombre.",
    again: false,
  },
  off: { title: "Ahora no está disponible", body: "Puedes buscar por el nombre.", again: false },
  failed: { title: "Algo ha fallado", body: "Prueba otra vez.", again: true },
};

export function SongSheet({ search, buscar }: { search: ReturnType<typeof useSongSearch>; buscar: string }) {
  const { state, said, sound, start, stop } = search;
  const enter = useEnter();
  const openedAt = useRef(0);
  useEffect(() => {
    if (state === "opening") openedAt.current = performance.now();
  }, [state]);
  /** el segundo toque de un doble toque cae ya en el fondo de la hoja: no la cierra */
  const close = () => {
    if (window.event?.type === "click" && performance.now() - openedAt.current < 400) return;
    stop();
  };
  // al cerrarse, la hoja baja con lo que decía, no en blanco
  const [shown, setShown] = useState<State>("opening");
  if (state !== "idle" && state !== shown) setShown(state);
  const problem = shown in PROBLEMS ? PROBLEMS[shown as Problem] : null;
  const title =
    problem?.title ??
    (shown === "opening" ? "Abriendo el micro" : shown === "asking" ? "Buscando la canción" : "Escuchando");

  return (
    <Sheet open={state !== "idle"} onClose={close} label="Buscar por sonido" bare size="auto" width={400}>
      <div className="flex flex-col items-center px-6 pb-6 pt-8 text-center">
        {shown === "asking" ? (
          <div className="flex h-20 items-center text-content-secondary">
            <Spinner size={28} />
          </div>
        ) : (
          !problem && <Bars sound={sound} />
        )}
        <div role="status" className={problem ? "" : "mt-6"}>
          <p className="text-heading font-medium text-paper">{title}</p>
          <p className="mx-auto mt-2 max-w-[34ch] text-sub text-content-muted">{problem ? (said ?? problem.body) : LISTEN_NOTE}</p>
        </div>
        <div className="mt-7 flex w-full flex-col gap-2.5">
          {problem?.again && (
            <Button variant="primary" block onClick={() => void start()}>
              Probar otra vez
            </Button>
          )}
          {shown === "session" && (
            <Button
              variant="primary"
              block
              onClick={() => {
                stop();
                enter("buscar por sonido", { buscar });
              }}
            >
              Entrar
            </Button>
          )}
          <Button variant={problem ? "ghost" : "secondary"} block onClick={stop}>
            {problem ? "Cerrar" : "Cancelar"}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

const BARS = 21;

/**
 * Lo que oye el micro. `SoundMeter` hace algo parecido, pero abre su propio
 * micro, y en iPhone abrirlo dos veces deja mudo al primero: el que reconoce.
 */
function Bars({ sound }: { sound: AnalyserNode | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bars = [...(ref.current?.children ?? [])] as HTMLElement[];
    if (!sound) return;
    const bins = new Uint8Array(sound.frequencyBinCount);
    const perBin = sound.context.sampleRate / sound.fftSize;
    let loudest = 60;
    let frame = 0;
    const draw = () => {
      sound.getByteFrequencyData(bins);
      const levels = bars.map((_, i) => {
        // los graves en el centro y los agudos hacia fuera, de 90 Hz a 6 kHz
        const out = Math.abs(i - (BARS - 1) / 2) / ((BARS - 1) / 2);
        return bins[Math.round((90 * Math.pow(66, out)) / perBin)] * (1 + out * 0.6);
      });
      // un tocadiscos lejos también tiene que mover las barras
      loudest = Math.max(60, loudest * 0.995, ...levels);
      bars.forEach((bar, i) => {
        bar.style.transform = `scaleY(${Math.max(0.07, Math.pow(levels[i] / loudest, 1.6))})`;
      });
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [sound]);

  return (
    <div ref={ref} aria-hidden className="flex h-20 items-center justify-center gap-1.5">
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className="h-full w-1 rounded-full bg-paper" style={{ transform: "scaleY(0.07)" }} />
      ))}
    </div>
  );
}

/** la canción reconocida, encima de los discos donde está; `onAgain`, si no hay otro micro a la vista */
export function HeardSong({ song, onAgain }: { song: Song; onAgain?: () => void }) {
  return (
    <div className="rise-in mt-4 flex items-center gap-3 nest-lg bg-fill-subtle nest-p-2.5 pr-1.5">
      {song.cover && <RetryImg src={song.cover} alt="" className="h-11 w-11 shrink-0 rounded-in object-cover" />}
      <div role="status" className="min-w-0 flex-1">
        <p className="truncate text-body font-medium text-paper">{song.title}</p>
        <p className="truncate text-sub text-content-muted">
          {[song.artist, cleanName(song.album)].filter(Boolean).join(" · ")}
        </p>
      </div>
      {onAgain && (
        <Tooltip label="Escuchar otra canción" side="top">
          <button
            type="button"
            onClick={onAgain}
            aria-label="Escuchar otra canción"
            className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-content-secondary transition-colors hover:text-paper"
          >
            <MicIcon />
          </button>
        </Tooltip>
      )}
    </div>
  );
}

export function MicIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect x="6.4" y="1.6" width="5.2" height="9" rx="2.6" stroke="currentColor" strokeWidth="1.3" />
      <path d="M3.4 8.4a5.6 5.6 0 0 0 11.2 0M9 14v2.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
