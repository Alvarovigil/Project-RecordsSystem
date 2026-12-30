import Skeleton, { SkeletonLine } from "@/components/ui/Skeleton";

/**
 * La página de un disco, vacía. Con las clases de la de verdad (RecordHero): en
 * pantalla ancha la reparte el mismo CSS, `record-dialog`.
 */
function Shape() {
  return (
    <>
      <div className="record-topbar h-16" />
      <div className="relative -mt-16 pb-10">
        <div className="relative mx-auto w-full max-w-[440px] px-5 pt-16">
          <div className="record-cover relative mx-auto mt-3 w-[76%]">
            <div className="sleeve">
              <Skeleton className="aspect-square w-full" />
            </div>
          </div>
          <div className="record-title">
            <Skeleton className="mt-7 h-7 w-3/5 max-md:mx-auto md:mt-0" />
            <Skeleton className="mt-3 h-4 w-2/5 max-md:mx-auto" radius={999} />
            <div className="mt-5 flex justify-center gap-1.5 md:hidden">
              <Skeleton className="h-6 w-14" radius={999} />
              <Skeleton className="h-6 w-20" radius={999} />
              <Skeleton className="h-6 w-16" radius={999} />
            </div>
            <div className="mt-6 border-t border-line max-md:hidden">
              {["30%", "44%", "36%", "40%"].map((w) => (
                <div key={w} className="border-b border-line py-2">
                  <SkeletonLine className="text-sub leading-5" w={w} />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-6 flex items-center gap-3">
            <Skeleton className="h-tap w-tap shrink-0" radius={999} />
            <Skeleton className="h-tap flex-1" radius={999} />
          </div>
        </div>
      </div>
    </>
  );
}

/** En el teléfono; suelta, para tapar la espera a saber qué pantalla es. */
export function RecordLoadingPhone() {
  return (
    <div className="min-h-screen-d bg-ink pb-chrome md:hidden" style={{ paddingTop: "var(--safe-top)" }}>
      <Shape />
    </div>
  );
}

export default function RecordLoading() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Cargando el disco</span>
      <RecordLoadingPhone />
      <div className="record-in-page bg-ink max-md:hidden">
        <div className="record-dialog h-full overflow-hidden ring-1 ring-inset ring-line">
          <Shape />
        </div>
      </div>
    </div>
  );
}
