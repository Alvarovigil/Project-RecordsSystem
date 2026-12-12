import type { StaticImageData } from "next/image";
import Photo from "./Photo";
import Rail from "./Rail";
import Reveal from "./Reveal";
import { PHOTOS } from "./photos";

/**
 * M6 · Para quién: three archetypes.
 *
 * The line the closing used to be, split into the three people it names —
 * each one a room, none of them a customer. No avatar, no name, no quotation
 * marks: nobody here said anything, and the page does not pretend they did.
 *
 * A rail on a phone and on a tablet held upright (three 4:3 cards at 768 are
 * 160px tall and the line does not fit); three across from 1024.
 */
const WHO: { line: string; img: StaticImageData; position: string; sizes: string }[] = [
  // landscape in a 4:5 card on a phone: cropped by height, so drawn ~1.8× the card's width
  { line: "…ordena por sello.", img: PHOTOS.sello, position: "object-[35%_50%]", sizes: "(min-width: 1024px) 33vw, 600px" },
  { line: "…ordena por lo que le apetece un martes.", img: PHOTOS.martes, position: "object-[78%_58%] lg:object-[85%_62%]", sizes: "(min-width: 1024px) 33vw, 360px" },
  { line: "…lleva doce años sin prestar un disco.", img: PHOTOS.estanteria, position: "object-[60%_45%]", sizes: "(min-width: 1024px) 33vw, 360px" },
];

export default function ForWhom() {
  return (
    <section aria-labelledby="para-quien-title" className="pt-24 md:pt-40">
      <div className="land-container">
        <Reveal>
          <h2 id="para-quien-title" className="text-land-xl text-paper">
            Para quien…
          </h2>
        </Reveal>
        <div className="mt-10 lg:mt-14">
          <Rail label="Para quién es" cardClassName="w-[84vw] max-w-[340px]" stagger={90} focusable>
            {WHO.map((w) => (
              <div
                key={w.line}
                className="group relative isolate aspect-[4/5] overflow-hidden rounded-lg lg:aspect-[4/3]"
              >
                <Photo
                  img={w.img}
                  sizes={w.sizes}
                  treatment="night"
                  position={w.position}
                  imgClassName="land-card-photo is-flat"
                />
                <p className="absolute inset-x-6 bottom-6 max-w-[18ch] text-land-card text-paper">{w.line}</p>
              </div>
            ))}
          </Rail>
        </div>
      </div>
    </section>
  );
}
