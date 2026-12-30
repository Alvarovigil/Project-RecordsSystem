"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { recordVisit } from "@/lib/nav-history";
import TopNav from "./TopNav";
import TabBar from "./TabBar";
import SearchHost from "./SearchHost";
import RotateLock from "./RotateLock";
import ScreenBar, { type Back } from "./ScreenBar";
import PullToRefresh from "./PullToRefresh";
import { useDevice } from "@/hooks/useDevice";
import { useScreenScroll } from "@/hooks/useScreenScroll";
import { isColdStartOn, noteEntry, noteScreen } from "@/lib/launch";
import { settleLayers } from "@/hooks/useBackToClose";

// the first client code to run: whatever the address is now is where this
// launch began (see lib/launch)
noteEntry();

/**
 * The chrome, chosen by device rather than reflowed for it.
 *
 * Same destinations, two genuinely different objects: a bar across the top
 * where a cursor lives, a bar under the thumb where a hand does. Neither is a
 * shrunken version of the other, and this is the only place that decides which
 * one you get — so a screen never has to think about it.
 *
 * Rendered from the layout, so it survives navigation: the tab bar does not
 * unmount and remount between routes, which is what keeps a page transition
 * feeling like moving inside an app instead of loading a new one.
 */
export default function AppShell({
  children,
  /** surfaces that own the whole screen and bring their own chrome */
  bare = false,
}: {
  children: React.ReactNode;
  bare?: boolean;
}) {
  const { isPhone, measured } = useDevice();
  const pathname = usePathname();
  useScreenScroll(pathname);

  // the trail every back link reads; kept here because this is the one
  // component that survives navigation
  useEffect(() => {
    recordVisit(pathname);
    noteScreen(pathname);
  }, [pathname]);

  // a reload (or a restored PWA) with a sheet open leaves its mark behind
  useEffect(() => settleLayers(), []);

  // The shelf is its own world — a 3D canvas edge to edge — so the same bar
  // floats over the artwork instead of sitting above it, with the shelf's
  // controls in it (ShelfBar). It is never a second bar: that one arrived empty
  // and filled itself in, and going to Colección looked like a page load.
  const shelf = pathname.startsWith("/coleccion") || pathname.startsWith("/demo");

  /**
   * Before the device is measured, both bars — and CSS picks.
   *
   * `useDevice` can only answer in the browser, so the server's guess is
   * "desktop" and a phone on a slow connection spent its first seconds under
   * the desktop bar, folded over itself at 375px, before the tab bar
   * replaced it. A breakpoint is right on the very first frame and needs no
   * JavaScript; once the measurement exists it decides, as before (it knows
   * about pointers and a phone lying on its side, which a width cannot).
   */
  const showTop = !bare && (!measured || !isPhone);
  const showTabs = !measured || isPhone;

  return (
    <>
      {showTop && (
        <div className={measured ? "contents" : "hidden md:contents"}>
          <TopNav transparent={shelf} />
        </div>
      )}
      {/* The shelf is a 3D canvas edge to edge; blurring it on arrival would
          be a full-screen filter over a live scene, which is the one place a
          phone cannot afford one. It has its own way in — the sleeves fold up
          as their covers decode — so it is left alone. */}
      {bare || shelf ? children : <PageFade key={pathname} path={pathname}>{children}</PageFade>}
      {showTabs && (
        <div className={measured ? "contents" : "contents md:hidden"}>
          <TabBar />
          <RotateLock />
        </div>
      )}
      <SearchHost />
    </>
  );
}

/**
 * How one screen becomes another.
 *
 * Hard cuts are what make a set of routes feel like a set of documents. The
 * fix is not a slide or a push — those imply a spatial relationship between
 * two screens that mostly do not have one — but a defocus: the new screen
 * arrives slightly out of focus and settles, the way something does when your
 * eye lands on it. It is short (220ms), it never moves anything, and it plays
 * only on the way in, because an exit animation delays the thing you asked
 * for in order to say goodbye to the thing you left.
 *
 * Blur is expensive, so it is spent carefully: one composited layer, removed
 * the moment it finishes, and skipped entirely for anyone who has asked the
 * system for less motion.
 */
function PageFade({ children, path }: { children: React.ReactNode; path: string }) {
  /* En frío ya ha llegado: lo que pinta el servidor se ve desde el primer
     fotograma, no transparente hasta que carga el código (F8: en un móvil
     lento eran tres segundos de negro). El desenfoque es para cambiar de
     pantalla, no para abrir la aplicación. */
  const [arrived, setArrived] = useState(() => isColdStartOn(path));

  useEffect(() => {
    // one frame late on purpose: setting the end state in the same paint as
    // the start state is a transition the browser never runs
    const id = requestAnimationFrame(() => setArrived(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div
      className="page-fade"
      data-arrived={arrived ? "1" : undefined}
      // dropped once it has played: a permanent filter on the page root makes
      // every descendant its own compositing layer for ever
      onTransitionEnd={(e) => {
        if (e.propertyName === "filter") e.currentTarget.style.filter = "none";
      }}
    >
      {children}
    </div>
  );
}

/**
 * A page that scrolls, with room for whatever floats over it.
 *
 * Every non-shelf screen uses this so that the last row of a list is never
 * hidden under the tab bar — the single most common bug in a phone layout, and
 * one that only appears when the list happens to be long enough.
 */
export function Page({
  children,
  width = "content",
  className = "",
  bar,
  onRefresh,
}: {
  children: React.ReactNode;
  /**
   * Una de las tres medidas del armazón (ver «layout» en globals.css).
   *
   * narrow para lo que se lee de un tirón (ajustes, avisos), content para una
   * pantalla con columna (perfil, rack, actividad), full para lo que es sobre
   * todo portadas. No hay anchos sueltos: con uno por pantalla, el borde
   * izquierdo saltaba cada vez que cambiabas de sitio.
   */
  width?: "narrow" | "content" | "full";
  className?: string;
  /** en el teléfono, lo que se queda arriba al bajar */
  bar?: { title: string; back?: Back };
  /** en el teléfono, tirar hacia abajo */
  onRefresh?: () => Promise<unknown> | void;
}) {
  const full = width === "full";
  return (
    <main className={`min-h-screen-d overflow-x-clip bg-surface text-paper ${className}`}>
      {bar && <ScreenBar {...bar} />}
      {onRefresh && <PullToRefresh onRefresh={onRefresh} />}
      <div
        className={`w-full pb-chrome ${
          full ? "page-full" : `page-measure mx-auto ${width === "narrow" ? "max-w-narrow" : "max-w-content"}`
        }`}
        style={{ paddingTop: "max(1.5rem, var(--safe-top))" }}
      >
        {children}
      </div>
    </main>
  );
}

/**
 * A screen's title row.
 *
 * Large, at the top, in the reading face — the phone convention that replaced
 * the centred 17px header, because a big title tells you where you are while
 * you are still scrolling toward the content.
 */
export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-4 pb-6">
      <div className="min-w-0">
        <h1 className="text-display font-medium text-paper">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sub text-content-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0 pt-1">{action}</div>}
    </header>
  );
}

/** A titled region inside a page, optionally with a way out of it. */
export function Section({
  title,
  note,
  href,
  linkLabel = "Ver todo",
  id,
  fill = false,
  children,
}: {
  title: string;
  /** para llegar a ella con un enlace (`#id`); deja sitio a la barra fija */
  id?: string;
  /**
   * Ocupa el alto que le dé su caja (un hueco sostenido, ver Hold). Lleva el
   * título grande aunque no tenga nota: es la misma sección, vacía, y la nota
   * va dentro del hueco.
   */
  fill?: boolean;
  /**
   * La frase que dice por qué mirar esto.
   *
   * Un rótulo en versalitas sobre un filete es una etiqueta de archivo: dice
   * cómo se llama el cajón, no qué hay dentro ni por qué te importaría. Con
   * una línea debajo, la sección deja de nombrarse a sí misma y se dirige a
   * quien la está mirando.
   */
  note?: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={`mt-9 first:mt-0 ${id ? "scroll-mt-20 sm:scroll-mt-8" : ""} ${fill ? "flex flex-1 flex-col" : ""}`}
    >
      <div className={`flex items-baseline justify-between ${note || fill ? "" : "border-b border-line pb-2"}`}>
        <h2
          className={
            note || fill
              ? "text-heading font-medium leading-tight text-paper"
              : "label text-content-muted"
          }
        >
          {title}
        </h2>
        {href && (
          <a
            href={href}
            className="label text-content-faint transition-colors hover:text-paper"
          >
            {linkLabel}
          </a>
        )}
      </div>
      {note && <p className="mt-1.5 text-sub text-content-muted">{note}</p>}
      <div className={`mt-4 ${fill ? "flex flex-1 flex-col" : ""}`}>{children}</div>
    </section>
  );
}
