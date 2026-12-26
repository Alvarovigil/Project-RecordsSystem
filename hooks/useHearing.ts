"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Ear, inOrder, lately, type Recognised } from "@/lib/ear";
import { findOwned, sameArtist } from "@/lib/find-owned";
import { awaitMicrophone } from "@/lib/mic-wait";
import { canUseMicrophone, microphonePermission } from "@/lib/platform";
import { recognise, RecogniseError, whereToAsk, type Song } from "@/lib/recognise";
import { songsOf } from "@/lib/sonando";
import { Asking } from "@/lib/sonando-asking";
import { keepRecord, readRecords } from "@/lib/sonando-history";
import { isSure, Scene, type Playing, type Shown } from "@/lib/sonando-scene";
import { isStranger, placeIn, strangerOf, wholeOf, withSong } from "@/lib/sonando-stranger";
import { SoundMeter } from "@/lib/sound-meter";
import { songKey } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";

/** sin el oído, lo que tiene que durar un silencio para serlo */
const QUIET = 0.5;
/** lo que se supone que queda si no se sabe ni por dónde va ni lo que dura, y lo mínimo que se enseña */
const UNKNOWN = 180;
const LEAST = 15;
const seconds = () => performance.now() / 1000;

export type Hearing = Shown & {
  /** la última reconocida, aunque ya no se sepa si es la que suena */
  last: Playing | null;
  mic: "opening" | "on" | "off";
  /** por qué no hay micro, en palabras */
  problem: string | null;
  /** el permiso ya está dado: si aún se está abriendo, no se espera a nadie */
  allowed: boolean;
  /** lo que no se reconoce aquí se pregunta fuera */
  outside: boolean;
  /** suena algo desde hace rato, y no se encuentra qué es */
  missing: boolean;
  /** «Analizar canción», y si se está en ello */
  analyse: () => void;
  busy: boolean;
  listen: () => void;
  /** el sonido de ahora mismo en barras, y si es música */
  read: (bars: Float32Array, dt: number) => boolean;
};

/** la misma grabación puede estar en varios discos: antes el que ya está puesto, y antes uno tuyo */
function placeOf({ places: all }: Recognised, now: Playing | null): { vinyl: Vinyl; at: number } {
  const here = all.find((p) => p.vinyl.id === now?.vinyl.id);
  if (here) return { vinyl: here.vinyl, at: here.index };
  const mine = all.filter((p) => !isStranger(p.vinyl));
  const places = mine.length > 0 ? mine : all;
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
 * Si se puede, lo que suena se pregunta fuera (lib/sonando-asking), y del disco
 * que contestan se aprende todo: las demás salen del oído de este navegador y del
 * orden de la cara, sin volver a preguntar. Si no se puede preguntar, el oído se
 * aprende la colección entera.
 *
 * `first` solo dice qué disco aprender antes: que se haya entrado desde él no
 * quiere decir que sea el que suena. `who`, de quién son los discos de fuera que
 * ya se conocen; null, si aún no se sabe. `onLate`: qué era lo de antes, cuando
 * la respuesta llega y ya suena otra cosa.
 */
export function useHearing(
  first: Vinyl,
  vinilos: Vinyl[],
  who: string | null,
  onLate: (vinyl: Vinyl, at: number, when: number) => void,
): Hearing {
  const [mic, setMic] = useState<Hearing["mic"]>("opening");
  const [problem, setProblem] = useState<string | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [outside, setOutside] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  /** el oído de aquí recibe el sonido */
  const [tapped, setTapped] = useState(false);
  const ear = useRef<Ear | null>(null);
  const meterRef = useRef<SoundMeter | null>(null);
  const [learned] = useState(() => (vinyl: Vinyl, at: number) => ear.current?.knows(vinyl, at) ?? false);
  const [opening] = useState(() => new Scene(learned));
  const scene = useRef(opening);
  const [shown, setShown] = useState<Shown>(opening.shown);
  const [last, setLast] = useState<Playing | null>(null);
  const music = useRef(false);
  /** quién dice si hay música: el oído; si no puede, el volumen; al abrir, nadie aún */
  const judge = useRef<"ear" | "level" | null>(null);
  const silence = useRef(0);
  /** cuándo preguntar fuera */
  const [asker] = useState(() => new Asking());
  const studied = useRef(false);
  const talking = useRef(false);
  /** los de fuera que ya se conocen */
  const strangers = useRef(new Map<string, Vinyl>());

  const latest = useRef({ first, vinilos, who, onLate });
  useEffect(() => {
    latest.current = { first, vinilos, who, onLate };
  });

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

  const waiting = useRef<() => void>(() => {});
  const listen = useCallback(async () => {
    waiting.current();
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
      scene.current = new Scene(learned);
      sync();
      setMic("off");
      setProblem(why);
    };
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
      scene.current.ready(seconds());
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
  }, [learned, sync]);
  // el toque que abre esta pantalla ya es pedirlo
  useEffect(() => {
    void listen();
    return () => {
      waiting.current();
      meterRef.current?.stop();
    };
  }, [listen]);

  /** sin nadie a quien preguntar, hay que saberse la colección */
  const studyAll = useCallback(() => {
    const { first, vinilos } = latest.current;
    void ear.current?.study([...inOrder(vinilos, first, lately()), ...strangers.current.values()]);
  }, []);

  useEffect(() => {
    let alive = true;
    const mine = new Ear({
      heard: (what) => {
        const place = placeOf(what, scene.current.shown.now);
        const alone = isStranger(place.vinyl);
        // de uno de fuera puede saberse ahora más que cuando se aprendió
        const newer = strangers.current.get(place.vinyl.id);
        const at = newer ? placeIn(newer, songsOf(place.vinyl)[place.at]?.title ?? "") : -1;
        if (newer && at >= 0) Object.assign(place, { vinyl: newer, at });
        scene.current.heard({ ...place, inClip: what.at, left: what.left, alone }, seconds());
        if (!alone) mine.remember(place.vinyl);
        sync();
      },
      music: sound,
      talk: (on) => {
        talking.current = on;
      },
      doubt: () => {
        scene.current.doubt(seconds());
        sync();
      },
      lost: () => (judge.current = "level"),
    });
    ear.current = mine;

    /** lo que han dicho de fuera, en un disco tuyo si está o en uno de fuera */
    const learn = (song: Song): { vinyl: Vinyl; at: number } => {
      // si está en el disco que se venía oyendo, es ese y no otro donde también salga
      const before = scene.current.last?.vinyl;
      const owned = (before && !isStranger(before) && findOwned(song, [before])) || findOwned(song, latest.current.vinilos);
      if (owned) {
        void mine.study([owned.vinyl]);
        return { vinyl: owned.vinyl, at: owned.index };
      }
      if (before && isStranger(before) && sameArtist(song.artist, before.artist)) {
        const at = placeIn(before, song.title);
        if (at >= 0) return { vinyl: before, at };
      }
      const fresh = strangerOf(song);
      const kept = strangers.current.get(fresh.id);
      const vinyl = kept ? withSong(kept, song) : fresh;
      const at = Math.max(0, placeIn(vinyl, song.title));
      const keep = (v: Vinyl) => {
        strangers.current.set(v.id, v);
        if (latest.current.who !== null) keepRecord(latest.current.who, v);
      };
      keep(vinyl);
      if (kept !== vinyl)
        void wholeOf(vinyl).then((whole) => {
          if (!alive) return;
          if (whole !== vinyl) {
            keep(whole);
            scene.current.widen(whole, (title) => placeIn(whole, title));
            sync();
          }
          void mine.study([whole]);
        });
      return { vinyl, at };
    };

    /** no la conocen: si se preguntó porque han pulsado, se queda la que había */
    const nothing = (about: Asking["now"]) => {
      if (asker.isPressed(about) && about === asker.now) scene.current.settle(seconds());
      sync();
    };
    let recording: AbortController | null = null;
    const ask = () => {
      const stream = meterRef.current?.mic;
      if (!stream) return;
      const about = asker.now;
      const from = seconds();
      const when = Date.now();
      const { signal } = (recording = new AbortController());
      recognise(stream, { signal, from: "sonando" }).then(
        (song) => {
          if (!alive) return;
          const t = seconds();
          const what = asker.answer(about, song ? "song" : "none", t);
          if (!song) return nothing(about);
          if (what === "skip") return;
          const place = learn(song);
          if (what === "late") return latest.current.onLate(place.vinyl, place.at, when);
          const left =
            song.length !== null && song.at !== null ? Math.max(LEAST, song.length - song.at - (t - from)) : null;
          scene.current.heard({ ...place, inClip: LEAST, left, about: UNKNOWN, alone: isStranger(place.vinyl) }, t);
          if (!isStranger(place.vinyl)) mine.remember(place.vinyl);
          sync();
        },
        (e) => {
          if (!alive || signal.aborted) return;
          // sin avisar: el oído de aquí sigue
          if (e instanceof RecogniseError && e.reason !== "failed") {
            asker.stop();
            setOutside(false);
            studyAll();
          }
          asker.answer(about, "failed", seconds());
          nothing(about);
        },
      );
    };

    // con la pestaña tapada también corre, aunque más despacio
    const clock = setInterval(() => {
      const t = seconds();
      const shown = scene.current.tick(t, asker);
      sync();
      asker.hidden(document.hidden);
      asker.talking(talking.current);
      asker.sound(music.current, t);
      asker.knows(isSure(shown, learned), t, shown.now ? `${shown.now.vinyl.id}/${songsOf(shown.now.vinyl)[shown.now.at]?.title}` : "");
      asker.check(scene.current.stale(t));
      const next = asker.tick(t);
      if (next === "listen") {
        if (asker.on) ask();
      } else if (next === "drop") recording?.abort();
      else if (next === "miss") nothing(asker.now);
      setMissing(shown.phase === "listening" && asker.missing(t));
      setBusy(asker.busy);
    }, 200);
    return () => {
      alive = false;
      ear.current = null;
      clearInterval(clock);
      recording?.abort();
      mine.close();
    };
  }, [asker, learned, sound, studyAll, sync]);

  useEffect(() => {
    if (mic !== "on") return;
    let alive = true;
    void meterRef.current?.tap().then((tap) => {
      if (!alive) return;
      judge.current = tap && ear.current ? "ear" : "level";
      if (tap) ear.current?.listen(tap.port, tap.rate);
      // sin nadie que oiga aquí, preguntar fuera sería por cada ruido
      if (!tap || !ear.current) return;
      setTapped(true);
    });
    return () => {
      alive = false;
    };
  }, [mic]);

  // sin micro no hay nada que reconocer: no se baja nada
  useEffect(() => {
    if (!tapped || mic !== "on" || who === null || studied.current || !ear.current) return;
    let alive = true;
    readRecords(who).forEach((v) => strangers.current.set(v.id, v));
    void whereToAsk().then(({ sonando }) => {
      if (!alive || studied.current) return;
      studied.current = true;
      if (!sonando) return studyAll();
      asker.allow();
      setOutside(true);
      // lo ya aprendido, y de lo demás solo el que está delante
      const { first, vinilos } = latest.current;
      void ear.current?.study([...inOrder(vinilos, first, lately()), ...strangers.current.values()], 1);
    });
    return () => {
      alive = false;
    };
  }, [asker, mic, studyAll, tapped, who]);

  const analyse = useCallback(() => {
    if (asker.busy) return;
    const t = seconds();
    ear.current?.again();
    scene.current.doubt(t);
    asker.force(t);
    setBusy(true);
    sync();
  }, [asker, sync]);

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

  return { ...shown, last, mic, problem, allowed, outside, missing, analyse, busy, listen: () => void listen(), read };
}
