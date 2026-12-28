import RetryImg from "@/components/ui/RetryImg";

/**
 * El símbolo de un rack en pequeño: su última funda y, delante, una caja que
 * es solo desenfoque. El mismo en todas las listas; en grande es {@link Crate}.
 *
 * Lo que se ve a través de la caja es una segunda copia de la portada, detrás
 * de donde está la nítida, desenfocada y recortada a la caja. Con
 * `backdrop-filter` se vería igual, pero hay muchas a la vez en listas que se
 * mueven, y falla dentro de lo que lleva opacidad o transformaciones.
 *
 * La colección y la lista de deseos no son racks (`plain`): sin caja, la última
 * portada con el canto de otras dos detrás. Sola se confundía con un disco.
 * Todo ocupa el mismo cuadrado, para que las filas sigan alineadas.
 */

/**
 * La caja, en tres versiones para elegir: A, sin borde; B, con un borde fino y
 * liso; C, de proporción cuadrada, con la funda asomando por arriba.
 */
type Box = "A" | "B" | "C";
const BOX: Box = "A";

/** en partes del lado: dónde va la funda, y dónde empieza la caja y su margen */
const SHAPE = {
  A: { sleeve: { left: "11%", top: "0%", width: "78%", height: "78%" }, top: 0.42, side: 0 },
  B: { sleeve: { left: "11%", top: "0%", width: "78%", height: "78%" }, top: 0.42, side: 0 },
  C: { sleeve: { left: "20%", top: "0%", width: "60%", height: "60%" }, top: 0.22, side: 0.11 },
};

export default function RackMark({
  cover,
  size = 44,
  plain = false,
  fresh = false,
  loading = "lazy",
  box = BOX,
}: {
  cover?: string | null;
  size?: number;
  plain?: boolean;
  /** el que se va a crear: el mismo cuadrado, con un + */
  fresh?: boolean;
  loading?: "lazy" | "eager";
  box?: Box;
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

  if (plain) return <PlainMark cover={cover} size={size} loading={loading} />;

  const { sleeve, top: from, side: margin } = SHAPE[box];
  const top = Math.round(size * from);
  const side = Math.round(size * margin);
  return (
    <span aria-hidden className="relative block shrink-0" style={square}>
      {/* vacío, asoma el hueco de una funda: la caja sola parecía algo sin cargar */}
      {!cover && <span className="absolute rounded-[1px] border border-b-0 border-line-strong" style={{ ...sleeve, height: top }} />}
      {cover && (
        <>
          <RetryImg
            src={cover}
            alt=""
            loading={loading}
            draggable={false}
            className="absolute rounded-[1px] object-cover"
            style={sleeve}
          />
          <span className="absolute inset-0 bg-ink" style={{ clipPath: `inset(${top}px ${side}px 0)` }}>
            <RetryImg
              src={cover}
              alt=""
              loading={loading}
              draggable={false}
              className="absolute object-cover"
              // mayor que la caja, para que el color llegue a las cuatro esquinas
              style={{ inset: "-12%", width: "124%", height: "124%", maxWidth: "none", filter: `blur(${size * 0.1}px)` }}
            />
          </span>
        </>
      )}
      {/* un tinte plano: sobre una portada muy clara o muy negra, la caja se
          sigue separando de la funda y del fondo */}
      <span
        className={`absolute bottom-0 ${
          cover ? "bg-[#8a8782]/20" : "bg-fill-strong"
        } ${box === "B" ? "border border-paper/20" : ""}`}
        style={{ top, left: side, right: side }}
      />
    </span>
  );
}

/** la colección y los deseos: un montón de discos, o el hueco de uno */
function PlainMark({ cover, size, loading }: { cover?: string | null; size: number; loading: "lazy" | "eager" }) {
  if (!cover)
    return (
      <span
        aria-hidden
        className="flex shrink-0 items-center justify-center rounded-sm bg-fill text-content-faint"
        style={{ width: size, height: size }}
      >
        <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 20 20" fill="none">
          <circle cx="10" cy="10" r="8.5" stroke="currentColor" />
          <circle cx="10" cy="10" r="2.5" stroke="currentColor" />
        </svg>
      </span>
    );
  // lo que asoma cada canto, en píxeles enteros para que no salga borroso
  const step = Math.max(2, Math.round(size * 0.07));
  const front = size - step * 2;
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width: size, height: size }}>
      <span className="absolute top-0 rounded-t-[1px] bg-paper/20" style={{ left: step * 2, right: step * 2, height: step - 1 }} />
      <span className="absolute rounded-t-[1px] bg-paper/40" style={{ top: step, left: step * 1.5, right: step * 1.5, height: step - 1 }} />
      <span
        className="absolute bottom-0 overflow-hidden rounded-[2px] bg-fill"
        style={{ left: step, width: front, height: front }}
      >
        <RetryImg src={cover} alt="" loading={loading} draggable={false} className="h-full w-full object-cover" />
      </span>
    </span>
  );
}
