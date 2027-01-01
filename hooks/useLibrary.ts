"use client";

import { LIBRARY_EVENT } from "@/lib/site";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Vinyl } from "@/lib/types";
import { type SortMode, DEFAULT_ID, WISHLIST_ID, loadActiveId, saveActiveId } from "@/lib/collections";
import { type List, type ListVisibility, type NewListInput } from "@/lib/data";
import { useRepository } from "./useRepository";
import { askOwn, repositoryKey } from "@/lib/data";
import { readSnapshot, writeSnapshot } from "@/lib/data/snapshot";
import { useToast } from "@/components/ui/Toast";
import { revertOptimistic } from "@/lib/optimistic";
import {
  restoreMembership,
  swapEdition,
  undoSwapEdition,
  type Membership,
  type Swap,
  type Swapped,
} from "@/lib/swap-edition";
import { haptic } from "@/lib/platform";
import { coverFor } from "@/lib/cover";

/** lo que la estantería sabe de tu biblioteca en un momento dado */
type LibState = {
  releases: Vinyl[];
  lists: List[];
  items: Record<string, string[]>;
};

/**
 * Por qué no se ha guardado, dicho como lo diría una persona.
 *
 * Tres causas reales: sin red (el metro), el servidor que dice que no, y el
 * navegador sin sitio (Safari privado, el disco lleno). Las dos primeras se
 * arreglan reintentando; la tercera no, así que no se ofrece «Reintentar»:
 * se dice cómo seguir.
 */
function failureOf(e: unknown, what: string): { text: string; retry: boolean } {
  const quota =
    e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22);
  if (quota)
    return { text: `${what}: el móvil no tiene espacio. Libera algo y vuelve a intentarlo.`, retry: false };
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const network = e instanceof TypeError || /fetch|network|conexi/i.test(String(e));
  if (offline || network) return { text: `${what}: no hay conexión.`, retry: true };
  return { text: `${what}.`, retry: true };
}

/** cómo se cuenta una escritura que falla y la que sale bien al reintentar */
type ActSay = {
  /** «No se ha guardado» por defecto; «No se ha borrado» en un borrado */
  failed?: string;
  /** lo que se confirma cuando «Reintentar» sí lo consigue */
  retried?: () => string | null;
  /** en cuanto está escrito, sin esperar a releer: aquí sale el aviso */
  done?: () => void;
};

/** cómo se anuncia una escritura sobre un disco */
export type SaySave = {
  /** sin aviso: quien llama guarda varios y lo dice una sola vez */
  quiet?: boolean;
  /** el aviso, cuando «Título → Lista» se queda corto */
  message?: string;
  /** al deshacerlo desde el aviso, lo que la pantalla tenga que soltar */
  onUndo?: () => void;
};

/** el disco añadido a una lista, con lo que eso arrastra según su tipo */
function withAdded(s: LibState, release: Vinyl, listId: string): LibState {
  const target = s.lists.find((l) => l.id === listId);
  const items = { ...s.items };
  const add = (id: string) => {
    const cur = items[id] ?? [];
    if (!cur.includes(release.id)) items[id] = [...cur, release.id];
  };
  const drop = (id: string) => {
    items[id] = (items[id] ?? []).filter((x) => x !== release.id);
  };
  add(listId);
  // un rack de otra persona no toca tu colección ni tus deseos
  if (target && !target.sharedBy) {
    for (const l of s.lists) {
      if (l.id === listId || l.sharedBy) continue;
      if (target.kind === "wishlist") {
        if (l.kind !== "wishlist") drop(l.id);
      } else {
        if (l.kind === "wishlist") drop(l.id);
        // meterlo en un rack tuyo es tenerlo (0021)
        if (target.kind === "custom" && l.kind === "collection") add(l.id);
      }
    }
  }
  const releases = s.releases.some((v) => v.id === release.id) ? s.releases : [...s.releases, release];
  return { ...s, releases, items };
}

const sameData = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** un disco fuera de la biblioteca y de todas las listas */
const withoutRecord = (s: LibState, id: string): LibState => ({
  ...s,
  releases: s.releases.filter((v) => v.id !== id),
  items: Object.fromEntries(Object.entries(s.items).map(([k, ids]) => [k, ids.filter((x) => x !== id)])),
});

/** un disco exactamente donde estaba */
function withMembership(s: LibState, release: Vinyl, before: Membership): LibState {
  if (!before.inLibrary) return withoutRecord(s, release.id);
  return {
    ...s,
    releases: s.releases.some((v) => v.id === release.id) ? s.releases : [...s.releases, release],
    items: Object.fromEntries(
      Object.entries(s.items).map(([k, ids]) => {
        const keep = before.lists.includes(k);
        const has = ids.includes(release.id);
        if (keep && !has) return [k, ids.toSpliced(before.at?.[k] ?? ids.length, 0, release.id)];
        if (!keep && has) return [k, ids.filter((x) => x !== release.id)];
        return [k, ids];
      }),
    ),
  };
}

/** una lista cambiada en la pantalla, y las demás igual */
const withList = (id: string, patch: Partial<List>) => (s: LibState): LibState => ({
  ...s,
  lists: s.lists.map((l) => (l.id === id ? { ...l, ...patch } : l)),
});

/**
 * Your library: records, lists and everything you can do to them.
 *
 * Components never touch storage — they call these actions. Swapping the
 * backend (localStorage → Supabase) changes nothing here.
 */
export function useLibrary() {
  const repo = useRepository();

  /**
   * Open on what this device already knew, then correct it.
   *
   * The initial state used to be empty, so every mount of the shelf — a cold
   * launch, or simply coming back from Explorar — went blank and waited three
   * round trips before it could draw a single sleeve. The snapshot is read
   * synchronously during the first render, which means the collection is on
   * screen in the same frame the component mounts. See lib/data/snapshot.
   */
  // solo para el estado inicial: lo que valga después no se vuelve a leer
  const seed = useMemo(() => readSnapshot(repositoryKey()), []);

  const [releases, setReleases] = useState<Vinyl[]>(seed?.releases ?? []);
  const [lists, setLists] = useState<List[]>(seed?.lists ?? []);
  const [activeListId, setActiveListId] = useState<string>(DEFAULT_ID);
  /**
   * `ready` means "there is something to draw", not "the network has spoken".
   *
   * A loader shown over data that is already correct is a loader that exists
   * to describe the transport rather than the content, and it is exactly what
   * made moving between screens feel like page loads.
   */
  const [ready, setReady] = useState(Boolean(seed));
  /** el repositorio que ya ha contestado, bien o mal */
  const [answered, setAnswered] = useState<typeof repo | null>(null);

  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  /** cada «Reintentar» de la primera carga */
  const [attempt, setAttempt] = useState(0);
  /** de qué repositorio se ha leído ya el contenido de los racks */
  const loadedFor = useRef<typeof repo | null>(null);
  /** los racks de los que ya se ha pedido el contenido */
  const itemsFor = useRef(seed?.lists.map((l) => l.id).join(",") ?? "");
  /** cuándo se leyó por última vez */
  const readAt = useRef(0);

  useEffect(() => {
    let alive = true;
    readAt.current = Date.now();
    const load = async () => {
      /* Los racks y lo que llevan dentro, a la vez que los discos, y todo en un
         solo cambio: enseñar los racks antes que su contenido era enseñar una
         colección vacía durante un viaje. */
      const [r, [l, items]] = await Promise.all([
        repo.listReleases(),
        repo.listLists().then(async (l) => [l, await repo.itemsOfLists(l.map((x) => x.id))] as const),
      ]);
      if (!alive) return;
      itemsFor.current = l.map((x) => x.id).join(",");
      // lo que no ha cambiado se queda como está: la estantería no se rehace
      // porque la red confirme lo que este aparato ya sabía
      setReleases((was) => (sameData(was, r) ? was : r));
      setLists((was) => (sameData(was, l) ? was : l));
      setItemsByList((was) => (sameData(was, items) ? was : items));
      const saved = loadActiveId();
      const home = l.find((x) => x.kind === "collection" && !x.sharedBy) ?? l[0];
      setActiveListId(l.some((x) => x.id === saved) ? saved : (home?.id ?? DEFAULT_ID));
      setReady(true);
      setAnswered(repo);
      stateRef.current = { releases: r, lists: l, items };
      // sin ninguna lista es que la sesión aún no ha llegado: nadie tiene cero
      if (l.length) loadedFor.current = repo;
      writeSnapshot(repositoryKey(), { releases: r, lists: l, items, at: Date.now() });
    };
    load().catch(() => {
      if (!alive) return;
      // se queda lo que este aparato ya sabía; una estantería vacía sin decir
      // nada parecería que has perdido los discos
      setReady(true);
      setAnswered(repo);
      toastRef.current.show("No hemos podido cargar tu colección.", {
        tone: "error",
        action: { label: "Reintentar", onClick: () => setAttempt((n) => n + 1) },
      });
    });
    return () => {
      alive = false;
    };
  }, [repo, attempt]);

  useEffect(() => {
    const reread = () => setAttempt((n) => n + 1);
    // al volver tras un rato, puede haber cambiado desde otra pestaña o aparato
    const back = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (Date.now() - readAt.current > 60_000) reread();
    };
    window.addEventListener(LIBRARY_EVENT, reread);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener(LIBRARY_EVENT, reread);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);

  const activeList = lists.find((l) => l.id === activeListId) ?? lists[0] ?? null;

  /** ids of the records in a list, honouring its sort */
  const [itemsByList, setItemsByList] = useState<Record<string, string[]>>(seed?.items ?? {});
  /* qué racks hay, no cómo se llaman: renombrar uno no cambia lo que lleva
     dentro, y releerlo sin red dejaba la estantería a cero */
  const listKey = lists.map((l) => l.id).join(",");
  useEffect(() => {
    // the mount above already fetched these once; this effect exists for the
    // times the set of lists changes underneath us
    if (!listKey || itemsFor.current === listKey) return;
    itemsFor.current = listKey;
    let alive = true;
    (async () => {
      /**
       * One request for every list, not one request per list.
       *
       * This used to fan out into `listItems` per list — seven lists, seven
       * round trips on a phone before the shelf could say how many records
       * were in anything. They ran in parallel, which hides it on a laptop and
       * does not on a connection where each one costs a hundred milliseconds
       * of latency it does not share.
       */
      const map = await repo.itemsOfLists(listKey.split(","));
      if (alive) setItemsByList(map);
    })().catch(() => {
      /* sin poder leerlos, lo que hay pintado sigue siendo lo último que se supo */
    });
  }, [listKey, repo]);

  const idsOf = useCallback((listId: string) => itemsByList[listId] ?? [], [itemsByList]);

  /**
   * Los tuyos. `releases` trae además lo que hay en los racks de otros que
   * editas, que se enseña en ese rack y en ningún sitio más.
   *
   * `own` incluye los deseos; `owned` no: lo que quieres no lo tienes.
   */
  const { own, owned } = useMemo(() => {
    const shared = new Set(lists.filter((l) => l.sharedBy).flatMap((l) => itemsByList[l.id] ?? []));
    const mine = new Set(lists.filter((l) => !l.sharedBy).flatMap((l) => itemsByList[l.id] ?? []));
    const home = new Set(
      lists.filter((l) => !l.sharedBy && l.kind !== "wishlist").flatMap((l) => itemsByList[l.id] ?? []),
    );
    // sin los racks leídos aún, lo que no está en uno ajeno es tuyo
    const own = releases.filter((v) => mine.has(v.id) || !shared.has(v.id));
    return { own, owned: own.filter((v) => home.has(v.id) || !mine.has(v.id)) };
  }, [releases, lists, itemsByList]);

  const activate = useCallback((listId: string) => {
    setActiveListId(listId);
    saveActiveId(listId);
  }, []);

  // ---- actions: every one refreshes from the source of truth --------------
  /* lo último que se pintó, para el cambio optimista y su vuelta atrás: las
     acciones se llaman desde cierres de renders anteriores */
  const stateRef = useRef<LibState>({ releases, lists, items: itemsByList });
  stateRef.current = { releases, lists, items: itemsByList };
  /**
   * Do the thing, then re-read the truth.
   *
   * The re-read is the point — the database applies rules the client does not
   * know (the wishlist is exclusive, counters are triggers) so guessing the
   * new state is how the two drift apart. What it must not do is cost more
   * than the action did: the library and the lists together, then their
   * contents in one go. Three requests, whatever the shelf is holding.
   *
   * Lo que dices que pasó, pasó. Antes esto no tenía `catch` y todos lo
   * llamaban con `void`: el aviso de «Guardado» salía antes de saber nada, y
   * con el metro sin cobertura no se había guardado. Ahora:
   *
   *  - la estantería cambia ya (optimista), sin esperar los tres viajes;
   *  - si la escritura falla, vuelve a como estaba y lo dice con «Reintentar»;
   *  - devuelve si se ha guardado, para que quien lo llama solo diga «hecho»
   *    cuando está hecho.
   */
  type Act = (
    fn: () => Promise<unknown>,
    optimistic?: (s: LibState) => LibState,
    say?: ActSay,
    retrying?: boolean,
  ) => Promise<boolean>;
  const actRef = useRef<Act>(async () => false);
  const act = useCallback<Act>(
    async (fn, optimistic, say, retrying = false) => {
      if (askOwn()) return false;
      const before = stateRef.current;
      let next = before;
      if (optimistic) {
        next = optimistic(before);
        stateRef.current = next;
        setReleases(next.releases);
        setLists(next.lists);
        setItemsByList(next.items);
      }
      try {
        await fn();
      } catch (e) {
        /* Vuelta atrás, pero solo de lo suyo: se deshace lo que cambió esta
           escritura sobre lo que hay ahora, no se vuelve a la foto de antes —
           otra escritura en vuelo puede haber cambiado la estantería después
           (lib/optimistic). No se relee: con la red caída la relectura
           también falla, y algunas lecturas devuelven vacío en vez de fallar —
           una estantería vacía es peor mentira que la que estamos arreglando. */
        if (optimistic) {
          const back = revertOptimistic(stateRef.current, before, next);
          stateRef.current = back;
          setReleases(back.releases);
          setLists(back.lists);
          setItemsByList(back.items);
        }
        const failure = failureOf(e, say?.failed ?? "No se ha guardado");
        toast.show(failure.text, {
          tone: "error",
          action: failure.retry
            ? { label: "Reintentar", onClick: () => void actRef.current(fn, optimistic, say, true) }
            : undefined,
        });
        return false;
      }
      say?.done?.();
      // el primer intento lo confirma quien lo pidió; un reintento no tiene a
      // nadie esperando, así que lo confirma aquí
      if (retrying) {
        const ok = say?.retried?.();
        if (ok) toast.show(ok);
      }
      try {
        const [r, l] = await Promise.all([repo.listReleases(), repo.listLists()]);
        const items = await repo.itemsOfLists(l.map((x) => x.id));
        setReleases(r);
        setLists(l);
        setItemsByList(items);
        // the snapshot follows every write, so the next cold start opens on
        // what you actually did rather than on the shelf as it was before
        writeSnapshot(repositoryKey(), { releases: r, lists: l, items, at: Date.now() });
      } catch {
        /* lo escrito está escrito; la próxima lectura pondrá al día el resto */
      }
      return true;
    },
    [repo, toast],
  );
  actRef.current = act;

  /**
   * La biblioteca de verdad, para decidir algo que no puede salir mal.
   *
   * Los racks llegan antes que lo que llevan dentro, y lo guardado en el
   * aparato puede ser de ayer. Si aún no se ha leído, se lee ahora; si no se
   * puede, null: es «no sé», nunca «no lo tienes».
   */
  const readLibrary = useCallback(async (): Promise<LibState | null> => {
    if (loadedFor.current === repo) return stateRef.current;
    try {
      const [r, l] = await Promise.all([repo.listReleases(), repo.listLists()]);
      if (!l.length) return null;
      const items = await repo.itemsOfLists(l.map((x) => x.id));
      const now = { releases: r, lists: l, items };
      stateRef.current = now;
      loadedFor.current = repo;
      setReleases(r);
      setLists(l);
      setItemsByList(items);
      return now;
    } catch {
      return null;
    }
  }, [repo]);

  /**
   * Dónde está un disco ahora, para poder devolverlo ahí. Null es «no lo sé»:
   * sin haber leído la biblioteca parecería que no lo tenías, y deshacer lo
   * borraría.
   */
  const placeOf = async (id: string): Promise<Membership | null> => {
    const now = await readLibrary();
    if (!now) return null;
    const lists = now.lists.filter((l) => now.items[l.id]?.includes(id)).map((l) => l.id);
    return {
      inLibrary: now.releases.some((v) => v.id === id),
      lists,
      at: Object.fromEntries(lists.map((l) => [l, now.items[l].indexOf(id)])),
    };
  };

  const restoreRecord = (release: Vinyl, before: Membership, say?: SaySave) =>
    act(
      () => restoreMembership(repo, release, before),
      (s) => withMembership(s, release, before),
      {
        failed: "No se ha podido deshacer",
        done: () => {
          say?.onUndo?.();
          // las demás pantallas llevan su propia cuenta de lo que tienes
          window.dispatchEvent(new CustomEvent(LIBRARY_EVENT));
          if (!say?.quiet) toast.show("Deshecho", { media: { src: coverFor(release) } });
        },
      },
    );

  /**
   * El aviso de que un disco ha entrado o salido, con su «Deshacer».
   *
   * Sale de aquí y de ningún otro sitio: cuando cada pantalla ponía el suyo,
   * unas lo tenían, otras no podían deshacer y otras no decían nada.
   */
  const announce = (message: string, release: Vinyl, before: Membership | null, say?: SaySave) => {
    if (say?.quiet) return;
    const media = { src: coverFor(release) };
    if (before) toast.undo(message, () => void restoreRecord(release, before, { onUndo: say?.onUndo }), { media });
    else toast.show(message, { media });
  };
  const nameOf = (listId: string) => {
    const list = stateRef.current.lists.find((l) => l.id === listId);
    if (list?.kind === "wishlist") return "tu lista de deseos";
    if (list?.kind === "collection" || listId === DEFAULT_ID) return list?.sharedWith?.length ? "vuestra colección" : "tu colección";
    return list?.title ?? "el rack";
  };
  /** de dónde sale un disco que se quita del todo: un deseo no estaba en la colección */
  const homeOf = (before: Membership | null) => {
    const wishes = stateRef.current.lists.find((l) => l.kind === "wishlist");
    return nameOf(wishes && before?.lists.includes(wishes.id) ? wishes.id : DEFAULT_ID);
  };

  return {
    ready,
    /** la red ya ha contestado: lo que no esté en `lists`, no está */
    settled: answered === repo,
    releases,
    own,
    owned,
    lists,
    activeList,
    activeListId,
    idsOf,
    activate,
    readLibrary,

    saveToList: async (release: Vinyl, listId: string, say?: SaySave) => {
      const before = await placeOf(release.id);
      const ok = await act(
        async () => {
          await repo.upsertRelease(release);
          await repo.addToList(listId, release.id);
        },
        (s) => withAdded(s, release, listId),
        {
          done: () => {
            // guardar un disco se nota en la mano, no solo en la pantalla
            haptic("success");
            if (before?.lists.includes(listId)) {
              if (!say?.quiet) toast.show(`Ya estaba en ${nameOf(listId)}`, { media: { src: coverFor(release) } });
            } else announce(say?.message ?? `${release.title} → ${nameOf(listId)}`, release, before, say);
          },
        },
      );
      return ok;
    },
    removeFromList: async (listId: string, releaseId: string, say?: SaySave) => {
      const before = await placeOf(releaseId);
      const release = stateRef.current.releases.find((v) => v.id === releaseId);
      return act(
        () => repo.removeFromList(listId, releaseId),
        (s) => ({
          ...s,
          items: { ...s.items, [listId]: (s.items[listId] ?? []).filter((x) => x !== releaseId) },
        }),
        {
          failed: stateRef.current.lists.find((l) => l.id === listId)?.sharedBy
            ? "No se ha quitado: en un rack compartido solo quitas los discos que has puesto tú"
            : "No se ha quitado",
          done: () => release && announce(`${release.title} fuera de ${nameOf(listId)}`, release, before, say),
        },
      );
    },
    deleteRelease: async (releaseId: string, say?: SaySave) => {
      const before = await placeOf(releaseId);
      const release = stateRef.current.releases.find((v) => v.id === releaseId);
      return act(
        () => repo.deleteRelease(releaseId),
        (s) => withoutRecord(s, releaseId),
        {
          failed: "No se ha borrado",
          done: () => release && announce(`${release.title} fuera de ${homeOf(before)}`, release, before, say),
        },
      );
    },
    /**
     * Dejar un disco exactamente donde estaba: el «Deshacer» de verdad.
     *
     * `inLibrary` falso es «no lo tenías»: sale de la biblioteca entera.
     * Si no, se quita de donde no estaba y se devuelve a donde sí, primero la
     * colección o los deseos (que deciden lo demás) y después los racks.
     */
    restoreRecord,
    /**
     * Cambiar un disco por otra edición, entero o nada (lib/swap-edition).
     *
     * Una sola acción y no una por paso: si algo falla, «Reintentar» repite el
     * cambio completo. Con un aviso por paso, reintentar solo el último
     * borraba la edición vieja cuando la nueva ya se había recogido.
     */
    swapEdition: async (swap: Swap): Promise<Swapped | null> => {
      let done: Swapped = { movedCopy: null, keptCopy: false };
      const ok = await act(
        async () => {
          done = await swapEdition(repo, swap);
        },
        (s) =>
          withoutRecord(
            swap.targets.reduce((acc, id) => withAdded(acc, swap.next, id), s),
            swap.old.id,
          ),
        {
          failed: "No se ha cambiado la edición; la tuya sigue como estaba",
          retried: () => "Edición cambiada",
        },
      );
      return ok ? done : null;
    },
    undoSwapEdition: (swap: Swap, done: Swapped) =>
      act(
        () => undoSwapEdition(repo, swap, done),
        (s) => withMembership(withMembership(s, swap.old, swap.oldBefore), swap.next, swap.nextBefore),
        { failed: "No se ha podido deshacer" },
      ),
    /**
     * Quedarse con otra portada del mismo disco.
     *
     * No pasa por `upsertRelease`: esa función deja la ficha compartida como
     * está si el disco ya existe — y hace bien, porque el catálogo es de todos
     * y una corrección tuya no puede cambiar la estantería de los demás. La
     * elección se guarda aparte y se superpone al leer.
     */
    setCover: (release: Vinyl, cover: string) =>
      act(() => repo.setReleaseCover(release.id, cover), undefined, {
        failed: "No se ha guardado la portada",
      }),
    createList: async (input: NewListInput | string) => {
      let list: List;
      try {
        list = await repo.createList(typeof input === "string" ? { title: input } : input);
      } catch (e) {
        // sin cuenta ya lo dice la ventana de entrar
        if (repositoryKey() === "visitor") throw e;
        // se dice aquí: ninguna de las pantallas que crean un rack lo contaba
        toast.show(failureOf(e, "No se ha creado el rack").text, { tone: "error" });
        throw e;
      }
      // puesto ya: lo siguiente suele ser guardarle un disco, y el aviso lleva su nombre
      await act(async () => {}, (s) =>
        s.lists.some((l) => l.id === list.id)
          ? s
          : { ...s, lists: [...s.lists, list], items: { ...s.items, [list.id]: [] } },
      );
      return list.id;
    },
    renameList: (listId: string, title: string) =>
      act(() => repo.renameList(listId, title), withList(listId, { title }), {
        failed: "No se ha cambiado el nombre",
        retried: () => "Rack renombrado",
      }),
    deleteList: (listId: string) =>
      act(
        async () => {
          await repo.deleteList(listId);
          if (listId === activeListId) {
            // fall back to the collection, whatever its id is in this backend
            const home = lists.find((l) => l.kind === "collection") ?? lists[0];
            if (home) activate(home.id);
          }
        },
        (s) => ({ ...s, lists: s.lists.filter((l) => l.id !== listId) }),
        { failed: "No se ha eliminado el rack", retried: () => "Rack eliminado" },
      ),
    /** quién puede verlo: si falla, la pantalla dice lo que de verdad es */
    setListVisibility: (listId: string, visibility: ListVisibility) =>
      act(() => repo.setListVisibility(listId, visibility), withList(listId, { visibility }), {
        failed: "No se ha cambiado quién puede verlo",
        retried: () =>
          visibility === "private"
            ? "Ahora es privado"
            : visibility === "public"
              ? "Ahora es público"
              : "Ahora solo se ve con el enlace",
      }),
    setListSort: (listId: string, sortBy: SortMode) =>
      act(() => repo.setListSort(listId, sortBy), withList(listId, { sortBy }), {
        failed: "No se ha cambiado el orden",
      }),
    reorderList: (listId: string, from: number, to: number) =>
      act(() => repo.reorderList(listId, from, to), undefined, {
        failed: "No se ha movido el disco",
      }),
  };
}

export { DEFAULT_ID, WISHLIST_ID };
