"use client";

import Link, { useLinkStatus } from "next/link";
import s from "./panel.module.css";

/**
 * Un enlace dentro del panel. No se adelanta a cargar nada, porque cada página
 * lee la base de datos; a cambio, lo pulsado se atenúa mientras llega.
 */
export default function PanelLink({
  href,
  current,
  className,
  label,
  children,
}: {
  href: string;
  /** `page`: la sección en la que se está; `true`: el filtro puesto */
  current?: "page" | "true";
  className?: string;
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} prefetch={false} aria-current={current} aria-label={label} className={className}>
      {children}
      <Waiting />
    </Link>
  );
}

function Waiting() {
  const { pending } = useLinkStatus();
  return pending ? <span hidden className={s.espera} /> : null;
}
