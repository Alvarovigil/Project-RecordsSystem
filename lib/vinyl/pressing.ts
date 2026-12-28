import type { Pressing } from "@/lib/types";

/**
 * De qué está hecho un disco, leído de lo que la gente escribe de su edición.
 *
 * El catálogo no tiene un campo de color: hay una nota libre junto al formato
 * («180gr, Red», «Black/Brown/Clear Swirl», «Blue & Orange Splatter Biovinyl,
 * Anniversary Edition»). Aquí se separa el color del resto. Lo que habla de la
 * funda, de la galleta o de una pegatina no es el vinilo. Si nadie dice nada, el
 * disco es negro; y si alguien dice que es de color pero no cuál, no se inventa.
 */
export type Finish =
  | "opaque"
  | "translucent"
  | "clear"
  | "marble"
  | "splatter"
  | "swirl"
  | "smoke"
  | "split"
  | "core"
  | "galaxy"
  | "glow";

export type Tint = { name: string; hex: string };

export type VinylLook = {
  finish: Finish;
  /** el del fondo primero */
  colors: Tint[];
  /** deja pasar la luz por igual en todo el disco */
  sheer: boolean;
  /** varios discos y varios colores, y no se sabe cómo se reparten */
  loose?: boolean;
};

/**
 * Los colores, como se escriben y como se dicen. En orden: los de dos palabras
 * antes, para que «sky blue» no se quede en azul.
 */
const TINTS: [RegExp, string, string][] = [
  [/\bcoke[- ]bottle( green| clear)?\b/, "verde botella", "#7fae96"],
  [/\b(crystal|ultra)?[- ]?clear\b|\btransparent[e]?\b|\bcrystal\b/, "transparente", "#e9ecec"],
  [/\bsky[- ]blue\b|\bbaby blue\b|\blight blue\b|\bpowder blue\b|\bice blue\b/, "azul cielo", "#8cc3e6"],
  [/\bnavy( blue)?\b|\bdark blue\b|\bmidnight( blue)?\b/, "azul noche", "#1b2a5c"],
  [/\b(royal|cobalt|electric) blue\b|\bcobalt\b/, "azul eléctrico", "#1c3fd0"],
  [/\bsea ?(glass|foam)( green)?\b|\bmint( green)?\b/, "verde agua", "#a5dcc6"],
  [/\b(neon|fluorescent|lime|electric)[- ]green\b|\blime\b/, "verde lima", "#a4dd2e"],
  [/\bolive( green)?\b|\barmy green\b|\bswamp green\b/, "verde oliva", "#6d7233"],
  [/\bdark green\b|\bforest( green)?\b|\bbottle green\b|\bemerald( green)?\b/, "verde oscuro", "#0f5a3c"],
  [/\bneon pink\b|\bhot pink\b|\bmagenta\b|\bfuchsia\b/, "fucsia", "#e8308c"],
  [/\bneon orange\b/, "naranja flúor", "#ff6a1a"],
  [/\bneon yellow\b/, "amarillo flúor", "#e9f23a"],
  [/\b(ox)?blood( red)?\b|\bmaroon\b|\bburgundy\b|\bwine( red)?\b|\bdark red\b|\bcrimson\b/, "granate", "#7a1424"],
  [/\bruby( red)?\b/, "rubí", "#b0112e"],
  [/(\bbone\b|\bcream\b|\bivory\b|\boff[- ]?white\b|\beggshell\b|\bmilky\b|\bmilk\b)( white)?/, "crema", "#efe6cf"],
  [/\b(turquoise|teal|aqua( ?marine)?|cyan)( (blue|green))?\b/, "turquesa", "#2bb5b0"],
  [/\bblack ice\b|\bsmok(e|ey|y) (grey|gray|black)\b/, "gris humo", "#55524e"],
  [/\bcoral\b|\bsalmon\b/, "coral", "#f2745f"],
  [/\bpeach\b|\bapricot\b/, "melocotón", "#f4b08c"],
  [/\bamber\b|\bhoney\b|\bcognac\b|\bwhisk(e)?y\b/, "ámbar", "#cf8420"],
  [/\bmustard\b/, "mostaza", "#cf9f27"],
  [/\brose[- ]gold\b/, "oro rosa", "#d9a08c"],
  [/\brust\b/, "óxido", "#9c4a24"],
  [/\bchampagne\b/, "champán", "#e6d3a8"],
  [/\bbronze\b|\bcopper\b/, "cobre", "#ad6a3c"],
  [/\bgold(en)?\b|\bdorado\b/, "dorado", "#cda349"],
  [/\bsilver\b/, "plateado", "#b9bcc0"],
  [/\blavender\b|\blilac\b/, "lavanda", "#b8a2dc"],
  [/\bviolet( purple)?\b|\bvioleta\b/, "violeta", "#6f3fb5"],
  [/\bpurple\b|\bmorado\b/, "morado", "#6a2a92"],
  [/\bindigo\b/, "índigo", "#35308f"],
  [/\bpink\b|\brosa\b|\brose\b/, "rosa", "#f08cb0"],
  [/\bred\b|\brojo\b|\bcherry\b|\bscarlet\b/, "rojo", "#d3202b"],
  [/\borange\b|\bnaranja\b|\btangerine\b/, "naranja", "#ee6c1f"],
  [/\byellow\b|\bamarillo\b|\blemon\b/, "amarillo", "#f3cf2f"],
  [/\bgreen\b|\bverde\b/, "verde", "#1f8f4a"],
  [/\bblue\b|\bazul\b/, "azul", "#1f5fc4"],
  [/\bbrown\b|\bchocolate\b|\bcoffee\b/, "marrón", "#6b4023"],
  [/\bsand\b|\bbeige\b|\btan\b/, "arena", "#d6bd92"],
  [/\bgr[ae]y\b|\bash\b|\bslate\b/, "gris", "#8b8d90"],
  [/\bwhite\b|\bblanco\b/, "blanco", "#f3f1ec"],
  [/\bblack\b|\bnegro\b/, "negro", "#0d0d0e"],
];
const CLEAR = "transparente";
export const BLACK: Tint = { name: "negro", hex: "#0d0d0e" };
export const PLAIN: VinylLook = { finish: "opaque", colors: [BLACK], sheer: false };
/** dicen que es de color y no dicen cuál: no se dibuja */
export const UNKNOWN: VinylLook = { finish: "opaque", colors: [], sheer: false };

/** de qué se habla cuando no es del vinilo */
const ELSEWHERE =
  /\b(labels?|sleeves?|covers?|jackets?|stickers?|hype|obi|insert|booklet|inners?|outer|box|cardboard|text|print(ed|ing)?|logos?|center|centre|rings?|rim|font|letters?|lettering|barcode|poster|slipmat|cassette|shell|tray|spine|catalog(ue)?|titles?|borders?|background|stamp(ed)?|foil|tax code|bag|bags|gatefold|slipcase|pvc|numbered|embossed|(re)?mastered|pressing|logo)\b/;
/** nombres propios y oficios que llevan un color dentro */
const NAMES = /\bhalf[- ]speed( mastered)?\b|\b(cut|mastered|mixed|engineered) by\b.*|\bkevin gr[ae]y\b|\bblack friday\b|\bblue note\b/g;
/** habla del color sin decir cuál */
const COLOURED =
  /\b(multi[- ]?)?colou?r(ed|s)?\b|\brainbow\b|\btri[- ]?colou?r(ed)?\b|\btranslucent\b|\bsplatter(ed)?\b|\bmarbled?\b|\bswirl(ed)?\b|\beco[- ]?mix\b|\bgalaxy\b/;

const FINISHES: [RegExp, Finish][] = [
  [/glow(s|ing)?[- ]in[- ]the[- ]dark|\bphosphorescent\b|\bluminous\b/, "glow"],
  [/\b(splatter(ed)?|spatter(ed)?|speckled?|splashed?|splash|confetti|paint ?drops?)\b/, "splatter"],
  [/\bgalax(y|ies)\b|\bnebula\b|\bcosmic\b|\bcosmos\b/, "galaxy"],
  [/\bcolou?r[- ]in[- ]colou?r\b|\bblob\b|\binside\b|\bcore\b|\byolk\b|\bbullseye\b/, "core"],
  [/\b(half|split|side[- ]by[- ]side|half ?(and|&|\/) ?half|halves|tri[- ]?colou?r(ed)?|striped?|butterfly|pinwheel|quad)\b/, "split"],
  [/\bswirl(s|ed|y)?\b|\bvortex\b|\bmerge\b|\ba[- ]side\/b[- ]side\b|\btie[- ]dye\b/, "swirl"],
  [/\bsmok(e|ey|y|ed)\b|\bfog(gy)?\b|\bcloud(y|ed)?\b|\bhaze\b/, "smoke"],
  [/\bmarbl(e|ed|ing)?\b|\beco[- ]?(mix|vinyl|record)\b|\brecycled\b|\bstreak(s|ed)?\b|\bmix(ed)?\b/, "marble"],
];

const SHEER = /\b(translucent|trans\.?|transparent|see[- ]through|clear|crystal)\b/;

/** los colores de un trozo, en el orden en que se dicen */
function tintsIn(text: string): Tint[] {
  let left = text;
  const found: (Tint & { at: number })[] = [];
  for (const [re, name, hex] of TINTS)
    left = left.replace(new RegExp(re.source, "g"), (m: string, ...rest: unknown[]) => {
      const at = rest.find((r) => typeof r === "number") as number;
      if (!found.some((f) => f.name === name)) found.push({ name, hex, at });
      return " ".repeat(m.length);
    });
  const tints = found.sort((a, b) => a.at - b.at).map(({ name, hex }) => ({ name, hex }));
  /* «Clear Red» y «Transparent Blue» son un rojo y un azul que dejan pasar la
     luz, no un disco transparente con algo más */
  return tints.length > 1 ? tints.filter((t) => t.name !== CLEAR) : tints;
}

const JOIN = /\s*([/&+])\s*|\s+(and|with|w|in|inside|on|over)\b\s*/;
const isTogether = (join: string) => /^([/&+]|and)$/.test(join);

/**
 * Lo que un trozo dice del vinilo, sin lo que dice de otras cosas. «Red Vinyl
 * With Black Labels» habla del disco y de la galleta: se queda el disco. Pero en
 * «Red & Black Labels» los dos colores son de la galleta.
 */
function clauses(piece: string): { join: string; text: string }[] {
  const text = piece
    .toLowerCase()
    .replace(/[“”"']/g, "")
    .replace(/\bw\//g, " with ")
    .replace(NAMES, " ")
    .replace(/\b(vinyl|vinilo|wax)\s+(?=[a-z])(?!(and|with|in|inside|on|over)\b)/g, "$1 with ");
  const bits = text.split(JOIN).filter((b) => b !== undefined);
  const all = [{ join: "", text: bits[0].trim() }];
  for (let i = 1; i + 1 < bits.length; i += 2) all.push({ join: bits[i], text: bits[i + 1].trim() });
  // «Clear With Red Center»: ese centro es del vinilo
  for (const c of all)
    if (/\bcent(er|re)\b/.test(c.text) && tintsIn(c.text).length > 0 && !/\b(label|logo|ring)s?\b/.test(c.text))
      c.text = c.text.replace(/\bcent(er|re)\b/, "core");
  const kept = all.map((c) => !ELSEWHERE.test(c.text));
  for (let i = all.length - 1; i > 0; i--) if (!kept[i] && isTogether(all[i].join)) kept[i - 1] = false;
  return all.filter((c, i) => kept[i] && c.text);
}

const distinct = (tints: Tint[]) => tints.filter((t, i) => tints.findIndex((o) => o.name === t.name) === i);
const seeThrough = (colors: Tint[]) => colors.some((c) => c.name === CLEAR);

/** un trozo de la nota: el color que dice, o nada si habla de otra cosa */
export function readLook(piece: string): VinylLook | null {
  const said = clauses(piece);
  const text = said.map((c) => `${c.join} ${c.text}`).join(" ").trim();
  if (!text) return null;
  let finish = FINISHES.find(([re]) => re.test(text))?.[1];
  if (finish === "glow") {
    const [tint] = tintsIn(text.replace(FINISHES[0][0], " "));
    return { finish, colors: [tint && tint.name !== CLEAR ? tint : { name: "crema", hex: "#e6ecc9" }], sheer: false };
  }

  /* el fondo va delante, y es lo que viene detrás de «sobre» o «en»: «Red &
     Black Splatter On Clear», «Blue In Clear» */
  const base = said.findIndex((c) => /^(in|inside|on|over)$/.test(c.join));
  const order = base > 0 ? [...said.slice(base), ...said.slice(0, base)] : said;
  let colors = distinct(order.flatMap((c) => tintsIn(c.text)));
  if (colors.length === 0) return null;
  if (!finish && base > 0 && /^in/.test(said[base].join) && colors.length > 1) finish = "core";
  /* con un transparente entre los colores, los demás son macizos: en «Clear &
     Black Smoke» el humo es negro de verdad */
  const sheer = SHEER.test(text) && !(colors.length > 1 && seeThrough(colors));

  if (finish) return { finish, colors, sheer };
  // dos nombres pegados son un solo color, y el último es el que manda
  if (colors.length > 1 && said.length === 1) colors = colors.slice(-1);
  if (colors.length > 1) return { finish: "split", colors, sheer };
  if (colors[0].name === CLEAR) return { finish: "clear", colors, sheer: true };
  return { finish: sheer ? "translucent" : "opaque", colors, sheer };
}

const pieces = (text: string) => text.split(/[,;]|\s\|\s|\s-\s/).map((p) => p.trim()).filter(Boolean);

/** ¿este trozo del formato es el color? Para no repetirlo en inglés */
export const saysColor = (piece: string) =>
  readLook(piece) !== null || /^(translucent|transparent|(multi)?colou?red)( vinyl)?$/i.test(piece.trim());

/** una nota parte el color en trozos: «Translucent, Red», «Red, White & Blue Swirl» */
function readNote(text: string): VinylLook | null {
  const plain = (l: VinylLook) => ["opaque", "translucent", "clear"].includes(l.finish);
  const about = pieces(text)
    .map((p) => ({ look: readLook(p), said: clauses(p).map((c) => c.text).join(" ") }))
    .filter((p) => p.said);
  const look = about
    .map((p) => p.look)
    .filter((l): l is VinylLook => l !== null)
    .reduce<VinylLook | null>((sofar, next) => {
      if (!sofar) return next;
      const colors = distinct([...sofar.colors, ...next.colors]);
      // «Clear, Red» es un rojo translúcido, no un disco a medias
      if (plain(sofar) && plain(next) && seeThrough(colors) && colors.length === 2)
        return { finish: "translucent", colors: colors.filter((c) => c.name !== CLEAR), sheer: true };
      const finish = !plain(next) ? next.finish : !plain(sofar) ? sofar.finish : colors.length > 1 ? "split" : sofar.finish;
      return { finish, colors, sheer: (sofar.sheer || next.sheer) && !(colors.length > 1 && seeThrough(colors)) };
    }, null);
  if (!look) return about.some((p) => COLOURED.test(p.said)) ? UNKNOWN : null;
  // «Translucent» puede ir en un trozo suelto, antes o después del color
  const sheer = about.some((p) => /\b(translucent|transparent|see[- ]through)\b/.test(p.said));
  if (!sheer || look.sheer || seeThrough(look.colors)) return look;
  return { ...look, sheer, finish: look.finish === "opaque" ? "translucent" : look.finish };
}

/** lo que puede acompañar a un color sin decir cómo se reparte */
const NEUTRAL =
  /\b(vinyls?|vinilos?|wax|discs?|disks?|discos?|lps?|records?|colou?r(s|ed)?|opaque|solid|translucent|transparent|trans|clear|see[- ]through|light|dark|pale|bright|deep|pastel|neon|fluorescent|limited|edition|exclusive|sides?|one|the|of|bio|eco|heavyweight|gram(s|mes)?|\d+ ?(gr?|gm|grams?)?|lp\d|[a-h])\b/g;
const understood = (text: string) =>
  !/\p{L}/u.test([...TINTS.map(([re]) => re), ...FINISHES.map(([re]) => re), NEUTRAL].reduce((t, re) => t.replace(new RegExp(re.source, "g"), " "), text));
/** «one each», «one disc of each»: eso es justo uno de cada */
const ONE_EACH = /\b(one|1)( (disc|disk|lp|record|vinyl|colou?r))?( of)? each\b/g;


/**
 * «Blue and yellow», y son dos vinilos: uno azul y otro amarillo.
 *
 * Solo si hay justo un color por disco y se entiende todo lo que se dice de
 * ellos. Los efectos tienen mil nombres («Starburst», «Dipped», «Cornetto»), así
 * que no se buscan: si queda una palabra por entender, no se reparte. Con «Red &
 * Blue Splatter» el salpicado es de los dos; con «Yellow Marbled / Blue
 * Marbled», cada uno lleva el suyo.
 */
function onePerDisc(text: string, qty: number): VinylLook[] | null {
  const note = text.toLowerCase().replace(ONE_EACH, " ");
  // «Side A Red, Side B Blue» es un disco; con cara C ya son dos
  if (/\bsides?\b/.test(note) && !/\b[c-f]\b/.test(note)) return null;
  // los trozos que no hablan de color («Gatefold») no cuentan; dentro de uno que sí, todo
  const parts = pieces(note)
    .map((p) => clauses(p).map((c, i) => ({ ...c, join: i ? c.join : "" })))
    .filter((p) => p.some((c) => tintsIn(c.text).length > 0))
    .flat();
  const said = parts.filter((p) => tintsIn(p.text).length > 0);
  if (said.length !== qty || said.some((p) => p.join && !isTogether(p.join))) return null;
  if (parts.some((p) => !understood(p.text))) return null;
  const has = (p: { text: string }) => FINISHES.some(([re]) => re.test(p.text));
  const mixed = parts.filter(has).length;
  if (mixed && (mixed !== qty || !said.every(has))) return null;
  const looks = said.map((p) => readLook(p.text));
  if (!looks.every((l): l is VinylLook => l !== null) || distinct(looks.flatMap((l) => l.colors)).length < qty) return null;
  // «Clear, Red» es un rojo que deja pasar la luz
  if (looks.some((l) => l.finish === "clear") && said.every((p) => !p.join)) return null;
  // «translucent blue and yellow»: lo de translúcido vale para los dos
  const sheer = /\b(translucent|transparent|see[- ]through)\b/.test(note) && !/\b(opaque|solid)\b/.test(note);
  return looks.map((l) =>
    sheer && l.finish === "opaque" && l.colors[0].name !== BLACK.name && !looks.some((o) => o.finish === "clear")
      ? { ...l, finish: "translucent", sheer: true }
      : l,
  );
}

export type OneDisc = { look: VinylLook; size: Pressing["size"] };

/**
 * Los discos distintos de una edición, en orden. El que no dice nada es negro,
 * también cuando el de al lado es de color: un LP negro con un single rojo.
 */
export function discsOf(pressings: Pressing[], spread = true): OneDisc[] {
  const discs: OneDisc[] = [];
  for (const { text, size, qty = 1 } of pressings) {
    const whole = readNote(text) ?? PLAIN;
    // tres colores y dos discos, o un efecto que no conocemos: se dicen los colores, sin repartirlos
    const loose = qty > 1 && whole.finish === "split" && !/\bsides?\b/i.test(text) && !FINISHES.some(([re]) => re.test(text.toLowerCase()));
    for (const look of (spread && qty > 1 && onePerDisc(text, qty)) || [loose ? { ...whole, loose } : whole])
      if (!discs.some((d) => d.size === size && inSpanish(d.look) === inSpanish(look))) discs.push({ look, size });
  }
  return discs.length ? discs : [{ look: PLAIN, size: 12 }];
}

/** ¿el reparto lo suponemos por la nota? Entonces mandan las fotos */
export const supposed = (pressings: Pressing[]) => discsOf(pressings).length > discsOf(pressings, false).length;

/** ¿los apuntan uno a uno? Entonces no hay nada que suponer */
export const listed = (pressings: Pressing[]) =>
  pressings.every((p) => p.qty === 1) && discsOf(pressings).length === pressings.length;

type Shade = [number, number, number];
const shadeOf = (hex: string): Shade => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const apart = (a: Shade, b: Shade) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * El color, visto en una foto del disco cuando nadie lo ha escrito. Solo si es
 * un color de verdad: un negro con brillos sale gris, y un blanco en una foto
 * puede ser uno transparente sobre una mesa blanca.
 */
export function lookFromPhoto([r, g, b]: [number, number, number]): VinylLook {
  const max = Math.max(r, g, b);
  if (max < 80 || (max - Math.min(r, g, b)) / max < 0.45) return PLAIN;
  const far = (hex: string) => apart([r, g, b], shadeOf(hex));
  const [, name] = TINTS.filter(([, n]) => n !== CLEAR).reduce((a, c) => (far(c[2]) < far(a[2]) ? c : a));
  const hex = `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  return { finish: "opaque", colors: [{ name, hex }], sheer: false };
}

/**
 * De qué disco es una foto, por el color del vinilo que se ve en ella. Si dos se
 * parecen, de ninguno: la galleta de uno no se le pone al otro.
 */
export function discInPhoto(discs: OneDisc[], seen: Shade): number | null {
  const far = discs.map(({ look }) => {
    const solid = look.colors.filter((c) => c.name !== CLEAR).map((c) => shadeOf(c.hex));
    if (!solid.length) return apart(seen, [233, 236, 236]);
    const mean = (n: number) => solid.reduce((a, c) => a + c[n], 0) / solid.length;
    return apart(seen, [mean(0), mean(1), mean(2)]);
  });
  const [near, next = Infinity] = [...far].sort((a, b) => a - b);
  return near < 140 && near < next * 0.6 ? far.indexOf(near) : null;
}

const list = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${/^h?i/.test(names[names.length - 1]) ? "e" : "y"} ${names[names.length - 1]}`;

/** «Azul con salpicado naranja»: como lo diría quien vende el disco */
export function inSpanish({ finish, colors, sheer, loose }: VinylLook): string {
  if (colors.length === 0) return "De color";
  const [first, ...rest] = colors.map((c) => c.name);
  const see = sheer && first !== CLEAR ? " translúcido" : "";
  const all = list(colors.map((c) => c.name));
  const said = {
    opaque: first,
    clear: "transparente",
    translucent: `${first} translúcido`,
    marble: `${all}${see}, jaspeado`,
    splatter: rest.length ? `${first}${see} con salpicado ${list(rest)}` : `salpicado de ${first}`,
    swirl: `${all}${see}, en espiral`,
    smoke: `${all}${see}, ahumado`,
    split: loose ? `${all}${see}` : rest.length > 1 ? `a partes: ${all}` : rest.length ? `mitad ${first}, mitad ${rest[0]}` : first,
    core: rest.length ? `${first} con el centro ${list(rest)}` : first,
    galaxy: `galaxia ${all}`,
    glow: "brilla en la oscuridad",
  }[finish];
  return said[0].toUpperCase() + said.slice(1);
}

/** los de la edición entera; con `apart`, «Azul y amarillo, un disco de cada» */
export function discsInSpanish(looks: VinylLook[], apart: boolean): string {
  const said = [...new Set(looks.map(inSpanish))];
  if (said.length < 2 || said.some((s) => /,| y | con /.test(s))) return said.join(" · ");
  const all = list(said.map((s, i) => (i ? s[0].toLowerCase() + s.slice(1) : s)));
  return apart ? `${all}, un disco de cada` : all;
}

/**
 * La nota dice los colores, pero no siempre si van en discos distintos: «Red &
 * Black» son dos discos en una edición y uno jaspeado en otra. Lo dicen sus
 * fotos: si en ellas se ve un disco de cada, sí; si en cada disco están los dos
 * colores, no; y si no se ve, `null`.
 */
export function apartInPhotos(discs: OneDisc[], photos: Shade[][]): boolean | null {
  const inks = discs.map(({ look }) => look.colors.map((c) => shadeOf(c.hex)));
  const seen = new Set<number>();
  let mixed = 0;
  let judged = 0;
  for (const photo of photos) {
    const share = discs.map(() => 0);
    let near = 0;
    for (const c of photo) {
      const far = inks.map((own) => Math.min(...own.map((o) => apart(c, o))));
      const best = Math.min(...far);
      // lo que no se parece a ninguno es la mesa, el plato o el papel
      if (best > 120) continue;
      near++;
      share[far.indexOf(best)]++;
    }
    if (near < 24 || near < photo.length * 0.6) continue;
    judged++;
    share.forEach((n, i) => (share[i] = n / near));
    const most = Math.max(...share);
    if (most < 0.8) mixed++;
    else if (most > 0.88) seen.add(share.indexOf(most));
  }
  if (mixed && mixed * 2 >= judged) return false;
  if (seen.size === discs.length) return true;
  // vistas todas las caras y todas del mismo color; si se parecen («Yellow / Gold»), no prueba nada
  const unlike = inks.every((a, i) => inks.slice(i + 1).every((b) => a.every((x) => b.every((y) => apart(x, y) > 130))));
  return unlike && seen.size === 1 && judged >= discs.length * 2 ? false : null;
}
