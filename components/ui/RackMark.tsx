import RetryImg from "@/components/ui/RetryImg";

/**
 * El símbolo de un rack en pequeño: una caja de cristal con su última funda
 * asomando. El mismo en todas las listas; en grande es {@link Crate}.
 *
 * Lo que se ve a través de la caja es una segunda copia de la portada, detrás
 * de donde está la nítida, desenfocada y recortada a la caja. Con
 * `backdrop-filter` se vería igual, pero hay muchas a la vez en listas que se
 * mueven, y falla dentro de lo que lleva opacidad o transformaciones.
 *
 * La colección y la lista de deseos no son racks (`plain`): la portada sola,
 * del mismo tamaño para que las filas sigan alineadas.
 */

/** en partes del lado: la funda entra en la caja, que ocupa el ancho entero */
const SLEEVE = { left: "11%", top: "0%", width: "78%", height: "78%" };
const BOX_TOP = 0.4;

export default function RackMark({
  cover,
  size = 44,
  plain = false,
  fresh = false,
  loading = "lazy",
}: {
  cover?: string | null;
  size?: number;
  plain?: boolean;
  /** el que se está creando: la caja, de trazo discontinuo */
  fresh?: boolean;
  loading?: "lazy" | "eager";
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

  const radius = Math.round(size * 0.13);
  const top = Math.round(size * BOX_TOP);
  // sin disco que asome, la de «Rack nuevo» se centra con su texto
  const lift = fresh ? { transform: `translateY(${-top / 2}px)` } : null;
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width: size, height: size, ...lift }}>
      {cover && (
        <>
          <RetryImg
            src={cover}
            alt=""
            loading={loading}
            draggable={false}
            className="absolute rounded-[2px] object-cover"
            style={SLEEVE}
          />
          <span
            className="absolute inset-0 bg-ink"
            style={{ clipPath: `inset(${top}px 0 0 0 round ${radius}px)` }}
          >
            <RetryImg
              src={cover}
              alt=""
              loading={loading}
              draggable={false}
              className="absolute object-cover"
              // un poco mayor, para que el color llegue al fondo de la caja
              style={{ ...SLEEVE, transform: "scale(1.25)", transformOrigin: "top", filter: `blur(${size * 0.08}px)` }}
            />
          </span>
        </>
      )}
      <span
        className={`absolute inset-x-0 bottom-0 flex justify-center ${
          fresh ? "border border-dashed border-line-strong" : "rack-glass"
        }`}
        style={{ top, borderRadius: radius }}
      >
        <span
          className={`rounded-full ${fresh ? "bg-line-strong" : "bg-ink/45"}`}
          style={{ width: "30%", height: Math.max(2, Math.round(size * 0.06)), marginTop: "13%" }}
        />
      </span>
    </span>
  );
}
