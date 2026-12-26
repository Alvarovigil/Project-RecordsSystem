"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FromEar, ToEar } from "@/lib/ear/ear.worker";
import { findOwned } from "@/lib/find-owned";
import { awaitMicrophone } from "@/lib/mic-wait";
import { canUseMicrophone, microphonePermission } from "@/lib/platform";
import { ask, CLIP_RATE, RecogniseError, whereToAsk, type Song } from "@/lib/recognise";
import type { Playing } from "@/lib/sonando";
import { Follow, type Phase } from "@/lib/sonando-follow";
import { isStranger, strangerOf } from "@/lib/sonando-stranger";
import { SoundMeter } from "@/lib/sound-meter";
import type { Vinyl } from "@/lib/types";

const TICK = 250;
const seconds = () => performance.now() / 1000;

export type Hearing = {
  phase: Phase;
  /** lo que suena, y si se duda de que siga siendo eso */
  now: Playing | null;
  dim: boolean;
  /** con un nombre puesto, se está volviendo a mirar */
  checking: boolean;
  /** la última reconocida, aunque ya no suene */
  last: Playing | null;
  mic: "opening" | "on" | "off";
  /** por qué no hay micro, en palabras */
  problem: string | null;
  /** el permiso ya está dado: si aún se está abriendo, no se espera a nadie */
  allowed: boolean;
  /** se puede preguntar qué canción es; null, aún no se sabe */
  outside: boolean | null;
  /** «Analizar canción», y si se está en ello */
  analyse: () => void;
  busy: boolean;
  listen: () => void;
  /** el sonido de ahora mismo en barras, y si es música */
  read: (bars: Float32Array, dt: number) => boolean;
  /** la onda del micro, suene lo que suene */
  trace: (out: Float32Array<ArrayBuffer>) => void;
};

/** en un disco tuyo si está, y mejor en el que ya sonaba; si no, en uno de fuera */
function placeOf(song: Song, before: Playing | null, vinilos: Vinyl[]): Playing {
  const owned = (before && !isStranger(before.vinyl) && findOwned(song, [before.vinyl])) || findOwned(song, vinilos);
  return owned ? { vinyl: owned.vinyl, at: owned.index } : { vinyl: strangerOf(song), at: 0 };
}

/**
 * El micro abierto y lo que se sabe de lo que suena, sin que nadie toque nada.
 *
 * Un hilo aparte dice si hay música (lib/ear); lib/sonando-follow, cuándo
 * preguntar; y quien reconoce, qué canción es (lib/recognise). `onLate`: qué era
 * lo de antes, cuando la respuesta llega y ya suena otra cosa.
 */
export function useHearing(vinilos: Vinyl[], onLate: (song: Playing, when: number) => void): Hearing {
  const [mic, setMic] = useState<Hearing["mic"]>("opening");
  const [problem, setProblem] = useState<string | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [outside, setOutside] = useState<boolean | null>(null);
  const [now, setNow] = useState<Playing | null>(null);
  const [last, setLast] = useState<Playing | null>(null);
  const [state, setState] = useState<Pick<Hearing, "phase" | "dim" | "checking" | "busy">>({ phase: "quiet", dim: false, checking: false, busy: false });
  const [meter] = useState(() => new SoundMeter());
  const [follow] = useState(() => new Follow());
  const music = useRef(false);
  const latest = useRef({ vinilos, onLate });
  useEffect(() => {
    latest.current = { vinilos, onLate };
  });

  const waiting = useRef<() => void>(() => {});
  const listen = useCallback(async () => {
    waiting.current();
    setProblem(null);
    const off = (why: string) => {
      meter.stop();
      setMic("off");
      setProblem(why);
    };
    if (!canUseMicrophone()) return off("Este navegador no deja usar el micro aquí.");
    setMic("opening");
    // si acaba contestando, se sigue como si nada
    const settled = (waiting.current = awaitMicrophone(microphonePermission(), {
      granted: () => setAllowed(true),
      stuck: () => setProblem("El micro no responde. Cierra el navegador del todo y vuelve a abrirlo."),
    }));
    try {
      await meter.listen(() => off("Se ha desconectado el micro."));
      settled();
      if (!meter.open) return;
      setProblem(null);
      setMic("on");
    } catch (e) {
      settled();
      // lo han vuelto a intentar: manda el último
      if (waiting.current !== settled) return;
      const name = (e as DOMException)?.name;
      off(
        name === "NotFoundError"
          ? "No encontramos ningún micro en este dispositivo."
          : name === "NotAllowedError" || name === "SecurityError"
            ? "El micro está bloqueado. Dale permiso a Rackr en los ajustes y prueba otra vez."
            : "No se ha podido abrir el micro. Puede que lo esté usando otra aplicación.",
      );
    }
  }, [meter]);
  // el toque que abre esta pantalla ya es pedirlo
  useEffect(() => {
    void listen();
    return () => {
      waiting.current();
      meter.stop();
    };
  }, [listen, meter]);

  const canAsk = useRef(false);
  const lookOutside = useCallback(async () => {
    const { sonando, clip } = await whereToAsk();
    follow.clip = clip;
    canAsk.current = sonando;
    setOutside(sonando);
  }, [follow]);

  useEffect(() => {
    if (mic !== "on") return;
    void lookOutside();
    let alive = true;
    let talk: boolean | null = null;
    let playing: Playing | null = null;
    let recorded: (sound: Float32Array) => void = () => {};
    const worker = new Worker(new URL("../lib/ear/ear.worker.ts", import.meta.url));
    const tell = (message: ToEar, move: Transferable[] = []) => worker.postMessage(message, move);
    const leave = new AbortController();

    const find = async () => {
      const when = Date.now();
      let song: Song | null = null;
      try {
        const sound = new Promise<Float32Array>((done) => (recorded = done));
        tell({ kind: "clip", secs: follow.clip, rate: CLIP_RATE });
        song = await ask(await sound, leave.signal, "sonando");
      } catch (e) {
        // sin cuenta o sin cupo: no se pregunta más hasta que pulsen
        if (alive && e instanceof RecogniseError && e.reason !== "failed") {
          canAsk.current = false;
          setOutside(false);
        }
      }
      if (!alive) return;
      const place = song && placeOf(song, playing, latest.current.vinilos);
      const reply = song && place && {
        key: `${place.vinyl.id}/${song.title}`,
        at: song.at,
        length: song.length,
        follows: place.vinyl.id === playing?.vinyl.id,
      };
      const same = reply?.key === follow.song;
      if (!follow.answer(reply, seconds())) {
        if (place) latest.current.onLate(place, when);
      } else if (place && !same) {
        playing = place;
        setNow(place);
        setLast(place);
      }
      show();
    };
    const show = () => {
      const { phase, dim, checking, busy } = follow;
      setState((s) => (s.phase === phase && s.dim === dim && s.checking === checking && s.busy === busy ? s : { phase, dim, checking, busy }));
      if (!follow.song) setNow(null);
    };
    const tick = () => {
      // con la pantalla tapada, o sin a quién preguntar, no se pregunta
      const sure = document.hidden || !canAsk.current ? null : talk;
      if (follow.hear(seconds(), music.current, sure)) void find();
      show();
    };

    worker.onmessage = ({ data }: MessageEvent<FromEar>) => {
      if (data.kind === "clip") return recorded(data.sound);
      music.current = data.music;
      talk = data.talk;
      tick();
    };
    void meter.tap().then((tap) => {
      if (!alive) return;
      if (tap) return tell({ kind: "mic", port: tap.port, rate: tap.rate }, [tap.port]);
      setMic("off");
      setProblem("Este navegador no deja oír lo que suena.");
    });
    const clock = setInterval(tick, TICK);
    return () => {
      alive = false;
      clearInterval(clock);
      leave.abort();
      worker.terminate();
      music.current = false;
      follow.reset();
      show();
    };
  }, [follow, lookOutside, meter, mic]);

  const analyse = useCallback(() => {
    void (canAsk.current ? null : lookOutside());
    follow.press(seconds());
    setState((s) => ({ ...s, busy: follow.busy }));
  }, [follow, lookOutside]);

  const read = useCallback(
    (bars: Float32Array, dt: number) => {
      meter.read(bars, dt);
      // el ruido de la aguja y el de la sala no se dibujan
      if (!music.current) bars.fill(0);
      return music.current;
    },
    [meter],
  );
  const trace = useCallback((out: Float32Array<ArrayBuffer>) => meter.trace(out), [meter]);

  return { ...state, now, last, mic, problem, allowed, outside, analyse, listen: () => void listen(), read, trace };
}
