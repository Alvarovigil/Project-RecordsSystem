import { useId } from "react";
import RetryImg from "@/components/ui/RetryImg";

const INK = "#0b0907";

/** el nombre en una línea, o en dos si no cabe: se parte por el hueco más centrado */
export function linesOf(name: string): string[] {
  const words = name.split(/\s+/).filter(Boolean);
  if (name.length <= 12 || words.length < 2) return [words.join(" ")];
  let best = [name];
  let gap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const d = Math.abs(two[0].length - two[1].length);
    if (d < gap) [best, gap] = [two, d];
  }
  return best;
}
/** el cuerpo más grande con el que un texto cabe en ese ancho */
const fit = (text: string, width: number, max: number) => Math.min(max, width / (Math.max(1, text.length) * 0.66));

/** los rayos que salen del eje: es lo que se ve girar */
const RAYS = Array.from({ length: 24 }, (_, i) => {
  const at = (deg: number) => `${(100 * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(100 * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
  return `M0 0L${at(i * 15)}A100 100 0 0 1 ${at(i * 15 + 7.5)}Z`;
}).join("");

/**
 * La galleta de tu vinilo: la de Rackr Club, a dos tintas.
 *
 * Todo rojo de la casa con el logo en negro, y debajo tu nombre, como el
 * artista de la cara A. Alrededor, tu dirección. Con foto, la foto la llena y
 * lo impreso se queda en el borde.
 */
export default function YouLabel({ name, handle, photo }: { name: string; handle: string; photo: string | null }) {
  const id = useId();
  // impreso siempre en mayúsculas, se escriba como se escriba
  const lines = linesOf(name.toLocaleUpperCase("es"));
  const size = Math.min(...lines.map((l, i) => fit(l, i ? 108 : 132, lines.length > 1 ? 19 : 26)));
  return (
    <span className="relative block h-full w-full overflow-hidden rounded-full bg-accent">
      <svg viewBox="-100 -100 200 200" className="absolute inset-0 h-full w-full" aria-hidden textAnchor="middle" fill={INK}>
        <defs>
          <path id={`${id}t`} d="M-85.5 0A85.5 85.5 0 0 1 85.5 0" />
          <path id={`${id}b`} d="M-90.5 0A90.5 90.5 0 0 0 90.5 0" />
        </defs>
        <path d={RAYS} opacity="0.075" />
        <circle r="80" fill="none" stroke={INK} strokeWidth="1.1" />
        {!photo && (
          <>
            <g fontSize="7.5" fontWeight="600">
              <text x="-52" y="2.6">Lado A</text>
              <text x="52" y="2.6">33⅓ rpm</text>
            </g>
            {lines.map((l, i) => (
              <text
                key={i}
                y={(lines.length > 1 ? 38 : 45) + i * size * 1.02}
                fontSize={size}
                fontWeight="600"
                letterSpacing="-0.02em"
              >
                {l}
              </text>
            ))}
            {handle && (
              <text y={lines.length > 1 ? 70 : 62} fontSize={fit(`@${handle}`, 58, 8)} fontWeight="500">
                @{handle}
              </text>
            )}
          </>
        )}
        <g style={{ fontSize: 7, letterSpacing: "0.14em", fontWeight: 600 }}>
          <text>
            <textPath href={`#${id}t`} startOffset="50%">
              {(handle ? `rackr.club/u/${handle}` : "rackr.club").toUpperCase()}
            </textPath>
          </text>
          <text>
            <textPath href={`#${id}b`} startOffset="50%">
              YOUR RECORDS. YOUR PEOPLE.
            </textPath>
          </text>
        </g>
      </svg>

      {photo ? (
        <RetryImg
          src={photo}
          alt=""
          className="absolute inset-[11%] h-[78%] w-[78%] rounded-full object-cover"
          fallback={<></>}
        />
      ) : (
        <span aria-hidden className="rackr-mark absolute left-[14.5%] top-[22%] w-[71%] bg-ink" />
      )}

      {/* lo que deja la prensa: el anillo hundido, el canto y el agujero */}
      <svg viewBox="-100 -100 200 200" className="absolute inset-0 h-full w-full" aria-hidden fill="none">
        <circle r="22" stroke="#000" strokeOpacity="0.3" strokeWidth="0.8" />
        <circle r="23" stroke="#fff" strokeOpacity="0.22" strokeWidth="0.8" />
        <circle r="99" stroke="#000" strokeOpacity="0.3" strokeWidth="2" />
        <circle r="7.5" fill="#0a0a0a" />
        <circle r="7.9" stroke="#fff" strokeOpacity="0.3" strokeWidth="0.6" />
      </svg>
    </span>
  );
}
