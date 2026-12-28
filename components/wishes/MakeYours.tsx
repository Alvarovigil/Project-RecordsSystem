"use client";

import Link from "next/link";
import { useSession } from "@/hooks/useSession";
import { SITE_NAME } from "@/lib/site";
import { ASK } from "@/lib/wish-link";
import { LIST_HREF, WISHES_HREF } from "./hrefs";

/** «Crea la tuya», la única llamada de la página. Siempre pequeña y siempre en el mismo sitio. */
export function JoinPill({ href, onClick }: { href: string; onClick?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="pressable hit pointer-events-auto inline-flex h-8 shrink-0 select-none items-center whitespace-nowrap rounded-full bg-paper px-3.5 text-sub font-medium text-ink transition-colors hover:bg-paper/85"
    >
      Crea la tuya
    </Link>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo.svg" alt={SITE_NAME} className={`h-[13px] w-auto ${className}`} />
  );
}

/** El pie de una lista que no tiene nada que enseñar: vacía, apagada o con un fallo. */
export function MakeYours({ href = LIST_HREF }: { href?: string }) {
  const { available, loading, user } = useSession();
  return (
    <footer
      className={`page-measure flex flex-col items-center gap-3 pt-6 text-center ${available && loading ? "invisible" : ""}`}
      style={{ paddingBottom: "calc(var(--safe-bottom) + 1.75rem)" }}
    >
      {user ? (
        <Link href={WISHES_HREF} className="pressable hit text-sub text-content-secondary underline-offset-4 hover:text-paper hover:underline">
          Ir a tus deseos
        </Link>
      ) : (
        <>
          <p className="text-sub text-content-secondary">{ASK}</p>
          <JoinPill href={href} />
          <Logo className="mt-3 opacity-60" />
        </>
      )}
    </footer>
  );
}
