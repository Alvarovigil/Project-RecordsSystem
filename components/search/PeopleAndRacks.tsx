"use client";

import EmptyState from "@/components/ui/EmptyState";
import PersonRow from "@/components/community/PersonRow";
import RackRow from "@/components/community/RackRow";
import { useRackCovers } from "@/hooks/useRackCovers";
import type { useSearchSuggestions } from "@/hooks/useSearchSuggestions";
import type { ListWithRecord, Profile } from "@/lib/data/types";
import { rackOfList } from "@/lib/rack";
import { whyPerson } from "@/lib/why-person";

/**
 * «Personas y racks» del buscador, en el teléfono y en el ordenador.
 *
 * Con algo escrito, lo que coincide. Sin nada, gente y racks que mirar: una
 * pestaña vacía no decía ni qué se podía buscar en ella.
 */
export default function PeopleAndRacks({
  query,
  people,
  racks,
  loading,
  failed,
  onRetry,
  suggestions,
  onLeave,
}: {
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
  const shownRacks = typed ? racks : suggestions.racks;
  const covers = useRackCovers(shownRacks);
  const busy = typed ? loading : suggestions.state === "loading" && suggestions.people.length === 0;
  const broken = typed ? failed : suggestions.state === "failed";
  const persons = typed
    ? people.map((p) => ({ p, why: undefined as string | undefined }))
    : suggestions.people.map((p) => ({ p, why: whyPerson(p) }));

  if (persons.length === 0 && shownRacks.length === 0) {
    if (busy)
      return (
        <p role="status" className="py-4 text-sub text-content-muted">
          {typed ? "Buscando…" : "Buscando gente y racks para ti…"}
        </p>
      );
    if (broken)
      return (
        <div className="mt-5">
          <EmptyState
            compact
            title={typed ? "No hemos podido buscar" : "No hemos podido cargar las sugerencias"}
            body="Puede ser la conexión. Prueba otra vez en un momento."
            action={{ label: "Reintentar", onClick: typed ? onRetry : suggestions.retry }}
          />
        </div>
      );
    return (
      <p className="py-4 text-sub text-content-muted">
        {typed
          ? `Nadie se llama «${query.trim()}», y ningún rack tampoco.`
          : "Busca a alguien por su nombre, o un rack por su título."}
      </p>
    );
  }

  return (
    <>
      {persons.length > 0 && (
        <>
          <h2 className="label pb-1.5 pt-5 text-content-muted">
            {typed ? "Personas" : "Personas que podrían interesarte"}
          </h2>
          <ul className="divide-y divide-line">
            {persons.map(({ p, why }) => (
              <li key={p.id}>
                <PersonRow profile={p} subtitle={why} onNavigate={onLeave} />
              </li>
            ))}
          </ul>
        </>
      )}
      {shownRacks.length > 0 && (
        <>
          <h2 className="label pb-1.5 pt-6 text-content-muted">
            {typed ? "Racks" : "Racks que podrían interesarte"}
          </h2>
          <ul className="divide-y divide-line">
            {shownRacks.map((l) => (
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
      )}
    </>
  );
}
