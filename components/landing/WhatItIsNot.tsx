import CoverMarquee from "./CoverMarquee";
import Reveal from "./Reveal";

/**
 * M2 · Lo que no es — and the shelf that never stops.
 *
 * Four refusals as a grid of traits rather than a list with rules: the 1px gap
 * over a faint paper ground is the line between them, so nothing is drawn.
 * Two by two on a phone, four across on a desktop. Then the covers, edge to
 * edge.
 */
const NOT = [
  { title: "No es una tienda.", line: "Aquí no se compra ni se vende nada." },
  { title: "No es una libreta.", line: "Ni una app de notas con portadas bonitas." },
  { title: "Sin anuncios.", line: "Y sin recomendaciones automáticas." },
  { title: "Sin estrellas.", line: "Nadie puntúa los discos del uno al diez." },
];

export default function WhatItIsNot() {
  return (
    <section aria-labelledby="no-es-title" className="pt-24 md:pt-36">
      <div className="land-container">
        <Reveal>
          <h2 id="no-es-title" className="mono text-micro text-paper/60">
            Lo que no es
          </h2>
        </Reveal>
        <ul className="mt-6 grid grid-cols-2 gap-px bg-paper/[0.08] md:grid-cols-4">
          {NOT.map((n, i) => (
            <li key={n.title} className="bg-ink">
              <Reveal delay={i * 60} className="h-full">
                <div className="flex h-full min-h-[var(--land-cell-min)] flex-col p-5 md:p-7">
                  <h3 className="text-pretty text-heading text-paper">{n.title}</h3>
                  <p className="mt-2 text-pretty text-sub text-paper/60">{n.line}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
        <Reveal delay={120}>
          <p className="mt-10 max-w-[40ch] text-land-md text-paper/75 md:mx-auto md:mt-14 md:text-center">
            Tu colección no es un muro que se mueve solo: si pasas dos meses sin
            entrar, te espera exactamente igual de ordenada.
          </p>
        </Reveal>
      </div>
      <div className="mt-12 md:mt-16">
        <CoverMarquee />
      </div>
    </section>
  );
}
