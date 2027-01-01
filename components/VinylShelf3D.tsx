"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { forwardRef, memo, Suspense, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { useReducedMotion } from "framer-motion";
import type { Vinyl } from "@/lib/types";
import { COVER_RETRY_MS, coverFor } from "@/lib/cover";
import { glide, glideMs, NEARLY, nearestSpot, type Motion } from "@/lib/shelf-glide";
import { ACQUIRE, acquireAt } from "@/lib/acquire-motion";
import { gapShift, landing } from "@/lib/shelf-gap";
import SleeveDust, { type Dust } from "@/components/shelf/SleeveDust";
import { hasWebGL, markWebGLLost } from "@/lib/webgl";
import ErrorBoundary from "@/components/ui/ErrorBoundary";

// ---------------- shared texture cache + edge-colour sampler ----------------
// Loads the cover image once, returns the three.js Texture AND samples the
// average colour of the outer border so the sleeve's edges can be tinted to
// blend with the printed cover.
type LoadedCover = { texture: THREE.Texture; edgeColor: string };
const TEXTURE_CACHE = new Map<string, Promise<LoadedCover>>();

function sampleEdgeColor(img: HTMLImageElement): string {
  try {
    const SIZE = 48;
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "#888";
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    const data = ctx.getImageData(0, 0, SIZE, SIZE).data;
    let r = 0,
      g = 0,
      b = 0,
      n = 0;
    // sample the outermost 2-pixel ring on each side
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const onEdge = x < 2 || x >= SIZE - 2 || y < 2 || y >= SIZE - 2;
        if (!onEdge) continue;
        const i = (y * SIZE + x) * 4;
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n++;
      }
    }
    r = Math.round(r / n);
    g = Math.round(g / n);
    b = Math.round(b / n);
    const hex = (v: number) => v.toString(16).padStart(2, "0");
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  } catch {
    return "#888";
  }
}


function loadImageOnce(url: string): Promise<LoadedCover> {
  return new Promise<LoadedCover>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const texture = new THREE.Texture(img);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      const edgeColor = sampleEdgeColor(img);
      resolve({ texture, edgeColor });
    };
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

/**
 * One load per cover for the whole session — but only a load that worked.
 *
 * The cache used to keep the rejected promise too, so a cover that failed
 * once (a tunnel, a lift) never came back until a reload. Now a failure is
 * retried a couple of times with a growing wait, and if it still fails it
 * leaves the cache, so the next sleeve that asks for it tries again.
 */
function loadTextureCached(url: string): Promise<LoadedCover> {
  const hit = TEXTURE_CACHE.get(url);
  if (hit) return hit;
  const attempt = (n: number): Promise<LoadedCover> =>
    loadImageOnce(url).catch((e) => {
      if (n >= COVER_RETRY_MS.length) throw e;
      return new Promise<LoadedCover>((resolve, reject) => {
        setTimeout(() => attempt(n + 1).then(resolve, reject), COVER_RETRY_MS[n]);
      });
    });
  const p = attempt(0).catch((e) => {
    if (TEXTURE_CACHE.get(url) === p) TEXTURE_CACHE.delete(url);
    throw e;
  });
  TEXTURE_CACHE.set(url, p);
  return p;
}

/** Bajar las portadas antes de enseñar la estantería: aparece entera y no a huecos. */
export const warmCovers = (vinilos: Vinyl[]) => Promise.allSettled(vinilos.map((v) => loadTextureCached(coverFor(v))));

/** Un muelle sin rebote: sale despacio y llega despacio, aunque cambie el destino a medias. */
type Spring = { at: number; v: number };
function ease(s: Spring, to: number, w: number, delta: number) {
  // a trozos pequeños: un fotograma tarde no da un salto
  for (let left = Math.min(delta, 0.1); left > 0; left -= 0.008) {
    const dt = Math.min(left, 0.008);
    s.v += (w * w * (to - s.at) - 2 * w * s.v) * dt;
    s.at += s.v * dt;
  }
  if (Math.abs(to - s.at) < 0.0004 && Math.abs(s.v) < 0.0004) Object.assign(s, { at: to, v: 0 });
}
/** al llenarse: desde dónde suben y cuánto esperan */
const GROW = { below: 3.4, room: 0.28, stagger: 0.09 };

// ---------------- easing helpers ----------------
const EASINGS = {
  linear: (x: number) => x,
  easeInCubic: (x: number) => x * x * x,
  easeOutCubic: (x: number) => 1 - Math.pow(1 - x, 3),
  easeInOutCubic: (x: number) =>
    x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  easeOutQuart: (x: number) => 1 - Math.pow(1 - x, 4),
  easeOutQuint: (x: number) => 1 - Math.pow(1 - x, 5),
  easeInOutQuart: (x: number) =>
    x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2,
  easeOutBack: (x: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
} as const;
type EasingName = keyof typeof EASINGS;

/**
 * Cuánto ha llegado (0–1) la funda que está a `away` discos del centro.
 * Mientras no es 1 está más abajo y con menos luz.
 */
export type Arrival = { current: ((away: number) => number) | null };
/** desde cuánto más abajo llegan: en la rueda del teléfono, menos, que se ven enteras */
const ARRIVE_FROM = { row: 1.7, wheel: 1.2 };

type Props = {
  vinilos: Vinyl[];
  /** quien presenta la estantería lleva la entrada; sin ello, está ya puesta */
  arrival?: Arrival;
  onOpen: (v: Vinyl) => void;
  onActiveChange?: (v: Vinyl) => void;
  /** reports how wide the centred cover actually is, so the page can keep its
   *  side panels clear of it at any viewport */
  onCoverHalfWidth?: (px: number) => void;
  /**
   * Wallpaper mode: the shelf drifts on its own and answers to nothing.
   *
   * No wheel, no drag, no keys, no hover, no clicks — the landing puts this
   * behind its own content, and a background that steals the scroll or lifts a
   * sleeve under the cursor stops being a background.
   */
  ambient?: boolean;
  /**
   * The same rack, stood on its end.
   *
   * A phone is the wrong shape for a row you walk along and the wrong grip:
   * the thumb travels up and down. So the wheel turns vertically, the camera
   * climbs above the strip and looks down at it, and every sleeve lies face-up
   * in a pile with its printed edge toward you — the way records sit when you
   * take them out of the rack. Nothing else changes: same boxes, same spines,
   * same cardboard, same single number driving the whole thing.
   */
  vertical?: boolean;
  /**
   * Live overrides for the light rig, for tuning it on the device it is for.
   *
   * Lighting a scene by editing numbers, rebuilding and looking again is how
   * you end up with a rack that is right on a laptop and burnt out on a phone
   * — which is exactly what happened. With this the values can be dragged
   * where they are actually seen. It is passed only by the tuning panel, and
   * the panel only exists behind a query parameter.
   */
  rig?: Partial<LightRig>;
  /** records per second of drift in ambient mode */
  drift?: number;
  /**
   * Una estantería que se llena mientras se mira: cada disco sube desde abajo a
   * su sitio y los demás se apartan. En el centro queda `at`. No da la vuelta ni
   * atiende al ratón. Los de `sinking` se van por donde entraron.
   */
  growing?: { sinking: ReadonlySet<string>; at?: string };
  /** el color de detrás, cuando no es el de la aplicación */
  ground?: string;
  /** en un hueco que no es la pantalla: de cerca, y a la altura que se diga; por abajo se sale */
  inset?: number;
  /**
   * The handle, offered as a prop as well as through the ref.
   *
   * This component is loaded with next/dynamic so a phone never downloads the
   * 3D engine — and next/dynamic does not forward refs. The ref silently
   * stayed null, so goTo/open/close did nothing and clicking a sleeve stopped
   * opening it: no error, no warning, just a shelf that had quietly become
   * scenery. A plain prop crosses that boundary.
   */
  handleRef?: { current: VinylShelfHandle | null };
  /**
   * There is no 3D here: no WebGL, the context could not be created, or the
   * system took it back. Called once, so the page can switch to a view that
   * reads — the grid — instead of leaving a black rectangle where the shelf
   * was. Without it the shelf simply draws `fallback`.
   */
  onUnavailable?: () => void;
  /** la estantería ya ha pintado: lo que la tapaba puede irse */
  onDrawn?: () => void;
  /** what stands where the canvas would have been; the bare ground if omitted */
  fallback?: ReactNode;
};

/** la posición (en discos) y si el de delante está abierto */
type ShelfPlace = { at: number; open: boolean };
const START: ShelfPlace = { at: 0, open: false };

type SceneProps = Omit<Props, "onUnavailable" | "onDrawn" | "fallback"> & {
  /** se ha perdido el contexto: dónde estaba el estante, para volver ahí */
  onContextLost: (at: ShelfPlace) => void;
  /** dónde arranca: el principio, o donde estaba el lienzo que se perdió */
  startAt?: ShelfPlace;
  /** el primer fotograma con los discos ya pintados */
  onFirstFrame?: () => void;
};

/** Everything about the light that is worth arguing over. */
export type LightRig = {
  ambient: number;
  keyX: number;
  keyY: number;
  keyZ: number;
  keyIntensity: number;
  fillX: number;
  fillY: number;
  fillZ: number;
  fillIntensity: number;
  /** the whole image, up or down: the last stop before the highlights clip */
  exposure: number;
  /** matte sleeve or gallery glass */
  coverRoughness: number;
};

export type VinylShelfHandle = {
  goTo: (idx: number) => void;
  next: () => void;
  prev: () => void;
  /**
   * Lleva el disco al centro y lo abre. Devuelve los milisegundos que tarda en
   * llegar, para que lo que sale alrededor espere lo mismo. `now` se salta el
   * camino: cuando la estantería aún no se ha visto, no hay de dónde venir.
   */
  open: (idx: number, now?: boolean) => number;
  /** el disco abierto ha cambiado de sitio en la lista: seguir delante de él, sin viaje. Dice si se ha movido */
  follow: (idx: number) => boolean;
  close: () => void;
  /**
   * El disco se deshace, la estantería se cierra y `onSettled` avisa de que ya
   * se puede quitar de la lista: hasta entonces hay que dejarlo en ella. Al
   * quitarlo, los de al lado cierran el hueco.
   */
  leave: (what: { id: string; idx: number; how?: Exit; wait?: number; onSettled: () => void }) => boolean;
  /** no se ha guardado: el que se iba se queda donde estaba */
  stay: (id: string) => void;
};

/** cómo se va un disco: deshecho en polvo (se quita) o hacia arriba, entero (se consigue) */
export type Exit = "dust" | "rise";

/** el disco que se va. `gone`: su funda ya no se dibuja, está el polvo */
type Leaving = {
  id: string;
  how: Exit;
  /** cuándo ha empezado a subir */
  rising: number | null;
  idx: number;
  from: number;
  onSettled: () => void;
  asked: boolean;
  gone: number | null;
  told: boolean;
};
/** los de al lado, de camino a cerrar el hueco */
type Gap = { at: number; tail: boolean; every: number; from: number };

/** lo que tarda una portada en deshacerse, y cuándo empieza a volver el resto */
const DUST_MS = 1500;
/* con el disco abierto antes: la tira tarda en asomar, y esperando al polvo la
   pantalla se quedaba en negro */
const RETURN_AT = { open: 0.16, closed: 0.5 };
const GAP_MS = 760;
/** después de conseguir uno se vuelve antes: la celebración ya ha sido la pausa */
const QUICK_RETURN_MS = 620;
const STAYS = acquireAt(0);

/** de camino al centro para abrirse; `sleeve` es la funda que se ha tocado */
type Glide = { speed: number; sleeve: number | null };



const SLEEVE_W = 3;
const SLEEVE_H = 3;
const BACKGROUND = "#0a0a0a";
// reveal: each sleeve fades + rises into place once its cover has decoded,
// staggered outwards from the centre of the shelf.
const REVEAL_MS = 560;
/** dos contextos perdidos en este tiempo: el teléfono no puede con el 3D */
const LOSS_WINDOW_MS = 30_000;
const REVEAL_STAGGER_MS = 38;
const REVEAL_STAGGER_MAX = 300;


/**
 * The spine, printed.
 *
 * In a real crate you do not read covers — you read spines, because that is all
 * a shelved record shows you. Ours were a flat sliver of colour sampled from
 * the artwork, which looked right and said nothing, so the row of sleeves
 * behind the centred one carried no information at all.
 *
 * Drawn on a canvas rather than with 3D text: a spine is ink on cardboard, not
 * a geometry, and one 2048×128 texture costs a fraction of what a glyph mesh
 * per record would. The canvas is tall and narrow to match the face it lands
 * on — the box's px/nx faces are height × thickness — and the type is rotated
 * so it reads bottom-to-top, which is the convention on European pressings and
 * the way a head tilts at a shelf.
 *
 * The ink colour is derived from the sampled edge rather than fixed: a cream
 * sleeve needs dark type and a black one needs light, and guessing wrong makes
 * the text vanish exactly where it mattered.
 */
const spineTextureCache = new Map<string, THREE.CanvasTexture>();

/** cuántos estantes hay montados a la vez (la portada y la app se cruzan) */
let shelvesMounted = 0;

/**
 * Al salir el último estante, se suelta lo que pesaba.
 *
 * Cada lomo es un lienzo de 4096 px de largo que se quedaba en memoria toda la
 * sesión, y las texturas seguían apuntando a cada contexto ya cerrado. Los
 * lomos se vuelven a dibujar al entrar; las portadas se conservan (volverían a
 * aparecer de una en una) y solo se despegan del contexto que se va.
 */
function useReleaseTextures() {
  useEffect(() => {
    shelvesMounted += 1;
    return () => {
      shelvesMounted -= 1;
      if (shelvesMounted === 0) releaseTextures();
    };
  }, []);
}

function releaseTextures() {
  for (const tex of spineTextureCache.values()) tex.dispose();
  spineTextureCache.clear();
  // `dispose` no rompe nada si otro estante la usa: se vuelve a subir sola
  for (const cover of TEXTURE_CACHE.values()) {
    cover.then(({ texture }) => texture.dispose()).catch(() => {});
  }
}

/**
 * The app's own sans, not a guess at its name.
 *
 * next/font gives Inter a generated family (`__Inter_xxxx`) and exposes it as
 * a CSS variable. Asking a canvas for "Inter" therefore misses — unless the
 * machine happens to have Inter installed — and it silently falls back to
 * whatever the system offers, which is why the spines came out in a face
 * nobody chose. Reading the variable gets the real name.
 */
function appSans(): string {
  if (typeof window === "undefined") return "system-ui, sans-serif";
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-geist-sans")
    .trim();
  return v ? `${v}, system-ui, sans-serif` : "system-ui, sans-serif";
}

/**
 * A canvas draws with whatever is loaded at that instant, and web fonts arrive
 * after first paint — so a texture built too early is baked in the fallback
 * and never corrects itself. This flips once, and the sleeves rebuild.
 */
function useFontReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) return setReady(true);
    let alive = true;
    document.fonts.ready.then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

/**
 * Where the printing sits along the spine.
 *
 * Not centred: on a real sleeve the type sits above the middle, clear of the
 * shelf lip and closer to eye level. A fraction of the run, so it holds at any
 * sleeve size — flip the sign if it ends up below.
 */
const SPINE_SHIFT = 0.06;

function spineTexture(
  artist: string,
  title: string,
  edge: string,
  aspect: number,
  family: string,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const key = `${artist}|${title}|${edge}|${aspect.toFixed(2)}|${family}`;
  const hit = spineTextureCache.get(key);
  if (hit) return hit;

  // The canvas has to match the face it lands on or the glyphs are squeezed:
  // a 16:1 texture stretched across a 100:1 spine flattens the type to a sixth
  // of its width. Derived from the geometry rather than hardcoded, so it stays
  // right if the sleeve ever changes thickness.
  const LONG = 4096;
  const SHORT = Math.max(24, Math.round(LONG / aspect));
  const canvas = document.createElement("canvas");
  canvas.width = SHORT;
  canvas.height = LONG;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { bg, ink, halo } = spineInk(edge);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SHORT, LONG);

  ctx.translate(SHORT / 2, LONG / 2);
  ctx.rotate(-Math.PI / 2); // reads bottom-to-top, as European pressings do
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink;

  /**
   * One size for every spine on the shelf.
   *
   * Shrinking the type until a long title fitted meant every sleeve was set
   * differently — "Rumours" at full size beside "Dune: Part Two (Original
   * Motion Picture Soundtrack)" at half — and the same weight reads heavier
   * at a larger size, so the row looked like a mix of bold and light. A real
   * crate is printed at one size and the long names are the ones that get
   * abbreviated. Same here: fixed cap height, and what does not fit is cut.
   */
  const size = Math.round(SHORT * 0.52);
  ctx.font = `600 ${size}px ${family}`;
  ctx.letterSpacing = `${Math.max(1, Math.round(size * 0.06))}px`;

  const room = LONG - 220;
  const full = `${artist.toUpperCase()}   ·   ${title}`;
  let text = full;
  if (ctx.measureText(text).width > room) {
    // the artist survives whole; the title is what gives way
    let t = title;
    while (t.length > 4 && ctx.measureText(`${artist.toUpperCase()}   ·   ${t}…`).width > room) {
      t = t.slice(0, -1);
    }
    text = `${artist.toUpperCase()}   ·   ${t.trimEnd()}…`;
    // an artist so long there is no room for a title at all: keep the artist
    if (ctx.measureText(text).width > room) {
      let a = artist.toUpperCase();
      while (a.length > 4 && ctx.measureText(`${a}…`).width > room) a = a.slice(0, -1);
      text = `${a.trimEnd()}…`;
    }
  }

  // after the rotation, the run of the spine is this axis
  const x = LONG * SPINE_SHIFT;
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, size * 0.14);
  ctx.strokeStyle = halo;
  ctx.strokeText(text, x, 0);
  ctx.fillText(text, x, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  spineTextureCache.set(key, tex);
  return tex;
}

/**
 * Ink that can actually be read on this particular cardboard.
 *
 * Choosing black or white from a luminance threshold fails in the middle: a
 * mid-grey sleeve is far from both, and whichever you pick is roughly as
 * unreadable as the other. So the two candidates are compared by actual
 * contrast ratio, and when even the better one is too low, the spine itself is
 * pushed away from the ink until it isn't — the sampled colour is a starting
 * point, not a constraint. Legibility wins over fidelity to the sleeve.
 */
function spineInk(edge: string): { bg: string; ink: string; halo: string } {
  const hex = edge.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  let rgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0);

  // sRGB has to be linearised before luminance means anything
  const lum = (c: number[]) => {
    const [r, g, b] = c.map((v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: number, b: number) =>
    (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const scale = (c: number[], k: number) =>
    c.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));

  /**
   * Keep the ground out of the extremes before anything else.
   *
   * The spine is a lit surface in a 3D scene, and MeshStandardMaterial
   * multiplies the texture by the light hitting it. A pale sampled edge —
   * Dune's cream, say — arrives at the eye blown to near-white, and the
   * contrast so carefully computed here is destroyed after the fact by a lamp.
   * Holding the ground in a mid band leaves the lighting somewhere to go in
   * both directions, and keeps the sleeve's hue while doing it.
   */
  const L0 = lum(rgb);
  if (L0 > 0.34) rgb = scale(rgb, Math.sqrt(0.34 / L0));
  // Only near-black is lifted, and barely: a dark navy spine has all the
  // contrast it needs against light ink, and brightening it would just make
  // the shelf look like it had been washed.
  else if (L0 < 0.015) rgb = scale(rgb, 1.5);

  const dark = 0.02, light = 0.9;
  const useDark = ratio(lum(rgb), dark) >= ratio(lum(rgb), light);

  let guard = 0;
  while (ratio(lum(rgb), useDark ? dark : light) < 4.5 && guard++ < 24) {
    rgb = rgb.map((v) => (useDark ? Math.min(255, v + 8) : Math.max(0, v - 8)));
  }

  const toHex = (c: number[]) =>
    "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

  return {
    bg: toHex(rgb),
    ink: useDark ? "rgba(10,10,10,0.95)" : "rgba(250,248,244,0.95)",
    // A thin outline in the ground's own tone, pushed further from the ink.
    // Lighting can lift or crush the whole surface and the glyph still has an
    // edge, because the edge travels with it.
    halo: useDark
      ? "rgba(255,255,255,0.55)"
      : "rgba(0,0,0,0.6)",
  };
}

const VinylShelf3D = forwardRef<VinylShelfHandle, SceneProps>(function VinylShelf3D(
  {
    onContextLost,
    onFirstFrame,
    startAt = START,
    vinilos,
    onOpen,
    onActiveChange,
    onCoverHalfWidth,
    ambient = false,
    vertical = false,
    rig,
    drift = 0.09,
    growing,
    arrival,
    ground = BACKGROUND,
    inset,
    handleRef,
  },
  ref,
) {
  // animation tuning (fixed)
  const tuning = {
    openDuration: 1600,
    moveSplit: 0.45,
    flipOverlap: 0.4, // start the flip much earlier — overlaps most of the lift
    hoverSpring: 0.04,
    hoverLift: 0.08,
  };
  const moveEasing: EasingName = "easeInOutQuart";
  const flipEasing: EasingName = "easeInOutCubic";

  // fixed visual params
  const zoom = inset !== undefined ? 6.5 : 8;
  const camX = 0;
  const camY = 0.3;
  /**
   * Light comes from where the viewer is.
   *
   * The rack is lit from in front because that is where you stand. Leaning
   * over a pile, the same two lamps sit below the horizon and the near end of
   * the stack — the part closest to you — goes black. So in vertical they
   * climb with the camera and look down with it.
   */
  const base = vertical
    ? {
        /**
         * Lit like a room, not like a photo shoot.
         *
         * The rack's lamps are strong because a sleeve stood on edge shows you
         * almost nothing and needs the help. Lying open toward the camera it
         * shows you everything, and the same intensities blew the white covers
         * out to paper — the printing disappeared and the cardboard read as
         * plastic. Most of the light is ambient now, with one soft key from
         * above to keep the edges of the stack readable, and the second lamp
         * only fills the shadow it casts.
         */
        /**
         * Rebalanced, because the pile was reading dark.
         *
         * The grazing lamp from below stays and is the reason this shelf looks
         * like a stack of objects rather than a column of pictures — it catches
         * the printed edge of every sleeve and separates it from the one under
         * it. What was missing is anything actually lighting the *faces*: the
         * second lamp was a weak fill and the covers were being read almost
         * entirely by ambient, which is flat by definition and dark once ACES
         * has rolled it off.
         *
         * So the fill becomes a proper key from in front and above, the
         * grazing lamp keeps its job at a slightly higher level, and ambient
         * only fills the shadows rather than doing the work. Exposure comes up
         * with them; the tone mapping is filmic, so the extra light lands in
         * the roll-off instead of clipping — which is the difference between
         * brighter and burnt.
         */
        ambient: 0.9,
        // From below and to the right, which is not where a lamp goes and is
        // exactly why it works here: lighting a stack from above flattens the
        // top edges into the covers, and grazing it from underneath is what
        // separates one sleeve from the next.
        light1X: 4.5,
        light1Y: -12,
        light1Z: 8,
        light1Intensity: 1.9,
        // In front of the pile and above it: the lamp that actually prints the
        // covers. Closer to the camera than the old one so the light arrives
        // roughly along the line of sight and the artwork reads flat and true.
        light2X: -3.5,
        light2Y: 7,
        light2Z: 12,
        light2Intensity: 2.3,
      }
    : {
    ambient: 1.6,
    light1X: 2,
    light1Y: 0,
    light1Z: 14,
    light1Intensity: 4,
    light2X: -2,
    light2Y: 0,
    light2Z: 14,
    light2Intensity: 4,
      };

  const lights = {
    ambient: rig?.ambient ?? base.ambient,
    light1X: rig?.keyX ?? base.light1X,
    light1Y: rig?.keyY ?? base.light1Y,
    light1Z: rig?.keyZ ?? base.light1Z,
    light1Intensity: rig?.keyIntensity ?? base.light1Intensity,
    light2X: rig?.fillX ?? base.light2X,
    light2Y: rig?.fillY ?? base.light2Y,
    light2Z: rig?.fillZ ?? base.light2Z,
    light2Intensity: rig?.fillIntensity ?? base.light2Intensity,
  };
  /**
   * Looking down at a pile needs a wider lens than looking along a rack.
   *
   * A phone in portrait is 0.46 as wide as it is tall, and a 28° vertical
   * field of view leaves barely 13° across — at which point a 3-unit sleeve
   * has to be seventeen units away to fit, and the perspective flattens into
   * an elevation drawing. Widening the lens keeps the camera close enough for
   * the pile to have depth in it.
   */
  const fov = vertical ? 40 : 28;
  /**
   * The wheel.
   *
   * Every sleeve is glued by its bottom edge to the rim of a wheel whose axle
   * runs left to right behind the screen, and sticks out from it like the
   * paddle of a water wheel. The one at the top of the wheel stands up facing
   * you — that is the record you are on. Turning the wheel tips it over toward
   * you while the next one rises behind it.
   *
   * This is why it is not the pile it was a moment ago: on a wheel a sleeve's
   * angle and its position are not two things to keep in step, they are one
   * number. There is nothing to get out of sync because there is nothing to
   * sync.
   *
   * The radius is large on purpose. A small wheel is a carousel: the sleeves
   * splay out like a fan and you are looking at the mechanism. A large one is
   * nearly a straight line with a curve in it, which is what a stack of
   * records leaning against each other actually looks like.
   */
  const WHEEL_R = 9;
  /** distance along the rim from one sleeve to the next, in world units */
  const WHEEL_STEP = 1.5;
  /** every sleeve leans this much further forward than the rim does */
  const WHEEL_LEAN = 0.16;
  /** how far above the axle the camera sits, in radians */
  const CENITAL = 0.18;
  // horizontally the strip sits below the eye line so the covers read against
  // the empty top half; looking down at a pile there is no "below" to use
  const stripY = vertical ? 0 : inset ?? -1.1;
  const spacing = 0.45;
  const visibleX = 6;
  const fanStrength = 0.08;
  const maxOpen = 1.3;
  /**
   * Fog measured from where the camera actually is.
   *
   * Fixed distances were fine while the camera never moved; leaning over the
   * pile puts it eleven units out, which is past the old far plane — the whole
   * stack came out black. The haze still has to be there (it is what makes the
   * far end of the pile recede) so it travels with the camera instead.
   */
  const fogNear = vertical ? 9 : inset !== undefined ? 4.5 : 6;
  const fogFar = vertical ? 20 : inset !== undefined ? 9.5 : 11;
  // glossier than the cardboard sides so light catches highlights on the cover
  // Flat to the camera, the clearcoat highlight lands square in the middle of
  // the artwork; angled away on the rack it never does. So the pile gets a
  // duller finish — matte sleeve rather than gallery glass.
  /**
   * Glossy on the phone, satin on the desktop.
   *
   * The matte finish was a guess made to stop the covers blowing out; the real
   * cause was the exposure, and once that came down the sleeves could be as
   * shiny as the laminate they are printed on. Tuned on the device, with
   * ?luces=1.
   */
  /**
   * A sheen on the laminate, and why zero roughness had none.
   *
   * The pile was set to a roughness of 0 on the theory that a laminated sleeve
   * is glossy, and it came out looking matte — which is the opposite of what
   * the number says and is worth writing down. A perfectly smooth surface has
   * an infinitely tight specular lobe: lit by two directional lamps and no
   * environment to reflect, the highlight lands on almost no pixels at all and
   * you never see it. Roughening it very slightly spreads that lobe into a
   * soft band of light that actually crosses the cover as the stack turns.
   *
   * The reflectance goes up with it. A dielectric in three.js reflects 4% at
   * normal incidence, which is about right for uncoated paper and low for the
   * plastic film a sleeve is finished with; a little metalness buys the
   * difference without touching the diffuse, so the white covers stay printed
   * rather than blowing out again — that was the original bug here, and it was
   * the exposure rather than the finish.
   *
   * Both stay adjustable on the device with ?luces=1.
   */
  const coverRoughness = rig?.coverRoughness ?? (vertical ? 0.14 : 0.35);
  const coverMetalness = vertical ? 0.05 : 0.05;
  const cardboardRoughness = 0.9;
  // A real LP sleeve is about 5mm across a 315mm face — roughly 1 in 63. This
  // was 1 in 100, thinner than any record ever pressed, which left the spine
  // too narrow to print anything legible on.
  /**
   * The pile is thicker than the rack, and it is not a lie about the object.
   *
   * A sleeve in a rack is seen along its spine, where 5mm on a 315mm face is
   * exactly right and any more reads as a box set. Lying in a pile you see the
   * edge almost flat on, foreshortened to a couple of pixels, and at the real
   * ratio the cardboard disappears — the stack turns back into stacked
   * photographs. The extra is buying back what the viewing angle takes away.
   */
  const thickness = vertical ? 0.085 : 0.05;

  // scroll target in INDEX space (floating-point). At t=0, item 0 is at x=0.
  const target = useRef(startAt.at);
  const current = useRef(startAt.at);
  const [active, setActive] = useState(() => {
    const N = Math.max(1, vinilos.length);
    return ((startAt.at % N) + N) % N;
  });
  /**
   * The two halves of a gesture that keeps going after the finger stops.
   *
   * `dragging` means the shelf is attached to a thumb and must follow it
   * exactly — any smoothing there is felt as lag, because you can see the
   * distance between your finger and the thing it is supposedly holding.
   * `velocity` is what is left when you let go, in records per second, and it
   * is what the frame loop spends down against friction.
   */
  const dragging = useRef(false);
  const velocity = useRef(0);
  /**
   * «Reduce motion» in the system: the shelf stays 3D, but nothing moves that
   * the finger did not move. No glide after letting go — a drag lands on the
   * next record in its direction and stops — and the wallpaper does not drift.
   */
  const reduceMotion = useReducedMotion() === true;
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  // open state — 0 = closed (carousel), 1 = fully opened (cover face-on)
  const openTarget = useRef(startAt.open ? 1 : 0);
  const openProgress = useRef(startAt.open ? 1 : 0);
  const [openIdx, setOpenIdx] = useState<number | null>(startAt.open ? active : null);
  const gliding = useRef<Glide | null>(null);
  /** la funda que se acaba de tocar, y el sitio en el que se ve */
  const picked = useRef<{ sleeve: number; at: number } | null>(null);
  /** abierta o abriéndose: la tira no atiende a la rueda, al dedo ni a las flechas */
  const busy = () => openTarget.current > 0 || gliding.current !== null;



  const leavingRef = useRef<Leaving | null>(null);
  const gapRef = useRef<Gap | null>(null);
  const [dust, setDust] = useState<Dust | null>(null);
  /** ocupada: abierta, o despidiendo un disco */
  const held = useCallback(
    () => openTarget.current > 0 || gliding.current !== null || leavingRef.current !== null,
    [],
  );

  const LOOP_THRESHOLD = 8;
  const goToIdx = (idx: number) => {
    if (openTarget.current > 0) gliding.current = null;
    const N = lengthRef.current;
    if (N <= LOOP_THRESHOLD) {
      target.current = Math.max(0, Math.min(N - 1, idx));
      return;
    }
    const cur = target.current;
    const curMod = ((cur % N) + N) % N;
    const delta = ((idx - curMod + N + N / 2) % N) - N / 2;
    target.current = cur + delta;
  };

  const stepTarget = (dir: 1 | -1) => {
    if (openTarget.current > 0) gliding.current = null;
    const N = lengthRef.current;
    const next = Math.round(target.current) + dir;
    target.current = N <= LOOP_THRESHOLD ? Math.max(0, Math.min(N - 1, next)) : next;
  };

  // handleRef wins when it is there: through next/dynamic it is the only one
  // that actually arrives
  useImperativeHandle(
    handleRef ?? ref,
    () => ({
      goTo: (idx: number) => {
        if (!leavingRef.current) goToIdx(idx);
      },
      next: () => {
        if (!leavingRef.current) stepTarget(1);
      },
      prev: () => {
        if (!leavingRef.current) stepTarget(-1);
      },
      leave: ({ id, idx, how = "dust", wait = 0, onSettled }) => {
        if (leavingRef.current || lengthRef.current === 0) return false;
        velocity.current = 0;
        gliding.current = null;
        goToIdx(idx);
        leavingRef.current = {
          id,
          idx,
          how,
          rising: null,
          from: performance.now() + wait,
          onSettled,
          asked: false,
          gone: null,
          told: false,
        };
        return true;
      },
      stay: (id) => {
        if (leavingRef.current?.id !== id) return;
        leavingRef.current = null;
        openTarget.current = 0;
      },
      open: (idx: number, now = false) => {
        const touched = picked.current;
        picked.current = null;
        const N = lengthRef.current;
        // en una lista corta la misma funda sale varias veces: va la que se ha
        // tocado, no la copia que quede más cerca
        const mine = touched && ((touched.at % N) + N) % N === idx ? touched : null;
        if (mine) target.current = mine.at;
        else goToIdx(idx);
        velocity.current = 0;
        setOpenIdx(idx);
        setActive(idx);
        const far = Math.abs(target.current - current.current);
        if (now || reduceMotionRef.current || openTarget.current > 0 || far <= NEARLY) {
          gliding.current = null;
          openTarget.current = 1;
          return 0;
        }
        gliding.current = { speed: 0, sleeve: mine?.sleeve ?? null };
        return glideMs(far);
      },
      follow: (idx: number) => {
        if (openTarget.current === 0 && !gliding.current) return false;
        const N = lengthRef.current;
        if (((Math.round(target.current) % N) + N) % N === idx) return false;
        goToIdx(idx);
        gliding.current = null;
        openTarget.current = 1;
        current.current = target.current;
        velocity.current = 0;
        setOpenIdx(idx);
        setActive(idx);
        return true;
      },
      close: () => {
        gliding.current = null;
        openTarget.current = 0;
        setOpenIdx(null);
      },
    }),
    // todo lo que usa va por refs (lengthRef, target): el asa no envejece
    [],
  );

  const containerRef = useRef<HTMLDivElement>(null);
  // keep the latest list length in a ref so the input handlers (mounted once
  // on first effect) always read the up-to-date value after a collection
  // switch or vinyls add/remove.
  const lengthRef = useRef(vinilos.length);
  useEffect(() => {
    lengthRef.current = vinilos.length;
    // also clamp any in-flight scroll position into the new range so a
    // collection change can't leave the carousel pointing at empty space
    if (vinilos.length > 0 && vinilos.length <= 8) {
      target.current = Math.max(0, Math.min(vinilos.length - 1, target.current));
      current.current = Math.max(0, Math.min(vinilos.length - 1, current.current));
    }
  }, [vinilos.length]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || ambient) return;

    const clampToList = (v: number) => {
      const N = lengthRef.current;
      if (N > LOOP_THRESHOLD) return v;
      return Math.max(0, Math.min(N - 1, v));
    };

    // The shelf must never come to rest between two records: after the last
    // wheel event it magnetises to the nearest one, like a detented dial.
    let snapTimer: ReturnType<typeof setTimeout> | null = null;
    const snapToNearest = () => {
      snapTimer = null;
      if (held()) return;
      target.current = clampToList(Math.round(target.current));
    };
    const scheduleSnap = () => {
      if (snapTimer) clearTimeout(snapTimer);
      snapTimer = setTimeout(snapToNearest, 90);
    };

    // con el buscador o una hoja encima, la estantería no se entera de nada
    const covered = () => {
      const { searchOpen, sheetOpen } = document.body.dataset;
      return Boolean(searchOpen || sheetOpen);
    };

    const onWheel = (e: WheelEvent) => {
      if (covered()) return;
      const t = e.target as HTMLElement | null;
      if (!t) return;
      const tag = t.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      // let scrolling pass through inside any overlay that opts in
      if (t.closest("[data-scrollable]")) return;
      if (held()) return;
      e.preventDefault();
      const delta = vertical
        ? e.deltaY
        : Math.abs(e.deltaX) > Math.abs(e.deltaY)
          ? e.deltaX
          : e.deltaY;
      target.current = clampToList(target.current + delta * 0.005);
      scheduleSnap();
    };
    // attach to window so overlays / backdrops don't block scrolling
    window.addEventListener("wheel", onWheel, { passive: false });

    // drag: listen pointerdown on el (so we only start drag inside the shelf),
    // but pointermove/up on window so we don't capture/intercept the pointer
    // and r3f can still receive its synthesized click events on the canvas.
    let startX = 0;
    let startT = 0;
    let moved = false;
    // the axis the strip runs along is the axis the finger works on
    const axisOf = (e: PointerEvent) => (vertical ? e.clientY : e.clientX);
    let lastPos = 0;
    let lastAt = 0;
    const onDown = (e: PointerEvent) => {
      if (held()) return; // no drag while opened
      dragging.current = true;
      velocity.current = 0; // catching a moving shelf stops it, like a list
      /**
       * And catching it takes hold of where the shelf IS.
       *
       * This was the jump. `target` runs ahead of what you can see — that gap
       * is the smoothing — so grabbing a moving shelf and dragging from the
       * target meant the first pixel of the drag teleported the strip by the
       * whole distance it had left to travel. Pinning the target to the
       * current position first makes the grab silent, which is what a finger
       * landing on a moving list does.
       */
      target.current = current.current;
      moved = false;
      startX = axisOf(e);
      startT = target.current;
      lastPos = startX;
      lastAt = performance.now();
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging.current) return;
      const now = performance.now();
      const pos = axisOf(e);
      const dt = (now - lastAt) / 1000;
      if (dt > 0.001) {
        // Records per second, low-passed. A raw sample is one frame of noise —
        // fingers do not move smoothly and the last one before release is
        // usually the worst of them, which is exactly the one a naive
        // implementation would throw with.
        const raw = ((pos - lastPos) * (vertical ? 1 : -1) * 0.01) / dt;
        // heavier averaging, and a ceiling: a flick that crosses the screen in
        // three frames should move the shelf a long way, not send it to a
        // record nobody chose
        // the ceiling is high enough that a real flick is never clipped, and
        // there only to stop a single freak sample from launching the shelf
        velocity.current = Math.max(-22, Math.min(22, velocity.current * 0.76 + raw * 0.24));
        lastPos = pos;
        lastAt = now;
      }
      const dx = pos - startX;
      // A finger is not a mouse. Four pixels is a steady hand on a trackpad and
      // an ordinary tap on glass, so on touch that threshold turned taps into
      // drags and threw the click away.
      if (Math.abs(dx) > (e.pointerType === "touch" ? 10 : 4)) moved = true;
      // The records go where the finger goes. Dragging down on a rack pulls
      // the row rightwards past you, which is why the horizontal sign is
      // negative; dragging down on a pile pushes the pile down, and inverting
      // that is the difference between holding an object and operating a
      // control.
      target.current = clampToList(startT + (vertical ? dx : -dx) * 0.01);
    };
    const onUp = () => {
      if (!dragging.current) return;
      dragging.current = false;
      // A throw carries on; a tap does not. Anything slower than this is a
      // hand coming to rest, and honouring it would drift the shelf under a
      // finger that had stopped meaning it.
      if (moved && reduceMotionRef.current) {
        // step, do not glide: at least one record in the direction of the drag
        velocity.current = 0;
        const travelled = target.current - startT;
        let next = Math.round(target.current);
        if (next === Math.round(startT) && Math.abs(travelled) > 0.15) next += Math.sign(travelled);
        target.current = clampToList(next);
      } else if (!moved || Math.abs(velocity.current) < 0.6) {
        velocity.current = 0;
        target.current = clampToList(Math.round(target.current));
      }
      if (!moved) return;
      /**
       * Swallow the click a drag leaves behind — and always take the trap back
       * out again.
       *
       * This listener used to be removed only when a click actually arrived.
       * A drag that ends over nothing — or one the browser decides not to
       * follow with a click at all, which on touch is most of them — left it
       * armed, and it ate the *next* tap instead. Which is why a record had to
       * be tapped twice: the first tap was paying off a debt from the last
       * gesture.
       */
      const stop = (ev: Event) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener("click", stop, { capture: true, once: true });
      // and if no click ever comes, the trap disarms itself
      setTimeout(() => window.removeEventListener("click", stop, true), 350);
    };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    const onKey = (e: KeyboardEvent) => {
      if (held() || covered()) return;
      // en un campo, las flechas mueven el cursor del texto
      if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? "")) return;
      const fwd = vertical ? "ArrowDown" : "ArrowRight";
      const back = vertical ? "ArrowUp" : "ArrowLeft";
      if (e.key === fwd) target.current = clampToList(Math.round(target.current) + 1);
      else if (e.key === back) target.current = clampToList(Math.round(target.current) - 1);
    };
    window.addEventListener("keydown", onKey);

    return () => {
      if (snapTimer) clearTimeout(snapTimer);
      window.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [ambient, vertical, held]);

  useEffect(() => {
    onActiveChange?.(vinilos[active]);
  }, [active, vinilos, onActiveChange]);

  /**
   * Una sola exposición para el `gl` del lienzo y para <Exposure>.
   *
   * Eran dos números: 0.95 en el `gl` (el de «Light the pile properly») y un
   * 0.64 de antes que se quedó en <Exposure>. Con @react-three/fiber 8 el `gl`
   * se volvía a aplicar en cada render del lienzo y el 0.64 no duraba un
   * fotograma; con la 9 solo se aplica cuando cambia, y el estante salía un
   * quinto más oscuro. El que se ve en producción es este.
   */
  const exposure = rig?.exposure ?? (vertical ? 0.95 : 1.2);

  return (
    <div
      ref={containerRef}
      /**
       * The parent's box, never the viewport's.
       *
       * This was `h-screen w-screen` — 100vh — inside a parent that is already
       * `fixed inset-0`. Two different answers to the same question, and on
       * iOS they disagree: in a standalone window `100vh` is resolved against a
       * viewport that has not always settled at launch, so the canvas came out
       * taller or shorter than the box holding it and left a band of ground
       * colour at the foot of the screen. Inheriting the parent cannot be
       * wrong, because the parent is the thing being filled.
       *
       * pinch-zoom, not none: one finger is still ours (no panning, so the
       * drag gets every pointer event), but two fingers belong to the person.
       * With none, somebody who had zoomed in elsewhere and came back here
       * could not zoom out again over the whole screen. A pinch cancels the
       * drag through the pointercancel listener, like any interrupted touch.
       */
      className="relative h-full w-full select-none touch-pinch-zoom"
      style={{ cursor: ambient ? "default" : "grab", pointerEvents: ambient ? "none" : undefined }}
    >
      <Canvas
        // wallpaper doesn't earn retina pixels, and this runs every frame
        // behind someone's landing page
        /**
         * The wallpaper gets the same resolution as the shelf it is a picture
         * of.
         *
         * It ran at dpr 1 because it is decoration and decoration should be
         * cheap — and on a Retina screen that halves the render, which every
         * part of this scene survives except one: the spine. The printing is
         * the finest thing here, type set on a strip a few pixels wide, and at
         * half resolution it dissolves into a smear. The landing was showing
         * blank cardboard where the app shows the names, which is the one
         * detail that makes a row of sleeves read as a record collection
         * rather than as coloured boxes.
         */
        dpr={[1, 1.5]}
        gl={{
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: exposure,
          powerPreference: "high-performance",
          antialias: true,
        }}
        /**
         * The context can be taken away after it was given: iOS does it to a
         * page in the background that holds too many textures, and the
         * canvas comes back black with no way out. Listening is the only way
         * to know — the scene itself never hears about it.
         */
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          canvas.addEventListener("webglcontextlost", () => {
            /* Salir de la estantería también suelta el contexto: al desmontar,
               react-three-fiber lo devuelve a propósito y este mismo aviso
               llega medio segundo después, con el lienzo ya fuera de la
               página. Tomarlo por una avería apagaba el 3D hasta recargar:
               volver a Colección era una pantalla vacía, y elegir un disco en
               la cuadrícula no abría nada. */
            if (!canvas.isConnected) return;
            onContextLost({ at: Math.round(target.current), open: busy() });
          });
        }}
      >
        {/* Standing in front of a rack, or leaning over a pile. 46° is the
            angle at which a stack still reads as a stack: flatter and the
            covers are hidden behind each other, steeper and the printed edges
            — the only thing you can read while they are stacked — disappear. */}
        {/* Standing in front of a rack, or leaning over a pile. The distance
            is not a taste decision: it is whatever puts a sleeve across most
            of the screen at this lens and this aspect, so the shelf fills a
            phone the same way it fills a desktop. */}
        <PerspectiveCamera makeDefault position={[camX, camY, zoom]} fov={fov} />
        <color attach="background" args={[ground]} />
        {/* the gl prop only lands when the context is created, so exposure has
            to be pushed in again whenever it changes */}
        <Exposure value={exposure} />
        <FogRig openProgressRef={openProgress} near={fogNear} far={fogFar} color={ground} />
        <ambientLight intensity={lights.ambient} />
        <AnimatedLight
          openProgressRef={openProgress}
          fromPos={[lights.light1X, lights.light1Y, lights.light1Z]}
          fromIntensity={lights.light1Intensity}
          toPos={[2, 0, 14]}
          toIntensity={0}
        />
        <AnimatedLight
          openProgressRef={openProgress}
          fromPos={[lights.light2X, lights.light2Y, lights.light2Z]}
          fromIntensity={lights.light2Intensity}
          toPos={[-7.5, 0.5, 14]}
          toIntensity={2}
        />
        {/**
         * The rim, and the only light here that is not adjustable.
         *
         * Behind and above the pile, aimed back at the camera. It touches
         * nothing but the top edges of the sleeves and the sliver of cardboard
         * under each one, which is exactly what stops a stack of dark covers
         * from dissolving into a black screen — the thing that makes the 3D
         * read as 3D rather than as a flat collage.
         *
         * Fixed rather than exposed in the light lab because it is structural:
         * there is no version of this scene that is better without it, and a
         * panel with five sliders is a panel nobody finishes tuning.
         */}
        {vertical && <directionalLight position={[0, 7, -9]} intensity={1.35} />}

        <CameraRig
          openProgressRef={openProgress}
          baseZ={zoom}
          fov={fov}
          vertical={vertical}
          cenital={CENITAL}
          onCoverHalfWidth={onCoverHalfWidth}
        />

        <Suspense fallback={null}>
          <Strip
            ambient={ambient}
            draggingRef={dragging}
            velocityRef={velocity}
            vertical={vertical}
            wheelR={WHEEL_R}
            wheelStep={WHEEL_STEP}
            wheelLean={WHEEL_LEAN}
            drift={reduceMotion ? 0 : drift}
            growing={growing}
            arrival={arrival}
            ground={ground}
            vinilos={vinilos}
            targetRef={target}
            currentRef={current}
            openTargetRef={openTarget}
            glidingRef={gliding}
            pickedRef={picked}
            openProgressRef={openProgress}
            onSettle={setActive}
            leavingRef={leavingRef}
            gapRef={gapRef}
            onDust={setDust}
            reduceMotion={reduceMotion}
            onClick={onOpen}
            stripY={stripY}
            spacing={spacing}
            visibleX={visibleX}
            fanStrength={fanStrength}
            maxOpen={maxOpen}
            thickness={thickness}
            coverRoughness={coverRoughness}
            coverMetalness={coverMetalness}
            cardboardRoughness={cardboardRoughness}
            openDuration={tuning.openDuration}
            moveSplit={tuning.moveSplit}
            flipOverlap={tuning.flipOverlap}
            moveEasing={moveEasing}
            flipEasing={flipEasing}
            hoverSpring={tuning.hoverSpring}
            hoverLift={tuning.hoverLift}
          />
          {dust && (
            <SleeveDust
              key={dust.key}
              dust={dust}
              side={SLEEVE_W}
              depth={thickness / 2}
              ms={DUST_MS}
              onReady={() => {
                if (leavingRef.current) leavingRef.current.gone = performance.now();
              }}
              onEnd={() => setDust(null)}
            />
          )}
          {/* dentro del mismo Suspense: solo cuenta cuando la tira ya está */}
          {onFirstFrame && <FirstFrame onFrame={onFirstFrame} />}
        </Suspense>
      </Canvas>
    </div>
  );
});

/**
 * The shelf, or something that reads in its place.
 *
 * Never «Application error»: WebGL is asked for before the canvas exists, the
 * canvas sits inside its own error wall, and a context lost mid-session takes
 * the scene down quietly. In every one of those cases the page is told
 * (`onUnavailable`) so it can show the records another way.
 */
const SafeShelf = forwardRef<VinylShelfHandle, Props>(function SafeShelf(
  { onUnavailable, onDrawn, fallback, ...props },
  ref,
) {
  // the component is only ever loaded in the browser (next/dynamic, ssr:false)
  const [ok, setOk] = useState(() => hasWebGL());

  const unavailableRef = useRef(onUnavailable);
  useEffect(() => {
    unavailableRef.current = onUnavailable;
  });
  useEffect(() => {
    if (!ok) unavailableRef.current?.();
  }, [ok]);

  const fail = () => {
    markWebGLLost();
    setOk(false);
  };

  useReleaseTextures();

  /**
   * Hasta el primer fotograma, la espera encima del lienzo.
   *
   * En un teléfono lento el lienzo existe segundos antes de pintar nada (el
   * contexto, los sombreadores, las primeras texturas) y, sin esto, eso se ve
   * como una pantalla negra. La espera de la marca se queda delante hasta que
   * la tira de discos ha pintado de verdad.
   */
  const [drawn, setDrawn] = useState(false);
  const drawnRef = useRef(onDrawn);
  useEffect(() => {
    drawnRef.current = onDrawn;
  });
  const onFirstFrame = useCallback(() => {
    setDrawn(true);
    drawnRef.current?.();
  }, []);

  /**
   * Un contexto perdido de verdad se intenta recuperar una vez.
   *
   * iOS se lleva el 3D de una página que está en segundo plano para darle la
   * memoria a otra app. No es que el teléfono no pueda: al volver, puede. Se
   * monta un lienzo nuevo cuando la pantalla se ve otra vez, y si se pierde de
   * nuevo enseguida es que no hay memoria para esto: entonces sí, la otra vista.
   */
  const [canvasKey, setCanvasKey] = useState(0);
  const [recovering, setRecovering] = useState(false);
  const lastRetry = useRef(Number.NEGATIVE_INFINITY);
  const [startAt, setStartAt] = useState(START);
  const onLost = (at: ShelfPlace) => {
    if (performance.now() - lastRetry.current < LOSS_WINDOW_MS) return fail();
    setStartAt(at);
    setDrawn(false);
    setRecovering(true);
  };
  /* Salir otra vez a otra app pone la cuenta a cero: perderlo en segundo plano
     es lo normal en iOS, no una reincidencia. Solo cuenta perderlo a la vista. */
  useEffect(() => {
    const away = () => {
      if (document.visibilityState === "hidden") lastRetry.current = Number.NEGATIVE_INFINITY;
    };
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
  }, []);
  useEffect(() => {
    if (!recovering) return;
    // justo cuando falta memoria: lo del lienzo perdido se suelta antes de otro
    if (shelvesMounted === 1) releaseTextures();
    const resume = () => {
      if (document.visibilityState !== "visible") return;
      // la cuenta empieza al volver, no cuando se perdió en segundo plano
      lastRetry.current = performance.now();
      setCanvasKey((k) => k + 1);
      setRecovering(false);
    };
    const t = setTimeout(resume, 60);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [recovering]);

  const ground = fallback ?? <div aria-hidden className="h-full w-full bg-ink" />;
  if (!ok) return <>{ground}</>;

  return (
    <ErrorBoundary fallback={ground} onError={fail}>
      <div className="relative h-full w-full">
        {!recovering && (
          <VinylShelf3D
            key={canvasKey}
            ref={ref}
            {...props}
            startAt={startAt}
            onFirstFrame={drawn ? undefined : onFirstFrame}
            onContextLost={onLost}
          />
        )}
        {!drawn && <div className="pointer-events-none absolute inset-0">{ground}</div>}
      </div>
    </ErrorBoundary>
  );
});

/** Avisa una vez, en el primer fotograma en que se monta. */
function FirstFrame({ onFrame }: { onFrame: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    // el aviso después de este fotograma: así lo que se quita deja ver algo ya pintado
    requestAnimationFrame(onFrame);
  });
  return null;
}

// Memoised: the page re-renders on every playback tick, and without this the
// whole scene tree would be reconciled each time — the transport animation
// stuttered against it.
export default memo(SafeShelf);

function Strip({
  ambient,
  draggingRef,
  velocityRef,
  vertical,
  wheelR,
  wheelStep,
  wheelLean,
  drift,
  growing,
  arrival,
  ground,
  vinilos,
  targetRef,
  currentRef,
  openTargetRef,
  glidingRef,
  pickedRef,
  openProgressRef,
  onSettle,
  leavingRef,
  gapRef,
  onDust,
  reduceMotion,
  onClick,
  stripY,
  spacing,
  visibleX,
  fanStrength,
  maxOpen,
  thickness,
  coverRoughness,
  coverMetalness,
  cardboardRoughness,
  openDuration,
  moveSplit,
  flipOverlap,
  moveEasing,
  flipEasing,
  hoverSpring,
  hoverLift,
}: {
  ambient: boolean;
  draggingRef: React.MutableRefObject<boolean>;
  velocityRef: React.MutableRefObject<number>;
  vertical: boolean;
  wheelR: number;
  wheelStep: number;
  wheelLean: number;
  drift: number;
  growing?: { sinking: ReadonlySet<string>; at?: string };
  arrival?: Arrival;
  ground: string;
  vinilos: Vinyl[];
  targetRef: React.MutableRefObject<number>;
  currentRef: React.MutableRefObject<number>;
  openTargetRef: React.MutableRefObject<number>;
  glidingRef: React.MutableRefObject<Glide | null>;
  pickedRef: React.MutableRefObject<{ sleeve: number; at: number } | null>;
  openProgressRef: React.MutableRefObject<number>;
  onSettle: (idx: number) => void;
  leavingRef: React.MutableRefObject<Leaving | null>;
  gapRef: React.MutableRefObject<Gap | null>;
  onDust: (dust: Dust | null) => void;
  reduceMotion: boolean;
  onClick: (v: Vinyl) => void;
  stripY: number;
  spacing: number;
  visibleX: number;
  fanStrength: number;
  maxOpen: number;
  thickness: number;
  coverRoughness: number;
  coverMetalness: number;
  cardboardRoughness: number;
  openDuration: number;
  moveSplit: number;
  flipOverlap: number;
  moveEasing: EasingName;
  flipEasing: EasingName;
  hoverSpring: number;
  hoverLift: number;
}) {
  const lastIdx = useRef(-1);
  const N = vinilos.length;

  // No more blocking pre-load of all textures — each Sleeve loads its own
  // imperatively, with a palette-colour fallback while pending.

  // loop only if the collection is big enough — otherwise users would see
  // the same 5 vinyls repeated again right next to themselves
  const LOOP_THRESHOLD = 8;
  const enableLoop = N > LOOP_THRESHOLD && !growing;
  const copies = enableLoop ? Math.max(1, Math.ceil((2 * visibleX) / (N * spacing))) : 1;
  const modulus = enableLoop ? N * copies : Number.POSITIVE_INFINITY;

  const stripGroupRef = useRef<THREE.Group>(null);
  // Only ONE sleeve can be under the cursor. r3f's pointerOut doesn't always
  // arrive (the sleeve slides away, the pointer leaves over a DOM overlay…),
  // which used to leave sleeves stuck in hover and visibly raised several
  // positions away from the centre. A single shared id makes that impossible.
  const hoveredRef = useRef<number | null>(null);

  // track the cursor so we can re-fire pointermove on the canvas every time
  // the carousel moves — otherwise r3f wouldn't update hover state for the
  // sleeve passing under a stationary cursor.
  const { gl } = useThree();
  const pointerXY = useRef({ x: -10000, y: -10000, inside: false });
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      // a finger is not a cursor: it never hovers, and treating it as one puts
      // a document-wide hit test in the middle of every drag
      if (e.pointerType === "touch") return;
      pointerXY.current.x = e.clientX;
      pointerXY.current.y = e.clientY;
      // con una hoja encima, las fundas no responden al ratón
      pointerXY.current.inside = !document.body.dataset.sheetOpen;
    };
    const onLeave = () => {
      pointerXY.current.inside = false;
      hoveredRef.current = null;
    };
    if (ambient) return;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, [ambient]);
  const lastCurrent = useRef(0);

  /* La lista ya no lo tiene: la estantería se queda en ese sitio y los de al
     lado salen de donde estaban. Antes de pintar, o se vería el salto. */
  useLayoutEffect(() => {
    const going = leavingRef.current;
    if (!going) return;
    if (vinilos.some((v) => v.id === going.id)) {
      // ha vuelto antes de irse del todo: aquí no ha pasado nada
      if (going.asked || going.told) {
        leavingRef.current = null;
        openTargetRef.current = 0;
        onDust(null);
      }
      return;
    }
    const { at, tail } = landing(going.idx, N, enableLoop);
    leavingRef.current = null;
    openTargetRef.current = 0;
    targetRef.current = at;
    currentRef.current = at;
    if (!reduceMotion) gapRef.current = { at, tail, every: enableLoop ? N : Infinity, from: performance.now() };
  }, [vinilos, N, enableLoop, reduceMotion, leavingRef, gapRef, openTargetRef, targetRef, currentRef, onDust]);

  const tweenRef = useRef({
    from: 0,
    to: 0,
    startTime: 0,
    lastTarget: 0,
    ms: openDuration,
  });

  const slide = useRef<Spring | null>(null);
  const firstRef = useRef(true);
  useEffect(() => {
    const t = setTimeout(() => (firstRef.current = false), 400);
    return () => clearTimeout(t);
  }, []);
  useFrame((_, delta) => {
    if (growing) {
      const at = vinilos.findIndex((v) => v.id === growing.at);
      const goal = at < 0 ? slide.current?.at ?? 0 : at;
      slide.current ??= { at: goal, v: 0 };
      if (reduceMotion || N <= 1) slide.current = { at: goal, v: 0 };
      else ease(slide.current, goal, 5, delta);
      currentRef.current = targetRef.current = slide.current.at;
      return;
    }
    // Wallpaper: one continuous slide, never settling on a record. Driving
    // `current` straight off the clock keeps the speed even — the spring the
    // interactive shelf uses would ease towards a target that never arrives.
    if (ambient) {
      targetRef.current += drift * Math.min(delta, 0.1);
      currentRef.current = targetRef.current;
      return;
    }
    /**
     * A throw that keeps going, and a settle that does not clunk.
     *
     * What made this feel hard was not the smoothing — it was that letting go
     * rounded to the nearest record in the same frame. A list on a phone does
     * three things and it did none of them: it follows the finger exactly, it
     * carries on when you let go, and it comes to rest by easing rather than
     * by arriving.
     *
     * Friction is exponential, so the deceleration is steep at first and long
     * at the end — the shape a heavy thing sliding on a smooth surface has,
     * and the one every list on every phone imitates. The settle happens while
     * there is still a little speed left, so the last of the movement is the
     * ease into the nearest record and not a stop followed by a jump.
     */
    if (draggingRef.current) {
      // attached to a thumb: any smoothing here reads as lag, because you can
      // see the gap between your finger and what it is holding
      currentRef.current = targetRef.current;
      return;
    }

    if (velocityRef.current !== 0) {
      const dt = Math.min(delta, 0.05);
      const dir = Math.sign(velocityRef.current);
      targetRef.current += velocityRef.current * dt;
      /**
       * Friction, and the one number that decides how this feels.
       *
       * A throw covers roughly v/k records before it dies, so halving k
       * doubles the glide. At 1.9 a hard flick crosses a good part of a
       * collection and takes several seconds to give up — which is the point:
       * the shelf should be something you send spinning and then stop when you
       * see something, not a control that resets to arm's length every time.
       */
      velocityRef.current *= Math.exp(-1.9 * dt);
      if (Math.abs(velocityRef.current) < 0.32) {
        velocityRef.current = 0;
        /**
         * Settle forwards, never backwards.
         *
         * Rounding to the nearest record while the strip is still moving can
         * land behind where it already is — and reversing at the end of a
         * throw is the other half of what felt wrong. The settle takes the
         * next record in the direction of travel unless the current one is
         * genuinely right there.
         */
        const t = targetRef.current;
        const nearest = Math.round(t);
        targetRef.current =
          Math.abs(nearest - t) < 0.12 || (nearest - t) * dir >= 0
            ? nearest
            : nearest + dir;
      }
      if (N > 0 && N <= 8) {
        // a short list has ends, and running off them is not momentum
        const clamped = Math.max(0, Math.min(N - 1, targetRef.current));
        if (clamped !== targetRef.current) {
          targetRef.current = clamped;
          velocityRef.current = 0;
        }
      }
    }

    if (glidingRef.current) {
      // de camino al centro: cuando casi ha llegado empieza a abrirse, y el
      // último trozo lo hace ya abriéndose
      const next: Motion = glide(
        { at: currentRef.current, speed: glidingRef.current.speed },
        targetRef.current,
        Math.min(delta, 0.05),
      );
      currentRef.current = next.at;
      glidingRef.current.speed = next.speed;
      const left = Math.abs(targetRef.current - next.at);
      if (left <= NEARLY) openTargetRef.current = 1;
      if (left === 0) glidingRef.current = null;
    } else if (openTargetRef.current > 0) {
      // while opened, snap directly to the new vinyl (no inter-vinyl animation)
      currentRef.current = targetRef.current;
    } else {
      /**
       * Smoothing measured in seconds, not in frames.
       *
       * `current += (target - current) * 0.12` moves twelve per cent of the
       * remaining distance every frame, which quietly means "per frame the
       * device happens to deliver". A 120Hz iPhone runs it twice as fast as a
       * 60Hz one, and — this is the part you feel — any frame that arrives
       * late still only advances twelve per cent, so the shelf lags behind the
       * finger and then catches up in a rush. That is the jump.
       *
       * The exponential form takes the same 12% at 60fps and holds it steady
       * at any rate, including a rate that changes mid-gesture, which on a
       * phone it constantly does.
       */
      const k = 7.67; // 1 - e^(-k/60) = 0.12
      const step = 1 - Math.exp(-k * Math.min(delta, 0.1));
      currentRef.current += (targetRef.current - currentRef.current) * step;
    }

    const going = leavingRef.current;
    if (going?.gone != null && !going.told) {
      const since = performance.now() - going.gone;
      // la vuelta empieza con el polvo todavía en el aire: un solo gesto
      const hold = going.how === "rise" || reduceMotion ? 0 : DUST_MS * (openProgressRef.current > 0 ? RETURN_AT.open : RETURN_AT.closed);
      if (since > hold) {
        openTargetRef.current = 0;
        // era el único: no hay tira que esperar, sería una pantalla en negro
        if (openProgressRef.current < 0.1 || (N <= 1 && (going.how === "rise" || since > DUST_MS))) {
          going.told = true;
          going.onSettled();
        }
      }
    }
    if (gapRef.current && performance.now() - gapRef.current.from > GAP_MS) gapRef.current = null;

    const t = tweenRef.current;
    if (openTargetRef.current !== t.lastTarget) {
      const quick = going?.how === "rise" && openTargetRef.current === 0;
      // el que se abría ya no está: se vuelve desde donde la tira empieza a subir
      t.from = quick ? Math.min(openProgressRef.current, moveSplit) : openProgressRef.current;
      t.to = openTargetRef.current;
      t.startTime = performance.now();
      t.lastTarget = openTargetRef.current;
      t.ms = quick ? QUICK_RETURN_MS : openDuration;
    }
    const elapsed = performance.now() - t.startTime;
    const p = Math.min(1, elapsed / t.ms);
    openProgressRef.current = t.from + (t.to - t.from) * p;

    // strip drop: ease the position itself within the SAME phase as the move
    // phase, so the carousel decelerates smoothly into its dropped position
    if (stripGroupRef.current) {
      const open = openProgressRef.current;
      const movePhaseRaw = Math.min(1, open / moveSplit);
      const movePhaseEased = EASINGS[moveEasing](movePhaseRaw);
      stripGroupRef.current.position.y = stripY - movePhaseEased * 3;
    }

    const idx = ((Math.round(currentRef.current) % N) + N) % N;
    // los que pasan por el centro de camino al que se abre no son «el de delante»
    const passing = glidingRef.current !== null && openTargetRef.current === 0;
    if (idx !== lastIdx.current && !passing) {
      lastIdx.current = idx;
      onSettle(idx);
    }

    // if the carousel is moving and the cursor is on-screen, fire a synthetic
    // pointermove so r3f re-raycasts and updates hover state for whichever
    // sleeve has just slid under the cursor.
    const movedEnough = Math.abs(currentRef.current - lastCurrent.current) > 0.0005;
    lastCurrent.current = currentRef.current;
    // Only re-raycast when the cursor is actually over the canvas. Without this
    // check the synthetic move ignores the DOM chrome on top, so resting the
    // pointer on the transport buttons hover-lifted whichever sleeve happened
    // to sit behind them.
    /**
     * Hover only exists where there is a pointer.
     *
     * elementFromPoint forces the browser to hit-test the whole document, and
     * this ran on every frame the shelf moved — on a phone, during the one
     * gesture that most needs the budget, to maintain a state no finger can
     * ever enter. Now it costs nothing until a mouse has actually been on the
     * canvas.
     */
    const overCanvas =
      pointerXY.current.inside &&
      document.elementFromPoint(pointerXY.current.x, pointerXY.current.y) ===
        gl.domElement;
    if (!overCanvas && hoveredRef.current !== null) {
      hoveredRef.current = null;
      document.body.style.cursor = "";
    }
    if (movedEnough && overCanvas) {
      gl.domElement.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          pointerId: 1,
          pointerType: "mouse",
          clientX: pointerXY.current.x,
          clientY: pointerXY.current.y,
        }),
      );
    }
  });

  return (
    <group ref={stripGroupRef} position={[0, stripY, 0]}>
      {vinilos.flatMap((v, i) =>
        Array.from({ length: copies }, (_, c) => (
          <Sleeve
            key={`${v.id}-${c}`}
            vinyl={v}
            growing={Boolean(growing)}
            arrival={arrival}
            firstRef={firstRef}
            sinking={growing?.sinking.has(v.id) ?? false}
            ground={ground}
            vertical={vertical}
            wheelR={wheelR}
            wheelStep={wheelStep}
            wheelLean={wheelLean}
            baseIndex={i + c * N}
            modulus={modulus}
            currentRef={currentRef}
            openProgressRef={openProgressRef}
            spacing={spacing}
            visibleX={visibleX}
            fanStrength={fanStrength}
            maxOpen={maxOpen}
            thickness={thickness}
            coverRoughness={coverRoughness}
            coverMetalness={coverMetalness}
            cardboardRoughness={cardboardRoughness}
            moveSplit={moveSplit}
            flipOverlap={flipOverlap}
            moveEasing={moveEasing}
            flipEasing={flipEasing}
            hoverSpring={hoverSpring}
            hoverLift={hoverLift}
            hoveredRef={hoveredRef}
            glidingRef={glidingRef}
            leavingRef={leavingRef}
            gapRef={gapRef}
            onDust={onDust}
            reduceMotion={reduceMotion}
            onClick={() => {
              if (leavingRef.current) return;
              const sleeve = i + c * N;
              pickedRef.current = { sleeve, at: nearestSpot(sleeve, currentRef.current, modulus) };
              onClick(v);
            }}
          />
        )),
      )}
    </group>
  );
}

function Sleeve({
  vinyl,
  growing,
  arrival,
  sinking,
  firstRef,
  ground,
  vertical,
  wheelR,
  wheelStep,
  wheelLean,
  baseIndex,
  modulus,
  currentRef,
  openProgressRef,
  spacing,
  visibleX,
  fanStrength,
  maxOpen,
  thickness,
  coverRoughness,
  coverMetalness,
  cardboardRoughness,
  moveSplit,
  flipOverlap,
  moveEasing,
  flipEasing,
  hoverSpring,
  hoverLift,
  hoveredRef,
  glidingRef,
  leavingRef,
  gapRef,
  onDust,
  reduceMotion,
  onClick,
}: {
  vinyl: Vinyl;
  growing: boolean;
  arrival?: Arrival;
  sinking: boolean;
  /** estaba ya al montar la estantería */
  firstRef: React.RefObject<boolean>;
  ground: string;
  vertical: boolean;
  wheelR: number;
  wheelStep: number;
  wheelLean: number;
  baseIndex: number;
  modulus: number;
  currentRef: React.MutableRefObject<number>;
  openProgressRef: React.MutableRefObject<number>;
  spacing: number;
  visibleX: number;
  fanStrength: number;
  maxOpen: number;
  thickness: number;
  coverRoughness: number;
  coverMetalness: number;
  cardboardRoughness: number;
  moveSplit: number;
  flipOverlap: number;
  moveEasing: EasingName;
  flipEasing: EasingName;
  hoverSpring: number;
  hoverLift: number;
  hoveredRef: React.MutableRefObject<number | null>;
  glidingRef: React.MutableRefObject<Glide | null>;
  leavingRef: React.MutableRefObject<Leaving | null>;
  gapRef: React.MutableRefObject<Gap | null>;
  onDust: (dust: Dust | null) => void;
  reduceMotion: boolean;
  onClick: () => void;
}) {
  const url = useMemo(() => coverFor(vinyl), [vinyl]);
  // lazy texture loading + edge-colour sampling — palette fallback while pending
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [sampledEdge, setSampledEdge] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    let onOnline: (() => void) | null = null;
    const load = () =>
      loadTextureCached(url)
        .then(({ texture: t, edgeColor }) => {
          if (cancelled) return;
          setTexture(t);
          setSampledEdge(edgeColor);
        })
        .catch(() => {
          // out of retries: try once more when the connection comes back
          if (cancelled) return;
          onOnline = () => {
            onOnline = null;
            void load();
          };
          window.addEventListener("online", onOnline, { once: true });
        });
    void load();
    return () => {
      cancelled = true;
      if (onOnline) window.removeEventListener("online", onOnline);
    };
  }, [url]);

  // Edge slivers: instead of cloning the texture 4× per vinyl (heavy on
  // memory + draw calls), use a solid colour pulled from the cover's palette.
  // Visually it's still cardboard-like and indistinguishable at carousel
  // viewing distance, but ~5× fewer texture units per vinyl.
  // edge colour: prefer the colour sampled from the cover's border pixels
  // (best blend with the printed art), fall back to palette while loading
  // While the cover is still decoding the sleeve is fully transparent, so the
  // placeholder colour must read as "background", never as a light grey box.
  const edgeColor = sampledEdge ?? ground;
  const edgeMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: edgeColor,
        roughness: cardboardRoughness,
      }),
    [edgeColor, cardboardRoughness],
  );
  // The two spines carry the printed name; top and bottom stay bare cardboard,
  // because that is what they are. Built only once the edge colour has been
  // sampled — printing on the placeholder would mean redrawing every sleeve
  // the moment its cover decoded.
  const fontReady = useFontReady();
  const spineMaterial = useMemo(() => {
    const map =
      sampledEdge && fontReady
        ? spineTexture(
            vinyl.artist,
            vinyl.title,
            sampledEdge,
            SLEEVE_H / thickness,
            appSans(),
          )
        : null;
    return new THREE.MeshStandardMaterial({
      map,
      color: map ? "#ffffff" : edgeColor,
      roughness: cardboardRoughness,
    });
  }, [sampledEdge, fontReady, vinyl.artist, vinyl.title, edgeColor, cardboardRoughness, thickness]);

  const matRight = spineMaterial;
  const matLeft = spineMaterial;
  const matTop = edgeMaterial;
  const matBottom = edgeMaterial;
  // PhysicalMaterial w/ a touch of clearcoat → simulates the gloss laminate
  // of a real album sleeve so light catches highlights without washing out
  const portada = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: texture ?? null,
        color: texture ? "#ffffff" : edgeColor,
        roughness: coverRoughness,
        metalness: coverMetalness,
        clearcoat: 0.4,
        clearcoatRoughness: 0.25,
      }),
    [texture, edgeColor, coverRoughness, coverMetalness],
  );
  const contra = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texture ?? null,
        color: texture ? "#666" : edgeColor,
        roughness: 0.7,
        metalness: 0,
      }),
    [texture, edgeColor],
  );
  const materials = useMemo(
    () => [matRight, matLeft, matTop, matBottom, portada, contra],
    [matRight, matLeft, matTop, matBottom, portada, contra],
  );

  const meshGroupRef = useRef<THREE.Group>(null);
  /** where this sleeve is on the wheel, kept for the visibility test below */
  const phiRef = useRef(0);
  const hoverRef = useRef(0); // 0..1 smooth hover progress
  // reveal 0..1 — driven once the cover texture is ready, so a sleeve is never
  // shown as an empty box waiting for its image
  const revealRef = useRef(0);
  const revealStartRef = useRef<number | null>(null);
  const transparentRef = useRef(false);
  const litRef = useRef(1);
  /** al llenarse: su sitio en la fila y lo que ha subido, cada uno con su muelle */
  const place = useRef<{ x: Spring; up: Spring; wait: number } | null>(null);
  useFrame((_, dt) => {
    if (!meshGroupRef.current) return;
    let up = 1;
    // wrap the position to [-modulus/2, modulus/2) so the vinyl quietly loops
    let delta = (baseIndex - currentRef.current) % modulus;
    if (delta > modulus / 2) delta -= modulus;
    if (delta < -modulus / 2) delta += modulus;
    const gap = gapRef.current;
    if (gap) {
      let from = (baseIndex - gap.at) % modulus;
      if (from > modulus / 2) from -= modulus;
      if (from < -modulus / 2) from += modulus;
      const p = Math.min(1, (performance.now() - gap.from) / GAP_MS);
      delta += gapShift(from, gap.every, gap.tail) * (1 - EASINGS.easeInOutCubic(p));
    }
    if (growing) {
      const g = (place.current ??= {
        x: { at: baseIndex, v: 0 },
        up: { at: 0, v: 0 },
        // las que ya estaban suben una detrás de otra; la nueva, cuando le han hecho sitio
        wait: firstRef.current ? Math.min(baseIndex, 12) * GROW.stagger : GROW.room,
      });
      if (texture) g.wait -= dt;
      const goal = sinking || !texture || g.wait > 0 ? 0 : 1;
      if (reduceMotion) {
        g.x = { at: baseIndex, v: 0 };
        g.up = { at: goal, v: 0 };
      } else {
        ease(g.x, baseIndex, 5, dt);
        ease(g.up, goal, goal ? 4.2 : 6, dt);
      }
      delta = g.x.at - currentRef.current;
      up = g.up.at;
      revealRef.current = up > 0.003 ? 1 : 0;
    }
    const x = delta * spacing;

    const going = leavingRef.current;
    let leaving = STAYS;
    if (going?.id === vinyl.id) {
      if (going.gone !== null) {
        meshGroupRef.current.visible = false;
        return;
      }
      const there = Math.abs(delta) < 0.02 && (openProgressRef.current >= 1 || openProgressRef.current === 0);
      if (!going.asked && there && performance.now() >= going.from) {
        going.asked = true;
        if (going.how === "rise") going.rising = performance.now();
        else if (texture && !reduceMotion) {
          meshGroupRef.current.updateWorldMatrix(true, false);
          onDust({
            key: `${vinyl.id}-${going.from}`,
            matrix: meshGroupRef.current.matrixWorld.clone(),
            map: texture,
            roughness: coverRoughness,
            metalness: coverMetalness,
          });
        } else going.gone = performance.now();
      }
      if (going.rising !== null) {
        const since = performance.now() - going.rising;
        leaving = acquireAt(since, reduceMotion);
        if (since >= ACQUIRE.ms) going.gone = performance.now();
      }
    }

    // ---- reveal (fade + rise), staggered outwards from the centre ----
    if (!growing && texture && revealStartRef.current === null) {
      revealStartRef.current =
        performance.now() +
        Math.min(REVEAL_STAGGER_MAX, Math.abs(x) * REVEAL_STAGGER_MS);
    }
    if (revealStartRef.current !== null && revealRef.current < 1) {
      const p = Math.max(
        0,
        Math.min(1, (performance.now() - revealStartRef.current) / REVEAL_MS),
      );
      revealRef.current = EASINGS.easeOutCubic(p);
    }
    const reveal = revealRef.current;
    const shownAs = reveal * leaving.opacity;
    if (shownAs < 1) {
      // Fading in, but STILL writing depth: three.js draws transparent meshes
      // back-to-front without it, so the fanned sleeves showed through each
      // other and read as overlapping — worst on the crowded right-hand side.
      transparentRef.current = true;
      for (const m of materials) {
        m.transparent = true;
        m.depthWrite = true;
        m.opacity = shownAs;
      }
    } else if (transparentRef.current) {
      // settled: back to opaque so the strip renders/sorts as usual
      transparentRef.current = false;
      for (const m of materials) {
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
      }
    }
    if (reveal <= 0.001) {
      if (meshGroupRef.current.visible) meshGroupRef.current.visible = false;
      return;
    }

    // fast skip: sleeves comfortably off-screen don't need per-frame math.
    // We only check 1 unit beyond visibleX to allow margin for the lift.
    if (Math.abs(x) > visibleX + 1) {
      if (meshGroupRef.current.visible) meshGroupRef.current.visible = false;
      return;
    }
    if (!meshGroupRef.current.visible) meshGroupRef.current.visible = true;

    const open = openProgressRef.current;
    // staged animation, each phase eased separately. flipOverlap brings the
    // start of the flip BEFORE the lift finishes, so the rotation is already
    // underway as the sleeve settles into the centre.
    const flipStart = Math.max(0, moveSplit - flipOverlap);
    const movePhaseRaw = Math.min(1, open / moveSplit);
    const flipPhaseRaw = Math.max(0, (open - flipStart) / (1 - flipStart));
    const movePhase = EASINGS[moveEasing](movePhaseRaw);
    const flipPhase = EASINGS[flipEasing](flipPhaseRaw);

    const tilt = Math.sign(x) * Math.min(maxOpen, Math.abs(x) * fanStrength);
    /**
     * The closed pose, which is the whole difference between the two shelves.
     *
     * Standing in a rack, a sleeve is turned a quarter turn about its vertical
     * axis: spine out, cover to the side. Lying in a pile it is turned the
     * same quarter turn about its horizontal one: cover up, printed edge
     * toward you. Same rotation, different axis — and opening it is the same
     * move undone in both cases, which is why one number still drives it all.
     */
    const baseRot = (vertical ? -Math.PI / 2 : Math.PI / 2) + tilt;

    const centerWeight = Math.max(0, 1 - Math.abs(x) / (spacing * 0.6));

    // Two sources of lift, smoothed differently on purpose:
    //   spotlight — a pure function of the distance to the centre, so the lift
    //   travels with the shelf. Springing it left the previous sleeve still
    //   raised several positions behind while you kept pressing Next.
    //   cursor — springs, because it switches on and off abruptly.
    const spotlight = Math.max(0, Math.min(1, (centerWeight - 0.35) / 0.5));
    // la que se ha tocado viaja levantada: ni baja al salir ni sube al llegar
    const cursorOver = glidingRef.current
      ? glidingRef.current.sleeve === baseIndex
      : hoveredRef.current === baseIndex;
    hoverRef.current += ((cursorOver ? 1 : 0) - hoverRef.current) * hoverSpring;

    // Sharp flip: only sleeves VERY close to center (|x| < spacing * 0.15)
    // are flipped — sleeves moving in or out of the centre stay spine-forward
    // (slim profile) so they never sweep through neighbours.  Achieved with a
    // steep power curve on centerWeight: low centerWeight → ~0, only spikes
    // close to 1.
    const flipReadyness = Math.pow(centerWeight, 5);
    const flipFactor = flipPhase * flipReadyness;
    if (vertical) meshGroupRef.current.rotation.x = baseRot * (1 - flipFactor);
    else meshGroupRef.current.rotation.y = baseRot * (1 - flipFactor);

    // hover lift fades out as we open
    // easeInOutQuint — strong S-curve, very soft entry AND exit
    const h = Math.max(spotlight, hoverRef.current);
    const hoverEased =
      h < 0.5 ? 16 * h * h * h * h * h : 1 - Math.pow(-2 * h + 2, 5) / 2;
    const hoverLiftValue = hoverEased * hoverLift * (1 - open);
    // lift uses a softer curve so neighbours still rise nicely as they slide
    // toward centre — only the FLIP is sharply gated, not the lift itself
    const liftReadyness = Math.pow(centerWeight, 1.4);
    // the reveal also lifts the sleeve the last few millimetres into the strip
    const lift = movePhase * liftReadyness * 4.4 + hoverLiftValue - (1 - reveal) * 0.3;
    if (vertical) {
      /**
       * One number: where this sleeve sits on the rim.
       *
       * φ = 0 is the top of the wheel, where the sleeve stands upright facing
       * the camera. Positive φ has already tipped toward you; negative is
       * still rising behind. Position and rotation both come from it, which is
       * what makes the motion read as one object turning rather than as a list
       * of things being animated in parallel.
       */
      const phi = (x / spacing) * (wheelStep / wheelR);
      const sin = Math.sin(phi);
      const cos = Math.cos(phi);
      /**
       * Glued flat to the rim, not sticking out of it.
       *
       * The first version had them radiating outward like the paddles of a
       * water wheel, and a large wheel then throws them straight at the lens:
       * near the top the rim runs almost parallel to the line of sight, so the
       * sleeves travelled toward the camera instead of across the screen.
       *
       * Lying flat on the rim — the bottom edge touching it, the sleeve
       * following the curve upward like a roof tile — the one at the front
       * faces you square on, and its neighbours lean progressively away as the
       * surface curves out from under them. That is the shape a stack of
       * records leaning against each other has, and it is what the wheel is
       * for.
       */
      const r = wheelR + lift * 0.12;
      meshGroupRef.current.position.set(
        0,
        r * sin + (SLEEVE_H / 2) * cos - SLEEVE_H / 2,
        r * cos - (SLEEVE_H / 2) * sin - wheelR,
      );
      /**
       * A constant lean on top of the wheel's own angle.
       *
       * Sitting exactly tangent, the record at the front is dead vertical and
       * the pile reads as a wall of squares. Tipping every sleeve a little
       * further forward — the top toward you — is what a row of records
       * leaning on each other in a crate actually does, and it puts a sliver
       * of the cardboard edge back in view under each one.
       */
      meshGroupRef.current.rotation.set(-phi + wheelLean, 0, 0);
      phiRef.current = phi;
    } else {
      meshGroupRef.current.position.x = x;
      meshGroupRef.current.position.y =
        lift + (up - 1) * GROW.below + leaving.up * SLEEVE_H;
      meshGroupRef.current.position.z = 0;
    }
    const arrived = arrival?.current ? arrival.current(Math.abs(delta)) : 1;
    if (arrived < 1) meshGroupRef.current.position.y -= (1 - arrived) * (vertical ? ARRIVE_FROM.wheel : ARRIVE_FROM.row);
    if (arrived !== litRef.current) {
      litRef.current = arrived;
      // la luz llega algo después que la funda; a oscuras es del color del fondo, y sin brillo
      const light = arrived ** 3;
      for (const m of materials) {
        const full = (m.userData.full ??= m.color.clone()) as THREE.Color;
        m.color.copy(full).multiplyScalar(light);
        m.emissive.set(ground).multiplyScalar(1 - light);
        if (m instanceof THREE.MeshPhysicalMaterial) {
          m.clearcoat = 0.4 * light;
          m.specularIntensity = light;
        }
      }
    }
    const s = (0.97 + reveal * 0.03) * leaving.scale;
    meshGroupRef.current.scale.set(s, s, 1);

    // non-active sleeves fade away while opened
    const opacityFactor = open > 0.05
      ? (centerWeight > 0.5 ? 1 : 1 - open * 0.95)
      : 1;
    // On the wheel the cull is angular: past a right angle a sleeve is edge-on
    // to the camera and then behind the axle, and there is nothing to draw.
    const visible = vertical
      ? Math.abs(phiRef.current) < 0.95 && opacityFactor > 0.02
      : Math.abs(x) < visibleX && opacityFactor > 0.02;
    if (meshGroupRef.current.visible !== visible) {
      meshGroupRef.current.visible = visible;
    }
  });

  return (
    // Starts hidden: positions are assigned in useFrame, so the very first
    // painted frame would otherwise show every sleeve piled at the origin
    // before they snap into the strip.
    <group ref={meshGroupRef} visible={false}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          hoveredRef.current = baseIndex;
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          if (hoveredRef.current === baseIndex) hoveredRef.current = null;
          document.body.style.cursor = "";
        }}
        material={materials}
      >
        <boxGeometry args={[SLEEVE_W, SLEEVE_H, thickness]} />
      </mesh>
    </group>
  );
}

/**
 * Pushes the fog plane back during the open animation so the active vinyl
 * doesn't sink into the background when the camera dollies out.
 */
/**
 * Directional light whose position and intensity interpolate between two
 * states based on openProgress, eased the same as the rest of the open
 * animation.
 */
function Exposure({ value }: { value: number }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMappingExposure = value;
  }, [gl, value]);
  return null;
}

function AnimatedLight({
  openProgressRef,
  fromPos,
  fromIntensity,
  toPos,
  toIntensity,
}: {
  openProgressRef: React.MutableRefObject<number>;
  fromPos: [number, number, number];
  fromIntensity: number;
  toPos: [number, number, number];
  toIntensity: number;
}) {
  const ref = useRef<THREE.DirectionalLight>(null);
  useFrame(() => {
    if (!ref.current) return;
    const t = EASINGS.easeInOutCubic(openProgressRef.current);
    ref.current.position.set(
      fromPos[0] + (toPos[0] - fromPos[0]) * t,
      fromPos[1] + (toPos[1] - fromPos[1]) * t,
      fromPos[2] + (toPos[2] - fromPos[2]) * t,
    );
    ref.current.intensity = fromIntensity + (toIntensity - fromIntensity) * t;
  });
  return <directionalLight ref={ref} position={fromPos} intensity={fromIntensity} />;
}

function FogRig({
  openProgressRef,
  near,
  far,
  color,
}: {
  openProgressRef: React.MutableRefObject<number>;
  near: number;
  far: number;
  color: string;
}) {
  const fogRef = useRef<THREE.Fog>(null);
  useFrame(() => {
    if (!fogRef.current) return;
    const t = EASINGS.easeInOutCubic(openProgressRef.current);
    fogRef.current.near = near + t * 10;
    fogRef.current.far = far + t * 15;
  });
  return <fog ref={fogRef} attach="fog" args={[color, near, far]} />;
}

/**
 * Pulls the camera back during the open animation so the opened cover doesn't
 * blow up on squarer viewports.  Uses an adaptive target distance based on
 * the viewport aspect — wider screens need less zoom-out.
 */
function CameraRig({
  openProgressRef,
  baseZ,
  fov,
  vertical,
  cenital,
  onCoverHalfWidth,
}: {
  openProgressRef: React.MutableRefObject<number>;
  baseZ: number;
  fov: number;
  vertical: boolean;
  /** radians above the plane of the pile */
  cenital: number;
  /** half the on-screen width of a centred sleeve, in CSS pixels */
  onCoverHalfWidth?: (px: number) => void;
}) {
  const { camera, size } = useThree();
  const lastReported = useRef(-1);
  useFrame(() => {
    const aspect = size.width / size.height;
    const t = EASINGS.easeInOutCubic(openProgressRef.current);

    if (vertical) {
      /**
       * The distance is derived, not chosen.
       *
       * A phone's width is the constraint — the sleeve has to fit across it
       * with a margin — so the camera sits wherever the horizontal field of
       * view makes that true, and then climbs to the viewing angle keeping
       * that distance. Hard-coding a number instead means the shelf is framed
       * for exactly one handset and cropped on every other.
       */
      const halfV = (fov * Math.PI) / 360;
      const halfH = Math.atan(Math.tan(halfV) * aspect);
      // 1.24: the sleeve fills most of the width but not all of it. A cover
      // touching both edges reads as a background image rather than as an
      // object lying on something, and the ones nearer the camera down the
      // pile are larger still — without the margin they get cropped.
      const want = (SLEEVE_W * 1.24 * (1 + 0.3 * t)) / 2 / Math.tan(halfH);
      const d = want;
      camera.position.set(0, d * Math.sin(cenital), d * Math.cos(cenital));
      // opening a record stands it up to face you, so the camera comes level
      // with it rather than continuing to look down on it
      camera.rotation.set(-cenital * (1 - t), 0, 0);
    } else {
      const openZ = aspect > 1.5 ? baseZ + 1.5 : baseZ + 4;
      camera.position.z = baseZ * (1 - t) + openZ * t;
    }

    // Project the sleeve to screen space so the UI can lay itself out around
    // the real cover instead of guessing with percentages.
    if (!onCoverHalfWidth) return;
    const visibleHeight =
      2 * Math.tan((fov * Math.PI) / 360) * Math.abs(camera.position.z);
    const halfPx = (SLEEVE_H / visibleHeight) * size.height * 0.5;
    if (Math.abs(halfPx - lastReported.current) > 1.5) {
      lastReported.current = halfPx;
      onCoverHalfWidth(halfPx);
    }
  });
  return null;
}

