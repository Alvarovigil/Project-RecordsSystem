"use client";

import { useState } from "react";
import PersonRow from "@/components/community/PersonRow";
import RackRow from "@/components/community/RackRow";
import RecordGrid, { RecordTile } from "@/components/record/RecordGrid";
import RetryImg from "@/components/ui/RetryImg";
import HoverCard from "@/components/ui/HoverCard";
import { Tabs, type Segment } from "@/components/ui/Segmented";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { useRecordThreads } from "@/hooks/useRecordThreads";
import { useDevice } from "@/hooks/useDevice";
import { useTileSound } from "@/hooks/useRecordTiles";
import { cleanArtist } from "@/lib/artist";
import { coverFor, paletteCoverDataUri } from "@/lib/cover";
import { rackOfList, records as howMany } from "@/lib/rack";
import { albumKey, type HeldRack, type ThreadPerson, type ThreadSource } from "@/lib/threads";
import type { Vinyl } from "@/lib/types";

type Tab = "people" | "racks" | "together" | "details";

/** en el teléfono se enseña el principio: debajo vienen las canciones */
const FIRST = { people: 4, racks: 3, together: 6 };

/**
 * Los hilos de un disco: personas, racks y otros discos.
 *
 * Es lo que hace que la ficha no sea el final de nada. Desde aquí se llega a
 * alguien con el mismo gusto (y se le sigue sin salir), a un rack donde este
 * disco tiene compañía, y a los discos que más veces viven con él.
 *
 * Con ratón las filas son una línea y sus portadas salen al pasar; con el dedo
 * no hay dónde pasar, y van debajo. En los dos casos cada portada se abre aquí.
 *
 * Es la misma pieza en el teléfono, en escritorio y en la página de un disco.
 * Con `details`, la ficha técnica es una pestaña más: así caben en una columna.
 */
export default function RecordThreads({
  source,
  onOpen,
  onNavigate,
  details,
}: {
  source: ThreadSource;
  /** abrir otro disco, aquí mismo */
  onOpen: (v: Vinyl) => void;
  /** se va a un rack: lo que haya que cerrar */
  onNavigate?: () => void;
  details?: React.ReactNode;
}) {
  const { threads, failed, retry } = useRecordThreads(source);
  const { isPhone, hover } = useDevice();
  const [picked, setPicked] = useState<Tab | null>(null);
  const [whole, setWhole] = useState<string | null>(null);
  const own = albumKey(source);

  /* Mientras no se elija, la primera que tenga algo que contar. */
  const tab: Tab =
    picked && (picked !== "details" || details)
      ? picked
      : !threads || threads.people.length || !threads.together.length
        ? "people"
        : "together";

  const count = (n?: number) => (n ? n : undefined);
  const segments: Segment<Tab>[] = [
    { value: "people", label: "Personas", count: count(threads?.people.length) },
    { value: "racks", label: "Racks", count: count(threads?.racks.length) },
    { value: "together", label: "Discos", count: count(threads?.together.length) },
    ...(details ? [{ value: "details" as const, label: "Ficha" }] : []),
  ];

  const all = !isPhone || whole === `${own}:${tab}`;
  const cut = <T,>(list: T[], n: number) => (all ? list : list.slice(0, n));
  const more = (n: number, first: number, what: string) =>
    !all &&
    n > first && (
      <button
        onClick={() => setWhole(`${own}:${tab}`)}
        className="pressable mt-3 flex h-11 w-full items-center justify-center rounded-full bg-fill text-sub font-medium text-paper transition-colors hover:bg-fill-strong"
      >
        Ver {what}
      </button>
    );

  return (
    <section aria-label="Comunidad">
      <Tabs segments={segments} value={tab} onChange={setPicked} />
      <div role="tabpanel" className="pt-4">
        {tab === "details" ? (
          details
        ) : failed ? (
          <Quiet>
            No hemos podido mirar quién lo tiene.{" "}
            <button onClick={retry} className="text-paper underline underline-offset-4">
              Reintentar
            </button>
          </Quiet>
        ) : !threads ? (
          <SkeletonRows n={3} />
        ) : tab === "people" ? (
          threads.people.length ? (
            <>
              <ul className={hover ? "-mt-2" : "-mt-2 space-y-3"}>
                {cut(threads.people, FIRST.people).map((p) => (
                  <li key={p.user.id}>
                    {hover ? (
                      <Peek records={p.records} own={own} onOpen={onOpen} title={p.user.displayName} lines={[where(p)]}>
                        <PersonRow profile={p.user} subtitle={where(p)} />
                      </Peek>
                    ) : (
                      <>
                        <PersonRow profile={p.user} subtitle={where(p)} />
                        <Strip records={p.records} own={own} onOpen={onOpen} />
                      </>
                    )}
                  </li>
                ))}
              </ul>
              {more(threads.people.length, FIRST.people, `las ${threads.people.length} personas`)}
            </>
          ) : (
            <Quiet>Aún no lo tiene nadie a la vista. Guárdalo y quien lo busque dará contigo.</Quiet>
          )
        ) : tab === "racks" ? (
          threads.racks.length ? (
            <>
              <ul className="space-y-2">
                {cut(threads.racks, FIRST.racks).map((l) => (
                  <li key={l.id}>
                    <Rack rack={l} own={own} onOpen={onOpen} onNavigate={onNavigate} />
                  </li>
                ))}
              </ul>
              {more(threads.racks.length, FIRST.racks, `los ${threads.racks.length} racks`)}
            </>
          ) : (
            <Quiet>Aún no está en ningún rack público. El tuyo puede ser el primero.</Quiet>
          )
        ) : threads.together.length ? (
          <>
            <p className="mb-4 text-sub text-content-muted">Lo que guarda la gente que tiene este disco.</p>
            <Together list={cut(threads.together, FIRST.together)} onOpen={onOpen} />
            {more(threads.together.length, FIRST.together, `los ${threads.together.length} discos`)}
          </>
        ) : (
          <Quiet>Cuando esté en más racks, aquí saldrán los discos que lo acompañan.</Quiet>
        )}
      </div>
    </section>
  );
}

const where = (p: ThreadPerson) =>
  p.wants ? "Lo está buscando" : p.via ? `En ${p.via}` : "En su colección";

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sub leading-relaxed text-content-muted">{children}</p>;
}

/** Un rack y lo que hay dentro: se entra por su nombre o por cualquier portada. */
function Rack({
  rack,
  own,
  onOpen,
  onNavigate,
}: {
  rack: HeldRack;
  own: string;
  onOpen: (v: Vinyl) => void;
  onNavigate?: () => void;
}) {
  const { hover } = useDevice();
  // «Colección de Ana · de Ana»: el nombre ya está en el título
  const signed = rack.kind !== "collection";
  const view = rackOfList(rack, rack.records[0] ? coverFor(rack.records[0]) : null);
  if (hover)
    return (
      <Peek
        records={rack.records}
        own={own}
        onOpen={onOpen}
        title={view.title}
        lines={[...(signed ? [rack.owner.displayName] : []), howMany(rack.itemCount)]}
      >
        <RackRow rack={view} density="line" showOwner={signed} onClick={onNavigate} />
      </Peek>
    );
  return (
    <div className="overflow-hidden rounded-md bg-fill-subtle">
      <RackRow
        rack={view}
        density="compact"
        showOwner={signed}
        wrap
        className="px-3"
        onClick={onNavigate}
      />
      <div className="px-3 pb-3">
        <Strip records={rack.records} own={own} onOpen={onOpen} />
      </div>
    </div>
  );
}

type Inside = { records: Vinyl[]; own: string; onOpen: (v: Vinyl) => void };

const others = (records: Vinyl[], own: string, n: number) =>
  records.filter((v) => albumKey(v) !== own).slice(0, n);

/** La fila y, al pasar por ella, seis discos de lo que hay detrás. */
function Peek({
  records,
  own,
  onOpen,
  title,
  lines,
  children,
}: Inside & { title: string; lines: string[]; children: React.ReactNode }) {
  const inside = others(records, own, 6);
  return (
    <HoverCard
      card={
        inside.length
          ? (close) => (
              <>
                <ul className="grid grid-cols-3 gap-1.5">
                  {inside.map((v) => (
                    <li key={v.id}>
                      <Cover
                        vinyl={v}
                        onOpen={() => {
                          close();
                          onOpen(v);
                        }}
                      />
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-body text-paper">{title}</p>
                {lines.map((l) => (
                  <p key={l} className="mt-0.5 text-sub text-content-muted">
                    {l}
                  </p>
                ))}
              </>
            )
          : null
      }
    >
      {children}
    </HoverCard>
  );
}

/** Con el dedo: cinco portadas de lo que hay allí, debajo de la fila. */
function Strip({ records, own, onOpen }: Inside) {
  const inside = others(records, own, 5);
  if (!inside.length) return null;
  return (
    <ul className="grid grid-cols-5 gap-1.5">
      {inside.map((v) => (
        <li key={v.id}>
          <Cover vinyl={v} onOpen={() => onOpen(v)} />
        </li>
      ))}
    </ul>
  );
}

function Cover({ vinyl: v, onOpen }: { vinyl: Vinyl; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      aria-label={`${v.title}, de ${cleanArtist(v.artist)}`}
      title={`${v.title} — ${cleanArtist(v.artist)}`}
      className="pressable block w-full"
    >
      <RetryImg
        src={coverFor(v)}
        fallback={paletteCoverDataUri(v)}
        alt=""
        loading="lazy"
        className="aspect-square w-full rounded-[3px] bg-fill-subtle object-cover opacity-90 transition-opacity hover:opacity-100"
      />
    </button>
  );
}

function Together({
  list,
  onOpen,
}: {
  list: { vinyl: Vinyl; racks: number }[];
  onOpen: (v: Vinyl) => void;
}) {
  const { isPhone } = useDevice();
  const sound = useTileSound();
  return (
    <RecordGrid width="panel">
      {list.map(({ vinyl: v, racks }) => {
        const { onPlay, ...heard } = sound.of(v);
        return (
          <RecordTile
            key={v.id}
            vinyl={v}
            title={v.title}
            subtitle={cleanArtist(v.artist)}
            note={racks > 1 ? `En ${racks} racks` : null}
            onOpen={() => onOpen(v)}
            {...heard}
            // tres por fila en el teléfono: el botón taparía media portada
            onPlay={isPhone ? undefined : onPlay}
          />
        );
      })}
    </RecordGrid>
  );
}
