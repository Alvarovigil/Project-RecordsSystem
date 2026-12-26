"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import RecordGrid, { RecordTile } from "@/components/record/RecordGrid";
import Button from "@/components/ui/Button";
import FadeImage from "@/components/ui/FadeImage";
import Sheet from "@/components/ui/Sheet";
import { useFullLayer } from "@/hooks/useFullLayer";
import { cleanArtist } from "@/lib/artist";
import { previewSrc } from "@/lib/audio";
import { coverFor } from "@/lib/cover";
import { canFullscreen, canUseMicrophone, keepAwake, setFullscreen } from "@/lib/platform";
import { after, songsOf } from "@/lib/sonando";
import { SoundMeter } from "@/lib/sound-meter";
import { songKey } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";
import { PLAIN, VISUALS, type VisualId } from "@/lib/visuals";
import { inksFrom, inksOf } from "@/lib/visuals/color";
import type { Sound, Visual } from "@/lib/visuals/types";

/**
 * «Sonando»: la pantalla que se deja puesta mientras suena un disco.
 *
 * Es para mirarla de lejos, en la tablet o en el portátil: el sonido de la
 * habitación dibujado a pantalla completa con los colores de la portada, y el
 * nombre de la canción como el título de un cartel. Se cambia de dibujo
 * tocando en cualquier parte. A los cinco segundos sin tocar nada los mandos
 * se van y queda un salvapantallas.
 *
 * Todavía no reconoce la canción: se elige el disco y se pasa a mano, o sola
 * cuando se sabe lo que dura cada una. Lo que cambie al reconocer es quién
 * llama a `goTo`, no esta pantalla.
 */

export type SonandoProps = {
  vinyl: Vinyl;
  vinilos: Vinyl[];
  /** con qué disco se sale, para dejar la estantería en él */
  onClose: (last: Vinyl) => void;
};

type Source = "off" | "opening" | "mic" | "sample";

/** segundos sin tocar nada hasta que se despeja */
const REST = 5000;
const BANDS = 112;
const CHOICE = "rackr:sonando:visual";
/** segundos callado antes de darlo por parado: una pausa de la canción no cuenta */
const QUIET = 5;

const Icon = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
    <path d={d} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const round =
  "pressable hit flex h-10 w-10 items-center justify-center rounded-full bg-fill text-content-secondary backdrop-blur-md transition-colors hover:bg-fill-strong hover:text-paper";

/** hay bandas sonoras con títulos de un párrafo */
const shorten = (t: string) => (t.length > 110 ? `${t.slice(0, 108).trimEnd()}…` : t);

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function Sonando({ vinyl: first, vinilos, onClose }: SonandoProps) {
  const [vinyl, setVinyl] = useState(first);
  const [at, setAt] = useState(0);
  const [source, setSource] = useState<Source>("off");
  const [heard, setHeard] = useState(false);
  const [flip, setFlip] = useState<"flip" | "end" | null>(null);
  const [time, setTime] = useState({ at: 0, length: 0 });
  const [problem, setProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [resting, setResting] = useState(false);
  const [wide, setWide] = useState(false);

  const cover = coverFor(vinyl);
  const songs = useMemo(() => songsOf(vinyl), [vinyl]);
  const song = songs[at];
  const running = source === "mic" || source === "sample";

  useFullLayer(true);
  useEffect(() => (running ? keepAwake() : undefined), [running]);

  /* ------------------------------------------------------- el sonido */
  const meterRef = useRef<SoundMeter | null>(null);
  const meter = () => (meterRef.current ??= new SoundMeter());
  useEffect(
    () => () => {
      meterRef.current?.stop();
      void setFullscreen(false);
    },
    [],
  );

  const listen = async () => {
    setProblem(null);
    if (!canUseMicrophone()) return setProblem("Este navegador no deja usar el micro aquí.");
    setSource("opening");
    try {
      await meter().listen();
      setSource("mic");
    } catch (e) {
      meter().stop();
      setSource("off");
      setProblem(
        (e as DOMException)?.name === "NotFoundError"
          ? "No encontramos ningún micro en este dispositivo."
          : "El micro está bloqueado. Dale permiso en los ajustes del navegador y vuelve a probar.",
      );
    }
  };

  /** los fragmentos del disco, por canción: se piden una vez */
  const clips = useRef<{ of: string; tracks: Promise<Record<string, string>> } | null>(null);
  const clipFor = useCallback(async (v: Vinyl, title?: string) => {
    if (clips.current?.of !== v.id) {
      const q = new URLSearchParams({ artist: v.artist, album: v.title });
      clips.current = {
        of: v.id,
        tracks: fetch(`/api/preview/album?${q}`)
          .then((r) => r.json())
          .then((d) => d.tracks ?? {})
          .catch(() => ({})),
      };
    }
    const tracks = await clips.current.tracks;
    return title ? tracks[songKey(title)] : v.previewUrl ?? undefined;
  }, []);

  const asked = useRef(0);
  const playClip = async (v: Vinyl, index: number) => {
    const mine = ++asked.current;
    setProblem(null);
    setSource("opening");
    const url = await clipFor(v, songsOf(v)[index]?.title);
    if (mine !== asked.current) return;
    try {
      if (!url) throw new Error("sin fragmento");
      await meter().sample(previewSrc(url), () => step.current(1));
      if (mine === asked.current) setSource("sample");
    } catch {
      if (mine !== asked.current) return;
      meter().stop();
      setSource("off");
      setProblem("No hay fragmento de esta canción. Prueba con otra.");
    }
  };

  const stop = () => {
    asked.current++;
    meter().stop();
    setSource("off");
  };

  /* ------------------------------------------------- por dónde vamos */
  const elapsed = useRef(0);
  const goTo = (index: number, v = vinyl) => {
    elapsed.current = 0;
    setTime({ at: 0, length: 0 });
    setFlip(null);
    setAt(index);
    if (source === "sample" || (source === "opening" && asked.current > 0)) void playClip(v, index);
  };
  /** adelante o atrás; si se acaba la cara, primero hay que darle la vuelta */
  const step = useRef<(dir: 1 | -1) => void>(() => {});
  step.current = (dir) => {
    if (dir < 0) return goTo(Math.max(0, at - 1));
    if (flip === "flip") return goTo(at + 1);
    if (flip === "end") return goTo(0);
    const what = after(songs, at);
    if (what === "next") return goTo(at + 1);
    if (source === "sample") stop();
    setFlip(what);
  };
  /** saltar a mano no pide permiso para cambiar de cara */
  const skip = (dir: 1 | -1) => {
    const next = at + dir;
    if (next >= 0 && next < songs.length) goTo(next);
  };
  const choose = (v: Vinyl) => {
    setPicking(false);
    setVinyl(v);
    goTo(0, v);
  };

  /* -------------------------------------------------------- el dibujo */
  const [look, setLook] = useState<VisualId>(() => {
    try {
      const kept = localStorage.getItem(CHOICE);
      return VISUALS.find((v) => v.id === kept)?.id ?? VISUALS[0].id;
    } catch {
      return VISUALS[0].id;
    }
  });
  const pickLook = (id: VisualId) => {
    setLook(id);
    try {
      localStorage.setItem(CHOICE, id);
    } catch {}
  };
  const nextLook = (dir: 1 | -1 = 1) => {
    const i = VISUALS.findIndex((v) => v.id === look);
    pickLook(VISUALS[(i + dir + VISUALS.length) % VISUALS.length].id);
  };

  const stageRef = useRef<HTMLDivElement>(null);
  /** el que se ve y, mientras se funden, el que se va */
  const drawn = useRef<{ canvas: HTMLCanvasElement; visual: Visual }[]>([]);
  const inks = useRef(inksOf([]));
  useEffect(() => {
    let alive = true;
    void inksFrom(cover).then((found) => {
      if (alive) inks.current = found;
    });
    return () => {
      alive = false;
    };
  }, [cover]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mount = (make: (typeof VISUALS)[number]["make"]) => {
      const canvas = document.createElement("canvas");
      canvas.className = "absolute inset-0 h-full w-full opacity-0 transition-opacity duration-1000 ease-out";
      const visual = make(canvas, calm);
      return { canvas, visual };
    };
    let layer: ReturnType<typeof mount>;
    try {
      layer = mount(VISUALS.find((v) => v.id === look)!.make);
    } catch (e) {
      console.warn("visual", look, e);
      layer = mount(PLAIN);
    }
    const { canvas, visual } = layer;
    stage.append(canvas);
    const size = () => {
      const dpr = Math.min(visual.maxDpr, window.devicePixelRatio || 1);
      canvas.width = Math.round(stage.clientWidth * dpr);
      canvas.height = Math.round(stage.clientHeight * dpr);
      visual.resize(stage.clientWidth, stage.clientHeight, dpr);
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(stage);
    drawn.current.push(layer);
    const shown = requestAnimationFrame(() => requestAnimationFrame(() => (canvas.style.opacity = "1")));
    return () => {
      cancelAnimationFrame(shown);
      watch.disconnect();
      canvas.style.opacity = "0";
      setTimeout(() => {
        drawn.current = drawn.current.filter((l) => l !== layer);
        canvas.remove();
        visual.dispose();
      }, 1000);
    };
  }, [look]);

  /** lo que el bucle necesita leer sin volver a empezar en cada render */
  const live = useRef({ source, flip, length: song?.length ?? 0 });
  live.current = { source, flip, length: song?.length ?? 0 };

  useEffect(() => {
    const raw = new Float32Array(BANDS);
    const bars = new Float32Array(BANDS);
    const sound: Sound = { bars, low: 0, mid: 0, high: 0, level: 0, beat: 0, playing: false, dt: 0, time: 0 };
    const mean = (a: number, b: number) => {
      let sum = 0;
      for (let i = Math.floor(a * BANDS); i < b * BANDS; i++) sum += bars[i];
      return sum / ((b - a) * BANDS);
    };
    let frame = 0;
    let before = performance.now();
    let quiet = QUIET;
    let usual = 0;
    let since = 0;
    let told = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      const { source, flip, length } = live.current;
      const on = source === "mic" || source === "sample";
      const heard = on ? meter().read(raw, dt) : (raw.fill(0), false);
      const silence = quiet;
      quiet = heard ? 0 : quiet + dt;
      const playing = on && quiet < QUIET;
      if (playing !== sound.playing) setHeard((sound.playing = playing));

      // sube de golpe y cae con peso
      for (let i = 0; i < BANDS; i++)
        bars[i] += (raw[i] - bars[i]) * (1 - Math.exp(-dt * (raw[i] > bars[i] ? 26 : 7)));
      sound.low = mean(0, 0.2);
      sound.mid = mean(0.2, 0.6);
      sound.high = mean(0.6, 1);
      sound.level = mean(0, 1);
      // un golpe es un grave que sobresale de los graves de siempre
      let punch = 0;
      for (let i = 0; i < BANDS * 0.16; i++) punch += raw[i] / (BANDS * 0.16);
      since += dt;
      sound.beat *= Math.exp(-dt * 5);
      if (punch > usual * 1.22 + 0.06 && since > 0.24) {
        sound.beat = 1;
        since = 0;
      }
      usual += (punch - usual) * (1 - Math.exp(-dt * 1.8));
      sound.dt = dt;
      sound.time += dt;
      for (const l of drawn.current) l.visual.frame(sound, inks.current);

      // el reloj solo corre si suena; tras darle la vuelta, vuelve a sonar y sigue
      const clip = source === "sample" ? meter().position : null;
      if (playing && !flip && !clip) elapsed.current += dt;
      if (source === "mic") {
        if (flip === "flip" && heard && silence >= QUIET) step.current(1);
        else if (!flip && length > 0 && elapsed.current >= length) step.current(1);
      }
      told += dt;
      if (told > 0.25) {
        told = 0;
        setTime(clip ?? { at: elapsed.current, length });
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  /* ------------------------------------------------ mandos y teclado */
  useEffect(() => {
    setResting(false);
    if (!running || picking) return;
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
  }, [running, picking]);

  useEffect(() => {
    const seen = () => setWide(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", seen);
    return () => document.removeEventListener("fullscreenchange", seen);
  }, []);

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (picking || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") onClose(vinyl);
    else if (e.key === "ArrowRight") skip(1);
    else if (e.key === "ArrowLeft") skip(-1);
    else if (e.key === "ArrowDown") nextLook();
    else if (e.key === "ArrowUp") nextLook(-1);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    // en captura y marcada: la estantería de debajo también escucha el teclado
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const chrome = `transition-opacity duration-700 ease-out ${resting ? "pointer-events-none opacity-0" : "opacity-100"}`;
  const status = flip
    ? null
    : source === "opening"
      ? "Abriendo…"
      : !running
        ? "Listo para escuchar"
        : heard
          ? "Sonando"
          : "Esperando a que suene";
  const lead =
    flip === "flip" ? "Dale la vuelta" : flip === "end" ? "Se acabó el disco" : shorten(song?.title ?? vinyl.title);

  const side = song?.side.split(" · ").pop()?.replace("Cara", "cara");
  const label = flip === "flip" ? `Fin de la ${side || "cara"}` : flip === "end" ? "Fin de la última cara" : status;

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className={`fixed inset-0 z-50 select-none overflow-hidden bg-ink text-paper ${resting ? "cursor-none" : ""}`}
    >
      <h1 className="sr-only">Sonando</h1>
      <div ref={stageRef} aria-hidden onClick={() => nextLook()} className="absolute inset-0 bg-ink" />
      {/* el título se lee sobre cualquier dibujo */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-3/5 bg-gradient-to-b from-ink/60 via-ink/25 to-transparent"
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 px-[max(var(--gutter),3.4vw)] pt-[max(var(--safe-top),4.6vh)]">
        <p
          aria-live="polite"
          className={`label flex h-10 items-center gap-2.5 text-paper/80 ${flip ? "" : chrome}`}
        >
          {running && !flip && (
            <span className={`h-1.5 w-1.5 rounded-full transition-colors ${heard ? "bg-accent" : "bg-paper/40"}`} />
          )}
          {label}
        </p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${vinyl.id}-${at}-${flip}`}
            initial={{ opacity: 0, y: 14, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10, filter: "blur(8px)" }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            /* un título largo se hace más pequeño en vez de recortarse: con las
               líneas tan juntas, el recorte se comía las letras que bajan */
            className={lead.length > 48 ? "max-w-[22ch]" : "max-w-[15ch]"}
            style={{
              fontSize: `clamp(2.25rem, ${lead.length > 48 ? "3.9vmax" : lead.length > 26 ? "5.4vmax" : "7.6vmax"}, 9rem)`,
            }}
          >
            <h2 className="mt-3 text-balance font-medium leading-[0.95] tracking-[-0.045em]">
              {lead}
            </h2>
          </motion.div>
        </AnimatePresence>
        <p className="mt-4 text-[clamp(1.0625rem,1.5vmax,1.75rem)] leading-tight tracking-[-0.015em] text-paper/85">
          {flip === "flip" ? `Sigue con «${songs[at + 1].title}»` : cleanArtist(vinyl.artist)}
          {!flip && song && <span className="block text-paper/60">{vinyl.title}</span>}
        </p>
      </div>

      {/* los mandos: todo lo que se va al quedarse quieto */}
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 via-ink/45 to-transparent px-[max(var(--gutter),3.4vw)] pb-[max(var(--safe-bottom),3.6vh)] pt-28 ${chrome}`}>
        {(problem || !running) && !flip && (
          <p role={problem ? "alert" : undefined} className="mb-4 max-w-[52ch] text-sub text-paper/75">
            {problem ?? "El micro solo mueve el dibujo. El sonido no se graba ni sale de aquí."}
          </p>
        )}
        <div className={`flex flex-wrap items-center justify-between gap-x-8 gap-y-5 ${resting ? "" : "[&_button]:pointer-events-auto"}`}>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setPicking(true)}
              aria-label={`Cambiar de disco: ${vinyl.title}`}
              title="Cambiar de disco"
              className="pressable mr-1 h-14 w-14 shrink-0 overflow-hidden"
            >
              <FadeImage src={cover} eager className="h-full w-full" imgClassName="object-cover" />
            </button>
            {flip ? (
              <Button variant="primary" onClick={() => step.current(1)}>
                {flip === "flip" ? "Ya está" : "Otra vez"}
              </Button>
            ) : running ? (
              <>
                {songs.length > 1 && (
                  <>
                    <button onClick={() => skip(-1)} disabled={at === 0} aria-label="Canción anterior" className={`${round} disabled:opacity-30`}>
                      <Icon d="M12 3 5 8l7 5zM3.5 3v10" />
                    </button>
                    <button onClick={() => skip(1)} disabled={at >= songs.length - 1} aria-label="Canción siguiente" className={`${round} disabled:opacity-30`}>
                      <Icon d="m4 3 7 5-7 5zM12.5 3v10" />
                    </button>
                  </>
                )}
                <button onClick={stop} aria-label={source === "mic" ? "Dejar de escuchar" : "Parar"} className={round}>
                  <Icon d="M4 4h8v8H4z" />
                </button>
                {song && (
                  <span className="ml-1 flex items-center gap-4 text-sub text-paper/75">
                    {[song.side, `${song.nth} de ${song.of}`].filter(Boolean).join(" · ")}
                    {time.length > 0 && (
                      <>
                        <span className="relative h-px w-[min(14vw,160px)] bg-line-strong">
                          <span
                            className="absolute inset-0 origin-left bg-paper transition-transform duration-300 ease-linear"
                            style={{ transform: `scaleX(${Math.min(1, time.at / time.length)})` }}
                          />
                        </span>
                        <span className="mono">{clock(Math.min(time.at, time.length))}</span>
                      </>
                    )}
                  </span>
                )}
              </>
            ) : (
              <>
                <Button variant="primary" loading={source === "opening"} onClick={() => void listen()}>
                  Escuchar con el micro
                </Button>
                <Button disabled={source === "opening"} onClick={() => void playClip(vinyl, at)}>
                  Probar con un fragmento
                </Button>
              </>
            )}
          </div>

          <div role="group" aria-label="Visual" className="flex items-center gap-5">
            {VISUALS.map((v) => (
              <button
                key={v.id}
                onClick={() => pickLook(v.id)}
                aria-pressed={v.id === look}
                className={`hit-y text-sub transition-colors ${v.id === look ? "text-paper" : "text-paper/55 hover:text-paper"}`}
              >
                {v.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={`absolute right-[max(var(--gutter),3.4vw)] top-[max(var(--safe-top),4.6vh)] flex gap-2 ${chrome}`}>
        {canFullscreen() && (
          <button
            onClick={() => void setFullscreen(!wide)}
            aria-label={wide ? "Salir de pantalla completa" : "Pantalla completa"}
            title={wide ? "Salir de pantalla completa" : "Pantalla completa"}
            className={round}
          >
            <Icon d={wide ? "M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" : "M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"} />
          </button>
        )}
        <button onClick={() => onClose(vinyl)} aria-label="Cerrar" title="Cerrar" className={round}>
          <Icon d="m3.5 3.5 9 9M12.5 3.5l-9 9" />
        </button>
      </div>

      <Sheet open={picking} onClose={() => setPicking(false)} title="¿Qué disco has puesto?" width={860}>
        <RecordGrid width="content" className="p-5">
          {vinilos.map((v) => (
            <RecordTile
              key={v.id}
              vinyl={v}
              title={v.title}
              subtitle={cleanArtist(v.artist)}
              active={v.id === vinyl.id}
              onOpen={() => choose(v)}
            />
          ))}
        </RecordGrid>
      </Sheet>
    </motion.main>
  );
}
