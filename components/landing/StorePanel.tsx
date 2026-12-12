"use client";

import Photo, { Drift } from "./Photo";
import Reveal from "./Reveal";
import { PHOTOS } from "./photos";
import { FragmentGotIt, FragmentRackChip, FragmentWhoHasIt } from "./Screens";

/**
 * M5 · The shop, full bleed.
 *
 * A breath of picture after the three chapters, with the app floating in the
 * scene, and the one thing the product refuses to do written over it. The
 * photo and the three pieces drift at different speeds — that is all the depth
 * it needs, and all of it is transform.
 *
 * On a phone the pieces cascade down the upper part of the picture and the
 * headline sits at its foot, above the music pill (a tablet held upright does
 * the same, centred); from 1024 they hold the right third at three heights and
 * the headline takes the bottom left.
 */
export default function StorePanel() {
  return (
    <section aria-labelledby="sin-algoritmo-title" className="pt-24 md:pt-40">
      <div
        data-parallax
        className="relative isolate flex min-h-[var(--land-store-h)] flex-col overflow-hidden rounded-panel md:mx-6 md:h-[var(--land-store-h)]"
      >
        <Photo
          img={PHOTOS.tienda}
          sizes="(min-width: 768px) calc(100vw - 48px), 1300px"
          treatment="night"
          position="object-[40%_60%] md:object-[center_58%]"
          parallax={-6}
          scrim="both"
        />

        {/* the pieces of the app, in the room */}
        <div aria-hidden className="relative h-[var(--land-store-stack)] shrink-0 md:mx-auto md:w-full md:max-w-[560px] md:pt-10 lg:absolute lg:inset-y-0 lg:right-16 lg:mx-0 lg:h-auto lg:w-[min(34%,400px)] lg:max-w-none lg:pt-0">
          <Drift amount={-2} className="absolute left-5 top-[12%] lg:left-0 lg:top-[16%]">
            <FragmentRackChip />
          </Drift>
          <Drift amount={-8} className="absolute right-5 top-[40%] lg:right-0">
            <FragmentGotIt />
          </Drift>
          <Drift amount={-12} className="absolute left-5 top-[66%] w-[min(320px,calc(100%-40px))] lg:left-[8%] lg:top-[60%] lg:w-[min(100%,320px)]">
            <FragmentWhoHasIt />
          </Drift>
        </div>

        <div className="relative mt-auto px-5 pb-28 md:px-16 md:pb-16 lg:max-w-[50%]">
          <Reveal>
            <h2 id="sin-algoritmo-title" className="text-land-xl text-paper">
              Sin algoritmo.
            </h2>
            <p className="mt-5 max-w-[36ch] text-land-md text-paper/75">
              Lo que añade la gente a la que sigues aparece tal cual, por orden
              de llegada. Nadie decide por ti qué merece verse.
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
