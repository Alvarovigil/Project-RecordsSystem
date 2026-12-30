import { artistText } from "@/lib/record-text";

/** Lo que se escribe en el buscador: «vinilo», el disco y de quién es. */
export function buyWords({ title, artist }: { title: string; artist: string }): string {
  const who = artistText(artist);
  return ["vinilo", title.replace(/[()[\]"“”]/g, " "), who === "Varios artistas" ? "" : who]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Dónde mirar si está a la venta. Son búsquedas, no fichas: no se promete que lo tengan. */
export const SHOPS: { name: string; used?: boolean; url: (q: string) => string }[] = [
  { name: "Amazon", url: (q) => `https://www.amazon.es/s?k=${q}` },
  { name: "Fnac", url: (q) => `https://www.fnac.es/SearchResult/ResultList.aspx?Search=${q}` },
  { name: "eBay", used: true, url: (q) => `https://www.ebay.es/sch/i.html?_nkw=${q}` },
  { name: "Wallapop", used: true, url: (q) => `https://es.wallapop.com/search?keywords=${q}` },
];

export const googleUrl = (words: string) => `https://www.google.com/search?q=${encodeURIComponent(words)}`;
export const shopUrl = (shop: (typeof SHOPS)[number], words: string) => shop.url(encodeURIComponent(words));
