export type RGB = [number, number, number];

/** lo que oye un visual en cada fotograma; todo de 0 a 1 salvo los tiempos */
export type Sound = {
  /** el sonido repartido en bandas, de graves a agudos, ya suavizado */
  bars: Float32Array;
  low: number;
  mid: number;
  high: number;
  level: number;
  /** un golpe de graves: vale 1 en el golpe y cae */
  beat: number;
  playing: boolean;
  dt: number;
  /** segundos desde que se abrió */
  time: number;
};

/**
 * Un visual: un lienzo y cómo se mueve con el sonido.
 *
 * Para añadir otro basta con escribirlo con esta forma y ponerlo en la lista
 * de `index.ts`. Ninguno sabe de micros ni de discos: solo de sonido y color.
 */
export type Visual = {
  /** píxeles de verdad por cada punto de pantalla, como mucho */
  maxDpr: number;
  resize: (w: number, h: number, dpr: number) => void;
  frame: (s: Sound, inks: RGB[]) => void;
  dispose: () => void;
};
export type MakeVisual = (canvas: HTMLCanvasElement, calm: boolean) => Visual;
