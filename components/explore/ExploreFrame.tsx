import InlineScript from "@/components/ui/InlineScript";
import { Page, Section } from "@/components/app/AppShell";
import { TodayRackShape } from "@/components/explore/TodayRack";
import { SkeletonFindRail, SkeletonHouseRail, SkeletonRackRail } from "@/components/ui/Skeleton";
import { SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/env";
import { authTokenName, storedSessionIn } from "@/lib/auth-cookie";
import { FAKE_SESSION } from "@/lib/dev-session";

/**
 * El armazón de Explorar: lo que no depende de nada que solo sepa el cliente.
 *
 * Explorar lee la dirección, y una página estática que la lee se
 * pinta en el cliente desde su `Suspense` para arriba. El HTML del servidor
 * traía ese hueco vacío: en un móvil lento eran tres segundos de negro con
 * la barra de pestañas debajo, hasta que llegaba el código (F8).
 *
 * Así que el buscador, los títulos y los esqueletos de las dos primeras
 * secciones son piezas de aquí, que pinta el servidor como `fallback` y que
 * `ExploreView` vuelve a usar tal cual: mismas clases, mismas medidas, y el
 * relevo no mueve nada.
 */

/** los discos de otros: lo que dice, con sesión y sin ella */
export const OTHERS = {
  member: {
    title: "Discos que otros tienen y tú no",
    note: "Toca uno para ver en qué racks está.",
  },
  visitor: { title: "Discos de otras colecciones", note: "Toca uno para ver en qué racks está." },
} as const;

export const HOUSE = {
  title: "Racks de Rackr Club",
  note: "Discos reunidos por un motivo.",
} as const;

export const RACKS = {
  title: "Racks de la comunidad",
  note: "Discos que alguien ha juntado por algo. Ábrelos y guarda los que te gusten.",
} as const;

/**
 * La puerta del buscador, solo en el teléfono.
 *
 * The bar itself carries no background on a phone: the pill is the thing that
 * floats, and it can only look like it floats if what is behind it goes past
 * it. Parece un campo y es un botón: escribir pasa en el buscador, que se abre
 * a pantalla completa y es el mismo en toda la aplicación.
 */
export function SearchBar({ onOpen }: { onOpen?: () => void }) {
  return (
    <div className="bleed-pad sticky top-0 z-20 bg-surface/95 pb-3 pt-1 backdrop-blur-md md:hidden">
      <button
        type="button"
        onClick={onOpen}
        className="pressable mx-auto flex h-11 w-full max-w-[560px] items-center gap-2.5 rounded-full bg-fill-subtle px-4 text-left text-sub text-content-muted"
      >
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0">
          <circle cx="7" cy="7" r="4.6" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10.4 10.4 L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        Buscar discos, racks o personas
      </button>
    </div>
  );
}

/**
 * Lo que el servidor pinta de Explorar mientras llega el código.
 *
 * Una cosa solo la sabe el navegador: si hay sesión (cambia el título de una
 * sección, y su nota pasa de dos líneas a una). La pone un guion de una línea
 * antes del primer pintado, con lo mismo que leerá `ExploreView` después; si
 * no, el relevo movería la pantalla. El
 * resultado queda escrito en el propio armazón (`data-visitor`), y
 * `ExploreView` lo lee de ahí para empezar diciendo lo mismo.
 *
 * El guion va justo antes de las secciones: todo lo que toca está por encima
 * de él, y lo que depende de él todavía no se ha leído cuando corre.
 */
export function ExploreShell() {
  // la misma comprobación que lib/data, convertida en texto: lib/auth-cookie
  const name = isSupabaseConfigured ? authTokenName(SUPABASE_URL) : null;
  const canBeVisitor = Boolean(name) && !FAKE_SESSION;
  const script = `(function(){var r=document.currentScript&&document.currentScript.parentElement;if(!r||!${canBeVisitor})return;try{var n=${JSON.stringify(name ?? "")};if(!(${storedSessionIn.toString()})(n,document.cookie,localStorage.getItem(n)))r.setAttribute("data-visitor","");}catch(e){}})();`;

  return (
    <Page width="full">
      <div data-explore-shell className="group">
        <h1 className="sr-only">Explorar</h1>
        <SearchBar />

        {/* Aquí, antes de las secciones: lo que decide se aplica antes de
            que el navegador pueda pintarlas, nunca después (con la CPU lenta
            pintaba la versión con sesión y un fotograma después saltaba). */}
        <InlineScript code={script} />

        <div>
          <div className="mt-6 md:mt-0">
            <TodayRackShape />
          </div>
          {/* el envoltorio de `Hold`, con su margen (aquí nunca es el primero) */}
          <div className="mt-12">
            {/* cada versión en su caja, para que la sección siga siendo la
                primera de la suya y no lleve margen, como dentro de `Hold` */}
            <div className="group-data-[visitor]:hidden">
              <Section title={OTHERS.member.title} note={OTHERS.member.note}>
                <SkeletonFindRail />
              </Section>
            </div>
            <div className="hidden group-data-[visitor]:block">
              <Section title={OTHERS.visitor.title} note={OTHERS.visitor.note}>
                <SkeletonFindRail />
              </Section>
            </div>
          </div>
          <div className="mt-12">
            <Section title={HOUSE.title} note={HOUSE.note}>
              <SkeletonHouseRail />
            </Section>
          </div>
          <div className="mt-12">
            <Section title={RACKS.title} note={RACKS.note}>
              <SkeletonRackRail n={5} />
            </Section>
          </div>
        </div>
      </div>
    </Page>
  );
}
