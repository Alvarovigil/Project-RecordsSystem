"use client";

import { LISTENING } from "@/lib/listening";
import { openSearch } from "@/lib/search-door";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/ui/LayerLink";
import { AnimatePresence, motion } from "framer-motion";
import ShareSheet from "@/components/ShareSheet";
import ImportSheet from "@/components/import/ImportSheet";
import { useOnce } from "@/hooks/useOnce";
import { useSocial } from "@/hooks/useSocial";
import type { VinylShelfHandle } from "@/components/VinylShelf3D";
import { SITE_URL } from "@/lib/site";
import Sheet, { SheetRow } from "@/components/ui/Sheet";
import MarqueeText from "@/components/MarqueeText";
import ListEditSheet from "./ListEditSheet";
import EmptyState from "@/components/ui/EmptyState";
import Coachmark from "@/components/ui/Coachmark";
import CollectionDoors, { useGenreFilter } from "./CollectionDoors";
import RecordGrid, { RecordTile, SkeletonRecordGrid } from "@/components/record/RecordGrid";
import { useTileSound } from "@/hooks/useRecordTiles";
import { ShelfWait } from "@/components/mobile/BootScreen";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import { useCanScan } from "@/components/BarcodeScanner";
import Avatar, { Cover } from "@/components/ui/Avatar";
import dynamic from "next/dynamic";

/**
 * The 3D engine, downloaded only when a phone actually opens the shelf.
 *
 * It used to be desktop-only on purpose — a phone never paid for three.js at
 * all. Now it does, and that is a real cost paid for a real reason: the shelf
 * IS the product, and a flat imitation of it in CSS was a different, worse
 * thing wearing its name.
 */
const ShareWishes = dynamic(() => import("@/components/ShareWishes"), { ssr: false });
const VinylShelf3D = dynamic(() => import("@/components/VinylShelf3D"), {
  ssr: false,
  // the engine is the heaviest download in the app; while it travels, the
  // ground says something is coming instead of being a black screen
  loading: () => <ShelfWait />,
});
import RackRow, { NewRackRow } from "@/components/community/RackRow";
import { useAcquiring } from "@/hooks/useAcquiring";
import { RoundButton, ViewButton, viewWord } from "@/components/shelf/ViewSwitch";
import NewRackSheet from "./NewRackSheet";
import RackInfoSheet from "./RackInfoSheet";
import { namesOf } from "@/lib/shared-collection";
import RackMenu from "@/components/community/RackMenu";
import CollaboratorsSheet from "@/components/community/CollaboratorsSheet";
import Confirm from "@/components/ui/Confirm";
import Dots from "@/components/ui/Dots";
import { rackOfCollection, rackOfList } from "@/lib/rack";
import { coverFor } from "@/lib/cover";
import { useImagesReady } from "@/hooks/useImagesReady";
import { listTitleFor } from "@/lib/list-title";
import { shareOfRack } from "@/lib/share-rack";
import { findCollection, findWishlist, sortedVinylIds } from "@/lib/collections";
import LightLab, { DEFAULT_RIG, useLightLab } from "./LightLab";
import { useRepository } from "@/hooks/useRepository";
import { useWishLinkLeft } from "@/hooks/useWishLinkLeft";
import { askOwn, isRealId } from "@/lib/data";
import { useIsVisitor } from "@/hooks/useSession";
import type { Collection } from "@/lib/collections";
import type { ListVisibility, SavedList } from "@/lib/data/types";
import type { SortMode } from "@/lib/collections";
import type { Vinyl } from "@/lib/types";

/** el aviso de «sin 3D» ya se dio en este dispositivo */
const NO_3D_TOLD = "rackr:no-3d-told";

/** la misma clave que el escritorio: la vista que elegiste es la tuya en los dos */
const VIEW_KEY = "vinilos:view";

/**
 * La vista con la que se abre. La primera vez, el estante (es la entrada);
 * después, la última que eligió la persona. Solo se pinta en el cliente
 * (ShelfApp no monta esto hasta medir el dispositivo), pero se protege igual.
 */
function readView(): "shelf" | "grid" {
  if (typeof window === "undefined") return "shelf";
  try {
    return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "shelf";
  } catch {
    return "shelf";
  }
}

/**
 * The crate, on a phone.
 *
 * The 3D shelf is this product's signature and it is also a WebGL canvas that
 * a mid-range phone renders at a cost you can feel in the battery. So the phone
 * does not get a smaller version of it — it gets the same *idea* built out of
 * things a phone is good at: sleeves stacked front-to-back, tilted in
 * perspective, that you flick through with a thumb. CSS transforms and scroll
 * snapping, no canvas, no frame budget.
 *
 * The reference this is drawn from (MD Vinyl) gets two things right that are
 * worth stealing outright:
 *
 * - **The chrome floats over the artwork instead of framing it.** A phone
 *   screen is mostly cover art; a header bar with a background steals a fifth
 *   of it to say something you already know.
 * - **Álbumes / Listas is a segmented control, not navigation.** Both are your
 *   collection seen two ways. A tab bar would say "somewhere else", which is
 *   wrong, and it would compete with the real tab bar at the bottom.
 *
 * What we do differently: the title of the current list is a button, because
 * on a phone there is no room for a lists panel *and* a shelf, and the thing
 * you switch most often should be the thing you tap most easily.
 */
export default function MobileShelf({
  vinilos,
  allVinilos,
  mine,
  editAsk,
  onEditAsked,
  onDeleteRecord,
  onAddRecord,
  collections,
  activeListId,
  activeName,
  savedLists,
  isPlaying,
  onOpen,
  onActivate,
  onSearch,
  onPlay,
  onCreateList,
  onRenameList,
  onDeleteList,
  onSetSort,
  onSetVisibility,
  visibilityOf,
  myId,
  onRemoveFromList,
  onUnsaveList,
  onOpenSaved,
  onRemoveRecordFromList,
  onAddRecordToList,
  onAcquire,
  onSonando,
  shelfRef,
  onLone,
  onDrawn,
  paused = false,
  loading = false,
  readOnly = false,
}: {
  vinilos: Vinyl[];
  /** every record you own, so a list can show what is in it */
  allVinilos: Vinyl[];
  /** los tuyos: de lo que se puede llenar un rack */
  mine: Vinyl[];
  /** se ha pedido editar este rack desde otra pantalla */
  editAsk: string | null;
  onEditAsked: () => void;
  /** fuera de tu colección del todo */
  onDeleteRecord: (vinylId: string) => void;
  /** a un rack, con su aviso y su «Deshacer» */
  onAddRecord: (listId: string, v: Vinyl) => void;
  collections: Collection[];
  activeListId: string;
  activeName: string;
  savedLists: SavedList[];
  isPlaying: boolean;
  onOpen: (v: Vinyl) => void;
  onActivate: (listId: string) => void;
  /** open the search sheet; `true` goes straight to the camera */
  onSearch: (scan?: boolean) => void;
  onPlay: (v: Vinyl) => void;
  onCreateList: (name: string, visibility?: ListVisibility, description?: string) => Promise<string>;
  /** los tres dicen si se ha guardado: la hoja solo confirma lo que es verdad */
  onRenameList: (id: string, name: string) => Promise<boolean>;
  onDeleteList: (id: string) => Promise<boolean>;
  onSetSort: (id: string, sortBy: SortMode) => void;
  onSetVisibility: (id: string, v: ListVisibility) => Promise<boolean>;
  visibilityOf: (id: string) => ListVisibility;
  myId: string;
  onRemoveFromList: (v: Vinyl) => void;
  /** stop keeping somebody else's list */
  onUnsaveList: (listId: string) => void;
  /** open a kept list on this shelf, the way one of yours opens */
  onOpenSaved: (list: SavedList) => void;
  /** take a record out of a list from the list's own editor */
  onRemoveRecordFromList: (listId: string, vinylId: string) => void;
  /** meter un disco en un rack: lo usa la pantalla de crear uno */
  onAddRecordToList: (listId: string, v: Vinyl) => Promise<unknown> | void;
  /** "ya lo tengo", from the wishlist grid — absent means don't offer it */
  onAcquire?: (v: Vinyl) => Promise<boolean>;
  /** abrir «Sonando», con el disco que la estantería tiene delante si se sabe */
  onSonando: (front: Vinyl | null) => void;
  /** para dejar la estantería en un disco desde fuera */
  shelfRef?: { current: VinylShelfHandle | null };
  /** el único deseo, con la estantería puesta: su ficha va en la pantalla */
  onLone?: (vinylId: string | null) => void;
  /** ya hay algo pintado: la espera del arranque puede irse */
  onDrawn?: () => void;
  /** hay algo que la tapa entera, quizá horas: el estante en 3D no se dibuja */
  paused?: boolean;
  /** the library has not answered yet: draw the shape of it, not a void */
  loading?: boolean;
  /** the shelf is showing somebody else's list, so it cannot be edited */
  readOnly?: boolean;
}) {
  /** the wishlist is the only list where "ya lo tengo" means anything */
  const isWishlist = !readOnly && findWishlist(collections)?.id === activeListId;

  /**
   * The two ways of looking at the same records — the phone's version of the
   * desktop switch, and the same pair: the shelf, or all of it at once.
   *
   * It used to switch between albums and lists, which put a navigation control
   * where a view control belongs: your lists are a place you go, and they are
   * already one tap away under the button that names the list you are in.
   * Two different jobs wearing the same clothes is how people end up pressing
   * the wrong one.
   */
  const [view, setView] = useState<"shelf" | "grid">(readView);
  /** el cambio a mano se recuerda; la caída a cuadrícula por falta de 3D, no */
  const chooseView = (next: "shelf" | "grid") => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // sin almacenamiento: la vista vale para esta visita
    }
  };
  const [switching, setSwitching] = useState(false);
  // la estantería avisa sola, cuando pinta; lo demás está en cuanto se monta
  const plain = !loading && (view === "grid" || vinilos.length === 0);
  useEffect(() => {
    if (plain) onDrawn?.();
  }, [plain, onDrawn]);
  const lone = isWishlist && view === "shelf" && !loading && !paused && vinilos.length === 1 ? vinilos[0].id : null;
  useEffect(() => {
    onLone?.(lone);
    // solo cuando cambia
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lone]);

  /**
   * Where the shelf goes when this phone cannot draw it.
   *
   * No WebGL, or a context the system took back: the records are still here,
   * so they are shown the other way there already is — and the person is
   * told why the room changed, in a sentence about them rather than about
   * graphics.
   */
  const toast = useToast();
  /** este teléfono no puede pintar el estante: «Ver el estante» no llevaría a nada */
  const [no3d, setNo3d] = useState(false);
  const toGrid = useCallback(() => {
    setView("grid");
    setNo3d(true);
    // una vez por dispositivo: el aviso explica un cambio, no se repite en cada arranque
    let told = false;
    try {
      told = localStorage.getItem(NO_3D_TOLD) === "1";
      if (!told) localStorage.setItem(NO_3D_TOLD, "1");
    } catch {
      // sin almacenamiento: mejor avisar de más que no avisar
    }
    if (!told) toast.show("La estantería en 3D no ha cargado. Te la enseñamos en cuadrícula.", { tone: "error" });
  }, [toast]);
  /**
   * Qué cabe en la cabecera, medido.
   *
   * A 360 con la letra al 130 % no caben a la vez la palabra del botón de
   * vista y el nombre del rack. Se decide con números, no a ojo:
   *   0 — todo: la palabra dentro del botón y el nombre en una línea;
   *   1 — el botón de vista se queda en icono (la palabra sigue en su
   *       etiqueta) y el nombre entero en una línea;
   *   2 — el nombre en dos líneas, quieto;
   *   3 — ni así (un nombre muy largo): una línea que se desplaza, como
   *       antes, y el botón conserva su palabra porque quitarla no arregla nada.
   * El ancho de cada cosa sale de la letra con la que de verdad se pinta
   * (dos sondas invisibles) y de los tokens de la cabecera.
   */
  const viewCaption = viewWord(view);
  const headerRowRef = useRef<HTMLDivElement>(null);
  const nameProbeRef = useRef<HTMLSpanElement>(null);
  const capProbeRef = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<0 | 1 | 2 | 3>(0);
  useEffect(() => {
    const row = headerRowRef.current;
    const np = nameProbeRef.current;
    const cp = capProbeRef.current;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!row || !np || !cp || !ctx) return;
    const num = (v: string) => parseFloat(v) || 0;
    const fontOf = (el: Element) => {
      const c = getComputedStyle(el);
      return `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
    };
    const measure = () => {
      const root = getComputedStyle(document.documentElement);
      const tap = num(root.getPropertyValue("--tap-lg")) || 48;
      const pad = num(root.getPropertyValue("--chrome-pad")) || 12;
      const tight = num(root.getPropertyValue("--chrome-pad-tight")) || 8;
      const gap = num(getComputedStyle(row).columnGap);
      // la cápsula del nombre: su relleno, el hueco y la flecha (11)
      const base = row.clientWidth - 3 * gap - 2 * tap - 6 - 11;
      const room = base - 2 * pad;
      // en dos líneas la cápsula aprieta su relleno; 1px de margen para que
      // un redondeo no parta una palabra por la mitad
      const roomTwo = base - 2 * tight - 1;
      ctx.font = fontOf(cp);
      // el botón con palabra: la palabra y 8px a cada lado (px-2)
      const capW = Math.max(tap, Math.ceil(ctx.measureText(viewCaption).width) + 16);
      ctx.font = fontOf(np);
      const w = (t: string) => ctx.measureText(t).width;
      const one = w(activeName);
      const twoLines = (max: number) => {
        let lines = 1;
        let line = 0;
        for (const word of activeName.split(/\s+/)) {
          const ww = w(word);
          if (ww > max) return false;
          const next = line === 0 ? ww : line + w(" ") + ww;
          if (next <= max) line = next;
          else {
            lines += 1;
            line = ww;
          }
        }
        return lines <= 2;
      };
      setFit(
        one <= room - capW ? 0 : one <= room - tap ? 1 : twoLines(roomTwo - tap) ? 2 : 3,
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    let alive = true;
    void document.fonts?.ready.then(() => alive && measure());
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [activeName, viewCaption]);
  const canScan = useCanScan();
  const { features } = useSocial();
  const isCollection = !readOnly && findCollection(collections)?.id === activeListId;
  /**
   * Same order as the desktop panel: the two you always have, a rule, then the
   * ones you made. Furniture first, so it is found without reading.
   */
  const primary = collections.filter((c) => (c.kind ?? "custom") !== "custom");
  const custom = collections.filter((c) => (c.kind ?? "custom") === "custom");
  const ordered = [
    ...primary.sort((a) => (a.kind === "collection" ? -1 : 1)),
    ...custom,
  ];

  /** lo que se enseña: el que se acaba de conseguir aguanta lo que dura su celebración */
  const out = useAcquiring(vinilos, activeListId, async (v) => (onAcquire ? onAcquire(v) : false));
  /** la hoja de compartir los deseos */
  const [givingWishes, setGivingWishes] = useState(false);
  const canGiveWishes = Boolean(features?.wishSharing);
  const wishCount = findWishlist(collections)?.vinylIds.length ?? 0;
  /** se ha conseguido desde aquí: no hay ficha que esperar a que se cierre */
  const celebrated = useRef(false);

  /** se ha vaciado delante de ti, o ya estaba así al llegar */
  const [emptied, setEmptied] = useState<string | null>(null);
  const filled = useRef<string | null>(null);
  useEffect(() => {
    if (vinilos.length > 0) {
      filled.current = activeListId;
      celebrated.current = false;
      setEmptied(null);
    } else if (filled.current === activeListId) setEmptied(activeListId);
    else {
      filled.current = null;
      setEmptied(null);
    }
  }, [vinilos.length, activeListId]);

  /** un rack tuyo que se puede llenar con lo que ya tienes */
  const fromMine = !readOnly && !isCollection && !isWishlist && mine.length > 0;

  /* una portada lee mejor que un mosaico a este tamaño, y la última que entró
     es la que más probablemente reconozcas */
  const coverOfId = (id: string) => allVinilos.find((v) => v.id === id)?.cover ?? null;

  /** la colección de ejemplo: se mira, no se cambia */
  const visitor = useIsVisitor();
  const [creatingRack, setCreatingRack] = useState(false);
  /** de qué rack es la ficha: si se sale de él o se elimina, se va con él */
  const [infoFor, setInfoFor] = useState<string | null>(null);
  const infoOpen = infoFor === activeListId;
  /** el disco que el estante tiene delante */
  const front = useRef<Vinyl | null>(null);
  const [rackHintSeen] = useOnce("coach.rack-switch");
  const [importing, setImporting] = useState(false);
  /* cuál, no cómo era al abrirlo: con una copia, el segundo toque en «Quitar»
     lo volvía a meter y el nombre cambiado parecía el de antes */
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStart, setEditStart] = useState<"root" | "add">("root");
  const edit = (id: string, start: "root" | "add" = "root") => {
    if (askOwn()) return;
    setEditStart(start);
    setEditingId(id);
  };
  const editing = collections.find((c) => c.id === editingId) ?? null;
  const active = collections.find((c) => c.id === activeListId);
  /** con quién compartes la colección, si es lo que hay delante */
  const mates = (isCollection && active?.sharedWith) || [];
  const ownRack = Boolean(active) && (active?.kind ?? "custom") === "custom" && !active?.sharedBy;
  const renameActive = async (id: string, name: string) => {
    if (await onRenameList(id, name)) toast.show("Rack renombrado", { media: { icon: ToastIcon.list } });
  };
  /** los racks que has hecho tú, para avisar de un nombre repetido */
  const namesBut = (id?: string) => custom.filter((c) => c.id !== id && !c.sharedBy).map((c) => c.name);
  useEffect(() => {
    if (!editAsk) return;
    edit(editAsk);
    onEditAsked();
    // solo al pedirlo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editAsk]);
  /**
   * The kept list whose ⋯ is open.
   *
   * On the desktop these three actions live in a card that appears when the
   * pointer rests on the row. A finger cannot rest on anything, so the same
   * three get a button of their own — the alternative is a set of actions that
   * exist on one device and simply do not on the other.
   */
  /** the rack whose 9:16 card is open */
  const [sharingList, setSharingList] = useState<Pick<
    SavedList,
    "id" | "title" | "slug" | "visibility" | "owner"
  > | null>(null);
  const [listMenu, setListMenu] = useState<SavedList | null>(null);

  // the lighting bench, and only when it has been asked for by hand
  const lab = useLightLab();
  const [rig, setRig] = useState(DEFAULT_RIG);

  // the covers down the list sheet: one fade for the menu, not one per row
  const listCovers = ordered.map(
    (c) =>
      c.vinylIds
        .map((id) => allVinilos.find((v) => v.id === id))
        .filter((v): v is Vinyl => Boolean(v?.cover))
        .pop()?.cover ?? null,
  );
  const listsReady = useImagesReady(listCovers);

  /**
   * A cover for each kept list.
   *
   * Your own lists can pull one out of the library in memory; somebody else's
   * records were never downloaded, so the crate would be an empty square. One
   * request for all of them, and only when there are any.
   */
  const [savedCovers, setSavedCovers] = useState<Record<string, string[]>>({});
  const repo = useRepository();
  /**
   * Un rack tuyo, para dárselo a alguien.
   *
   * La estantería lleva los racks sin su dirección, que solo hace falta aquí:
   * se pide al tocar «Compartir», y si no llega se dice.
   */
  const shareMine = async (id: string) => {
    try {
      const [lists, me] = await Promise.all([repo.listLists(), repo.getProfile(myId)]);
      const list = lists.find((l) => l.id === id);
      if (!list || !me) throw new Error("sin dirección");
      setSharingList({ ...list, visibility: seenBy.current(id), owner: me });
    } catch {
      toast.show("No hemos podido preparar el enlace.", {
        tone: "error",
        action: { label: "Reintentar", onClick: () => void shareMine(id) },
      });
    }
  };
  /** la visibilidad de ahora, no la de cuando se pidió el enlace */
  const seenBy = useRef(visibilityOf);
  useEffect(() => {
    seenBy.current = visibilityOf;
  });
  /** encima de una ficha: quién lo edita, abrir un rack privado antes de
      compartirlo, o quitar el enlace de los deseos */
  const [asking, setAsking] = useState<"people" | "open" | "stop" | null>(null);
  /** de cuál; se queda puesto mientras la hoja se va */
  const [about, setAbout] = useState<Collection | null>(null);
  const ask = (what: "people" | "open", c: Collection) => {
    setAbout(c);
    setAsking(what);
  };
  /** dar un rack tuyo o tus deseos; sin él, no hay nada que compartir:
      vacío, la colección, el de otra persona o sin cuenta */
  const shareOf = (c?: Collection | null) => {
    if (!c?.vinylIds.length) return undefined;
    if (c.kind === "wishlist") return canGiveWishes ? () => setGivingWishes(true) : undefined;
    if (c.sharedBy || (c.kind ?? "custom") !== "custom" || !isRealId(c.id)) return undefined;
    return () => (visibilityOf(c.id) === "private" ? ask("open", c) : void shareMine(c.id));
  };
  const editingWishes = editing?.kind === "wishlist";
  /** de lo que se está mirando: con quién la compartes, o quién lo edita */
  const looking = editing ?? (infoOpen && !readOnly ? active : undefined);
  const peopleLabel = usePeopleLabel(looking, asking);
  /** los deseos se quedaron a cero con el enlace dado; al abrir sus opciones se vuelve a preguntar */
  const stopWishes = useWishLinkLeft(canGiveWishes && !loading && wishCount === 0, editingWishes || (infoOpen && isWishlist));
  const askStop = stopWishes && (() => setAsking("stop"));
  /** el rack guardado que hay puesto en la estantería */
  const [openedSaved, setOpenedSaved] = useState<string | null>(null);
  const viewingSaved = readOnly
    ? (savedLists.find((l) => l.id === openedSaved && l.title === activeName) ??
      savedLists.find((l) => l.title === activeName))?.id
    : undefined;
  useEffect(() => {
    if (savedLists.length === 0) return;
    let alive = true;
    repo
      .coversOfLists(savedLists.map((l) => l.id))
      .then((c) => alive && setSavedCovers(c))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, savedLists]);

  return (
    <main className="relative min-h-screen-d bg-surface">
      {/* el nombre del rack ya está en la cápsula, pero como botón; quien
          recorre la página por títulos necesita también el título */}
      <h1 className="sr-only">{activeName}</h1>
      {/* ------------------------------------------------------- the chrome */}
      <header
        className="fixed inset-x-0 top-0 z-40 px-[var(--chrome-pad)]"
        style={{ paddingTop: "calc(var(--safe-top) + 10px)" }}
      >
        {/* sondas invisibles: con qué letra se pintan el nombre y la palabra */}
        <span ref={nameProbeRef} aria-hidden className="pointer-events-none invisible absolute whitespace-nowrap text-sub font-medium">
          {activeName}
        </span>
        <span ref={capProbeRef} aria-hidden className="pointer-events-none invisible absolute whitespace-nowrap text-chrome font-medium">
          {viewCaption}
        </span>
        <div ref={headerRowRef} className="flex items-center gap-[var(--chrome-gap)]">
          {/* The two views of the same records. Only the one you are in is
              drawn: a two-segment pill spends a whole slot showing you the
              thing you already chose, and up here every pixel is cover art
              you are covering up. Tap and it flips. */}
          {/* El dibujo y la palabra dicen adónde vas, no dónde estás: quien
              no lee iconos lee «Cuadrícula» y sabe qué pasa al tocar. */}
          <ViewButton
            view={view}
            /* sin palabra solo cuando quitarla deja el nombre entero; si el
               nombre no va a caber de ninguna manera (3), la palabra se queda */
            caption={fit === 0 || fit === 3}
            onChange={chooseView}
            disabled={no3d && view === "grid"}
          />

          {/* Which list you are in — the centre of the header, because it is
              the one thing up here that changes and the one you tap most. The
              chevron is what says the name is a door and not a label. */}
          <div className="flex min-w-0 flex-1 justify-center">
            <button
              onClick={() => setSwitching(true)}
              data-coach="rack-switch"
              aria-label={`Viendo ${activeName}${mates.length ? `, con ${namesOf(mates)}` : ""}, ${vinilos.length === 1 ? "1 disco" : `${vinilos.length} discos`}. Cambiar de rack`}
              /**
               * A ceiling, or the marquee never runs.
               *
               * The pill grew to fit whatever it held, so a long name simply
               * made a wider button and the text never overflowed its own box
               * — which is the only condition MarqueeText scrolls on. Capped
               * at 62% of the screen it has to give, and a name too long to
               * read at a glance starts moving instead of being cut.
               */
              className={`pressable flex h-tap-lg min-w-0 items-center gap-[6px] rounded-full bg-ink/72 text-paper/90 ring-1 ring-inset ring-paper/[0.08] backdrop-blur-xl ${
                fit === 2 && !mates.length ? "px-[var(--chrome-pad-tight)]" : "px-[var(--chrome-pad)]"
              }`}
            >
              {fit === 2 && !mates.length ? (
                /* no cabe en una línea pero sí en dos: quieto y entero, y el
                   número se queda para quien escucha (está en la etiqueta) */
                <span aria-hidden className="line-clamp-2 min-w-0 break-words text-center text-sub font-medium leading-tight">
                  {activeName}
                </span>
              ) : (
              /* Primero cabe el nombre. Si con el contador al lado no cabe
                 (letra al 130 %, o un nombre largo), el contador baja a una
                 segunda línea dentro de la misma cápsula en vez de empujar
                 el nombre a desplazarse solo. */
              <span className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-1.5 leading-tight">
                <MarqueeText className="min-w-0 max-w-full text-sub font-medium leading-tight">
                  {activeName}
                </MarqueeText>
                {mates.length > 0 ? (
                  /* compartida: debajo, con quién; su cara y el nombre de pila, que es lo que cabe */
                  <span aria-hidden className="flex w-full min-w-0 items-center justify-center gap-1 text-caption leading-tight text-content-secondary">
                    <span className="flex shrink-0 -space-x-1.5">
                      {mates.slice(0, 2).map((p) => (
                        <span key={p.id} className="rounded-full ring-1 ring-ink">
                          <Avatar name={p.displayName} handle={p.username} src={p.avatarUrl} size="xxs" />
                        </span>
                      ))}
                    </span>
                    <span className="min-w-0 truncate">
                      {namesOf(mates.map((p) => ({ displayName: p.displayName.trim().split(/\s+/)[0] })))}
                    </span>
                    <span className="shrink-0">· {vinilos.length}</span>
                  </span>
                ) : (
                  <span aria-hidden className="shrink-0 text-caption leading-tight text-content-secondary">
                    {vinilos.length}
                  </span>
                )}
              </span>
              )}
              <svg
                width="11"
                height="11"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden
                className="shrink-0 text-paper/50"
              >
                <path d="M2.5 4.5 L6 8 L9.5 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          {/* La pantalla que se deja puesta mientras suena un disco. Está aquí
              porque se usa cada vez que se pone uno; la ficha del rack, que se
              mira de vez en cuando, está en «Tus racks». Un tocadiscos y no
              las barras del escritorio: en el teléfono son de Actividad. */}
          {isWishlist && canGiveWishes ? (
            /* en los deseos no hay nada que poner a sonar: ese sitio es para
               mandar la lista a quien quiera regalarte algo. Vacía no hay
               nada que mandar, pero el sitio se guarda: el nombre no se mueve
               cuando entra el primero */
            <span className="h-tap-lg w-tap-lg shrink-0">
              <AnimatePresence initial={false}>
                {out.list.length > 0 && (
                  <motion.span
                    key="compartir"
                    className="block"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, pointerEvents: "none" }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  >
                    <RoundButton label="Compartir tus deseos" onClick={() => setGivingWishes(true)}>
                      <svg width="17" height="17" viewBox="0 0 16 16" fill="none" aria-hidden>
                        <path d="M8 10.5V2.6 M5 5.4 L8 2.4 L11 5.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M3.2 9.4v3.2a1 1 0 0 0 1 1h7.6a1 1 0 0 0 1-1V9.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                      </svg>
                    </RoundButton>
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          ) : LISTENING && vinilos.length > 0 && (
            <RoundButton label="Sonando" coach="sonando" onClick={() => onSonando(view === "shelf" ? front.current : null)}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                <rect x="1.4" y="2.4" width="15.2" height="13.2" rx="2.6" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="7.2" cy="9" r="3.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="M13.6 5.6v4.2l-1.4 1.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </RoundButton>
          )}

          {/* Añadir vive aquí, y la lupa sola decía «Buscar»: a los setenta
              nadie asocia una lupa con meter un disco. La palabra «Añadir» no
              cabe sin quitarle sitio al nombre del rack (a 360–390 lo cortaría),
              así que el botón lo dice para quien escucha la página y el dibujo
              lleva un «+». Abre la misma hoja de siempre.
              El «+» va en una insignia rellena (paper, signo en ink) en la
              esquina del mismo botón: a trazo fino, pegado a la lupa, se leía
              como un detalle del icono y no como una acción. */}
          <RoundButton label="Añadir o buscar un disco" onClick={() => onSearch()}>
            <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden>
              <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M11.8 11.8 L15.5 15.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <span
              aria-hidden
              className="absolute right-badge-inset top-badge-inset flex h-badge w-badge items-center justify-center rounded-full bg-paper text-ink"
            >
              <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                <path d="M4 1v6M1 4h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </span>
          </RoundButton>
        </div>
      </header>

      {/* Empty is a place with a way out, in both views — never a black
          room with a header over it. While the library has not answered
          yet it is not empty, it is loading, and says nothing false. */}
      {out.list.length === 0 && !loading ? (
        <motion.div
          key={`empty-${activeListId}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          // si se ha vaciado con una ficha delante, entra cuando ella ya se ha ido
          transition={{ duration: 0.4, delay: emptied === activeListId && !celebrated.current ? 0.45 : 0.1, ease: "easeOut" }}
          className="flex min-h-screen-d flex-col justify-center px-5 pb-chrome"
          style={{ paddingTop: "calc(var(--safe-top) + 80px)" }}
        >
          <EmptyState
            art="records"
            title={
              isCollection
                ? "Tu colección está vacía"
                : isWishlist
                  ? "Tu lista de deseos está vacía"
                  : "Este rack está vacío"
            }
            body={
              readOnly
                ? "Quien lo hizo todavía no ha añadido ningún disco."
                : isCollection
                  ? "Busca un disco por título o artista, o escanea el código de barras de la funda."
                  : isWishlist
                    ? "Busca un disco que quieras tener y guárdalo aquí."
                    : mine.length > 0
                      ? "Llénalo con discos de tu colección, o busca uno nuevo."
                      : "Busca un disco o escanea su código, y añádelo a este rack."
            }
            action={
              readOnly
                ? { label: "Ver tus racks", onClick: () => setSwitching(true) }
                : fromMine
                  ? { label: "Añadir discos", onClick: () => edit(activeListId, "add") }
                : { label: "Buscar un disco", onClick: () => onSearch() }
            }
            secondary={
              fromMine
                ? { label: "Buscar uno nuevo", onClick: () => onSearch() }
                : canScan && !readOnly
                ? { label: "Escanear el código", onClick: () => onSearch(true) }
                : undefined
            }
            // solo en la colección: es a donde van los discos que se traen
            more={
              isCollection && !readOnly && features?.imports
                ? { label: "Traer mi colección", onClick: () => setImporting(true) }
                : fromMine && canScan
                  ? { label: "Escanear el código", onClick: () => onSearch(true) }
                : undefined
            }
          />
        </motion.div>
      ) : view === "shelf" ? (
        <div className="fixed inset-0">
          {vinilos.length === 0 ? (
            <ShelfWait />
          ) : paused ? null : (
            <VinylShelf3D
              handleRef={shelfRef}
              onActiveChange={(v) => {
                front.current = v;
              }}
              vertical
              rig={lab ? rig : undefined}
              vinilos={vinilos}
              onOpen={onOpen}
              onUnavailable={toGrid}
              onDrawn={onDrawn}
              fallback={<ShelfWait />}
            />
          )}
          {/* The records go into the dark rather than off an edge. It also
              gives the controls up there something to sit on: white type over
              a bright sleeve is unreadable exactly when a bright sleeve
              happens to pass behind it. */}
          <div
            aria-hidden
            className="scrim-top pointer-events-none absolute inset-x-0 top-0 h-[36dvh]"
          />
        </div>
      ) : (
        <CoverGrid
          vinilos={out.list}
          acquired={out.ids}
          onOpen={onOpen}
          onAcquire={
            isWishlist && onAcquire
              ? (v) => {
                  celebrated.current = true;
                  out.acquire(v);
                }
              : undefined
          }
          loading={loading}
        />
      )}

      {/* una vez: el nombre de arriba es una puerta, no un título */}
      <Coachmark
        id="rack-switch"
        text="Toca aquí para cambiar de rack o crear uno nuevo."
        enabled={!visitor && !loading && !readOnly && vinilos.length > 0 && !switching && !infoOpen && !paused}
        delay={1800}
        align="center"
      />
      {/* y otro día, qué es el tocadiscos: los dos globos no salen seguidos */}
      <Coachmark
        id="sonando"
        text="Pon un disco tuyo y toca aquí: te dice qué canción suena."
        enabled={!visitor && LISTENING && rackHintSeen === true && !(isWishlist && canGiveWishes) && !loading && !readOnly && vinilos.length > 0 && !switching && !infoOpen && !paused}
        delay={1800}
      />

      {/* ---------------------------------------------------- list switcher */}
      <Sheet
        open={switching}
        onClose={() => setSwitching(false)}
        title={visitor ? "Racks de ejemplo" : "Tus racks"}
        size="page"
        width={400}
      >
        <div className="border-b border-line px-1 py-1.5">
          <SheetRow
            icon={
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                <circle cx="8" cy="8" r="6.2" stroke="currentColor" strokeWidth="1.4" />
                <path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="8" cy="4.9" r="0.85" fill="currentColor" />
              </svg>
            }
            label={`Ficha de ${activeName}`}
            onClick={() => {
              setSwitching(false);
              setInfoFor(activeListId);
            }}
          />
        </div>
        {/* The same row as the desktop panel, and deliberately so: a cover, the
            name, a lock on the two you cannot delete, and what is in it. A
            phone is a single column, which is the shape that panel already
            had — so there is nothing to redesign, only a hover to remove.
            Where the desktop reveals the row's actions when the pointer
            arrives, here the ⋯ is simply always there. A finger has no hover,
            and hiding a control behind a long press is hiding it. */}
        <ul
          className={`flex flex-col gap-1 px-3 py-3 transition-opacity duration-base ease-out ${
            listsReady ? "opacity-100" : "opacity-0"
          }`}
        >
          {ordered.map((c, i) => {
            const startsCustom =
              i === primary.length && primary.length > 0 && custom.length > 0;
            // con uno de otra persona puesto, el tuyo no es el que se está viendo
            const isActive = !readOnly && c.id === activeListId;
            const isPrimary = (c.kind ?? "custom") !== "custom";
            return (
              <li
                key={c.id}
                className={`relative ${startsCustom ? "mt-2 border-t border-line pt-3" : ""}`}
              >
                <RackRow
                  rack={rackOfCollection(c, coverOfId, {
                    locked: isPrimary,
                    note: isActive ? "viendo ahora" : undefined,
                  })}
                  active={isActive}
                  className="!pr-12"
                  onClick={() => {
                    onActivate(c.id);
                    setSwitching(false);
                  }}
                />

                <button
                  onClick={() => edit(c.id)}
                  aria-label={`Opciones de ${c.name}`}
                  className="pressable absolute right-0 top-1/2 flex h-tap w-tap -translate-y-1/2 items-center justify-center text-content-muted"
                >
                  <Dots />
                </button>
              </li>
            );
          })}
        </ul>
        <div className="px-3 pb-1">
          <div>
            {/* Hacer un rack es una pantalla, no un campo de texto: se le
                pone nombre, se dice por qué existe y se mete dentro lo que ya
                tienes — que es justo lo que se está mirando cuando a alguien
                se le ocurre un rack. */}
            <NewRackRow onOpen={() => askOwn() || setCreatingRack(true)} />
          </div>
        </div>
        {savedLists.length > 0 && (
          <>
            {/* Other people's lists sit apart and keep their author's name.
                Mixed into your own with a badge, you lose track of which
                shelves you actually built. */}
            <p className="border-t border-line px-5 pb-2 pt-4 label text-content-muted">
              Guardados de otra gente
            </p>
            {/* The same card as your own lists, and it opens the same way:
                onto this shelf, not out to a web page. A kept list IS a shelf
                you can browse — sending someone to a profile instead is the
                moment they stop feeling like it is theirs to look at. Whose it
                is stays said, in the line under the name, where it belongs. */}
            <ul className="flex flex-col gap-1 px-3 pb-2 pt-3">
              {savedLists.map((l) => (
                <li key={l.id} className="relative">
                  <RackRow
                    rack={rackOfList(l, (savedCovers[l.id] ?? [])[0] ?? null, false, {
                      note: l.id === viewingSaved ? "viendo ahora" : undefined,
                    })}
                    active={l.id === viewingSaved}
                    showOwner
                    as="button"
                    className="!pr-12"
                    onClick={() => {
                      setOpenedSaved(l.id);
                      onOpenSaved(l);
                      setSwitching(false);
                    }}
                  />

                  <button
                    onClick={() => setListMenu(l)}
                    aria-label={`Opciones de ${listTitleFor(l, false)}`}
                    className="pressable absolute right-0 top-1/2 flex h-tap w-tap -translate-y-1/2 items-center justify-center text-content-muted"
                  >
                    <Dots />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Sheet>

      <RackInfoSheet
        open={infoOpen}
        onClose={() => setInfoFor(null)}
        title={activeName}
        records={vinilos}
        newest={
          readOnly
            ? undefined
            : active?.vinylIds
                .map((id) => allVinilos.find((v) => v.id === id))
                .filter((v): v is Vinyl => Boolean(v))
                .pop()
        }
        editLabel={isCollection ? "Editar colección" : isWishlist ? "Editar deseos" : undefined}
        onEdit={
          readOnly
            ? undefined
            : () => {
                setInfoFor(null);
                edit(activeListId);
              }
        }
        menu={
          !readOnly && active ? (
            <RackMenu
              id={active.id}
              name={active.name}
              onShare={shareOf(active)}
              onStopSharing={isWishlist ? askStop : undefined}
              onRename={ownRack ? (name) => void renameActive(active.id, name) : undefined}
              onPeople={peopleLabel ? () => ask("people", active) : undefined}
              peopleLabel={peopleLabel}
              onDelete={
                ownRack
                  ? () => {
                      setInfoFor(null);
                      void onDeleteList(active.id);
                    }
                  : undefined
              }
              canLeave={Boolean(active.sharedBy)}
              className="h-11 w-11 rounded-full bg-fill hover:bg-fill-strong"
            />
          ) : undefined
        }
      />

      <NewRackSheet
        open={creatingRack}
        onClose={() => setCreatingRack(false)}
        records={mine}
        taken={namesBut()}
        onCreate={async ({ title, description, vinylIds, visibility }) => {
          const id = await onCreateList(title, visibility, description);
          onActivate(id);
          /* de uno en uno: cada disco se coloca detrás del último guardado, y
             todos a la vez caían en el mismo sitio y salían desordenados */
          void (async () => {
            for (const vid of vinylIds) {
              const v = allVinilos.find((x) => x.id === vid);
              if (v) await onAddRecordToList(id, v);
            }
          })();
          setSwitching(false);
          return id;
        }}
      />

      {/* the same three doors as the desktop hover card, in the same order and
          with the same words: a menu that disagrees with itself across devices
          teaches people not to trust either copy */}
      <Sheet
        open={Boolean(listMenu)}
        onClose={() => setListMenu(null)}
        title={listMenu ? listTitleFor(listMenu, false) : undefined}
        subtitle={listMenu ? `Rack de ${listMenu.owner.displayName}` : undefined}
        size="auto"
        width={380}
      >
        {listMenu && (
          <div className="py-1">
            <SheetRow
              label="Dejar de guardarlo"
              onClick={() => {
                // si es el que hay puesto, se vuelve a lo tuyo
                if (listMenu.id === viewingSaved) onActivate(activeListId);
                onUnsaveList(listMenu.id);
                setListMenu(null);
              }}
            />
            {listMenu.itemCount > 0 && (
              <SheetRow
                label="Compartir"
                detail={listMenu.visibility === "public" ? "Imagen para historias" : undefined}
                onClick={() => {
                  setSharingList(listMenu);
                  setListMenu(null);
                }}
              />
            )}
            <SheetRow
              label={`Ver el perfil de ${listMenu.owner.displayName}`}
              href={`/u/${listMenu.owner.username}`}
            />
          </div>
        )}
      </Sheet>

      <ImportSheet open={importing} onClose={() => setImporting(false)} />

      {sharingList && (
        <ShareSheet
          open
          onClose={() => setSharingList(null)}
          {...shareOfRack(sharingList)}
          link={`${SITE_URL}/u/${sharingList.owner.username}/${sharingList.slug}`}
          title={`${sharingList.title} · un rack de ${sharingList.owner.displayName}`}
          filename={`${sharingList.slug}.png`}
          // un rack guardado es de otra persona: recomendarlo, solo si es público
          thing={
            sharingList.visibility === "public"
              ? {
                  subject: { listId: sharingList.id },
                  title: sharingList.title,
                  subtitle: `De ${sharingList.owner.displayName}`,
                  cover: savedCovers[sharingList.id]?.[0] ?? null,
                }
              : undefined
          }
        />
      )}

      {lab && <LightLab rig={rig} onChange={setRig} />}

      <ListEditSheet
        open={Boolean(editing)}
        onClose={() => setEditingId(null)}
        list={editing}
        visibility={editing ? visibilityOf(editing.id) : "public"}
        isPrimary={(editing?.kind ?? "custom") !== "custom"}
        onRename={onRenameList}
        onDelete={onDeleteList}
        onSetSort={onSetSort}
        onSetVisibility={onSetVisibility}
        // resolved here rather than in the sheet: this screen already holds the
        // library, and the sheet should not have to know where records live
        records={
          editing
            ? sortedVinylIds(editing, allVinilos)
                .map((id) => allVinilos.find((v) => v.id === id))
                .filter((v): v is Vinyl => Boolean(v))
            : []
        }
        onRemoveRecord={onRemoveRecordFromList}
        onDeleteRecord={onDeleteRecord}
        mine={mine}
        onAddRecord={onAddRecord}
        collected={findCollection(collections)?.vinylIds ?? []}
        start={editStart}
        taken={namesBut(editing?.id)}
        onFind={(id, query) => {
          // el buscador guarda en el rack que hay puesto: que sea este
          setEditingId(null);
          setSwitching(false);
          onActivate(id);
          openSearch({ query });
        }}
        ownLink={editing?.kind === "wishlist" && canGiveWishes}
        onStopSharing={editingWishes ? askStop : undefined}
        onShare={shareOf(editing)}
        peopleLabel={peopleLabel}
        onPeople={() => editing && ask("people", editing)}
      />

      {about && (
        <CollaboratorsSheet
          open={asking === "people"}
          onClose={() => setAsking(null)}
          listId={about.id}
          listTitle={about.name}
          kind={about.kind}
          isOwner={!about.sharedBy}
          myId={myId}
        />
      )}

      <Confirm
        open={asking === "open"}
        onClose={() => setAsking(null)}
        danger={false}
        title={`Solo tú ves «${about?.name ?? ""}»`}
        body="Si lo compartes, se podrá abrir con el enlace. No saldrá en tu perfil."
        confirmLabel="Compartir"
        onConfirm={() => {
          const id = about?.id;
          if (id) void onSetVisibility(id, "unlisted").then((ok) => (ok ? shareMine(id) : undefined));
        }}
      />

      <Confirm
        open={asking === "stop"}
        onClose={() => setAsking(null)}
        title="El enlace dejará de abrirse"
        body="Si vuelves a compartir tus deseos, será otro distinto."
        confirmLabel="Quitarlo"
        onConfirm={() => stopWishes?.()}
      />

      {/* puesta desde ya y cerrada: si se bajara al pulsar, sin conexión no se abriría */}
      {canGiveWishes && (
        <ShareWishes
          open={givingWishes}
          onClose={() => setGivingWishes(false)}
          count={wishCount}
        />
      )}
    </main>
  );
}

/**
 * Cómo se llama la fila de las personas, si la hay.
 *
 * Se comparte la colección. A un rack ya no se invita a nadie, pero en los de
 * antes puede quedar gente dentro: solo entonces se enseña quién lo edita.
 * `again`: al cambiar, vuelve a preguntar.
 */
function usePeopleLabel(c: Collection | undefined, again: unknown) {
  const repo = useRepository();
  const [shared, setShared] = useState<string | null>(null);
  const kind = c?.kind ?? "custom";
  const mine = c && kind === "custom" && !c.sharedBy && isRealId(c.id) ? c.id : null;
  useEffect(() => {
    if (!mine) return;
    let alive = true;
    repo.collaboratorsOf(mine).then(
      (all) => alive && setShared(all.length > 1 ? mine : null),
      () => {}, // sin conexión: se vuelve a preguntar al abrirlo
    );
    return () => {
      alive = false;
    };
  }, [repo, mine, again]);
  if (!c || kind === "wishlist") return undefined;
  if (kind === "collection")
    return isRealId(c.id) ? (c.sharedWith?.length ? "Con quién la compartes" : "Compartir con alguien") : undefined;
  return c.sharedBy || shared === c.id ? "Quién lo edita" : undefined;
}

/**
 * Everything at once, two across.
 *
 * The shelf is for browsing — you go through it record by record and the
 * pleasure is in the going. This is for finding: you already know what you are
 * looking for and you want your eye to land on it. Two columns rather than
 * three because a cover is a picture with words printed on it, and at a third
 * of a phone's width nobody can read them.
 */
function CoverGrid({
  vinilos,
  onOpen,
  onAcquire,
  acquired,
  loading = false,
}: {
  vinilos: Vinyl[];
  onOpen: (v: Vinyl) => void;
  /** only ever passed for the wishlist: a tick that means "compré este" */
  onAcquire?: (v: Vinyl) => void;
  /** los que se están yendo a la colección */
  acquired: Set<string>;
  /** the library has not answered yet — draw the shape of it, not a void */
  loading?: boolean;
}) {
  const { genre, setGenre, doors, shown } = useGenreFilter(vinilos);
  const sound = useTileSound();
  const pad = {
    paddingTop: "calc(var(--safe-top) + 118px)",
    paddingBottom: "calc(var(--tabbar-h) + var(--player-h) + 24px)",
  };

  /**
   * A skeleton, not an empty state.
   *
   * "Este rack está vacío" was shown for every millisecond before the first
   * answer arrived, which meant a cold start told you your collection was
   * empty and then filled with it. Saying something false quickly is worse
   * than saying nothing slowly.
   */
  if (loading && vinilos.length === 0) {
    return (
      <div data-scrollable className="scroll-y h-screen-d px-4" style={pad}>
        <SkeletonRecordGrid n={8} />
      </div>
    );
  }

  return (
    <div data-scrollable className="scroll-y h-screen-d px-4" style={pad}>
      <CollectionDoors vinilos={vinilos} genre={genre} onGenre={setGenre} doors={doors} />
      <RecordGrid order={shown.map((v) => v.id).join()}>
        {shown.map((v, i) => (
          <RecordTile
            key={v.id}
            vinyl={v}
            acquired={acquired.has(v.id)}
            title={v.title}
            subtitle={v.artist}
            label={`Abrir ${v.title}, de ${v.artist}`}
            eager={i < 6}
            onOpen={() => onOpen(v)}
            {...sound.of(v)}
            /* Going down the wishlist is the one pass where the same decision
               repeats — you got these three, you did not get those — so the
               answer lives on the cover. */
            corner={
              onAcquire
                ? { kind: "confirm", label: `Ya tengo ${v.title}`, onClick: () => onAcquire(v) }
                : null
            }
          />
        ))}
      </RecordGrid>
    </div>
  );
}

