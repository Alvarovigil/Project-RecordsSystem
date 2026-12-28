import RetryImg from "@/components/ui/RetryImg";

/**
 * El símbolo de un rack en pequeño: su última portada, con el canto de las que
 * tiene detrás. El mismo para la colección, los deseos y los racks, en todas
 * las listas; en grande es {@link Crate}.
 *
 * Asoman tantos discos como hay, hasta tres. Vacío es el hueco de un disco.
 * Todo ocupa el mismo cuadrado, para que las filas sigan alineadas.
 */
export default function RackMark({
  cover,
  count = 0,
  size = 44,
  fresh = false,
  loading = "lazy",
}: {
  cover?: string | null;
  /** cuántos discos hay dentro */
  count?: number;
  size?: number;
  /** el que se va a crear: el mismo cuadrado, con un + */
  fresh?: boolean;
  loading?: "lazy" | "eager";
}) {
  const square = { width: size, height: size };
  if (fresh)
    return (
      <span
        aria-hidden
        className="flex shrink-0 items-center justify-center rounded-sm bg-fill text-content-secondary"
        style={square}
      >
        <svg width={size * 0.4} height={size * 0.4} viewBox="0 0 12 12" fill="none">
          <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
        </svg>
      </span>
    );

  const pile = Math.min(3, Math.max(count, cover ? 1 : 0));
  if (pile === 0)
    return (
      <span
        aria-hidden
        className="flex shrink-0 items-center justify-center rounded-sm bg-fill text-content-faint"
        style={square}
      >
        <Disc size={size * 0.58} />
      </span>
    );

  // lo que asoma cada canto, en píxeles enteros para que no salga borroso
  const step = Math.max(2, Math.round(size * 0.07));
  const front = size - step * 2;
  // con menos de tres, el montón es más bajo: se centra en su cuadrado
  const top = step * 2 - Math.floor((step * (3 - pile)) / 2);
  return (
    <span aria-hidden className="relative block shrink-0" style={square}>
      {pile > 2 && (
        <span
          className="absolute rounded-t-[1px] bg-paper/20"
          style={{ top: top - step * 2, left: step * 2, right: step * 2, height: step - 1 }}
        />
      )}
      {pile > 1 && (
        <span
          className="absolute rounded-t-[1px] bg-paper/40"
          style={{ top: top - step, left: step * 1.5, right: step * 1.5, height: step - 1 }}
        />
      )}
      <span
        className="absolute flex items-center justify-center overflow-hidden rounded-[2px] bg-fill text-content-faint"
        style={{ top, left: step, width: front, height: front }}
      >
        {cover ? (
          <RetryImg
            src={cover}
            alt=""
            loading={loading}
            draggable={false}
            className="h-full w-full object-cover"
            fallback={<Disc size={front * 0.58} />}
          />
        ) : (
          <Disc size={front * 0.58} />
        )}
      </span>
    </span>
  );
}

/** donde no hay portada que enseñar: el dibujo de un disco */
function Disc({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="8.5" stroke="currentColor" />
      <circle cx="10" cy="10" r="2.5" stroke="currentColor" />
    </svg>
  );
}
