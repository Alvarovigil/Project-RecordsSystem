"use client";

import PersonCard from "@/components/community/PersonCard";
import type { SuggestedProfile } from "@/lib/data/types";

/** A quién seguir: sus discos dicen por qué mejor que su nombre. */
export default function PeopleStep({ people }: { people: SuggestedProfile[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
      {people.map((p) => (
        <li key={p.id}>
          <PersonCard profile={p} still />
        </li>
      ))}
    </ul>
  );
}
