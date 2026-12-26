import { readLabelPhoto, type Pixels } from "./label";

/* mirar una foto son decenas de milisegundos: aquí no traba el dedo de nadie */
onmessage = (e: MessageEvent<{ n: number; pixels: Pixels }>) =>
  postMessage({ n: e.data.n, found: readLabelPhoto(e.data.pixels) });
