/** El formato, como lo diría quien vende discos aquí. Lo que no está, se deja. */
const WORDS: Record<string, string> = {
  vinyl: "Vinilo",
  album: "Álbum",
  "mini-album": "Mini-álbum",
  single: "Sencillo",
  "maxi-single": "Maxi",
  compilation: "Recopilatorio",
  reissue: "Reedición",
  repress: "Reimpresión",
  remastered: "Remasterizado",
  "limited edition": "Edición limitada",
  "deluxe edition": "Edición deluxe",
  "anniversary edition": "Edición aniversario",
  "special edition": "Edición especial",
  "club edition": "Edición de club",
  "record store day": "Record Store Day",
  numbered: "Numerado",
  gatefold: "Funda desplegable",
  stereo: "Estéreo",
  "picture disc": "Picture disc",
  promo: "Promocional",
  "test pressing": "Prensado de prueba",
  "180 gram": "180 gramos",
  "180g": "180 gramos",
  "unofficial release": "No oficial",
  "box set": "Caja",
  "all media": "",
};

export function formatWords(formats: string[]): string[] {
  const words = formats
    .join(", ")
    .split(", ")
    .map((w) => {
      const [, qty = "", name] = w.trim().match(/^(\d+×\s*)?(.*)$/) ?? [];
      const said = WORDS[(name ?? "").toLowerCase()] ?? name ?? "";
      return said && qty && said === "Vinilo" ? `${parseInt(qty)} vinilos` : said && `${qty}${said}`;
    })
    .filter(Boolean);
  // una edición con dos discos repite «Vinilo · LP» por cada uno: se dice una vez
  return [...new Set(words)];
}
