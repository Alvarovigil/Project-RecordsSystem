"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Ear, inOrder, lately, type Progress, type Recognised } from "@/lib/ear";
import { canUseMicrophone } from "@/lib/platform";
import { songsOf } from "@/lib/sonando";
import { Scene, type Playing, type Shown } from "@/lib/sonando-scene";
import { SoundMeter } from "@/lib/sound-meter";
import { songKey } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";

/** sin el oído, lo que tiene que durar un silencio para serlo */
const QUIET = 0.5;
const seconds = () => performance.now() / 1000;

export type Hearing = Shown & {
  /** la última reconocida, aunque ya no se sepa si es la que suena */
  last: Playing | null;
  mic: "opening" | "on" | "off";
  /** por qué no hay micro, en palabras */
  problem: string | null;
  study: Progress;
  listen: () => void;
  /** el sonido de ahora mismo en barras, y si es música */
  read: (bars: Float32Array, dt: number) => boolean;
};

/** la misma grabación puede estar en varios discos: antes, el que ya está puesto */
function placeOf({ places }: Recognised, now: Playing | null): { vinyl: Vinyl; at: number } {
  const here = places.find((p) => p.vinyl.id === now?.vinyl.id);
  if (here) return { vinyl: here.vinyl, at: here.index };
  if (now && now.vinyl.artist === places[0].vinyl.artist) {
    const { vinyl, index } = places[0];
    const title = songsOf(vinyl)[index]?.title;
    const at = title ? songsOf(now.vinyl).findIndex((s) => songKey(s.title) === songKey(title)) : -1;
    if (at >= 0) return { vinyl: now.vinyl, at };
  }
  const { vinyl, index } = places.find((p) => p.whole) ?? places[0];
  return { vinyl, at: index };
}

/**
 * El micro abierto y lo que se sabe de lo que suena, sin que nadie toque nada.
 *
 * `first` solo dice qué disco aprender antes: que se haya entrado desde él no
 * quiere decir que sea el que suena.
 */
export function useHearing(first: Vinyl, vinilos: Vinyl[]): Hearing {
  const [mic, setMic] = useState<Hearing["mic"]>("opening");
  const [problem, setProblem] = useState<string | null>(null);
  const [study, setStudy] = useState<Progress>({ done: 0, all: 0, ready: false, sparing: false });
  const ear = useRef<Ear | null>(null);
  const meterRef = useRef<SoundMeter | null>(null);
  const [newScene] = useState(() => () => new Scene((vinyl, at) => ear.current?.knows(vinyl, at) ?? false));
  const [opening] = useState(newScene);
  const scene = useRef(opening);
  const [shown, setShown] = useState<Shown>(opening.shown);
  const [last, setLast] = useState<Playing | null>(null);
  const music = useRef(false);
  /** quién dice si hay música: el oído; si no puede, el volumen; al abrir, nadie aún */
  const judge = useRef<"ear" | "level" | null>(null);
  const silence = useRef(0);

  const sync = useCallback(() => {
    setShown(scene.current.shown);
    setLast(scene.current.last);
  }, []);
  const sound = useCallback(
    (on: boolean) => {
      music.current = on;
      scene.current.sound(on, seconds());
      sync();
    },
    [sync],
  );

  const listen = useCallback(async () => {
    setProblem(null);
    if (!canUseMicrophone()) {
      setMic("off");
      return setProblem("Este navegador no deja usar el micro aquí.");
    }
    setMic("opening");
    const meter = (meterRef.current ??= new SoundMeter());
    const off = (why: string) => {
      meter.stop();
      judge.current = null;
      music.current = false;
      scene.current = newScene();
      sync();
      setMic("off");
      setProblem(why);
    };
    try {
      await meter.listen(() => off("Se ha desconectado el micro."));
      if (meter.open) setMic("on");
    } catch (e) {
      const name = (e as DOMException)?.name;
      off(
        name === "NotFoundError"
          ? "No encontramos ningún micro en este dispositivo."
          : name === "NotAllowedError" || name === "SecurityError"
            ? "El micro está bloqueado. Dale permiso en los ajustes del navegador."
            : "No se ha podido abrir el micro. Puede que lo esté usando otra aplicación.",
      );
    }
  }, [newScene, sync]);
  // el toque que abre esta pantalla ya es pedirlo
  useEffect(() => {
    void listen();
    return () => meterRef.current?.stop();
  }, [listen]);

  useEffect(() => {
    const mine = new Ear(
      {
        heard: (what) => {
          const place = placeOf(what, scene.current.shown.now);
          scene.current.heard({ ...place, inClip: what.at, left: what.left }, seconds());
          mine.remember(place.vinyl);
          sync();
        },
        music: sound,
        doubt: () => {
          scene.current.doubt(seconds());
          sync();
        },
        lost: () => (judge.current = "level"),
      },
      setStudy,
    );
    ear.current = mine;
    // con la pestaña tapada también corre, aunque más despacio
    const clock = setInterval(() => {
      scene.current.tick(seconds());
      sync();
    }, 200);
    return () => {
      ear.current = null;
      clearInterval(clock);
      mine.close();
    };
  }, [sound, sync]);

  const opened = useRef({ first, vinilos });
  useEffect(() => {
    if (mic !== "on") return;
    let alive = true;
    void meterRef.current?.tap().then((tap) => {
      if (!alive) return;
      judge.current = tap && ear.current ? "ear" : "level";
      if (!tap || !ear.current) return;
      ear.current.listen(tap.port, tap.rate);
      // sin micro no hay nada que reconocer: no se baja nada
      const { first, vinilos } = opened.current;
      void ear.current.study(inOrder(vinilos, first, lately()));
    });
    return () => {
      alive = false;
    };
  }, [mic]);

  const read = useCallback(
    (bars: Float32Array, dt: number) => {
      const loud = meterRef.current?.read(bars, dt) ?? false;
      if (judge.current === "level") {
        silence.current = loud ? 0 : silence.current + dt;
        if (music.current !== silence.current < QUIET) sound(!music.current);
      }
      // el ruido de la aguja y el de la sala no se dibujan
      if (!music.current) bars.fill(0);
      return music.current;
    },
    [sound],
  );

  return { ...shown, last, mic, problem, study, listen: () => void listen(), read };
}
