"use client";

import Link from "@/components/ui/LayerLink";
import { useSession } from "@/hooks/useSession";
import { SITE_NAME } from "@/lib/site";
import { ASK } from "@/lib/wish-link";
import { HOME_HREF, WISHES_HREF } from "./hrefs";

/** «Crea la tuya», la única llamada de la página. Siempre pequeña y siempre en el mismo sitio. */
export function JoinPill({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      href={HOME_HREF}
      onClick={onClick}
      className="pressable hit pointer-events-auto inline-flex h-8 shrink-0 select-none items-center whitespace-nowrap rounded-full bg-paper px-3.5 text-sub font-medium text-ink transition-colors hover:bg-paper/85"
    >
      Crea la tuya
    </Link>
  );
}

/** en la cabecera o en la barra es donde acaba el de la presentación (WishReveal) */
export function Logo({ className = "h-[13px]", landing = false }: { className?: string; landing?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo.svg" alt={SITE_NAME} width={984} height={249} data-wish={landing ? "logo" : undefined} className={`w-auto ${className}`} />
  );
}

/** El pie de una lista que no tiene nada que enseñar: vacía, apagada o con un fallo. */
export function MakeYours() {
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
          <JoinPill />
          <Logo className="mt-3 h-[18px]" />
        </>
      )}
    </footer>
  );
}
