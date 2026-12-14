"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * La vuelta atrás sobre una cabecera con imagen: un círculo de cristal.
 *
 * Perfil, artista y rack tienen la misma cabecera (lo que la pantalla enseña,
 * difuminado y llevado a negro), y cada uno se volvía de una manera: dos
 * círculos copiados a mano y, en el rack, un «← Rackr Club» de 13px que en el
 * móvil era un blanco de 20px de alto. Una forma para las tres, a 40px de
 * dibujo y 44 de toque (`hit`).
 *
 * Con `href` va a un sitio concreto (el rack sabe de dónde vienes); sin él,
 * vuelve en el historial.
 */
export default function BackButton({
  href,
  label = "Atrás",
  className = "",
  style,
}: {
  href?: string;
  /** adónde lleva, para quien no ve la flecha («Volver a Rackr Club») */
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const router = useRouter();
  const cls = `pressable hit flex h-10 w-10 items-center justify-center rounded-full bg-ink/38 text-paper ring-1 ring-inset ring-paper/[0.08] backdrop-blur-xl transition-colors hover:bg-ink/60 ${className}`;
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
  if (href)
    return (
      <Link href={href} aria-label={label} title={label} className={cls} style={style}>
        {icon}
      </Link>
    );
  return (
    <button type="button" onClick={() => router.back()} aria-label={label} className={cls} style={style}>
      {icon}
    </button>
  );
}
