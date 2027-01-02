import type { CoverOption } from "@/app/api/discogs/covers/route";
import { faceOf, loadImage, sameFace, type Face } from "@/lib/cover-sharper";
import type { Edition, Editions } from "@/lib/editions";
import { discsInSpanish, discsOf, inSpanish, PLAIN, type OneDisc } from "@/lib/vinyl/pressing";

/** Las ediciones de un disco, pedidas una vez por visita. Un fallo no se guarda. */
const asked = new Map<number, Promise<Editions | null>>();
const answered = new Map<number, Editions>();
/** lo que ya se sabe, sin pedir nada */
export const knownEditions = (id: number): Editions | null => answered.get(id) ?? null;
export function loadEditions(id: number): Promise<Editions | null> {
  const known = asked.get(id);
  if (known) return known;
  const p = fetch(`/api/discogs/editions?id=${id}`)
    .then((r) => r.json())
    .then((d: Editions & { unavailable?: boolean }) => (d.unavailable || !d.editions?.length ? null : d))
    .catch(() => null);
  asked.set(id, p);
  void p.then((d) => (d ? answered.set(id, d) : asked.delete(id)));
  return p;
}

/** sus vinilos, para dibujarlos; ninguno si llevan un dibujo impreso que no tenemos */
export const discsIn = (e: Edition): OneDisc[] =>
  e.pressings.length && !e.pressings[0].picture ? discsOf(e.pressings).filter((d) => d.look.colors.length) : [];

/** «Amarillo y morado»; `null` si es negro o no lo dice nadie */
export function colourIn(e: Edition): string | null {
  if (e.pressings[0]?.picture) return "Con dibujo impreso";
  const looks = discsOf(e.pressings).map((d) => d.look);
  if (looks.every((l) => l === PLAIN)) return null;
  if (looks.length > 2) return discsInSpanish(looks, false);
  const [first, ...rest] = [...new Set(looks.map(inSpanish))];
  return [first, ...rest.map((r) => r[0].toLowerCase() + r.slice(1))].join(" y ").replace(/ y (i)/, " e $1");
}

const PATIENCE = 6000;

/**
 * Las portadas distintas. El catálogo tiene la misma fotografiada treinta
 * veces, una por edición, y elegir entre treinta iguales no es elegir. Se
 * comparan en pequeño y va delante una de cada; las repetidas quedan aparte,
 * por si alguien quiere justo esa foto. Las que no cargan no salen.
 */
export async function distinctCovers(options: CoverOption[], current: string) {
  const late = new Promise<null>((r) => setTimeout(() => r(null), PATIENCE));
  const look = async (src: string) => {
    const img = await Promise.race([loadImage(src), late]);
    return img && faceOf(img);
  };
  const [mine, ...faces] = await Promise.all([look(current), ...options.map((o) => look(o.thumb))]);
  const groups: { option: CoverOption; faces: Face[]; mine: boolean }[] = [];
  const all: CoverOption[] = [];
  options.forEach((option, i) => {
    const face = faces[i];
    if (!face) return;
    all.push(option);
    const same = groups.find((g) => g.faces.some((f) => sameFace(f, face)));
    if (same) same.faces.push(face);
    else groups.push({ option, faces: [face], mine: false });
    // la que tienes puesta es la que representa a las suyas
    if (option.url === current) Object.assign(same ?? groups[groups.length - 1], { option, mine: true });
  });
  if (mine && !groups.some((g) => g.mine)) {
    const near = groups.find((g) => g.faces.some((f) => sameFace(f, mine)));
    if (near) near.mine = true;
  }
  return { fronts: groups.map(({ option, mine }) => ({ ...option, mine })), all };
}

/** ¿la portada de esa edición es otra, y no la misma en otra foto? */
export async function isAnotherCover(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([loadImage(a), loadImage(b)]);
  return Boolean(x && y && !sameFace(faceOf(x), faceOf(y)));
}
