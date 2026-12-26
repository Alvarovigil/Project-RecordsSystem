import { believe, CLEAR, FAINT, type Heard } from "./follow";
import { Hush } from "./hush";
import { faster, HOP, peaksOf, RATE, type Peaks } from "./print";
import { Songbook } from "./songbook";
import { CHECK, GONE, STILL, Thread } from "./thread";

/**
 * Lo que se hace con el sonido según llega: decir si hay música, qué canción es,
 * si ha cambiado, y aprenderse entera la que ya se ha reconocido.
 *
 * Sin micro ni hilos ni pantalla: recibe muestras y cuenta lo que pasa. El
 * sonido se pisa solo, nunca hay más de ocho segundos.
 */

/** una canción oída entera: su huella, dónde cae dentro el fragmento, y lo que dura */
export type Whole = { peaks: Peaks; clipAt: number; length: number };

export type Event =
  | { kind: "quiet" }
  | { kind: "music" }
  /** lo que suena parece gente hablando, o ha dejado de parecerlo */
  | { kind: "talk"; on: boolean }
  /** suena esta: por dónde va del fragmento, y cuánto le queda si se la sabe entera */
  | { kind: "heard"; song: string; at: number; left: number | null }
  /** deja de encajar: puede que ya sea otra. Si era falsa alarma, llega otro `heard` */
  | { kind: "doubt" }
  /** lo que suena ya no es lo de antes */
  | { kind: "change" }
  /** ha sonado de silencio a silencio, y solo esta */
  | { kind: "whole"; song: string; whole: Whole }
  /** se aprendió mal: el fragmento dice que es otra */
  | { kind: "wrong"; song: string };

const WINDOW = 8;
/** con esto de canción ya se puede preguntar; lo de antes va en blanco */
const ENOUGH = 4;
/** callado este rato, lo que venga puede ser otra canción */
const GAP = 0.7;
/** cada cuánto se busca, y cada cuánto se comprueba la que ya se sabe */
const EVERY = 2;
const TOUCH = 1;
/** música seguida para decir que la hay: un golpe en la mesa no lo es */
const STARTS = 0.4;
/** callado antes de decirlo */
const STOPS = 0.3;
/** el final del fragmento se desvanece: ahí no encajar no quiere decir nada */
const FADE = 3;
/** del principio de las aprendidas, lo que se busca siempre */
const OPENING = 40;
/** más corta no se aprende: un interludio se parece a otro */
const SHORTEST = 45;
/** el hueco que de verdad separa dos canciones */
const BETWEEN = 1.2;
/** lo que puede bailar lo que dura, respecto a lo que dice el disco */
const CLOSE = 4;
/** para aprenderla se apunta a trozos, en muestras: caben en la ventana con su hueco detrás */
const PIECE = 288 * HOP;
/** lo que puede bailar la velocidad del plato dentro de una canción */
const WOBBLE = 0.0051;
/** tras un silencio, lo que se espera a que siga la de antes */
const RESUME = 12;

type Current = {
  song: string;
  thread: Thread;
  /** la huella del hilo es la entera, y no la del fragmento */
  whole: Whole | null;
  /** por dónde iba, y cuándo (segundos) */
  at: number;
  when: number;
  speed: number;
  /** comprobaciones seguidas que no encajan */
  misses: number;
  /** cuánto venía encajando: una que siempre encaja mal no dice nada al fallar */
  usual: number;
  /** ha habido un silencio, y se quedó aquí: aún no se sabe si sigue */
  paused: number | null;
};

/** lo que se va oyendo, por si se puede aprender; en muestras */
type Take = {
  peaks: number[];
  from: number;
  done: number;
  speed: number;
  /** dónde ha podido empezar una canción: detrás de cada hueco */
  starts: number[];
  song: string | null;
  clipAt: number;
};

export class Listener {
  private book = new Songbook();
  private entries: { song: string; opening: boolean }[] = [];
  private clips = new Map<string, { peaks: Peaks; length: number }>();
  private wholes = new Map<string, Whole>();

  private heard = new Float32Array(WINDOW * RATE);
  private hush = new Hush();
  private total = 0;
  /** muestras desde que empezó lo que suena, y desde la última pregunta */
  private since = 0;
  private fresh = 0;
  private touched = 0;
  private before: Heard | null = null;
  private speed = 1;
  private current: Current | null = null;
  /** la última vez que se supo qué sonaba, en muestras */
  private sureAt = 0;
  private playing = false;
  private talk = false;
  /** callado el tiempo de un hueco entre canciones */
  private gone = true;
  private take: Take | null = null;
  /** el hueco de ahora ya se ha dado por final de canción */
  private ended = true;

  constructor(private tell: (event: Event) => void) {}

  /** `length`: lo que dura la canción según el disco; 0 si no se sabe */
  learn(song: string, peaks: Peaks, length = 0) {
    if (this.clips.has(song)) return;
    this.clips.set(song, { peaks, length });
    this.book.add(peaks);
    this.entries.push({ song, opening: false });
  }

  /** la que ya se oyó entera: se la reconoce por el principio y se la sigue hasta el final */
  learnWhole(song: string, whole: Whole) {
    if (this.wholes.has(song)) return;
    this.wholes.set(song, whole);
    const last = Math.floor((OPENING * RATE) / HOP);
    this.book.add(whole.peaks.filter((p) => p >>> 9 < last));
    this.entries.push({ song, opening: true });
  }

  /** otro micro: lo de antes no cuenta */
  reset() {
    this.heard.fill(0);
    this.hush = new Hush();
    this.since = this.fresh = this.touched = 0;
    this.before = this.current = this.take = null;
    this.playing = this.talk = false;
    this.gone = this.ended = true;
  }

  /** a comprobarlo de nuevo, solo con lo que se oiga desde ahora */
  again() {
    this.heard.fill(0);
    this.since = this.fresh = this.touched = 0;
    this.before = this.take = null;
    if (this.current) this.current.misses = 0;
  }

  private get now() {
    return this.total / RATE;
  }

  hear(x: Float32Array) {
    if (x.length === 0) return;
    this.heard.copyWithin(0, x.length);
    this.heard.set(x, this.heard.length - x.length);
    this.total += x.length;
    this.hush.push(x);
    if (this.take && this.total - this.take.done >= PIECE + 1024) this.write(this.take, PIECE + 1024);
    const { quiet, music } = this.hush;

    if (this.playing && quiet >= STOPS) {
      this.playing = false;
      this.tell({ kind: "quiet" });
    } else if (!this.playing && music >= STARTS) {
      this.playing = true;
      this.tell({ kind: "music" });
    }
    const talk = this.hush.talk ?? false;
    if (talk !== this.talk) this.tell({ kind: "talk", on: (this.talk = talk) });
    if (quiet >= GAP) {
      if (!this.gone) this.stop(quiet);
      if (quiet >= BETWEEN && !this.ended) {
        this.ended = true;
        this.finish(this.total - Math.round(quiet * RATE));
      }
      return;
    }
    if (this.gone) {
      if (!this.playing) return;
      // que no se cuele el final de la de antes
      this.gone = false;
      this.since = Math.round(music * RATE);
      this.heard.fill(0, 0, this.heard.length - this.since);
      this.fresh = this.touched = 0;
      const from = this.total - this.since;
      this.take ??= { peaks: [], from, done: from, speed: this.speed, starts: [], song: null, clipAt: 0 };
      if (this.ended) this.take.starts.push(from);
      this.ended = false;
    } else this.since += x.length;
    this.fresh += x.length;
    this.touched += x.length;
    if (this.since >= CHECK * RATE && this.touched >= TOUCH * RATE) {
      this.touched = 0;
      this.follow();
    }
    if (this.since >= ENOUGH * RATE && this.fresh >= EVERY * RATE && this.book.songs > 0) {
      this.fresh = 0;
      this.search();
    }
  }

  private stop(quiet: number) {
    this.gone = true;
    // por si es una pausa: se apunta dónde se quedó
    if (this.current) this.current.paused ??= this.place(this.current, this.now - quiet);
    this.since = 0;
    this.before = null;
  }

  /* ------------------------------------------------------- qué suena */
  private search() {
    const found = this.book.ask(this.heard, this.speed, CLEAR);
    const guess = { ...found, when: this.now };
    if (believe(this.before, guess)) {
      this.speed = guess.speed;
      const { song, opening } = this.entries[guess.song];
      this.found(song, opening, guess.at + WINDOW * guess.speed, guess.speed, guess.score);
    }
    // un trozo flojo entre dos buenos no borra la pista
    if (guess.score >= FAINT || (this.before && guess.when - this.before.when > 6)) this.before = guess;
  }

  private found(song: string, opening: boolean, at: number, speed: number, score: number) {
    const { current, take } = this;
    if (opening && !this.wholes.has(song)) return;
    // en lo último oído queda parte de la de antes: si se duda de ella, decide el hilo
    if (current?.song === song && current.misses > 1) return;
    // el fragmento manda: si lo aprendido decía otra cosa, estaba mal
    if (!opening && current?.whole && current.song !== song && this.since / RATE > this.now - current.when)
      this.forget(current.song);
    const whole = this.wholes.get(song) ?? null;
    const place = opening || !whole ? at : whole.clipAt + at;
    if (current?.song !== song || Boolean(current.whole) !== Boolean(whole))
      this.current = {
        song,
        thread: new Thread(whole?.peaks ?? this.clips.get(song)!.peaks),
        whole,
        at: place,
        when: this.now,
        speed,
        misses: 0,
        usual: score / 2,
        paused: null,
      };
    else Object.assign(current, { at: place, when: this.now, speed, misses: 0, paused: null });
    if (take && Math.abs(take.speed - speed) > WOBBLE) this.take = null;
    else if (take) {
      // lo de la canción anterior ya no vale para esta
      if (take.song && take.song !== song) take.starts = take.starts.filter((s) => s > this.sureAt);
      take.song = song;
      if (!opening) take.clipAt = ((this.total - take.from) / RATE) * speed - at;
    }
    this.sureAt = this.total;
    this.say();
  }

  private say() {
    const { song, at, whole } = this.current!;
    this.tell({
      kind: "heard",
      song,
      at: whole ? at - whole.clipAt : at,
      left: whole ? Math.max(0, whole.length - at) : null,
    });
  }

  private place({ at, when, speed }: Current, then = this.now) {
    return at + (then - when) * speed;
  }

  /** ¿sigue siendo la misma? */
  private follow() {
    const now = this.current;
    if (!now) return;
    const x = this.heard.subarray(this.heard.length - CHECK * RATE);
    const check = (at: number, slack: number) =>
      at < CHECK || at > now.thread.length - FADE ? null : now.thread.check(x, at, now.speed, slack);
    let found = check(this.place(now), 0.4);
    if (now.paused !== null) {
      // o no se había callado del todo, o la han vuelto a poner donde se quedó
      const again = check(now.paused + (this.since / RATE) * now.speed, 1.5);
      if (again && again.score > (found?.score ?? 0)) found = again;
      if ((found?.score ?? 0) < STILL) {
        if (this.since > RESUME * RATE) this.current = null;
        return;
      }
      now.paused = null;
    }
    if (!found) return;
    const { score, at: exact } = found;
    if (score >= STILL) {
      this.sureAt = this.total;
      now.at = exact;
      now.when = this.now;
      now.misses = 0;
      now.usual += (score - now.usual) / 3;
      this.say();
    } else if (score >= GONE) {
      // ni sí ni no: si ya se dudaba, se sigue dudando
      if (now.misses < 2) now.misses = 0;
    } else if (now.usual >= STILL && ++now.misses === 2) this.tell({ kind: "doubt" });
    else if (now.misses > 2) {
      this.current = null;
      this.take = null;
      // lo nuevo ha empezado hace nada: que no se busque con lo viejo
      this.since = Math.min(this.since, 3 * RATE);
      this.heard.fill(0, 0, this.heard.length - this.since);
      this.before = null;
      this.tell({ kind: "change" });
    }
  }

  /* ----------------------------------------------- aprender de oído */
  /** apunta la huella de lo que va sonando, a trozos; del sonido no queda nada */
  private write(take: Take, length: number) {
    const start = this.heard.length - (this.total - take.done);
    // un cuarto de hora sin saber qué suena: no se guarda para nada
    if (start < 0 || take.peaks.length > 20_000) return void (this.take = null);
    // como si el plato fuera clavado, que es como suena el fragmento
    const shift = Math.round(((take.done - take.from) * take.speed) / HOP);
    const piece = peaksOf(faster(this.heard.subarray(start, start + length), 1 / take.speed));
    for (const p of piece) take.peaks.push(p + shift * 512);
    take.done += Math.min(length, PIECE);
  }

  /**
   * Un hueco, en la muestra `end`. Si desde otro hueco hasta aquí hay justo lo
   * que dura la canción reconocida, es ella entera: se guarda. Un pasaje flojo a
   * la mitad no engaña, porque entonces no sale la cuenta.
   */
  private finish(end: number) {
    const { take } = this;
    if (!take?.song || this.wholes.has(take.song)) return;
    const { speed, song } = take;
    const official = this.clips.get(song)?.length ?? 0;
    if (official < SHORTEST) return;
    const long = (from: number) => ((end - from) / RATE) * speed;
    const off = (from: number) => Math.abs(long(from) - official);
    const from = take.starts.reduce((a, b) => (off(b) < off(a) ? b : a), take.starts[0]);
    if (from === undefined || off(from) > CLOSE) return;
    if (end - take.done > RATE) this.write(take, end - take.done);
    const skip = Math.round(((from - take.from) * speed) / HOP);
    const clipAt = take.clipAt - ((from - take.from) / RATE) * speed;
    if (!this.take || clipAt < -1 || clipAt > official) return;
    const peaks = take.peaks.filter((p) => p >>> 9 >= skip).map((p) => p - skip * 512);
    this.take = null;
    this.tell({ kind: "whole", song, whole: { peaks: Uint32Array.from(peaks).sort(), clipAt, length: long(from) } });
  }

  private forget(song: string) {
    this.wholes.delete(song);
    this.tell({ kind: "wrong", song });
  }
}
