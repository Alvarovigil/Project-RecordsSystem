"use client";

import type { ListVisibility } from "@/lib/data/types";
import { countryLabel, genreLabel } from "@/lib/doors";
import { useEffect, useRef, useState } from "react";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import Sheet, { SheetRow } from "@/components/ui/Sheet";
import Confirm from "@/components/ui/Confirm";
import RecordSpecsCard from "@/components/RecordSpecsCard";
import CopyCard from "@/components/record/CopyCard";
import Coachmark from "@/components/ui/Coachmark";
import EditionsSheet from "@/components/record/EditionsSheet";
import {
  CrateIcon,
  IconButton,
  RecordGround,
  RecordHero,
} from "@/components/record/RecordHero";
import RecordInPlace from "./RecordInPlace";
import RecordScreen, {
  RecordTopBar,
  useScrolledPast,
} from "@/components/record/RecordScreen";
import SaveSheet from "./SaveSheet";
import CoverPicker from "@/components/record/CoverPicker";
import RecordChoices from "@/components/record/RecordChoices";
import Tracklist from "./Tracklist";
import Card from "@/components/ui/Card";
import RecordThreads from "@/components/record/RecordThreads";
import { useBackToClose } from "@/hooks/useBackToClose";
import { useDevice } from "@/hooks/useDevice";
import { usePlaybackContext } from "@/lib/playback-context";
import ShareSheet from "@/components/ShareSheet";
import { publicUrl } from "@/lib/platform";
import { ACQUIRE } from "@/lib/acquire-motion";
import Acquired from "@/components/record/Acquired";
import { useToast } from "@/components/ui/Toast";
import { useRepository } from "@/hooks/useRepository";
import { coverFor } from "@/lib/cover";
import { alsoGoneFor } from "@/lib/shared-collection";
import { artistHref, cleanArtist } from "@/lib/artist";
import { warmArtist } from "@/lib/artist-cache";
import type { Vinyl } from "@/lib/types";
import type { Steps } from "@/lib/steps";
import { findCollection, findWishlist, isWished, type Collection } from "@/lib/collections";

/** lo que la ficha espera a que «ya lo tengo» conteste antes de cerrarse */
const SAVE_WAIT_MS = 2500;

/**
 * A record, on a phone.
 *
 * On a desktop this is the 3D sleeve opening in place, with metadata flanking
 * it. None of that survives a 390px screen, and cramming it in is how you get
 * the reflowed-website feeling. So the phone gets its own thing: a full-height
 * sheet you throw away downward, artwork at the top, actions where the thumb
 * is, and the community bridge — "quién más tiene este disco" — at the bottom
 * where it belongs, as an invitation rather than an interruption.
 *
 * Actions are ordered by how often they are wanted, not by importance:
 * escuchar, guardar en una lista, and only then the destructive end of the
 * menu. The two ways of removing something are deliberately worded apart —
 * "Quitar de esta lista" is reversible bookkeeping, "Borrar de mi colección"
 * is not — because a single "Eliminar" that means either one is how people
 * lose records.
 */
export default function RecordSheet({
  vinyl: given,
  onClose: closeGiven,
  inPlace = null,
  collections,
  activeListId,
  playing: rootPlaying,
  onTogglePlay: toggleRoot,
  onAddTo,
  onDelete,
  onRemoveFromList,
  coverOf,
  onCreateList,
  onChangeCover: changeRootCover,
  canEdit: rootEditable = true,
  pickOnOpen = false,
  onSwapEdition: swapRootEdition,
  back: rootBack = null,
  steps: rootSteps,
  page = false,
  save,
  extra,
  coach = true,
}: {
  /**
   * Es el único de la lista y está puesto en la pantalla, no abierto encima: lo
   * que ocupa la cabecera de esa pantalla. Sin esto, la ficha de siempre.
   */
  inPlace?: string | null;
  /** la ayudita de «…» es para tus discos en lo tuyo: en la lista de otra persona, no */
  coach?: boolean;
  /**
   * Lo que dice y hace «Guardar» cuando no es lo de siempre: en una lista de
   * deseos compartida, sin cuenta. `null`, sin botón: es de quien la mira.
   */
  save?: { label: string; onClick: () => void } | null;
  /** una línea más debajo de los botones, propia de donde se ha abierto */
  extra?: React.ReactNode;
  /** es la página de su enlace (/disco/…), no algo abierto encima de otra */
  page?: boolean;
  /** anterior y siguiente en la lista desde la que se abrió */
  steps?: Steps;
  /** se ha abierto desde otro disco: por dónde se vuelve */
  back?: { title: string; onBack: () => void } | null;
  /** quedarse con otra edición del mismo álbum (la que tienes en las manos) */
  onSwapEdition?: (old: Vinyl, next: Vinyl, cover?: string) => Promise<boolean>;
  vinyl: Vinyl | null;
  onClose: () => void;
  collections: Collection[];
  activeListId: string;
  playing: boolean;
  onTogglePlay: (v: Vinyl) => void;
  /** resuelve a si se ha guardado de verdad, cuando quien lo da lo sabe */
  onAddTo: (listId: string, v: Vinyl) => Promise<boolean> | void;
  onDelete: (v: Vinyl) => void;
  /**
   * False on somebody else's list.
   *
   * The two ways of removing a record act on YOUR shelf, and offering them
   * over a list you are only visiting is offering to do something to a place
   * you are not in. Everything else — listening, saving it into one of your
   * own lists — is exactly the same act wherever you found the record, which
   * is the point of this sheet being one sheet.
   */
  /** take it out of one particular rack — the save sheet needs this */
  onRemoveFromList?: (listId: string, v: Vinyl) => void;
  /** resolves a record id to a cover, so a rack can show what is inside it */
  coverOf?: (vinylId: string) => string | null;
  /** crear un rack desde la hoja de guardar, con este disco dentro */
  onCreateList?: (name: string, visibility?: ListVisibility) => Promise<string> | string;
  /** quedarse con otra portada: la que de verdad tiene en las manos */
  onChangeCover?: (v: Vinyl, cover: string) => void;
  canEdit?: boolean;
  /** llega desde el catálogo recién guardado: la hoja de racks se despliega */
  pickOnOpen?: boolean;
}) {
  const repo = useRepository();
  /**
   * El camino que se ha hecho tirando de hilos.
   *
   * Un disco lleva a otro y a otro sin cerrar la ficha, y «atrás» (la flecha o
   * el gesto) los deshace de uno en uno. Los de este camino no son
   * necesariamente tuyos: se escuchan, se guardan y se comparten, pero lo de
   * corregir o borrar se queda en el disco que se abrió.
   */
  const [trail, setTrail] = useState<Vinyl[]>([]);
  /* puesto en la pantalla, al conseguirlo sale de la lista en el acto: se
     guarda aquí lo que dura la celebración */
  const [kept, setKept] = useState<{ vinyl: Vinyl; top: string } | null>(null);
  const root = given ?? kept?.vinyl ?? null;
  const top = given ? inPlace : (kept?.top ?? null);
  /** el que está puesto no se cierra: de ahí solo se deshace el camino */
  const onClose = top ? () => setTrail([]) : closeGiven;
  const rootId = root?.id;
  useEffect(() => setTrail([]), [rootId]);
  const walked = trail.at(-1) ?? null;
  const vinyl = root && (walked ?? root);
  const openNext = (v: Vinyl) => {
    setTrail((t) => [...t, v]);
    // llega sin canciones: se piden al abrirlo
    repo
      .recordBySlug(v.id)
      .then((full) => {
        if (full) setTrail((t) => t.map((x) => (x.id === v.id ? { ...full, cover: x.cover } : x)));
      })
      .catch(() => {});
  };
  const before = trail.at(-2) ?? root;
  /** los que se abren desde él sí van encima, como siempre */
  const placed = walked ? null : top;
  const back =
    walked && before
      ? { title: before.title, onBack: () => setTrail((t) => t.slice(0, -1)) }
      : rootBack;
  useBackToClose(Boolean(root && back), () => back?.onBack());

  const audio = usePlaybackContext();
  const playing = walked ? audio.playing && audio.nowPlaying?.id === walked.id : rootPlaying;
  const onTogglePlay = walked ? audio.toggle : toggleRoot;
  // tirando de un hilo se sale de la lista: ahí manda «volver»
  const steps = back ? undefined : rootSteps;
  const canEdit = rootEditable && !walked;
  const onChangeCover = walked ? undefined : changeRootCover;
  const onSwapEdition = walked ? undefined : swapRootEdition;
  const { isPhone } = useDevice();
  const [specs, setSpecs] = useState<boolean | null>(null);

  /* El golpe de «guardado» solo cuando se guarda aquí delante, no al abrir un
     disco que ya estaba: se compara con cómo estaba este mismo disco antes. */
  // en el rack de otra persona que editas no es «guardado»: ese disco no es tuyo
  const savedNow = Boolean(vinyl && collections.some((c) => !c.sharedBy && c.vinylIds.includes(vinyl.id)));
  const settled = useRef<{ id: string | null; saved: boolean }>({ id: null, saved: false });
  const [settle, setSettle] = useState(0);
  useEffect(() => {
    const id = vinyl?.id ?? null;
    const was = settled.current;
    settled.current = { id, saved: savedNow };
    if (was.id === id && !was.saved && savedNow) setSettle((n) => n + 1);
  }, [vinyl?.id, savedNow]);
  const [picking, setPicking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickingCover, setPickingCover] = useState(false);
  const [editions, setEditions] = useState(false);
  const [toWishlist, setToWishlist] = useState(false);
  const { sentinel, scrolled } = useScrolledPast(Boolean(vinyl));
  /** the picker is doing double duty: "guardar en" and "lo tengo, ¿en qué rack?" */
  const [acquiring, setAcquiring] = useState(false);
  /**
   * «Ya lo tengo», celebrado sobre la portada.
   *
   * Se guarda en el acto. En el teléfono, si se venía de la lista de deseos, el
   * disco ya no está en ella: la ficha se cierra cuando se ha guardado y el
   * check se ha visto. En las demás pantallas el disco sigue ahí, y se queda.
   */
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const stillWished = useRef(false);
  stillWished.current = vinyl ? isWished(collections, vinyl.id) : false;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const party = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stopParty = () => {
    party.current.forEach(clearTimeout);
    party.current = [];
    setCelebrating(null);
    setKept(null);
  };
  // otro disco delante, o ninguno: la celebración era del de antes
  useEffect(() => () => stopParty(), [vinyl?.id]);
  const acquire = async (listId: string, v: Vinyl, wait = 0) => {
    if (party.current.length) return;
    const leaves = isPhone && !page && findWishlist(collections)?.id === activeListId;
    const later = (ms: number, then: () => void) => party.current.push(setTimeout(then, wait + ms));
    if (leaves && placed) setKept({ vinyl: v, top: placed });
    // la vibración la da quien guarda, cuando se ha guardado (useLibrary)
    later(0, () => setCelebrating(v.id));
    const mineNow = party.current;
    const seen = new Promise<void>((done) => later(leaves ? ACQUIRE.go : ACQUIRE.ms, done));
    // con mala conexión no se espera sin fin: si luego falla, el disco vuelve a
    // sus deseos y el aviso lo dice, como en la lista
    const enough = new Promise<void>((done) => later(SAVE_WAIT_MS, done));
    const saved = (await Promise.race([onAddTo(listId, v), enough])) !== false;
    // entretanto se ha pasado a otro disco, o se ha cerrado
    if (party.current !== mineNow) return;
    // no se ha guardado: ni check ni cierre, y quien guarda ya ha dicho por qué
    if (!saved) return stopParty();
    await seen;
    if (party.current !== mineNow) return;
    // con «Deshacer» a tiempo vuelve a ser un deseo, y la ficha es la suya
    if (leaves && !stillWished.current) {
      closeRef.current();
      setKept(null);
    } else stopParty();
  };
  /* Sin sesión no hay racks propios: lo «tuyo» es la estantería de ejemplo,
     que no es de nadie. Guardar lleva a entrar, y la hoja nunca dice que el
     disco esté guardado ni se abre sola para colocarlo. */
  const visitor = useIsVisitor();
  const gate = useEntryGate();

  /* Un disco que acaba de entrar en casa se abre con la hoja de racks puesta:
     colocarlo es lo siguiente que se hace, y es la continuación del gesto que
     lo guardó, no una acción nueva. */
  const openId = vinyl?.id;
  useEffect(() => {
    if (openId && openId === rootId && pickOnOpen && !visitor) setPicking(true);
  }, [openId, rootId, pickOnOpen, visitor]);

  /* Mientras se mira un disco, su artista se va pidiendo por detrás: el enlace
     está ahí y hay bastantes posibilidades de que se pulse. Si se pulsa, no
     queda nada que esperar; si no, ha costado una consulta ya cacheada. */
  useEffect(() => {
    if (vinyl?.artist) warmArtist(cleanArtist(vinyl.artist), vinyl.discogsId ?? null);
  }, [vinyl?.artist, vinyl?.discogsId]);

  if (!vinyl) return null;

  // en su página no hay nada que cerrar al irse a otra
  const onLeave = page || placed ? undefined : onClose;

  const wished = isWished(collections, vinyl.id);
  /**
   * What the save control says, which is not simply a count.
   *
   * Every record you own is in Mi Colección, so counting containers would
   * print "En 1 rack" on everything and mean nothing. The two predefined
   * lists are states rather than racks — owned, or still wanted — and they
   * only get named when they are the whole answer. The moment a record is in
   * a rack somebody made, that is what the button is about, and the count is
   * of those alone.
   */
  const savedLabel = (() => {
    if (visitor) return null;
    const holding = collections.filter((c) => c.vinylIds.includes(vinyl.id));
    const racks = holding.filter((c) => (c.kind ?? "custom") === "custom");
    if (racks.length > 0) return `En ${racks.length} ${racks.length === 1 ? "rack" : "racks"}`;
    if (holding.some((c) => c.kind === "wishlist")) return "En deseos";
    if (holding.some((c) => c.kind === "collection")) return "En colección";
    return null;
  })();

  const mine = findCollection(collections);
  const wishlist = findWishlist(collections);

  /**
   * A deseos, con la cuenta delante y el camino de vuelta detrás.
   *
   * Pasar a deseos saca el disco de tu colección y de todos sus racks (la
   * regla de 0021: o lo tienes o lo quieres). Desde «Guardar en» se hacía sin
   * avisar. Ahora se confirma diciendo cuántos racks pierde; «Deshacer» va en
   * el aviso, como en todo lo demás (useLibrary).
   */
  const ownedIn = vinyl
    ? collections.filter(
        (c) => c.kind !== "wishlist" && !c.sharedBy && c.vinylIds.includes(vinyl.id),
      )
    : [];
  const racksHolding = ownedIn.filter((c) => (c.kind ?? "custom") === "custom").length;
  /**
   * Sides and containers used to be worked out here. Both moved: the tracklist
   * knows about discs and sides now (it has to, to page between them), and
   * where a record is kept is answered by the save control and its sheet.
   */

  const threads = (details?: React.ReactNode) => (
    <RecordThreads source={vinyl} onOpen={openNext} onNavigate={onLeave} details={details} />
  );
  /** las canciones, la edición y tu ejemplar */
  const sheet = (
    <>
      {/* One disc at a time, its sides under it, and the titles playable —
          see Tracklist. */}
      <Tracklist vinyl={vinyl} />
      <RecordSpecsCard
        discogsId={vinyl.discogsId}
        // en escritorio tiene su pestaña: quien la abre ya la ha pedido
        open={specs ?? !isPhone}
        onOpenChange={setSpecs}
      />
      {/* lo tuyo, debajo de lo del catálogo: la edición es de todos, tu
          ejemplar es solo tuyo (y privado) */}
      {savedNow && !wished && canEdit && !visitor && (
        <CopyCard
          releaseSlug={vinyl.id}
          onChangeEdition={onSwapEdition && vinyl.discogsId ? () => setEditions(true) : undefined}
        />
      )}
    </>
  );

  // sin nada que editar ni portada que guardar, el menú saldría vacío
  const hasMenu = Boolean(canEdit || onChangeCover);
  const label = `${vinyl.title}, de ${vinyl.artist}`;

  /** puesta en la pantalla, o encima de ella */
  const surface = (ficha: React.ReactNode) =>
    placed ? (
      <RecordInPlace label={label} recordId={vinyl.id} top={placed}>
        {ficha}
      </RecordInPlace>
    ) : (
      <RecordScreen
        open
        onClose={onClose}
        recordId={vinyl.id}
        address={`/disco/${encodeURIComponent(vinyl.id)}`}
        page={page}
        steps={steps}
        label={label}
      >
        {ficha}
      </RecordScreen>
    );

  return (
    <>
      {/**
       * A screen on a phone, a dialog on a desktop.
       *
       * It was a sheet you could throw away, with a scrolling body inside it.
       * That pairing is where iOS gets confused: the drag and the scroll are
       * the same gesture until one of them wins, and when the wrong one does —
       * or when neither does — the page stops answering entirely. Which is
       * exactly the freeze this had, several lists and several records in.
       *
       * A record is not a peek at something behind, it is the thing you went
       * to look at. Full screen says that, and it costs nothing: the way back
       * is a button in the corner rather than a gesture that competes with
       * reading a tracklist.
       */}
      {surface(<>
        {!placed && <RecordTopBar
          onClose={onClose}
          back={back}
          steps={steps}
          cover={coverFor(vinyl)}
          title={vinyl.title}
          artist={cleanArtist(vinyl.artist)}
          scrolled={scrolled}
          onMenu={hasMenu ? () => setMenuOpen(true) : undefined}
          trailing={
            <button
              onClick={() => onTogglePlay(vinyl)}
              disabled={!audio.canPlay(vinyl)}
              aria-label={playing ? "Pausar" : `Escuchar ${vinyl.title}`}
              className="hit flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-paper/25 text-paper transition hover:border-paper/60 disabled:opacity-30"
            >
              {playing ? (
                <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden>
                  <rect x="3" y="2" width="3" height="10" fill="currentColor" />
                  <rect x="8" y="2" width="3" height="10" fill="currentColor" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden className="translate-x-[1px]">
                  <path d="M3 2 L12 7 L3 12 Z" fill="currentColor" />
                </svg>
              )}
            </button>
          }
        />}

        <div className={`relative pb-10 ${placed ? "" : "-mt-16"}`}>
          {/* The sleeve behind the sleeve. It costs nothing — the image is
              already downloaded — and it is what stops a black page with a
              square in the middle from looking like a file browser. */}
          <RecordGround cover={coverFor(vinyl)} />

          {/* The wash starts at the very top of the screen — the column it
              lives in is pulled up under the header — so the content puts the
              header's height back, or the sleeve would begin under the back
              button. */}
          <div
            className="relative mx-auto w-full max-w-[440px] px-5 pt-16"
            style={placed ? { paddingTop: `calc(var(--safe-top) + ${placed})` } : undefined}
          >
            <RecordHero
              discogsId={vinyl.discogsId}
              cover={coverFor(vinyl)}
              title={vinyl.title}
              artist={cleanArtist(vinyl.artist)}
              artistHref={artistHref(vinyl.artist)}
              facts={[
                  { label: "Año", value: vinyl.year },
                  { label: "Género", value: genreLabel(vinyl.genre) },
                  { label: "Sello", value: vinyl.label },
                  { label: "País", value: countryLabel(vinyl.country) },
                ]}
              onNavigate={onLeave}
              heading={page && !walked ? "h1" : "h2"}
              sentinel={sentinel}
              over={celebrating === vinyl.id ? <Acquired moves /> : undefined}
            />

            {/**
             * Play, as a play button.
             *
             * It was a wide capsule with the word "Escuchar" in it, which is
             * the shape a form's submit button has. Nothing else in music
             * labels this control: a filled circle with a triangle in it is
             * understood by everyone who has ever used a phone, it reads at a
             * glance instead of being read, and it stops the row from looking
             * like a toolbar of three equal things.
             *
             * Bigger than the two beside it on purpose. It stays the only
             * filled control on the screen — one thing here is the obvious
             * thing to do, and it should look like it — and the size is what
             * carries the hierarchy now that the word is gone.
             *
             * The label survives for anyone not looking at it, and it says
             * what will happen rather than what the button is.
             */}
            <div className={`mt-6 flex items-center ${placed ? "gap-3 max-[374px]:gap-2" : "gap-3"} ${save === null ? "justify-center" : ""}`}>
              <button
                onClick={() => onTogglePlay(vinyl)}
                disabled={!audio.canPlay(vinyl)}
                aria-label={
                  playing
                    ? "Pausar"
                    : audio.canPlay(vinyl)
                      ? `Escuchar ${vinyl.title}`
                      : "Este disco no tiene fragmento"
                }
                /* The same 44px as the controls beside it. It was 56 to carry
                   the hierarchy on its own; the save control next to it now
                   says what it is in words, so the row has a shape without
                   needing one button to shout. Filled is still what marks it
                   as the thing to press. */
                className="pressable flex h-tap w-tap shrink-0 items-center justify-center rounded-full bg-paper text-ink disabled:opacity-30"
              >
                {playing ? (
                  <svg width="15" height="15" viewBox="0 0 14 14" aria-hidden>
                    <rect x="3" y="2" width="3" height="10" rx="0.6" fill="currentColor" />
                    <rect x="8" y="2" width="3" height="10" rx="0.6" fill="currentColor" />
                  </svg>
                ) : (
                  /* nudged right by a hair: a triangle centred on its bounding
                     box looks off-centre inside a circle, which is why every
                     play button ever drawn is offset */
                  <svg width="16" height="16" viewBox="0 0 14 14" aria-hidden className="translate-x-[1px]">
                    <path d="M3 1.8 L12 7 L3 12.2 Z" fill="currentColor" />
                  </svg>
                )}
              </button>

              {/**
               * The save control says what it knows.
               *
               * It was a bookmark glyph and nothing else, which asks you to
               * press it to find out whether you have already pressed it. The
               * answer was one tap away and there was no reason not to print
               * it: a record is either somewhere or it is not, and if it is,
               * how many places is the next thing anybody wants.
               *
               * It takes the width left over, so the row reads as one action
               * with two shortcuts beside it rather than as four equal icons.
               */}
              {save !== null && (
              <button
                onClick={save ? save.onClick : () => (gate() ? undefined : setPicking(true))}
                aria-label={
                  save
                    ? save.label
                    : visitor
                    ? "Entra para guardarlo"
                    : savedLabel
                      ? `Guardado: ${savedLabel}. Cambiar.`
                      : "Guardar en un rack"
                }
                className={`pressable flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sub font-medium transition-colors ${save ? "max-[359px]:px-2" : placed ? "max-[374px]:px-1" : ""} ${
                  savedLabel
                    ? "bg-fill text-paper hover:bg-fill-strong"
                    : "border border-line-strong text-content hover:border-line-focus"
                }`}
              >
                {/* Una caja, no un marcador: es el objeto que dibuja el
                    resto de la aplicación para decir «guardado». */}
                {/* la llave cambia al guardarse aquí: el icono vuelve a
                    montarse y da su golpe (globals.css, saved-settle) */}
                <span key={settle} className={`flex ${save ? "max-[359px]:hidden" : placed ? "max-[374px]:hidden" : ""} ${settle > 0 ? "animate-saved" : ""}`}>
                  <CrateIcon />
                </span>
                <span className="truncate">
                  {save ? save.label : visitor ? "Entra para guardarlo" : (savedLabel ?? "Guardar")}
                </span>
              </button>
              )}

              <IconButton label="Compartir" onClick={() => setSharing(true)}>
                <path
                  d="M8 10.5V2.6 M5 5.4 L8 2.4 L11 5.4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M3.2 9.4v3.2a1 1 0 0 0 1 1h7.6a1 1 0 0 0 1-1V9.4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </IconButton>

              {/* sin barra propia, lo que se le hace a la ficha va con lo demás */}
              {placed && hasMenu && (
                <IconButton label="Más opciones" onClick={() => setMenuOpen(true)}>
                  <circle cx="3.4" cy="8" r="1.25" fill="currentColor" />
                  <circle cx="8" cy="8" r="1.25" fill="currentColor" />
                  <circle cx="12.6" cy="8" r="1.25" fill="currentColor" />
                </IconButton>
              )}
            </div>

            {extra && <div className="mt-3 flex justify-center">{extra}</div>}

            {/* --------------------------------------------------- lo tengo */}
            {/**
             * The wishlist's one-way door.
             *
             * A wanted record has exactly one interesting thing that can
             * happen to it, and it is not "guardar en una lista" three taps
             * deep behind a bookmark icon — it is *you bought it*. So while a
             * record is wished, that gets a control of its own, full width,
             * under the row.
             *
             * Nothing here is a new concept in the data: owned and wished are
             * already mutually exclusive, and saving a record into any list
             * takes it out of the wishlist — `Mi Colección` is simply
             * everything you have that you are not still waiting for. This
             * button is that rule, said out loud.
             */}
            {/* mientras se celebra no se quita: la página no salta bajo el dedo */}
            {(wished || celebrating) && canEdit && !visitor && (
              <div inert={Boolean(celebrating)} className="mt-2.5 flex items-center gap-2.5">
                <button
                  onClick={() => mine && void acquire(mine.id, vinyl)}
                  className="pressable flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-line-strong text-body font-medium text-content"
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                    <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Ya lo tengo
                </button>
                {/* the same act, aimed somewhere else — a rack you keep for
                    this, rather than the collection at large */}
                <button
                  onClick={() => {
                    setAcquiring(true);
                    setPicking(true);
                  }}
                  aria-label="Lo tengo, guardar en un rack"
                  className="pressable flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line-strong text-content-muted"
                >
                  <svg width="10" height="10" viewBox="0 0 8 8" fill="none" aria-hidden>
                    <path d="M1 2.5 L4 5.5 L7 2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            )}

            <div className="mt-7 space-y-2.5">
              {/* "Ya está en" used to sit here as a card of pills. The save
                  control says it now — "En 2 racks" — and the sheet behind it
                  shows which, so the card was the same answer given twice, the
                  second time without a way to act on it. */}
              {/**
               * The reason this app exists, on the screen where it happens.
               *
               * A record page that only describes the object is a catalogue
               * entry. What makes this Rackr is the answer to the two things
               * somebody wants right after "what is this": who that I follow
               * has it, and which racks it lives in.
               *
               * Faces rather than rows for the friends: a name in a list is a
               * string, and a photograph of somebody you follow is a person.
               * That difference is the whole feature.
               */}
              {isPhone ? (
                <>
                  <Card>{threads()}</Card>
                  {sheet}
                </>
              ) : (
                threads(<div className="space-y-2.5">{sheet}</div>)
              )}
            </div>
          </div>
        </div>

      </>)}

      {/**
       * The secondary verbs, and only the ones that are not already on screen.
       *
       * It had "Guardar en un rack" and "Compartir" in it, which are the two
       * controls sitting three centimetres above it — a menu whose first job
       * is to repeat the toolbar is a menu nobody trusts to hold anything
       * else. And it opened with the record's name, which you have just been
       * looking at, on a screen that is entirely about that record.
       *
       * What is left is the two things that change where a record lives, with
       * room around them: at this size a menu row is a target for a thumb, not
       * a line of a list.
       */}
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} size="auto" width={380}>
        <div className="py-3">
          {/* Qué portada y qué edición es la tuya, antes que nada: es lo único de
              este menú que arregla algo que está mal delante de quien lo abre.
              Solo si quien abre la hoja sabe guardarlo. */}
          <RecordChoices
            vinyl={vinyl}
            onCover={
              onChangeCover &&
              (() => {
                setMenuOpen(false);
                setPickingCover(true);
              })
            }
            onEdition={
              onSwapEdition && savedNow && canEdit && !visitor
                ? () => {
                    setMenuOpen(false);
                    setEditions(true);
                  }
                : undefined
            }
          />
          {canEdit && <div className="my-2 h-px bg-line" />}
          {canEdit && !wished && (
            <SheetRow
              icon={
                <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden>
                  <path
                    d="M9 15.2S2.4 11.3 2.4 6.9a3.4 3.4 0 0 1 6.6-1.2 3.4 3.4 0 0 1 6.6 1.2c0 4.4-6.6 8.3-6.6 8.3Z"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinejoin="round"
                  />
                </svg>
              }
              label="Mover a deseos"
              onClick={() => {
                setMenuOpen(false);
                setToWishlist(true);
              }}
            />
          )}
          {canEdit && <div className="my-2 h-px bg-line" />}
          {canEdit && (
          <SheetRow
            icon={
              <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden>
                <path
                  d="M3.6 5.2h10.8M7.2 5.2V3.6h3.6v1.6M5 5.2l.7 9.2h6.6l.7-9.2"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            }
            label={wished ? "Quitar de deseos" : "Eliminar de mi colección"}
            danger
            onClick={() => {
              setMenuOpen(false);
              setDeleting(true);
            }}
          />
          )}
        </div>
      </Sheet>

      {/* la primera vez que se abre un disco tuyo: qué hay detrás del «…» */}
      <Coachmark
        id="record-menu"
        text="Aquí eliges tu portada y tu edición, lo mueves a deseos o lo borras."
        enabled={Boolean(coach && canEdit && !wished && !celebrating && onChangeCover && !menuOpen)}
      />

      {onSwapEdition && (
        <EditionsSheet
          open={editions}
          onClose={() => setEditions(false)}
          vinyl={vinyl}
          onChoose={(next, cover) => onSwapEdition(vinyl, next, cover)}
        />
      )}

      <CoverPicker
        open={pickingCover}
        onClose={() => setPickingCover(false)}
        vinyl={vinyl}
        onChoose={(url) => onChangeCover?.(vinyl, url)}
      />

      {/**
       * Moving to the wishlist is not a small edit, so it is confirmed.
       *
       * Owned and wanted are exclusive in this app: saving a record into the
       * wishlist takes it out of the collection *and* out of every rack you
       * had put it in. That is the correct behaviour and it is invisible from
       * the outside — somebody who has spent an evening sorting a record into
       * three racks would lose all three to one press. The same double step as
       * deleting, for the same reason: the consequence is not in the label.
       */}
      <Confirm
        open={toWishlist}
        onClose={() => setToWishlist(false)}
        title="Pasará a tus deseos"
        body={`Se quitará de tu colección${
          racksHolding > 0
            ? ` y de ${racksHolding} ${racksHolding === 1 ? "rack" : "racks"}`
            : ""
        }. Un disco o lo tienes o lo quieres: no puede estar en los dos sitios.${alsoGoneFor(mine?.sharedWith)}`}
        confirmLabel="Mover a deseos"
        danger={false}
        onConfirm={() => {
          setToWishlist(false);
          if (wishlist) void onAddTo(wishlist.id, vinyl);
        }}
      />

      {/* Sharing: its own sheet on top, so the record is still there behind
          it when the share is cancelled — which it often is. */}
      <ShareSheet
        open={sharing}
        onClose={() => setSharing(false)}
        image={`/api/share/record?slug=${encodeURIComponent(vinyl.id)}`}
        /* the record's own page: opens without an account, and in the
           installed app once there is one (docs/app-nativa.md) */
        link={publicUrl(`/disco/${vinyl.id}`)}
        title={`${vinyl.title} — ${vinyl.artist}`}
        filename={`${vinyl.id}.png`}
        thing={{
          subject: { releaseId: vinyl.id },
          title: vinyl.title,
          subtitle: cleanArtist(vinyl.artist),
          cover: coverFor(vinyl),
          record: vinyl,
        }}
      />

      {/**
       * Where it lives, and everywhere it could — see SaveSheet.
       *
       * This used to be a menu of rack names with a tick beside the ones that
       * already held the record, and pressing one of those did nothing you
       * could see. It answered "which rack shall I add this to" and left the
       * two questions somebody actually opens it with — where is this, and
       * take it out of there — unanswerable.
       */}
      <SaveSheet
        onCreateList={onCreateList}
        open={picking}
        onClose={() => {
          setPicking(false);
          setAcquiring(false);
        }}
        vinyl={vinyl}
        collections={acquiring ? collections.filter((c) => c.id !== wishlist?.id) : collections}
        coverOf={coverOf}
        onAdd={(listId) => {
          if (acquiring) {
            setPicking(false);
            setAcquiring(false);
            // en un rack de otra persona no pasa a ser tuyo: sigue en deseos
            if (collections.find((c) => c.id === listId)?.sharedBy) return void onAddTo(listId, vinyl);
            // cuando la hoja de racks se ha ido y la portada se ve
            return void acquire(listId, vinyl, 320);
          }
          // a deseos desde aquí también pasa por la confirmación, si lo tienes
          if (listId === wishlist?.id && ownedIn.length > 0) {
            setPicking(false);
            return setToWishlist(true);
          }
          // se queda abierta: un disco puede ir a varios racks, y «Listo» la cierra
          void onAddTo(listId, vinyl);
        }}
        onRemove={(listId) => onRemoveFromList?.(listId, vinyl)}
      />

      <Confirm
        open={deleting}
        onClose={() => setDeleting(false)}
        title={wished ? "Saldrá de tus deseos" : "Saldrá de tu colección"}
        body={wished ? undefined : `${vinyl.title} saldrá también de todos tus racks.${alsoGoneFor(mine?.sharedWith)}`}
        confirmLabel={wished ? "Quitar" : "Eliminar"}
        onConfirm={() => {
          onDelete(vinyl);
          onClose();
        }}
      />
    </>
  );
}
