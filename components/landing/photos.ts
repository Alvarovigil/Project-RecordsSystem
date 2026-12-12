/**
 * The nine photographs of the landing (F9), imported rather than linked so
 * that next/image knows their size before they load (no layout shift) and can
 * draw the blurred placeholder while they do.
 *
 * Unsplash licence; authors and pages in public/landing/CREDITOS.md. Served
 * from here, never hot-linked: a request to a third party on every visit is
 * worse for the load and for the visitor's privacy, and a photo can be
 * withdrawn upstream.
 */
import club from "@/public/landing/01-club.webp";
import colecciona from "@/public/landing/02-colecciona.webp";
import proyecta from "@/public/landing/03-proyecta.webp";
import comparte from "@/public/landing/04-comparte.webp";
import tienda from "@/public/landing/05-tienda.webp";
import sello from "@/public/landing/06-sello.webp";
import martes from "@/public/landing/07-martes.webp";
import estanteria from "@/public/landing/08-estanteria.webp";
import cierre from "@/public/landing/09-cierre.webp";

export const PHOTOS = {
  club,
  colecciona,
  proyecta,
  comparte,
  tienda,
  sello,
  martes,
  estanteria,
  cierre,
};
