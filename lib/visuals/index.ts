import { dots } from "./dots";
import { glass } from "./glass";
import { heat } from "./heat";
import { label } from "./label";
import { sand } from "./sand";
import type { MakeVisual } from "./types";

/** en el orden en que se pasan al hacer clic; el nombre es lo que se lee */
export const VISUALS = [
  { id: "arena", name: "Arena", make: sand },
  { id: "calor", name: "Calor", make: heat },
  { id: "cristal", name: "Cristal", make: glass },
  { id: "puntos", name: "Puntos", make: dots },
  { id: "galleta", name: "Galleta", make: label, stage: true },
] as const satisfies readonly { id: string; name: string; make: MakeVisual; stage?: true }[];

export type VisualId = (typeof VISUALS)[number]["id"];

/** si el navegador no puede con los demás, este se pinta en cualquiera */
export const PLAIN = dots;
