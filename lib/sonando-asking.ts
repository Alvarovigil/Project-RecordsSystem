/**
 * Cuándo preguntar fuera qué canción suena.
 *
 * El oído de este dispositivo va siempre primero y es gratis; cada pregunta de
 * fuera se paga. Así que se pregunta una vez por canción, y una segunda y última
 * si no la conocen. Después, nada hasta que se note un cambio.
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

type Song = { id: number; since: number; sent: number; flying: boolean; again: number; solved: boolean; missed: boolean };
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
  private over = false;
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
  knows(yes: boolean, t: number) {
    if (yes === this.known) return;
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
  /** no se puede preguntar más: no está disponible, o se ha llegado al tope */
  stop() {
    this.over = true;
  }

  /** la canción de ahora, para saber de cuál es la respuesta cuando llegue */
  get now() {
    return this.song;
  }

  /** `listen`: empieza a grabar. `drop`: tira lo que llevas, no se manda */
  tick(t: number): "listen" | "drop" | null {
    const { song } = this;
    const quiet = this.playing ? 0 : t - this.flipped;
    if (quiet >= GAP && !this.ended) {
      this.ended = true;
      this.settle(song, t, true);
    }
    const can = quiet < BREAK && !this.known && !this.talk && !this.away && !this.over;
    if (this.recording !== null) {
      // cumplidos los doce ya ha salido, pase lo que pase
      if (t - this.recording >= CLIP) {
        this.recording = null;
        this.sent++;
        song.sent++;
        song.flying = true;
        song.again = t + AGAIN;
        return null;
      }
      if (can) return null;
      this.recording = null;
      return "drop";
    }
    const most = this.inARow >= PATIENCE ? 1 : 2;
    if (!can || !this.playing || song.flying || song.solved || song.sent >= most || this.sent >= MOST) return null;
    if (t < song.since + LEAD || t < song.again || t < this.restUntil) return null;
    this.recording = t;
    return "listen";
  }

  /**
   * Ha llegado una respuesta. `show`: es de lo que suena. `late`: ya suena otra
   * cosa, solo vale para el historial. `skip`: ya se sabía, o no dice nada.
   */
  answer(song: Song, what: Answer, t: number): "show" | "late" | "skip" {
    song.flying = false;
    if (what !== "song") {
      this.settle(song, t, song !== this.song);
      return "skip";
    }
    if (song.solved) return "skip";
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

const fresh = (id: number, since: number): Song => ({ id, since, sent: 0, flying: false, again: 0, solved: false, missed: false });
