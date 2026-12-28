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
 * La colección y la lista de deseos no son racks (`plain`): la portada sola,
 * del mismo tamaño para que las filas sigan alineadas.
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
  /** el que se está creando: la caja, de trazo discontinuo */
  fresh?: boolean;
  loading?: "lazy" | "eager";
  box?: Box;
}) {
  if (plain)
    return (
      <span
        aria-hidden
        className="block shrink-0 overflow-hidden rounded-sm bg-fill"
        style={{ width: size, height: size }}
      >
        {cover && (
          <RetryImg src={cover} alt="" loading={loading} draggable={false} className="h-full w-full object-cover" />
        )}
      </span>
    );

  const { sleeve, top: from, side: margin } = SHAPE[box];
  const top = Math.round(size * from);
  const side = Math.round(size * margin);
  // sin disco que asome, la caja se centra con su texto
  const lift = fresh || !cover ? { transform: `translateY(${-top / 2}px)` } : null;
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width: size, height: size, ...lift }}>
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
          fresh ? "border border-dashed border-line-strong" : cover ? "bg-[#8a8782]/20" : "bg-fill-strong"
        } ${box === "B" && !fresh ? "border border-paper/20" : ""}`}
        style={{ top, left: side, right: side }}
      />
    </span>
  );
}
