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

/** el disco con el que se enseña cada gusto */
export const faceOf = (key: string) => (key in RECORDS ? itemsOf(key as TasteKey)[0] : undefined);

/**
 * Los discos de la bienvenida: portadas que reconoce cualquiera, escuche lo que
 * escuche. De siete en siete, que es lo que se ve a la vez, y repartidas para
 * que no caigan juntas dos del mismo color.
 */
const WALL = [
  // Abbey Road, Purple Rain, el plátano, Thriller, Songs In The Key Of Life, Discovery, London Calling
  14186441, 194021, 1839185, 2911293, 266650, 2879, 7407271,
  // The Dark Side Of The Moon, Rumours, Like A Prayer, Back To Black, Pulp Fiction, AM, Born To Run
  9287809, 526351, 116237, 11557309, 2068953, 4904158, 1874253,
  // Ziggy Stardust, Exodus, Unknown Pleasures, Kind Of Blue, Never Mind The Bollocks, Arrival, Ramones
  8162188, 7541773, 7132498, 2825456, 5759979, 441165, 11538003,
  // The Wall, What's Going On, The Doors, A Night At The Opera, Lauryn Hill, Led Zeppelin IV, Buena Vista
  8961614, 5034181, 2548932, 612780, 6546645, 1015465, 7631931,
];
export const wall = (): StartItem[] => {
  const all = TASTES.flatMap((t) => itemsOf(t.key));
  return WALL.flatMap((id) => all.find((r) => r.id === id) ?? []);
};
