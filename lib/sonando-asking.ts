/**
 * Cuándo preguntar fuera qué canción suena.
 *
 * Es el camino principal, pero cada pregunta cuenta. Así que se pregunta una vez
 * por canción, y una segunda y última si no la conocen. Después, nada hasta que
 * se note un cambio. Lo que el oído de este dispositivo reconoce, o se deduce del
 * orden del disco, no se pregunta.
 *
 * Hay dos maneras más: comprobar por detrás la que se enseña, una vez, si hace
 * rato que nadie la confirma; y cuando alguien pulsa «Analizar canción».
 *
 * Se graba desde que empieza a sonar y se decide mientras: si antes de los doce
 * segundos el oído la reconoce, se calla, cambia o parece una conversación, se
 * tira lo grabado y no ha salido nada.
 *
 * Los tiempos son segundos; aquí no hay relojes, ni micro, ni red.
 */

/** sonando esto, se empieza a grabar */
const LEAD = 1;
/** lo que se graba; al acabar, se manda (`CLIP_SECONDS` en lib/recognise) */
export const CLIP = 12;
/** entre mandar el primer trozo y empezar a grabar el segundo */
const AGAIN = 23;
/** callado esto, lo grabado ya no vale; y esto, lo que venga puede ser otra */
const BREAK = 0.7;
const GAP = 1;
/** canciones seguidas sin respuesta antes de espaciar, y cuánto se espera cada vez */
const PATIENCE = 3;
const RESTS = [120, 300, 600];
/** en una sesión; el servidor tiene además el suyo */
export const MOST = 30;
/** sonando esto sin saber qué es, se dice */
const LOST = 25;
/** lo que se espera a que suene algo después de pulsar */
const WAIT = 30;

type Song = { id: number; since: number; sent: number; flying: boolean; again: number; solved: boolean; missed: boolean; checked: boolean; lost: boolean };
export type Answer = "song" | "none" | "failed";

export class Asking {
  /** las que han salido */
  sent = 0;
  private playing = false;
  private flipped = 0;
  /** el silencio de ahora ya se ha dado por final de canción */
  private ended = true;
  private known = false;
  private talk = false;
  private away = false;
  /** no se puede preguntar: aún no se sabe, no está disponible, o se ha llegado al tope */
  private over = true;
  private key = "";
  private checking = false;
  /** han pulsado, y cuándo */
  private forced: number | null = null;
  private again = false;
  /** la que se preguntó por haber pulsado */
  private pressed: Song | null = null;
  private song: Song = fresh(0, 0);
  private recording: number | null = null;
  private inARow = 0;
  private restUntil = 0;

  /** hay música, o se ha callado */
  sound(on: boolean, t: number) {
    if (on === this.playing) return;
    this.playing = on;
    this.flipped = t;
    if (on && this.ended) this.next(t);
    if (on) this.ended = false;
  }

  /** ya se sabe qué suena, o se ha dejado de saber: entonces puede ser otra */
  knows(yes: boolean, t: number, key = "") {
    if (yes) this.forced = null;
    // de una a otra sin dejar de saberse
    if (yes && this.known && key !== this.key) this.next(t);
    else if (yes === this.known) return;
    this.key = key;
    this.known = yes;
    if (yes) this.solve(this.song);
    else this.next(t);
  }

  /** parece gente hablando, y no música */
  talking(yes: boolean) {
    this.talk = yes;
  }
  /** la pantalla está tapada */
  hidden(yes: boolean) {
    this.away = yes;
  }
  /** hace rato que nadie confirma la que se enseña */
  check(yes: boolean) {
    this.checking = yes && !this.song.checked;
  }
  allow() {
    this.over = false;
  }
  /** no se puede preguntar más: no está disponible, o se ha llegado al tope */
  stop() {
    this.over = true;
  }
  get on() {
    return !this.over;
  }

  /** «Analizar canción»: se escucha desde ahora, se haya preguntado o no. Una cada vez */
  force(t: number) {
    if (this.busy) return;
    this.forced = t;
    this.again = this.recording !== null;
  }
  /** ¿se preguntó por esta porque han pulsado? */
  isPressed(song: Song) {
    return this.pressed === song;
  }
  get busy() {
    return this.forced !== null || Boolean(this.pressed?.flying);
  }
  /** se está en ello: falta la respuesta de lo que suena ahora */
  get pending() {
    return this.forced !== null || this.recording !== null || this.song.flying;
  }

  /** suena música desde hace rato y no se sabe qué es, ni aquí ni fuera */
  missing(t: number): boolean {
    const { song } = this;
    if (this.known || song.solved) return false;
    if (this.playing && !this.talk && !this.pending && t - song.since >= LOST && (this.over || song.sent > 0 || t < this.restUntil || this.sent >= MOST))
      song.lost = true;
    return song.lost;
  }

  /** la canción de ahora, para saber de cuál es la respuesta cuando llegue */
  get now() {
    return this.song;
  }

  /**
   * `listen`: empieza a grabar. `drop`: tira lo que llevas, no se manda. `miss`:
   * han pulsado, no se puede preguntar fuera y aquí tampoco ha salido.
   */
  tick(t: number): "listen" | "drop" | "miss" | null {
    const { song } = this;
    const quiet = this.playing ? 0 : t - this.flipped;
    if (quiet >= GAP && !this.ended) {
      this.ended = true;
      this.settle(song, t, true);
    }
    if (this.forced !== null && !this.playing && t - Math.max(this.forced, this.flipped) > WAIT) this.forced = null;
    const can =
      quiet < BREAK && (this.forced !== null || ((!this.known || this.checking) && !this.talk && !this.away && !this.over));
    if (this.recording !== null) {
      if (this.again) {
        this.again = false;
        this.recording = null;
        return "drop";
      }
      // cumplidos los doce ya ha salido, pase lo que pase
      if (t - this.recording >= CLIP) {
        this.recording = null;
        const { forced } = this;
        this.forced = null;
        if (forced !== null) this.pressed = song;
        if (this.over) {
          if (forced === null) return "drop";
          song.lost = true;
          return "miss";
        }
        this.sent++;
        song.sent++;
        song.checked ||= this.checking;
        song.flying = true;
        song.again = t + AGAIN;
        return null;
      }
      if (can) return null;
      this.recording = null;
      return "drop";
    }
    const most = this.inARow >= PATIENCE ? 1 : 2;
    if (!can || !this.playing || song.flying) return null;
    if (this.forced === null) {
      if (this.sent >= MOST) return null;
      if (!this.checking && (song.solved || song.sent >= most || t < song.since + LEAD || t < song.again || t < this.restUntil)) return null;
    }
    this.recording = t;
    return "listen";
  }

  /**
   * Ha llegado una respuesta. `show`: es de lo que suena. `late`: ya suena otra
   * cosa, solo vale para el historial. `skip`: ya se sabía, o no dice nada.
   */
  answer(song: Song, what: Answer, t: number): "show" | "late" | "skip" {
    song.flying = false;
    const checked = song.checked && song.solved;
    if (what !== "song") {
      if (this.pressed === song) song.lost = true;
      this.settle(song, t, song !== this.song);
      return "skip";
    }
    if (song.solved && !checked) return "skip";
    this.solve(song);
    return song === this.song && !this.ended ? "show" : "late";
  }

  private next(t: number) {
    this.settle(this.song, t, true);
    this.song = fresh(this.song.id + 1, t);
  }

  private solve(song: Song) {
    song.solved = true;
    this.inARow = 0;
    this.restUntil = 0;
  }

  /** ¿se ha quedado sin respuesta? A la tercera seguida, se espacia */
  private settle(song: Song, t: number, gone: boolean) {
    const most = this.inARow >= PATIENCE ? 1 : 2;
    if (song.missed || song.solved || song.flying || song.sent === 0 || (!gone && song.sent < most)) return;
    song.missed = true;
    if (++this.inARow >= PATIENCE) this.restUntil = t + RESTS[Math.min(this.inARow - PATIENCE, RESTS.length - 1)];
  }
}

const fresh = (id: number, since: number): Song => ({ id, since, sent: 0, flying: false, again: 0, solved: false, missed: false, checked: false, lost: false });
