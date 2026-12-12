"use client";

import Image, { type StaticImageData } from "next/image";
import Grain from "./Grain";
import useParallax from "./useParallax";

/**
 * A photograph of the room, as the landing treats every one of them (F9).
 *
 * Always ambience, never content: `alt=""` and hidden from assistive tech,
 * because the words over it already say what matters. Always lazy — nothing
 * from El club down is above the fold — with its size known in advance and a
 * blurred placeholder, so it never pushes anything when it lands.
 *
 * `treatment` is the night it is printed in (see the tokens in globals.css):
 * `night` for a photo seen as itself, `deep` for one with words over it,
 * `card` and `stage` for the blurred light behind a card or the phone.
 *
 * With `parallax`, the picture drifts inside its panel: the layer is taller
 * than the panel by 10 % at each end, so a drift of up to that never shows an
 * edge. The panel needs `data-parallax` and `overflow-hidden`.
 */
export default function Photo({
  img,
  sizes,
  treatment = "night",
  position = "",
  parallax,
  scrim = true,
  grain = true,
  imgClassName = "",
}: {
  img: StaticImageData;
  sizes: string;
  treatment?: "night" | "deep" | "card" | "stage";
  /** object-position utilities, e.g. `object-[62%_40%] md:object-[70%_35%]` */
  position?: string;
  /** % of the panel's height, signed as in the spec (-8 = drifts up) */
  parallax?: number;
  /** `low`: only under the words at the foot of a card (the bottom 55 %) */
  scrim?: boolean | "both" | "low";
  grain?: boolean;
  imgClassName?: string;
}) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      {parallax ? (
        <Drift amount={parallax}>
          <Picture img={img} sizes={sizes} treatment={treatment} position={position} className={imgClassName} />
        </Drift>
      ) : (
        <Picture img={img} sizes={sizes} treatment={treatment} position={position} className={imgClassName} />
      )}
      {scrim === "both" && <div className="scrim-top absolute inset-0" />}
      {scrim === "low" ? (
        <div className="scrim-low absolute inset-0" />
      ) : (
        scrim && <div className="scrim absolute inset-0" />
      )}
      {grain && <Grain over="photo" />}
    </div>
  );
}

function Picture({
  img,
  sizes,
  treatment,
  position,
  className,
}: {
  img: StaticImageData;
  sizes: string;
  treatment: "night" | "deep" | "card" | "stage";
  position: string;
  className: string;
}) {
  return (
    <Image
      src={img}
      alt=""
      fill
      sizes={sizes}
      placeholder="blur"
      loading="lazy"
      className={`object-cover photo-${treatment} ${position} ${className}`}
    />
  );
}

/** a layer that moves with the scroll; the panel it measures is `[data-parallax]` */
export function Drift({
  amount,
  className = "absolute inset-x-0 -inset-y-[10%]",
  children,
}: {
  amount: number;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useParallax<HTMLDivElement>(amount);
  return (
    <div ref={ref} className={`${className} will-change-transform`}>
      {children}
    </div>
  );
}
