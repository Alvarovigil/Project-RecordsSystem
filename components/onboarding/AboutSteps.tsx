"use client";

import PickTile from "@/components/record/PickTile";
import RetryImg from "@/components/ui/RetryImg";
import { haptic } from "@/lib/platform";

export type Candidate = { key: string; title: string; artist: string; cover: string | null };

/** Tus tres: arriba los huecos que se van llenando, abajo de dónde salen. */
export function FavouriteStep({
  records,
  chosen,
  onChange,
}: {
  records: Candidate[];
  chosen: string[];
  onChange: (keys: string[]) => void;
}) {
  const full = chosen.length >= 3;
  const toggle = (key: string) => {
    if (!chosen.includes(key) && full) return haptic("warning");
    haptic("tick");
    onChange(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]);
  };
  return (
    <>
      <div className="sticky top-0 z-10 -mx-1 bg-surface px-1 pb-4 pt-1">
        <div className="mx-auto flex max-w-sm gap-3">
          {[0, 1, 2].map((i) => {
            const r = records.find((x) => x.key === chosen[i]);
            return (
              <div key={i} className="relative aspect-square flex-1 rounded-[3px] border border-dashed border-line-strong">
                {r ? (
                  <button
                    type="button"
                    onClick={() => toggle(r.key)}
                    aria-label={`Quitar ${r.title}`}
                    className="pressable absolute -inset-px"
                  >
                    <RetryImg
                      key={r.key}
                      src={r.cover}
                      alt=""
                      className="animate-saved h-full w-full rounded-[3px] object-cover shadow-pill"
                    />
                  </button>
                ) : (
                  <span aria-hidden className="absolute inset-0 flex items-center justify-center text-heading text-content-faint">
                    {i + 1}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <ul className="mt-2 grid grid-cols-4 gap-x-2.5 gap-y-3.5 sm:grid-cols-5">
        {records.map((r) => {
          const at = chosen.indexOf(r.key);
          return (
            <li key={r.key}>
              <PickTile
                cover={r.cover}
                title={r.title}
                artist={r.artist}
                mark={at >= 0 ? at + 1 : null}
                dim={full && at < 0}
                onToggle={() => toggle(r.key)}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}

const MAX_LINE = 160;

/** Una línea sobre ti, y unas cuantas hechas para quien no sabe qué poner. */
export function LineStep({ value, onChange, ideas }: { value: string; onChange: (v: string) => void; ideas: string[] }) {
  const left = MAX_LINE - value.length;
  return (
    <>
      <div className="relative rounded-lg bg-fill-subtle transition-colors focus-within:bg-fill">
        <textarea
          value={value}
          // de un tirón: en el perfil es una frase, no un párrafo
          onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
          maxLength={MAX_LINE}
          rows={4}
          aria-label="Una línea sobre ti"
          placeholder="Qué coleccionas, qué buscas, dónde los compras…"
          enterKeyHint="done"
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            e.currentTarget.blur();
          }}
          className="block w-full resize-none bg-transparent px-4 pb-8 pt-4 text-body leading-relaxed text-paper outline-none placeholder:text-content-faint"
        />
        {left < 60 && (
          <span className="pointer-events-none absolute bottom-3 right-4 text-caption tabular-nums text-content-muted">{left}</span>
        )}
      </div>
      <p className="mt-7 text-sub text-content-muted">O empieza por una de estas</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {ideas.map((idea) => (
          <li key={idea} className="max-w-full">
            <button
              type="button"
              aria-pressed={value === idea}
              onClick={() => {
                haptic("tick");
                onChange(value === idea ? "" : idea);
              }}
              className={`pressable min-h-11 rounded-capsule px-4 py-2.5 text-left text-sub transition-colors ${
                value === idea ? "bg-paper text-ink" : "bg-fill text-paper hover:bg-fill-strong"
              }`}
            >
              {idea}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
