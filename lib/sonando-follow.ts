/**
 * «Sonando», entero: suena música, se pregunta qué es, y se enseña.
 *
 * Se vuelve a preguntar solo si hay motivo: ha habido un hueco, tocaba que
 * acabase, o han pulsado «Analizar canción». Recién reconocida se comprueba una
 * vez más, por si la han saltado sin hueco; siguiendo un disco, ni eso.
 *
 * Los tiempos son segundos. Aquí no hay relojes, ni micro, ni red.
 */

/** callado esto, lo que venga puede ser otra canción */
export const GAP = 1;
/** y callado esto, se ha acabado */
export const STOP = 5;
/** recién reconocida, cuándo se comprueba; y sin saber lo que dura, cada cuánto */
const CHECK = 60;
const LONG = 200;
/** no la conocen: se prueba otra vez, y luego se espera cada vez más */
const TRIES = 2;
const REST = 180;
/** lo que se espera a que suene algo después de pulsar */
const WAIT = 30;

/** lo que hace falta saber de una respuesta */
export type Reply = { key: string; at: number | null; length: number | null; /** la siguiente del mismo disco */ follows?: boolean };
/** `quiet`: no suena música; `asking`: suena y se está averiguando; `lost`: no la conocen */
export type Phase = "quiet" | "asking" | "known" | "lost";

export class Follow {
  /** la canción que se enseña */
  song: string | null = null;
  /** puede que ya no sea esa */
  dim = false;
  private music = false;
  private talk: boolean | null = null;
  private flipped = -Infinity;
  /** cuándo empezó lo que suena, y qué número hace */
  private from = 0;
  private turn = 0;
  private next = 0;
  private tries = 0;
  private lost = false;
  private losses = 0;
  /** cuándo acaba la que se enseña; 0 si no se sabe */
  private ends = 0;
  private flying: { turn: number; t: number; pressed: boolean } | null = null;
  private pressed: number | null = null;

  /** `clip`: los segundos que necesita quien reconoce */
  constructor(public clip = 12) {}

  get phase(): Phase {
    if (this.song) return "known";
    if (this.busy) return "asking";
    if (!this.music) return "quiet";
    if (this.lost) return "lost";
    return this.talk ? "quiet" : "asking";
  }
  /** han pulsado, y aún no se sabe */
  get busy() {
    return this.pressed !== null || Boolean(this.flying?.pressed);
  }

  /** con un nombre puesto, se está volviendo a mirar */
  get checking() {
    return this.song !== null && (this.busy || (this.dim && this.music));
  }

  press(t: number) {
    if (this.flying) this.flying.pressed = true;
    else this.pressed ??= t;
  }

  /**
   * Lo que se oye ahora; se llama varias veces por segundo. Dice si hay que mandar
   * ya los últimos `clip` segundos. `talk`: parece gente hablando; null, no se sabe
   */
  hear(t: number, music: boolean, talk: boolean | null): boolean {
    this.talk = talk;
    if (music !== this.music) {
      if (music && t - this.flipped >= GAP) this.begin(t);
      this.music = music;
      this.flipped = t;
    }
    const quiet = music ? 0 : t - this.flipped;
    if (quiet >= STOP) this.forget();
    else if (quiet >= GAP) this.dim = this.song !== null;
    if (this.pressed !== null && !music && t - Math.max(this.pressed, this.flipped) > WAIT) this.pressed = null;
    if (!music || this.flying || t - this.from < this.clip) return false;

    const pressed = this.pressed !== null;
    // al pulsar con un nombre puesto, que no vaya el final de la otra
    if (pressed ? this.song && t - this.pressed! < this.clip : talk !== false || t < this.next) return false;
    this.flying = { turn: this.turn, t, pressed };
    this.pressed = null;
    this.tries++;
    return true;
  }

  /** Lo que han contestado; null, no la conocen. Dice si es de lo que suena ahora */
  answer(reply: Reply | null, t: number): boolean {
    const { flying } = this;
    this.flying = null;
    if (!flying) return false;
    if (flying.turn !== this.turn) {
      if (flying.pressed) this.pressed = t;
      return false;
    }
    if (!reply) {
      const again = this.tries < TRIES;
      this.lost = !again || flying.pressed;
      this.next = again ? t + this.clip : t + REST * 2 ** Math.min(this.losses++, 3);
      // puede ser otra; si no hay motivo para dudar, se queda la que había
      if (!again && (this.dim || (this.ends > 0 && t > this.ends))) this.song = null;
      if (!again && this.song) this.next = Math.max(this.next, this.ends + this.clip);
      return false;
    }
    const same = reply.key === this.song;
    this.song = reply.key;
    this.dim = this.lost = false;
    this.tries = this.losses = 0;
    const left = reply.at !== null && reply.length ? reply.length - reply.at - this.clip : 0;
    // el disco puede durar algo más de lo que dicen: no se insiste
    this.ends = flying.t + left > t ? flying.t + left : 0;
    this.next = this.ends ? this.ends + this.clip : t + LONG;
    if (!same && !reply.follows) this.next = Math.min(this.next, t + CHECK);
    return true;
  }

  /** se ha cerrado el micro: de cero */
  reset() {
    this.forget();
    this.flying = this.pressed = null;
    this.music = false;
    this.flipped = -Infinity;
  }

  private begin(t: number) {
    this.turn++;
    this.from = this.next = t;
    this.tries = 0;
    this.lost = false;
    this.dim = this.song !== null;
  }

  private forget() {
    this.turn++;
    this.song = null;
    this.dim = this.lost = false;
    this.ends = 0;
  }
}
