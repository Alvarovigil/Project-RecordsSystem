/**
 * Cómo se cuentan una persona y un artista en su frase de presentación.
 *
 * Los datos son los que son; lo que cambia es la voz. Con una sola plantilla,
 * el segundo perfil que abres ya suena a formulario. Cada frase tiene varias
 * maneras de decirse y la elige quién es y qué día es: dos personas seguidas no
 * suenan igual, y la misma no cambia mientras la miras.
 *
 * Solo se dice lo que se sabe. Una frase bonita que exagera («vuelve una y otra
 * vez», con dos discos) es peor que una seca.
 */

/** Un trozo de frase: texto, o un dato con el nombre de su hueco. */
export type Part = string | { slot: string; text: string };
type Values = Record<string, string | number>;

const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 0;
};

/** quien elige: la misma frase para la misma persona, el mismo día */
export const voice = (who: string, day: number) => {
  // cada día la siguiente, y no otra al azar, que podría ser la misma
  return <T>(what: string, ways: T[]): T => ways[(hash(`${who}·${what}`) + day) % ways.length];
};
type Voice = ReturnType<typeof voice>;

/** «Where Do We Go?» ya cierra la frase: detrás no va otro punto */
const endsSentence = (s: string) => /[.!?…]$/.test(s);

/** Rellena los {huecos}; lo que no es dato queda como texto. */
export function tell(template: string, values: Values): Part[] {
  const parts: Part[] = [];
  let closed = false;
  for (const piece of template.split(/(\{\w+\})/)) {
    const slot = piece.match(/^\{(\w+)\}$/)?.[1];
    if (slot) {
      const text = String(values[slot]);
      parts.push({ slot, text });
      closed = endsSentence(text);
      continue;
    }
    const text = closed ? piece.replace(/^\./, "") : piece;
    closed = false;
    if (text) parts.push(text);
  }
  return parts;
}

export const plain = (parts: Part[]) => parts.map((p) => (typeof p === "string" ? p : p.text)).join("");

const sentences = (list: Part[][]): Part[] => list.flatMap((s, i) => (i ? [" ", ...s] : s));

const count = (n: number, one: string, more: string) => `${n.toLocaleString("es-ES")} ${n === 1 ? one : more}`;

/** «rock y jazz», «pop e indie», «rock, funk y soul» */
export function together(names: string[]): string {
  const all = names.flatMap((n) => n.split(/ y /));
  if (all.length < 2) return all[0] ?? "";
  const last = all[all.length - 1];
  return `${all.slice(0, -1).join(", ")} ${/^i|^hi(?!p)/i.test(last) ? "e" : "y"} ${last}`;
}

/** «clásica» es un adjetivo: suelto en una frase se queda cojo */
const LOOSE = new Set([
  "clásica", "latina", "infantil", "experimental", "abstracta", "contemporánea", "clásica moderna", "vocal", "minimal",
]);
const said = (genre: string) => {
  const g = genre.toLowerCase().replace("abstracto", "abstracta");
  if (g === "modal") return "jazz modal";
  if (g === "fusion") return "jazz fusión";
  return LOOSE.has(g) ? `música ${g}` : g;
};
/** los estilos llegan ya escritos y con sus siglas («UK garage») */
const saidStyle = (style: string) => (/[A-Z]{2}/.test(style) ? style : said(style));

export type PersonFacts = {
  mine: boolean;
  records: number;
  racks: number;
  /** uno o dos, como se llaman en la app */
  genres: string[];
  /** uno, o dos empatados */
  artists: { name: string; count: number }[];
  /** el primero que tenéis los dos, y cuántos son */
  shared: { title: string; count: number } | null;
};

/** huecos: records, racks, genres, artist0, artist1, shared */
export function tellPerson(f: PersonFacts, say: Voice): Part[] {
  const me = f.mine;
  const { artists } = f;
  const values: Values = {
    records: count(f.records, "disco", "discos"),
    racks: count(f.racks, "rack", "racks"),
    genres: together(f.genres.map(said)),
    artist0: artists[0]?.name ?? "",
    artist1: artists[1]?.name ?? "",
    n: count(artists[0]?.count ?? 0, "disco", "discos"),
    shared: f.shared?.title ?? "",
    more: count((f.shared?.count ?? 1) - 1, "disco", "discos"),
  };
  const all = f.racks > 0 ? "{records} y {racks}" : "{records}";
  const out: string[] = [];

  if (f.records === 0)
    out.push(
      f.racks > 0
        ? `${me ? "Tienes" : "Tiene"} {racks}, y todavía ningún disco.`
        : `Todavía no ${me ? "tienes" : "tiene"} discos.`,
    );
  else if (f.genres.length > 1)
    out.push(
      say("abre", [
        `${all}, entre {genres}.`,
        `Colecciona${me ? "s" : ""} sobre todo {genres}. ${me ? "Llevas" : "Lleva"} ${all}.`,
        `${all}, con mucho de {genres}.`,
        `Lo ${me ? "tuyo" : "suyo"} es una mezcla de {genres}: ${all}.`,
      ]),
    );
  else if (f.genres.length)
    out.push(
      say("abre", [
        `${all}, sobre todo {genres}.`,
        `Colecciona${me ? "s" : ""} sobre todo {genres}. ${me ? "Llevas" : "Lleva"} ${all}.`,
        `${me ? "Tienes" : "Tiene"} ${all}, y lo que más se repite es {genres}.`,
        `Mucho {genres} y algo más: ${all}.`,
      ]),
    );
  else out.push(say("abre", [`${all}.`, `${me ? "Tienes" : "Tiene"} ${all}.`, `${me ? "Llevas" : "Lleva"} ${all}.`]));

  if (artists.length > 1)
    out.push(
      say("artistas", [
        `${me ? "Tus" : "Sus"} artistas de cabecera son {artist0} y {artist1}, con {n} de cada.`,
        `Los nombres que más se repiten son {artist0} y {artist1}, con {n} de cada.`,
        `De nadie ${me ? "tienes" : "tiene"} tanto como de {artist0} y {artist1}: {n} de cada.`,
        `${me ? "Tu" : "Su"} debilidad va a medias entre {artist0} y {artist1}, con {n} de cada.`,
      ]),
    );
  else if (artists.length)
    out.push(
      say("artistas", [
        `${me ? "Tu" : "Su"} artista de cabecera es {artist0}, con {n}.`,
        `Quien más se repite es {artist0}, con {n}.`,
        `De nadie ${me ? "tienes" : "tiene"} tanto como de {artist0}: {n}.`,
        `${me ? "Tu" : "Su"} debilidad es {artist0}, con {n}.`,
      ]),
    );

  if (f.shared)
    out.push(
      f.shared.count > 1
        ? say("comun", [
            "Tenéis en común {shared} y {more} más.",
            "Coincidís en {shared} y en {more} más.",
            "{shared} está en las dos colecciones, y no es lo único: hay {more} más.",
          ])
        : say("comun", [
            "Tenéis en común {shared}.",
            "Coincidís en {shared}.",
            "{shared} está en las dos colecciones.",
          ]),
    );

  return grouped(out, values);
}

type Titled = { title: string; year: number | null };
export type ArtistSaid = {
  visitor: boolean;
  /** lo que hace: uno o dos estilos, o el género a falta de ellos */
  styles: string[];
  mostHad: (Titled & { have?: number }) | null;
  mostWanted: Titled | null;
  /** el segundo que más gente tiene */
  alsoHad?: Titled | null;
  /** solo de discografías que se conocen enteras */
  albums?: { count: number; first: Titled; last: Titled } | null;
  owned: number;
  total: number;
  /** hay más de los que se han podido contar */
  cut: boolean;
};

/** huecos: styles, had, wanted, also, first, last, albums, owned, missing, total */
export function tellArtist(f: ArtistSaid, say: Voice): Part[] {
  const missing = f.total - f.owned;
  const values: Values = {
    styles: together(f.styles.map(saidStyle)),
    had: f.mostHad?.title ?? "",
    hadYear: f.mostHad?.year ?? "",
    have: roundly(f.mostHad?.have ?? 0),
    wanted: f.mostWanted?.title ?? "",
    also: f.alsoHad?.title ?? "",
    first: f.albums?.first.title ?? "",
    firstYear: f.albums?.first.year ?? "",
    last: f.albums?.last.title ?? "",
    lastYear: f.albums?.last.year ?? "",
    albums: count(f.albums?.count ?? 0, "álbum", "álbumes"),
    owned: count(f.owned, "disco suyo", "discos suyos"),
    ownedN: f.owned.toLocaleString("es-ES"),
    missing: missing.toLocaleString("es-ES"),
    total: count(f.total, "disco", "discos"),
    totalN: f.total.toLocaleString("es-ES"),
  };
  const out: string[] = [];

  if (f.styles.length)
    out.push(
      say(
        "estilo",
        f.styles.length > 1
          ? ["Se mueve entre {styles}.", "Lo suyo es una mezcla de {styles}.", "Reparte sus discos entre {styles}."]
          : ["Hace {styles}.", "Suena a {styles}.", "Lo suyo: {styles}."],
      ),
    );

  // aquí sí cambia lo que se cuenta, entre lo que se sabe de cada cual
  const angles: string[][] = [];
  if (f.mostHad) {
    angles.push([
      f.mostWanted
        ? "Su disco más coleccionado es {had}, y el más buscado, {wanted}."
        : f.mostHad.year
          ? "Su disco más coleccionado es {had}, de {hadYear}."
          : "Su disco más coleccionado es {had}.",
      ...(f.mostWanted ? ["El que más gente tiene es {had}; el que más gente busca, {wanted}."] : []),
    ]);
    if ((f.mostHad.have ?? 0) >= 1000)
      angles.push([
        "{had} está en más de {have} colecciones de todo el mundo.",
        "Más de {have} personas tienen {had} en casa.",
      ]);
    if (f.alsoHad)
      angles.push([
        "Los dos discos suyos que más gente tiene son {had} y {also}.",
        "{had} es el que más se colecciona, y detrás va {also}.",
      ]);
  }
  if (f.albums)
    angles.push([
      "Su primer álbum fue {first}, en {firstYear}, y el último es {last}, de {lastYear}.",
      ...(f.albums.count > 2 ? ["Lleva {albums}, desde {first}, de {firstYear}, hasta {last}, de {lastYear}."] : []),
    ]);
  if (angles.length) out.push(say("como", say("que", angles)));

  if (f.owned > 0) {
    if (f.cut) out.push(say("tuyos", ["Tienes {owned}.", "En tu colección hay {owned}."]));
    else if (missing > 0)
      out.push(
        say("tuyos", [
          `Tienes {owned} y te ${missing === 1 ? "falta" : "faltan"} {missing}.`,
          `En tu colección hay {owned}; ${missing === 1 ? "falta" : "faltan"} {missing} para tenerlo todo.`,
          `De sus {total}, ya tienes {ownedN}.`,
        ]),
      );
    else
      out.push(
        f.total === 1 ? "Tienes {owned}." : say("tuyos", ["Tienes {owned}: no te falta ninguno.", "Sus {total} están en tu colección."]),
      );
  } else if (f.total > 0) {
    const some = f.cut ? "Más de {total}" : "{total}";
    out.push(
      f.visitor
        ? `${some} en el catálogo.`
        : say("tuyos", [
            `${some} en el catálogo, y todavía no tienes ninguno.`,
            `Aún no tienes nada suyo, y hay ${some.replace("Más", "más")} para empezar.`,
          ]),
    );
  }

  return grouped(out, values);
}

const grouped = (templates: string[], values: Values) => sentences(templates.map((t) => tell(t, values)));

/** «26.000», no «26.341»: detrás de un «más de» la cifra exacta sobra */
function roundly(n: number): string {
  const step = 10 ** Math.max(0, String(Math.floor(n)).length - 2);
  return (Math.floor(n / step) * step).toLocaleString("es-ES", { useGrouping: true });
}
