"use client";

import RetryImg from "@/components/ui/RetryImg";

/**
 * Un disco que se marca y se desmarca: la portada, y encima si está elegido.
 *
 * La misma pieza donde se eligen discos de un montón (tus tres favoritos, los
 * que ya tienes al llegar). Con número cuando el orden cuenta, y con palomita
 * cuando no.
 */
export default function PickTile({
  cover,
  title,
  artist,
  mark,
  dim = false,
  eager = false,
  onToggle,
}: {
  cover: string | null;
  title: string;
  artist: string;
  /** su número de orden, `true` si está elegido sin orden, "wish" si se quiere, o null */
  mark: number | true | "wish" | null;
  /** ya no caben más */
  dim?: boolean;
  /** de los que se ven al abrir */
  eager?: boolean;
  onToggle: () => void;
}) {
  const on = mark !== null;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={`${title}, ${artist}`}
      className={`pressable block w-full text-left transition-opacity ${dim ? "opacity-35" : ""}`}
    >
      <span
        className={`relative block rounded-[3px] outline outline-2 outline-offset-2 transition-[outline-color] duration-fast ${
          on ? "outline-paper" : "outline-transparent"
        }`}
      >
        <RetryImg
          src={cover}
          alt=""
          loading={eager ? "eager" : "lazy"}
          draggable={false}
          className="aspect-square w-full rounded-[3px] bg-fill-subtle object-cover"
        />
        {on && (
          <span
            aria-hidden
            className="animate-saved absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-paper text-caption font-medium text-ink shadow-pill"
          >
            {mark === true ? <Check /> : mark === "wish" ? <Heart /> : mark}
          </span>
        )}
      </span>
      <span className="mt-2 block truncate text-caption text-content-secondary">{title}</span>
      <span className="block truncate text-micro text-content-faint">{artist}</span>
    </button>
  );
}

const Heart = () => (
  <svg width="13" height="13" viewBox="0 0 22 22" fill="currentColor" aria-hidden>
    <path d="M11 18.5 C5.2 14.6 2.6 11.6 2.6 8.3 A4.4 4.4 0 0 1 11 6.4 A4.4 4.4 0 0 1 19.4 8.3 C19.4 11.6 16.8 14.6 11 18.5 Z" />
  </svg>
);

export function Check({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M3 7.4 L5.9 10.2 L11 4.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
