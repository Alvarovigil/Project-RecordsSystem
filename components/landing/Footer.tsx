"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import DotLogo, { type DotLogoHandle } from "./DotLogo";

/**
 * R8 · the foot of the page (108's footer): a way to install where 108 has
 * its newsletter, the links, and the wordmark in dots, enormous, faint and
 * cut by the bottom edge, which the pointer can push around — with a row of
 * plain facts set over its foot, one of them about the device you are
 * reading on, worked out live.
 *
 * On a phone the music pill is fixed to the foot of the screen: the bottom
 * padding keeps the page's end above it.
 */
const LINKS: { label: string; href?: string; about?: true }[][] = [
  [
    { label: "Entrar", href: "/entrar" },
    { label: "Mirar sin cuenta", href: "/explorar" },
    { label: "Instalar", href: "/instalar" },
  ],
  [
    { label: "Sobre el proyecto", about: true },
    { label: "Enlaces", href: "/enlaces" },
    { label: "Contacto", href: "mailto:rackr.club@gmail.com" },
  ],
];

// a line of text, a finger's height
const linkClass = "inline-flex min-h-11 items-center text-body text-paper/80 transition-colors hover:text-paper";

export default function Footer({ logo }: { logo: React.RefObject<DotLogoHandle | null> }) {
  const area = useRef<HTMLElement>(null);
  return (
    <footer
      ref={area}
      data-land-foot
      className="relative overflow-hidden pt-[var(--land-s-md)]"
    >
      <div className="land-pad grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-12">
        <div className="col-span-2 lg:col-span-4">
          <p className="text-body text-paper">Instala la app</p>
          <p className="mt-1 max-w-[30ch] text-sub text-[var(--land-muted)]">
            Se guarda en tu pantalla de inicio y se abre como una app.
          </p>
          {/* a phone installs from here; a desktop hands over to a phone */}
          <Link
            href="/instalar"
            className="pressable mt-5 inline-flex h-12 items-center rounded-full bg-paper px-5 text-body font-medium text-ink md:hidden"
          >
            Instalar la app
          </Link>
          <div className="mt-5 hidden items-center gap-4 md:flex">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/qr-instalar.svg"
              alt="Código QR para instalar Rackr en el móvil"
              width={96}
              height={96}
              loading="lazy"
              className="h-24 w-24 rounded-md bg-paper p-1.5"
            />
            <p className="max-w-[18ch] text-sub text-[var(--land-muted)]">Apunta la cámara del móvil al código.</p>
          </div>
        </div>
        {LINKS.map((col, i) => (
          <ul key={i} className={`-my-2.5 lg:col-span-2 ${i === 0 ? "lg:col-start-5" : ""}`}>
            {col.map((l) => (
              <li key={l.label}>
                {l.about ? (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent("rackr:about"))}
                    className={linkClass}
                  >
                    {l.label}
                  </button>
                ) : (
                  <a href={l.href} className={linkClass}>
                    {l.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        ))}
      </div>

      <div className="relative mt-[var(--land-s-sm)] pb-[calc(var(--safe-bottom)+88px)] md:pb-0">
        <div className="mx-auto w-[99.2%] translate-y-[8.5%]">
          <DotLogo ref={logo} pointerArea={area} />
        </div>
        {/* a veil of ink under the facts, so the dots lit beneath never take a letter */}
        <dl className="land-pad pointer-events-none absolute inset-x-0 bottom-[calc(var(--safe-bottom)+88px)] grid grid-cols-2 gap-x-4 gap-y-3 bg-gradient-to-t from-ink via-ink/80 to-transparent pb-[var(--land-s-xs)] pt-10 text-sub md:bottom-0 md:grid-cols-4 md:gap-x-6 lg:grid-cols-12">
          <Fact term="© 2026" className="lg:col-span-3">
            Rackr Club
          </Fact>
          <Fact term="Hecho por" className="lg:col-span-3">
            gente con demasiados discos
          </Fact>
          <Fact term="Tu dispositivo" className="lg:col-span-3">
            <DeviceNote />
          </Fact>
          <Fact term="Tipografías" className="lg:col-span-3">
            Inter, JetBrains Mono
          </Fact>
        </dl>
      </div>
    </footer>
  );
}

function Fact({ term, className, children }: { term: string; className: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <dt className="text-[var(--land-muted)]">{term}</dt>
      <dd className="text-paper/80">{children}</dd>
    </div>
  );
}

/** «macOS · 1440×900»: the system and the screen's size in CSS pixels, read in the browser */
function DeviceNote() {
  const [note, setNote] = useState(" ");
  useEffect(() => {
    const ua = navigator.userAgent;
    const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    const os = /iPhone|iPad|iPod/.test(ua) || touchMac
      ? "iOS"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux/.test(ua)
              ? "Linux"
              : "Otro";
    const read = () => setNote(`${os} · ${window.screen.width}×${window.screen.height}`);
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return <>{note}</>;
}
