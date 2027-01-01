"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import Link from "@/components/ui/LayerLink";
import { usePathname } from "next/navigation";
import AccountMenu from "@/components/AccountMenu";
import { useIsVisitor, useSession } from "@/hooks/useSession";
import NotificationBell from "@/components/notifications/NotificationBell";
import { ShelfBarSlot, useShelfBar } from "./ShelfBar";
import { useDevice } from "@/hooks/useDevice";
import { useGoingTo } from "@/lib/go";
import { openSearch } from "@/lib/search-door";
import { isBooting, onBootLifted } from "@/lib/launch";
import { holdTyping, startsTyping } from "@/lib/type-ahead";

const isTyping = (el: Element | null) =>
  el instanceof HTMLElement &&
  (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);

/**
 * The same bar everywhere, including over the 3D shelf.
 *
 * Set in the reading face at reading size, not in small caps: a row of tracked
 * uppercase micro-type reads as a caption you skim past, and a navigation you
 * skim past is a navigation nobody uses. The wordmark, a slash, and then the
 * places — the sections sit at the same rank as the name of the product, which
 * is the honest hierarchy: this is a place you move around in.
 *
 * Where you are is said with weight and colour, never with an underline or a
 * pill. Nothing moves when the active item changes.
 */
export default function TopNav({
  transparent = false,
  right,
  typeToSearch = true,
}: {
  /** flota sobre lo que hay debajo, sin fondo: la estantería */
  transparent?: boolean;
  /** surface-specific controls, sharing the row instead of stacking bars */
  right?: React.ReactNode;
  /** falso mientras la pantalla tiene algo encima y las teclas son suyas */
  typeToSearch?: boolean;
}) {
  const { quiet, hidden, onSearch } = useShelfBar();
  const pathname = usePathname();
  /* la pulsada se enciende en el toque, no cuando llega su pantalla */
  const at = useGoingTo() ?? pathname;
  /* mientras dura la espera del arranque, los controles se están montando: se
     ven a la vez que la estantería, y no uno a uno empujándose */
  const lifting = useSyncExternalStore(onBootLifted, () => isBooting(pathname), () => true);
  const booting = transparent && lifting;
  const { user } = useSession();
  const visitor = useIsVisitor();
  // A tablet gets this bar, not the phone's tab bar — but it drives it with a
  // finger, and 15px of text with no padding is a 20px-tall target. The ink
  // stays identical; only the hit area grows.
  const { touch } = useDevice();

  /**
   * The rule under the bar, only when there is something under the bar.
   *
   * On the shelf this bar floats over the artwork and has never had a line —
   * drawing one there would cut the picture in half. Everywhere else it had
   * one permanently, so the same bar looked like two different objects
   * depending on which screen you were on.
   *
   * A line is a job, not a decoration: it separates the bar from content
   * sliding beneath it. At the top of a page there is nothing sliding beneath
   * it yet, so there is nothing to separate — and the bar matches the shelf's.
   * The moment the page moves, the line arrives to do its work.
   */
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (transparent) return;
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [transparent]);

  const home = pathname === "/";
  const search = () => (onSearch ? onSearch() : openSearch());

  // "/" opens search from anywhere, the way it does in every tool that has one
  // — except while you are typing, where a slash is a slash.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hidden || e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(document.activeElement) || document.body.dataset.sheetOpen) return;
      e.preventDefault();
      search();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /**
   * Escribir en la nada es buscar.
   *
   * En cualquier pantalla: el buscador sale encima, así que una tecla suelta
   * ya no te saca de donde estás.
   */
  const typeable = typeToSearch && !quiet && !hidden && !home && pathname !== "/entrar";
  useEffect(() => {
    if (!typeable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !startsTyping(e)) return;
      if (isTyping(document.activeElement) || document.body.dataset.sheetOpen) return;
      // un menú o un diálogo abierto se queda con sus teclas
      if (document.querySelector('[role="dialog"],[role="listbox"],[role="menu"],[data-picker]')) return;
      // pintado ya mismo, para que el campo esté enfocado antes de que el
      // navegador escriba la tecla: la mete él, tildes incluidas
      flushSync(search);
      if (isTyping(document.activeElement)) return;
      // el campo aún no ha llegado: lo que se escriba le espera
      e.preventDefault();
      holdTyping(e.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const links = [
    // solo sin cuenta (VisitorMark): con ella, tu casa es la colección
    { href: "/", label: "Inicio" },
    { href: "/coleccion", label: "Colección" },
    { href: "/explorar", label: "Explorar" },
    { href: "/actividad", label: "Actividad" },
    // your own profile lives under the avatar on the right; naming it twice in
    // one bar just makes the row longer.
  ];

  return (
    <nav
      hidden={hidden}
      className={`${
        transparent
          ? "absolute inset-x-0 top-0"
          : `sticky top-0 border-b bg-ink/85 backdrop-blur-sm transition-colors duration-200 ${
              scrolled ? "border-paper/[0.07]" : "border-transparent"
            }`
      } z-40`}
    >
      {/* Full width on purpose. A centred 1180px bar over a shelf that runs
          edge to edge draws a margin that nothing else in the layout respects,
          and the controls end up floating in the middle of a black field
          instead of anchored to the corners of the screen. */}
      <div className="flex w-full items-center justify-between gap-6 px-gutter py-4">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <Link
            href={visitor ? "/" : "/coleccion"}
            aria-label="Rackr Club"
            className="hit shrink-0 transition hover:opacity-100"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-nav-mark src="/logo.svg" alt="" className="h-[13px] w-auto translate-y-[1px]" />
          </Link>
          <span data-nav-mark aria-hidden className="select-none text-[15px] text-paper/25">
            /
          </span>
          <ul className="flex min-w-0 items-baseline">
            {links.map((l, i) => {
              const active = at === l.href || at.startsWith(`${l.href}/`);
              return (
                <li key={l.href} className={`flex items-baseline ${i === 0 ? "visitor-only" : ""}`}>
                  {i > 0 && (
                    // «Colección» va la primera cuando no hay «Inicio»
                    <span aria-hidden className={`select-none px-2 text-[13px] text-paper/20 ${i === 1 ? "visitor-only" : ""}`}>
                      ·
                    </span>
                  )}
                  <Link
                    href={l.href}
                    // la portada no adelanta el código de la estantería
                    prefetch={home && l.href === "/coleccion" ? false : undefined}
                    aria-current={active ? "page" : undefined}
                    style={touch ? { paddingBlock: 12, marginBlock: -12 } : undefined}
                    className={`hit text-[15px] leading-none transition-colors duration-150 ${
                      active
                        ? "font-semibold text-paper"
                        : "font-medium text-paper/50 hover:text-paper/75"
                    }`}
                  >
                    {l.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        {/* `min-h-8`: la cuenta (el avatar o «Entrar», 32 px) no existe hasta
            que se lee la sesión, y sin su alto reservado la barra crecía 9 px
            al llegar y empujaba la página entera (F8). */}
        <div
          className={`flex min-h-8 shrink-0 items-center gap-5 transition-opacity duration-500 ${
            booting ? "pointer-events-none opacity-0" : ""
          }`}
        >
          {right}
          <ShelfBarSlot />
          <button
            onClick={search}
            style={touch ? { paddingBlock: 12, marginBlock: -12 } : undefined}
            className="hit group flex items-center gap-2 text-[15px] font-medium leading-none text-paper/50 transition-colors duration-150 hover:text-paper/75"
          >
            {/**
             * No magnifying glass.
             *
             * This bar is set in words at reading size — Colección, Actividad,
             * Explorar — and it has no icons in it anywhere else. A glyph next
             * to the word "Buscar" was the same thing said twice, in two
             * different languages, and the one that broke the row's rhythm was
             * the picture.
             *
             * What is left is the word, at the same size and weight as the
             * places, plus the key that opens it. The slash carries the whole
             * job the icon was doing badly: it says this is a control rather
             * than a destination, and it teaches the shortcut by being it.
             * Where there is no keyboard it disappears, and the word alone is
             * enough — a finger has nowhere else to go.
             */}
            Buscar
            {!touch && (
              <kbd className="mono inline-flex h-[19px] min-w-[19px] items-center justify-center rounded-[3px] border border-line px-1 text-[12px] font-normal normal-case leading-none tracking-normal text-content-faint transition-colors duration-150 group-hover:border-line-strong group-hover:text-content-secondary">
                /
              </kbd>
            )}
          </button>
          {user && <NotificationBell />}
          <AccountMenu />
        </div>
      </div>
    </nav>
  );
}
