import { believe, CLEAR, FAINT, type Heard } from "./follow";
import { downsampler, peaksOf, RATE, type Peaks } from "./print";
import { Songbook } from "./songbook";

/*
 * El oído, en su propio hilo: aquí se saca la huella de cada fragmento y se
 * compara lo que oye el micro. El sonido llega directo del micro por su canal,
 * sin pasar por la pantalla, y se pisa solo: nunca hay más de ocho segundos.
 */

export type ToEar =
  /** el canal del micro, y a qué frecuencia suena; null al cerrarlo */
  | { kind: "mic"; port: MessagePort | null; rate: number }
  /** un fragmento entero, para sacarle la huella */
  | { kind: "learn"; song: string; sound: Float32Array[]; rate: number }
  /** una huella ya guardada */
  | { kind: "know"; songs: { song: string; peaks: Peaks }[] };
export type FromEar =
  | { kind: "learned"; song: string; peaks: Peaks }
  /** suena esta, y va por aquí de su fragmento (segundos) */
  | { kind: "heard"; song: string; at: number; score: number };

const post = (message: FromEar) => postMessage(message);
const book = new Songbook();
const names: string[] = [];
const known = new Set<string>();
const learn = (song: string, peaks: Peaks) => {
  if (known.has(song)) return;
  known.add(song);
  book.add(peaks);
  names.push(song);
};

const WINDOW = 8;
/** con esto de canción ya se puede preguntar; lo de antes va en blanco */
const ENOUGH = 4;
/** callado este rato, lo que venga es otra canción */
const GAP = 0.7;
/** cada cuánto se compara */
const EVERY = 2;
/** por debajo no hay música; el mismo listón que los dibujos (lib/sound-meter) */
const SILENCE = 10 ** (-56 / 10);

const heard = new Float32Array(WINDOW * RATE);
let port: MessagePort | null = null;
/** muestras desde el último silencio, las de silencio, y las nuevas desde la última pregunta */
let since = 0;
let quiet = 0;
let fresh = 0;
let total = 0;
let before: Heard | null = null;
/** a la que gira el plato, en cuanto se sabe */
let speed = 1;

function listen(x: Float32Array) {
  if (x.length === 0) return;
  heard.copyWithin(0, x.length);
  heard.set(x, heard.length - x.length);
  total += x.length;
  let power = 0;
  for (const v of x) power += v * v;
  quiet = power / x.length < SILENCE ? quiet + x.length : 0;
  if (quiet >= GAP * RATE) {
    // se ha acabado una canción: que no se cuele su final en la siguiente
    heard.fill(0);
    since = fresh = 0;
    before = null;
    return;
  }
  since += x.length;
  fresh += x.length;
  if (since < ENOUGH * RATE || fresh < EVERY * RATE || book.songs === 0) return;
  fresh = 0;
  const guess = { ...book.ask(heard, speed, CLEAR), when: total / RATE };
  if (believe(before, guess)) {
    speed = guess.speed;
    post({ kind: "heard", song: names[guess.song], at: guess.at + WINDOW * guess.speed, score: guess.score });
  }
  // un trozo flojo entre dos buenos no borra la pista
  if (guess.score >= FAINT || (before && guess.when - before.when > 6)) before = guess;
}

onmessage = ({ data }: MessageEvent<ToEar>) => {
  if (data.kind === "know") for (const { song, peaks } of data.songs) learn(song, peaks);
  else if (data.kind === "learn") {
    const [left, ...others] = data.sound;
    for (const other of others) for (let i = 0; i < left.length; i++) left[i] += other[i];
    const peaks = peaksOf(downsampler(data.rate)(left));
    learn(data.song, peaks);
    post({ kind: "learned", song: data.song, peaks });
  } else {
    port?.close();
    port = data.port;
    since = fresh = quiet = 0;
    heard.fill(0);
    before = null;
    if (!port) return;
    const down = downsampler(data.rate);
    port.onmessage = (e: MessageEvent<Float32Array>) => listen(down(e.data));
  }
};
