import type { SearchMode } from "@/lib/search-door";
import { RECENTS_KEY } from "@/lib/site";

/**
 * Lo último que se ha buscado, en este navegador.
 *
 * Cada búsqueda recuerda en qué pestaña se hizo (discos, personas o racks):
 * repetirla en otra no encontraría nada. Las guardadas antes de eso son
 * solo la frase, y eran de discos.
 */
export type RecentMode = SearchMode;
export type Recent = { q: string; mode: RecentMode };

const MAX = 16;
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function parseRecents(raw: string | null): Recent[] {
  try {
    const list = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.flatMap((x): Recent[] => {
      if (typeof x === "string") return x.trim() ? [{ q: x, mode: "vinyls" }] : [];
      if (typeof x?.q !== "string" || !x.q.trim()) return [];
      return [{ q: x.q, mode: x.mode === "people" || x.mode === "racks" ? x.mode : "vinyls" }];
    });
  } catch {
    return [];
  }
}

/**
 * La nueva, la primera. No se repite, y si solo sigue a la última («radio» →
 * «radiohead») ocupa su sitio: a medio escribir no era otra búsqueda.
 */
export function withRecent(list: Recent[], next: Recent): Recent[] {
  const q = next.q.trim();
  const k = norm(q);
  if (k.length < 2) return list;
  const [last] = list;
  const grew = last && last.mode === next.mode && k !== norm(last.q) && k.startsWith(norm(last.q));
  const rest = (grew ? list.slice(1) : list).filter((r) => r.mode !== next.mode || norm(r.q) !== k);
  return [{ q, mode: next.mode }, ...rest].slice(0, MAX);
}

export const withoutRecent = (list: Recent[], gone: Recent) =>
  list.filter((r) => r.mode !== gone.mode || r.q !== gone.q);

export function readRecents(): Recent[] {
  try {
    return parseRecents(localStorage.getItem(RECENTS_KEY));
  } catch {
    return [];
  }
}

export function writeRecents(list: Recent[]) {
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(list));
  } catch {
    /* sin sitio donde guardarlas, no hay historial */
  }
}
