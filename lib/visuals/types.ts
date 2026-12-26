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
  /** segundos que lleva sonando: en silencio se para, y el dibujo se queda quieto */
  time: number;
};

/**
 * Lo que hay puesto, listo para pintar. Todo puede faltar: al abrir no suena
 * nada, y de una canción reconocida puede no haber portada.
 */
export type OnStage = {
  /** la portada, lo más grande que la haya */
  cover: HTMLImageElement | null;
  /** la galleta de la cara que suena, de frente y con su agujero */
  label: HTMLCanvasElement | null;
  /** se sabe qué suena; si no, la galleta es una en blanco */
  known: boolean;
};

/**
 * Un visual: un lienzo y cómo se mueve con el sonido.
 *
 * Para añadir otro basta con escribirlo con esta forma y ponerlo en la lista
 * de `index.ts`. Ninguno sabe de micros ni de catálogos: solo de sonido, de color y,
 * si le hace falta, de las dos imágenes de lo que hay puesto.
 */
export type Visual = {
  /** píxeles de verdad por cada punto de pantalla, como mucho */
  maxDpr: number;
  resize: (w: number, h: number, dpr: number) => void;
  frame: (s: Sound, inks: RGB[]) => void;
  /** solo el que enseña el disco: lo que hay puesto, y otra vez cada vez que cambia */
  stage?: (on: OnStage) => void;
  dispose: () => void;
};
export type MakeVisual = (canvas: HTMLCanvasElement, calm: boolean) => Visual;
