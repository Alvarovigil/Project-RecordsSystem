import { at } from "./pieces";

/**
 * Una palabra que rueda: cada letra sube y entra otra igual por debajo, del
 * centro hacia los lados. La mueve el enlace que la contiene (`.roll-link`),
 * al pasar por encima o al llegar con el teclado.
 */
export default function TextRoll({ children }: { children: string }) {
  const letters = [...children];
  const mid = (letters.length - 1) / 2;
  const row = letters.map((l, i) => (
    <span key={i} style={at(Math.abs(i - mid))}>
      {l === " " ? "\u00a0" : l}
    </span>
  ));
  return (
    <>
      <span className="sr-only">{children}</span>
      <span aria-hidden className="roll">
        <span className="block">{row}</span>
        <span className="roll-next">{row}</span>
      </span>
    </>
  );
}
