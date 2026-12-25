"use client";

import Sheet from "@/components/ui/Sheet";
import RetryImg from "@/components/ui/RetryImg";
import { editionOf, ownedTitle, type OwnedMatch } from "@/lib/owned";
import { albumFromCatalogueTitle, artistFromCatalogueTitle } from "@/lib/artist";

/**
 * «Ver la mía»: la tuya y esta, una encima de otra.
 *
 * La pregunta se hace de pie en una tienda, con el disco en la mano: ¿es el
 * mismo que tengo en casa? Así que las dos se enseñan igual y con lo que las
 * distingue (año, país, sello), y la decisión está debajo. Nunca bloquea:
 * tener dos copias es legítimo.
 *
 * La usan el escáner y la búsqueda; la comparación vive en `lib/owned.ts`.
 */
export type OtherEdition = {
  title: string;
  year?: number;
  country?: string;
  label?: string;
  thumb?: string;
  /** la obra, no una edición concreta */
  isMaster?: boolean;
};

export default function OwnedSheet({
  match,
  item,
  onClose,
  onAdd,
  onSkip = onClose,
  onOther,
  adding = false,
}: {
  match: OwnedMatch | null;
  /** el disco del catálogo que se está mirando */
  item: OtherEdition | null;
  onClose: () => void;
  /** sin esto no hay nada que añadir: es la misma edición, y ya está ahí */
  onAdd?: () => void;
  /** «No añadir», si es más que cerrar la hoja */
  onSkip?: () => void;
  /** el código lo comparten varias ediciones: la que tienes en la mano puede ser otra */
  onOther?: () => void;
  /** se llega habiendo pedido añadirlo, no solo mirando: el botón va el primero en peso */
  adding?: boolean;
}) {
  const open = Boolean(match && item);
  const mine = match?.vinyl;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={match ? ownedTitle(match, item?.isMaster) : undefined}
      subtitle={match && match.place !== "wishlist" ? `En ${match.listName}` : undefined}
      size="auto"
      width={420}
    >
      {match && mine && item && (
        <div className="px-4 pb-4 pt-1">
          <div>
          <Side
            name={match.place === "wishlist" ? "En tus deseos" : "La tuya"}
            cover={mine.cover}
            title={mine.title}
            artist={mine.artist}
            facts={[editionOf(mine), mine.label]}
          />
          <Side
            name="Esta"
            cover={item.thumb}
            title={albumFromCatalogueTitle(item.title)}
            artist={artistFromCatalogueTitle(item.title)}
            facts={[editionOf(item), item.label]}
          />
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {onAdd && (
              <button
                onClick={onAdd}
                className={`pressable min-h-12 w-full rounded-control px-3 py-2 text-sub font-semibold ${
                  adding ? "bg-content text-surface" : "bg-fill text-content"
                }`}
              >
                Añadir igualmente
              </button>
            )}
            {onOther && (
              <button
                onClick={onOther}
                className="pressable min-h-12 w-full rounded-control border border-line-strong px-3 py-2 text-sub font-medium text-content"
              >
                Es otra edición
              </button>
            )}
            <button
              onClick={onAdd ? onSkip : onClose}
              className={`pressable min-h-12 w-full rounded-control px-3 py-2 text-sub font-medium text-content ${
                onAdd ? "" : "bg-fill"
              }`}
            >
              {onAdd ? "No añadir" : "Cerrar"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function Side({
  name,
  cover,
  title,
  artist,
  facts,
}: {
  name: string;
  cover?: string | null;
  title: string;
  artist: string | null;
  facts: (string | null | undefined)[];
}) {
  return (
    <div className="flex items-center gap-3.5 border-b border-line py-3 last-of-type:border-b-0">
      {cover ? (
        <RetryImg src={cover} alt="" className="h-[72px] w-[72px] shrink-0 rounded-sm object-cover" />
      ) : (
        <span className="h-[72px] w-[72px] shrink-0 rounded-sm bg-fill" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-caption text-content-muted">{name}</p>
        <p className="line-clamp-2 break-words text-body text-content">{title}</p>
        {artist && <p className="truncate text-sub text-content-secondary">{artist}</p>}
        <p className="line-clamp-2 break-words text-sub text-content-muted">
          {facts.filter(Boolean).join(" · ") || "Sin datos de esta edición"}
        </p>
      </div>
    </div>
  );
}
