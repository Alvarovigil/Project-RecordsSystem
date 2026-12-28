/**
 * El dibujo de un sitio vacío: un abanico de fundas con un vinilo asomando.
 *
 * Es siempre el mismo y cambia un detalle: en los deseos, el del centro es solo
 * su contorno (es el que falta); en un rack, el abanico está metido en su caja.
 * Con la gente, el mismo gesto con retratos en blanco.
 *
 * Se abre una vez, al llegar. Es adorno: quien usa lector de pantalla no lo oye.
 */
export type EmptyArt = "collection" | "wishes" | "rack" | "people";

/** papel sobre tinta, opaco: una funda tiene que tapar la de detrás */
const tone = (p: number) => ({ fill: `color-mix(in srgb, var(--paper) ${p}%, var(--ink))` });
const line = (o: number) => ({ stroke: `rgb(var(--paper-rgb) / ${o})`, strokeWidth: 0.8 });

/** de fuera hacia dentro, para que la del centro quede delante */
const LEAVES = [
  { angle: -24, fill: 5, edge: 0.13 },
  { angle: 24, fill: 5, edge: 0.13 },
  { angle: -12, fill: 8, edge: 0.17 },
  { angle: 12, fill: 8, edge: 0.17 },
];
const X = 120;
const SIDE = 66;

const turn = (angle: number) => ({ "--fan": `${angle}deg` }) as React.CSSProperties;

function Sleeve({ y, fill, edge }: { y: number; fill: number; edge: number }) {
  return (
    <rect x={X - SIDE / 2} y={y} width={SIDE} height={SIDE} rx="2" style={{ ...tone(fill), ...line(edge) }} />
  );
}

function Disc({ y, outline }: { y: number; outline: boolean }) {
  if (outline)
    return (
      <g className="fan-disc">
        <circle cx={X} cy={y} r="30" style={{ fill: "var(--ink)", ...line(0.3) }} />
        <circle cx={X} cy={y} r="10" fill="none" style={line(0.3)} />
      </g>
    );
  return (
    <g className="fan-disc">
      <circle cx={X} cy={y} r="30" style={{ ...tone(2), ...line(0.2) }} />
      {[27, 24, 21, 18, 15].map((r) => (
        <circle key={r} cx={X} cy={y} r={r} fill="none" style={line(0.07)} />
      ))}
      <circle cx={X} cy={y} r="10" style={tone(86)} />
      <circle cx={X} cy={y} r="1.3" style={{ fill: "var(--ink)" }} />
    </g>
  );
}

function Portrait({ fill, edge, id }: { fill: number; edge: number; id: string }) {
  return (
    <>
      <clipPath id={id}>
        <circle cx={X} cy="82" r="29" />
      </clipPath>
      <circle cx={X} cy="82" r="29" style={{ ...tone(fill), ...line(edge) }} />
      <g clipPath={`url(#${id})`} style={tone(fill + 9)}>
        <circle cx={X} cy="75" r="9" />
        <circle cx={X} cy="107" r="19" />
      </g>
    </>
  );
}

export default function EmptyFan({ art, className = "" }: { art: EmptyArt; className?: string }) {
  if (art === "people")
    return (
      <svg aria-hidden viewBox="40 46 160 74" width="160" height="74" className={`fan max-w-full ${className}`}>
        {[-17, 17].map((angle) => (
          <g key={angle} className="fan-leaf" style={turn(angle)}>
            <Portrait fill={6} edge={0.14} id={`fan-person-${angle}`} />
          </g>
        ))}
        <Portrait fill={12} edge={0.26} id="fan-person-0" />
      </svg>
    );

  const rack = art === "rack";
  const top = rack ? 37 : 49;
  return (
    <svg aria-hidden viewBox="20 6 200 130" width="200" height="130" className={`fan max-w-full ${className}`}>
      {LEAVES.map(({ angle, fill, edge }) => (
        // metidas en la caja se abren menos, para no salirse por los lados
        <g key={angle} className="fan-leaf" style={turn(rack ? angle * 0.62 : angle)}>
          <Sleeve y={top} fill={fill} edge={edge} />
        </g>
      ))}
      <Disc y={rack ? 40 : 49} outline={art === "wishes"} />
      {art === "wishes" ? <Sleeve y={top} fill={0} edge={0.42} /> : <Sleeve y={top} fill={13} edge={0.26} />}
      {rack && <rect x="42" y="76" width="156" height="50" rx="3" style={{ ...tone(10), ...line(0.16) }} />}
    </svg>
  );
}
