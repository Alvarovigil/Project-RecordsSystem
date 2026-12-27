"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import BackButton from "@/components/ui/BackButton";
import { useDevice } from "@/hooks/useDevice";

export type Back = { href?: string; label?: string };

/** lo que se baja antes de que el título de la pantalla se pierda de vista */
const AFTER = 110;

/**
 * La barra que aparece al bajar, en el teléfono: por dónde se vuelve y dónde
 * se está.
 *
 * Cada pantalla abre con su cabecera grande, y al bajar por cuarenta discos
 * se iban con ella el nombre y la flecha: para volver había que subir del
 * todo. Aquí se quedan, y tocar el nombre sube, como en cualquier iPhone.
 */
export default function ScreenBar({ title, back }: { title: string; back?: Back }) {
  const { isPhone } = useDevice();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!isPhone) return;
    const read = () => setShown(window.scrollY > AFTER);
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, [isPhone]);

  if (!isPhone || !title) return null;
  // fuera de la página: mientras llega, su desenfoque atraparía lo que es fijo
  return createPortal(
    <div
      inert={!shown}
      className={`fixed inset-x-0 top-0 z-40 border-b border-paper/10 bg-ink/88 backdrop-blur-xl transition-[transform,opacity] duration-base ease-out ${
        shown ? "" : "pointer-events-none -translate-y-2 opacity-0"
      }`}
      style={{ paddingTop: "var(--safe-top)" }}
    >
      <div className="grid h-12 grid-cols-[2.75rem_1fr_2.75rem] items-center px-2">
        {back ? <BackButton bare href={back.href} label={back.label} /> : <span />}
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label={`${title}. Subir arriba`}
          className="h-full min-w-0 truncate text-center text-body font-medium text-paper"
        >
          {title}
        </button>
      </div>
    </div>,
    document.body,
  );
}
