import type { Vinyl } from "@/lib/types";
import { dataMode } from "@/lib/platform";
import { songsOf } from "@/lib/sonando";
import { songKey } from "@/lib/track-sound";
import type { FromEar, ToEar } from "./ear.worker";
import { cutClip } from "./cut";
import { RATE } from "./print";
import { PART, Ration } from "./ration";
import { clipsKept, forgetWhole, keepClips, keepPrint, keepWhole, printsOf, wholesOf, type Clips } from "./shelf";

/**
 * El oído de «Sonando»: reconoce los discos de la colección sin preguntar a nadie.
 *
 * De cada canción hay un fragmento de treinta segundos. Se baja una vez, se le
 * saca la huella y se tira; lo que oye el micro se compara con esas huellas en
 * este mismo navegador. El sonido no sale de aquí.
 *
 * La primera vez reconoce la canción cuando suena el trozo del fragmento, no
 * antes. Si la oye de punta a punta se queda con su huella entera, y a partir de
 * ahí la reconoce por el principio. Solo la misma grabación: un directo o una
 * maqueta son otra cosa.
 */

/** dónde está una canción: qué disco y qué puesto en su lista */
export type Place = {
  vinyl: Vinyl;
  index: number;
  /** el fragmento es de este disco, y no de otro del mismo artista */
  whole: boolean;
};
/** una canción reconocida; la misma grabación puede estar en varios discos */
export type Recognised = {
  places: Place[];
  /** por dónde va de su fragmento, en segundos */
  at: number;
  /** cuánto le queda, si se la sabe entera */
  left: number | null;
};
/** lo que cuenta el oído */
export type Hearing = {
  heard: (what: Recognised) => void;
  music: (on: boolean) => void;
  /** parece gente hablando */
  talk: (on: boolean) => void;
  /** puede que ya no suene lo de antes */
  doubt: () => void;
  /** el oído ha dejado de funcionar */
  lost: () => void;
};

const MONTH = 30 * 86_400_000;
/** un disco sin fragmentos hoy puede tenerlos la semana que viene */
const WEEK = 7 * 86_400_000;
/** entre un disco nuevo y otro, si nadie ha preguntado aún por él: eso tiene tope por minuto */
const PACE = 5000;
/** descargas a la vez; con medida, de una en una */
const LANES = 4;
/** lo que se espera por una descarga antes de darla por perdida */
const PATIENCE = 45_000;
const LAST = "rackr:sonando:oidos";

/** discos con otra grabación de las mismas canciones */
const OTHER = /\b(live|en vivo|directo|unplugged|remix(es)?|demos?|karaoke|tribute)\b/i;

const nameOf = (v: Vinyl) => JSON.stringify([v.artist, v.title]).toLowerCase();

/** los últimos reconocidos: son los que más se ponen */
export const lately = (): string[] => {
  try {
    const kept = JSON.parse(localStorage.getItem(LAST) ?? "[]");
    return Array.isArray(kept) ? kept : [];
  } catch {
    return [];
  }
};
const remember = (id: string) => {
  const before = lately();
  if (before[0] === id) return;
  try {
    localStorage.setItem(LAST, JSON.stringify([id, ...before.filter((x) => x !== id)].slice(0, 30)));
  } catch {}
};

/** el que se ha abierto, los que más suenan y los últimos en llegar */
export function inOrder(vinilos: Vinyl[], first: Vinyl, recent: string[]): Vinyl[] {
  const place = new Map(recent.map((id, i) => [id, i]));
  const newest = [...vinilos].reverse();
  const rest = newest.filter((v) => v.id !== first.id);
  return [first, ...rest.sort((a, b) => (place.get(a.id) ?? 99) - (place.get(b.id) ?? 99))];
}

export class Ear {
  private worker: Worker;
  private over = new AbortController();
  /** fragmento → dónde está */
  private places = new Map<string, Place[]>();
  private known = new Set<string>();
  /** lo que dura cada una según el disco, para saber si se ha oído entera */
  private lengths = new Map<string, number>();
  /** lo que queda por mirar; null si no se está en ello */
  private queue: Vinyl[] | null = null;
  private waiting = new Map<string, () => void>();
  /** el disco que está delante: el primero, y con ahorro de datos el único */
  private front: string | null = null;
  private ration = new Ration(() => localStorage);

  constructor(private tellAll: Hearing) {
    this.worker = new Worker(new URL("./ear.worker.ts", import.meta.url));
    this.worker.onmessage = ({ data }: MessageEvent<FromEar>) => {
      switch (data.kind) {
        case "heard": {
          const places = this.places.get(data.song);
          return places && this.tellAll.heard({ places, at: data.at, left: data.left });
        }
        case "music":
        case "quiet":
          return this.tellAll.music(data.kind === "music");
        case "talk":
          return this.tellAll.talk(data.on);
        case "doubt":
        case "change":
          return this.tellAll.doubt();
        case "whole":
          return void keepWhole(data.song, data.whole);
        case "wrong":
          return void forgetWhole(data.song);
        case "learned":
          void keepPrint(data.song, data.peaks);
          this.waiting.get(data.song)?.();
      }
    };
    // sin oído, los dibujos siguen
    this.worker.onerror = () => {
      this.tellAll.lost();
      this.close();
    };
  }

  private tell(message: ToEar, give: Transferable[] = []) {
    this.worker.postMessage(message, give);
  }

  /** el micro: por este canal llegan las muestras, a `rate` por segundo */
  listen(port: MessagePort, rate: number) {
    this.tell({ kind: "mic", port, rate }, [port]);
  }

  /** que lo compruebe de nuevo, con lo que suene desde ahora */
  again() {
    this.tell({ kind: "again" });
  }

  /** ¿se sabe cómo suena esta canción? */
  knows(vinyl: Vinyl, index: number): boolean {
    for (const clip of this.known)
      if (this.places.get(clip)?.some((p) => p.vinyl.id === vinyl.id && p.index === index)) return true;
    return false;
  }

  remember(vinyl: Vinyl) {
    remember(vinyl.id);
  }

  close() {
    this.over.abort();
    this.waiting.forEach((done) => done());
    this.worker.terminate();
  }

  /**
   * Primero lo ya aprendido, de golpe; después lo que falte, disco a disco. De
   * los que no están entre los `few` primeros no se baja nada.
   */
  async study(records: Vinyl[], few = Infinity) {
    if (typeof OfflineAudioContext === "undefined") return;
    const { signal } = this.over;
    this.front = records[0]?.id ?? this.front;
    const left: Vinyl[] = [];
    for (const [i, v] of records.entries()) {
      const kept = await clipsKept(nameOf(v));
      if (signal.aborted) return;
      const fresh = kept && Date.now() - kept.when < (Object.keys(kept.clips).length ? MONTH : WEEK);
      const missing = kept ? await this.recall(v, kept) : [];
      if (i < few && (!fresh || missing.length > 0)) left.push(v);
      if (signal.aborted) return;
    }
    // lo que se pide después va antes: es lo que suena ahora
    if (this.queue) return void this.queue.unshift(...left);
    this.queue = left;
    for (let v = this.queue.shift(); v; v = this.queue.shift()) {
      await this.calm(v);
      if (signal.aborted) return;
      const from = performance.now();
      const found = await this.look(v);
      if (signal.aborted) return;
      if (!found) {
        await pause(PACE, signal);
        continue;
      }
      const missing = await this.recall(v, found.clips);
      const lane = async () => {
        for (let clip = missing.shift(); clip; clip = missing.shift()) {
          await this.calm(v);
          if (signal.aborted) return;
          await this.learn(clip);
        }
      };
      await Promise.all(Array.from({ length: dataMode() === "free" ? LANES : 1 }, lane));
      if (found.asked) await pause(PACE - (performance.now() - from), signal);
    }
    this.queue = null;
  }

  /** apunta dónde está cada canción y enseña al oído las que ya se guardaron; devuelve las que faltan */
  private async recall(v: Vinyl, { clips, whole }: Clips): Promise<string[]> {
    const mine: string[] = [];
    const songs = songsOf(v);
    // sin la lista de canciones no se sabe cuál es, pero sí de qué disco
    const keys = songs.map((s) => songKey(s.title));
    const found = songs.length
      ? // con el título repetido (una coda, otra versión), el fragmento es de la primera
        keys.map((key, i) => (keys.indexOf(key) === i ? clips[key] : undefined))
      : whole
        ? Object.values(clips).slice(0, 40)
        : [];
    // sueltas de su artista: a un directo o a unas remezclas les tocarían las de estudio
    if (!whole && OTHER.test(v.title)) return [];
    found.forEach((clip, i) => {
      const index = songs.length ? i : 0;
      if (!clip) return;
      const places = this.places.get(clip) ?? [];
      if (!places.some((p) => p.vinyl.id === v.id && p.index === index)) places.push({ vinyl: v, index, whole });
      this.places.set(clip, places);
      this.lengths.set(clip, songs[index]?.length ?? 0);
      if (!this.known.has(clip) && !mine.includes(clip)) mine.push(clip);
    });
    const [prints, wholes] = await Promise.all([printsOf(mine), wholesOf(mine)]);
    const kept = mine.flatMap((song, i) => {
      const peaks = prints[i];
      return peaks?.length ? [{ song, length: this.lengths.get(song) ?? 0, peaks, whole: wholes[i] }] : [];
    });
    if (kept.length > 0) {
      this.tell({ kind: "know", songs: kept });
      kept.forEach(({ song }) => this.known.add(song));
    }
    return mine.filter((_, i) => !prints[i]);
  }

  /** qué fragmentos tiene un disco, y si ha habido que ir a buscarlos; null si ahora no se puede saber */
  private async look(v: Vinyl): Promise<{ clips: Clips; asked: boolean } | null> {
    const { signal } = this.over;
    const later = (seconds: number) => pause(seconds * 1000, signal);
    const q = new URLSearchParams({ artist: v.artist, album: v.title });
    for (let i = 0; i < 3; i++) {
      await this.calm(v);
      if (signal.aborted) return null;
      try {
        const r = await this.get(`/api/preview/album?${q}`);
        if (r.status === 429) {
          await later(Number(r.headers.get("Retry-After")) || 30);
          continue;
        }
        if (!r.ok) return null;
        const said = await r.json();
        if (said.failed) {
          await later(30);
          continue;
        }
        const clips: Clips = { clips: said.tracks ?? {}, whole: Boolean(said.whole), when: Date.now() };
        void keepClips(nameOf(v), clips);
        return { clips, asked: !said.cached };
      } catch {
        return null;
      }
    }
    return null;
  }

  /** una descarga que no se queda colgada, y que se corta al cerrar; cuenta lo que llega, aunque se corte */
  private async get(url: string, how: RequestInit = {}): Promise<Response> {
    const one = new AbortController();
    const stop = () => one.abort();
    const t = setTimeout(stop, PATIENCE);
    this.over.signal.addEventListener("abort", stop);
    let came = 0;
    try {
      const r = await fetch(url, { ...how, signal: one.signal });
      const count = new TransformStream<Uint8Array, Uint8Array>({
        transform(piece, out) {
          came += piece.byteLength;
          out.enqueue(piece);
        },
      });
      const body = await new Response(r.body?.pipeThrough(count)).arrayBuffer();
      return new Response(body, { status: r.status, headers: r.headers });
    } finally {
      if (dataMode() !== "free") this.ration.spend(came);
      clearTimeout(t);
      this.over.signal.removeEventListener("abort", stop);
    }
  }

  private async learn(clip: string) {
    const { signal } = this.over;
    try {
      // directo de donde está: pesa un mega, y no hace falta que pase por aquí
      const how: RequestInit = { credentials: "omit", referrerPolicy: "no-referrer" };
      const less = dataMode() !== "free";
      let r = await this.get(clip, less ? { ...how, headers: { Range: `bytes=0-${PART - 1}` } } : how);
      let sound = r.ok ? await decode(await part(r)).catch(() => null) : null;
      if (!sound && less && r.status !== 404 && r.status !== 410 && !signal.aborted) {
        // el trozo no se deja abrir, o no lo dan suelto: entero
        r = await this.get(clip, how);
        sound = r.ok ? await decode(await r.arrayBuffer()).catch(() => null) : null;
      }
      if (signal.aborted) return;
      if (!sound) {
        // ya no está, o no se deja abrir: se apunta en blanco, para no bajarlo cada vez
        if (r.ok || r.status === 404 || r.status === 410) void keepPrint(clip, new Uint32Array(0));
        return;
      }
      const channels = Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c).slice());
      await new Promise<void>((done) => {
        this.waiting.set(clip, () => {
          this.waiting.delete(clip);
          this.known.add(clip);
          done();
        });
        this.tell(
          { kind: "learn", song: clip, length: this.lengths.get(clip) ?? 0, sound: channels, rate: sound.sampleRate },
          channels.map((c) => c.buffer),
        );
      });
    } catch {
      // sin red: otro día
    }
  }

  /** espera a que se vea la pantalla, y a que se pueda bajar algo de este disco */
  private async calm(v: Vinyl) {
    const { signal } = this.over;
    while (!signal.aborted && (document.hidden || !this.ration.allows(dataMode(), v.id === this.front)))
      await pause(3000, signal);
  }
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    if (signal.aborted || ms <= 0) return done();
    const t = setTimeout(stop, ms);
    function stop() {
      clearTimeout(t);
      signal.removeEventListener("abort", stop);
      done();
    }
    signal.addEventListener("abort", stop);
  });

/** lo que ha llegado, de forma que se pueda abrir aunque no esté entero */
async function part(r: Response): Promise<ArrayBuffer> {
  const file = await r.arrayBuffer();
  return r.status === 206 ? (cutClip(file) ?? file) : file;
}

/** el navegador lo abre ya a la frecuencia de la huella; si no sabe, a la suya */
async function decode(file: ArrayBuffer): Promise<AudioBuffer> {
  let ctx: OfflineAudioContext;
  try {
    ctx = new OfflineAudioContext(1, 1, RATE);
  } catch {
    ctx = new OfflineAudioContext(1, 1, 44_100);
  }
  return ctx.decodeAudioData(file);
}
