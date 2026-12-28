"use client";

import { useState } from "react";
import RecordGrid, { RecordTile } from "@/components/record/RecordGrid";
import { type ShelfViewMode, ViewButton, ViewSwitch } from "@/components/shelf/ViewSwitch";
import Avatar from "@/components/ui/Avatar";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import { useDevice } from "@/hooks/useDevice";
import { artistText, labelText } from "@/lib/record-text";
import { hasWebGL } from "@/lib/webgl";
import { type SharedRecord, type SharedWishes as Wishes, wishWords } from "@/lib/wish-link";
import { MakeYours } from "./MakeYours";
import WishSheet from "./WishSheet";
import WishShelf, { ShelfWait } from "./WishShelf";
import { sleeveOf } from "./sleeve";

/**
 * Con pocos discos la cuadrícula se estrecha y se centra en vez de dejar
 * huecos: uno se enseña grande y tres llenan su fila. A partir de cinco, la de
 * siempre.
 */
const FEW: Record<number, { width: string; grid: string }> = {
  1: { width: "max-w-[28rem]", grid: "!grid-cols-1" },
  2: { width: "max-w-[36rem]", grid: "!grid-cols-2" },
  3: { width: "max-w-[48rem]", grid: "md:!grid-cols-3" },
  4: { width: "max-w-[60rem]", grid: "sm:!grid-cols-2 md:!grid-cols-4" },
};

/** hasta aquí la estantería tiene principio y final; con más, da la vuelta (VinylShelf3D) */
const SHORT = 8;

/**
 * La lista de deseos de alguien, para quien la abre sin cuenta.
 *
 * Se entra por la estantería de la app, y el interruptor de la app lleva a la
 * cuadrícula. La cabecera es la misma en las dos y sale ya del servidor: el 3D
 * se baja después y aparece debajo sin moverla. Sin 3D no hay nada que elegir:
 * cuadrícula y sin interruptor.
 */
export default function SharedWishes({ wishes }: { wishes: Wishes }) {
  const { records } = wishes;
  const { measured, isPhone } = useDevice();
  const [view, setView] = useState<ShelfViewMode>("shelf");
  const [failed, setFailed] = useState(false);
  /** en qué disco va la estantería: al volver de la cuadrícula sigue ahí. Una
   *  lista corta no da la vuelta, así que se empieza por el de en medio y queda
   *  centrada */
  const [at, setAt] = useState(() => (records.length <= SHORT ? Math.floor((records.length - 1) / 2) : 0));
  const [open, setOpen] = useState(false);
  // se queda puesto al cerrar: la hoja lo sigue enseñando mientras se va
  const [record, setRecord] = useState<SharedRecord | null>(null);

  if (records.length === 0) return <NoWishes wishes={wishes} />;

  const no3d = failed || (measured && !hasWebGL());
  const shelf = view === "shelf" && !no3d;
  const show = (r: SharedRecord) => {
    setRecord(r);
    setOpen(true);
  };

  return (
    <div className={`relative flex flex-col bg-ink text-paper ${shelf ? "h-screen-d overflow-hidden" : "min-h-screen-d"}`}>
      <header
        className={`page-measure pointer-events-none sticky top-0 z-30 flex w-full items-center justify-between gap-4 pb-6 ${
          shelf ? "" : "bg-gradient-to-b from-ink from-70% to-transparent"
        }`}
        style={{ paddingTop: "calc(var(--safe-top) + clamp(1rem, 2.5vw, 2rem))" }}
      >
        <Whose wishes={wishes} />
        {no3d || !measured ? null : isPhone ? (
          <div className="pointer-events-auto">
            <ViewButton view={view} onChange={setView} />
          </div>
        ) : (
          <div className="pointer-events-auto">
            <ViewSwitch view={view} onChange={setView} />
          </div>
        )}
      </header>

      {shelf ? (
        <main className="absolute inset-0">
          {measured ? (
            <ErrorBoundary onError={() => setFailed(true)}>
              <WishShelf
                records={records}
                phone={isPhone}
                start={at}
                onAt={setAt}
                onShow={show}
                onUnavailable={() => setFailed(true)}
              />
            </ErrorBoundary>
          ) : (
            <ShelfWait />
          )}
        </main>
      ) : (
        <main
          className={`page-measure mx-auto w-full flex-1 pb-10 pt-1 md:pt-3 ${FEW[records.length]?.width ?? "max-w-[calc(var(--measure-content)+2*var(--gutter))]"}`}
        >
          {/* La tarjeta de siempre, con el artista en caja baja: aquí la lee
              quien no sabe cuál de las dos líneas es cuál, y luego la busca. */}
          <RecordGrid
            width="content"
            className={`[&_.uppercase]:text-caption [&_.uppercase]:normal-case [&_.uppercase]:tracking-normal [&_.uppercase]:text-content-secondary [&_li>p]:text-content-muted ${FEW[records.length]?.grid ?? ""}`}
          >
            {records.map((r, i) => (
              <RecordTile
                key={i}
                src={sleeveOf(r)}
                title={r.title}
                subtitle={artistText(r.artist)}
                note={factsLine(r)}
                eager={i < 6}
                onOpen={() => show(r)}
              />
            ))}
          </RecordGrid>
        </main>
      )}

      {!shelf && <MakeYours />}
      <WishSheet record={record} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** de quién es y cuántos hay */
function Whose({ wishes }: { wishes: Wishes }) {
  const { name, avatar, records } = wishes;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={name} src={avatar} size="md" />
      <div className="min-w-0">
        <h1 className="text-body font-medium md:text-title leading-tight [overflow-wrap:anywhere] [text-wrap:balance]">
          Los deseos de {name}
        </h1>
        <p className="mt-0.5 text-sub text-content-secondary">
          {records.length === 0 ? (
            wishWords(wishes).description
          ) : (
            <>
              {records.length} {records.length === 1 ? "vinilo" : "vinilos"}
              {/* en el teléfono partiría la línea, y encima de las fundas estorba */}
              <span className="max-md:hidden"> que le haría ilusión tener.</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function NoWishes({ wishes }: { wishes: Wishes }) {
  return (
    <div className="flex min-h-screen-d flex-col bg-ink text-paper">
      <main
        className="page-measure mx-auto w-full max-w-[28rem] flex-1 pb-10"
        style={{ paddingTop: "calc(var(--safe-top) + clamp(1.5rem, 5vw, 3.5rem))" }}
      >
        <Whose wishes={wishes} />
        <p className="mt-6 max-w-[38ch] text-sub text-content-muted">
          Guarda este enlace: cuando añada alguno, lo verás aquí.
        </p>
      </main>
      <MakeYours />
    </div>
  );
}

/** el país se queda para la ficha: aquí no cabe en un teléfono y saldría cortado */
const factsLine = (r: SharedRecord) => [r.year, labelText(r.label)].filter(Boolean).join(" · ") || null;
