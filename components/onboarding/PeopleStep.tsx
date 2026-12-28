"use client";

import PersonCard from "@/components/community/PersonCard";
import type { SuggestedProfile } from "@/lib/data/types";

/** A quién seguir: en el teléfono, una persona en el centro y las demás al lado. */
export default function PeopleStep({ people }: { people: SuggestedProfile[] }) {
  return (
    <ul className="rail -mx-5 flex w-[calc(100%+2.5rem)] snap-x snap-mandatory gap-3 overflow-x-auto px-[calc(50%-min(32vw,130px))] text-left md:mx-0 md:w-full md:max-w-2xl md:flex-wrap md:justify-center md:overflow-visible md:px-0">
      {people.map((p) => (
        <li key={p.id} className="w-[min(64vw,260px)] shrink-0 snap-center md:w-[min(200px,calc((100%-1.5rem)/3))] md:[&:nth-child(n+7)]:hidden md:[@media(max-height:999px)]:[&:nth-child(n+4)]:hidden">
          <PersonCard profile={p} still />
        </li>
      ))}
    </ul>
  );
}
