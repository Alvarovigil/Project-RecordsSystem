import EntryDoor from "./EntryDoor";
import Photo from "./Photo";
import Reveal from "./Reveal";
import { PHOTOS } from "./photos";

/**
 * M7 · The close, and the foot of the page.
 *
 * A large photograph that dissolves into the black instead of ending — the
 * record turning — the door over it, and the wordmark as the signature,
 * enormous and almost not there, cut by the bottom edge.
 */
export default function Closing() {
  return (
    <>
      <section aria-labelledby="cierre-title" className="pt-24 md:pt-40">
        <div
          data-parallax
          className="relative isolate flex h-[var(--land-close-h)] flex-col justify-end overflow-hidden md:mx-6 md:rounded-t-panel"
        >
          <div aria-hidden className="photo-dissolve absolute inset-0">
            <Photo
              img={PHOTOS.cierre}
              sizes="(min-width: 768px) calc(100vw - 48px), 500px"
              treatment="night"
              position="object-[50%_45%]"
              parallax={-6}
              scrim="both"
            />
          </div>
          <Reveal className="relative px-5 pb-28 text-center md:pb-20">
            <h2 id="cierre-title" className="mx-auto max-w-[14ch] text-land-xl text-paper">
              Tu colección, entera y{"\u00a0"}en{"\u00a0"}orden.
            </h2>
            <div className="mt-10">
              <EntryDoor variant="closing" />
            </div>
            <p className="mono mt-6 text-micro text-paper/60">
              Gratis · Sin anuncios · Cancela cuando quieras (no hay nada que cancelar)
            </p>
          </Reveal>
        </div>
      </section>

      {/* On a phone the music pill is fixed to the foot of the screen: the
          bottom padding is the pill's height and its gap, so the page ends
          above it. */}
      <footer className="land-container pb-[calc(var(--safe-bottom)+88px)] pt-16 md:pb-0 md:pt-24">
        <div className="flex flex-col items-center justify-between gap-2 text-center md:flex-row">
          <span className="mono text-micro text-paper/60">Rackr Club</span>
          <span className="mono text-micro text-paper/60">Hecho por gente con demasiados discos</span>
        </div>
        {/* the signature: the top 62 % of the mark, cut by the edge. Floor, not decoration that moves. */}
        <div aria-hidden className="mt-8 aspect-[984/154] overflow-hidden opacity-[0.06] md:mt-12">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={984} height={249} loading="lazy" decoding="async" className="w-full" />
        </div>
      </footer>
    </>
  );
}
