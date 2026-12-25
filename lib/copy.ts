/**
 * «Tu copia»: lo que es solo tuyo de un disco.
 *
 * El disco es del catálogo (compartido) y la edición también. Lo que no se
 * comparte es tu ejemplar: una nota, en qué estado están el disco y la funda,
 * y lo que pagaste. Por eso vive aparte, por persona, y es privado: nadie más
 * lo lee, ni siquiera con tu colección pública.
 *
 * Todo es opcional. Una copia vacía no se guarda: se borra.
 */

/** La escala corta de siempre en las tiendas: de nuevo a muy tocado. */
export const GRADES = ["M", "NM", "VG+", "VG", "G"] as const;
export type Grade = (typeof GRADES)[number];

export const GRADE_LABEL: Record<Grade, string> = {
  M: "Nuevo",
  NM: "Casi nuevo",
  "VG+": "Muy bueno",
  VG: "Bueno",
  G: "Tocado",
};

/** «funda casi nueva»: la funda es ella. */
export const GRADE_LABEL_F: Record<Grade, string> = {
  M: "nueva",
  NM: "casi nueva",
  "VG+": "muy buena",
  VG: "buena",
  G: "tocada",
};

export type Copy = {
  note: string;
  /** el estado del vinilo */
  media: Grade | null;
  /** el estado de la funda */
  sleeve: Grade | null;
  /** lo que pagaste, en euros */
  paid: number | null;
};

export const EMPTY_COPY: Copy = { note: "", media: null, sleeve: null, paid: null };

const isGrade = (g: unknown): g is Grade => typeof g === "string" && (GRADES as readonly string[]).includes(g);

/** Lo que llega de fuera (localStorage, la base de datos) pasa por aquí. */
export function cleanCopy(raw: unknown): Copy {
  const r = (raw ?? {}) as Record<string, unknown>;
  const paid = typeof r.paid === "number" ? r.paid : typeof r.paid === "string" ? parsePrice(r.paid) : null;
  return {
    note: typeof r.note === "string" ? r.note.slice(0, 500) : "",
    media: isGrade(r.media) ? r.media : null,
    sleeve: isGrade(r.sleeve) ? r.sleeve : null,
    paid: paid !== null && Number.isFinite(paid) && paid >= 0 ? Math.round(paid * 100) / 100 : null,
  };
}

export function isEmptyCopy(c: Copy | null | undefined): boolean {
  return !c || (!c.note.trim() && !c.media && !c.sleeve && c.paid === null);
}

/** «25», «25,50», «25.5 €», «» → número o nada. */
export function parsePrice(text: string): number | null {
  const t = text.replace(/[€\s]/g, "").replace(",", ".");
  if (!t) return null;
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100) / 100;
}

export function formatPrice(n: number): string {
  return `${n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
}

/** Una línea para la ficha: «Disco muy bueno · funda casi nueva · 25 €». */
export function copySummary(c: Copy | null | undefined): string | null {
  if (!c || isEmptyCopy(c)) return null;
  const parts: string[] = [];
  if (c.media) parts.push(`disco ${GRADE_LABEL[c.media].toLowerCase()}`);
  if (c.sleeve) parts.push(`funda ${GRADE_LABEL_F[c.sleeve]}`);
  if (c.paid !== null) parts.push(formatPrice(c.paid));
  if (!parts.length) return null;
  const line = parts.join(" · ");
  return line[0].toUpperCase() + line.slice(1);
}

// ---- en el navegador ------------------------------------------------------
/* Sin cuenta, o mientras la base de datos no tenga la tabla, las copias se
   guardan aquí. Con cuenta se suben en cuanto la tabla existe. */
const key = (scope: string) => `rackr.copies.${scope}`;

export function readLocalCopies(scope: string): Record<string, Copy> {
  try {
    const raw = localStorage.getItem(key(scope));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, Copy> = {};
    for (const [id, c] of Object.entries(parsed)) {
      const copy = cleanCopy(c);
      if (!isEmptyCopy(copy)) out[id] = copy;
    }
    return out;
  } catch {
    return {};
  }
}

/** `false` si no ha cabido: quien la mueve de sitio no debe borrar la otra */
export function writeLocalCopy(scope: string, releaseId: string, copy: Copy | null): boolean {
  try {
    const all = readLocalCopies(scope);
    if (!copy || isEmptyCopy(copy)) delete all[releaseId];
    else all[releaseId] = cleanCopy(copy);
    if (Object.keys(all).length) localStorage.setItem(key(scope), JSON.stringify(all));
    else localStorage.removeItem(key(scope));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalCopies(scope: string) {
  try {
    localStorage.removeItem(key(scope));
  } catch {
    /* nada */
  }
}
