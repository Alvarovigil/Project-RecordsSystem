import { bars } from "./bars";
import { groove } from "./groove";
import { heat } from "./heat";
import { sand } from "./sand";
import { silk } from "./silk";
import type { MakeVisual } from "./types";

/** en el orden en que se pasan al hacer clic; el nombre es lo que se lee */
export const VISUALS = [
  { id: "arena", name: "Arena", make: sand },
  { id: "calor", name: "Calor", make: heat },
  { id: "barras", name: "Barras", make: bars },
  { id: "surcos", name: "Surcos", make: groove },
  { id: "seda", name: "Seda", make: silk },
] as const satisfies readonly { id: string; name: string; make: MakeVisual }[];

export type VisualId = (typeof VISUALS)[number]["id"];

/** si el navegador no puede con los demás, este se pinta en cualquiera */
export const PLAIN = bars;
