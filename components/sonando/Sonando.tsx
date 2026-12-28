"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import RecordPanel, { besidePanel, PANEL as PANEL_WIDTH } from "@/components/record/RecordPanel";
import Drawing from "@/components/sonando/Drawing";
import History from "@/components/sonando/History";
import Wave from "@/components/sonando/Wave";
import SongPanel, { type HeardSong } from "@/components/sonando/SongPanel";
import Button from "@/components/ui/Button";
import FadeImage from "@/components/ui/FadeImage";
import Sheet from "@/components/ui/Sheet";
import { useDevice } from "@/hooks/useDevice";
import { useFullLayer } from "@/hooks/useFullLayer";
import { useHearing } from "@/hooks/useHearing";
import { usePlayed } from "@/hooks/usePlayed";
import { useSession } from "@/hooks/useSession";
import { useStage } from "@/hooks/useStage";
import { artistSlug, cleanArtist } from "@/lib/artist";
import { realCover } from "@/lib/cover";
import { canFullscreen, keepAwake, setFullscreen } from "@/lib/platform";
import { songsOf, type Playing } from "@/lib/sonando";
import { dayAndHour, type Played } from "@/lib/sonando-history";
import { isStranger, placeIn } from "@/lib/sonando-stranger";
import type { Vinyl } from "@/lib/types";
import { VISUALS, type VisualId } from "@/lib/visuals";
import { cornerVeil } from "@/lib/visuals/color";
import Tooltip from "@/components/ui/Tooltip";

/**
 * «Sonando»: la pantalla que se deja puesta mientras suena música.
 *
 * Es para mirarla de lejos, sin tocarla: el sonido de la habitación dibujado a
 * pantalla completa y, cuando se sabe qué canción es, su nombre. Todo lo decide
 * lo que oye el micro (hooks/useHearing); aquí no se elige ni se corrige nada.
 *
 * Es una sola pantalla que cambia, siempre fundiendo:
 * - **«Escuchando»**: no suena música. El dibujo casi quieto.
 * - **«Analizando»**: suena, y se está averiguando qué es.
 * - **reconocida**: portada y nombre, que van del centro a su esquina.
 *
 * Abajo a la izquierda, siempre, la onda del micro: así se ve que oye.
 *
 * Tocar en cualquier parte libre pasa al dibujo siguiente; tocar el nombre abre
 * «Más información», en media pantalla o en una hoja, y el reloj de arriba, lo
 * que ha ido sonando, en el mismo sitio. A los cinco segundos sin
 * tocar nada los mandos se van y queda un salvapantallas.
 */

export type SonandoProps = {
  /** desde el que se ha abierto: a él se vuelve si no ha sonado otro */
  vinyl: Vinyl;
  vinilos: Vinyl[];
  /** con qué disco se sale, para dejar la estantería en él */
  onClose: (last: Vinyl) => void;
  /** a la ficha de un disco o de un artista: se vuelve aquí con «atrás» */
  onLeave: () => void;
};

/** milisegundos sin tocar nada hasta que se despeja */
const REST = 5000;
/** lo que tiene que verse una canción para que pase al historial */
const COUNTS = 4000;
const CHOICE = "rackr:sonando:visual";
/** «Más información» se quedó abierta */
const PANEL = "rackr:sonando:panel";
const OUT = [0.16, 1, 0.3, 1] as const;

const kept = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const keep = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

const Icon = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
    <path d={d} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const round =
  "pressable hit flex h-10 w-10 items-center justify-center rounded-full bg-ink/40 text-paper/85 backdrop-blur-md transition-colors hover:bg-ink/60 hover:text-paper";

/** hay bandas sonoras con títulos de un párrafo */
const shorten = (t: string) => (t.length > 110 ? `${t.slice(0, 108).trimEnd()}…` : t);

/** una palabra larga no se parte: se hace todo más pequeño (globals.css) */
const titleRoom = (lead: string) => {
  const word = Math.max(7, ...lead.split(/\s+/).map((w) => w.length));
  return { "--word": word, "--long": lead.length > 60 ? 0.55 : lead.length > 30 ? 0.72 : 1 } as CSSProperties;
};

/** el panel cabe al lado del dibujo; si no, va en la hoja de siempre */
const ROOMY = "(min-width: 960px) and (min-aspect-ratio: 1/1)";
const useRoomy = () =>
  useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(ROOMY);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(ROOMY).matches,
    () => true,
  );

function describe({ vinyl, at }: Playing): HeardSong {
  const song = songsOf(vinyl)[at];
  const place = song && song.of > 1 ? `${song.nth} de ${song.of}` : "";
  return {
    title: song?.title ?? "",
    artist: cleanArtist(vinyl.artist),
    album: vinyl.title,
    cover: realCover(vinyl),
    year: vinyl.year || undefined,
    side: [song?.side, place].filter(Boolean).join(", "),
    record: isStranger(vinyl) ? undefined : { id: vinyl.id, discogsId: vinyl.discogsId },
  };
}

function playedOf({ vinyl, at }: Playing, when: number): Played {
  const title = songsOf(vinyl)[at]?.title ?? "";
  // sin portada propia se pinta una; esa no hace falta guardarla
  return { at: when, title, artist: cleanArtist(vinyl.artist), album: vinyl.title, cover: vinyl.cover || null, record: isStranger(vinyl) ? null : vinyl.id };
}

export default function Sonando({ vinyl: first, vinilos, onClose, onLeave }: SonandoProps) {
  const { user, loading } = useSession();
  const who = loading ? null : (user?.id ?? "local");
  const played = usePlayed(who);
  const { add } = played;
  const late = useCallback((song: Playing, when: number) => add(playedOf(song, when)), [add]);
  const { phase, now, dim, checking, last, mic, problem, allowed, outside, analyse, busy, listen, read, trace } = useHearing(vinilos, late);
  const { hover } = useDevice();
  const still = useReducedMotion();
  const roomy = useRoomy();

  useFullLayer(true);
  useEffect(() => (mic === "on" ? keepAwake() : undefined), [mic]);
  useEffect(() => () => void setFullscreen(false), []);

  /* -------------------------------------------------------- el dibujo */
  const [look, setLook] = useState<VisualId>(() => VISUALS.find((v) => v.id === kept(CHOICE))?.id ?? VISUALS[0].id);
  /** se ha cambiado alguna vez: ya no hace falta explicarlo */
  const [learnt, setLearnt] = useState(() => kept(CHOICE) !== null);
  /** el nombre del que acaba de entrar, un momento */
  const [naming, setNaming] = useState(false);
  const [plain, setPlain] = useState(false);
  const name = VISUALS.find((v) => v.id === look)!.name;
  const nextLook = (dir: 1 | -1 = 1) => {
    const i = VISUALS.findIndex((v) => v.id === look);
    const { id } = VISUALS[(i + dir + VISUALS.length) % VISUALS.length];
    setLook(id);
    setLearnt(true);
    setNaming(true);
    keep(CHOICE, id);
  };
  useEffect(() => {
    if (!naming) return;
    const t = setTimeout(() => setNaming(false), 1800);
    return () => clearTimeout(t);
  }, [naming, look]);

  const vinyl = now?.vinyl ?? null;
  const stage = useStage(vinyl, now?.at ?? 0, VISUALS.some((v) => v.id === look && "stage" in v));
  /** la portada con el hueco en medio */
  const cut = look === "galleta" && !plain;

  /* ------------------------------------- más información e historial */
  /** `song`, la de ahora; `history`, la lista; o una de ella */
  const [open, setOpen] = useState<"song" | "history" | Played | null>(() => (roomy && kept(PANEL) === "1" ? "song" : null));
  const told = now ?? last;
  const split = open !== null && (open !== "song" || told !== null) && roomy;
  // en una hoja taparía el dibujo nada más entrar: ahí no se recuerda
  useEffect(() => {
    if (roomy && (open === null || open === "song")) keep(PANEL, open ? "1" : "0");
  }, [open, roomy]);
  const veil = useMemo(() => (cut ? cornerVeil(stage.cover, split ? besidePanel() : 1) : 1), [cut, stage.cover, split]);
  const ownedBy = (artist: string) => vinilos.filter((v) => artistSlug(v.artist) === artistSlug(artist)).length;
  const recordOf = ({ record }: Played) => (record ? vinilos.find((v) => v.id === record) : undefined);
  /** lo que se guardó y, si el disco sigue en la colección, todo lo que se sabe de él */
  const recall = (p: Played): HeardSong => {
    const v = recordOf(p);
    const at = v ? placeIn(v, p.title) : -1;
    return v ? { ...describe({ vinyl: v, at }), title: p.title } : { title: p.title, artist: p.artist, album: p.album, cover: p.cover };
  };
  const shown = open === "song" && !told ? null : open;
  const label = shown === "history" ? "Historial" : "Más información";
  const info = shown && (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={shown === "history" ? shown : shown === "song" ? `${told!.vinyl.id}-${describe(told!).title}` : shown.at}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      >
        {shown === "history" ? (
          <History
            sessions={played.sessions}
            start={played.start}
            coverOf={(p) => p.cover ?? (recordOf(p) ? realCover(recordOf(p)!) : null)}
            onPick={setOpen}
            onClear={played.clear}
          />
        ) : shown === "song" ? (
          <SongPanel
            song={describe(told!)}
            when={now ? "Suena ahora" : "Lo último que ha sonado"}
            unsure={dim || !now}
            owned={ownedBy(told!.vinyl.artist)}
            onLeave={onLeave}
          />
        ) : (
          <>
            <button
              type="button"
              onClick={() => setOpen("history")}
              className="pressable hit mb-6 inline-flex items-center gap-2 text-sub text-content-secondary transition-colors hover:text-paper"
            >
              <Icon d="M9.5 3.5 5 8l4.5 4.5" />
              Historial
            </button>
            <SongPanel song={recall(shown)} when={dayAndHour(shown.at, Date.now())} owned={ownedBy(shown.artist)} onLeave={onLeave} />
          </>
        )}
      </motion.div>
    </AnimatePresence>
  );
  // cuenta lo que se queda, no lo que pasa por delante al buscar
  const counts = dim ? null : now;
  useEffect(() => {
    if (!counts) return;
    const when = Date.now();
    const t = setTimeout(() => add(playedOf(counts, when)), COUNTS);
    return () => clearTimeout(t);
  }, [counts, add]);

  /* ------------------------------------------------ mandos y teclado */
  const [resting, setResting] = useState(false);
  const [wide, setWide] = useState(false);
  // al lado del dibujo puede quedarse horas; en la hoja, se está usando
  const awake = Boolean(problem) || (shown !== null && !split);
  useEffect(() => {
    setResting(false);
    if (awake) return;
    let t = setTimeout(() => setResting(true), REST);
    const wake = () => {
      setResting(false);
      clearTimeout(t);
      t = setTimeout(() => setResting(true), REST);
    };
    const on = ["pointermove", "pointerdown", "keydown"] as const;
    on.forEach((e) => window.addEventListener(e, wake));
    return () => {
      clearTimeout(t);
      on.forEach((e) => window.removeEventListener(e, wake));
    };
  }, [awake]);
  useEffect(() => {
    const seen = () => setWide(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", seen);
    return () => document.removeEventListener("fullscreenchange", seen);
  }, []);

  const close = () => onClose(told && !isStranger(told.vinyl) ? told.vinyl : first);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      // la hoja tiene su propio teclado
      if ((open && !roomy) || e.metaKey || e.ctrlKey || e.altKey) return;
      const at = e.target instanceof Element ? e.target : null;
      if (e.key === "Escape") {
        if (open === null || (open === "song" && !told)) close();
        // de una canción del historial se vuelve a la lista
        else setOpen(typeof open === "string" ? null : "history");
      } else if (at?.closest("aside")) return;
      else if (e.key === "ArrowRight" || e.key === "ArrowDown") nextLook();
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") nextLook(-1);
      else if (e.key === " " && !at?.closest("button, a")) nextLook();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
  });
  useEffect(() => {
    // en captura: la estantería de debajo también escucha el teclado
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  /* ----------------------------------------------------- lo que se lee */
  const song = now ? songsOf(now.vinyl)[now.at] : undefined;
  const lead = shorten(song?.title ?? now?.vinyl.title ?? "");
  const artist = now ? cleanArtist(now.vinyl.artist) : "";
  /** el navegador pregunta por el micro: si tarda, es que espera a alguien */
  const asked = useLate(mic === "opening", 900);
  /** suena, y no se va a saber qué es */
  const missing =
    phase === "known" || phase === "quiet"
      ? null
      : outside === false && !busy
        ? user
          ? "Ahora mismo no podemos reconocer canciones"
          : "Para reconocer canciones, entra en tu cuenta"
        : phase === "lost"
          ? "No encontramos esta canción. Seguimos escuchando"
          : null;
  const phrase = problem
    ? null
    : mic === "opening" && !allowed
      ? asked
        ? "Permite el micro para escuchar"
        : null
      : phase !== "known"
        ? missing ?? (phase === "asking" ? "Analizando" : "Escuchando")
        : null;
  const chrome = `transition-opacity duration-700 ease-out ${resting ? "pointer-events-none opacity-0" : "opacity-100"}`;
  const onPlain = useCallback(() => setPlain(true), []);

  /* del centro a su sitio, y de vuelta; entre dos canciones, en el sitio */
  const away = still ? { opacity: 0 } : { opacity: 0, x: "10vw", y: "16vh", scale: 0.94, filter: "blur(8px)" };
  const home = { opacity: 1, x: "0vw", y: "0vh", scale: 1, filter: "blur(0px)" };
  const place = {
    away: (travels: boolean) => (travels ? away : { opacity: 0 }),
    home: { ...home, transition: { duration: 1, delay: 0.15, ease: OUT } },
    gone: (travels: boolean) => ({ ...(travels ? away : { opacity: 0 }), transition: { duration: 0.7, ease: "easeInOut" as const } }),
  };
  const before = useRef(phase);
  const travels = before.current !== "known" || phase !== "known";
  useEffect(() => {
    before.current = phase;
  }, [phase]);

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className={`fixed inset-0 z-50 select-none overflow-hidden bg-ink text-paper ${resting ? "cursor-none" : ""}`}
    >
      <h1 className="sr-only">Sonando</h1>
      <p aria-live="polite" className="sr-only">
        {now ? `Suena ${lead}, de ${artist}` : phrase}
      </p>

      {/* todo lo que no es el panel: se estrecha con él, y todo se mide con esta caja */}
      <div
        className="sonando absolute inset-y-0 left-0 overflow-hidden motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-out"
        style={{ width: split ? `calc(100% - ${PANEL_WIDTH})` : "100%" }}
      >
        <Drawing look={look} stage={stage} cover={vinyl && realCover(vinyl)} read={read} onPlain={onPlain} />
        <button
          type="button"
          onClick={() => nextLook()}
          aria-label={`Dibujo: ${name}. Cambiar al siguiente`}
          className="absolute inset-0 h-full w-full cursor-[inherit] outline-none focus-visible:shadow-[inset_0_0_0_2px_rgb(var(--paper)/0.6)]"
        />

        {/* el nombre se lee sobre cualquier dibujo; de la portada, solo su esquina */}
        <div
          aria-hidden
          className="sonando-veil pointer-events-none absolute transition-opacity duration-1000"
          data-cut={cut || undefined}
          style={{ opacity: now ? veil : 0 }}
        />

        <div className={`sonando-info absolute ${dim ? "is-dim" : ""}`} data-cut={cut || undefined} style={titleRoom(lead)}>
          <AnimatePresence initial={false} custom={travels}>
            {now && (
              <motion.div
                key={now.vinyl.id}
                custom={travels}
                variants={place}
                initial="away"
                animate="home"
                exit="gone"
                className="relative flex items-start [gap:var(--gap)] [grid-area:1/1]"
              >
                <span className="aspect-square shrink-0 overflow-hidden rounded-[3px] bg-paper/10 shadow-lg [width:var(--thumb)]">
                  {realCover(now.vinyl) && (
                    <FadeImage src={realCover(now.vinyl)!} eager className="h-full w-full" imgClassName="object-cover" />
                  )}
                </span>
                <span className="grid min-w-0 flex-1">
                  <AnimatePresence initial={false}>
                    <motion.span
                      key={lead}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1, transition: { duration: 0.9, delay: 0.1 } }}
                      exit={{ opacity: 0, transition: { duration: 0.6 } }}
                      className="block [grid-area:1/1]"
                    >
                      {/* un título largo se hace más pequeño en vez de recortarse */}
                      <span className="block text-balance font-medium leading-[0.98] tracking-[-0.04em] [font-size:var(--lead)] [margin-top:-0.1em]">
                        {lead}
                      </span>
                      <span className="mt-[0.7em] block leading-tight tracking-[-0.015em] text-paper/90 [font-size:var(--small)]">
                        {artist}
                        {song && ![song.title, artist].includes(now.vinyl.title) && (
                          <span className="block text-paper/70">{now.vinyl.title}</span>
                        )}
                      </span>
                    </motion.span>
                  </AnimatePresence>
                  {/* no tapa: está siempre en su sitio, aunque no se vea */}
                  <span className={`mt-3 block text-sub text-paper/70 underline decoration-paper/30 underline-offset-4 [grid-row:2] ${chrome}`}>
                    {split && open === "song" ? "Cerrar" : "Más información"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(open === "song" ? null : "song")}
                  aria-expanded={open === "song"}
                  aria-label={`Más información: ${lead}, de ${artist}`}
                  className="absolute -inset-3 cursor-[inherit] rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-paper/60 hover:cursor-pointer"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* a la espera y escuchando: la misma frase, que no se mueve al empezar la música */}
        <div className="sonando-center pointer-events-none absolute" data-cut={(cut && !problem) || undefined}>
          <div aria-hidden className={`sonando-halo absolute transition-opacity duration-1000 ${phrase || problem ? "" : "opacity-0"}`} />
          <div className="sonando-drift relative grid justify-items-center text-center">
            <AnimatePresence initial={false}>
              {phrase && (
                <motion.p
                  key={phrase}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.6, delay: 0.1 } }}
                  exit={{ opacity: 0, transition: { duration: 0.4 } }}
                  className={`text-balance font-medium leading-tight tracking-[-0.03em] [grid-area:1/1] ${missing ? "[font-size:clamp(1.25rem,2.2cqmax,2.25rem)]" : "[font-size:clamp(1.5rem,3.2cqmax,3.25rem)]"}`}
                >
                  {phrase}
                </motion.p>
              )}
              {problem && (
                <motion.div
                  key="problema"
                  role="alert"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-auto max-w-[34ch] [grid-area:1/1]"
                >
                  <p className="text-balance text-heading text-paper">{problem}</p>
                  <Button variant="primary" className="mt-6" onClick={listen}>
                    Volver a intentarlo
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* siempre: con el nombre puesto, también si se está volviendo a mirar */}
        {mic === "on" && (
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-[max(var(--safe-bottom),3.6cqh)] left-[max(var(--gutter),3.4cqw)] flex h-10 items-center rounded-full bg-ink/40 px-4 text-sub text-paper/85 backdrop-blur-md"
          >
            <Wave trace={trace} bright={phase !== "quiet"} />
            {checking && <span className="ml-3">Analizando</span>}
          </div>
        )}

        {/* cómo se llama el dibujo, un momento; la primera vez, que se puede cambiar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-end px-[max(var(--gutter),3.4cqw)] pb-[max(var(--safe-bottom),3.6cqh)] text-sub text-paper/75 [text-shadow:0_0_1em_rgb(10_10_10/0.8)]">
          <span className={`shrink-0 text-right transition-opacity duration-700 ${naming || (!learnt && !resting) ? "" : "opacity-0"}`}>
            {learnt ? name : hover ? "Haz clic para cambiar el dibujo" : "Toca para cambiar el dibujo"}
          </span>
        </div>

        <div className={`absolute right-[max(var(--gutter),3.4cqw)] top-[max(var(--safe-top),4.6cqh)] flex gap-2 ${chrome}`}>
          {mic === "on" && (
            <Tooltip label="Analizar canción">
              <button onClick={analyse} aria-disabled={busy} aria-label={busy ? "Analizando la canción" : "Analizar canción"} className={round}>
                <span className={busy ? "opacity-60 motion-safe:animate-pulse" : ""}>
                  <Icon d="M2.5 6.6v2.8M5.25 4.6v6.8M8 2.4v11.2M10.75 4.6v6.8M13.5 6.6v2.8" />
                </span>
              </button>
            </Tooltip>
          )}
          <Tooltip label="Historial">
            <button
              onClick={() => setOpen(open === null || open === "song" ? "history" : null)}
              aria-expanded={shown !== null && shown !== "song"}
              aria-label="Historial"
              className={round}
            >
              <Icon d="M8 4.6V8l2.3 1.4M8 2.2a5.8 5.8 0 1 1 0 11.6A5.8 5.8 0 0 1 8 2.2Z" />
            </button>
          </Tooltip>
          {canFullscreen() && (
            <button
              onClick={() => void setFullscreen(!wide)}
              aria-label={wide ? "Salir de pantalla completa" : "Pantalla completa"}
              className={round}
            >
              <Icon d={wide ? "M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" : "M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"} />
            </button>
          )}
          <button onClick={close} aria-label="Cerrar" className={round}>
            <Icon d="m3.5 3.5 9 9M12.5 3.5l-9 9" />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {split && info && (
          <RecordPanel key="info" label={label} onClose={() => setOpen(null)}>
            {info}
          </RecordPanel>
        )}
      </AnimatePresence>
      <Sheet open={!roomy && shown !== null} onClose={() => setOpen(null)} label={label} size={shown === "history" ? "tall" : "auto"}>
        <div className="px-5 pb-8 pt-2">{info}</div>
      </Sheet>
    </motion.main>
  );
}

/** cierto cuando `on` lleva `ms` siéndolo */
function useLate(on: boolean, ms: number) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return setLate(false);
    const t = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return late;
}
