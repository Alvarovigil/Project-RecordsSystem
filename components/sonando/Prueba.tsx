"use client";

/*
 * PROVISIONAL, y solo en desarrollo: música de prueba dentro de «Sonando».
 *
 * Suena por los altavoces y a la vez entra como si la oyera el micro, así que se
 * ve todo: escuchar, reconocer, cambiar, parar. No pide permiso de micro.
 * La tecla P esconde o enseña los mandos.
 *
 * Para quitarlo: borrar este fichero y volver a importar `Sonando` a secas en
 * ShelfApp (un `git revert` de su commit hace las dos cosas).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { inOrder, lately } from "@/lib/ear";
import { songsOf } from "@/lib/sonando";
import { songKey } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";
import Sonando, { type SonandoProps } from "./Sonando";

/** discos conocidos; se usa el primero que no esté en la colección */
const STRANGERS = [
  ["New Order", "Brotherhood"],
  ["Daft Punk", "Discovery"],
  ["Radiohead", "In Rainbows"],
  ["Amy Winehouse", "Back to Black"],
];

type Clip = { title: string; url: string };
const asked = new Map<string, Promise<Clip[]>>();
async function clipsOf(artist: string, album: string, vinyl?: Vinyl): Promise<Clip[]> {
  const key = `${artist}|${album}`;
  if (!asked.has(key))
    asked.set(
      key,
      fetch(`/api/preview/album?${new URLSearchParams({ artist, album })}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(({ tracks = {} }: { tracks?: Record<string, string> }) => {
          const songs = vinyl ? songsOf(vinyl) : [];
          if (!songs.length) return Object.entries(tracks).map(([title, url]) => ({ title, url }));
          return songs.flatMap((s) => (tracks[songKey(s.title)] ? [{ title: s.title, url: tracks[songKey(s.title)] }] : []));
        }),
    );
  try {
    return await asked.get(key)!;
  } catch {
    asked.delete(key);
    return [];
  }
}

/** el «micro» de mentira: un altavoz y un stream con lo mismo */
function player() {
  const ctx = new AudioContext();
  const mic = ctx.createMediaStreamDestination();
  const out = ctx.createGain();
  out.connect(mic);
  out.connect(ctx.destination);
  let source: AudioBufferSourceNode | null = null;
  const stop = () => {
    source?.stop();
    source = null;
  };
  return {
    stream: () => mic.stream.clone(),
    stop,
    async play(url: string, still: () => boolean) {
      void ctx.resume();
      const sound = await ctx.decodeAudioData(await (await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" })).arrayBuffer());
      if (!still()) return;
      stop();
      source = ctx.createBufferSource();
      source.buffer = sound;
      source.loop = true;
      source.connect(out);
      source.start();
    },
    close() {
      stop();
      void ctx.close();
    },
  };
}

const button = "rounded border border-paper/30 px-2 py-1 text-meta text-paper hover:bg-paper/15 disabled:opacity-40";

export default function Prueba(props: SonandoProps) {
  const { vinyl: first, vinilos } = props;
  const [fake, setFake] = useState(true);
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [resting, setResting] = useState(false);
  const [on, setOn] = useState<{ clip: Clip; from: string } | null>(null);
  const [says, setSays] = useState("");
  const deck = useRef<ReturnType<typeof player> | null>(null);
  const turn = useRef(0);
  const place = useRef({ record: 0, song: 0 });
  const [records] = useState(() => inOrder(vinilos, first, lately()));

  // mientras está puesto, quien pida el micro recibe esta música
  useEffect(() => {
    if (!fake) return setReady(true);
    const mine = (deck.current = player());
    const plays = turn;
    const media = navigator.mediaDevices;
    Object.defineProperty(media, "getUserMedia", { configurable: true, value: async () => mine.stream() });
    setReady(true);
    return () => {
      plays.current++;
      delete (media as { getUserMedia?: unknown }).getUserMedia;
      mine.close();
      deck.current = null;
      setOn(null);
    };
  }, [fake]);

  useEffect(() => {
    let t = setTimeout(() => setResting(true), 5000);
    const wake = () => {
      setResting(false);
      clearTimeout(t);
      t = setTimeout(() => setResting(true), 5000);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "p" && !e.metaKey && !e.ctrlKey && !(e.target as HTMLElement).closest?.("input,textarea")) setHidden((h) => !h);
    };
    const events = ["pointermove", "pointerdown", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, wake));
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      events.forEach((e) => window.removeEventListener(e, wake));
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const put = useCallback(async (find: () => Promise<{ clip: Clip; from: string } | null>) => {
    const mine = ++turn.current;
    const still = () => mine === turn.current;
    setSays("Buscando…");
    const next = await find();
    if (!still()) return;
    if (!next) return setSays("No hay fragmento. Prueba otra vez.");
    try {
      await deck.current?.play(next.clip.url, still);
      if (!still()) return;
      setOn(next);
      setSays("");
    } catch {
      if (still()) setSays("No se ha podido bajar. Prueba otra vez.");
    }
  }, []);

  /** desde ese disco, el primero que tenga fragmentos */
  const known = (record: number, song: number) =>
    put(async () => {
      for (let i = 0; i < 6; i++) {
        const v = records[(record + i) % records.length];
        const clips = await clipsOf(v.artist, v.title, v);
        if (!clips.length) continue;
        place.current = { record: (record + i) % records.length, song: song % clips.length };
        return { clip: clips[song % clips.length], from: v.title };
      }
      return null;
    });
  const stranger = () =>
    put(async () => {
      const [artist, album] = STRANGERS.find(([a]) => !vinilos.some((v) => v.artist.toLowerCase().includes(a.toLowerCase()))) ?? STRANGERS[0];
      const clips = await clipsOf(artist, album);
      return clips.length ? { clip: clips[Math.floor(Math.random() * clips.length)], from: `${artist}, no está en la colección` } : null;
    });
  const stop = () => {
    turn.current++;
    deck.current?.stop();
    setOn(null);
    setSays("");
  };
  const { record, song } = place.current;

  return (
    <>
      {ready && <Sonando key={fake ? "prueba" : "micro"} {...props} />}
      {!hidden && (
        <div
          role="group"
          aria-label="Prueba"
          className={`fixed left-1/2 top-3 z-[60] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-md border border-dashed border-paper/50 bg-ink/85 p-2 text-meta text-paper transition-opacity duration-500 ${resting ? "pointer-events-none opacity-0" : ""}`}
        >
          <span className="px-1 text-paper/60">Prueba (P)</span>
          {fake && (
            <>
              <button className={button} onClick={() => (on ? stop() : void known(record, song))}>{on ? "Parar" : "Poner"}</button>
              <button className={button} onClick={() => void known(record, song + 1)}>Otra canción</button>
              <button className={button} onClick={() => void known(record + 1, 0)}>Otro disco</button>
              <button className={button} onClick={() => void stranger()}>Desconocida</button>
            </>
          )}
          <button
            className={button}
            onClick={() => {
              setReady(false);
              setFake(!fake);
            }}
          >
            {fake ? "Usar el micro" : "Usar la música de prueba"}
          </button>
          <span className="max-w-[40ch] truncate px-1 text-paper/60">{says || (on ? `${on.clip.title} · ${on.from}` : "")}</span>
        </div>
      )}
    </>
  );
}
