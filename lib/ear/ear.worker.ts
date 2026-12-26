import { Listener, type Event, type Whole } from "./listener";
import { downsampler, peaksOf, type Peaks } from "./print";

/*
 * El oído, en su propio hilo: aquí se saca la huella de cada fragmento y se
 * compara lo que oye el micro (listener.ts). El sonido llega directo del micro
 * por su canal, sin pasar por la pantalla, y no se guarda.
 */

/** una canción que hay que saber: `length`, lo que dura según el disco; 0 si no lo dice */
type Known = { song: string; length: number; peaks: Peaks; whole?: Whole };
export type ToEar =
  /** el canal del micro, y a qué frecuencia suena; null al cerrarlo */
  | { kind: "mic"; port: MessagePort | null; rate: number }
  /** un fragmento entero, para sacarle la huella */
  | { kind: "learn"; song: string; length: number; sound: Float32Array[]; rate: number }
  /** huellas ya guardadas */
  | { kind: "know"; songs: Known[] }
  /** lo oído hasta ahora no cuenta */
  | { kind: "again" };
export type FromEar = { kind: "learned"; song: string; peaks: Peaks } | Event;

const post = (message: FromEar) => postMessage(message);
const listener = new Listener((event) => {
  // vale ya para la próxima vez que suene, también en esta visita
  if (event.kind === "whole") listener.learnWhole(event.song, event.whole);
  post(event);
});
let port: MessagePort | null = null;

onmessage = ({ data }: MessageEvent<ToEar>) => {
  if (data.kind === "know")
    for (const { song, length, peaks, whole } of data.songs) {
      listener.learn(song, peaks, length);
      if (whole) listener.learnWhole(song, whole);
    }
  else if (data.kind === "again") listener.again();
  else if (data.kind === "learn") {
    const [left, ...others] = data.sound;
    for (const other of others) for (let i = 0; i < left.length; i++) left[i] += other[i];
    const peaks = peaksOf(downsampler(data.rate)(left));
    listener.learn(data.song, peaks, data.length);
    post({ kind: "learned", song: data.song, peaks });
  } else {
    port?.close();
    port = data.port;
    listener.reset();
    if (!port) return;
    const down = downsampler(data.rate);
    port.onmessage = (e: MessageEvent<Float32Array>) => listener.hear(down(e.data));
  }
};
