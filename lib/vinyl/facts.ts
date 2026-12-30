import { pressingsOf } from "@/lib/editions";
import { tracksOf } from "@/lib/tracklist";
import type { DiscFacts } from "@/lib/types";

/** sin los «(2)» con que el catálogo distingue a dos que se llaman igual */
export const bareName = (s: string) => s.replace(/\s\(\d+\)/g, "").trim();

/**
 * De qué está hecho el disco: la nota de cada vinilo, donde se dice su color, y
 * las fotos que podrían ser su galleta. El catálogo no dice cuál es cuál, así
 * que van todas las cuadradas y la reconoce el detector (lib/vinyl/label).
 */
export function discFactsOf(release: any): DiscFacts {
  const pressings = pressingsOf(release.formats);
  const square = (release.images ?? []).map((i: any, n: number) => ({ ...i, n })).filter((i: any) => {
    const shape = (i.width ?? 0) / (i.height || 1);
    return typeof i.uri === "string" && shape > 0.85 && shape < 1.18;
  });
  // la portada, la última: casi nunca es la galleta, pero en un maxi sin funda sí
  const last = (i: any) => (i.type === "primary" ? 1 : 0);
  const photos = square
    .sort((a: any, b: any) => last(a) - last(b))
    .slice(0, 24)
    .map((i: any) => ({
      thumb: `/api/cover?url=${encodeURIComponent(i.uri150 || i.uri)}`,
      full: `/api/cover?url=${encodeURIComponent(i.uri)}`,
      n: i.n,
    }));
  const label = release.labels?.[0];
  return {
    pressings,
    photos: pressings.length ? photos : [],
    label: label?.name ? bareName(label.name) : null,
    catno: label?.catno && !/^none$/i.test(label.catno) ? label.catno : null,
    year: /^\d{4}/.exec(release.released ?? "")?.[0] ?? null,
    tracks: pressings.length ? tracksOf(release) : [],
  };
}
