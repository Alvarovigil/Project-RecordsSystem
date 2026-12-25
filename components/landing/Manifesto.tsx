import Reveal, { RevealLines } from "./Reveal";
import RotatingWords from "./RotatingWords";

/**
 * R1 · El club: what this is, in one sentence that keeps finishing itself.
 *
 * The phrase that turns over is sized to its longest ending (see
 * RotatingWords), so its changing length never pushes the words around it.
 * The pills are the hero's index again, in the voice of what each part does.
 */
const ENDINGS = [
  "tu próximo disco.",
  "el que te falta.",
  "lo que tienen tus amigos.",
  "un sello que no conocías.",
  "algo que no sabías que buscabas.",
];

const PILLS = [
  { href: "#colecciona", label: "Escanear" },
  { href: "#ordena", label: "Tu colección" },
  { href: "#proyecta", label: "Lista de deseos" },
  { href: "#comparte", label: "Amigos" },
];

export default function Manifesto() {
  return (
    <section
      id="el-club"
      aria-label="El club"
      className="land-pad scroll-mt-16 py-[var(--land-s-xl)] text-center"
    >
      <div className="mx-auto flex max-w-[42.75rem] flex-col items-center gap-12">
        <RevealLines
          as="div"
          className="text-land-h3 text-[var(--land-muted)]"
          lines={[
            // the page's one h1: the cover above is a mark and an index, and this
            // is the sentence that says what Rackr is. Only this line: with the
            // turning endings inside, it read as a list of loose phrases
            { as: "h1", text: "Rackr Club es un sitio para coleccionistas de vinilos." },
            { text: "Ordena tus discos. Mira los de los demás." },
            {
              text: (
                <>
                  Y descubre <RotatingWords words={ENDINGS} className="text-paper" />
                </>
              ),
            },
          ]}
        />
        <Reveal delay={240}>
          <nav aria-label="Partes de Rackr" className="flex flex-wrap justify-center gap-1.5">
            {PILLS.map((p) => (
              <a
                key={p.label}
                href={p.href}
                className="pressable inline-flex h-12 items-center rounded-full bg-surface-pill px-4 text-body text-paper transition-colors duration-base ease-out hover:bg-paper hover:text-ink"
              >
                {p.label}
              </a>
            ))}
          </nav>
        </Reveal>
      </div>
    </section>
  );
}
