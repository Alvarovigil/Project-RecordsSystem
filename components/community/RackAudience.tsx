"use client";

import Segmented from "@/components/ui/Segmented";
import type { ListVisibility } from "@/lib/data/types";

export const AUDIENCE_HELP: Record<ListVisibility, string> = {
  public: "Sale en tu perfil y puede salir en Explorar.",
  unlisted: "No sale en tu perfil; quien tenga el enlace entra.",
  private: "Nadie más lo ve, ni con el enlace.",
};

export const AUDIENCE: Record<ListVisibility, string> = {
  public: "Cualquiera",
  unlisted: "Con enlace",
  private: "Solo tú",
};

/** las opciones, según lo que ya tenga: los deseos llevan su propio enlace */
export const audiences = (
  value: ListVisibility,
  ownLink = false,
): { value: ListVisibility; label: string; note: string }[] =>
  (["public", "unlisted", "private"] as const)
    .filter((v) => v !== "unlisted" || !ownLink || value === "unlisted")
    .map((v) => ({ value: v, label: AUDIENCE[v], note: AUDIENCE_HELP[v] }));

/**
 * Quién verá un rack que se está creando.
 *
 * Un rack nace público, y eso se sabía después, al verlo en el perfil. Aquí se
 * dice antes de crearlo y se cambia en el mismo sitio.
 */
export default function RackAudience({
  value,
  onChange,
  ownLink = false,
}: {
  value: ListVisibility;
  onChange: (v: ListVisibility) => void;
  /** tiene su propio enlace (los deseos): «Con enlace» sería otro distinto */
  ownLink?: boolean;
}) {
  return (
    <div>
      <h3 className="label text-content-muted">Quién puede verlo</h3>
      <Segmented
        size="sm"
        className="mt-2.5"
        value={value}
        onChange={onChange}
        segments={audiences(value, ownLink)}
      />
      <p aria-live="polite" className="mt-2 text-caption text-content-muted">
        {AUDIENCE_HELP[value]}
      </p>
    </div>
  );
}

/** Lo mismo en una línea, donde el rack se crea de paso y solo se escribe el nombre. */
export function RackAudienceLine({
  value,
  onChange,
}: {
  value: ListVisibility;
  onChange: (v: ListVisibility) => void;
}) {
  const open = value !== "private";
  return (
    <p className="flex items-center justify-between gap-3 text-caption text-content-muted">
      <span aria-live="polite">{open ? "Lo podrá ver cualquiera" : "Solo lo verás tú"}</span>
      <button
        type="button"
        // sin esto el campo pierde el foco, y vacío se cerraría
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onChange(open ? "private" : "public")}
        className="hit-y pressable shrink-0 text-content-secondary underline decoration-line-strong underline-offset-4 transition-colors hover:text-paper"
      >
        {open ? "Hacerlo privado" : "Hacerlo público"}
      </button>
    </p>
  );
}
