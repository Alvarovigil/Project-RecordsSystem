"use client";

import { useState } from "react";
import FollowButton from "@/components/community/FollowButton";
import RackRow from "@/components/community/RackRow";
import RetryImg from "@/components/ui/RetryImg";
import HoverCard from "@/components/ui/HoverCard";
import LayerLink from "@/components/ui/LayerLink";
import { Tabs, type Segment } from "@/components/ui/Segmented";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { useRecordThreads } from "@/hooks/useRecordThreads";
import { useDevice } from "@/hooks/useDevice";
import { cleanArtist } from "@/lib/artist";
import { coverFor, paletteCoverDataUri } from "@/lib/cover";
import { rackOfList, records as howMany } from "@/lib/rack";
import { albumKey, type HeldRack, type ThreadSource } from "@/lib/threads";
import type { Vinyl } from "@/lib/types";

type Tab = "racks" | "details";

/** se enseña el principio, porque debajo vienen las canciones: menos en el
 *  teléfono, donde cada rack lleva sus portadas */
const FIRST = { phone: 4, wide: 6 };

/**
 * Los hilos de un disco: los racks donde está y de quién son.
 *
 * Es lo que hace que la ficha no sea el final de nada. Desde aquí se llega a un
 * rack donde este disco tiene compañía y a la persona que lo hizo (cada rack va
 * firmado).
 *
 * Con ratón las filas son una línea y sus portadas salen al pasar; con el dedo
 * no hay dónde pasar, y van debajo. En los dos casos cada portada se abre aquí.
 *
 * Es la misma pieza en el teléfono, en escritorio y en la página de un disco.
 * Con `details` hay dos pestañas, racks y ficha técnica: así caben en una
 * columna. Sin ella no hay nada que elegir, y es un título.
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
  const { isPhone } = useDevice();
  const [picked, setPicked] = useState<Tab | null>(null);
  const [whole, setWhole] = useState<string | null>(null);
  const own = albumKey(source);

  const tab: Tab = picked && (picked !== "details" || details) ? picked : "racks";

  const racks = threads?.racks ?? [];
  const segments: Segment<Tab>[] = [
    { value: "racks", label: "Racks", count: racks.length || undefined },
    { value: "details", label: "Ficha" },
  ];
  const first = isPhone ? FIRST.phone : FIRST.wide;
  // en su propia pestaña no tiene nada debajo
  const all = Boolean(details && !isPhone) || whole === own;

  return (
    <section aria-label="Comunidad">
      {details ? (
        <Tabs segments={segments} value={tab} onChange={setPicked} />
      ) : (
        <header className="flex items-baseline justify-between gap-3">
          <h3 className="text-body font-medium text-paper">Racks donde está</h3>
          {racks.length > 0 && <span className="text-caption tabular-nums text-content-muted">{racks.length}</span>}
        </header>
      )}
      <div role={details ? "tabpanel" : undefined} className="pt-4">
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
        ) : racks.length ? (
          <>
            <ul className="space-y-2">
              {(all ? racks : racks.slice(0, first)).map((l) => (
                <li key={l.id}>
                  <Rack rack={l} own={own} onOpen={onOpen} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
            {!all && racks.length > first && (
              <button
                onClick={() => setWhole(own)}
                className="pressable mt-3 flex h-11 w-full items-center justify-center rounded-full bg-fill text-sub font-medium text-paper transition-colors hover:bg-fill-strong"
              >
                Ver los {racks.length} racks
              </button>
            )}
          </>
        ) : (
          <Quiet>Aún no está en ningún rack público. El tuyo puede ser el primero.</Quiet>
        )}
      </div>
    </section>
  );
}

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
  // siempre firmado: con el nombre al lado, «Colección de Ana» lo diría dos veces
  const view = rackOfList(
    rack,
    rack.records[0] ? coverFor(rack.records[0]) : null,
    false,
    rack.kind === "collection" ? { title: "Colección" } : {},
  );
  if (hover)
    return (
      <Peek rack={rack} title={view.title} own={own} onOpen={onOpen} onNavigate={onNavigate}>
        <RackRow rack={view} density="line" showOwner onClick={onNavigate} />
      </Peek>
    );
  return (
    <div className="overflow-hidden rounded-md bg-fill-subtle">
      <RackRow
        rack={view}
        density="compact"
        showOwner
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

const others = (records: Vinyl[], own: string, n: number) =>
  records.filter((v) => albumKey(v) !== own).slice(0, n);

/** La fila y, al pararse en ella, seis discos de ese rack y quién lo hizo. */
function Peek({
  rack,
  title,
  own,
  onOpen,
  onNavigate,
  children,
}: {
  rack: HeldRack;
  title: string;
  own: string;
  onOpen: (v: Vinyl) => void;
  onNavigate?: () => void;
  children: React.ReactNode;
}) {
  const inside = others(rack.records, own, 6);
  const { owner } = rack;
  return (
    <HoverCard
      images={inside.map(coverFor)}
      card={
        inside.length
          ? (close) => (
              <>
                <ul className="grid grid-cols-3 gap-1.5">
                  {inside.map((v) => (
                    <li key={v.id}>
                      <Cover
                        vinyl={v}
                        eager
                        onOpen={() => {
                          close();
                          onOpen(v);
                        }}
                      />
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-end gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-body text-paper">{title}</p>
                    <LayerLink
                      href={`/u/${owner.username}`}
                      onNavigate={() => {
                        close();
                        onNavigate?.();
                      }}
                      className="mt-0.5 block truncate text-sub text-content-secondary hover:text-paper hover:underline"
                    >
                      {owner.displayName}
                    </LayerLink>
                    <p className="mt-0.5 text-sub text-content-muted">{howMany(rack.itemCount)}</p>
                  </div>
                  <FollowButton icon profileId={owner.id} displayName={owner.displayName} size="sm" />
                </div>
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
function Strip({ records, own, onOpen }: { records: Vinyl[]; own: string; onOpen: (v: Vinyl) => void }) {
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

function Cover({
  vinyl: v,
  onOpen,
  eager = false,
}: {
  vinyl: Vinyl;
  onOpen: () => void;
  /** ya está cargada: que salga con la tarjeta y no un fotograma después */
  eager?: boolean;
}) {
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
        loading={eager ? "eager" : "lazy"}
        decoding={eager ? "sync" : undefined}
        className="aspect-square w-full rounded-[3px] bg-fill-subtle object-cover opacity-90 transition-opacity hover:opacity-100"
      />
    </button>
  );
}
