"use client";

import EmptyState from "@/components/ui/EmptyState";
import PersonRow from "@/components/community/PersonRow";
import RackRow from "@/components/community/RackRow";
import { useRackCovers } from "@/hooks/useRackCovers";
import type { useSearchSuggestions } from "@/hooks/useSearchSuggestions";
import type { ListWithRecord, Profile } from "@/lib/data/types";
import { rackOfList } from "@/lib/rack";
import type { SearchMode } from "@/lib/search-door";
import { whyPerson } from "@/lib/why-person";

/** las pestañas del buscador, y lo que se pide en cada una */
export const TABS: Record<SearchMode, string> = { vinyls: "Discos", people: "Personas", racks: "Racks" };
export const ASK: Record<SearchMode, string> = {
  vinyls: "Buscar un disco",
  people: "Buscar personas",
  racks: "Buscar racks",
};

/**
 * «Personas» y «Racks» del buscador, en el teléfono y en el ordenador.
 *
 * Con algo escrito, lo que coincide; y si aquí no hay nada pero en la otra sí,
 * se dice y se pasa a ella. Sin nada escrito, gente o racks que mirar: una
 * pestaña vacía no decía ni qué se podía buscar en ella.
 */
export default function PeopleAndRacks({
  tab,
  onTab,
  query,
  people,
  racks,
  loading,
  failed,
  onRetry,
  suggestions,
  onLeave,
}: {
  tab: Exclude<SearchMode, "vinyls">;
  onTab: (tab: SearchMode) => void;
  query: string;
  people: Profile[];
  racks: ListWithRecord[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  suggestions: ReturnType<typeof useSearchSuggestions>;
  /** se va a un perfil o a un rack: el buscador se cierra */
  onLeave: () => void;
}) {
  const typed = Boolean(query.trim());
  const onPeople = tab === "people";
  const persons = typed
    ? people.map((p) => ({ p, why: undefined as string | undefined }))
    : suggestions.people.map((p) => ({ p, why: whyPerson(p) }));
  const shownRacks = typed ? racks : suggestions.racks;
  const covers = useRackCovers(onPeople ? [] : shownRacks);
  const count = onPeople ? persons.length : shownRacks.length;
  const busy = typed ? loading : suggestions.state === "loading";
  const broken = typed ? failed : suggestions.state === "failed";

  if (count === 0) {
    if (busy)
      return (
        <p role="status" className="py-4 text-sub text-content-muted">
          {typed ? "Buscando…" : onPeople ? "Buscando gente para ti…" : "Buscando racks para ti…"}
        </p>
      );
    if (broken)
      return (
        <div className="mt-5">
          <EmptyState
            compact
            title={typed ? "No hemos podido buscar" : "No hemos podido cargar las sugerencias"}
            body="Comprueba la conexión e inténtalo otra vez."
            action={{ label: "Reintentar", onClick: typed ? onRetry : suggestions.retry }}
          />
        </div>
      );
    const there = typed ? (onPeople ? racks : people).length : 0;
    return (
      <div className="py-4 text-sub text-content-muted">
        <p>
          {typed
            ? onPeople
              ? `Nadie se llama «${query.trim()}».`
              : `Ningún rack se llama «${query.trim()}».`
            : onPeople
              ? "Busca a alguien por su nombre."
              : "Busca un rack por su título."}
        </p>
        {there > 0 && (
          <button
            type="button"
            onClick={() => onTab(onPeople ? "racks" : "people")}
            className="pressable hit mt-2 text-paper underline underline-offset-4"
          >
            {onPeople
              ? `Ver ${there === 1 ? "1 rack" : `${there} racks`} con ese nombre`
              : `Ver ${there === 1 ? "1 persona" : `${there} personas`} con ese nombre`}
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {/* con algo escrito, la pestaña ya dice qué son */}
      <h2 className={typed ? "sr-only" : "label pb-1.5 pt-5 text-content-muted"}>
        {typed ? TABS[tab] : `${TABS[tab]} que podrían interesarte`}
      </h2>
      <ul className="divide-y divide-line">
        {onPeople
          ? persons.map(({ p, why }) => (
              <li key={p.id}>
                <PersonRow profile={p} subtitle={why} onNavigate={onLeave} />
              </li>
            ))
          : shownRacks.map((l) => (
              <li key={l.id}>
                <RackRow
                  rack={rackOfList(l, (covers[l.id] ?? [])[0] ?? null)}
                  density="compact"
                  showOwner
                  onClick={onLeave}
                />
              </li>
            ))}
      </ul>
    </>
  );
}
