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
 * El disco es la pista. Si se sabe cuándo empezó una canción y lo que dura, se
 * sabe cuándo acaba; y si el hueco cae justo ahí y se está oyendo la cara de un
 * disco, lo que empieza es la siguiente, sin preguntárselo a nadie.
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
/** y si se está preguntando fuera, lo que tarda en saberse */
export const HOLD = 22;
/** un hueco es el final de la canción si cae a estos segundos de donde tocaba */
const CLOSE = 10;
/** callado esto antes de empezar, han puesto un disco; recién abierto basta con menos */
const FRESH = 10;
const READY = 3;
/** sin que el oído confirme la que se enseña, cuándo comprobarla */
const UNSURE = 90;
/** seguidas que resultan ser la misma, y ya no se comprueba más: aquí no se salta */
const CALM = 2;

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
  /** ya tendría que haber acabado: hay que mirar si sigue */
  due?: boolean;
};
export type Found = {
  vinyl: Vinyl;
  at: number;
  /** por dónde va de su fragmento, y cuánto le queda si se la sabe entera */
  inClip: number;
  left: number | null;
  /** si no se sabe lo que le queda, lo que se supone */
  about?: number;
  /** no se sabe qué viene detrás: al acabar, deja de saberse qué suena */
  alone?: boolean;
};
/** preguntar fuera: si se puede, y si se está esperando la respuesta */
export type Out = { on: boolean; pending: boolean };
const NOBODY: Out = { on: false, pending: false };

/** ¿se sabe qué suena? Con solo el disco, únicamente si la siguiente se reconocerá aquí */
export const isSure = ({ now, dim, due }: Shown, learned: (vinyl: Vinyl, at: number) => boolean) =>
  now !== null && !dim && !due && (!now.vague || learned(now.vinyl, now.at) || learned(now.vinyl, now.at + 1));

export class Scene {
  shown: Shown = { phase: "waiting", now: null, dim: false };
  /** la última que se reconoció, aunque ya no se enseñe */
  last: Playing | null = null;
  private music = false;
  private flipped = 0;
  /** recién abierto el micro: aún no ha sonado nada */
  private opening = true;
  /** primera sospecha, y desde cuándo hay que confirmarlo */
  private noticed: number | null = null;
  private asking: number | null = null;
  /** desde cuándo tendría que haber acabado */
  private due: number | null = null;

  private found: Found | null = null;
  private reach: Reach | null = null;
  private heardAt = 0;
  /** cuándo acaba; 0 si no se sabe */
  private ends = 0;
  /** la última vez que alguien ha dicho que es esta */
  private confirmed = 0;

  /** cuándo empezó lo que suena, tras un hueco: aún no se sabe qué es */
  private begun: { t: number; gap: number; fresh: boolean } | null = null;
  /** cuándo empezó la que se enseña; null si no se sabe */
  private start: number | null = null;
  /** empezó tras un buen silencio: si es la primera de una cara, han puesto ese disco */
  private opened = false;
  /** la que se enseña se ha deducido del orden del disco */
  private presumed = false;
  /** y sin hueco que lo respalde: otra igual detrás ya no */
  private blind = false;
  /** se han oído dos seguidas en su orden: están poniendo la cara entera */
  private inOrder = false;
  private calm = 0;

  constructor(private learned: (vinyl: Vinyl, at: number) => boolean = () => false) {}

  /** el micro empieza a oír: lo de antes no era silencio, es que no había nadie */
  ready(t: number) {
    if (this.opening && !this.music) this.flipped = t;
  }

  sound(on: boolean, t: number) {
    if (on === this.music) return;
    const before = this.flipped;
    const gap = t - before;
    this.music = on;
    this.flipped = t;
    if (on && gap >= DOUBT) this.begun = { t, gap, fresh: gap >= (this.opening ? READY : FRESH) };
    if (on) this.opening = false;
    if (on && this.noticed !== null) {
      if (this.ends > 0 && gap < STOP && Math.abs(before - this.ends) <= CLOSE && this.onTrack()) {
        // dos que duran lo que dice el disco: es él
        if (this.presumed) this.inOrder = true;
        this.next(t, false);
      } else this.asking = t;
    }
    this.tick(t);
  }

  /** puede que lo que suena ya no sea esto */
  doubt(t: number) {
    if (!this.shown.now) return;
    this.noticed ??= t;
    this.asking ??= t;
    this.shown = { ...this.shown, dim: true };
  }

  /** nadie sabe decir otra cosa: se queda lo que había */
  settle(t: number) {
    if (!this.shown.now) return;
    this.noticed = this.asking = this.due = null;
    this.confirmed = t;
    this.shown = { ...this.shown, dim: false, due: false };
  }

  heard(found: Found, t: number) {
    const { vinyl, at, inClip, left } = found;
    const { now } = this.shown;
    const songs = songsOf(vinyl);
    const same = now?.vinyl.id === vinyl.id && now.at === at;
    // se ha oído su final cuando ya se daba por acabada: no vuelve
    if (same && now.vague && left === null && inClip > 30) return;
    const { last, begun } = this;
    if (same) {
      if (this.presumed) this.inOrder = true;
      if (t - this.confirmed >= UNSURE) this.calm++;
      // la habían parado un rato
      if (begun && this.start !== null && begun.gap >= 3) this.start += begun.gap;
    } else {
      // ha cambiado sin hueco y sin que tocara: aquí sí se salta
      if (now && !begun && t < this.ends - CLOSE) this.calm = 0;
      this.start = begun?.t ?? null;
      this.opened = begun?.fresh ?? false;
      if (last && !(last.vinyl.id === vinyl.id && last.at === at))
        this.inOrder = !this.presumed && last.vinyl.id === vinyl.id && last.at + 1 === at && after(songs, last.at) === "next";
    }
    this.begun = null;
    this.presumed = this.blind = false;
    this.confirmed = t;
    this.noticed = this.asking = this.due = null;
    const vague = songs.length === 0;
    this.last = same && now.vague === vague && now.vinyl === vinyl ? now : { vinyl, at, vague };
    const { shown } = this;
    if (shown.now !== this.last || shown.dim || shown.due) this.shown = { phase: "known", now: this.last, dim: false };
    // si ya se sabía cuándo acaba, esto solo confirma que sigue
    if (same && left === null && this.ends > t) return;
    this.found = found;
    this.heardAt = t;
    this.aim();
  }

  /** del mismo disco se sabe ahora más: se cambia sin que se note. `placeOf`, el puesto de una canción en la lista nueva */
  widen(vinyl: Vinyl, placeOf: (title: string) => number) {
    const wider = (p: Playing | null) => {
      if (p?.vinyl.id !== vinyl.id) return p;
      const at = placeOf(songsOf(p.vinyl)[p.at]?.title ?? "");
      return at < 0 ? p : { ...p, vinyl, at };
    };
    const { last } = this;
    this.last = wider(last);
    this.shown = { ...this.shown, now: this.shown.now === last ? this.last : wider(this.shown.now) };
    if (this.shown.now?.vinyl === vinyl) this.aim();
  }

  tick(t: number, out: Out = NOBODY): Shown {
    const quiet = this.music ? 0 : t - this.flipped;
    const { phase, now, dim } = this.shown;
    if (!now) {
      if (this.music && phase === "waiting") this.empty("listening");
      else if (!this.music && phase === "listening" && quiet >= STOP) this.empty("waiting");
      return this.shown;
    }
    const passed = t - this.heardAt;
    const { reach } = this;
    if (quiet >= STOP) this.empty("waiting");
    else if (quiet >= DOUBT) {
      this.noticed ??= t;
      this.asking = null;
      if (!dim) this.shown = { ...this.shown, dim: true };
    } else if (this.asking !== null && this.noticed !== null) {
      if (t >= (out.pending ? this.noticed + HOLD : Math.min(this.asking + CONFIRM, this.noticed + OLDEST))) this.giveUp(t);
    } else if (!reach) return this.shown;
    else if (this.due !== null) {
      if (t >= this.due + (out.pending ? HOLD : CONFIRM)) this.fade(passed > reach.lost);
    } else if (this.ends > 0 && t > this.ends + 2 && !now.vague && !this.blind && this.onTrack()) this.next(this.ends, true);
    else if (passed > reach.lost || (passed > reach.likely && !now.vague)) {
      // si se puede preguntar, primero se pregunta: igual sigue siendo ella
      if (out.on && !now.vague && (this.ends > 0 || passed > reach.lost)) {
        this.due = t;
        this.shown = { ...this.shown, due: true };
      } else this.fade(passed > reach.lost);
    }
    return this.shown;
  }

  /**
   * Hace rato que nadie confirma la que se enseña, y nada dice que se esté
   * siguiendo un disco: pueden haber saltado a otra sin que se note.
   */
  stale(t: number): boolean {
    const { now, dim, due } = this.shown;
    if (!now || now.vague || dim || due || !this.music || t - this.confirmed < UNSURE) return false;
    return this.calm < CALM && !this.inOrder && (this.presumed || !this.onTrack());
  }

  /** se oye la cara de un disco, y detrás de esta viene otra */
  private onTrack(): boolean {
    const { now } = this.shown;
    if (!now || now.vague) return false;
    const songs = songsOf(now.vinyl);
    if (after(songs, now.at) !== "next") return false;
    return this.inOrder || this.presumed || (this.opened && songs[now.at].nth === 1);
  }

  /** la siguiente del disco, que ha empezado en `t` */
  private next(t: number, blind: boolean) {
    const { vinyl, at } = this.shown.now!;
    this.last = { vinyl, at: at + 1, vague: false };
    this.shown = { phase: "known", now: this.last, dim: false };
    this.start = this.heardAt = this.confirmed = t;
    this.begun = this.noticed = this.asking = this.due = null;
    this.presumed = true;
    this.blind = blind;
    this.found = { vinyl, at: at + 1, inClip: 0, left: null, alone: this.found?.alone };
    this.aim();
  }

  /** hasta cuándo dura lo que se enseña */
  private aim() {
    const { now } = this.shown;
    if (!now || !this.found) return;
    const { inClip, alone, about } = this.found;
    const songs = songsOf(now.vinyl);
    const long = songs[now.at]?.length ?? 0;
    const went = this.start === null ? Infinity : this.heardAt - this.start;
    const left = this.found.left ?? (went < long ? long - went : null);
    this.reach = reachOf(songs, now.at, inClip, (i) => this.learned(now.vinyl, i));
    // si se sabe cuándo acaba, no hay que calcular a ojo
    if (left !== null) this.reach = { ...this.reach, sure: left, likely: left + 2 };
    // de fuera, y sin ir por orden: detrás puede venir cualquiera
    if (alone && !this.inOrder && !this.onTrack())
      this.reach = { sure: this.reach.sure, likely: Infinity, lost: left !== null ? left + 3 : (about ?? Math.max(this.reach.likely, 20)) };
    this.ends = left === null ? 0 : this.heardAt + left;
  }

  /** nadie ha confirmado que siga la misma */
  private giveUp(t: number) {
    const { vinyl, at } = this.shown.now!;
    const songs = songsOf(vinyl);
    // van dos en su orden y toca otra de la misma cara: el disco sigue siendo ese
    if (!this.inOrder || this.ends > 0 || after(songs, at) !== "next") return this.empty("listening");
    this.inOrder = false;
    this.reach = reachOf(songs, at + 1, 0, (i) => this.learned(vinyl, i));
    this.heardAt = t;
    this.noticed = this.asking = null;
    this.shown = { phase: "known", now: { vinyl, at: at + 1, vague: true }, dim: false };
  }

  /** ha pasado su final: queda el disco, o nada */
  private fade(lost: boolean) {
    if (lost) return this.empty("listening");
    this.due = null;
    this.shown = { phase: "known", now: { ...this.shown.now!, vague: true }, dim: false };
  }

  private empty(phase: "waiting" | "listening") {
    this.noticed = this.asking = this.due = this.reach = this.found = null;
    this.ends = 0;
    this.presumed = this.blind = this.opened = false;
    if (phase === "waiting") this.inOrder = false;
    this.shown = { phase, now: null, dim: false };
  }
}
