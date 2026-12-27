import { RECORDS } from "./records";
import type { StartItem } from "./plan";

/**
 * Lo que se pregunta al llegar: qué escuchas.
 *
 * No son los géneros del catálogo, que mete a Radiohead y a Triana en «Rock»:
 * son los montones en los que alguien se busca. Cada uno trae una docena de
 * discos que medio mundo tiene en vinilo, para reconocerlos de un vistazo y no
 * tener que escribir nada.
 */
export const TASTES = [
  { key: "rock", label: "Rock clásico", word: "rock" },
  { key: "indie", label: "Indie y alternativo", word: "indie" },
  { key: "pop", label: "Pop", word: "pop" },
  { key: "jazz", label: "Jazz", word: "jazz" },
  { key: "soul", label: "Soul y funk", word: "soul" },
  { key: "hiphop", label: "Hip hop", word: "hip hop" },
  { key: "electronica", label: "Electrónica", word: "electrónica" },
  { key: "disco", label: "Disco", word: "música disco" },
  { key: "espanol", label: "En español", word: "música en español" },
  { key: "punk", label: "Punk y metal", word: "punk y metal" },
  { key: "folk", label: "Folk y cantautor", word: "folk" },
  { key: "latina", label: "Latina y Brasil", word: "música latina" },
  { key: "reggae", label: "Reggae y dub", word: "reggae" },
  { key: "clasica", label: "Clásica y piano", word: "clásica" },
  { key: "cine", label: "Bandas sonoras", word: "bandas sonoras" },
] as const;

export type TasteKey = (typeof TASTES)[number]["key"];

/** la portada, por nuestro servidor y a la medida de una casilla */
const cover = (path: string) =>
  `/api/cover?url=${encodeURIComponent(
    path.startsWith("https://") ? path : `https://is1-ssl.mzstatic.com/image/thumb/${path}/400x400bb.jpg`,
  )}`;

const itemsOf = (key: TasteKey): StartItem[] =>
  RECORDS[key].map(([id, artist, title, path]) => ({
    id,
    artist,
    title,
    cover: cover(path),
    genre: TASTES.find((t) => t.key === key)!.label,
  }));

/**
 * Los discos que enseñar: uno de cada gusto por turnos, para que el primer
 * pantallazo ya tenga de todo. Sin gustos, unos pocos de cada.
 */
export function recordsFor(tastes: string[]): StartItem[] {
  const picked = TASTES.filter((t) => tastes.includes(t.key));
  const piles = (picked.length ? picked : TASTES).map((t) => itemsOf(t.key));
  const deep = picked.length ? 12 : 3;
  const out: StartItem[] = [];
  for (let i = 0; i < deep; i++) for (const pile of piles) if (pile[i]) out.push(pile[i]);
  // el mismo disco puede estar en dos montones
  return out.filter((r, i) => out.findIndex((x) => x.id === r.id) === i);
}

/** la portada con la que se enseña cada gusto */
export const faceOf = (key: TasteKey) => itemsOf(key)[0]?.cover ?? null;

/** el muro de la bienvenida */
export const wall = () => {
  const out: string[] = [];
  for (let i = 0; i < 2; i++) for (const t of TASTES) out.push(itemsOf(t.key)[i + 1]?.cover ?? "");
  return out.filter(Boolean);
};
