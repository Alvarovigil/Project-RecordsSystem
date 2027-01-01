"use client";

import { usePathname } from "next/navigation";
import { Page } from "@/components/app/AppShell";
import BackButton from "@/components/ui/BackButton";
import Skeleton, { SkeletonLine, SkeletonRecordGrid } from "@/components/ui/Skeleton";
import { knownProfile } from "@/hooks/useSession";
import { FRAME } from "./frame";

/**
 * Las cabeceras de una persona y de un rack, vacías, mientras Next trae su
 * página: las mismas cajas que ProfileHero, RackHero y ListView, para que al
 * llegar cada cosa caiga en su sitio. La vuelta atrás es la de verdad.
 *
 * Solo se ven llegando por una dirección de la que no se sabe nada. Si se ha
 * pulsado una tarjeta, o ya se estuvo allí, se pinta la pantalla de verdad con
 * lo sabido, y el relevo no se nota (el `loading` de cada ruta).
 */
function Who({ action }: { action: string }) {
  // tu perfil es una pestaña, no un sitio al que se llega: sin vuelta atrás
  const me = knownProfile();
  const path = usePathname();
  const mine = me && (path === `/u/${me.username}` || path === `/u/${me.id}`);
  return (
    <div className="flex items-center gap-3">
      {!mine && <BackButton />}
      <Skeleton className="h-10 w-10 shrink-0" radius={999} />
      <div className="min-w-0 flex-1">
        <SkeletonLine className="text-body leading-tight" w="9rem" />
        <SkeletonLine className="text-sub" w="6rem" />
      </div>
      <Skeleton className={`h-11 w-36 shrink-0 ${action}`} radius={999} />
    </div>
  );
}

const Wait = ({ children }: { children: React.ReactNode }) => (
  <div aria-busy="true">
    <span className="sr-only">Cargando</span>
    {children}
  </div>
);

export function ProfileLoading() {
  return (
    <Page width="full">
      <Wait>
        <div className="mb-4 sm:mb-6">
          <div className="pb-6 pt-2 sm:pb-8 sm:pt-3">
            <Who action="max-sm:hidden" />
            <div className="mt-5 max-w-[60rem] sm:mt-7">
              <div className="space-y-3">
                <Skeleton className="h-7 w-4/5 lg:h-9" />
                <Skeleton className="h-7 w-3/5 lg:h-9" />
              </div>
              <Skeleton className="mt-5 h-11 w-full sm:hidden" radius={999} />
            </div>
          </div>
          <div className="grid grid-cols-3 divide-x divide-line border border-line">
            {["Perfil", "Colección", "Racks"].map((label, i) => (
              <span
                key={label}
                className={`flex h-12 items-center justify-center text-sub sm:h-14 sm:text-body ${i ? "text-content-muted" : "bg-fill text-paper"}`}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </Wait>
    </Page>
  );
}

export function RackLoading() {
  return (
    <Page width="full">
      <Wait>
        <div className="mb-6 sm:mb-8">
          <div className="hidden pb-2 pt-3 md:block">
            <Who action="" />
            <div className="mt-6 flex items-center gap-5 lg:gap-6">
              <Skeleton className="aspect-square w-24 shrink-0" />
              <SkeletonLine className="flex-1 text-title lg:text-display" w="min(20rem, 60%)" />
            </div>
          </div>
          <div className={`md:hidden ${FRAME} relative sm:pt-16`}>
            <BackButton className="absolute left-3 top-3 z-10 sm:left-4 sm:top-4" />
            <div className="mx-auto w-[62%] max-w-[15rem] sm:w-full sm:pr-3">
              <Skeleton className="aspect-square w-full" />
            </div>
            <div className="flex min-w-0 flex-col items-center sm:col-span-3 sm:items-start">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="mt-4 h-[30px] w-40" radius={999} />
              <Skeleton className="mt-6 h-12 w-[200px]" radius={999} />
            </div>
          </div>
        </div>
        <SkeletonRecordGrid />
      </Wait>
    </Page>
  );
}
