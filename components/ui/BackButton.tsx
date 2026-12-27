"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { previousPath } from "@/lib/nav-history";

/**
 * La vuelta atrás sobre una cabecera con imagen: un círculo de cristal.
 *
 * Perfil, artista y rack tienen la misma cabecera (lo que la pantalla enseña,
 * difuminado y llevado a negro), y cada uno se volvía de una manera: dos
 * círculos copiados a mano y, en el rack, un «← Rackr Club» de 13px que en el
 * móvil era un blanco de 20px de alto. Una forma para las tres, a 40px de
 * dibujo y 44 de toque (`hit`).
 *
 * Si dentro de la aplicación hay una pantalla detrás, vuelve a ella y al punto
 * por el que ibas. Si no (un enlace abierto desde un mensaje), va a `href`, el
 * sitio al que esta pantalla pertenece.
 */
export default function BackButton({
  href = "/explorar",
  label = "Atrás",
  className = "",
  style,
  bare = false,
}: {
  href?: string;
  /** adónde lleva, para quien no ve la flecha («Volver a Rackr Club») */
  label?: string;
  className?: string;
  style?: React.CSSProperties;
  /** sin su círculo: dentro de una barra, que ya es fondo */
  bare?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const cls = `pressable hit flex h-10 w-10 items-center justify-center rounded-full text-paper transition-colors ${
    bare ? "" : "bg-ink/38 ring-1 ring-inset ring-paper/[0.08] backdrop-blur-xl hover:bg-ink/60"
  } ${className}`;
  const icon = (
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M11.5 3.5 L5.5 9 L11.5 14.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={cls}
      style={style}
      onClick={(e) => {
        // con una tecla (otra pestaña), es un enlace normal
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !previousPath(pathname)) return;
        e.preventDefault();
        router.back();
      }}
    >
      {icon}
    </Link>
  );
}
