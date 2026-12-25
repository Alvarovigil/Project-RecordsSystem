import { GRADE_LABEL, type Copy } from "@/lib/copy";
import type { Vinyl } from "@/lib/types";

/**
 * Tu colección, como una hoja de cálculo.
 *
 * Punto y coma y no coma: es lo que abre bien Excel en español (con coma lo
 * mete todo en una columna), y Numbers y Google Sheets lo detectan solos. Con
 * la marca BOM delante, para que las tildes no salgan rotas en Excel.
 *
 * «Tu copia» va incluida: el archivo es para ti, y sin tu nota y tus estados
 * no sería toda tu colección.
 *
 * Los discos son tuyos: esto es la puerta de salida, por si algún día te vas.
 */
export function collectionCsv(
  releases: Vinyl[],
  racksOf: (id: string) => string[],
  linkOf: (id: string) => string,
  wished: (id: string) => boolean = () => false,
  copies: Record<string, Copy> = {},
): string {
  // «Dónde»: lo que tienes y lo que solo quieres no pueden salir iguales
  const head = ["Artista", "Título", "Año", "Sello", "País", "Género", "Dónde", "Racks", "Disco", "Funda", "Pagado (€)", "Nota", "Enlace"];
  const rows = [...releases]
    .sort((a, b) => a.artist.localeCompare(b.artist, "es") || (a.year ?? 0) - (b.year ?? 0))
    .map((v) => [
      v.artist,
      v.title,
      v.year ? String(v.year) : "",
      cleanLabel(v.label ?? ""),
      v.country ?? "",
      v.genre ?? "",
      wished(v.id) ? "Deseos" : "Colección",
      racksOf(v.id).join(", "),
      ...copyCells(copies[v.id]),
      linkOf(v.id),
    ]);
  return "﻿" + [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

/** el precio, con coma y sin símbolo: así la hoja lo suma */
const copyCells = (c: Copy | undefined) => [
  c?.media ? GRADE_LABEL[c.media] : "",
  c?.sleeve ? GRADE_LABEL[c.sleeve] : "",
  c && c.paid !== null ? c.paid.toFixed(2).replace(".", ",") : "",
  c?.note.trim() ?? "",
];

/** «Darkroom (4)»: el número es cómo el catálogo distingue sellos homónimos, no parte del nombre */
const cleanLabel = (label: string) => label.replace(/\s*\(\d+\)$/, "");

const cell = (value: string) => (/[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
