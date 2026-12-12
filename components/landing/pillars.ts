import type { JSX } from "react";
import type { StaticImageData } from "next/image";
import { ScreenClub, ScreenScan, ScreenWishlist } from "./Screens";
import { PHOTOS } from "./photos";

/**
 * Three pillars, and each one is an argument rather than a feature list.
 *
 * The order is the order somebody actually meets the product: the question
 * that stops you in a shop, the thing you are still looking for, and the
 * people who have it. Every pillar carries one line you would say out loud,
 * three specifics under it so the big line has something to stand on, and a
 * screen of the real app beside it — because a landing that only writes about
 * a product is asking to be believed rather than looked at.
 */
/** which moment of the app argues for which pillar */
export const SCREENS: Record<string, (p: { scale?: number }) => JSX.Element> = {
  colecciona: ScreenScan,
  proyecta: ScreenWishlist,
  comparte: ScreenClub,
};

export const PILLARS = [
  {
    id: "colecciona",
    word: "Colecciona",
    kicker: "Del código a tu estantería",
    lead: "«¿Este ya lo tengo?», respondido en dos segundos.",
    body:
      "Es la pregunta que te para de pie en una tienda, y hasta ahora se contestaba de memoria o no se contestaba. Apuntas al código de la contraportada y aparece el disco que tienes en la mano: su año, su país, su sello y su número de catálogo. No el álbum en abstracto: esa prensa.",
    points: [
      {
        label: "Escanear",
        text: "Uno, o la estantería entera de una sentada. Nada se guarda hasta que tú lo dices.",
      },
      {
        label: "La prensa",
        text: "Formato, sello, catálogo y lo que hay grabado en el surco de salida.",
      },
      {
        label: "Tu orden",
        text: "Por sello, por año o a mano. Nadie te reordena la colección por detrás.",
      },
    ],
    aside:
      "Escanear para mirar vale tanto como escanear para quedárselo. Por eso leer un disco y guardarlo son dos botones distintos.",
  },
  {
    id: "proyecta",
    word: "Proyecta",
    kicker: "Lo que persigues, encima",
    lead: "Una lista de deseos que se puede enseñar.",
    body:
      "Lo que buscas vive aparte de lo que ya tienes: un disco está en una o en la otra, nunca en las dos. Lo llevas encima cuando sales de caza, y el día que cae uno, un toque y cambia de sitio.",
    points: [
      {
        label: "Ya lo tengo",
        text: "Un tic sobre la portada y pasa a tu colección. Con deshacer, por si el tic fue el dedo.",
      },
      {
        label: "Con enlace",
        text: "Se manda entera, en vez de una captura de pantalla la semana de tu cumpleaños.",
      },
      {
        label: "Sin repetir",
        text: "La app sabe lo que tienes, así que sabe lo que te falta.",
      },
    ],
    aside: "Nadie ha comprado nunca dos veces el mismo disco a propósito.",
  },
  {
    id: "comparte",
    word: "Comparte",
    kicker: "Los discos llevan a la gente",
    lead: "Tu colección es la puerta a las demás.",
    body:
      "Desde cualquier disco ves quién más lo tiene y en qué racks vive. Sigues a alguien porque tiene buen oído, ves lo que va metiendo y te llevas cosas a tu estantería. Lo que pasa en una tienda cuando miras qué lleva en la mano el de al lado.",
    points: [
      {
        label: "Racks",
        text: "Agrupa por sello, por género o por un viaje. Cada uno con su propio enlace.",
      },
      {
        label: "Quién lo tiene",
        text: "Primero los que sigues, después el resto del club.",
      },
      {
        label: "Sin algoritmo",
        text: "Lo que añaden aparece tal cual, por orden de llegada. Nadie decide por ti qué merece verse.",
      },
    ],
    aside: "Aquí no se compite por tener más. Se cotillea, que es otra cosa.",
  },
];

/**
 * How big to ask for a pillar photo. It is only ever seen through a 14 or 40px
 * blur, so a fraction of the drawn width carries every detail that survives —
 * and the card (M3) and the stage (M4) asking for the same size means the
 * browser fetches each photo once.
 */
export const BLURRED_SIZES = "(min-width: 768px) 20vw, 50vw";

/** the room each pillar is lived in: the card behind it (M3) and the light behind its phone (M4) */
export const PILLAR_PHOTOS: Record<string, { img: StaticImageData; position: string }> = {
  colecciona: { img: PHOTOS.colecciona, position: "object-[50%_55%]" },
  proyecta: { img: PHOTOS.proyecta, position: "object-[50%_50%]" },
  comparte: { img: PHOTOS.comparte, position: "object-[45%_45%]" },
};
