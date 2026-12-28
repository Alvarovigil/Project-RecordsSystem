import type { SharedRecord } from "@/lib/wish-link";

/**
 * Una funda lisa con su vinilo dibujado.
 *
 * La de la casa lleva la marca encima y una foto: quien no conoce Rackr la
 * tomaría por la portada del disco que tiene que comprar.
 *
 * Con medidas propias: sin ellas la estantería en 3D no sabe pintarla.
 */
export const PLAIN = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="#1c1c1c"/><g fill="none" stroke="#f5f3ef" stroke-width="2"><circle cx="300" cy="300" r="170" opacity=".28"/><circle cx="300" cy="300" r="128" opacity=".12"/><circle cx="300" cy="300" r="94" opacity=".12"/><circle cx="300" cy="300" r="58" opacity=".28"/></g><circle cx="300" cy="300" r="7" fill="#f5f3ef" opacity=".4"/></svg>`,
)}`;

export const sleeveOf = (r: SharedRecord) => r.cover ?? PLAIN;
