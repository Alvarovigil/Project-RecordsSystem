"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Vinyl } from "@/lib/types";
import { coverFor } from "@/lib/cover";
import { playFirst, sourcesOf } from "@/lib/record-sound";
import { setNowPlaying as announce, setPlaybackState } from "@/lib/platform";

/**
 * Everything about sound, in one place.
 *
 * The rule it encodes: what SOUNDS is independent from what you are looking
 * at. Browsing never touches playback; only Play and the transport do.
 */

/**
 * Fully lets go of an audio element: pausing alone leaves the download
 * running, and abandoned streams eat the browser's per-host connection budget
 * until the next preview can't get through.
 */
function releaseAudio(a: HTMLAudioElement | null) {
  if (!a) return;
  a.pause();
  a.removeAttribute("src");
  a.load();
}

export type Playback = {
  nowPlaying: Vinyl | null;
  playing: boolean;
  loading: boolean;
  /** el último que no ha sonado (objeto nuevo cada vez); `later`, si otra vez quizá sí */
  silent: { title: string; later: boolean } | null;
  /** si su botón de escuchar está encendido: hasta que se sepa que no hay nada, sí */
  canPlay: (v: Vinyl) => boolean;
  /** se ha sabido sin pulsar que no tiene nada que escuchar */
  setMute: (v: Vinyl) => void;
  /** paused by the user, as opposed to stalled or finished */
  pausedByUser: boolean;
  play: (v: Vinyl) => void;
  toggle: (v: Vinyl | null) => void;
  toggleCurrent: () => void;
  stop: () => void;
  /** por dónde va y cuánto dura, en segundos; se pregunta, no avisa */
  clock: () => { at: number; of: number };
  seek: (to: number) => void;
};

export function usePlayback(): Playback {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [nowPlaying, setNowPlaying] = useState<Vinyl | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pausedByUser, setPausedByUser] = useState(false);
  const [silent, setSilent] = useState<Playback["silent"]>(null);

  /** los que ya se sabe que no tienen nada que escuchar */
  const [mute, setMuted] = useState<ReadonlySet<string>>(new Set());
  /** suelta lo que se estaba intentando poner */
  const drop = useRef(() => {});

  useEffect(
    () => () => {
      drop.current();
      releaseAudio(audioRef.current);
    },
    [],
  );

  const canPlay = useCallback((v: Vinyl) => !mute.has(v.id) && sourcesOf(v).length > 0, [mute]);
  const setMute = useCallback(
    (v: Vinyl) => setMuted((all) => (v.previewUrl || all.has(v.id) ? all : new Set(all).add(v.id))),
    [],
  );

  const play = useCallback((v: Vinyl) => {
    const sources = sourcesOf(v);
    if (sources.length === 0) return;
    drop.current();
    releaseAudio(audioRef.current);

    const audio = new Audio();
    audio.preload = "auto";
    const mine = () => audioRef.current === audio;
    audio.addEventListener("playing", () => mine() && setLoading(false));
    audio.addEventListener("ended", () => {
      if (!mine()) return;
      audio.currentTime = 0;
      setPlaying(false);
      setLoading(false);
    });
    audioRef.current = audio;
    setNowPlaying(v);
    setPlaying(false);
    setLoading(true);
    setPausedByUser(false);

    drop.current = playFirst(audio, sources, {
      playing: () => setPlaying(true),
      blocked: () => setLoading(false),
      // nada que escuchar: no se queda puesto en silencio
      failed: (why) => {
        releaseAudio(audio);
        audioRef.current = null;
        setPlaying(false);
        setLoading(false);
        setNowPlaying(null);
        setSilent({ title: v.title, later: why === "later" });
        if (why === "none") setMute(v);
      },
    });
  }, [setMute]);

  const stop = useCallback(() => {
    drop.current();
    releaseAudio(audioRef.current);
    audioRef.current = null;
    setPlaying(false);
    setLoading(false);
    setPausedByUser(false);
    setNowPlaying(null);
  }, []);

  /** pause / resume whatever is loaded, without restarting it */
  const toggleCurrent = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !nowPlaying) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      setPausedByUser(true);
      return;
    }
    setPausedByUser(false);
    audio
      .play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  }, [nowPlaying, playing]);

  const clock = useCallback(() => {
    const a = audioRef.current;
    return { at: a?.currentTime ?? 0, of: a && Number.isFinite(a.duration) ? a.duration : 0 };
  }, []);
  const seek = useCallback((to: number) => {
    if (audioRef.current) audioRef.current.currentTime = to;
  }, []);

  /** the transport button: same record → pause/resume, other record → takes over */
  const toggle = useCallback(
    (v: Vinyl | null) => {
      if (v && nowPlaying?.id === v.id && audioRef.current) {
        toggleCurrent();
        return;
      }
      if (v && canPlay(v)) play(v);
    },
    [nowPlaying, play, canPlay, toggleCurrent],
  );

  /**
   * Lo que suena, contado al sistema: portada, título y pausa en la pantalla
   * de bloqueo, en el centro de control y en las teclas multimedia del
   * teclado. Los mandos llaman a lo mismo que el botón de la app, por una
   * referencia para no volver a registrarlos en cada render.
   */
  const controls = useRef({ toggleCurrent, stop });
  controls.current = { toggleCurrent, stop };
  useEffect(() => {
    if (!nowPlaying) {
      setPlaybackState("none");
      return;
    }
    announce(
      { title: nowPlaying.title, artist: nowPlaying.artist, artwork: coverFor(nowPlaying) },
      {
        play: () => controls.current.toggleCurrent(),
        pause: () => controls.current.toggleCurrent(),
        stop: () => controls.current.stop(),
      },
    );
  }, [nowPlaying]);
  useEffect(() => {
    if (nowPlaying) setPlaybackState(playing ? "playing" : "paused");
  }, [nowPlaying, playing]);

  return { nowPlaying, playing, loading, silent, canPlay, setMute, pausedByUser, play, toggle, toggleCurrent, stop, clock, seek };
}
