"use client";

import type { ListVisibility } from "@/lib/data/types";
import { stepsIn } from "@/lib/steps";
import { countryLabel, genreLabel } from "@/lib/doors";
import Link from "next/link";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import Dots from "@/components/ui/Dots";
import type { MenuAt } from "@/components/VinylEditOverlay";
import type { Exit, VinylShelfHandle } from "@/components/VinylShelf3D";
import MiniVinyl from "@/components/MiniVinyl";
import { RecordSpecsContent } from "@/components/RecordSpecsCard";
import CopyCard from "@/components/record/CopyCard";
import CoverPicker from "@/components/record/CoverPicker";
import EditionsSheet from "@/components/record/EditionsSheet";
import { ShelfDisc } from "@/components/record/Disc";
import CoverGlow from "@/components/CoverGlow";
import MarqueeText from "@/components/MarqueeText";
import DemoNotice from "@/components/DemoNotice";
import { setAuthenticated, type ListWithRecord } from "@/lib/data";
import { useRepository } from "@/hooks/useRepository";
import { EDIT_PARAM } from "@/lib/site";
import { useLibrary } from "@/hooks/useLibrary";
import { useLibrarySaves } from "@/hooks/useLibrarySaves";
import { usePlaybackContext } from "@/lib/playback-context";
import TopNav from "@/components/app/TopNav";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { useSocial } from "@/hooks/useSocial";
import type { Vinyl } from "@/lib/types";
import { publicUrl } from "@/lib/platform";
import { coverFor } from "@/lib/cover";
import { artistHref, artistSlug, cleanArtist } from "@/lib/artist";
import {
  findCollection,
  isWished,
  sortedVinylIds,
  type Collection,
  type SortMode,
} from "@/lib/collections";
import type { SonandoProps } from "@/components/sonando/Sonando";
import ArtistCard from "@/components/record/ArtistCard";
import RecordThreads from "@/components/record/RecordThreads";
import Card from "@/components/ui/Card";
import CommunityLine from "@/components/record/CommunityLine";
import RecordPanel, { PANEL } from "@/components/record/RecordPanel";
import Tracklist from "@/components/mobile/Tracklist";
import { askRecord } from "@/lib/record-layer";
import Acquired from "@/components/record/Acquired";
import { useAcquiring } from "@/hooks/useAcquiring";
import { openRecordAfter } from "@/lib/open-record";
import { recordIdOf } from "@/lib/track-sound";
import { useDevice } from "@/hooks/useDevice";
import Loading from "@/components/ui/Loading";
import { leaveLayers, useBackToClose } from "@/hooks/useBackToClose";
import { useSearchOwner, type SearchMode } from "@/lib/search-door";
import { SCAN_PARAM, SEARCH_PARAM } from "@/hooks/useSession";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import type { SavedList } from "@/lib/data/types";
import { usePathname, useSearchParams } from "next/navigation";
/**
 * The opening screen, in the first chunk rather than behind its own.
 *
 * It was `dynamic(..., { ssr: false })`, which meant the thing meant to cover
 * the wait had to be downloaded during the wait — and what covered *that*
 * was a black screen. Forty lines of markup; it ships with the page and is
 * painted from the server's HTML.
 */
import BootScreen, { ShelfLoading } from "@/components/mobile/BootScreen";
import { isColdStartOn } from "@/lib/launch";

import RetryImg from "@/components/ui/RetryImg";
/**
 * The 3D shelf, fetched only if it is going to be shown.
 *
 * three.js, react-three-fiber and drei are roughly 380 kB of the ~476 kB this
 * route used to ship — and a phone never renders any of it, because the phone
 * gets the crate stack instead. A static import would have made every mobile
 * visitor download a renderer for a canvas that is never mounted, over the
 * connection least able to afford it.
 *
 * `ssr: false` because it needs a WebGL context, which the server does not have.
 */
const VinylShelf = dynamic(() => import("@/components/VinylShelf3D"), { ssr: false });
/** la pantalla para dejar puesta mientras suena un disco */
const Sonando = dynamic<SonandoProps>(
  // PROVISIONAL: en desarrollo, con música de prueba (components/sonando/Prueba.tsx)
  () => (process.env.NODE_ENV === "development" ? import("@/components/sonando/Prueba") : import("@/components/sonando/Sonando")),
  { ssr: false },
);

/**
 * Whether this launch has already shown its opening screen.
 *
 * Outside React on purpose: it has to survive every mount and unmount of this
 * component, because the thing it prevents is the loader playing again every
 * time somebody comes back to their collection from another tab. A ref would
 * be reset by exactly the remount it exists to ignore.
 */
let bootedThisLaunch = false;

/**
 * Two interfaces, two downloads.
 *
 * This component branches on `isPhone` and returns an entirely different tree
 * on each side — that was the design and it is the right one. What it also did
 * was ship both trees to everybody: a phone downloaded the 3D shelf, the
 * command palette, the lists panel, the community bridge and the desktop edit
 * overlay in order to never render one of them. Splitting them here means each
 * device pays for the interface it actually gets.
 *
 * `ssr: false` on all of them because the branch is decided by a measurement
 * that only exists in a browser — see the `measured` gate below, which is what
 * stops a phone from loading the desktop chunk on its first render and the
 * phone chunk on its second.
 */
const ImportSheet = dynamic(() => import("@/components/import/ImportSheet"), { ssr: false });
const ShareSheet = dynamic(() => import("@/components/ShareSheet"), { ssr: false });
const ShareWishes = dynamic(() => import("@/components/ShareWishes"), { ssr: false });
const VinylGrid = dynamic(() => import("@/components/VinylGrid"), { ssr: false });
const SearchOverlay = dynamic(() => import("@/components/SearchOverlay"), { ssr: false });
const CollectionsOverlay = dynamic(() => import("@/components/CollectionsOverlay"), { ssr: false });
/** los botones redondos de la barra del disco abierto */
const ROUND =
  "pressable hit flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-xl transition";
const GLASS = "bg-paper/[0.12] text-paper/80 hover:bg-paper/25 hover:text-paper";
const VinylEditOverlay = dynamic(() => import("@/components/VinylEditOverlay"), { ssr: false });
const MobileShelf = dynamic(() => import("@/components/mobile/MobileShelf"), { ssr: false });
const RecordSheet = dynamic(() => import("@/components/mobile/RecordSheet"), { ssr: false });
const AnyRecordSheet = dynamic(() => import("@/components/record/AnyRecordSheet"), { ssr: false });
const MobileSearch = dynamic(() => import("@/components/mobile/MobileSearch"), { ssr: false });

/** how much of the window the spec sheet takes when it is open */

export default function ShelfApp({ authenticated = false }: { authenticated?: boolean }) {
  // set synchronously, before any data hook reads the backend
  if (typeof window !== "undefined") setAuthenticated(authenticated);

  // Data lives behind one repository (localStorage today, Supabase once you
  // sign in). This page only orchestrates: it never touches storage.
  const lib = useLibrary();
  const toast = useToast();
  const allVinilos = lib.releases;
  const activeCollectionId = lib.activeListId;
  const {
    libRef,
    collections: resolvedCollections,
    mine: mineAll,
    readLibrary,
    membershipOf,
    saveToList: handleSaveToList,
    undoAdd: handleUndoAdd,
    createList: handleCreateCollection,
  } = useLibrarySaves(lib);

  /**
   * A list you kept that somebody else made, opened here rather than sent away.
   *
   * It used to be a link out to the owner's page: you saved a list into your
   * collection and then had to leave your collection to look at it. Which is
   * the wrong shape — you kept it, so it lives here, and it should arrive as
   * the same shelf everything else arrives as, in 3D or in the grid.
   *
   * What changes is only what it is not: it is not yours, so nothing in it can
   * be edited, and the corner says whose it is instead of offering to rename
   * it.
   */
  /** escritorio: la hoja de ediciones del disco abierto */
  const [editionsFor, setEditionsFor] = useState<Vinyl | null>(null);
  const [coversFor, setCoversFor] = useState<Vinyl | null>(null);
  const [foreign, setForeign] = useState<{ list: SavedList; items: Vinyl[]; loading?: boolean } | null>(null);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const { isPhone, measured } = useDevice();
  /* la pantalla que se está montando, no la de la barra de direcciones: al
     navegar, el primer render llega antes de que cambie la dirección (F8) */
  const here = usePathname();
  const [hydrated, setHydrated] = useState(false);
  /**
   * The phone's opening screen: once per launch, never on navigation — and
   * only when the launch began here. Opening the app on Explorar and then
   * tapping Colección is moving inside a running app, not starting one.
   */
  const [booted, setBooted] = useState(() => {
    // en el servidor no hay lanzamiento que apuntar: el módulo vive entre
    // peticiones y marcarlo aquí lo dejaría marcado para todas
    if (typeof window === "undefined") return true;
    if (!bootedThisLaunch && !isColdStartOn(here)) bootedThisLaunch = true;
    return bootedThisLaunch;
  });
  /**
   * Kept mounted through its own exit.
   *
   * Unmounting it the moment the app is ready would be a cut, and the point of
   * the screen is that the app appears finished — so it dissolves, and only
   * then leaves the tree.
   */
  const [bootVisible, setBootVisible] = useState(() => !bootedThisLaunch);
  useEffect(() => {
    if (!booted || !bootVisible) return;
    const t = setTimeout(() => setBootVisible(false), 760);
    return () => clearTimeout(t);
  }, [booted, bootVisible]);
  const [collectionFading, setCollectionFading] = useState(false);
  const [view, setView] = useState<"shelf" | "grid">("shelf");
  /**
   * Whether the technical sheet has taken over the right-hand column.
   *
   * Held here rather than inside the card because opening it rearranges what
   * is around it: the three facts step aside and the column becomes a tall
   * rail with its own scroll. Three fields and a sheet that repeats two of
   * them, stacked, would have been the same information twice in one column.
   */
  const [specsOpen, setSpecsOpen] = useState(false);
  /** la ficha grande, por encima de la estantería: el disco y su comunidad */
  const [viewing, setViewing] = useState(false);
  /** un disco de otro rack, visto por encima de la estantería */
  const [passing, setPassing] = useState<Vinyl | null>(null);

  // remember the last used view
  /* hasta leer la guardada, la vista es el «shelf» por defecto: escribirla
     entonces pisaba la elegida (también la del móvil, que usa la misma clave) */
  const [viewRead, setViewRead] = useState(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem("vinilos:view");
      if (v === "grid" || v === "shelf") setView(v);
    } catch {}
    setViewRead(true);
  }, []);
  useEffect(() => {
    if (!viewRead) return;
    try {
      localStorage.setItem("vinilos:view", view);
    } catch {}
  }, [view, viewRead]);

  // fade everything when the active collection changes
  useEffect(() => {
    setCollectionFading(true);
    const t = setTimeout(() => setCollectionFading(false), 380);
    return () => clearTimeout(t);
  }, [activeCollectionId]);

  // The overlays speak the older Collection shape; adapting here keeps them
  // untouched while the data underneath moves to the repository.
  const { fromCache: libFromCache } = lib;
  const activeCollection =
    resolvedCollections.find((c) => c.id === activeCollectionId) ?? null;
  const activeListKind = activeCollection?.kind ?? "custom";
  const ownVinilos = useMemo(
    () =>
      activeCollection
        ? sortedVinylIds(activeCollection, allVinilos)
            .map((id) => allVinilos.find((v) => v.id === id))
            .filter((v): v is Vinyl => !!v)
        : allVinilos,
    [activeCollection, allVinilos],
  );
  // one shelf, two sources: yours, or the one you kept
  const vinilos = foreign ? foreign.items : ownVinilos;
  const readOnly = Boolean(foreign);
  /** lo que hay delante es tu colección, no un rack */
  const onWishes = !foreign && activeCollection?.kind === "wishlist";
  const onCollection = !foreign && findCollection(resolvedCollections)?.id === activeCollectionId;
  /** un rack tuyo que se puede llenar con lo que ya tienes */
  const canFill = !readOnly && !onCollection && !onWishes && mineAll.length > 0;

  // Hold the loading card until the first covers have actually decoded, so the
  // shelf never appears as a row of empty sleeves. Floors at 420ms (a card that
  // blinks feels broken) and caps at 3.5s (a slow network shouldn't block).
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current || !lib.ready) return;
    bootedRef.current = true;

    /**
     * The ceremony is for a cold start, not for coming back.
     *
     * This waits for the first covers to decode and holds a card over the
     * shelf for at least 420ms — right the first time somebody opens the app,
     * and wrong every time after. Navigating to Explorar and back remounts
     * this component, so the loader played again over records that were
     * already in memory and already decoded: half a second of curtain between
     * two taps, which is exactly what made moving around feel like loading
     * pages. If the library came from the snapshot, the shelf is already
     * correct — show it.
     */
    if (libFromCache) {
      setHydrated(true);
      return;
    }
    const started = performance.now();
    let settled = false;
    const reveal = () => {
      if (settled) return;
      settled = true;
      clearTimeout(cap);
      const wait = Math.max(0, 420 - (performance.now() - started));
      setTimeout(() => setHydrated(true), wait);
    };
    const cap = setTimeout(reveal, 3500);
    const urls = vinilos.slice(0, 10).map(coverFor);
    let left = urls.length;
    if (!left) return reveal();
    urls.forEach((u) => {
      const img = new Image();
      const tick = () => {
        if (--left === 0) reveal();
      };
      img.onload = tick;
      img.onerror = tick;
      img.src = u;
    });
  }, [lib.ready, libFromCache, vinilos]);

  /**
   * How long the opening screen stays: until the app is finished, and a beat
   * longer.
   *
   * Four conditions, and the point of all of them is that what appears when it
   * lifts is a shelf rather than a shelf being built — the library read, the
   * typefaces loaded so nothing reflows underneath, and the first covers
   * decoded so the sleeves are printed rather than blank.
   *
   * A floor of 400ms because an opening screen that flashes reads as a
   * stutter — and no more than that, because every millisecond past it is
   * the app making somebody wait for its own entrance — and a ceiling of six seconds because a bad connection must delay
   * somebody, never trap them: past that the app appears half-built, which is
   * worse than waiting but far better than a wall.
   */
  useEffect(() => {
    if (!isPhone || booted) return;
    const started = performance.now();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(cap);
      const wait = Math.max(0, 400 - (performance.now() - started));
      setTimeout(() => {
        bootedThisLaunch = true;
        setBooted(true);
      }, wait);
    };
    const cap = setTimeout(finish, 6000);

    if (!lib.ready) return () => clearTimeout(cap);

    const fonts =
      typeof document !== "undefined" && document.fonts
        ? document.fonts.ready
        : Promise.resolve();

    const covers = vinilos.slice(0, 8).map(coverFor);
    const decoded = Promise.all(
      covers.map(
        (u) =>
          new Promise<void>((res) => {
            const img = new Image();
            img.onload = () => res();
            img.onerror = () => res();
            img.src = u;
          }),
      ),
    );

    void Promise.all([fonts, decoded]).then(finish);
    return () => clearTimeout(cap);
  }, [isPhone, booted, lib.ready, vinilos]);

  // The side info must never sit on the cover. The shelf measures how wide the
  // centred sleeve really is (it depends on fov, camera distance and viewport)
  // and we store it as a CSS variable, so layout follows the actual artwork
  // instead of a hardcoded percentage. Written straight to the DOM: this
  // changes every frame of the open animation and must not re-render React.
  const sideRefs = useRef<(HTMLDivElement | null)[]>([]);
  /** media funda en píxeles, y la parte de ella que asoma el vinilo */
  const coverHalf = useRef(0);
  const peek = useRef(0);
  const pulledOut = useRef(false);
  const fitSides = useCallback(() => {
    const half = coverHalf.current;
    if (!half) return;
    const out = Math.round(half * peek.current);
    // con el disco fuera todo se corre más a la izquierda (.shelf-pair)
    const room = window.innerWidth / 2 - half;
    const lean = pulledOut.current ? Math.min(half * 1.28, (room - 28) * 2) / 2 : out / 2;
    const root = document.documentElement.style;
    root.setProperty("--cover-half", `${Math.round(half)}px`);
    root.setProperty("--disc-peek", `${out}px`);
    // no room left for a readable column? then don't show one
    // below this the column is too narrow for "Sony Music" to stay on one
    // line, and a cramped, wrapping label reads worse than no label
    const space = room - 40;
    sideRefs.current.forEach((el, i) => {
      // a la derecha, el disco se come parte del sitio
      if (!el) return;
      const tight = space - (i === 1 ? out - lean : lean) < 130;
      el.style.visibility = tight ? "hidden" : "";
      el.style.opacity = tight ? "0" : "";
    });
  }, []);
  /** la columna que sale sigue un momento en pantalla: al irse no borra la que
   *  ya ha ocupado su sitio */
  const keepSide = (i: number, el: HTMLDivElement | null) => {
    sideRefs.current[i] = el;
    return () => {
      if (sideRefs.current[i] === el) sideRefs.current[i] = null;
    };
  };
  const handleCoverHalfWidth = useCallback(
    (px: number) => {
      coverHalf.current = px;
      fitSides();
    },
    [fitSides],
  );
  /* Al pasar a otro disco el anterior se va antes de que se sepa cómo es el
     nuevo. Se guarda el sitio un momento: si no, todo iría y volvería. */
  const peekGone = useRef<ReturnType<typeof setTimeout>>(undefined);
  const handlePeek = useCallback(
    (share: number) => {
      clearTimeout(peekGone.current);
      const set = () => {
        peek.current = share;
        fitSides();
      };
      if (share) set();
      else peekGone.current = setTimeout(set, 1500);
    },
    [fitSides],
  );
  useEffect(() => () => clearTimeout(peekGone.current), []);

  // lists made by other people that you follow: shown apart in the panel
  const repo = useRepository();
  const [followed, setFollowed] = useState<ListWithRecord[]>([]);
  // the covers that let a kept list wear the same row as one of your own
  const [followedCovers, setFollowedCovers] = useState<Record<string, string[]>>({});
  const loadFollowed = useCallback(() => {
    repo
      .followedLists()
      .then((all) => {
        setFollowed(all);
        if (all.length) {
          repo
            .coversOfLists(all.map((l) => l.id))
            .then(setFollowedCovers)
            .catch(() => {});
        }
      })
      .catch(() => setFollowed([]));
  }, [repo]);
  useEffect(loadFollowed, [loadFollowed]);
  // following happens elsewhere (a record's bridge, a list page), so refresh
  // whenever the panel is opened rather than trusting a stale snapshot
  useEffect(() => {
    if (collectionsOpen) loadFollowed();
  }, [collectionsOpen, loadFollowed]);

  const [saved, setSaved] = useState<SavedList[]>([]);
  // ?lista=<id> opens one straight away, which is what the toast's "Ver" and
  // any shared link need in order to land somewhere rather than near it
  const params = useSearchParams();
  const wanted = params.get("lista");
  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    (async () => {
      const all = await repo.savedLists();
      const found = all.find((l) => l.id === wanted);
      if (!alive || wanted === "deseos") return;
      if (!found) return void toast.show("Ese rack ya no está entre los que guardas.", { tone: "error" });
      const items = await repo.releasesOfList(found.id);
      if (alive) setForeign({ list: found, items });
    })().catch(() => {
      if (alive) toast.show("No hemos podido abrir ese rack. Inténtalo otra vez.", { tone: "error" });
    });
    return () => {
      alive = false;
    };
  }, [wanted, repo, toast]);
  // ?lista=deseos: de una importación de deseos se sale a verlos, no a la colección
  const wishes = wanted === "deseos" && lib.ready ? lib.lists.find((l) => l.kind === "wishlist")?.id : undefined;
  const openList = lib.activate;

  /* ?editar=<id>: «Editar» en la página de un rack llega aquí con ese rack
     delante y su edición abierta — el panel en escritorio, la hoja en el
     teléfono. Se espera a que la biblioteca lo tenga: al aceptar una
     invitación llega un momento después. */
  const askedToEdit = params.get(EDIT_PARAM);
  const [editAsk, setEditAsk] = useState<string | null>(null);
  const editable = Boolean(askedToEdit && measured && lib.ready && lib.lists.some((l) => l.id === askedToEdit));
  const arriveEditing = useRef((_id: string) => {});
  arriveEditing.current = (id) => {
    handleActivateCollection(id);
    setEditAsk(id);
    if (!isPhone) setCollectionsOpen(true);
  };
  useEffect(() => {
    if (!askedToEdit) return;
    const clean = (then: () => void) =>
      leaveLayers(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete(EDIT_PARAM);
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
        then();
      });
    if (editable) return clean(() => arriveEditing.current(askedToEdit));
    // el rack ya no es tuyo, o lo han borrado: se dice, no se espera para siempre
    const t = setTimeout(
      () => clean(() => toast.show("Ese rack ya no está entre los tuyos.", { tone: "error" })),
      8000,
    );
    return () => clearTimeout(t);
  }, [askedToEdit, editable, toast]);
  useEffect(() => {
    if (wishes) openList(wishes);
    // solo al llegar: después manda lo que se elija en la estantería
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wishes]);

  const openForeign = useCallback(
    async (list: SavedList) => {
      setForeign({ list, items: [], loading: true });
      try {
        const items = await repo.releasesOfList(list.id);
        setForeign((cur) => (cur?.list.id === list.id ? { list, items } : cur));
      } catch {
        // no poder leerlo no es que esté vacío: se vuelve a lo tuyo y se dice
        setForeign((cur) => (cur?.list.id === list.id ? null : cur));
        toast.show("No hemos podido abrir ese rack. Inténtalo otra vez.", { tone: "error" });
      }
    },
    [repo, toast],
  );

  const [myProfileId, setMyProfileId] = useState("");
  const [myUsername, setMyUsername] = useState("");
  useEffect(() => {
    repo
      .getCurrentProfile()
      .then((p) => {
        setMyProfileId(p?.id ?? "");
        setMyUsername(p?.username ?? "");
      })
      .catch(() => {});
  }, [repo]);
  useEffect(() => {
    repo
      .savedLists()
      .then(setSaved)
      .catch(() => setSaved([]));
  }, [repo]);

  const [searchOpen, setSearchOpen] = useState(false);
  // scanning is its own errand — you arrive with a sleeve in your hand, not
  // with something to type — so the shelf opens the camera directly
  const [searchScanning, setSearchScanning] = useState(false);
  const openSearch = (scan = false) => {
    setSearchScanning(scan);
    setSearchOpen(true);
  };
  // quien pida el buscador desde dentro de la estantería abre este
  const [searchMode, setSearchMode] = useState<SearchMode>("vinyls");
  useSearchOwner((ask) => {
    setSearchSeed(ask.query ?? "");
    setSearchMode(ask.mode ?? "vinyls");
    openSearch(ask.scan);
  });
  /* ?buscar=<frase>: se vuelve de /entrar (con «atrás» o con su `next`) al
     buscador que se dejó, con la misma frase (F8). La dirección se limpia al
     leerla, pasando por el coordinador de «atrás», para que cerrar el buscador
     o recargar no lo vuelva a abrir. */
  const [searchSeed, setSearchSeed] = useState("");
  const askedFor = params.get(SEARCH_PARAM);
  useEffect(() => {
    const phrase = askedFor?.trim();
    if (!phrase) return;
    leaveLayers(() => {
      const url = new URL(window.location.href);
      url.searchParams.delete(SEARCH_PARAM);
      // sin el estado de Next: así el router se entera y `buscar` deja de estar
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      setSearchSeed(phrase);
      setSearchScanning(false);
      setSearchOpen(true);
    });
  }, [askedFor]);
  /* ?escanear=1: «Escanear un código» desde otra pantalla llega con la cámara
     ya abierta, no a la estantería a buscar el botón. Igual que `buscar`, se
     limpia al leerse. */
  const askedToScan = params.get(SCAN_PARAM);
  useEffect(() => {
    if (!askedToScan) return;
    leaveLayers(() => {
      const url = new URL(window.location.href);
      url.searchParams.delete(SCAN_PARAM);
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      setSearchScanning(true);
      setSearchOpen(true);
    });
  }, [askedToScan]);
  const [open, setOpen] = useState<Vinyl | null>(null);
  /** el disco abierto es tuyo: ni de un rack guardado, ni del de alguien que compartes */
  const openIsYours = Boolean(!foreign && open && lib.own.some((v) => v.id === open.id));
  const [sharing, setSharing] = useState(false);
  const [menuAt, setMenuAt] = useState<MenuAt | null>(null);
  const barMenu = useRef<HTMLButtonElement>(null);
  /* pulsar fuera con el menú abierto cierra el menú, no el disco de detrás. Se
     apunta al bajar el dedo: cuando llega el clic, el menú ya no está */
  const menuWasOpen = useRef(false);
  useEffect(() => {
    const down = () => {
      menuWasOpen.current = menuAt !== null;
    };
    window.addEventListener("pointerdown", down, true);
    return () => window.removeEventListener("pointerdown", down, true);
  }, [menuAt]);
  const [importing, setImporting] = useState(false);
  const { features } = useSocial();
  /** la hoja de compartir los deseos */
  const [givingWishes, setGivingWishes] = useState(false);
  /**
   * Un disco que se abre recién guardado desde el catálogo.
   *
   * Al guardarlo deja de ser una ficha de catálogo y pasa a ser un disco tuyo,
   * así que la pantalla que se enseña es la del disco — no la misma de antes
   * con el botón cambiado — y llega con la hoja de racks puesta, que es la
   * continuación del gesto de guardarlo.
   */
  const [pickOnOpen, setPickOnOpen] = useState(false);
  const openRecord = (v: Vinyl, pick = false) => {
    setPickOnOpen(pick);
    setOpen(v);
  };
  /**
   * El disco que se está yendo, y la lista como estaba con él.
   *
   * De tus datos sale en el acto; la estantería lo conserva hasta que se ha
   * deshecho y todo ha vuelto a su sitio. Sin esto, el siguiente ocupaba su
   * hueco de golpe, con la funda todavía abierta.
   */
  const [leaving, setLeaving] = useState<{
    id: string;
    how: Exit;
    list: Vinyl[];
    from: string;
    settled: boolean;
  } | null>(null);
  const out = useAcquiring(vinilos, activeCollectionId, (v) => handleAcquire(v));
  const onShelf = leaving && leaving.from === activeCollectionId ? leaving.list : out.list;
  const [discOut, setDiscOut] = useState(false); // el vinilo, fuera de su funda
  const [fullyOpen, setFullyOpen] = useState(false); // true after the open animation finishes
  const [active, setActive] = useState<Vinyl | null>(allVinilos[0] ?? null);

  /* lo que tarda en llegar al centro el disco que se acaba de tocar */
  const [trip, setTrip] = useState<{ id: string; ms: number } | null>(null);
  const travel = trip && open?.id === trip.id ? trip.ms : 0;

  // delay the edit overlay until the open animation is done (~1600ms in shelf)
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => setFullyOpen(true), 1600 + travel);
      return () => clearTimeout(t);
    }
    setFullyOpen(false);
  }, [open, travel]);

  // ensure active is always one from the current collection (or first if empty)
  useEffect(() => {
    if (onShelf.length === 0) {
      setActive(null);
      return;
    }
    if (!active || !onShelf.some((v) => v.id === active.id)) {
      setActive(onShelf[0]);
    }
  }, [onShelf, active]);

  // Accepts an updater so operations that chain in the same tick — creating a
  // list and immediately saving a record into it — both see fresh state.
  /** returns the new list's id, so the caller can save into it right away */
  /**
   * Every action confirms itself here, once.
   *
   * These handlers are the single place both the desktop overlays and the phone
   * sheets pass through, so saying it here means saying it exactly once — and
   * the surfaces that had no feedback at all (creating a list, deleting a
   * record) get the same treatment as the ones that did.
   */
  // devuelven si se ha guardado: quien confirma «hecho» espera a saberlo
  const handleRenameCollection = (id: string, name: string) => lib.renameList(id, name);
  const handleDeleteCollection = async (id: string) => {
    const name = lib.lists.find((l) => l.id === id)?.title ?? "Rack";
    const ok = await lib.deleteList(id);
    if (ok) toast.show(`«${name}» borrado`, { media: { icon: ToastIcon.trash } });
    return ok;
  };

  /**
   * Dejar de guardar el rack de otra persona.
   *
   * Está en dos listas (el teléfono lee `saved`, el escritorio `followed`) y
   * sale de las dos ya. Si no se ha guardado, vuelve a las dos y se dice.
   */
  const handleForgetList = async (id: string) => {
    const before = { saved, followed };
    setSaved((prev) => prev.filter((l) => l.id !== id));
    setFollowed((prev) => prev.filter((l) => l.id !== id));
    const putBack = <T extends { id: string }>(now: T[], was: T[]) => {
      const at = was.findIndex((l) => l.id === id);
      if (at < 0 || now.some((l) => l.id === id)) return now;
      return [...now.slice(0, at), was[at], ...now.slice(at)];
    };
    const back = () => {
      setSaved((prev) => putBack(prev, before.saved));
      setFollowed((prev) => putBack(prev, before.followed));
    };
    try {
      await repo.unsaveList(id);
      toast.undo(
        "Ya no guardas ese rack",
        () =>
          void repo.saveList(id).then(back, () => toast.show("No se ha podido deshacer.", { tone: "error" })),
        { media: { icon: ToastIcon.list } },
      );
    } catch {
      back();
      toast.show("No se ha quitado de tu colección.", {
        tone: "error",
        action: { label: "Reintentar", onClick: () => void handleForgetList(id) },
      });
    }
  };

  const handleActivateCollection = (id: string) => {
    // choosing one of yours is how you come back from somebody else's
    setForeign(null);
    // close any open vinyl when switching list so the detail view doesn't
    // linger over a vinyl that no longer exists in the new collection
    if (open) handleClose();
    lib.activate(id);
  };

  // el aviso, con su «Deshacer», sale de useLibrary en todas las escrituras
  const handleAddVinylTo = (colId: string, vinylId: string) => {
    const release = allVinilos.find((v) => v.id === vinylId);
    if (release) void handleSaveToList(release, colId);
  };

  const coverOf = (id: string) => {
    const v = allVinilos.find((x) => x.id === id);
    return v ? coverFor(v) : null;
  };

  const handleRemoveVinylFrom = (listId: string, vinylId: string) => lib.removeFromList(listId, vinylId);
  const handleDeleteVinylPermanently = (vinylId: string) => lib.deleteRelease(vinylId);

  /** el disco abierto que la estantería aún no tiene delante: hasta que llegue,
   *  el que diga ella es el vecino, no uno que se haya elegido */
  const awaited = useRef<string | null>(null);

  /**
   * «Esta es la mía»: cambiar tu disco por otra edición del mismo álbum.
   *
   * La nueva entra en los mismos sitios en los que estaba la vieja, tu copia
   * (nota, estado, precio) se va con ella, y la vieja sale. La ficha abierta
   * pasa a la nueva sin cerrarse. Deshacer devuelve todo como estaba.
   */
  const handleSwapEdition = async (old: Vinyl, next: Vinyl, cover?: string): Promise<boolean> => {
    if (old.id === next.id) return true;
    const oldBefore = membershipOf(old.id);
    const mine = findCollection(resolvedCollections)?.id;
    // solo en tus racks: la vieja sale de los tuyos, y en el de otra persona
    // se quedarían las dos
    const own = new Set(libRef.current.lists.filter((l) => !l.sharedBy).map((l) => l.id));
    const racks = oldBefore.lists.filter((id) => own.has(id));
    const swap = {
      old,
      next,
      targets: racks.length ? racks : mine ? [mine] : [],
      oldBefore,
      nextBefore: membershipOf(next.id),
    };
    const shown = cover ? { ...next, cover } : next;
    // a la vez que la lista: si no, la estantería enseña un momento otro disco
    awaited.current = next.id;
    setOpen(shown);
    const done = await lib.swapEdition(swap);
    if (!done) {
      awaited.current = old.id;
      setOpen((prev) => (prev?.id === next.id ? old : prev));
      return false;
    }
    if (cover) void lib.setCover(next, cover);
    const where = [next.year, countryLabel(next.country)].filter(Boolean).join(" · ");
    const changed = where ? `Ahora es la edición de ${where}` : "Edición cambiada";
    // la nueva ya tenía su nota: que nadie crea que la otra se ha perdido
    toast.undo(done.keptCopy ? `${changed}, con la nota que ya tenía` : changed, () => {
      void (async () => {
        awaited.current = old.id;
        setOpen((prev) => (prev?.id === next.id ? old : prev));
        if (!(await lib.undoSwapEdition(swap, done))) setOpen((prev) => (prev?.id === old.id ? shown : prev));
      })();
    }, { media: { src: coverFor(shown) } });
    return true;
  };

  /** La pantalla abierta enseña el disco que se le pasó, no el que está en la
   *  biblioteca: sin tocar los dos, la portada solo cambiaba al reabrirlo. */
  const handleChangeCover = (v: Vinyl, cover: string) => {
    setOpen((prev) => (prev && prev.id === v.id ? { ...prev, cover } : prev));
    void lib.setCover(v, cover).then((ok) => {
      // el fallo ya lo dice useLibrary, con «Reintentar»
      if (ok) toast.show("Portada cambiada", { media: { src: cover } });
    });
  };

  const handleSetSort = (colId: string, sortBy: SortMode) => void lib.setListSort(colId, sortBy);

  const handleReorderVinyl = (colId: string, fromIdx: number, toIdx: number) =>
    void lib.reorderList(colId, fromIdx, toIdx);

  const handleToggleVinyl = (colId: string, vinylId: string) => {
    // lo último que se pintó, no lo que vio el cierre que llama
    const inList = libRef.current.idsOf(colId).includes(vinylId);
    if (inList) void lib.removeFromList(colId, vinylId);
    else handleAddVinylTo(colId, vinylId);
  };

  /** Save a record — new to the library or already in it — into a list. */
  /** how much of the window the spec sheet takes, and therefore how far the
   *  rack slides: half the width, so the record keeps the other half */
  /**
   * The sheet belongs to the record, not to the session.
   *
   * Leave the record — close it, click through to another sleeve, jump in
   * from the grid — and the sheet goes with it. Without this it stayed open
   * and simply repainted itself with the next record's data, so the shelf sat
   * shoved 25vw to the left around a panel nobody asked to keep, and closing
   * the record left half the window reading the specs of nothing.
   */
  useEffect(() => {
    setSpecsOpen(false);
    setMenuAt(null);
  }, [open?.id]);
  const nothingOpen = !open;
  useEffect(() => {
    if (nothingOpen) setViewing(false);
  }, [nothingOpen]);

  /** hay algo que contar en el panel: la edición o, al menos, las canciones */
  const hasPanel = Boolean(open && (open.discogsId || open.tracklist?.length));
  const shifted = specsOpen && hasPanel;
  const pulled = discOut && !shifted;
  const openId = open?.id;
  useEffect(() => setDiscOut(false), [openId, shifted]);
  useEffect(() => {
    pulledOut.current = pulled;
    fitSides();
  }, [openId, pulled, fitSides]);
  /* los datos esperan a que el disco llegue al centro; si solo vuelven porque
     se ha guardado el vinilo o cerrado la ficha, ya está ahí */
  const wasOpen = useRef(false);
  useEffect(() => {
    wasOpen.current = Boolean(openId);
  }, [openId]);
  const [seen, setSeen] = useState<string | undefined>();
  useEffect(() => {
    if (shifted || pulled) setSeen(openId);
  }, [shifted, pulled, openId]);
  const sideDelay = seen === openId ? 0.3 : 0.45 + travel / 1000;

  /**
   * "Ya lo tengo": the wishlist's exit.
   *
   * One door, not two: it is `handleAddVinylTo` aimed at your collection, so
   * the acknowledgement and its undo are the same ones every other add gets.
   * Saving into the collection is all it takes — owned and wished are
   * mutually exclusive downstream, so the record leaves the wishlist by
   * arriving.
   */
  const handleAcquire = async (v: Vinyl) => {
    const mine = findCollection(resolvedCollections);
    return mine ? handleSaveToList(v, mine.id, { message: "Ya está en tu colección" }) : false;
  };

  // sound is its own concern, in its own hook
  const audio = usePlaybackContext();
  const { nowPlaying, playing } = audio;
  /** el disco que suena, aunque sea por una de sus canciones */
  const soundingId = nowPlaying ? recordIdOf(nowPlaying.id) : undefined;
  const loadingPreview = audio.loading;
  const playPreview = audio.play;
  const shelfRef = useRef<VinylShelfHandle>(null);

  // a record picked in the grid opens once the shelf has mounted
  const pendingOpenRef = useRef<string | null>(null);
  /* cambiar de edición mueve el disco en la lista, y la estantería va por
     puestos: con él abierto, se queda delante de él */
  const listSeen = useRef(vinilos);
  useEffect(() => {
    if (listSeen.current === vinilos) return;
    const idx = openId ? vinilos.findIndex((v) => v.id === openId) : -1;
    if (openId && idx < 0) return; // aún no ha llegado: se mira en la siguiente
    listSeen.current = vinilos;
    if (idx >= 0 && shelfRef.current?.follow(idx)) awaited.current = openId ?? null;
  }, [vinilos, openId]);
  useEffect(() => {
    if (view !== "shelf" || !pendingOpenRef.current) return;
    const id = pendingOpenRef.current;
    pendingOpenRef.current = null;
    const idx = vinilos.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const t = setTimeout(() => {
      shelfRef.current?.goTo(idx);
      setTrip(null);
      setOpen(vinilos[idx]);
      shelfRef.current?.open(idx, true);
    }, 60);
    return () => clearTimeout(t);
  }, [view, vinilos]);

  /** «Sonando»: el disco con el que se ha abierto, o nada */
  const [onStage, setOnStage] = useState<Vinyl | null>(null);
  /* de «Sonando» a la ficha de un disco o de un artista: «atrás» vuelve a ella.
     Se apunta en la entrada del historial que se deja, y se gasta al volver */
  const comingBack = useRef(false);
  useEffect(() => {
    const { sonando, ...state } = window.history.state ?? {};
    if (!sonando) return;
    comingBack.current = true;
    window.history.replaceState(state, "");
  }, []);
  useEffect(() => {
    if (!comingBack.current || vinilos.length === 0) return;
    comingBack.current = false;
    setOnStage(vinilos[0]);
  }, [vinilos]);
  const stepOut = () => window.history.replaceState({ ...window.history.state, sonando: true }, "");
  /* al salir, la estantería vuelve a montarse: se la deja en el disco que sonaba */
  const leaveStage = (last: Vinyl) => {
    setOnStage(null);
    const idx = vinilos.findIndex((x) => x.id === last.id);
    if (view === "shelf" && idx >= 0) setTimeout(() => shelfRef.current?.goTo(idx), 60);
    else if (view === "grid") setReveal({ id: last.id, back: true });
  };

  // en el teléfono «atrás» la cierra, como a cualquier capa
  useBackToClose(isPhone && onStage !== null, () => onStage && leaveStage(onStage));

  const handleVinylClick = useCallback(
    (v: Vinyl) => {
      const idx = vinilos.findIndex((x) => x.id === v.id);
      // mientras uno se va, los puestos de la estantería no son los de la lista
      if (idx < 0 || leaving) return;
      // los tres a la vez: si «el de delante» llega más tarde, por un momento
      // se lee la ficha del que estaba antes
      setTrip({ id: v.id, ms: shelfRef.current?.open(idx) ?? 0 });
      setActive(v);
      setOpen(v);
    },
    [vinilos, leaving],
  );

  /* un disco abierto desde la cuadrícula se cierra en la cuadrícula, donde
     estaba y con el filtro que tenía */
  const fromGridRef = useRef(false);
  const gridGenreRef = useRef<string | null>(null);
  const [reveal, setReveal] = useState<{ id: string; back?: boolean } | null>(null);

  const handleClose = useCallback(() => {
    // closing the detail view doesn't stop the music — only Play does
    if (open && fromGridRef.current) {
      setReveal({ id: open.id, back: true });
      setView("grid");
    }
    fromGridRef.current = false;
    setOpen(null);
    shelfRef.current?.close();
  }, [open]);

  /** El disco que se tiene delante sale de esta lista: quitarlo lo deshace en
   *  polvo, conseguirlo lo sube, y la estantería vuelve sin él. Sin estantería a
   *  la vista (la cuadrícula), sale y ya. */
  const letGo = (v: Vinyl, remove: () => unknown, how: Exit = "dust") => {
    // en el rack de otra persona no se va nada: lo que cambia es lo tuyo
    if (foreign) return void remove();
    const idx = vinilos.findIndex((x) => x.id === v.id);
    const back = fromGridRef.current;
    const going =
      !leaving &&
      idx >= 0 &&
      shelfRef.current?.leave({
        id: v.id,
        idx,
        how,
        // en el teléfono, primero se quita de delante la ficha
        wait: isPhone ? 420 : 0,
        onSettled: () => {
          fromGridRef.current = false;
          if (back) setView("grid");
          setLeaving((now) => now && { ...now, settled: true });
        },
      });
    if (going) setLeaving({ id: v.id, how, list: vinilos, from: activeCollectionId, settled: false });
    const done = remove();
    // el check solo se queda si es verdad: si no se guarda, vuelve en el acto
    if (going && how === "rise")
      void Promise.resolve(done).then((ok) => {
        if (ok !== false) return;
        shelfRef.current?.stay(v.id);
        setLeaving((now) => (now?.id === v.id ? null : now));
        fromGridRef.current = false;
        if (back) setView("grid");
      });
    if (!going) return handleClose();
    setReveal(null);
    setViewing(false);
    setOpen(null);
  };

  /* Se suelta la lista de antes cuando ya no está y todo ha vuelto, o si el
     disco vuelve (Deshacer, o no se ha podido borrar). El tope es por si la
     estantería se ha ido y no hay quien avise. */
  const leftList = useRef(false);
  useEffect(() => {
    if (!leaving) {
      leftList.current = false;
      return;
    }
    const here = vinilos.some((v) => v.id === leaving.id);
    if (!here) leftList.current = true;
    if (leaving.from !== activeCollectionId || (here ? leftList.current : leaving.settled)) return setLeaving(null);
    const t = setTimeout(() => setLeaving(null), 6000);
    return () => clearTimeout(t);
  }, [leaving, vinilos, activeCollectionId]);

  /* Red de seguridad: si el disco abierto deja de estar en la lista por otro
     camino (se quita desde el buscador, desde otra pantalla), la ficha se cierra
     con él. Colgaba de una funda que ya no existe. */
  const openHere = useRef<string | null>(null);
  useEffect(() => {
    if (isPhone || !open || leaving) return;
    if (vinilos.some((v) => v.id === open.id)) openHere.current = open.id;
    const then = openRecordAfter(open.id, vinilos, openHere.current);
    if (then === "close") {
      openHere.current = null;
      handleClose();
    } else if (then === "aside") {
      setOpen(null);
      askRecord(open);
    }
  }, [isPhone, open, leaving, vinilos, handleClose]);

  /** se ha vaciado delante de ti, o ya estaba así al llegar */
  const [emptied, setEmptied] = useState<string | null>(null);
  const filled = useRef<string | null>(null);
  useEffect(() => {
    if (vinilos.length > 0) {
      filled.current = activeCollectionId;
      setEmptied(null);
    } else if (filled.current === activeCollectionId) setEmptied(activeCollectionId);
    else {
      filled.current = null;
      setEmptied(null);
    }
  }, [vinilos.length, activeCollectionId]);

  /* el rótulo es del disco abierto desde el primer momento: la estantería tarda
     un instante en centrarlo, y mientras se leía el título de otro */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // con una hoja encima, todas las teclas son de la hoja
      if (e.defaultPrevented || document.body.dataset.sheetOpen) return;
      // el panel de racks no es una hoja, pero manda igual mientras está
      if (collectionsOpen) {
        if (e.key === "Escape") setCollectionsOpen(false);
        return;
      }
      // Escape closes the topmost thing, not everything: with the sheet out
      // it takes back the half of the window, and the record stays open.
      if (e.key === "Escape" && !searchOpen) {
        if (specsOpen) setSpecsOpen(false);
        else handleClose();
      }
      if ((e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key === "k")) && !searchOpen) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          e.preventDefault();
          setSearchOpen(true);
        }
      }
      // arrows navigate prev/next while a vinyl is opened
      const typing = /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? "");
      if (open && !searchOpen && !typing) {
        if (e.key === "ArrowRight") goNext();
        else if (e.key === "ArrowLeft") goPrev();
      }
      // space toggles play/pause for the active preview
      if (e.code === "Space" && !searchOpen) {
        const el = e.target as HTMLElement;
        const tag = el?.tagName;
        // al que va con el tabulador, el espacio le pulsa el botón en el que está
        const onControl = (tag === "BUTTON" || tag === "A") && el.matches(":focus-visible");
        if (tag !== "INPUT" && tag !== "TEXTAREA" && !onControl) {
          e.preventDefault();
          togglePlay();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleClose, searchOpen, collectionsOpen, open, specsOpen]);

  // Paused and you keep browsing? Then the paused record stops being "yours":
  // the transport re-syncs with the shelf, so Play always means the one in
  // front of you. While it PLAYS, browsing never touches it.
  useEffect(() => {
    if (!nowPlaying || playing || loadingPreview || !audio.pausedByUser) return;
    if (view !== "shelf" || !active || active.id === soundingId) return;
    audio.stop();
  }, [active, nowPlaying, soundingId, playing, loadingPreview, audio, view]);

  // if the record that sounds leaves the current collection, stop. Solo si
  // estaba: lo que se escucha del buscador o viene de otra pantalla sigue
  const soundedHere = useRef<string | null>(null);
  useEffect(() => {
    const here = Boolean(soundingId) && vinilos.some((v) => v.id === soundingId);
    if (here) soundedHere.current = soundingId!;
    else if (soundingId && soundedHere.current === soundingId) {
      soundedHere.current = null;
      audio.stop();
    }
  }, [vinilos, soundingId, audio]);

  // The transport always acts on one record: the one centred in the shelf, or
  // — in the grid, where nothing is "in front" — the one that sounds.
  const transportTarget = view === "grid" ? nowPlaying ?? vinilos[0] ?? null : active;
  const activeIsSounding =
    playing && !!transportTarget && soundingId === recordIdOf(transportTarget.id);
  // you scrolled away from what's sounding: the two actions (pause THAT one /
  // play THIS one) stop being the same action, so the transport splits in two
  const soundingElsewhere =
    view === "shelf" && !!nowPlaying && soundingId !== active?.id;
  // A skip moves the shelf AND the playback, so they are briefly out of sync
  // while the shelf travels. Waiting a beat before showing the extra control
  // keeps it from blinking on every Next/Previous.
  const [showSounding, setShowSounding] = useState(false);
  useEffect(() => {
    if (!soundingElsewhere) {
      setShowSounding(false);
      return;
    }
    const t = setTimeout(() => setShowSounding(true), 500);
    return () => clearTimeout(t);
  }, [soundingElsewhere]);

  /** the small satellite: pause or resume whatever is sounding elsewhere */
  const toggleSounding = () => audio.toggleCurrent();

  /** the main circle: the music's play/pause, or start the record in front */
  const toggleTransport = () => {
    if (nowPlaying) audio.toggleCurrent();
    else audio.toggle(transportTarget);
  };

  // si lo que suena es una canción de este disco, el espacio la pausa a ella
  const togglePlay = () =>
    nowPlaying && transportTarget && soundingId === recordIdOf(transportTarget.id)
      ? audio.toggleCurrent()
      : audio.toggle(transportTarget);

  // Transport skip: plays the record next to the one that SOUNDS (falling back
  // to the one on screen if nothing has played yet), and brings the shelf along
  // so what you see is what you hear. Records without a preview are stepped
  // over — a skip that lands on silence isn't a skip.
  const skip = (dir: 1 | -1) => {
    const N = vinilos.length;
    if (N === 0) return;
    const from = nowPlaying ?? transportTarget ?? active;
    const fromIdx = from ? vinilos.findIndex((v) => v.id === recordIdOf(from.id)) : -1;
    for (let step = 1; step <= N; step++) {
      const idx = ((fromIdx + dir * step) % N + N) % N;
      const candidate = vinilos[idx];
      if (!candidate.previewUrl) continue;
      shelfRef.current?.goTo(idx);
      playPreview(candidate);
      return;
    }
  };

  // which chrome this session gets; read here because the effect below is
  // desktop-only behaviour, not just desktop-only rendering

  /**
   * While opened, the side panel follows the centred record.
   *
   * Desktop only, and the reason is the whole bug it caused: there, opening a
   * sleeve also brings it to the middle, so "what is open" and "what is
   * centred" are the same record and this only keeps them together while you
   * step through with the arrows. On a phone you tap a sleeve without turning
   * the wheel — and this effect then replaced what you had just chosen with
   * whatever happened to be in the middle. Every record you tapped opened the
   * same one.
   */
  useEffect(() => {
    if (isPhone) return;
    if (awaited.current && open?.id === awaited.current && active?.id !== awaited.current) return;
    awaited.current = null;
    if (open && active && open.id !== active.id) setOpen(active);
  }, [active, open, isPhone]);

  const goPrev = () => skip(-1);
  const goNext = () => skip(1);

  /**
   * The fork.
   *
   * Not a breakpoint that rearranges this layout — a different implementation
   * of the same screen. The 3D shelf, the flanking metadata columns and the
   * three-corner transport are a desktop composition; a phone gets a crate you
   * flick through and a sheet you throw away, built from the same data and the
   * same actions. Deciding here, at the top, is what keeps either version from
   * carrying dead code for the other.
   */

  /**
   * Nothing is drawn until we know which machine this is.
   *
   * `useDevice` answers "desktop" on the server and corrects itself on mount,
   * which is harmless for styling and expensive here: rendering the desktop
   * branch for one frame would fetch the desktop chunk on a phone, and then
   * the phone chunk immediately after.
   *
   * What fills that frame is the opening screen, not a bare `main`: the bare
   * one was black, and on a slow phone the "one frame" lasted a second. It is
   * the same screen the server painted, wrapped so that it is the very element
   * the phone branch keeps on screen — the mark does not restart its turn.
   */
  // Y solo en frío: al llegar desde otra pestaña, el fondo sin la marca, como
  // en `loading.tsx` (F8). En frío sigue siendo el mismo elemento de antes.
  if (!measured)
    return isColdStartOn(here) ? <><BootScreen /></> : <ShelfLoading path={here} />;

  if (isPhone) {
    return (
      <>
        {/* The app builds behind this and the screen lifts onto a finished
            shelf. Rendered last so it covers everything, and only until the
            first launch of the session has settled — see BootScreen. */}
        {bootVisible && <BootScreen leaving={booted} />}
        {/* tapada pero montada: al cerrar «Sonando» todo sigue donde estaba */}
        <div inert={onStage !== null}>
        <MobileShelf
          paused={onStage !== null}
          shelfRef={shelfRef}
          onSonando={(front) => {
            audio.stop();
            setOnStage(vinilos.find((v) => v.id === soundingId) ?? front ?? vinilos[0]);
          }}
          vinilos={onShelf}
          allVinilos={allVinilos}
          mine={mineAll}
          editAsk={editAsk}
          onEditAsked={() => setEditAsk(null)}
          collections={resolvedCollections}
          activeListId={activeCollectionId}
          // a kept list open on the shelf names itself, and says whose it is
          activeName={foreign ? foreign.list.title : activeCollection?.name ?? "Mi Colección"}
          savedLists={saved}
          isPlaying={playing}
          onOpen={setOpen}
          onActivate={handleActivateCollection}
          onSearch={(scan) => openSearch(scan)}
          onPlay={(v) => (soundingId === v.id ? audio.toggleCurrent() : playPreview(v))}
          onCreateList={handleCreateCollection}
          onRenameList={handleRenameCollection}
          onDeleteList={handleDeleteCollection}
          onSetSort={handleSetSort}
          onSetVisibility={lib.setListVisibility}
          visibilityOf={(id) => lib.lists.find((l) => l.id === id)?.visibility ?? "public"}
          myId={myProfileId}
          // the handler already confirms it, with the same undo a swipe deserves
          onRemoveFromList={(v) => handleRemoveVinylFrom(activeCollectionId, v.id)}
          onOpenSaved={(l) => void openForeign(l)}
          onRemoveRecordFromList={(listId, vinylId) => void lib.removeFromList(listId, vinylId)}
          onDeleteRecord={(vinylId) => void handleDeleteVinylPermanently(vinylId)}
          onAddRecord={(listId, v) => void handleSaveToList(v, listId)}
          // un rack nuevo con sus discos: lo dice una vez el del rack
          onAddRecordToList={(listId, v) => handleSaveToList(v, listId, { quiet: true })}
          onAcquire={handleAcquire}
          loading={!lib.ready || Boolean(foreign?.loading)}
          readOnly={readOnly}
          onUnsaveList={(id) => void handleForgetList(id)}
        />
        </div>

        {/* por encima de la barra de pestañas, y sin arrastrar lo de debajo */}
        {onStage && (
          <div className="fixed inset-0 z-[60] touch-none">
            <Sonando vinyl={onStage} vinilos={vinilos} onClose={leaveStage} onLeave={stepOut} />
          </div>
        )}

        <RecordSheet
          vinyl={open}
          onClose={() => setOpen(null)}
          collections={resolvedCollections}
          activeListId={activeCollectionId}
          playing={playing && soundingId === open?.id}
          onTogglePlay={(v) => (soundingId === v.id ? audio.toggleCurrent() : playPreview(v))}
          onAddTo={(listId, v) => handleSaveToList(v, listId)}
          onRemoveFromList={(listId, v) => void lib.removeFromList(listId, v.id)}
          onCreateList={handleCreateCollection}
          // the save sheet draws each rack with a record from inside it
          coverOf={coverOf}
          onDelete={(v) => letGo(v, () => handleDeleteVinylPermanently(v.id))}
          pickOnOpen={pickOnOpen}
          canEdit={openIsYours}
          onSwapEdition={openIsYours ? handleSwapEdition : undefined}
          onChangeCover={openIsYours ? handleChangeCover : undefined}
        />

        <MobileSearch
          open={searchOpen}
          autoScan={searchScanning}
          initialQuery={searchSeed}
          initialMode={searchMode}
          onClose={() => {
            setSearchOpen(false);
            setSearchScanning(false);
            setSearchSeed("");
            setSearchMode("vinyls");
          }}
          collections={resolvedCollections}
          activeCollectionId={activeCollectionId}
          allVinilos={allVinilos}
          localVinilos={mineAll}
          onJumpTo={openRecord}
          onCreateList={handleCreateCollection}
          readLibrary={readLibrary}
          onSaveToList={handleSaveToList}
          onRemoveFromList={(vinylId, listId) => void lib.removeFromList(listId, vinylId)}
          onUndoAdd={handleUndoAdd}
          onDeleteVinyl={handleDeleteVinylPermanently}
        />
      </>
    );
  }

  // en lugar de la estantería y no encima: puede estar horas puesta, y dibujar
  // en 3D lo que no se ve es calor y batería
  if (onStage) return <Sonando vinyl={onStage} vinilos={vinilos} onClose={leaveStage} onLeave={stepOut} />;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-ink text-paper">
      {/* loading card — fades out when hydrated */}
      <div
        /**
         * Out of focus on the way out, like everything else.
         *
         * The loader used to cross-fade on opacity alone while the shelf
         * behind it was already sharp — two different vocabularies for the
         * same half-second. Blurring it as it leaves makes the hand-off read
         * as one movement: the wait dissolves and the room comes into focus.
         */
        className={`absolute inset-0 z-50 flex items-center justify-center bg-ink transition-[opacity,filter] duration-700 ease-out ${
          hydrated ? "pointer-events-none opacity-0 blur-md" : "opacity-100 blur-0"
        }`}
      >
        {/* The mark, turning. This used to be a 320px card with a fake
            system readout in it — "Sistema · v0.1", "Cargando ficheros", a
            progress bar measuring nothing. It was set dressing pretending to
            be information, and it was the first thing anybody saw. */}
        <Loading size={64} label="Cargando la colección" />
      </div>

      {/* everything else fades IN when hydrated, and fades briefly on
          collection change for a smooth swap */}
      <div
        className={`transition-opacity duration-500 ${
          !hydrated || collectionFading ? "opacity-0" : "opacity-100"
        }`}
      >
      {/* the light the open record throws on the room. Outside the stage: a
          lamp belongs to the ceiling, not to the thing under it, so it stays
          put when the spec sheet slides everything left. */}
      <CoverGlow vinyl={view === "shelf" ? open : null} />

      {/**
       * The stage: the rack and everything welded to the centred sleeve.
       *
       * It slides left as one piece when the spec sheet opens, because the
       * sleeve, the facts flanking it and the controls under it are one
       * object — moving the artwork and leaving its own labels behind would
       * read as the page coming apart. The chrome (the bar, the transport,
       * the corner that opens your racks) is NOT in here: it belongs to the
       * window, not to the record, and furniture that slides when a panel
       * opens is furniture nobody trusts.
       *
       * `transform: none` while closed on purpose — a permanent translate
       * would make this a stacking context for good, and the layering of the
       * pieces inside it against the top bar is load-bearing.
       */}
      <div
        className="absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ transform: shifted ? `translateX(calc(${PANEL} / -2))` : undefined }}
      >
      <div
        className="shelf-pair absolute inset-0"
        data-open={(open && view === "shelf") || undefined}
        data-out={(open && view === "shelf" && pulled) || undefined}
      >
      {onShelf.length > 0 && view === "shelf" && (
        <div className="shelf-canvas absolute inset-0">
        <VinylShelf
          handleRef={shelfRef}
          vinilos={onShelf}
          onOpen={handleVinylClick}
          onActiveChange={setActive}
          onCoverHalfWidth={handleCoverHalfWidth}
          // no 3D on this machine: the same records, in the grid
          onUnavailable={() => setView("grid")}
        />
        </div>
      )}

      {/* encima de su funda, y se va con ella */}
      {leaving?.how === "rise" && view === "shelf" && (
        <div
          key={`acquired-${leaving.id}`}
          className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
          style={{ width: "calc(var(--cover-half, 21vw) * 2)", height: "calc(var(--cover-half, 21vw) * 2)" }}
        >
          <Acquired moves />
        </div>
      )}

      {onShelf.length > 0 && view === "grid" && (
        <VinylGrid
          vinilos={onShelf}
          onAcquire={onWishes ? out.acquire : undefined}
          acquired={out.ids}
          activeId={active?.id}
          playingId={soundingId}
          isPlaying={playing}
          genreRef={gridGenreRef}
          reveal={reveal}
          onPlay={(v: Vinyl) => {
            if (soundingId === v.id) togglePlay();
            else playPreview(v);
          }}
          onSelect={(v) => {
            // jump back to the 3D shelf with that record centred + opened
            pendingOpenRef.current = v.id;
            fromGridRef.current = true;
            setActive(v);
            setView("shelf");
          }}
        />
      )}

      {/* invisible backdrop while opened — click anywhere outside the vinyl closes */}
      {open && view === "shelf" && (
        <div
          onClick={() => !menuWasOpen.current && handleClose()}
          className="absolute inset-0 z-10"
          aria-hidden
        />
      )}

      <AnimatePresence>
      {open && fullyOpen && view === "shelf" && (
        <ShelfDisc
          key={`disc-${open.id}`}
          discogsId={open.discogsId}
          cover={coverFor(open)}
          title={open.title}
          artist={cleanArtist(open.artist)}
          out={pulled}
          onToggle={() => setDiscOut((v) => !v)}
          onPeek={handlePeek}
        />
      )}
      </AnimatePresence>

      {/**
       * Side info that flanks the centred vinyl when opened — placed at the
       * far edges of the viewport so it sits on the black background, never
       * on top of the vinyl.
       *
       * Gated on the shelf as well as on `open`, and that is not belt and
       * braces. Everything in here is positioned against a sleeve that only
       * exists in the 3D view: the two columns of facts hang off
       * `--cover-half`, the exit sits at 85% of the window, the edit pencil
       * floats over artwork. Switch to the grid with a record open and all of
       * it stayed on screen, anchored to a cover that was no longer there —
       * facts printed across the thumbnails, a floating "añadir a mi
       * colección", a pencil in the corner of nothing.
       */}
      <AnimatePresence>
        {open && view === "shelf" && (
          /* containers are bounded so they NEVER cross the vinyl on screen.
              vinyl occupies the central ~42% horizontally → reserve 29% for each side. */
          <motion.div
            key={`l-${open.id}`}
            initial={{ opacity: 0, x: -10 }}
            /* Gone while the sheet is out. The three facts live in the gutter
               beside the sleeve, and after the slide that gutter is 4vw wide
               on one side and underneath the panel on the other. The sheet
               says all of this and more anyway. */
            animate={{ opacity: shifted ? 0 : 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: shifted ? 0.2 : 0.5, delay: shifted ? 0 : sideDelay }}
            style={{ right: "calc(50% + var(--cover-half, 21vw) + 32px)" }}
            className="pointer-events-none absolute left-6 top-[42%] -translate-y-1/2 z-10 text-right text-paper/80"
          >
            <div ref={(el) => keepSide(0, el)} data-side="left" className="shelf-side">
              <Field label="Artista" value={cleanArtist(open.artist)} href={artistHref(open.artist)} />
              <Field label="Año" value={String(open.year)} />
              <Field label="Género" value={genreLabel(open.genre) ?? open.genre} />
            </div>
          </motion.div>
        )}
        {open && view === "shelf" && (
          <motion.div
            key={`r-${open.id}`}
            initial={{ opacity: 0, x: 10 }}
            /* con el disco fuera de la funda, además, los taparía él */
            animate={{ opacity: shifted || pulled ? 0 : 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: shifted || pulled ? 0.25 : 0.5, delay: shifted || pulled ? 0 : sideDelay }}
            style={{ left: "calc(50% + var(--cover-half, 21vw) + 32px)" }}
            className="pointer-events-none absolute right-6 top-[42%] z-10 -translate-y-1/2 text-left text-paper/80"
          >
            <div ref={(el) => keepSide(1, el)} data-side="right" className="shelf-side">
              <Field label="Sello" value={open.label} />
              <Field label="País" value={countryLabel(open.country) ?? open.country} />
              <Field label="Canciones" value={String(open.tracklist.length)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {open && view === "shelf" && (
        <>
          {/**
           * The record's own column: what it can do, and the way out.
           *
           * They were two absolutely-positioned elements at 78% and 85% of
           * the window, which is not a relationship — it is two numbers that
           * happen to be near each other on one screen size and drift apart
           * on every other. One stack, one gap, and they stay a pair.
           *
           */}
          {fullyOpen && (
            <div className="shelf-pair-centre pointer-events-none absolute inset-0 z-30">
            <motion.div
              initial={{ opacity: 0, x: "-50%", y: -4 }}
              animate={{ opacity: 1, x: "-50%", y: 0 }}
              transition={{ duration: 0.4 }}
              /**
               * Above the edit overlay, not level with it.
               *
               * That overlay is an invisible full-cover sensor at z-20, and it
               * comes later in the DOM — so at the same z it painted on top of
               * this column and swallowed every press. The button looked
               * perfectly normal and did nothing, which is the worst way for a
               * control to fail.
               */
              /* justo debajo de la funda, mida lo que mida: al 78 % de la
                 ventana caía encima de ella en las pantallas altas */
              style={{ top: "calc(50% + var(--cover-half, 21vw) + var(--sleeve-gap, 16px))" }}
              className="pointer-events-auto absolute left-1/2 [@media(max-height:800px)]:[--sleeve-gap:8px] flex items-center gap-2"
            >
              {/* In a capsule, so it reads as a control rather than as one
                  more caption under the sleeve — the record already has three
                  lines of type stacked over it and a fourth in the same voice
                  was scenery. Filled while the sheet is out: the button is
                  also the tell for which of the two states you are in. */}
              {hasPanel && (
                <button
                  onClick={() => setSpecsOpen((v) => !v)}
                  aria-expanded={specsOpen}
                  /* Glass, not an outline. The sleeve reaches almost to the
                     foot of the window, so these two sit ON the artwork
                     whatever we do — and a hairline capsule over a photograph
                     is a wireframe, legible on a dark cover and gone on a
                     bright one. The app's rule for anything floating over a
                     cover applies here like everywhere else. */
                  className={`pressable hit flex h-9 items-center whitespace-nowrap rounded-full px-4 label backdrop-blur-xl transition ${
                    specsOpen
                      ? "bg-paper text-ink"
                      : "bg-paper/[0.14] text-paper/90 hover:bg-paper/25"
                  }`}
                >
                  Ficha
                </button>
              )}
              <button
                onClick={() => setSharing(true)}
                aria-label="Compartir"
                className={`${ROUND} ${GLASS}`}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <path
                    d="M8 10V2.4 M5 5.2 L8 2.2 L11 5.2 M3.4 8.6v3.8a1.2 1.2 0 0 0 1.2 1.2h6.8a1.2 1.2 0 0 0 1.2-1.2V8.6"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <button
                ref={barMenu}
                onClick={() => setMenuAt((at) => (at === "bar" ? null : "bar"))}
                aria-label={`Opciones de ${open.title}`}
                aria-haspopup
                aria-expanded={menuAt === "bar"}
                className={`${ROUND} ${menuAt === "bar" ? "bg-paper text-ink" : GLASS}`}
              >
                <Dots />
              </button>
              <button
                onClick={handleClose}
                aria-label="Cerrar el disco"
                className={`${ROUND} ${GLASS}`}
              >
                <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
                  <path
                    d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </motion.div>
            </div>
          )}

          {fullyOpen && (
            <VinylEditOverlay
              vinyl={open}
              menuAt={menuAt}
              onMenu={setMenuAt}
              barButton={barMenu}
              collections={resolvedCollections}
              activeCollectionId={foreign ? "" : activeCollectionId}
              isInWishlist={!foreign && activeListKind === "wishlist"}
              coverOf={coverOf}
              onAddTo={(cid) => {
                // el disco abierto y no su id: el de un rack ajeno no está en lo tuyo
                const add = () => handleSaveToList(open, cid);
                const to = lib.lists.find((l) => l.id === cid);
                // a deseos sale de la colección y de los racks: de este también
                if (to?.kind === "wishlist") letGo(open, add);
                // y a un rack tuyo sale de deseos: ya lo tienes
                else if (onWishes && !to?.sharedBy) letGo(open, add, "rise");
                else void add();
              }}
              onMoveToCollection={() => letGo(open, () => handleAcquire(open), "rise")}
              onRemoveFrom={(cid) => {
                const remove = () => handleRemoveVinylFrom(cid, open.id);
                // si sale del rack que se está viendo, aquí ya no pinta nada
                if (cid === activeCollectionId) letGo(open, remove);
                else void remove();
              }}
              onCreateList={handleCreateCollection}
              onDelete={() => {
                letGo(open, () => handleDeleteVinylPermanently(open.id));
              }}
              onCover={() => setCoversFor(open)}
              onEdition={() => setEditionsFor(open)}
            />
          )}
        </>
      )}
      </div>
      </div>

      {/* la ficha, en media ventana (record/RecordPanel) */}
      <AnimatePresence>
        {shifted && open && (
          <RecordPanel key={`specs-${open.id}`} label="Ficha del disco: canciones y edición" onClose={() => setSpecsOpen(false)}>
            <div className="space-y-2.5">
              <ArtistCard
                artist={open.artist}
                discogsId={open.discogsId}
                cover={coverFor(open)}
                owned={
                  foreign
                    ? 0
                    : lib.releases.filter(
                        (v) =>
                          artistSlug(v.artist) === artistSlug(open.artist) &&
                          !isWished(resolvedCollections, v.id),
                      ).length
                }
              />
              {/* antes que las canciones: de aquí se va a otra gente y a sus racks */}
              <Card>
                <RecordThreads source={open} onOpen={setPassing} />
              </Card>
              <Tracklist vinyl={open} spread />
              <RecordSpecsContent discogsId={open.discogsId} open />
            </div>
            {/* lo tuyo, debajo de lo del catálogo, igual que en el teléfono */}
            {!foreign &&
              resolvedCollections.some((c) => c.vinylIds.includes(open.id)) &&
              !isWished(resolvedCollections, open.id) && (
                <div className="mt-2.5">
                  <CopyCard releaseSlug={open.id} onChangeEdition={() => setEditionsFor(open)} />
                </div>
              )}
          </RecordPanel>
        )}
      </AnimatePresence>

      {/* un disco de un rack ajeno, abierto desde el panel */}
      {passing && <AnyRecordSheet vinyl={passing} onClose={() => setPassing(null)} />}

      <RecordSheet
        vinyl={viewing ? open : null}
        steps={stepsIn(vinilos, open?.id, handleVinylClick)}
        onClose={() => setViewing(false)}
        collections={resolvedCollections}
        activeListId={activeCollectionId}
        playing={playing && soundingId === open?.id}
        onTogglePlay={(v) => (soundingId === v.id ? audio.toggleCurrent() : playPreview(v))}
        onAddTo={(listId, v) => handleSaveToList(v, listId)}
        onRemoveFromList={(listId, v) => void lib.removeFromList(listId, v.id)}
        coverOf={coverOf}
        onCreateList={handleCreateCollection}
        onDelete={(v) => {
          letGo(v, () => handleDeleteVinylPermanently(v.id));
        }}
        canEdit={openIsYours}
        onSwapEdition={openIsYours ? handleSwapEdition : undefined}
        onChangeCover={openIsYours ? handleChangeCover : undefined}
      />

      {open && (
        <ShareSheet
          key={`share-${open.id}`}
          open={sharing}
          onClose={() => setSharing(false)}
          image={`/api/share/record?slug=${encodeURIComponent(open.id)}`}
          link={publicUrl(`/disco/${open.id}`)}
          title={`${open.title} — ${open.artist}`}
          filename={`${open.id}.png`}
          thing={{
            subject: { releaseId: open.id },
            title: open.title,
            subtitle: cleanArtist(open.artist),
            cover: coverFor(open),
          }}
        />
      )}

      {editionsFor && (
        <EditionsSheet
          open
          onClose={() => setEditionsFor(null)}
          vinyl={editionsFor}
          onChoose={(next, cover) => handleSwapEdition(editionsFor, next, cover)}
        />
      )}

      {coversFor && (
        <CoverPicker
          open
          onClose={() => setCoversFor(null)}
          vinyl={coversFor}
          onChoose={(cover) => handleChangeCover(coversFor, cover)}
        />
      )}

      {/* la barra es transparente para flotar sobre la estantería; en la
          cuadrícula las portadas pasan por debajo y no se leía */}
      {view === "grid" && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-24 bg-gradient-to-b from-ink via-ink/85 to-transparent" />
      )}

      {/* the shared bar, with the shelf's own controls in the same row */}
      <TopNav
        transparent
        // Scanning used to sit here as its own control, and search as a second
        // button in this row. Search is now the bar's own, in the same corner
        // on every screen; the shelf only says what search means here.
        onSearch={() => openSearch()}
        typeToSearch={hydrated && !searchOpen && !collectionsOpen}
        right={
          <div className="flex items-center gap-5">
          {/* view switch: 3D shelf ↔ grid */}
          <div className="flex items-center border border-paper/20">
            {(["shelf", "grid"] as const).map((v) => (
              <button
                key={v}
                onClick={() => {
                  // leaving the rack leaves the record: the grid is a way of
                  // looking at the whole list, not a backdrop for one sleeve
                  fromGridRef.current = false;
                  setReveal(null);
                  if (v !== view) handleClose();
                  setView(v);
                }}
                aria-label={v === "shelf" ? "Vista estantería" : "Vista cuadrícula"}
                aria-pressed={view === v}
                className={`hit-y flex h-[26px] w-[30px] items-center justify-center transition ${
                  view === v
                    ? "bg-paper/90 text-ink"
                    : "text-paper/50 hover:text-paper"
                }`}
              >
                {v === "shelf" ? (
                  /**
                   * Three sleeves stood on edge — the rack, seen from where
                   * you stand at it. The phone gets a different mark for the
                   * same view because it IS a different view: there the
                   * records lie in a pile you look down on, and drawing them
                   * upright would describe a screen that does not exist on
                   * that device.
                   */
                  <svg width="12" height="12" viewBox="0 0 83 83" fill="none">
                    <rect width="22.33" height="83" fill="currentColor" />
                    <rect x="30.33" width="22.33" height="83" fill="currentColor" />
                    <rect x="60.67" width="22.33" height="83" fill="currentColor" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path
                      d="M1 1h4v4H1zM7 1h4v4H7zM1 7h4v4H1zM7 7h4v4H7z"
                      fill="currentColor"
                    />
                  </svg>
                )}
              </button>
            ))}
            {vinilos.length > 0 && (
              <button
                onClick={() => {
                  const pick =
                    vinilos.find((v) => v.id === soundingId) ?? open ?? active ?? vinilos[0];
                  audio.stop();
                  handleClose();
                  setOnStage(pick);
                }}
                aria-label="Sonando"
                title="Sonando"
                className="hit-y flex h-[26px] w-[30px] items-center justify-center text-paper/50 transition hover:text-paper"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M1 7.5v3M4.33 2v8.5M7.66 5v5.5M11 3.5v7" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              </button>
            )}
          </div>
          </div>
        }
      />

      {/* El título, en dos sitios: grande sobre la estantería, y apoyado en la
          funda con el disco abierto. No viaja de uno a otro, porque la funda
          pasa justo por en medio al girar: se apaga antes de que llegue y
          aparece donde toca cuando ya ha pasado. */}
      <AnimatePresence>
        {active && !open && !leaving && view === "shelf" && (
          <motion.div
            key="caption-shelf"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.4, delay: wasOpen.current ? 1.4 : 0, ease: "easeOut" } }}
            exit={{ opacity: 0, transition: { duration: 0.18, ease: "easeOut" } }}
            className="pointer-events-none absolute inset-x-0 top-[18%] z-10 px-6 text-center"
          >
            <div className="label text-paper/50">
              {genreLabel(active.genre)} · {active.year}
            </div>
            <h1 className="mt-2 text-4xl font-medium leading-none text-paper md:text-5xl md:leading-none">
              {active.title}
            </h1>
            <div className="mt-2 text-[13px] text-paper/60">{active.artist}</div>
          </motion.div>
        )}
        {open && view === "shelf" && (
          <motion.div
            // por el álbum: cambiar de edición no apaga el título
            key={`caption-${open.artist}-${open.title}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.4, delay: 0.95 + travel / 1000, ease: "easeOut" } }}
            exit={{ opacity: 0, transition: { duration: 0.18, ease: "easeOut" } }}
            className="pointer-events-none absolute inset-0 z-10"
          >
            {/* Se apoya en el borde de arriba de la funda, que es lo que nunca se
                mueve respecto a él, y hace el mismo viaje que ella cuando la
                ficha ocupa media ventana. */}
            <div
              style={{
                top: "calc(50% - var(--cover-half, 21vw) - 12px)",
                transform: `translate(${shifted ? `calc(${PANEL} / -2)` : "0px"}, -100%)`,
              }}
              className="absolute inset-x-0 flex flex-col items-center text-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            >
              {/* en una línea: en dos subiría hasta la barra */}
              <div className="px-6" style={{ maxWidth: shifted ? `calc(100vw - ${PANEL})` : "60vw" }}>
                {/* en una ventana baja no cabe entre la barra y la funda, y ya está al lado */}
                <div className="label text-paper/50 [@media(max-height:800px)]:hidden">
                  {genreLabel(open.genre)} · {open.year}
                </div>
                <h1 className="mt-2 truncate text-2xl font-medium leading-tight text-paper md:text-3xl md:leading-tight">
                  {open.title}
                </h1>
              </div>

              {/* quién más lo tiene. El sitio se guarda desde el principio: la
                  respuesta llega después, y el título no puede dar un salto */}
              <div className="h-9">
                {fullyOpen && (
                  <CommunityLine source={open} onOpen={() => setViewing(true)} />
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* subtle bottom gradient to improve readability of the bottom UI */}
      {/* con un disco abierto, más bajo: si no, apaga los botones de la funda */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-ink via-ink/60 to-transparent ${open ? "h-20" : "h-48"}`}
      />

      {/* bottom-left: the whole block opens the lists panel. The old circular
          switcher cycled lists blindly and was too faint to read as a control. */}
      <div
        inert={shifted}
        className={`absolute bottom-0 left-0 z-20 flex items-center gap-5 px-8 py-6 transition-opacity duration-300 ${shifted ? "opacity-0" : ""}`}
      >
        <button
          onClick={() => setCollectionsOpen(true)}
          aria-label="Abrir racks"
          className="group flex items-center gap-3 text-left"
        >
          {/* Somebody else's list wears their face here; yours wears the
              lists icon. It is the same control either way — it opens the
              panel — but the corner has to answer "whose shelf am I looking
              at" without being asked, because in 3D nothing else does. */}
          {foreign ? (
            <span className="relative shrink-0">
              <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-paper/10 mono text-[12px] text-paper/60">
                {foreign.list.owner.avatarUrl ? (
                  <RetryImg src={foreign.list.owner.avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  foreign.list.owner.displayName.slice(0, 2).toUpperCase()
                )}
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#151515] ring-[1.5px] ring-ink">
                <svg width="9" height="9" viewBox="0 0 20 20" fill="none" aria-hidden className="text-paper/70">
                  <circle cx="10" cy="6.6" r="3" stroke="currentColor" strokeWidth="2" />
                  <path d="M4.2 16.6 C4.8 13.5 7.1 11.8 10 11.8 C12.9 11.8 15.2 13.5 15.8 16.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </span>
            </span>
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-paper/25 text-paper/60 transition group-hover:border-paper/70 group-hover:text-paper">
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path
                  d="M2 3.5 H12 M2 7 H12 M2 10.5 H8"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          )}
          <span>
            <span className="block text-[20px] font-medium leading-none text-paper">
              {foreign ? foreign.list.title : activeCollection?.name ?? "Mi Colección"}
            </span>
            <span className="mt-1.5 block label text-paper/50 transition group-hover:text-paper/75">
              {foreign ? `de ${foreign.list.owner.displayName} · ` : ""}
              {vinilos.length} {vinilos.length === 1 ? "disco" : "discos"}
            </span>
          </span>
        </button>
        {/* con un disco abierto, «Compartir» es el del disco */}
        {onWishes && features?.wishSharing && !(open && view === "shelf") && (
          <Button size="sm" onClick={() => setGivingWishes(true)}>
            Compartir
          </Button>
        )}
      </div>

      {/* bottom-center: controls — the main button is the music's play/pause;
          the satellite plays the record you're looking at.
          Everything here animates with CSS transforms on purpose: the 3D shelf
          owns the main thread, and JS-driven tweens stuttered against it. */}
      {/* con la ficha técnica fuera se va con el disco a la mitad libre: en el
          centro, el panel le cortaba el botón por la mitad */}
      <div
        style={{ left: shifted ? `calc(50% - ${PANEL} / 2)` : "50%" }}
        className="pointer-events-none absolute bottom-0 z-20 -translate-x-1/2 py-7 transition-[left] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
      >
        <div
          // sin discos no hay nada que pasar ni que poner
          inert={onShelf.length === 0 && !nowPlaying}
          className={`pointer-events-auto relative flex items-center gap-10 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            onShelf.length === 0 && !nowPlaying ? "opacity-0" : ""
          } ${
            showSounding ? "-translate-x-[29px]" : "translate-x-0"
          }`}
        >
          <button
            onClick={goPrev}
            className="hit -m-3 p-3 text-paper/70 hover:text-paper transition"
            aria-label="Anterior"
          >
            <Skip dir="prev" />
          </button>

          {/* play / pause of what sounds */}
          <button
            onClick={toggleTransport}
            disabled={!nowPlaying && !transportTarget?.previewUrl}
            title={playing ? "Pausar" : "Reproducir"}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-paper/30 text-paper hover:border-paper/80 transition disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label={playing ? "Pausar" : "Reproducir"}
          >
            {playing ? (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <rect x="3" y="2" width="3" height="10" fill="currentColor" />
                <rect x="8" y="2" width="3" height="10" fill="currentColor" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 2 L12 7 L3 12 Z" fill="currentColor" />
              </svg>
            )}
          </button>

          {/* play THIS record. Always mounted so its cover is decoded long
              before it shows — mounting it on demand made the artwork pop in. */}
          {/* the wrapper must never take clicks: it overlaps the Next arrow,
              and while the button was hidden it silently ate them */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 ml-[34px] -translate-y-1/2"
            aria-hidden={!showSounding}
          >
            <button
              onClick={() => active && playPreview(active)}
              disabled={!active?.previewUrl || !showSounding}
              tabIndex={showSounding ? 0 : -1}
              title="Reproducir este disco"
              aria-label="Reproducir este disco"
              className={`relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-paper/25 bg-ink text-paper transition-[opacity,transform,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-paper/70 ${
                showSounding
                  ? "pointer-events-auto scale-100 opacity-100"
                  : "pointer-events-none scale-75 opacity-0"
              }`}
            >
              {active && (
                <>
                  <RetryImg
                    src={coverFor(active)}
                    alt=""
                    className="absolute inset-0 h-full w-full rounded-full object-cover"
                  />
                  <span className="absolute inset-0 rounded-full bg-ink/40" />
                  <svg
                    className="relative drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
                    width="13"
                    height="13"
                    viewBox="0 0 14 14"
                    fill="none"
                  >
                    <path
                      d="M3 2 L12 7 L3 12 Z"
                      fill="#fff"
                      stroke="#fff"
                      strokeWidth="1.4"
                      strokeLinejoin="round"
                    />
                  </svg>
                </>
              )}
            </button>
          </div>

          {/* the next arrow steps aside to make room for the satellite */}
          <button
            onClick={goNext}
            className={`hit -m-3 p-3 text-paper/70 hover:text-paper transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              showSounding ? "translate-x-[36px]" : "translate-x-0"
            }`}
            aria-label="Siguiente"
          >
            <Skip dir="next" />
          </button>
        </div>
      </div>

      {/* bottom-right: now viewing */}
      {/* now playing — tied to the audio, not to what you're browsing */}
      {nowPlaying && (
        <motion.button
          key={nowPlaying.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          onClick={() => {
            if (view === "grid") {
              setReveal({ id: recordIdOf(nowPlaying.id) });
              return;
            }
            const idx = vinilos.findIndex((v) => v.id === soundingId);
            if (idx >= 0) shelfRef.current?.goTo(idx);
          }}
          aria-label="Ir al disco que suena"
          className="absolute bottom-0 right-0 z-20 px-8 py-6 text-right"
        >
          <div className="flex items-center gap-3">
            <div className="max-w-[320px]">
              <div className="label text-paper/50">
                {loadingPreview ? "Cargando" : playing ? "Ahora escuchando" : "En pausa"}
              </div>
              <MarqueeText className="mt-1 font-medium text-[15px]">
                {nowPlaying.title}
              </MarqueeText>
            </div>
            <MiniVinyl coverUrl={coverFor(nowPlaying)} spinning={playing} />
          </div>
        </motion.button>
      )}

      {/* vacío: solo cuando no queda nada abierto ni yéndose */}
      {onShelf.length === 0 && !open && lib.ready && !foreign?.loading && (
        <motion.div
          key={`empty-${activeCollectionId}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        >
          <div className="pointer-events-auto w-[420px] max-w-[90vw]">
            <EmptyState
              plain
              title={
                onCollection
                  ? "Tu colección está vacía"
                  : onWishes
                    ? emptied === activeCollectionId
                      ? "No te queda ningún deseo"
                      : "Tu lista de deseos está vacía"
                    : "Este rack está vacío"
              }
              body={
                readOnly
                  ? "Quien lo hizo todavía no ha añadido ningún disco."
                  : onCollection
                    ? "Busca tu primer disco por título o artista."
                    : onWishes
                      ? "Busca un disco que quieras tener y guárdalo aquí."
                      : canFill
                        ? "Elige discos de tu colección, o busca uno nuevo."
                        : "Busca un disco y añádelo a este rack."
              }
              action={
                readOnly
                  ? { label: "Ver tus racks", onClick: () => setCollectionsOpen(true) }
                  : canFill
                    ? {
                        label: "Elegir de mi colección",
                        onClick: () => {
                          setEditAsk(activeCollectionId);
                          setCollectionsOpen(true);
                        },
                      }
                    : { label: "Buscar un disco", onClick: () => openSearch() }
              }
              secondary={
                canFill
                  ? { label: "Buscar un disco", onClick: () => openSearch() }
                  : undefined
              }
              more={
                onCollection && !readOnly && features?.imports
                  ? { label: "Traer mi colección", onClick: () => setImporting(true) }
                  : undefined
              }
            />
          </div>
        </motion.div>
      )}
      {importing && <ImportSheet open onClose={() => setImporting(false)} />}

      {/* Demo mode says so, once, quietly. Everything works — it just lives in
          this browser, and that is worth knowing before you build a shelf. */}
      {!authenticated && !(open && view === "shelf") && <DemoNotice />}

      <SearchOverlay
        open={searchOpen}
        autoScan={searchScanning}
        initialQuery={searchSeed}
        initialMode={searchMode}
        onClose={() => {
          setSearchOpen(false);
          setSearchScanning(false);
          setSearchSeed("");
          setSearchMode("vinyls");
        }}
        collections={resolvedCollections}
        activeCollectionId={activeCollectionId}
        allVinilos={allVinilos}
        localVinilos={mineAll}
        onJumpTo={(v, pick) => {
          const idx = vinilos.findIndex((x) => x.id === v.id);
          if (idx >= 0) shelfRef.current?.goTo(idx);
          // no está en el rack que hay delante: su ficha, encima
          else if (!pick) askRecord(v);
          if (pick) openRecord(v, true);
        }}
        onCreateList={handleCreateCollection}
        readLibrary={readLibrary}
        onSaveToList={handleSaveToList}
        onRemoveFromList={(vinylId, listId) => void lib.removeFromList(listId, vinylId)}
        onUndoAdd={handleUndoAdd}
        onDeleteVinyl={handleDeleteVinylPermanently}
      />
      </div>

      {/* Fuera de lo que se funde: al cambiar de rack cambia la estantería de
          detrás, y la columna desde la que se cambia se queda quieta. */}
      <CollectionsOverlay
        preview={!authenticated}
        open={collectionsOpen}
        onClose={() => {
          setCollectionsOpen(false);
          setEditAsk(null);
        }}
        editAsk={editAsk}
        mine={mineAll}
        collections={resolvedCollections}
        activeId={activeCollectionId}
        onActivate={handleActivateCollection}
        // si falla, useLibrary ya lo ha dicho
        onCreate={(name, who) => handleCreateCollection(name, who).catch(() => null)}
        onSearch={(query) => {
          setCollectionsOpen(false);
          setSearchSeed(query ?? "");
          setSearchMode("vinyls");
          openSearch();
        }}
        linkOf={(id) => {
          const l = lib.lists.find((x) => x.id === id);
          const owner = l?.sharedBy?.username ?? myUsername;
          return authenticated && l && owner && l.visibility !== "private" ? `/u/${owner}/${l.slug}` : null;
        }}
        onShareWishes={features?.wishSharing ? () => setGivingWishes(true) : undefined}
        onRename={handleRenameCollection}
        onDelete={handleDeleteCollection}
        onToggleVinyl={handleToggleVinyl}
        onDeleteVinyl={handleDeleteVinylPermanently}
        onSetSort={handleSetSort}
        onReorder={handleReorderVinyl}
        onSetVisibility={(id, visibility) => void lib.setListVisibility(id, visibility)}
        visibilityOf={(id) => lib.lists.find((l) => l.id === id)?.visibility ?? "public"}
        myId={myProfileId}
        followed={followed}
        followedCovers={followedCovers}
        onOpenFollowed={(l: ListWithRecord) => void openForeign(l as SavedList)}
        onUnfollowList={(id) => void handleForgetList(id)}
        allVinilos={allVinilos}
      />

      {/* puesta desde ya y cerrada: si se bajara al pulsar, sin conexión no se abriría */}
      {features?.wishSharing && (
        <ShareWishes
          open={givingWishes}
          onClose={() => setGivingWishes(false)}
          count={resolvedCollections.find((c) => c.kind === "wishlist")?.vinylIds.length ?? 0}
        />
      )}
    </main>
  );
}

function Field({ label, value, href }: { label: string; value: string; href?: string | null }) {
  return (
    <div className="mb-3.5 last:mb-0">
      <div className="label text-paper/50">{label}</div>
      {/* The artist is the one field here that leads somewhere, so it is the
          one field that is a link. The column is `pointer-events-none` as a
          whole — it must never take clicks meant for the sleeve — so the link
          switches them back on for itself alone. */}
      {href && value ? (
        <Link
          href={href}
          className="pointer-events-auto mt-0.5 inline-block text-[13px] tracking-tight underline-offset-4 transition hover:text-paper hover:underline"
        >
          {cleanArtist(value)}
        </Link>
      ) : (
        <div className="mt-0.5 text-[13px] tracking-tight">{value || "—"}</div>
      )}
    </div>
  );
}

function Skip({ dir }: { dir: "prev" | "next" }) {
  const flip = dir === "prev" ? "scale(-1, 1)" : undefined;
  return (
    <svg width="22" height="14" viewBox="0 0 22 14" fill="none" style={{ transform: flip }}>
      <path d="M2 2 L11 7 L2 12 Z" fill="currentColor" />
      <rect x="13" y="2" width="2" height="10" fill="currentColor" />
    </svg>
  );
}
