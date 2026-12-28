"use client";

import RetryImg from "@/components/ui/RetryImg";

/**
 * Un disco que se elige y se quita: la portada, y su número si está elegido.
 *
 * El número y no una palomita, porque el orden es parte de lo que se elige. Los
 * demás no se apagan: con los tres puestos se puede tocar otro para cambiarlo.
 */
export default function PickTile({
  cover,
  title,
  artist,
  mark,
  waiting = false,
  eager = false,
  onToggle,
}: {
  cover: string | null;
  title: string;
  artist: string;
  /** su puesto, desde 1; `null` si no está elegido */
  mark: number | null;
  /** espera a que se diga por cuál se cambia */
  waiting?: boolean;
  /** de los que se ven al abrir */
  eager?: boolean;
  /** con el recuadro de la portada, para que pueda viajar desde ahí */
  onToggle: (from: DOMRect) => void;
}) {
  return (
    <button
      type="button"
      onClick={(e) => onToggle((e.currentTarget.firstElementChild ?? e.currentTarget).getBoundingClientRect())}
      aria-pressed={mark !== null}
      aria-label={`${title}, ${artist}${mark !== null ? `. Puesto ${mark}` : ""}`}
      className="pressable group block w-full rounded-[3px] text-left outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-4 focus-visible:ring-offset-ink"
    >
      <span
        className={`relative block rounded-[3px] outline outline-2 outline-offset-2 transition-[outline-color] duration-fast ${
          waiting ? "outline-paper" : "outline-transparent"
        }`}
      >
        <RetryImg
          src={cover}
          alt=""
          loading={eager ? "eager" : "lazy"}
          draggable={false}
          className="aspect-square w-full rounded-[3px] bg-fill-subtle object-cover"
        />
        {mark !== null && (
          <span
            key={mark}
            aria-hidden
            className="animate-saved absolute right-1.5 top-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-paper text-caption font-medium tabular-nums text-ink shadow-pill"
          >
            {mark}
          </span>
        )}
      </span>
      <span
        className={`mt-1.5 block truncate text-caption transition-colors duration-fast ${
          mark !== null || waiting ? "text-paper" : "text-content-muted group-hover:text-paper"
        }`}
      >
        {title}
      </span>
    </button>
  );
}

export function Check({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M3 7.4 L5.9 10.2 L11 4.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
