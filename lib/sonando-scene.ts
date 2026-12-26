import { reachOf, type Reach } from "@/lib/ear/side";
import { after, songsOf } from "@/lib/sonando";
import type { Vinyl } from "@/lib/types";

/**
 * Qué enseña «Sonando» en cada momento, según lo que cuenta el oído.
 *
 * - `waiting`: no suena nada. Escucha el tiempo que haga falta.
 * - `listening`: suena algo y no se sabe qué, o aún no.
 * - `known`: la canción; o solo el disco (`vague`), cuando ya puede ser otra.
 *
 * Lo que manda: un nombre viejo encima de otra canción es el peor fallo. En
 * cuanto hay sospecha (un silencio, un cambio en seco) el nombre se atenúa, y si
 * nadie lo confirma a tiempo, se va. Y al revés: el hueco entre dos canciones no
 * vacía la pantalla, porque la siguiente suele llegar antes.
 *
 * Los tiempos son segundos; aquí no hay relojes, los pone quien llama.
 */

/** callado esto, se empieza a dudar */
export const DOUBT = 1;
/** y esto, se ha acabado */
export const STOP = 5;
/** sonando otra vez, lo que se espera a saber si es la misma */
export const CONFIRM = 8;
/** desde la primera sospecha, lo máximo que dura un nombre sin confirmar */
export const OLDEST = 10;

export type Playing = {
  vinyl: Vinyl;
  /** su puesto en la lista de canciones */
  at: number;
  /** del disco se está seguro; de la canción, ya no */
  vague: boolean;
};
export type Shown = {
  phase: "waiting" | "listening" | "known";
  now: Playing | null;
  /** se duda de lo que se enseña */
  dim: boolean;
};
export type Found = {
  vinyl: Vinyl;
  at: number;
  /** por dónde va de su fragmento, y cuánto le queda si se la sabe entera */
  inClip: number;
  left: number | null;
};

export class Scene {
  shown: Shown = { phase: "waiting", now: null, dim: false };
  /** la última que se reconoció, aunque ya no se enseñe */
  last: Playing | null = null;
  private music = false;
  private flipped = 0;
  /** primera sospecha, y desde cuándo hay que confirmarlo */
  private noticed: number | null = null;
  private asking: number | null = null;
  private reach: Reach | null = null;
  private heardAt = 0;
  /** se han reconocido dos seguidas en su orden: están poniendo la cara entera */
  private inOrder = false;

  constructor(private learned: (vinyl: Vinyl, at: number) => boolean = () => false) {}

  sound(on: boolean, t: number) {
    if (on === this.music) return;
    this.music = on;
    this.flipped = t;
    if (on && this.noticed !== null) this.asking = t;
    this.tick(t);
  }

  /** puede que lo que suena ya no sea esto */
  doubt(t: number) {
    if (!this.shown.now) return;
    this.noticed ??= t;
    this.asking ??= t;
    this.shown = { ...this.shown, dim: true };
  }

  heard({ vinyl, at, inClip, left }: Found, t: number) {
    const { now } = this.shown;
    const songs = songsOf(vinyl);
    const same = now?.vinyl.id === vinyl.id && now.at === at;
    // se ha oído su final cuando ya se daba por acabada: no vuelve
    if (same && now.vague && left === null && inClip > 30) return;
    if (this.last && !(this.last.vinyl.id === vinyl.id && this.last.at === at))
      this.inOrder = this.last.vinyl.id === vinyl.id && this.last.at + 1 === at && after(songs, this.last.at) === "next";
    this.reach = reachOf(songs, at, inClip, (i) => this.learned(vinyl, i));
    // si se sabe cuándo acaba, no hay que calcular a ojo
    if (left !== null) this.reach = { ...this.reach, sure: left, likely: left + 2 };
    this.heardAt = t;
    this.noticed = this.asking = null;
    const vague = songs.length === 0;
    this.last = same && now.vague === vague ? now : { vinyl, at, vague };
    this.shown = { phase: "known", now: this.last, dim: false };
  }

  tick(t: number): Shown {
    const quiet = this.music ? 0 : t - this.flipped;
    const { phase, now, dim } = this.shown;
    if (!now) {
      if (this.music && phase === "waiting") this.empty("listening");
      else if (!this.music && phase === "listening" && quiet >= STOP) this.empty("waiting");
      return this.shown;
    }
    const passed = t - this.heardAt;
    if (quiet >= STOP) this.empty("waiting");
    else if (quiet >= DOUBT) {
      this.noticed ??= t;
      this.asking = null;
      if (!dim) this.shown = { ...this.shown, dim: true };
    } else if (this.asking !== null && this.noticed !== null) {
      if (t >= Math.min(this.asking + CONFIRM, this.noticed + OLDEST)) this.giveUp(t);
    } else if (this.reach && passed > this.reach.lost) this.empty("listening");
    else if (this.reach && passed > this.reach.likely && !now.vague) this.shown = { ...this.shown, now: { ...now, vague: true } };
    return this.shown;
  }

  /** nadie ha confirmado que siga la misma */
  private giveUp(t: number) {
    const { vinyl, at, vague } = this.shown.now!;
    const songs = songsOf(vinyl);
    // van dos en su orden y toca otra de la misma cara: el disco sigue siendo ese
    if (!this.inOrder || vague || after(songs, at) !== "next") return this.empty("listening");
    this.inOrder = false;
    this.reach = reachOf(songs, at + 1, 0, (i) => this.learned(vinyl, i));
    this.heardAt = t;
    this.noticed = this.asking = null;
    this.shown = { phase: "known", now: { vinyl, at: at + 1, vague: true }, dim: false };
  }

  private empty(phase: "waiting" | "listening") {
    this.noticed = this.asking = this.reach = null;
    this.shown = { phase, now: null, dim: false };
  }
}
