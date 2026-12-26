import { largeCover } from "./cover";
import { sparingData } from "./platform";

/**
 * La misma portada, pero nítida a pantalla completa.
 *
 * Las del catálogo miden seiscientos píxeles. La carátula digital del mismo
 * disco suele estar a dos mil, pero no siempre es la misma imagen: otra
 * edición, otro recorte, otro color. Así que se comparan las dos en pequeño y
 * solo se cambia si es la suya; si no, se queda la que hay.
 */

export async function loadImage(src: string): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

const SIDE = 24;

/** por debajo de esto ya es otra portada; medido con las cuarenta de ejemplo */
export const SAME = 0.93;

/** cuánto se parecen dos imágenes del mismo tamaño (RGBA): 1, la misma */
export function likeness(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
  for (let i = 0; i < a.length; i++) {
    if (i % 4 === 3) continue;
    n++;
    sa += a[i];
    sb += b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
    ab += a[i] * b[i];
  }
  const va = aa / n - (sa / n) ** 2;
  const vb = bb / n - (sb / n) ** 2;
  // dos lisas: se parecen si son del mismo color
  if (va < 20 || vb < 20) return Math.max(0, 1 - Math.abs(sa - sb) / n / 64) * (va < 20 && vb < 20 ? 1 : 0);
  return (ab / n - (sa / n) * (sb / n)) / Math.sqrt(va * vb);
}

function small(img: HTMLImageElement): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  // sin el borde: las escaneadas traen un filo de la mesa
  const { naturalWidth: w, naturalHeight: h } = img;
  g.drawImage(img, w * 0.03, h * 0.03, w * 0.94, h * 0.94, 0, 0, SIDE, SIDE);
  return g.getImageData(0, 0, SIDE, SIDE).data;
}

const sized = (url: string, px: number) => url.replace(/\d+x\d+bb/, `${px}x${px}bb`);
const found = new Map<string, Promise<string | null>>();

async function look(img: HTMLImageElement, artist: string, album: string): Promise<string | null> {
  const r = await fetch(`/api/discogs/covers?${new URLSearchParams({ artist, album })}`);
  if (!r.ok) return null;
  const { covers = [] } = (await r.json()) as { covers?: { url: string }[] };
  const mine = small(img);
  let best: { url: string; like: number } | null = null;
  for (const { url } of covers.filter((c) => /mzstatic\.com/.test(c.url)).slice(0, 4)) {
    const other = await loadImage(sized(url, 200));
    const like = other ? likeness(mine, small(other)) : 0;
    if (like >= SAME && like > (best?.like ?? 0)) best = { url, like };
  }
  return best && largeCover(best.url);
}

/** la grande, si es la misma; null si no la hay o no se está para gastar datos */
export async function sharperCover(
  src: string,
  img: HTMLImageElement,
  artist: string,
  album: string,
): Promise<HTMLImageElement | null> {
  if (sparingData() || src.startsWith("data:") || !artist || !album) return null;
  if (!found.has(src)) found.set(src, look(img, artist, album).catch(() => null));
  const url = await found.get(src)!;
  return url ? loadImage(url) : null;
}
