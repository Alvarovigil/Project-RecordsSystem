import { Hush } from "./hush";
import { downsampler, RATE } from "./print";

/*
 * El oído, en su propio hilo: dice si suena música, y si parece gente hablando.
 * Guarda los últimos segundos, pisándolos, por si hay que preguntar qué es.
 */

export type ToEar = { kind: "mic"; port: MessagePort | null; rate: number } | { kind: "clip"; secs: number; rate: number };
export type FromEar = { kind: "sound"; music: boolean; talk: boolean | null } | { kind: "clip"; sound: Float32Array };

const KEPT = 12;
/** música seguida para decir que la hay, y callado para decir que no */
const STARTS = 0.4;
const STOPS = 0.3;

const post = (message: FromEar) => postMessage(message);
let port: MessagePort | null = null;
let rate: number = RATE;
let last = new Float32Array(0);
let at = 0;

onmessage = ({ data }: MessageEvent<ToEar>) => {
  if (data.kind === "clip") {
    const want = Math.min(last.length, Math.round(data.secs * rate));
    const x = new Float32Array(want);
    for (let i = 0; i < want; i++) x[i] = last[(at - want + i + last.length) % last.length];
    return post({ kind: "clip", sound: downsampler(rate, data.rate)(x) });
  }
  port?.close();
  port = data.port;
  if (!port) return;
  rate = data.rate;
  last = new Float32Array(Math.round(KEPT * rate));
  at = 0;
  const down = downsampler(rate, RATE);
  const hush = new Hush();
  let music = false;
  let talk: boolean | null = null;
  port.onmessage = ({ data: x }: MessageEvent<Float32Array>) => {
    for (const v of x) {
      last[at] = v;
      at = (at + 1) % last.length;
    }
    hush.push(down(x));
    const now = music ? hush.quiet < STOPS : hush.music >= STARTS;
    if (now === music && hush.talk === talk) return;
    music = now;
    talk = hush.talk;
    post({ kind: "sound", music, talk });
  };
};
