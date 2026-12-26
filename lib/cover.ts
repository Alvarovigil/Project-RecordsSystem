import type { Vinyl } from "./types";

/**
 * Builds a procedural SVG album cover as a data URI from a palette.
 * Used as fallback when no Discogs cover image is available.
 */
export function paletteCoverDataUri(vinyl: Pick<Vinyl, "id" | "title" | "artist" | "palette">): string {
  const [c0, c1, c2, c3, c4] = vinyl.palette.length >= 5
    ? vinyl.palette
    : [...vinyl.palette, ...Array(5 - vinyl.palette.length).fill("#0a0a0a")];

  const seed = vinyl.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const angle = seed % 360;
  const cx = 30 + (seed % 40);
  const cy = 30 + ((seed * 7) % 40);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
    <defs>
      <linearGradient id="g" gradientTransform="rotate(${angle})">
        <stop offset="0%" stop-color="${c0}"/>
        <stop offset="100%" stop-color="${c1}"/>
      </linearGradient>
      <radialGradient id="r" cx="${cx}%" cy="${cy}%" r="80%">
        <stop offset="0%" stop-color="${c2}" stop-opacity="0.95"/>
        <stop offset="60%" stop-color="${c3}" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="${c4}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="600" height="600" fill="url(#g)"/>
    <rect width="600" height="600" fill="url(#r)"/>
    <g font-family="Georgia, serif" fill="${c0}">
      <text x="40" y="540" font-size="34" font-weight="700" letter-spacing="-1">${escapeXml(vinyl.artist)}</text>
      <text x="40" y="572" font-size="18" opacity="0.7" font-style="italic">${escapeXml(vinyl.title)}</text>
    </g>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function coverFor(vinyl: Vinyl): string {
  return vinyl.cover ?? paletteCoverDataUri(vinyl);
}

function escapeXml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** la suya, o nada: de una canción reconocida puede no haber ni portada ni colores */
export const realCover = (vinyl: Vinyl): string | null =>
  vinyl.cover || vinyl.palette.length ? coverFor(vinyl) : null;

/**
 * La misma portada, más grande si su sitio la tiene: la medida va en el nombre
 * del fichero. Las que no son de ahí se quedan como están.
 */
export const largeCover = (src: string) =>
  src.replace(/(mzstatic\.com.*?(?:\/|%2F))\d+x\d+bb/i, (_, before) => `${before}2000x2000bb`);

/**
 * Lo que se espera antes de cada reintento de una portada que no ha llegado.
 *
 * Un bache de cobertura (un túnel, un ascensor) no puede dejar una funda en
 * blanco el resto de la sesión. Lo usan el estante 3D y la cuadrícula: la
 * misma paciencia en las dos vistas de los mismos discos.
 */
export const COVER_RETRY_MS = [1500, 5000];

/**
 * La portada de una fila del catálogo, por nuestro propio servidor: su sitio
 * no deja enseñarla desde otra web, y pedirla directa le contaría a un tercero
 * qué busca cada persona. Se aplica al contestar y no al guardar, así también
 * sirve para lo que ya estaba en la memoria.
 */
export function throughOurCover(url: string | null | undefined): string | undefined {
  if (!url || url.includes("spacer.gif")) return undefined;
  return url.startsWith("https://") ? `/api/cover?url=${encodeURIComponent(url)}` : url;
}

type CoverRow = { cover_image?: string; thumb?: string };
export function rowsThroughOurCover<T extends object>(rows: T[]): T[] {
  return rows.map((r) => ({
    ...r,
    cover_image: throughOurCover((r as CoverRow).cover_image),
    thumb: throughOurCover((r as CoverRow).thumb),
  }));
}
