import { DEFAULT_ID, WISHLIST_ID, type Collection } from "./collections";
import { countryLabel } from "./doors";
import type { Vinyl } from "./types";

/**
 * «¿Este ya lo tengo?», contestado con lo que ya hay en la biblioteca.
 *
 * El mismo disco se vende en decenas de ediciones, cada una con su número en
 * el catálogo. Comparar números solo pilla la edición exacta, y en una tienda
 * eso es comprar dos veces el mismo disco. Aquí se comparan artista y título.
 *
 * Tres respuestas, de más a menos segura:
 *
 * - **same**: es esa misma edición.
 * - **edition**: mismo artista y mismo título, sin contar lo que solo dice qué
 *   edición es («Remastered», «50th Anniversary Edition»).
 * - **maybe**: se parece y no se puede asegurar. Un «Grandes éxitos» del mismo
 *   grupo, un recopilatorio firmado por otro nombre, el single de un LP.
 *
 * Un directo no es el disco de estudio, ni el volumen 2 el volumen 1: eso no
 * es «puede», es que no. Y nunca bloquea nada: tener dos copias es legítimo.
 */

export type OwnedLevel = "same" | "edition" | "maybe";
/** dónde está: tu colección, un rack tuyo, o solo en deseos (no lo tienes) */
export type OwnedPlace = "collection" | "rack" | "wishlist";

export type OwnedMatch = {
  level: OwnedLevel;
  place: OwnedPlace;
  /** el nombre del rack donde está */
  listName: string;
  listId: string;
  /** el tuyo */
  vinyl: Vinyl;
};

/** lo que sabe de un disco cualquiera de las listas del catálogo */
export type Candidate = {
  id: number;
  /** «Artista - Álbum», en un solo campo */
  title: string;
  format?: string[];
  /** la obra, no una edición concreta: su `id` no es el de ningún disco tuyo */
  isMaster?: boolean;
};

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’'`´]/g, "")
    .replace(/&|\+/g, " and ")
    // letras de cualquier alfabeto: con solo a-z, dos títulos en japonés
    // quedaban los dos vacíos, y por tanto iguales
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    // «y», «and» y el «'n'» de «Rock 'n' Roll»
    .replace(/ (?:y|n) /g, " and ")
    // las siglas, juntas: «U.S.A.» y «USA», «P.J.» y «PJ»
    .replace(/(?<![\p{L}\p{N}])(\p{L}) (?=\p{L}(?![\p{L}\p{N}]))/gu, "$1")
    // «Vol. 1», «Volume One» y «Vol. I» son el mismo volumen
    .replace(/\b(?:volume|volumen)\b/g, "vol")
    .replace(/\b(vol|part|parte|pt) ([a-z]+)\b/g, (all, w: string, n: string) =>
      NUMBERS[n] ? `${w === "vol" ? w : "pt"} ${NUMBERS[n]}` : all,
    )
    .replace(/\b(?:part|parte) (?=\d)/g, "pt ");

const NUMBERS: Record<string, number> = {};
["i one uno", "ii two dos", "iii three tres", "iv four cuatro", "v five cinco", "vi six seis"].forEach((ws, i) =>
  ws.split(" ").forEach((w) => (NUMBERS[w] = i + 1)),
);

/** sin el artículo inglés de delante; un título sin letras («( )», «?»), tal cual */
const key = (s: string) => fold(s).replace(/^(?:the|an?) (?=.)/, "") || s.replace(/\s+/g, "").toLowerCase();

/**
 * «Artista - Álbum». Aparte de lo de `lib/artist` porque ahí un nombre de una
 * letra no cuenta como artista, y aquí «X - Los Angeles» tiene que valer.
 */
function halves(title: string): [artist: string | null, album: string] {
  const i = title.indexOf(" - ");
  return i > 0 ? [title.slice(0, i), title.slice(i + 3)] : [null, title];
}

/** palabras que solo dicen qué edición es */
const EDITION_WORDS = new Set(
  (
    "remaster remastered remasterizado remasterizada remastering reissue reedicion repress re issue " +
    "deluxe expanded extended ampliada especial special limited limitada collectors collector edition edicion ed " +
    "anniversary aniversario th st nd rd super box set bonus track tracks version mono stereo mix vinyl vinilo lp 2lp 3lp " +
    "gram g 180g 180 140g colour colored coloured color picture disc explicit clean the and de con original " +
    "motion soundtrack ost music from inspired by banda sonora film movie series television ost score recording " +
    "half speed master mastered new nueva digital digitally"
  ).split(" "),
);
/** al menos una de estas, para que un añadido se lea como edición y no como título */
const EDITION_SIGNS =
  /\b(remaster\w*|reissue|reedicion|repress|deluxe|expanded|edition|edicion|anniversary|aniversario|bonus|mono|stereo|vinyl|vinilo|\d?lp|180g|soundtrack|ost|banda sonora|explicit|half speed)\b/;

/** lo que cambia de disco, no de edición */
const OTHER_RECORD =
  /\b(live|vivo|directo|concierto|concert|unplugged|acoustic|acustico|remix|remixes|remixed|dub|demos?|instrumental|karaoke|sessions?|tribute|tributo|covers?|vol|volume|volumen|pt|part|parte|chapter|disc \d|ii|iii|iv|v|vi)\b/;

const onlyEdition = (piece: string) => {
  const f = fold(piece);
  return (
    EDITION_SIGNS.test(f) &&
    !OTHER_RECORD.test(f) &&
    f.split(" ").every((w) => EDITION_WORDS.has(w) || /^\d+(th|st|nd|rd|o|a)?$/.test(w))
  );
};

/**
 * El título en sus dos formas: sin lo que es de la edición, y además sin
 * ningún paréntesis. La segunda solo sirve para un «puede que».
 */
type Title = { core: string; bare: string; film: boolean };
const FILM = /soundtrack|motion picture|banda sonora/i;

function titleKeys(raw: string): Title {
  let t = raw;
  t = t.replace(/\s*[([]([^)\]]*)[)\]]/g, (all, inner: string) => (onlyEdition(inner) ? "" : all));
  // «Rumours - Deluxe Edition», «Rumours: Remastered», «Rumours / 2011 Remaster»
  for (let m; (m = t.match(/^(.+?)\s*(?: [-–—/] |[:;,] )([^:;]+)$/)) && onlyEdition(m[2]); ) t = m[1];
  // «Rumours Deluxe Edition», sin nada que lo separe: solo con la palabra final clara
  const tail = t.match(/^(.+?)\s+((?:super |limited |special )?(?:deluxe|expanded|remastered)(?: edition| version)?)$/i);
  if (tail) t = tail[1];
  let bare = t;
  bare = bare.replace(/\s*[([]([^)\]]*)[)\]]/g, (all, inner: string) =>
    OTHER_RECORD.test(fold(inner)) ? all : "",
  );
  const core = key(t) || key(raw);
  return { core, bare: key(bare) || core, film: FILM.test(raw) };
}

/** «Título = タイトル»: el catálogo escribe las dos; cualquiera vale */
const spellings = (s: string) => s.split(/\s+=\s+/).filter((x) => x.trim());

/**
 * Títulos que lleva más de un disco del mismo artista: recopilatorios
 * («Lo mejor de…», «20 Grandes Éxitos»), directos a secas, y obras de
 * clásica, que cada orquesta graba la suya.
 */
const GENERIC = new RegExp(
  [
    /^(\d+ )?(very )?(best of|(greatest|grandes|sus grandes|todos sus) (hits|exitos)|exitos|lo mejor|recopilatorio|anthology|antologia|essentials?)\b/,
    /^(best|hits|singles|collection|gold|oro|platinum|live|en vivo|en directo|in concert|en concierto|unplugged|untitled|sin titulo|ep)( \d+)?$/,
    /\b(requiem|symphon(y|ies)|sinfonias?|concertos?|conciertos? para|four seasons|cuatro estaciones|sonatas?|nocturnes?|nocturnos?|quartets?|cuartetos?|mass in|messiah|etudes)\b/,
  ]
    .map((x) => x.source)
    .join("|"),
);

const VARIOUS = new Set([
  "various",
  "various artists",
  "varios",
  "varios artistas",
  "varios interpretes",
  "vv aa",
  "va",
  "soundtrack",
  "original soundtrack",
  "unknown artist",
]);

const oneName = (s: string) =>
  key(
    s
      .replace(/\s*\(\d+\)/g, "") // «Nirvana (2)»: el número es del catálogo
      .replace(/\*/g, "") // «Prince*»: nombre escrito de otra forma
      .replace(/^(.*), the$/i, "$1"),
  );

type Who = {
  name: string;
  various: boolean;
  people: Set<string>;
  /** «Camarón*»: el catálogo avisa de que en esta funda el nombre va escrito de otra forma */
  loose: boolean;
};

/** una por cada grafía: «Pink Floyd = ピンク・フロイド» son dos */
function who(artist: string | null): Who[] {
  return spellings(artist ?? "").map((one) => {
    const name = oneName(one);
    const people = new Set(
      one
        .split(/\s*(?:,|;|\/|&|\+|\by\b|\band\b|\bcon\b|\bwith\b|\bfeat\.?\b|\bfeaturing\b|\bvs\.?\b)\s*/i)
        .map(oneName)
        .filter(Boolean),
    );
    return { name, various: VARIOUS.has(name), people, loose: one.includes("*") };
  });
}

/** «Dylan» cabe en «Bob Dylan»; «John Williams» y «Elton John» solo comparten una palabra */
const within = (a: string, b: string) => {
  const [few, many] = [a.split(" "), b.split(" ")].sort((x, y) => x.length - y.length);
  return few.some((w) => w.length > 3) && few.every((w) => many.includes(w)) ? few.length : 0;
};

/** alias: casi seguro la misma persona, con el nombre a medias */
type Same = "yes" | "alias" | "maybe" | "no";

function sameOne(a: Who, b: Who): Same {
  if (a.name === b.name) return "yes";
  // una banda sonora va a nombre de «Varios» en una edición y del compositor en otra
  if (a.various || b.various) return "maybe";
  const [few, many] = a.people.size <= b.people.size ? [a.people, b.people] : [b.people, a.people];
  // los mismos nombres en otro orden son los mismos
  if (few.size && [...few].every((p) => many.has(p))) return few.size === many.size ? "yes" : "maybe";
  if ((a.loose || b.loose) && [...few].some((p) => [...many].some((q) => within(p, q)))) return "alias";
  // «Jimi Hendrix» y «The Jimi Hendrix Experience»
  return within(a.name, b.name) > 1 ? "maybe" : "no";
}

function sameWho(a: Who[], b: Who[]): Same {
  // sin artista solo queda el título
  if (!a.length || !b.length) return "maybe";
  const all = a.flatMap((x) => b.map((y) => sameOne(x, y)));
  return (["yes", "alias", "maybe"] as const).find((x) => all.includes(x)) ?? "no";
}

type Entry = {
  vinyl: Vinyl;
  place: OwnedPlace;
  listName: string;
  listId: string;
  who: Who[];
  title: Title;
};

export type OwnedIndex = { byRelease: Map<number, Entry>; byTitle: Map<string, Entry[]> };

const PLACE_ORDER: OwnedPlace[] = ["collection", "rack", "wishlist"];
const LEVEL_ORDER: OwnedLevel[] = ["same", "edition", "maybe"];

const kindOf = (c: Collection) =>
  c.kind ?? (c.id === DEFAULT_ID ? "collection" : c.id === WISHLIST_ID ? "wishlist" : "custom");

/**
 * Tu biblioteca, lista para preguntarle. Se hace una vez por cambio y se
 * pregunta por cada fila de una búsqueda sin recorrerla entera.
 *
 * Los racks de otra persona a los que te han invitado no cuentan: sus discos
 * no son tuyos.
 */
export function indexOwned(collections: Collection[], vinilos: Vinyl[]): OwnedIndex {
  const byId = new Map(vinilos.map((v) => [v.id, v]));
  const held = new Map<string, Omit<Entry, "who" | "title">>();
  for (const c of collections) {
    if (c.sharedBy) continue;
    const kind = kindOf(c);
    const place: OwnedPlace = kind === "custom" ? "rack" : kind;
    for (const id of c.vinylIds) {
      const vinyl = byId.get(id);
      if (!vinyl) continue;
      const before = held.get(id);
      if (before && PLACE_ORDER.indexOf(before.place) <= PLACE_ORDER.indexOf(place)) continue;
      held.set(id, { vinyl, place, listName: c.name, listId: c.id });
    }
  }
  const index: OwnedIndex = { byRelease: new Map(), byTitle: new Map() };
  for (const h of held.values()) {
    if (h.vinyl.discogsId) index.byRelease.set(h.vinyl.discogsId, { ...h, who: [], title: { core: "", bare: "", film: false } });
    for (const spelling of spellings(h.vinyl.title)) {
      const title = titleKeys(spelling);
      const entry: Entry = { ...h, who: who(h.vinyl.artist), title };
      for (const k of new Set([title.core, title.bare])) {
        const list = index.byTitle.get(k);
        if (list) list.push(entry);
        else index.byTitle.set(k, [entry]);
      }
    }
  }
  return index;
}

const isSingle = (format?: string[]) =>
  Boolean(format?.some((f) => /^(7"|single|ep|maxi-single|flexi-disc)$/i.test(f.trim())));
const isAlbum = (format?: string[]) => Boolean(format?.some((f) => /^(lp|album)$/i.test(f.trim())));

/** cuántas palabras dicen algo: «Canciones de Navidad» son dos */
const plainWords = (t: string) => t.split(" ").filter((w) => !/^(de|del|la|las|el|los|the|of|and|a)$/.test(w)).length;

function levelOf(
  c: Candidate,
  artist: Who[],
  title: Title,
  mine: Entry,
): OwnedLevel | null {
  const people = sameWho(artist, mine.who);
  if (people === "no") return null;
  const exact = title.core === mine.title.core;
  // los paréntesis se quitan de un lado, no de los dos: «X (A)» y «X (B)» no
  // son el mismo disco por llamarse los dos X
  if (!exact && title.bare !== mine.title.core && title.core !== mine.title.bare) return null;

  const generic = GENERIC.test(title.core);
  if (people === "alias") return exact ? "maybe" : null;
  if (people === "maybe") return exact && !generic ? "maybe" : null;
  if (!exact) return generic ? null : "maybe";
  // «Greatest Hits» hay varios; y «Weezer», de Weezer, también
  if (generic || mine.who.some((w) => w.name === title.core)) return "maybe";
  /* «Varios - Boleros» lo han hecho muchos sellos. Con un título de verdad, un
     volumen o una película, ya es el mismo. */
  if (mine.who.some((w) => w.various) && !title.film && !mine.title.film && plainWords(title.core) < 3)
    return "maybe";
  // el single de «Hotel California» no es el LP
  const songs = mine.vinyl.tracklist?.length ?? 0;
  if (isSingle(c.format) && (songs === 0 || songs > 6)) return "maybe";
  if (isAlbum(c.format) && !isSingle(c.format) && songs > 0 && songs < 4) return "maybe";
  return "edition";
}

/** lo tuyo que más se parece a este disco del catálogo, o null */
export function findOwned(c: Candidate, index: OwnedIndex): OwnedMatch | null {
  const out = (e: Entry, level: OwnedLevel): OwnedMatch => ({
    level,
    place: e.place,
    listName: e.listName,
    listId: e.listId,
    vinyl: e.vinyl,
  });
  const exact = c.isMaster ? undefined : index.byRelease.get(c.id);
  // esta edición solo está en deseos: puede que otra sí la tengas, y eso manda
  if (exact && exact.place !== "wishlist") return out(exact, "same");

  const [by, album] = halves(c.title);
  const artist = who(by);
  let best: OwnedMatch | null = exact ? out(exact, "same") : null;
  const rank = (m: OwnedMatch) =>
    // tenerlo pesa más que desearlo; después, lo seguro antes que lo dudoso
    (m.place === "wishlist" ? 100 : 0) + LEVEL_ORDER.indexOf(m.level) * 10 + PLACE_ORDER.indexOf(m.place);
  for (const spelling of spellings(album)) {
    const title = titleKeys(spelling);
    for (const k of new Set([title.core, title.bare])) {
      for (const e of index.byTitle.get(k) ?? []) {
        const level = levelOf(c, artist, title, e);
        if (!level) continue;
        // un «puede que» sobre un deseo no ayuda a nadie
        if (level === "maybe" && e.place === "wishlist") continue;
        const m = out(e, level);
        if (!best || rank(m) < rank(best)) best = m;
      }
    }
  }
  return best;
}

/** ¿se para a preguntar antes de guardarlo en `listId`? Tenerlo solo en deseos no es tenerlo */
export const asksFirst = (m: OwnedMatch | null, listId: string): m is OwnedMatch =>
  Boolean(m && (m.place !== "wishlist" || m.listId === listId));

/**
 * ¿Guardarlo en `list` añade algo?
 *
 * Una edición está una vez en la biblioteca: repetir la misma en la misma
 * lista no hace nada, y mandarla a deseos la saca de tu colección. Un botón
 * que dice «Añadir igualmente» no puede hacer eso.
 */
export const addsSomething = (m: OwnedMatch, list: Collection | null | undefined) =>
  m.level !== "same" ||
  Boolean(list && kindOf(list) !== "wishlist" && !list.vinylIds.includes(m.vinyl.id));

/** dicho desde la lista donde lo ibas a guardar: si ya está ahí, es esa la que se nombra */
export const seenFrom = (m: OwnedMatch | null, list: Collection | null | undefined): OwnedMatch | null =>
  m?.level === "same" && list?.vinylIds.includes(m.vinyl.id) ? { ...m, listId: list.id, listName: list.name } : m;

/**
 * La lista que ya tiene justo este disco y hace que guardarlo en `listId` no
 * sume nada o lo saque de la colección. De una obra no se sabe qué edición es
 * hasta que el catálogo la da, así que se mira otra vez con el disco delante.
 */
export function alreadyIn(vinylId: string, listId: string, collections: Collection[]): Collection | null {
  const held = collections.filter((c) => !c.sharedBy && c.vinylIds.includes(vinylId));
  const dest = collections.find((c) => c.id === listId);
  return (
    collections.find((c) => c.id === listId && c.vinylIds.includes(vinylId)) ??
    (dest && kindOf(dest) === "wishlist" ? (held.find((c) => kindOf(c) !== "wishlist") ?? null) : null)
  );
}

/** «1977, España», con lo que se sepa */
export const editionOf = (v: { year?: number | null; country?: string | null }) =>
  [v.year || null, v.country === "Unknown" ? null : countryLabel(v.country)]
    .filter(Boolean)
    .join(", ")
    // que no se parta en dos líneas
    .replace("EE. UU.", "EE.\u00a0UU.");

/** la frase, igual en el escáner, en el buscador y en el ordenador */
export function ownedLine(m: OwnedMatch, isMaster = false): string {
  const which = editionOf(m.vinyl);
  const tail = which ? `: ${which}` : "";
  if (m.level === "same") return m.place === "wishlist" ? "Ya está en tus deseos" : `Ya está en ${m.listName}`;
  if (m.place === "wishlist") return `Otra edición en tus deseos${tail}`;
  if (m.level === "maybe") return `Puede que ya lo tengas${tail}`;
  if (m.place === "rack") return `Otra edición en ${m.listName}${tail}`;
  return `${isMaster ? "Ya lo tienes" : "Tienes otra edición"}${tail}`;
}

/** el título de la hoja que compara los dos */
export function ownedTitle(m: OwnedMatch, isMaster = false): string {
  if (m.place === "wishlist") return m.level === "same" ? "Ya está en tus deseos" : "Otra edición en tus deseos";
  if (m.level === "same") return "Ya tienes este disco";
  if (m.level === "maybe") return "Puede que ya lo tengas";
  return isMaster ? "Ya lo tienes" : "Tienes otra edición";
}
