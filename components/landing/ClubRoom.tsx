import Photo from "./Photo";
import Reveal from "./Reveal";
import { PHOTOS } from "./photos";

/**
 * M1 · El club: the room.
 *
 * What this is, before what it does — and the first picture after the hero is
 * a person with records, not an interface. It is the one chapter with no
 * piece of the app over it, on purpose: first the room.
 *
 * On a phone the photo fills the screen to its edges and the words sit at its
 * foot, above the music pill (`pb-28`); the two paragraphs follow on the
 * page's black. On a desktop it is a panel with rounded corners inside the
 * window, and the paragraphs come out from under it in two columns.
 */
export default function ClubRoom() {
  return (
    <section id="el-club" aria-labelledby="el-club-title" className="scroll-mt-0 md:pt-6">
      <div
        data-parallax
        className="relative isolate flex min-h-[max(100svh,var(--land-club-min))] flex-col justify-end overflow-hidden rounded-panel md:mx-6 md:h-[88vh] md:max-h-[920px] md:min-h-[600px]"
      >
        <Photo
          img={PHOTOS.club}
          sizes="(min-width: 768px) calc(100vw - 48px), 1500px"
          treatment="night"
          position="object-[62%_40%] md:object-[70%_35%]"
          parallax={-8}
          scrim="both"
        />
        <div className="relative px-5 pb-28 md:px-16 md:pb-16">
          <Reveal>
            <p className="mono text-micro text-paper/60">El club</p>
            {/* the mark signs the section instead of naming it twice */}
            <h2 id="el-club-title" className="mt-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.svg" alt="Rackr Club" width={984} height={249} className="h-[58px] w-auto md:h-[92px]" />
            </h2>
            <p className="mt-6 max-w-[16ch] text-land-lg text-paper md:max-w-[22ch]">
              El sitio donde vive tu colección de vinilos.
            </p>
          </Reveal>
        </div>
      </div>

      <div className="land-container mt-8 grid grid-cols-1 gap-6 md:mt-16 md:grid-cols-12 md:gap-x-6">
        <Reveal delay={100} className="md:col-span-5">
          <p className="max-w-[46ch] text-land-md text-paper/75">
            Un catálogo que no hay que teclear, una lista de deseos con enlace y
            un club de gente con el mismo problema que tú. Eso es todo, y da para
            bastante.
          </p>
        </Reveal>
        <Reveal delay={180} className="md:col-span-5 md:col-start-7">
          <p className="max-w-[46ch] text-body leading-relaxed text-paper/50 md:pt-1">
            Todo lo de aquí dentro sale de la misma idea: que una colección es un
            objeto y no una biblioteca de streaming. Se ordena a mano, se recorre
            funda a funda y se enseña entera.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
