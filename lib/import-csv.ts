import type { ImportTarget } from "@/lib/data/types";

/**
 * El archivo que se baja de otra web con tu colección, leído en tu navegador.
 *
 * De él solo sale una lista de números de disco. Los títulos, las notas, el
 * estado y los precios se quedan en el archivo: la ficha se lee del catálogo y
 * lo que apuntaste en otro sitio no se trae.
 *
 * Las columnas se buscan por su nombre y no por su sitio, y el separador se
 * deduce, así que un archivo abierto y vuelto a guardar en Excel también vale.
 */
export type CollectionFile =
  | {
      ok: true;
      /** lo que parece ser; `null` si no se sabe y hay que preguntarlo */
      target: ImportTarget | null;
      /** números de disco, sin repetir y en el orden del archivo */
      ids: number[];
      /** filas con otro formato (CD, casete…): no se traen */
      notVinyl: number;
      /** filas repetidas o sin número de disco */
      skipped: number;
    }
  | { ok: false; error: string };

export const IMPORT_MAX = 5000;
/** 10 MB: una colección de cinco mil discos ocupa uno */
const MAX_BYTES = 10 * 1024 * 1024;

export async function readCollectionFile(file: Blob): Promise<CollectionFile> {
  if (file.size > MAX_BYTES) return { ok: false, error: "Ese archivo es demasiado grande." };
  const bytes = await file.arrayBuffer();
  return parseCollectionCsv(decode(new Uint8Array(bytes)));
}

function decode(bytes: Uint8Array): string {
  // UTF-16 («texto Unicode» de Excel): una de cada dos letras es un cero
  const [a, b] = bytes;
  if ((a === 0xff && b === 0xfe) || (a && b === 0)) return new TextDecoder("utf-16le").decode(bytes);
  if ((a === 0xfe && b === 0xff) || (a === 0 && b)) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // guardado desde un Excel antiguo
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const VINYL = /(vinyl|\blp\b|\d+xlp\b|\d"|shellac|flexi|acetate|lathe)/i;
/**
 * Fuera solo lo que dice ser otra cosa. Lo que no se sabe («EP», «Box, Comp»)
 * pasa: al leer su ficha del catálogo se ve si es un vinilo.
 */
const OTHER = /\b(cdr?|\d+xcdr?|sacd|hdcd|cass|cassette|\d+xcass|dvdr?|\d+xdvdr?|vhs|blu-ray|file|minidisc|dcc|dat|8-trk|reel|memory stick|usb)\b/i;

export function parseCollectionCsv(text: string): CollectionFile {
  // Excel puede poner delante una línea «sep=;»
  const clean = text.replace(/^\uFEFF/, "").replace(/^\s*(sep=.\s*[\r\n]+)?\s*/i, "");
  const [head, ...rows] = parseCsv(clean, separatorOf(clean));
  const names = (head ?? []).map((h) => h.trim().toLowerCase().replace(/[\s_]+/g, " "));
  const idAt = names.indexOf("release id");
  if (idAt < 0)
    return {
      ok: false,
      error: "No reconocemos este archivo. Tiene que ser el CSV de tu colección, tal como se descarga.",
    };
  const formatAt = names.indexOf("format");
  const isCollection = names.some((n) => n === "collectionfolder" || n.startsWith("collection "));

  const ids = new Set<number>();
  let notVinyl = 0;
  let skipped = 0;
  for (const row of rows) {
    if (row.every((c) => !c.trim())) continue;
    const raw = (row[idAt] ?? "").trim();
    const id = /^\d{1,12}$/.test(raw) ? Number(raw) : 0;
    const format = formatAt < 0 ? "" : (row[formatAt] ?? "").trim();
    if (!id || ids.has(id)) skipped++;
    else if (OTHER.test(format) && !VINYL.test(format)) notVinyl++;
    else ids.add(id);
  }
  if (ids.size === 0)
    return { ok: false, error: notVinyl ? "En este archivo no hay vinilos." : "Este archivo no tiene discos." };
  if (ids.size > IMPORT_MAX)
    return {
      ok: false,
      error: `Son ${ids.size.toLocaleString("es-ES")} discos y caben ${IMPORT_MAX.toLocaleString("es-ES")} por archivo. Pártelo en dos.`,
    };
  return { ok: true, target: isCollection ? "collection" : null, ids: [...ids], notVinyl, skipped };
}

/** el que más sale en la primera línea, fuera de comillas */
function separatorOf(text: string): string {
  const first = text.slice(0, 4000).split(/\r?\n/)[0].replace(/"[^"]*"/g, "");
  const times = (c: string) => first.split(c).length;
  return [",", ";", "\t"].reduce((best, c) => (times(c) > times(best) ? c : best));
}

/**
 * `multiline`: una celda entre comillas puede ocupar varias líneas. Si unas no
 * se cierran, o se cierran a mitad de una celda, falta alguna y se habría
 * tragado otras filas: se lee otra vez, línea a línea.
 */
function parseCsv(text: string, sep: string, multiline = true): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (!multiline && (c === "\n" || c === "\r")) {
        quoted = false;
        i--;
      } else if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else {
        quoted = false;
        const next = text[i + 1];
        if (multiline && next !== undefined && ![sep, "\r", "\n"].includes(next)) return parseCsv(text, sep, false);
      }
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted && multiline) return parseCsv(text, sep, false);
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}
