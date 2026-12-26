"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import RecordGrid, { RecordTile } from "@/components/record/RecordGrid";
import Button from "@/components/ui/Button";
import FadeImage from "@/components/ui/FadeImage";
import Sheet from "@/components/ui/Sheet";
import { useFullLayer } from "@/hooks/useFullLayer";
import { useStage } from "@/hooks/useStage";
import { cleanArtist } from "@/lib/artist";
import { realCover } from "@/lib/cover";
import { Ear, inOrder, lately, type Progress, type Recognised } from "@/lib/ear";
import { reachOf, type Reach } from "@/lib/ear/side";
import { canFullscreen, canUseMicrophone, keepAwake, setFullscreen } from "@/lib/platform";
import { after, songsOf } from "@/lib/sonando";
import { songKey } from "@/lib/track-sound";
import { SoundMeter } from "@/lib/sound-meter";
import type { Vinyl } from "@/lib/types";
import { PLAIN, VISUALS, type VisualId } from "@/lib/visuals";
import { cornerVeil, inksFrom, inksOf } from "@/lib/visuals/color";
import type { OnStage, Sound, Visual } from "@/lib/visuals/types";

/**
 * «Sonando»: la pantalla que se deja puesta mientras suena un disco.
 *
 * Es para mirarla de lejos, en la tablet o en el portátil, sin tocarla: el
 * sonido de la habitación dibujado a pantalla completa y, cuando se sabe qué
 * canción es, su nombre como el título de un cartel, con los colores de su
 * portada. Se cambia de dibujo tocando en cualquier parte. A los cinco segundos
 * sin tocar nada los mandos se van y queda un salvapantallas.
 *
 * Pasa por estos estados, siempre de uno a otro fundiendo:
 * - **neutro**: no suena nada. El dibujo, quieto.
 * - **escuchando**: suena algo y no se sabe qué. Se mueve, y lo dice bajito.
 * - **reconocida**: el nombre, los colores y la galleta. Cuando ya no es seguro
 *   que siga esa canción, solo el disco, hasta que se reconozca otra.
 * - tras un silencio largo, vuelve al neutro.
 *
 * El nombre lo pone el oído (lib/ear), que compara con los discos de la colección
 * sin sacar el sonido de aquí, o quien elige el disco a mano; nunca sale por
 * defecto el de un disco que no está sonando.
 */

export type SonandoProps = {
  /** por el que se ha abierto: el primero al elegir a mano */
  vinyl: Vinyl;
  vinilos: Vinyl[];
  /** con qué disco se sale, para dejar la estantería en él */
  onClose: (last: Vinyl) => void;
};

/** lo que suena */
type Now = {
  vinyl: Vinyl;
  /** su puesto en la lista de canciones */
  at: number;
  by: "ear" | "hand";
  /** del disco se está seguro; de la canción, ya no */
  vague: boolean;
};

/** segundos sin tocar nada hasta que se despeja */
const REST = 5000;
const BANDS = 112;
const CHOICE = "rackr:sonando:visual";
/** segundos callado antes de darlo por parado: una pausa de la canción no cuenta */
const QUIET = 5;
/** y para olvidar lo que sonaba; si hay que dar la vuelta al disco, se espera más */
const LONG = 45;
/** entre dos canciones de un disco hay al menos esto */
const PAUSE = 1.2;
const LONG_FLIP = 240;
const Icon = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
    <path d={d} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const round =
  "pressable hit flex h-10 w-10 items-center justify-center rounded-full bg-ink/40 text-paper/85 backdrop-blur-md transition-colors hover:bg-ink/60 hover:text-paper";

/** hay bandas sonoras con títulos de un párrafo */
const shorten = (t: string) => (t.length > 110 ? `${t.slice(0, 108).trimEnd()}…` : t);

/**
 * El título junto al hueco de la portada: apaisado, en la columna de su
 * izquierda; de pie, en lo que queda por encima (globals.css). Una palabra
 * larga no se parte: se hace todo más pequeño.
 */
const titleRoom = (lead: string) => {
  const word = Math.max(7, ...lead.split(/\s+/).map((w) => w.length));
  return { "--word": word, "--long": lead.length > 60 ? 0.55 : lead.length > 30 ? 0.72 : 1 } as CSSProperties;
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** ¿es la última cara del disco? */
const lastSide = ({ vinyl, at }: Now) => {
  const songs = songsOf(vinyl);
  return songs.at(-1)?.side === songs[at]?.side;
};

export default function Sonando({ vinyl: first, vinilos, onClose }: SonandoProps) {
  const [now, setNow] = useState<Now | null>(null);
  /** elegido a mano y callado un buen rato: el título se va, y vuelve con la música */
  const [asleep, setAsleep] = useState(false);
  const [mic, setMic] = useState<"opening" | "on" | "off">("opening");
  const [playing, setPlaying] = useState(false);
  /** cuántos discos se sabe ya cómo suenan */
  const [study, setStudy] = useState<Progress>({ done: 0, all: 0, ready: false, sparing: false });
  const [flip, setFlip] = useState<"flip" | "end" | null>(null);
  const [time, setTime] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [resting, setResting] = useState(false);
  const [wide, setWide] = useState(false);

  const shown = asleep ? null : now;
  const vinyl = shown?.vinyl ?? null;
  const cover = vinyl && realCover(vinyl);
  const songs = useMemo(() => (now ? songsOf(now.vinyl) : []), [now]);
  const at = now?.at ?? 0;
  const song = shown ? songs[at] : undefined;

  useFullLayer(true);
  useEffect(() => (mic === "on" ? keepAwake() : undefined), [mic]);

  /* ------------------------------------------------------- el micro */
  const meterRef = useRef<SoundMeter | null>(null);
  const meter = () => (meterRef.current ??= new SoundMeter());
  const listen = useCallback(async () => {
    setProblem(null);
    if (!canUseMicrophone()) {
      setMic("off");
      return setProblem("Este navegador no deja usar el micro aquí.");
    }
    setMic("opening");
    const mine = meter();
    try {
      await mine.listen(() => {
        mine.stop();
        setMic("off");
        setProblem("Se ha desconectado el micro.");
      });
      if (mine.open) setMic("on");
    } catch (e) {
      mine.stop();
      setMic("off");
      setProblem(
        (e as DOMException)?.name === "NotFoundError"
          ? "No encontramos ningún micro en este dispositivo."
          : ["NotAllowedError", "SecurityError"].includes((e as DOMException)?.name)
            ? "El micro está bloqueado. Dale permiso en los ajustes del navegador."
            : "No se ha podido abrir el micro. Puede que lo esté usando otra aplicación.",
      );
    }
  }, []);
  // el toque que abre esta pantalla ya es pedirlo
  useEffect(() => {
    void listen();
    return () => {
      meterRef.current?.stop();
      void setFullscreen(false);
    };
  }, [listen]);

  /* ------------------------------------------------- por dónde vamos */
  const elapsed = useRef(0);
  /** segundos con lo mismo puesto */
  const steady = useRef(0);
  const put = (next: Now | null, from = 0) => {
    elapsed.current = from;
    steady.current = 0;
    setTime(from);
    setFlip(null);
    setAsleep(false);
    setNow(next);
  };
  /** la que viene; si lo dice el oído, es la cara lo que se sabe, no la canción */
  const goTo = (index: number) => {
    if (!now) return;
    heardAt.current = performance.now();
    if (now.by === "ear") reach.current = reachOf(songs, index, 0, (i) => ear.current?.knows(now.vinyl, i) ?? false);
    put({ ...now, at: index, vague: now.by === "ear" });
  };
  /** la primera de la cara siguiente */
  const turned = songs.findIndex((s, i) => i > at && s.side !== songs[at]?.side);
  /** la siguiente; si se acaba la cara, primero hay que darle la vuelta */
  const step = useRef<() => void>(() => {});
  step.current = () => {
    if (flip === "flip") return goTo(turned);
    if (flip === "end") return goTo(0);
    const what = after(songs, at);
    if (what === "next") return goTo(at + 1);
    setFlip(what);
  };

  /* ---------------------------------------------------- qué suena */
  const ear = useRef<Ear | null>(null);
  /** hasta dónde llega lo que se sabe desde la última vez que se reconoció */
  const reach = useRef<Reach | null>(null);
  /** cuándo se reconoció algo por última vez: con la pestaña tapada, el bucle no cuenta */
  const heardAt = useRef(0);
  /** el disco que se ha corregido a mano */
  const refused = useRef<string | null>(null);
  const hearing = useRef<(heard: Recognised) => void>(() => {});
  hearing.current = ({ places, at: inClip }) => {
    // el que se acaba de quitar a mano no vuelve mientras siga sonando
    const left = places.filter((p) => p.vinyl.id !== refused.current);
    if (left.length === 0) return;
    // la misma grabación puede estar en varios discos: antes, el que ya está puesto
    let place = left.find((p) => p.vinyl.id === now?.vinyl.id);
    if (!place && now && now.vinyl.artist === left[0].vinyl.artist) {
      const { vinyl, index } = left[0];
      const title = songsOf(vinyl)[index]?.title;
      const mine = title ? songsOf(now.vinyl).findIndex((s) => songKey(s.title) === songKey(title)) : -1;
      if (mine >= 0) place = { vinyl: now.vinyl, index: mine, whole: false };
    }
    const { vinyl, index } = place ?? left.find((p) => p.whole) ?? left[0];
    // puesto a mano, y es verdad: sigue con su reloj
    if (now?.by === "hand" && !flip && now.vinyl.id === vinyl.id && now.at === index) return;
    const songs = songsOf(vinyl);
    const same = now?.by === "ear" && !flip && now.vinyl.id === vinyl.id && now.at === index;
    // se ha oído su final cuando ya se daba por acabada: no vuelve
    if (same && now.vague && inClip > 30) return;
    reach.current = reachOf(songs, index, inClip, (i) => ear.current?.knows(vinyl, i) ?? false);
    heardAt.current = performance.now();
    ear.current?.remember(vinyl);
    const vague = songs.length === 0;
    if (same && now.vague === vague) elapsed.current = 0;
    else put({ vinyl, at: index, by: "ear", vague });
  };
  const opened = useRef({ first, vinilos });
  useEffect(() => {
    const mine = new Ear((heard) => hearing.current(heard), setStudy);
    ear.current = mine;
    return () => {
      ear.current = null;
      mine.close();
    };
  }, []);
  useEffect(() => {
    if (mic !== "on") return;
    let alive = true;
    void meter()
      .tap()
      .then((tap) => {
        if (!tap || !alive || !ear.current) return;
        ear.current.listen(tap.port, tap.rate);
        // sin micro no hay nada que reconocer: no se baja nada
        const { first, vinilos } = opened.current;
        void ear.current.study(inOrder(vinilos, first, lately()));
      });
    return () => {
      alive = false;
    };
  }, [mic]);

  const byHand = (v: Vinyl, index: number) => {
    if (now?.by === "ear" && now.vinyl.id !== v.id) refused.current = now.vinyl.id;
    else if (refused.current === v.id) refused.current = null;
    put({ vinyl: v, at: index, by: "hand", vague: false });
  };
  const skip = (dir: 1 | -1) => {
    const next = at + dir;
    if (shown && next >= 0 && next < songs.length) byHand(shown.vinyl, next);
  };
  const choose = (v: Vinyl) => {
    setPicking(false);
    byHand(v, 0);
  };
  /** segundos callado */
  const silence = useRef(QUIET);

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
  /** veces que el sistema ha retirado la tarjeta gráfica: se vuelve a montar */
  const [lost, setLost] = useState(0);
  /** el que se ve y, mientras se funden, el que se va */
  const drawn = useRef<{ canvas: HTMLCanvasElement; visual: Visual }[]>([]);
  const inks = useRef(inksOf([]));

  const stage = useStage(vinyl, at, VISUALS.some((v) => v.id === look && "stage" in v));
  /** la portada con el hueco en medio */
  const cut = look === "galleta" && lost <= 2;
  const veil = useMemo(() => (cut ? cornerVeil(stage.cover) : 1), [cut, stage.cover]);
  const onStage = useRef<OnStage>(stage);
  useEffect(() => {
    onStage.current = stage;
    for (const l of drawn.current) l.visual.stage?.(stage);
  }, [stage]);
  useEffect(() => {
    // sin nada puesto, los colores de la casa
    if (!cover) return void (inks.current = inksOf([]));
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
      layer = mount(lost > 2 ? PLAIN : VISUALS.find((v) => v.id === look)!.make);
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
    const onLost = () => setLost((n) => n + 1);
    canvas.addEventListener("webglcontextlost", onLost);
    const watch = new ResizeObserver(size);
    watch.observe(stage);
    drawn.current.push(layer);
    visual.stage?.(onStage.current);
    const shown = requestAnimationFrame(() => requestAnimationFrame(() => (canvas.style.opacity = "1")));
    return () => {
      cancelAnimationFrame(shown);
      canvas.removeEventListener("webglcontextlost", onLost);
      watch.disconnect();
      canvas.style.opacity = "0";
      setTimeout(() => {
        drawn.current = drawn.current.filter((l) => l !== layer);
        canvas.remove();
        visual.dispose();
      }, 1000);
    };
  }, [look, lost]);

  /** lo que el bucle necesita leer sin volver a empezar en cada render */
  const live = useRef({ mic, now, flip, asleep, length: 0, put });
  live.current = { mic, now, flip, asleep, length: songs[at]?.length ?? 0, put };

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
    let usual = 0;
    let since = 0;
    let ticked = 0;
    /** el tiempo de los dibujos se para despacio cuando se calla */
    let flow = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const away = now - before > 2000;
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      const { mic, now: on, flip, asleep, length, put } = live.current;
      const known = on?.by === "ear" ? reach.current : null;
      const heard = mic === "on" ? meter().read(raw, dt) : (raw.fill(0), false);
      silence.current = heard ? 0 : silence.current + dt;
      steady.current += dt;
      const playing = mic === "on" && silence.current < QUIET;
      if (playing !== sound.playing) {
        setPlaying((sound.playing = playing));
        if (playing) {
          refused.current = null;
          if (asleep) setAsleep(false);
          // le ha dado la vuelta; o se había acabado, y lo que suena ya es otro
          if (flip === "flip") step.current();
          // o ha levantado la aguja a media cara: puede ser cualquier disco
          else if (flip === "end" || known) put(null);
        }
      }

      // sube de golpe y cae con peso
      for (let i = 0; i < BANDS; i++)
        bars[i] += (raw[i] - bars[i]) * (1 - Math.exp(-dt * (calm ? 1.5 : raw[i] > bars[i] ? 26 : 7)));
      sound.low = mean(0, 0.2);
      sound.mid = mean(0.2, 0.6);
      sound.high = mean(0.6, 1);
      sound.level = mean(0, 1);
      // un golpe es un grave que sobresale de los graves de siempre
      let punch = 0;
      for (let i = 0; i < BANDS * 0.16; i++) punch += raw[i] / (BANDS * 0.16);
      since += dt;
      sound.beat *= Math.exp(-dt * 5);
      if (!calm && punch > usual * 1.22 + 0.06 && since > 0.24) {
        sound.beat = 1;
        since = 0;
      }
      usual += (punch - usual) * (1 - Math.exp(-dt * 1.8));
      sound.dt = dt;
      flow += ((playing && !calm ? 1 : 0) - flow) * (1 - Math.exp(-dt / 1.2));
      sound.time += dt * flow;
      for (const l of drawn.current) l.visual.frame(sound, inks.current);

      // el reloj solo corre si suena; al acabar la cara, espera a que se calle
      if (playing && !flip) elapsed.current += dt;
      if (known && away) elapsed.current = (now - heardAt.current) / 1000;
      if (known && mic !== "on") put(null);
      else if (known && on && !flip) {
        // de lo que ya no es seguro, se calla el nombre; y si no llega la que toca, todo
        const over = elapsed.current > known.likely || (silence.current > PAUSE && elapsed.current > known.sure);
        if (!on.vague && over) setNow({ ...on, vague: true });
        if (elapsed.current > known.lost) put(null);
        else if (!playing && elapsed.current > known.side) setFlip(lastSide(on) ? "end" : "flip");
      } else if (on?.by === "hand" && !flip && length > 0 && elapsed.current >= length)
        if (!playing || after(songsOf(on.vinyl), on.at) === "next") step.current();
      // sin micro no se sabe si hay silencio: se queda lo que se ha elegido
      if (mic !== "on") {
        if (asleep) setAsleep(false);
      } else if (on && !asleep && Math.min(silence.current, steady.current) > (flip === "flip" ? LONG_FLIP : LONG)) {
        // elegido a mano, solo se retira: sigue siendo el disco que hay puesto
        if (on.by === "hand" && !flip) setAsleep(true);
        else put(null);
      }
      ticked += dt;
      if (ticked > 0.25) {
        ticked = 0;
        setTime(elapsed.current);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  /* ------------------------------------------------ mandos y teclado */
  useEffect(() => {
    setResting(false);
    if (picking || problem) return;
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
  }, [picking, problem]);

  useEffect(() => {
    const seen = () => setWide(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", seen);
    return () => document.removeEventListener("fullscreenchange", seen);
  }, []);

  const close = () => onClose(now?.vinyl ?? first);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (picking || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") close();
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
  const side = song?.side.split(" · ").pop()?.replace("Cara", "cara");
  /** el nombre de la canción, solo mientras se sabe */
  const named = shown && !shown.vague ? song : undefined;
  const lead =
    flip === "flip" ? "Dale la vuelta" : flip === "end" ? "Se acabó el disco" : shorten(named?.title ?? vinyl?.title ?? "");
  const label =
    flip === "flip"
      ? `Fin de la ${side || "cara"}`
      : flip === "end"
        ? "Fin de la última cara"
        : mic === "opening"
          ? "Abriendo el micro…"
          : mic === "on" && !playing
            ? "Esperando a que suene"
            : null;
  const learning =
    study.done >= study.all
      ? null
      : study.sparing
        ? "Aprenderá cómo suenan tus discos cuando haya wifi."
        : `Aprendiendo tus discos, ${study.done} de ${study.all}`;
  /** suena algo, no se sabe qué, y se va a saber */
  const wondering = !shown && playing && study.ready;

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
        className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ${cut ? "" : shown ? "" : "opacity-60"}`}
        style={
          cut
            ? // la portada se ve tal cual: solo su esquina, y más cuanto más clara
              { opacity: veil, background: "radial-gradient(farthest-side at 0% 0%, rgb(10 10 10 / 0.62), rgb(10 10 10 / 0.4) 32%, rgb(10 10 10 / 0.14) 62%, transparent)", inset: "0 auto auto 0", width: "max(46vw, 92vmin)", height: "max(52vh, 70vmin)" }
            : {
                background:
                  "radial-gradient(75% 85% at 0% 0%, rgb(10 10 10 / 0.72), rgb(10 10 10 / 0.42) 45%, transparent), linear-gradient(rgb(10 10 10 / 0.3), transparent 40%)",
              }
        }
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 px-[max(var(--gutter),3.4vw)] pt-[max(var(--safe-top),4.6vh)]">
        <p className={`label flex h-10 items-center gap-2.5 text-paper/80 ${flip ? "" : chrome}`}>
          {mic === "on" && !flip && shown && (
            <span className={`h-1.5 w-1.5 rounded-full transition-colors ${playing ? "bg-accent" : "bg-paper/40"}`} />
          )}
          {label ?? (shown && playing ? "Sonando" : null)}
        </p>
        {/* uno encima del otro mientras se funden: nunca queda el hueco vacío */}
        <div aria-live="polite" className={`relative mt-3 ${cut ? "sonando-cut" : ""}`} style={cut ? titleRoom(lead) : undefined}>
          <AnimatePresence initial={false} mode="popLayout">
            {shown ? (
              <motion.div
                key={`${shown.vinyl.id}-${named ? at : ""}-${flip}`}
                initial={{ opacity: 0, y: 12, filter: "blur(10px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 1.2, delay: 0.15, ease: [0.16, 1, 0.3, 1] } }}
                exit={{ opacity: 0, filter: "blur(10px)", transition: { duration: playing ? 0.8 : 2.4, ease: "easeInOut" } }}
              >
                {/* un título largo se hace más pequeño en vez de recortarse: con las
                    líneas tan juntas, el recorte se comía las letras que bajan */}
                <h2
                  className={`text-balance font-medium leading-[0.95] tracking-[-0.045em] ${cut ? "" : lead.length > 48 ? "max-w-[22ch]" : "max-w-[15ch]"}`}
                  style={{
                    fontSize: cut ? `var(--lead)` : `clamp(2.25rem, ${lead.length > 48 ? "3.9vmax" : lead.length > 26 ? "5.4vmax" : "7.6vmax"}, 9rem)`,
                  }}
                >
                  {lead}
                </h2>
                <p className="mt-4 text-[clamp(1.0625rem,1.5vmax,1.75rem)] leading-tight tracking-[-0.015em] text-paper/85">
                  {flip === "flip" ? `Sigue con «${songs[turned]?.title}»` : cleanArtist(shown.vinyl.artist)}
                  {!flip && named && ![named.title, cleanArtist(shown.vinyl.artist)].includes(shown.vinyl.title) && (
                    <span className={`block ${cut ? "text-paper/80" : "text-paper/60"}`}>{shown.vinyl.title}</span>
                  )}
                </p>
              </motion.div>
            ) : (
              wondering && (
                <motion.p
                  key="escuchando"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 1.6, delay: 0.6 } }}
                  exit={{ opacity: 0, transition: { duration: 0.8 } }}
                  className="text-[clamp(1.0625rem,1.5vmax,1.75rem)] leading-tight tracking-[-0.015em] text-paper/70"
                >
                  Escuchando
                </motion.p>
              )
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* los mandos: todo lo que se va al quedarse quieto */}
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 via-ink/45 to-transparent px-[max(var(--gutter),3.4vw)] pb-[max(var(--safe-bottom),3.6vh)] pt-28 ${chrome}`}>
        {(problem || !shown || learning) && (
          <p role={problem ? "alert" : undefined} className="mb-4 max-w-[52ch] text-sub text-paper/75">
            {problem ?? (
              <>
                {!shown && "El sonido no se graba ni sale de este dispositivo. "}
                {learning && <span className="text-paper/55">{learning}</span>}
              </>
            )}
          </p>
        )}
        <div className={`flex flex-wrap items-center justify-between gap-x-8 gap-y-5 ${resting ? "" : "[&_button]:pointer-events-auto"}`}>
          <div className="flex flex-wrap items-center gap-3">
            {problem && (
              <Button variant="primary" onClick={() => void listen()}>
                Volver a intentarlo
              </Button>
            )}
            {shown && cover ? (
              <button
                onClick={() => setPicking(true)}
                aria-label={`Cambiar de disco: ${shown.vinyl.title}`}
                title="Cambiar de disco"
                className="pressable mr-1 h-14 w-14 shrink-0 overflow-hidden"
              >
                <FadeImage src={cover} eager className="h-full w-full" imgClassName="object-cover" />
              </button>
            ) : (
              <Button onClick={() => setPicking(true)}>Elegir el disco</Button>
            )}
            {flip ? (
              <Button variant="primary" onClick={() => step.current()}>
                {flip === "flip" ? "Ya está" : "Otra vez"}
              </Button>
            ) : (
              song && (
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
                  <span className="ml-1 flex items-center gap-4 text-sub text-paper/75">
                    {[song.side, named && song.of > 1 && `${song.nth} de ${song.of}`].filter(Boolean).join(" · ")}
                    {/* por qué minuto va solo se sabe si se ha puesto a mano */}
                    {song.length > 0 && shown?.by === "hand" && (
                      <>
                        <span className="relative h-px w-[min(14vw,160px)] bg-line-strong">
                          <span
                            className="absolute inset-0 origin-left bg-paper transition-transform duration-300 ease-linear"
                            style={{ transform: `scaleX(${Math.min(1, time / song.length)})` }}
                          />
                        </span>
                        <span className="mono">{clock(Math.min(time, song.length))}</span>
                      </>
                    )}
                  </span>
                </>
              )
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
        <button onClick={close} aria-label="Cerrar" title="Cerrar" className={round}>
          <Icon d="m3.5 3.5 9 9M12.5 3.5l-9 9" />
        </button>
      </div>

      <Sheet open={picking} onClose={() => setPicking(false)} title="¿Qué disco has puesto?" width={860}>
        <RecordGrid width="content" className="p-5">
          {[first, ...vinilos.filter((v) => v.id !== first.id)].map((v) => (
            <RecordTile
              key={v.id}
              vinyl={v}
              title={v.title}
              subtitle={cleanArtist(v.artist)}
              active={v.id === vinyl?.id}
              onOpen={() => choose(v)}
            />
          ))}
        </RecordGrid>
      </Sheet>
    </motion.main>
  );
}
