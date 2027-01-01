"use client";

import Link from "@/components/ui/LayerLink";
import type { Arrival } from "@/components/VinylShelf3D";
import EmptyFan from "@/components/ui/EmptyFan";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import MiniPlayer from "@/components/app/MiniPlayer";
import TopNav from "@/components/app/TopNav";
import RecordSheet from "@/components/mobile/RecordSheet";
import RecordGrid, { RecordTile } from "@/components/record/RecordGrid";
import { type ShelfViewMode, ViewButton, ViewSwitch } from "@/components/shelf/ViewSwitch";
import Avatar from "@/components/ui/Avatar";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import { useDevice } from "@/hooks/useDevice";
import { useTileSave, useTileSound } from "@/hooks/useRecordTiles";
import { usePlaybackContext } from "@/lib/playback-context";
import { artistText, labelText } from "@/lib/record-text";
import { recordIdOf } from "@/lib/track-sound";
import { stepsIn } from "@/lib/steps";
import { hasWebGL } from "@/lib/webgl";
import { ASK, type SharedRecord, type SharedWishes as Wishes, discsWord } from "@/lib/wish-link";
import { BuyButton } from "@/components/record/BuySheet";
import { JoinPill, Logo, MakeYours } from "./MakeYours";
import WishReveal from "./WishReveal";
import WishSheet from "./WishSheet";
import WishShelf, { ShelfWait, WANT, WishPile } from "./WishShelf";
import { nameLines, nameWidth } from "@/lib/wish-reveal";
import { HOME_HREF, ownerHref, WISHES_HREF } from "./hrefs";
import { useWishDeeds } from "./useWishDeeds";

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

/** el alto de la cabecera de esta página en un teléfono */
const HEAD = "6rem";

type Props = {
  code: string;
  wishes: Wishes;
  /** trae sesión: el layout ya ha puesto la navegación de la app */
  member: boolean;
};

export default function SharedWishes(props: Props) {
  return props.wishes.records.length === 0 ? <NoWishes wishes={props.wishes} /> : <Wishlist {...props} />;
}

/**
 * La lista de deseos de alguien, para quien abre su enlace.
 *
 * Se entra por la estantería de la app, y el interruptor de la app lleva a la
 * cuadrícula. La cabecera sale ya del servidor: el 3D se baja después y aparece
 * debajo sin moverla. Sin 3D no hay nada que elegir: cuadrícula y sin
 * interruptor.
 *
 * Sin cuenta, la única llamada es «Crea la tuya», siempre en el mismo sitio:
 * arriba en el escritorio, bajo el pulgar en el teléfono. Con cuenta no sale, y
 * los discos hacen lo que en el rack de cualquiera.
 */
function Wishlist({ code, wishes, member }: Props) {
  const { records } = wishes;
  const { measured, isPhone } = useDevice();
  const deeds = useWishDeeds(code, wishes, member);
  const { vinyls, open, setOpen, guest, mine } = deeds;
  const audio = usePlaybackContext();
  const sound = useTileSound();
  const corner = useTileSave(deeds.lib);

  const [view, setView] = useState<ShelfViewMode>("shelf");
  const [failed, setFailed] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const arrival: Arrival = useRef(null);
  const onDrawn = useCallback(() => setDrawn(true), []);
  const [revealed, setRevealed] = useState(false);
  const onRevealed = useCallback(() => setRevealed(true), []);
  /** en qué disco va la estantería: al volver de la cuadrícula sigue ahí. Una
   *  lista corta no da la vuelta, así que se empieza por el de en medio y queda
   *  centrada */
  const [first] = useState(() => (records.length <= SHORT ? Math.floor((records.length - 1) / 2) : 0));
  const [at, setAt] = useState(first);
  const no3d = failed || (measured && !hasWebGL());
  const shelf = view === "shelf" && !no3d;
  const desk = shelf && measured && !isPhone;

  /* Un solo disco en el teléfono: su ficha va puesta en la pantalla, cuando ya ha
     subido. No se abre encima: no hay lista a la que volver. */
  const lone = shelf && measured && isPhone && records.length === 1;
  const place = lone ? HEAD : null;
  const only = vinyls[0];
  useEffect(() => {
    if (lone && revealed && !open) setOpen(only);
    // `setOpen` es otra en cada pintada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lone, revealed, open, only]);

  // con un disco de cara no cabe la marca encima de su título: baja a la esquina
  const low = shelf && !isPhone && (records.length === 1 || Boolean(open));

  const [bottom, setBottom] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shelf || !end.current) return setBottom(false);
    const seen = new IntersectionObserver(([e]) => setBottom(e.isIntersecting));
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [shelf]);
  const atEnd = shelf ? at === records.length - 1 : bottom;

  /** sin 3D se pasa a la cuadrícula, y ahí la ficha sí iría encima */
  const lost = () => {
    setFailed(true);
    if (lone) setOpen(null);
  };
  const change = (v: ShelfViewMode) => {
    setOpen(null);
    setView(v);
  };
  const switcher = no3d || !measured ? null : <ViewSwitch view={view} onChange={change} />;
  const real = Boolean(open && deeds.known?.slug);
  const width = FEW[records.length]?.width ?? "max-w-[calc(var(--measure-content)+2*var(--gutter))]";
  // en el escritorio, la estantería abre el disco en su sitio
  const sheet = desk ? null : open;

  return (
    <div className={`relative flex flex-col bg-ink text-paper ${shelf ? "h-screen-d overflow-hidden" : "min-h-screen-d"}`}>
      <WishReveal code={code} wishes={wishes} arrival={arrival} ready={drawn || no3d} onDone={onRevealed} />
      {member && (
        <div data-wish="nav" className={!measured ? "hidden md:contents" : isPhone ? "hidden" : "contents"}>
          <TopNav transparent={shelf} right={switcher} typeToSearch={!open} />
        </div>
      )}
      <header
        className={`page-measure pointer-events-none z-30 flex w-full items-center justify-between gap-4 pb-6 ${
          member ? `max-md:sticky max-md:top-0 ${desk ? "hidden" : shelf ? "md:hidden" : `mx-auto ${width}`}` : "sticky top-0"
        } ${shelf ? "" : "bg-gradient-to-b from-ink from-70% to-transparent"}`}
        style={{ paddingTop: "calc(var(--safe-top) + clamp(1rem, 2.5vw, 2rem))" }}
      >
        <Whose wishes={wishes} member={member} />
        {/* la marca, en medio y arriba; en el teléfono está en la barra de abajo */}
        {!member && (
          <Link
            href={HOME_HREF}
            inert={low}
            className={`hit absolute left-1/2 -translate-x-1/2 transition-opacity duration-300 ${low ? "opacity-0" : "pointer-events-auto hover:opacity-80"} ${measured && isPhone ? "hidden" : "max-md:hidden"}`}
          >
            <Logo landing={!low} className="h-[26px]" />
          </Link>
        )}
        <div data-wish="late" className="pointer-events-auto flex shrink-0 items-center gap-5">
          {isPhone && measured ? (
            !no3d && <ViewButton view={view} onChange={change} />
          ) : (
            <>
              {!member && switcher}
              {!member && (
                <div className="max-md:hidden">
                  <JoinPill {...deeds.join} />
                </div>
              )}
            </>
          )}
        </div>
      </header>

      {shelf ? (
        <main data-alone={records.length === 1 || undefined} className="absolute inset-0">
          {measured ? (
            <ErrorBoundary onError={lost}>
              {isPhone ? (
                <WishPile deeds={deeds} start={at} onAt={setAt} onUnavailable={lost} arrival={arrival} onDrawn={onDrawn} />
              ) : (
                <WishShelf deeds={deeds} start={at} onAt={setAt} onUnavailable={() => setFailed(true)} arrival={arrival} onDrawn={onDrawn} />
              )}
            </ErrorBoundary>
          ) : (
            <ShelfWait />
          )}
          {/* abajo a la izquierda, donde la estantería dice de quién es */}
          {desk && member && (
            <div className="absolute bottom-0 left-0 z-20 px-8 py-6">
              <Whose wishes={wishes} member />
            </div>
          )}
        </main>
      ) : (
        <main
          className={`page-measure mx-auto w-full flex-1 pt-1 md:pt-3 ${width}`}
        >
          {/* La tarjeta de siempre, con el artista en caja baja: aquí la lee
              quien no sabe cuál de las dos líneas es cuál, y luego la busca. */}
          <RecordGrid
            width="content"
            className={`[&_.uppercase]:text-caption [&_.uppercase]:normal-case [&_.uppercase]:tracking-normal [&_.uppercase]:text-content-secondary [&_li>p]:text-content-muted ${FEW[records.length]?.grid ?? ""}`}
          >
            {vinyls.map((v, i) => (
              <RecordTile
                key={i}
                src={v.cover ?? ""}
                title={v.title}
                subtitle={artistText(v.artist)}
                note={factsLine(records[i])}
                eager={i < 6}
                onOpen={() => setOpen(v)}
                {...sound.of(v)}
                corner={guest || mine || !records[i].slug ? null : corner(v)}
              />
            ))}
          </RecordGrid>
          <div ref={end} className="pt-4" style={{ paddingBottom: "calc(var(--player-h) + 2.5rem)" }} />
          {/* y para la marca, en el escritorio */}
          {!member && <div className="h-14 max-md:hidden" aria-hidden />}
          {/* sitio para la barra de abajo del teléfono */}
          <div className="md:hidden" style={{ height: "var(--tabbar-h)" }} aria-hidden />
        </main>
      )}

      {/* en el escritorio, al final sale la pregunta abajo a la izquierda */}
      {!member && (
        <footer
          className={`page-measure pointer-events-none fixed left-0 z-20 h-24 items-center gap-5 ${
            shelf ? "" : "right-0 bg-gradient-to-t from-ink from-65% to-transparent"
          } ${measured ? (isPhone ? "hidden" : "flex") : "hidden md:flex"}`}
          style={{ bottom: "var(--player-h)" }}
        >
          {low && (
            <Link
              href={HOME_HREF}
              className="hit pointer-events-auto transition-opacity hover:opacity-80"
              style={{ animation: "wish-fade var(--d-slow) ease-out backwards" }}
            >
              <Logo landing className="h-[22px]" />
            </Link>
          )}
          <div
            inert={!atEnd}
            className={`transition-opacity duration-300 ${atEnd ? "pointer-events-auto" : "opacity-0"}`}
          >
            <div data-wish="late">
              <Ask {...deeds.join} />
            </div>
          </div>
        </footer>
      )}
      {!member && (
        <footer
          className={`fixed inset-x-0 bottom-0 z-30 bg-ink/92 backdrop-blur-xl ${measured ? (isPhone ? "" : "hidden") : "md:hidden"}`}
          style={{ height: "var(--tabbar-h)", paddingBottom: "var(--safe-bottom)" }}
        >
          <div className="page-measure flex h-full items-center justify-between gap-4">
            {/* al llegar al final, la marca deja paso a la pregunta */}
            <div className="relative flex h-full min-w-0 flex-1 items-center">
              <span className={`transition-opacity duration-300 ${atEnd ? "opacity-0" : ""}`}>
                <Logo landing className="h-[18px]" />
              </span>
              <p
                aria-hidden={!atEnd}
                className={`absolute inset-x-0 text-sub leading-tight text-content-secondary transition-opacity duration-300 ${atEnd ? "" : "opacity-0"}`}
              >
                <span data-wish="late">{ASK}</span>
              </p>
            </div>
            <span data-wish="late" className="flex shrink-0">
              <JoinPill {...deeds.join} />
            </span>
          </div>
        </footer>
      )}

      <MiniPlayer shelf={desk} />
      <RecordSheet
        {...deeds.record}
        {...(mine && { canEdit: false, onChangeCover: undefined })}
        vinyl={real && sheet ? deeds.record.vinyl : null}
        inPlace={place}
        steps={stepsIn(vinyls, open?.id, setOpen)}
        onClose={() => setOpen(null)}
        playing={audio.playing && Boolean(open) && audio.nowPlaying?.id === open?.id}
        onTogglePlay={(v) =>
          audio.nowPlaying && recordIdOf(audio.nowPlaying.id) === v.id ? audio.toggleCurrent() : audio.play(v)
        }
        save={mine ? null : guest && open ? { label: WANT, onClick: () => deeds.want(open) } : undefined}
        coach={false}
        extra={open && <BuyButton key={open.id} record={open} variant="ghost" />}
      />
      <PlainSheet inPlace={place} record={sheet && !real ? deeds.known : null} onClose={() => setOpen(null)} />
    </div>
  );
}

/** el disco del que el enlace no dice cuál es: solo sus datos, para buscarlo */
function PlainSheet({ record, onClose, inPlace }: { record: SharedRecord | null; onClose: () => void; inPlace: string | null }) {
  // se queda puesto al cerrar: la hoja lo sigue enseñando mientras se va
  const [shown, setShown] = useState(record);
  if (record && record !== shown) setShown(record);
  return <WishSheet inPlace={inPlace} record={shown} open={Boolean(record)} onClose={onClose} />;
}

/** el cierre, para quien ha llegado hasta el final. La píldora sigue arriba: esto solo es un enlace. */
function Ask({ onClick }: { onClick: () => void }) {
  return (
    <p className="text-sub text-content-secondary">
      {ASK}{" "}
      <Link
        href={HOME_HREF}
        onClick={onClick}
        className="hit text-paper underline decoration-paper/30 underline-offset-4 transition-colors hover:decoration-paper"
      >
        Haz tu lista
      </Link>
    </p>
  );
}

/**
 * De quién es, en grande, y debajo qué es y cuántos hay. La foto y el nombre
 * llevan a su perfil; sin cuenta, pasando por entrar. Los `data-wish` son donde acaba la presentación.
 */
function Whose({ wishes, member = false }: { wishes: Wishes; member?: boolean }) {
  const { name, avatar, records, username, mine } = wishes;
  const href = username && !mine ? ownerHref(username, member) : null;
  const lines = nameLines(name);
  const split = lines.map((line, i) => (
    <span key={i} data-wish={`name-${i}`} className="block w-fit">
      {line}
      {i < lines.length - 1 && " "}
    </span>
  ));
  const face = (
    <>
      <span className="flex md:hidden">
        <Avatar name={name} src={avatar} size="sm" />
      </span>
      <span className="hidden md:flex">
        <Avatar name={name} src={avatar} size="md" />
      </span>
    </>
  );
  return (
    <div className="flex min-w-0 max-w-full items-center gap-2.5 md:max-w-[36vw] md:gap-3">
      <span data-wish="avatar" className="flex shrink-0">
        {href ? (
          <Link href={href} aria-hidden tabIndex={-1} className="pressable hit pointer-events-auto">
            {face}
          </Link>
        ) : (
          face
        )}
      </span>
      <div className="min-w-0">
        <h1
          data-lines={lines.length > 1 ? lines.length : undefined}
          className="wish-name w-fit whitespace-nowrap font-medium"
          style={{ "--n": nameWidth(lines) } as CSSProperties}
        >
          <span className="sr-only">Lista de deseos de </span>
          {href ? (
            <Link
              href={href}
              className="hit pointer-events-auto block w-fit underline decoration-paper/30 decoration-1 underline-offset-[0.2em] transition-colors hover:decoration-paper"
            >
              {split}
            </Link>
          ) : (
            split
          )}
        </h1>
        <p className="mt-0.5 text-caption leading-snug text-content-secondary md:text-sub md:leading-snug">
          <span data-wish="sub" className="inline-block">
            Lista de deseos
          </span>
          {records.length > 0 && <span data-wish="rest" className="whitespace-nowrap"> · {discsWord(records.length)}</span>}
        </p>
        {mine && (
          <p data-wish="rest" className="mt-0.5 text-sub leading-snug text-content-secondary">
            Es tu enlace.{" "}
            <Link
              href={WISHES_HREF}
              className="hit pointer-events-auto whitespace-nowrap text-paper underline decoration-paper/30 underline-offset-4 hover:decoration-paper"
            >
              Ir a tus deseos
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

function NoWishes({ wishes }: { wishes: Wishes }) {
  return (
    <div className="flex min-h-screen-d flex-col bg-ink text-paper">
      <main
        className="page-measure mx-auto w-full flex max-w-[28rem] flex-1 flex-col"
        style={{ paddingTop: "calc(var(--safe-top) + clamp(1.5rem, 5vw, 3.5rem))" }}
      >
        <Whose wishes={wishes} />
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <EmptyFan art="records" className="mb-5" />
          <p className="text-heading">Todavía no tiene discos</p>
          <p className="mt-1.5 text-sub text-content-muted">Cuando añada alguno, saldrá en este enlace.</p>
        </div>
      </main>
      <MakeYours />
    </div>
  );
}

/** el país se queda para la ficha: aquí no cabe en un teléfono y saldría cortado */
const factsLine = (r: SharedRecord) => [r.year, labelText(r.label)].filter(Boolean).join(" · ") || null;
