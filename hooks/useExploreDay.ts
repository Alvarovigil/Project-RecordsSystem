"use client";

import { useEffect, useRef, useState } from "react";
import type { useLibrary } from "@/hooks/useLibrary";
import { artistFromCatalogueTitle, albumFromCatalogueTitle } from "@/lib/artist";
import { communityToday, nameOf, onePlacePerRecord, rowsForToday, sectionsToday, type SectionToday } from "@/lib/explore-day";
import { settled } from "@/lib/explore-memory";
import { isOfficial } from "@/lib/official";
import { NO_TASTE, buildTaste, type TasteInput } from "@/lib/taste";
import { albumKey, type HeldRack } from "@/lib/threads";
import { dayNumber } from "@/lib/today-rack";
import type { Find } from "@/components/explore/FromOthersRail";
import type { WantedRow } from "@/components/explore/MostWanted";
import type { SuggestedProfile } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";

/** lo que ha contestado la base, ya sin la gente bloqueada */
export type ExploreRead = {
  racks: HeldRack[];
  collections: HeldRack[];
  people: SuggestedProfile[];
  /** racks guardados y gente seguida, por id */
  saved: string[];
  following: string[];
};

export type Community = {
  /** de qué lectura ha salido */
  of: ExploreRead;
  today: HeldRack | null;
  /** los de la gente */
  racks: HeldRack[];
  /** los de Rackr Club, sin quitar todavía el de hoy */
  house: HeldRack[];
  finds: Find[];
  people: SuggestedProfile[];
};

type Sections = { person: string; day: number; list: SectionToday[] };
export type ExploreDay = { community: Community; sections: Sections };

/** el rack de hoy, como sitio donde ya se ve un disco */
const HERO = "rack-de-hoy";

/** Lo más que se espera a saber qué discos tienes antes de elegir sin ellos. */
const PATIENCE = 4000;

const byId = <T extends { id: string }>(all: T[]) => {
  const m = new Map(all.map((x) => [x.id, x]));
  return { has: (id: string) => m.has(id), from: (ids: string[]) => ids.map((id) => m.get(id)).filter((x): x is T => !!x) };
};

/**
 * Lo que toca hoy en Explorar, elegido una vez y quieto mientras se mira.
 *
 * Aquí se junta lo que sabe la app (tus discos, lo leído) con las reglas, que
 * son puras y viven en `lib/explore-day`. Se elige cuando se conoce tu
 * biblioteca y no se rehace al guardar un disco: nada de lo pintado se mueve.
 */
export function useExploreDay({
  lib,
  me,
  known,
  read,
  before = null,
  onSettled,
}: {
  /** lo elegido la última vez que se abrió, en esta visita */
  before?: ExploreDay | null;
  onSettled?: (day: ExploreDay) => void;
  lib: ReturnType<typeof useLibrary>;
  /** null sin cuenta: entonces todo sale por lo general */
  me: string | null;
  /** ya se sabe si hay sesión */
  known: boolean;
  read: ExploreRead | null;
}) {
  const [community, setCommunity] = useState<Community | null>(before?.community ?? null);
  const [sections, setSections] = useState<Sections | null>(before?.sections ?? null);
  const [late, setLate] = useState(false);
  const [seen] = useState(onePlacePerRecord);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), PATIENCE);
    return () => clearTimeout(t);
  }, []);

  /* Con cuenta siempre hay al menos una lista; y con discos, sus ids llegan un
     momento después que los nombres. Antes de eso «no tienes nada» es mentira. */
  const shelfRead =
    lib.ready &&
    lib.lists.length > 0 &&
    (lib.lists.every((l) => l.itemCount === 0) || lib.lists.some((l) => lib.idsOf(l.id).length > 0));
  const ready = known && (me === null || shelfRead || late);
  const person = me ?? "visitante";

  // lo de ahora, para leerlo al elegir sin volver a elegir cuando cambia
  const now = useRef({ lib, me, sure: false });
  now.current = { lib, me, sure: me === null || shelfRead };

  /* Elegido a ciegas, porque tus discos no llegaban, vale para ahora y no se
     apunta: si no, la pantalla de todo el día saldría sin tu gusto. */
  const keep: typeof settled = (who, slot, fresh, there) =>
    now.current.sure ? settled(who, slot, fresh, there) : fresh;

  const yours = () => {
    const { lib, me } = now.current;
    const shelf = me === null ? null : lib;
    const all = byId(lib.releases);
    const wished = shelf ? shelf.own.filter((v) => !shelf.owned.some((o) => o.id === v.id)) : [];
    const idsIn = (kind: string) =>
      lib.lists.filter((l) => l.kind === kind && !l.sharedBy).flatMap((l) => lib.idsOf(l.id));
    const owned = new Set(shelf?.owned.map((v) => v.id));
    // en el orden en que entraron en la colección; lo que no esté en ella, detrás
    const inOrder = [...new Set([...idsIn("collection"), ...owned])].filter((id) => owned.has(id));
    const inputs: TasteInput[] = shelf
      ? [
          { source: "owned", records: all.from(inOrder) },
          { source: "racked", records: all.from([...new Set(idsIn("custom"))]) },
          { source: "wished", records: wished },
        ]
      : [];
    return { mine: shelf?.own ?? ([] as Vinyl[]), inputs, taste: shelf ? buildTaste(inputs) : NO_TASTE };
  };

  const today = () => dayNumber(new Date());

  useEffect(() => {
    if (!ready) return;
    const day = today();
    // quedan como estaban aunque se vuelva a leer; solo cambian con el día o la persona
    setSections((s) =>
      s?.person === person && s.day === day
        ? s
        : {
            person,
            day,
            list: sectionsToday({
              person,
              day,
              now: new Date(),
              taste: yours().taste,
              stay: (slot, fresh, there) => keep(person, slot, fresh, there),
            }),
          },
    );
  }, [ready, person, read]);

  useEffect(() => {
    if (!ready || !read) return;
    const { mine, inputs } = yours();
    const { lib, me } = now.current;
    // un rack de otro que editas también es tuyo
    const edited = new Set(lib.lists.filter((l) => l.sharedBy).map((l) => l.id));
    const others = (l: HeldRack) => l.ownerId !== me && !(me && edited.has(l.id));
    const racks = read.racks.filter(others);
    // la de quien comparte la suya contigo es la misma que la tuya
    const mates = new Set(lib.lists.flatMap((l) => l.sharedWith ?? []).map((p) => p.id));
    const collections = read.collections.filter((l) => others(l) && !mates.has(l.ownerId));
    const saved = new Set(read.saved);
    const following = new Set(read.following);
    const lists = [...racks, ...collections];
    // lo último que entró viene primero, y el gusto lo quiere al revés
    const inside = (keep: (l: HeldRack) => boolean) => lists.filter(keep).flatMap((l) => [...l.records].reverse());
    const taste = me
      ? buildTaste([
          ...inputs,
          { source: "saved", records: inside((l) => saved.has(l.id)) },
          { source: "followed", records: inside((l) => following.has(l.ownerId) && !saved.has(l.id)) },
        ])
      : NO_TASTE;

    const ids = new Set(mine.map((v) => v.id));
    const names = new Set(mine.map(albumKey));
    const { today: hero, racks: some, house, finds, people } = communityToday({
      person,
      day: today(),
      taste,
      racks,
      collections,
      people: read.people,
      known: ids,
      knownNames: names,
      saved,
    });

    const lookup = byId(racks);
    const theirs = byId(racks.filter((l) => !isOfficial(l.ownerId)));
    const ours = byId(racks.filter((l) => isOfficial(l.ownerId)));
    const faces = byId(read.people);
    const records = byId([...finds.from].map(([id, l]) => l.records.find((r) => r.id === id)!));
    const rack = lookup.from(keep(person, hero.slot, hero.ids, lookup.has))[0] ?? null;
    seen.put(HERO, rack?.records.map(nameOf) ?? []);
    setCommunity({
      of: read,
      today: rack,
      racks: theirs.from(keep(person, some.slot, some.ids, theirs.has)),
      house: ours.from(keep(person, house.slot, house.ids, ours.has)),
      finds: records
        .from(keep(person, finds.slot, finds.ids, records.has))
        .map((vinyl) => ({ vinyl, from: finds.from.get(vinyl.id)! })),
      people: faces.from(keep(person, people.slot, people.ids, faces.has)),
    });
  }, [ready, person, read, seen]);

  /** los discos de una sección del catálogo, sin los que ya tienes ni los que se ven en otra */
  const rowsOf = (section: SectionToday) => (rows: WantedRow[]) => {
    const { mine, taste } = yours();
    const numbers = new Set(mine.map((v) => v.discogsId));
    const names = new Set(mine.map(albumKey));
    const parts = (r: WantedRow) => ({
      artist: artistFromCatalogueTitle(r.title) ?? "",
      title: albumFromCatalogueTitle(r.title),
    });
    const places = [HERO, ...(sections?.list ?? []).map((s) => s.id)];
    const has = (r: WantedRow) =>
      numbers.has(r.id) || names.has(albumKey(parts(r))) || seen.elsewhere(section.id, places, nameOf(parts(r)));
    const left = byId(rows.filter((r) => !has(r)).map((row) => ({ id: String(row.id), row })));
    const fresh = rowsForToday(rows, { taste, person, section, has }).map((r) => String(r.id));
    const slot = { name: `filas:${section.slot.name}`, turn: `${section.slot.turn}:${section.id}` };
    const out = left.from(keep(person, slot, fresh, left.has)).map((x) => x.row);
    seen.put(section.id, out.map((r) => nameOf(parts(r))));
    return out;
  };

  /* lo de hoy, para pintarlo tal cual al volver a esta pantalla */
  useEffect(() => {
    if (community && sections) onSettled?.({ community, sections });
    // `onSettled` nace en cada render del padre
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [community, sections]);

  return { community, sections: sections?.person === person ? sections.list : null, rowsOf };
}
