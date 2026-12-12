import Photo from "./Photo";
import Rail from "./Rail";
import Reveal from "./Reveal";
import { FragmentGotIt, FragmentScanResult, FragmentWhoHasIt } from "./Screens";
import { BLURRED_SIZES, PILLAR_PHOTOS, PILLARS } from "./pillars";

/**
 * M3 · Y se resume en tres cosas: the cards.
 *
 * The centre of the glow-up. Three tall cards, each one the room the pillar
 * is lived in — blurred, so the only sharp thing in it is the piece of the
 * app floating at its optical centre — with the word and the line at its foot.
 * Each card is a way down to its chapter.
 *
 * On a phone and on a tablet held upright, a rail you swipe with the next card
 * showing and a counter; from 1024, three columns of the twelve.
 */
const FRAGMENTS: Record<string, { node: React.ReactNode; tilt: string }> = {
  colecciona: { node: <FragmentScanResult />, tilt: "-rotate-2" },
  proyecta: { node: <FragmentGotIt />, tilt: "" },
  comparte: { node: <FragmentWhoHasIt className="w-[var(--land-frag-who-w)]" />, tilt: "rotate-2" },
};

export default function ThreeThings() {
  return (
    <section aria-labelledby="tres-cosas-title" className="pt-24 md:pt-40">
      <div className="land-container">
        <Reveal className="md:text-center">
          <h2 id="tres-cosas-title" className="text-land-xl text-paper">
            Y se resume en tres cosas.
          </h2>
          <p className="mt-5 max-w-[36ch] text-land-md text-paper/55 md:mx-auto md:mt-6">
            Lo que haces con el disco que tienes en la mano, con el que te falta y
            con el que lleva el de al lado.
          </p>
        </Reveal>

        <div className="mt-10 lg:mt-16">
          <Rail label="Las tres cosas" cardClassName="w-[82vw] max-w-[340px]" stagger={90}>
            {PILLARS.map((p, i) => (
              <Card key={p.id} id={p.id} n={i + 1} word={p.word} lead={p.lead} />
            ))}
          </Rail>
        </div>
      </div>
    </section>
  );
}

function Card({ id, n, word, lead }: { id: string; n: number; word: string; lead: string }) {
  const photo = PILLAR_PHOTOS[id];
  const fragment = FRAGMENTS[id];
  return (
    <a
      href={`#${id}`}
      className="group relative isolate block aspect-[3/4] overflow-hidden rounded-lg ring-1 ring-paper/[0.08]"
    >
      <Photo
        img={photo.img}
        sizes={BLURRED_SIZES}
        treatment="card"
        position={photo.position}
        scrim="low"
        imgClassName="land-card-photo"
      />

      {/* the only red in the card: which of the three this is */}
      <span aria-hidden className="mono absolute left-5 top-5 text-micro text-accent">
        {String(n).padStart(2, "0")}
      </span>

      {/* the optical centre, a little above the middle */}
      <div className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2">
        <div className="land-card-lift">
          <div className={`${fragment.tilt} lg:scale-110`}>{fragment.node}</div>
        </div>
      </div>

      <div className="absolute inset-x-6 bottom-6">
        <span className="text-body text-paper/70 transition-colors duration-fast group-hover:text-paper group-focus-visible:text-paper">
          Ver cómo →
        </span>
        <h3 className="mt-2 text-display uppercase tracking-[-0.015em] text-paper">{word}</h3>
        <p className="mt-2 max-w-[26ch] text-body text-paper/75">{lead}</p>
      </div>
    </a>
  );
}
