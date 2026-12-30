"use client";

import RetryImg from "@/components/ui/RetryImg";
import { COVERS, src } from "./Device";
import { RevealLines } from "./Reveal";
import { Face } from "./Screens";
import useDragMarquee from "./useDragMarquee";

/**
 * R7 · La actividad, where 108 has «Kind words.»
 *
 * Never testimonials, figures or laurels we do not have: what the feed looks
 * like once you are in, with real records and sample people, each card marked
 * as a sample. On a desktop the row runs and can be thrown, and stops while
 * the pointer or the keyboard is on it; on a phone it is a native row you
 * swipe, the next card showing.
 */
const ITEMS: { initials: string; who: string; parts: (string | { record: string })[]; cover: string }[] = [
  { initials: "LA", who: "Luci Arroyo", parts: ["Ha añadido ", { record: "Rumours" }, " a Cara B"], cover: COVERS.rumours },
  { initials: "BS", who: "Bruno Sáez", parts: ["Te recomienda ", { record: "At Last!" }], cover: COVERS.etta },
  {
    initials: "IC",
    who: "Inés Camarena",
    parts: ["Ha publicado el rack ", { record: "Sonido de sótano" }],
    cover: COVERS.demon,
  },
  { initials: "TV", who: "Teo Vidal", parts: ["Te ha mandado su lista de deseos"], cover: COVERS.motomami },
  { initials: "LA", who: "Luci Arroyo", parts: ["Ha guardado tu rack ", { record: "Para el coche" }], cover: COVERS.arms },
  { initials: "IC", who: "Inés Camarena", parts: ["Ha añadido ", { record: "Currents" }, " a Con los ojos cerrados"], cover: COVERS.currents },
];

export default function ClubActivity() {
  const { box, track } = useDragMarquee<HTMLDivElement, HTMLDivElement>({ media: "(min-width: 768px)", hold: true });
  return (
    <section aria-labelledby="club-title" className="pb-[var(--land-s-md)] pt-[var(--land-s-sm)]">
      <div className="land-pad flex flex-col items-center gap-6 text-center md:flex-row md:items-end md:justify-between md:text-left">
        <RevealLines
          id="club-title"
          className="text-land-h3"
          lines={[
            { text: "Mira crecer las colecciones que sigues." },
            { text: "Cada disco que añaden es una pista para la tuya.", className: "text-[var(--land-muted)]" },
          ]}
        />
        <ul className="flex gap-8 text-sub">
          {[
            ["Gratis", "Sin pagos"],
            ["Sin anuncios", "Solo discos"],
          ].map(([a, b]) => (
            <li key={a} className="whitespace-nowrap leading-tight">
              <span className="block text-paper">{a}</span>
              <span className="block text-[var(--land-muted)]">{b}</span>
            </li>
          ))}
        </ul>
      </div>

      <div
        ref={box}
        tabIndex={0}
        role="region"
        aria-label="Gente de ejemplo en el club"
        className="land-rail club-row mt-[var(--land-s-sm)] flex snap-x snap-mandatory overflow-x-auto md:snap-none md:overflow-x-hidden"
      >
        <div ref={track} className="flex w-max gap-3 px-[var(--land-pad)] md:gap-0 md:px-0">
          {[0, 1].map((copy) =>
            ITEMS.map((it, i) => (
              <article
                key={`${copy}-${i}`}
                aria-hidden={copy === 1 || undefined}
                className={`flex w-[80vw] shrink-0 snap-start flex-col justify-between gap-12 rounded-lg bg-fill-subtle p-6 md:p-7 md:mr-4 md:w-[clamp(17rem,30vw,28rem)] md:select-none ${
                  copy === 1 ? "max-md:hidden" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <Face initials={it.initials} />
                  <span className="min-w-0 flex-1 truncate text-body text-paper">{it.who}</span>
                  <span className="mono shrink-0 text-sub uppercase tracking-[0.04em] text-[var(--land-muted)]">
                    Ejemplo
                  </span>
                </div>
                <div className="flex items-end gap-4">
                  <p className="min-w-0 flex-1 text-land-quote tracking-[-0.01em] text-paper/85">
                    {it.parts.map((p, k) =>
                      typeof p === "string" ? (
                        <span key={k}>{p}</span>
                      ) : (
                        <span key={k} className="font-semibold text-paper">
                          {p.record}
                        </span>
                      ),
                    )}
                  </p>
                  <RetryImg
                    src={src(it.cover)}
                    alt=""
                    draggable={false}
                    className="pointer-events-none h-14 w-14 shrink-0 rounded-sleeve object-cover"
                  />
                </div>
              </article>
            )),
          )}
        </div>
      </div>
    </section>
  );
}
