import Skeleton, { SkeletonLine } from "@/components/ui/Skeleton";

/** tu tarjeta, arriba de la lista: ocupa su sitio para que no la empuje al llegar */
export function YouLoading() {
  return (
    <div aria-hidden className="mt-7 flex items-center gap-4 rounded-lg bg-fill-subtle p-4">
      <Skeleton className="h-16 w-16 shrink-0" radius={999} />
      <span className="min-w-0 flex-1">
        <SkeletonLine className="text-body" w="60%" />
        <SkeletonLine className="text-sub" w="40%" />
      </span>
    </div>
  );
}

/** Los ajustes del teléfono, vacíos: tu tarjeta y las secciones. */
export function SettingsLoadingPhone() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Cargando tus ajustes</span>
      <YouLoading />
      <ul className="mt-6 overflow-hidden rounded-lg bg-fill-subtle">
        {["46%", "58%", "40%", "50%", "36%", "54%"].map((w) => (
          <li key={w} className="border-b border-line px-4 py-3.5 last:border-b-0">
            <SkeletonLine className="text-body" w={w} />
            <SkeletonLine className="text-caption" w="70%" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Y los del ordenador: las secciones a un lado y la primera al otro. */
export function SettingsLoadingDesk() {
  return (
    <div aria-busy="true" className="grid h-full grid-cols-[220px_minmax(0,1fr)]">
      <span className="sr-only">Cargando tus ajustes</span>
      <div className="border-r border-line p-3">
        <p className="flex h-11 items-center px-3 text-body font-medium text-paper">Ajustes</p>
        <div className="mt-2 space-y-0.5">
          {["52%", "64%", "74%", "56%", "68%", "50%"].map((w) => (
            <div key={w} className="flex h-10 items-center px-3">
              <SkeletonLine className="flex-1 text-sub" w={w} />
            </div>
          ))}
        </div>
      </div>
      <div className="px-8 pt-6">
        <Skeleton className="h-5 w-24" radius={999} />
        <Skeleton className="mt-8 h-16 w-16" radius={999} />
        <Skeleton className="mt-8 h-12 w-full" />
        <Skeleton className="mt-4 h-12 w-full" />
      </div>
    </div>
  );
}
