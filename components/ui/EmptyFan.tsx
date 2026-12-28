/**
 * El dibujo de un sitio vacío: un abanico de fundas con un vinilo asomando.
 *
 * El mismo en la colección y en los racks. En los deseos, el del centro es solo
 * su contorno: es el que falta. Con la gente, el mismo gesto con retratos en
 * blanco.
 *
 * Se abre una vez, al llegar. Es adorno: quien usa lector de pantalla no lo oye.
 */
export type EmptyArt = "records" | "wishes" | "people";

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
/** el canto de arriba de las fundas, por donde asoma el vinilo */
const TOP = 49;

const turn = (angle: number) => ({ "--fan": `${angle}deg` }) as React.CSSProperties;

function Sleeve({ fill, edge }: { fill: number; edge: number }) {
  return (
    <rect x={X - SIDE / 2} y={TOP} width={SIDE} height={SIDE} rx="2" style={{ ...tone(fill), ...line(edge) }} />
  );
}

function Disc({ outline }: { outline: boolean }) {
  if (outline)
    return (
      <g className="fan-disc">
        <circle cx={X} cy={TOP} r="30" style={{ fill: "var(--ink)", ...line(0.3) }} />
        <circle cx={X} cy={TOP} r="10" fill="none" style={line(0.3)} />
      </g>
    );
  return (
    <g className="fan-disc">
      <circle cx={X} cy={TOP} r="30" style={{ ...tone(2), ...line(0.2) }} />
      {[27, 24, 21, 18, 15].map((r) => (
        <circle key={r} cx={X} cy={TOP} r={r} fill="none" style={line(0.07)} />
      ))}
      <circle cx={X} cy={TOP} r="10" style={tone(86)} />
      <circle cx={X} cy={TOP} r="1.3" style={{ fill: "var(--ink)" }} />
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

  const missing = art === "wishes";
  return (
    <svg aria-hidden viewBox="20 6 200 130" width="200" height="130" className={`fan max-w-full ${className}`}>
      {LEAVES.map(({ angle, fill, edge }) => (
        <g key={angle} className="fan-leaf" style={turn(angle)}>
          <Sleeve fill={fill} edge={edge} />
        </g>
      ))}
      <Disc outline={missing} />
      <Sleeve fill={missing ? 0 : 13} edge={missing ? 0.42 : 0.26} />
    </svg>
  );
}
