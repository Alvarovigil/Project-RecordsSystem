import type { RecommendationSubject, ShallowProfile } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";

/** lo que se está recomendando, con lo justo para enseñarlo */
export type RecommendThing = {
  subject: RecommendationSubject;
  title: string;
  /** el artista, o de quién es el rack */
  subtitle: string;
  cover: string | null;
  /** el disco entero, si puede no estar guardado aún en Rackr: se guarda al enviar */
  record?: Vinyl;
};

export const PEOPLE_MAX = 5;

/** «Marta», «Marta y Teo», «Marta, Teo y 2 más» */
export function namesShort(people: Pick<ShallowProfile, "displayName">[]): string {
  const n = people.map((p) => p.displayName);
  if (n.length <= 1) return n[0] ?? "";
  if (n.length === 2) return `${n[0]} y ${n[1]}`;
  if (n.length === 3) return `${n[0]}, ${n[1]} y ${n[2]}`;
  return `${n[0]}, ${n[1]} y ${n.length - 2} más`;
}

export type SendFailure = { person: Pick<ShallowProfile, "displayName">; error: string };

/** así empieza lo que el servidor dice de una persona concreta: se pone su nombre */
const ONE = "A esta persona";
const sayFailure = ({ person, error }: SendFailure) =>
  error.startsWith(ONE)
    ? `A ${person.displayName}${error.slice(ONE.length)}`
    : `${person.displayName}: ${error}`;

/**
 * Lo que se dice cuando a alguien no le ha llegado. Si a todos les ha pasado
 * lo mismo (sin conexión, el tope del día) se dice una vez, no cinco.
 */
export function failureText(sent: Pick<ShallowProfile, "displayName">[], failed: SendFailure[]): string | null {
  if (failed.length === 0) return null;
  const head = sent.length > 0 ? `Enviado a ${namesShort(sent)}. ` : "No se ha enviado. ";
  const same = failed.every((f) => f.error === failed[0].error);
  // no le ha llegado a nadie y por lo mismo: sobra repetir a quién
  if (same && sent.length === 0 && !failed[0].error.startsWith(ONE)) return head + failed[0].error;
  if (same && failed.length > 1 && !failed[0].error.startsWith(ONE)) return `${head}${namesShort(failed.map((f) => f.person))}: ${failed[0].error}`;
  return head + failed.map(sayFailure).join(" ");
}

/** el número del catálogo que lleva la dirección de un disco, al final */
export function catalogueIdOf(slug: string): number | null {
  const m = slug.match(/-(\d{1,12})$/);
  return m ? Number(m[1]) : null;
}
