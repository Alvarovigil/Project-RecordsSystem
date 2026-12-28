import { songKey } from "@/lib/track-sound";

/**
 * Qué se puede escuchar de un disco.
 *
 * Solo encuentra y elige; la ruta (app/api/preview/album) guarda y contesta.
 */

export type Found = {
  wrapperType?: string;
  collectionId?: number;
  collectionName?: string;
  artistName?: string;
  trackName?: string;
  previewUrl?: string;
};

/**
 * Los fragmentos, y cuánto hay que fiarse de que sean de este disco:
 * `whole`, salen del disco entero; `near`, de uno que solo se le parece en el
 * nombre; ninguno de los dos, son canciones sueltas del mismo artista.
 */
export type Heard = { tracks: Record<string, string>; whole: boolean; near?: boolean };

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
/** en palabras, de cualquier alfabeto; lo que es todo signos («!!!») se queda como está */
const words = (s: string) => {
  const found = plain(s).replace(/['’´`]/g, "").match(/[\p{L}\p{N}]+/gu);
  return found ?? (s.trim() ? [s.trim()] : []);
};
const same = (a: string, b: string) => words(a).join(" ") === words(b).join(" ");

/* ------------------------------------------------------------ el disco -- */

/** lo que dice de qué edición es, y no qué disco es */
const EDITION =
  /\b(deluxe|remaster(ed|izado)?|edition|edicion|version|expanded|anniversary|aniversario|bonus|reissue|collectors?|explicit|mono|stereo|special|limited|legacy|vinyl|soundtrack|motion picture|music from|digital|ep)\b/;
/** otra grabación: estas palabras sí lo hacen otro disco */
const OTHER = /\b(remix(es|ed)?|b sides|live|directo|vivo|concert|karaoke|instrumentals?|tribute|demos?|acoustic|unplugged|sessions?|single|slowed|commentary|covers?|made famous)\b/;

const SEQUEL = /^ (\d+|[ivx]+|vol(ume|umen)?|pt|part|parte|chapter|two|three|dos|tres)\b/;

const otherTake = (title: string) => words(title).join(" ").match(OTHER)?.[0].replace(/(e[sd]|s)$/, "") ?? "";

/** el título sin lo que solo dice la edición: «LUX (Deluxe)», «Rumours - 2004 Remaster» */
export function bareAlbum(title: string): string {
  const cut = title
    .replace(/\s*[([]+([^)\]]*)[)\]]+/g, (all, inside) => {
      const said = words(inside).join(" ");
      return EDITION.test(said) && !OTHER.test(said) ? " " : all;
    })
    .replace(/\s+[-–—:]\s+([^-–—:]*)$/, (all, tail) => {
      const said = words(tail).join(" ");
      return EDITION.test(said) && !OTHER.test(said) ? "" : all;
    })
    .replace(/\s+(super )?(deluxe|expanded|remastered|ep)( edition| version)?\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return words(cut).length ? cut : title;
}
/** y sin ningún paréntesis: subtítulos que unas ediciones ponen y otras no */
const shortAlbum = (title: string) => {
  const cut = title.replace(/\s*[([]+[^)\]]*[)\]]+/g, " ").replace(/\s+/g, " ").trim();
  return words(cut).length ? cut : title;
};

/* ---------------------------------------------------------- el artista -- */

const noNumber = (artist: string) => artist.replace(/\s*\(\d+\)\s*$/, "").replace(/^(.*), (the)$/i, "$2 $1");
const person = (s: string) => words(s).filter((w, i) => !(i === 0 && w === "the")).join(" ");
/** el mismo, entero: para canciones sueltas, donde no hay disco que lo confirme.
    `sameArtist` (lib/find-owned) no vale: para él, «Fire» es «Earth, Wind & Fire» */
export function byThem(found: string, artist: string): boolean {
  const who = person(noNumber(artist));
  if (!who) return false;
  const joined = (s: string) => s.split(" ").filter((w) => !/^(and|y)$/.test(w)).join(" ");
  if (joined(person(found)) === joined(who)) return true;
  return found.split(/\s*(?:,|&|\/|\+|\bfeat\.?|\bft\.?|\bwith\b|\bcon\b|\band\b|\by\b|\bx\b)\s*/i).some((p) => p && person(p) === who);
}
/** para un disco con el mismo título basta con que el nombre esté dentro, en palabras enteras */
const nearArtist = (found: string, artist: string) => {
  const a = ` ${person(found)} `;
  const b = ` ${person(noNumber(artist))} `;
  return b.trim() !== "" && a.trim() !== "" && (a.includes(b) || b.includes(a) || byThem(found, artist));
};

/* ------------------------------------------------------------- buscar -- */

/** título → fragmento; los videoclips se quedan fuera, que aquí no suenan */
function byTitle(songs: Found[]): Record<string, string> {
  const tracks: Record<string, string> = {};
  for (const s of songs) {
    const title = songKey(s.trackName ?? "");
    if (title && s.previewUrl && !/^https:\/\/video-ssl\./i.test(s.previewUrl) && !tracks[title])
      tracks[title] = s.previewUrl;
  }
  return tracks;
}

/**
 * El disco, por orden de confianza.
 *
 * Buscar álbumes se deja discos enteros: «Currents» no sale, y sí el de sus
 * remezclas, que es lo que sonaba. Buscando canciones aparece. Se busca por el
 * título sin la edición («LUX», no «LUX (Deluxe)»), que con ella vuelve vacío.
 * Y si el disco no está de ninguna manera, quedan las canciones del mismo
 * artista, que solo valen si están en la lista del disco (`playable`).
 */
export async function hearRecord(ask: Ask, artist: string, album: string): Promise<Heard> {
  const loose: Record<string, string> = {};
  // hay discos de aquí que no están en la tienda de fuera
  for (const store of ["", "&country=ES"]) {
    const heard = await inStore((path) => ask(path + store), artist, album);
    if (heard.whole) return heard;
    for (const [title, url] of Object.entries(heard.tracks)) loose[title] ??= url;
  }
  // un sencillo de dos caras, «The Model / Computer Love», no está con ese nombre
  const [face, other] = album.split(/\s+\/\s+/);
  if (other && !Object.keys(loose).length)
    Object.assign(loose, byTitle((await ask(search(artist, face, "song"))).filter((s) => byThem(s.artistName ?? "", artist))));
  return { tracks: loose, whole: false };
}

type Ask = (path: string) => Promise<Found[]>;
const search = (artist: string, title: string, entity: "album" | "song") => {
  // sin tildes: con ellas hay búsquedas que vuelven vacías
  const term = `${noNumber(artist)} ${title}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return `search?term=${encodeURIComponent(term)}&entity=${entity}&limit=${entity === "album" ? 25 : 100}`;
};

async function inStore(ask: Ask, artist: string, album: string): Promise<Heard> {
  const bare = bareAlbum(album);
  const theirs = (c: Found) => nearArtist(c.artistName ?? "", artist);
  const like = (c: Found) => theirs(c) && otherTake(c.collectionName ?? "") === otherTake(album);
  const exact = (c: Found) => theirs(c) && same(c.collectionName ?? "", album);
  const edition = (c: Found) => like(c) && same(bareAlbum(c.collectionName ?? ""), bare);
  const near = (c: Found) => {
    const name = words(shortAlbum(c.collectionName ?? "")).join(" ");
    const target = words(shortAlbum(album)).join(" ");
    // «Greatest Hits II» empieza igual que «Greatest Hits» y es otro
    return like(c) && Boolean(target) && `${name} `.startsWith(`${target} `) && !SEQUEL.test(name.slice(target.length));
  };

  const albums = await ask(search(artist, bare, "album"));
  let pick = albums.find(exact) ?? albums.find(edition);
  let songs: Found[] = [];
  if (!pick) {
    songs = await ask(search(artist, bare, "song"));
    if (!songs.length && shortAlbum(album) !== bare)
      songs = await ask(search(artist, shortAlbum(album), "song"));
    pick = songs.find(exact) ?? songs.find(edition);
  }
  const sure = Boolean(pick);
  pick ??= albums.find(near) ?? songs.find(near);
  if (pick?.collectionId) {
    const all = await ask(`lookup?id=${pick.collectionId}&entity=song&limit=200`);
    const tracks = byTitle(all.filter((r) => r.wrapperType === "track"));
    if (Object.keys(tracks).length > 0) return sure ? { tracks, whole: true } : { tracks, whole: true, near: true };
  }
  return { tracks: byTitle(songs.filter((s) => byThem(s.artistName ?? "", artist))), whole: false };
}

/**
 * Los fragmentos que pueden sonar como «este disco», en el orden de probarlos:
 * el corte que le da nombre y luego los demás.
 *
 * De un disco encontrado por su nombre valen todos. De lo que solo se parece, y
 * de las canciones sueltas, las que estén en la lista del disco: antes nada que
 * otra cosa.
 */
export function playable({ tracks, whole, near }: Heard, album: string, songs: string[]): string[] {
  const listed = new Set(songs.map(songKey).filter(Boolean));
  const own = songKey(bareAlbum(album));
  const all = whole && (!near || listed.size === 0);
  const keys = Object.keys(tracks).filter((k) => all || listed.has(k));
  const rank = (k: string) => (k === own ? 0 : listed.has(k) ? 1 : 2);
  return [...new Set(keys.sort((a, b) => rank(a) - rank(b)).map((k) => tracks[k]))];
}
