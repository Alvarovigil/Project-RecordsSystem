/**
 * Supabase backend. Mirrors lib/data/local.ts exactly, so switching is a
 * configuration change rather than a rewrite.
 *
 * Note what ISN'T here: no visibility filtering, no "can I see this list"
 * checks, no wishlist-exclusivity bookkeeping. Those live in RLS and triggers
 * (see supabase/migrations), where a bug in this file can't defeat them.
 */
import { withoutMoves } from "@/lib/like-ledger";
import { albumKey, NO_THREADS, weave } from "@/lib/threads";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { withoutEchoes } from "@/lib/activity";
import { cleanCopy, isEmptyCopy, readLocalCopies, writeLocalCopy, type Copy } from "@/lib/copy";
import { CatalogueBusyError } from "@/lib/catalogue-busy";
import { toReleaseRow } from "@/lib/catalogue-store";
import type { Vinyl } from "@/lib/types";
import { wishPath } from "@/lib/wish-link";
import { OFFICIAL_ID, isOfficial } from "@/lib/official";
import type { SortMode } from "@/lib/collections";
import type {
  Collaborator,
  ActivityEvent,
  Features,
  FriendWithRecord,
  ImportStatus,
  LibraryRepository,
  List,
  ListVisibility,
  ListWithRecord,
  NewListInput,
  Notification,
  Profile,
  ProfilePatch,
  ProfileStats,
  Relationship,
  SavedList,
  Outcome,
  RecommendationSubject,
} from "./types";
import { InviteError, RECOMMENDATION_NOTE_MAX } from "./types";

/**
 * Every embed of `profiles` names its foreign key, and has to.
 *
 * Adding list_collaborators gave `lists` a second path to `profiles` — owner,
 * and collaborator — and PostgREST will not guess between them: it refuses the
 * query outright with PGRST201. Which meant that the moment collaboration
 * shipped, every community read on this backend stopped working. Not returning
 * less; erroring. The screens saw an empty array and reported, in good faith,
 * that people had no lists.
 *
 * Naming the constraint is not verbosity, it is the only unambiguous way to
 * ask. And it stays correct the next time another table points at profiles.
 */
export const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "lista";

type ReleaseRow = {
  id: string;
  slug: string;
  discogs_id: number | null;
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
  label: string | null;
  country: string | null;
  cover_url: string | null;
  preview_url: string | null;
  palette: string[];
  tracklist: Vinyl["tracklist"];
};

type ListRow = {
  id: string;
  owner_id: string;
  title: string;
  slug: string;
  description: string;
  kind: List["kind"];
  visibility: ListVisibility;
  sort_by: string;
  position: number;
  item_count: number;
  updated_at: string;
  like_count?: number;
  save_count?: number;
};

const toVinyl = (r: ReleaseRow): Vinyl => ({
  id: r.slug,
  title: r.title,
  artist: r.artist,
  year: r.year ?? 0,
  genre: r.genre ?? "",
  label: r.label ?? "",
  country: r.country ?? "",
  palette: r.palette ?? [],
  discogsId: r.discogs_id,
  cover: r.cover_url,
  previewUrl: r.preview_url,
  tracklist: r.tracklist ?? [],
});

const SORT_TO_DB: Record<SortMode, string> = {
  custom: "custom",
  added: "added",
  year: "year",
  artistAZ: "artist_az",
  artistZA: "artist_za",
  titleAZ: "title_az",
  titleZA: "title_za",
};
const SORT_FROM_DB = Object.fromEntries(
  Object.entries(SORT_TO_DB).map(([k, v]) => [v, k]),
) as Record<string, SortMode>;

const toList = (r: ListRow): List => ({
  id: r.id,
  ownerId: r.owner_id,
  title: r.title,
  slug: r.slug,
  description: r.description,
  kind: r.kind,
  visibility: r.visibility,
  sortBy: SORT_FROM_DB[r.sort_by] ?? "custom",
  position: r.position,
  itemCount: r.item_count,
  updatedAt: r.updated_at,
  saves: withoutMoves("saves", r.id, Number(r.save_count ?? 0)),
  likes: withoutMoves("likes", r.id, Number(r.like_count ?? 0)),
});

const toProfile = (p: any): Profile => ({
  id: p.id,
  username: p.username,
  displayName: p.display_name,
  avatarUrl: p.avatar_url,
  verified: Boolean(p.verified),
});

/** A list row joined with its owner, as the community surfaces expect it. */
const withOwner = (row: any): ListWithRecord => ({
  ...toList(row as ListRow),
  owner: {
    id: row.owner_id,
    username: row.profiles.username,
    displayName: row.profiles.display_name,
    avatarUrl: row.profiles.avatar_url,
  },
});

export function createSupabaseRepository(sb: SupabaseClient): LibraryRepository {
  /**
   * El uuid de un disco por su slug.
   *
   * El slug lleva el nombre y acaba en el número del catálogo. Si el proveedor
   * corrige un nombre, el mismo disco llega con otro slug: el número manda, y
   * es el disco que ya está. Sin esto, guardarlo decía que no existía.
   */
  const findRelease = async (slug: string) => {
    // maybeSingle: un disco que aún no está en el catálogo no es un error (406)
    const bySlug = await sb.from("releases").select("id").eq("slug", slug).maybeSingle();
    const number = /-(\d{1,12})$/.exec(slug)?.[1];
    if (bySlug.error || bySlug.data || !number) return bySlug;
    return sb.from("releases").select("id").eq("discogs_id", Number(number)).maybeSingle();
  };

  /** release slug → uuid, resolved once per call site */
  const releaseIdOf = async (slug: string) => {
    const { data } = await findRelease(slug);
    return data?.id as string | undefined;
  };

  /**
   * Lo mismo, para escribir: un fallo de red no es «ese disco no existe».
   *
   * `releaseIdOf` devuelve undefined tanto si no está como si no se ha podido
   * preguntar, y las escrituras lo tomaban por «nada que hacer» y terminaban
   * bien. La app decía «Guardado» sin haber guardado nada.
   */
  const releaseIdForWrite = async (slug: string) => {
    const { data, error } = await findRelease(slug);
    if (error) throw new Error(error.message);
    return (data as { id: string } | null)?.id;
  };

  /** el servidor lee la ficha del catálogo y la guarda (app/api/discogs/release) */
  const importOnServer = async (discogsId: number) => {
    const res = await fetch("/api/discogs/release", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ releaseId: discogsId }),
    });
    if (res.ok) return;
    const body = await res.json().catch(() => null);
    const message = body?.message ?? "El catálogo no ha contestado";
    throw res.status === 429
      ? new CatalogueBusyError(message, Number(res.headers.get("retry-after")) || 60)
      : new Error(message);
  };

  /**
   * ¿Está esta tabla en este servidor? Cada cosa nueva llega con su migración,
   * y hasta entonces no se enseña. Un corte de red no es una respuesta: lanza,
   * no se apunta, y se vuelve a preguntar la próxima vez.
   */
  const known = new Map<string, Promise<boolean>>();
  const hasTable = (table: string, column: string) => {
    const asked = known.get(table);
    if (asked) return asked;
    const answer = (async () => {
      const { error } = await sb.from(table).select(column).limit(1);
      if (error && !["PGRST205", "42P01"].includes(error.code)) throw new Error(error.message);
      return !error;
    })();
    known.set(table, answer);
    answer.catch(() => known.delete(table));
    return answer;
  };
  const NOT_YET = "Esto todavía no está disponible.";
  /** una función de la base de datos; si falla, lanza algo que se puede enseñar */
  const call = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
    await requireUser();
    const { data, error } = await sb.rpc(name, args);
    if (error) throw new Error(missingFunction(error) ? NOT_YET : (SAYS[error.code] ?? TRY_AGAIN));
    return data as T;
  };

  /**
   * Todas las filas, de mil en mil: Supabase corta ahí sin avisar, y una
   * colección grande parecería más pequeña. `page` tiene que pedir un orden sin
   * empates, o entre una página y otra se perderían filas.
   */
  const allRows = async (
    page: (from: number, to: number) => PromiseLike<{ data: unknown; error: any }>,
  ): Promise<{ data: unknown[]; error: any }> => {
    const data: unknown[] = [];
    for (;;) {
      const r = await page(data.length, data.length + 999);
      if (r.error) return { data: [], error: r.error };
      const rows = (r.data ?? []) as unknown[];
      data.push(...rows);
      if (rows.length < 1000) return { data, error: null };
    }
  };

  /** una respuesta de Supabase con error es un fallo, no un silencio */
  const check = ({ error }: { error: { message: string; code?: string } | null }) => {
    if (error) throw new Error(error.message);
  };

  /**
   * Una escritura que tenía que cambiar algo y no ha cambiado nada.
   *
   * Cuando la base de datos no te deja tocar una fila no contesta con un error:
   * contesta «hecho», con cero filas. Para hacer privado un rack eso es decir
   * que lo es cuando sigue siendo público. Se piden las filas y se cuentan.
   */
  const checkTouched = ({
    data,
    error,
  }: {
    data: unknown[] | null;
    error: { message: string; code?: string } | null;
  }) => {
    check({ error });
    if (!data?.length) throw new Error("No se ha cambiado nada");
  };

  /**
   * Un rack nuevo, con una dirección que no esté cogida.
   *
   * La dirección sale del nombre y es única por persona: el segundo «Jazz»
   * chocaba con el primero y no se creaba, sin decir por qué. Ahora es
   * `jazz-2`; el nombre que se lee es el que se ha escrito.
   */
  const insertList = async (row: { owner_id: string; title: string } & Record<string, unknown>) => {
    const base = slugify(row.title);
    for (let n = 1; ; n++) {
      const { data, error } = await sb
        .from("lists")
        .insert({ ...row, slug: n === 1 ? base : `${base}-${n}` })
        .select("*")
        .single();
      if (!error) return data as ListRow;
      if (error.code !== "23505" || n >= 30) throw new Error(error.message);
    }
  };

  /** la función aún no existe en esta base de datos (una migración pendiente) */
  const missingFunction = (error: { code?: string }) =>
    error.code === "PGRST202" || error.code === "42883";

  /** la tabla aún no existe en esta base de datos (una migración pendiente) */
  const missingTable = (error: { code?: string; message: string }) =>
    error.code === "PGRST205" || error.code === "42P01" || /could not find the table|does not exist/i.test(error.message);

  /* Una pantalla hace varias lecturas a la vez, y cada una pregunta quién
     mira: las que coinciden esperan la misma respuesta. No se guarda. */
  let whoIs: ReturnType<typeof sb.auth.getUser> | null = null;
  const askUser = () => (whoIs ??= sb.auth.getUser().finally(() => (whoIs = null)));

  const requireUser = async () => {
    const { data } = await askUser();
    if (!data.user) throw new Error("Sin sesión");
    return data.user.id;
  };

  /**
   * The same question for reads, where "nobody" has an honest answer: nothing.
   *
   * This backend is chosen before the network has confirmed the session —
   * `hasStoredSession` trusts a cookie that can be stale or expired — so for a
   * moment a signed-out visitor can be talking to it. Writes still throw:
   * pretending one worked is a lie. A read of "my shelf" with no "me" is
   * simply empty, and throwing there only left an uncaught «Sin sesión» in
   * the console of every rack and profile, until the session layer swapped
   * the backend for the right one.
   */
  const userOrNull = async () => {
    const { data, error } = await askUser();
    if (data.user) return data.user.id;
    // «Nobody» only when the answer really is nobody. A network failure is
    // not an empty shelf: returned as [], it would be cached in the snapshot
    // and the local→cloud migration would mark the upload as done. So a
    // missing session is null, and anything else is thrown as it came.
    if (!error || isAuthSessionMissingError(error)) return null;
    throw error;
  };

  /** Quién mira, sin preguntarlo fuera: basta para no enseñarte lo tuyo. */
  const sessionUser = async () => (await sb.auth.getSession()).data.session?.user.id ?? null;

  // ---- la colección compartida (0037) -----------------------------------
  type Together = { list: string; count: number; people: any[] };
  /** [slug, id, de quién es la fila, cuándo entró], en el orden en que se enseñan */
  type SharedItem = [slug: string, releaseId: string, ownerId: string, addedAt: string];
  /** sin esa migración, la colección es la de siempre y no se vuelve a preguntar */
  let canShare = true;
  /** tu colección, en cuanto se han leído tus listas */
  let myCollection: string | undefined;
  const asking = new Map<string, Promise<unknown>>();
  const choosing = new Map<string, Promise<Record<string, string>>>();

  /** una función de compartir; `null` si no está, o si no compartes con nadie */
  const sharing = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T | null> => {
    if (!canShare) return null;
    const { data, error } = await sb.rpc(name, args);
    if (error && missingFunction(error)) canShare = false;
    else check({ error });
    return error ? null : ((data ?? null) as T | null);
  };
  /** lecturas: quien pregunta mientras hay otra igual en camino espera a esa */
  const readSharing = async <T>(name: string): Promise<T | null> => {
    if (!canShare || !(await sessionUser())) return null;
    let going = asking.get(name) as Promise<T | null> | undefined;
    if (!going) {
      going = sharing<T>(name).finally(() => asking.delete(name));
      asking.set(name, going);
    }
    return going;
  };
  const together = () => readSharing<Together>("shared_collection");
  /** los discos de todos, si entre esas listas está tu colección y la compartes */
  const sharedItemsIn = async (listIds: string[]) => {
    // sin saber cuál es la tuya, primero lo ligero: al mirar el rack de otra persona sobra traerla
    const mine = myCollection ?? (await together())?.list;
    if (!mine || !listIds.includes(mine)) return null;
    const all = await readSharing<{ list: string; items: SharedItem[] }>("shared_collection_items");
    return all && listIds.includes(all.list) ? all : null;
  };
  const isMyCollection = async (listId: string) =>
    myCollection ? listId === myCollection : (await together())?.list === listId;
  /** lo mismo aunque aún no la compartas: puede tener invitaciones que retirar */
  const isMine = async (listId: string) => {
    if (myCollection) return listId === myCollection;
    const { data, error } = await sb.from("lists").select("id, kind, owner_id").eq("id", listId).maybeSingle();
    check({ error });
    const row = data as ListRow | null;
    if (row?.kind !== "collection" || row.owner_id !== (await userOrNull())) return false;
    myCollection = row.id;
    return true;
  };
  const sharedReleases = (others_only: boolean) =>
    allRows((from, to) =>
      sb.rpc("shared_collection_releases", { others_only }).select("*").order("id").range(from, to),
    );

  /* Con nombre, para que los métodos puedan llamarse entre ellos: superponer
     las portadas elegidas hace falta en tres sitios y escribir la consulta tres
     veces es tener tres sitios donde se olvide. */
  const api: LibraryRepository & {
    _coversChosenBy(ownerId: string): Promise<Record<string, string>>;
  } = {
    async getCurrentProfile(): Promise<Profile | null> {
      const { data: auth } = await askUser();
      if (!auth.user) return null;
      const { data } = await sb
        .from("profiles")
        .select("id, username, display_name, avatar_url, verified")
        .eq("id", auth.user.id)
        .single();
      return data
        ? {
            id: data.id,
            username: data.username,
            displayName: data.display_name,
            avatarUrl: data.avatar_url,
            verified: Boolean(data.verified),
          }
        : null;
    },

    async listReleases() {
      const userId = await userOrNull();
      if (!userId) return [];
      // everything in any of my lists — the library is the union of them
      const own = allRows((from, to) =>
        sb
          .from("releases")
          .select("*, list_items!inner(list_id, lists!inner(owner_id))")
          .eq("list_items.lists.owner_id", userId)
          .order("id")
          .range(from, to),
      );
      /* Y lo que hay en los racks de otros que editas: sin esto, un rack
         compartido salía en tu estantería con huecos donde no tienes el disco.
         Cuáles son tuyos lo dice `useLibrary().own`. */
      const { data: shared, error: unread } = await sb
        .from("list_collaborators")
        .select("list_id")
        .eq("user_id", userId)
        .eq("status", "accepted");
      check({ error: unread });
      const sharedIds = ((shared ?? []) as { list_id: string }[]).map((r) => r.list_id);
      const [{ data, error }, others, partners] = await Promise.all([
        own,
        sharedIds.length
          ? allRows((from, to) =>
              sb
                .from("releases")
                .select("*, list_items!inner(list_id)")
                .in("list_items.list_id", sharedIds)
                .order("id")
                .range(from, to),
            )
          : { data: [], error: null },
        // y los de quien comparte la colección contigo
        together().then((t) => (t ? sharedReleases(true) : { data: [], error: null })),
      ]);
      // no poder leer tu estantería no es tenerla vacía
      check({ error });
      check({ error: others.error });
      check({ error: partners.error });
      const seen = new Set<string>();
      const rows = ([...(data ?? []), ...(others.data ?? []), ...partners.data] as unknown as ReleaseRow[]).filter((r) =>
        seen.has(r.id) ? false : (seen.add(r.id), true),
      );

      /* Las portadas que ha corregido esta persona, superpuestas al catálogo.
         Una consulta más para toda la biblioteca, y si la tabla todavía no
         existe en este entorno la estantería se dibuja igual. */
      let mine: Record<string, string> = {};
      try {
        const { data: chosen } = await sb
          .from("release_covers")
          .select("release_id, cover_url")
          .eq("user_id", userId);
        mine = Object.fromEntries(
          ((chosen ?? []) as { release_id: string; cover_url: string }[]).map((c) => [
            c.release_id,
            c.cover_url,
          ]),
        );
      } catch {
        /* sin tabla de portadas: manda el catálogo, que es el comportamiento
           de siempre */
      }

      return rows.map((r) => {
        const v = toVinyl(r);
        return mine[r.id] ? { ...v, cover: mine[r.id] } : v;
      });
    },

    async setReleaseCover(releaseSlug, cover) {
      const userId = await requireUser();
      const id = await releaseIdForWrite(releaseSlug);
      if (!id) throw new Error("El disco no está en el catálogo");
      const { error } = await sb
        .from("release_covers")
        .upsert(
          { user_id: userId, release_id: id, cover_url: cover },
          { onConflict: "user_id,release_id" },
        );
      if (error) throw new Error(error.message);
      choosing.delete(userId); // la que estuviera en camino salió antes del cambio
    },

    async upsertRelease(release) {
      const userId = await requireUser();
      // The catalogue is shared: if the record is already there we reuse it
      // rather than making a private copy — that is what lets us answer "who
      // else has this record?".
      if (await releaseIdForWrite(release.id)) return release;

      const { error: inserted } = await sb.from("releases").insert(toReleaseRow(release, userId));
      if (inserted?.code === "42501" && release.discogsId) {
        // desde 0024 el catálogo solo lo escribe el servidor: se le pide a él
        await importOnServer(release.discogsId);
        if (!(await releaseIdForWrite(release.id))) throw new Error("El disco no está en el catálogo");
        return release;
      }
      // 23505: otra persona lo metió a la vez; el disco está, que es lo que importa
      if (inserted && inserted.code !== "23505") throw new Error(inserted.message);
      return release;
    },

    async deleteRelease(releaseSlug) {
      const userId = await requireUser();
      const id = await releaseIdForWrite(releaseSlug);
      if (!id) return;
      await sharing("remove_from_shared_collection", { release: id });
      const { data: lists, error } = await sb.from("lists").select("id").eq("owner_id", userId);
      if (error) throw new Error(error.message);
      check(
        await sb
          .from("list_items")
          .delete()
          .eq("release_id", id)
          .in("list_id", (lists ?? []).map((l) => l.id)),
      );
    },

    async listLists() {
      const userId = await userOrNull();
      if (!userId) return [];
      /**
       * Your lists, and the ones you were invited to and said yes to.
       *
       * Accepting an invitation used to put a row in list_collaborators and
       * change nothing you could see: the list appeared on nobody's shelf but
       * its owner's, so the person who accepted was left holding a permission
       * with no door. A shared list is a list you have — it just is not one
       * you own, which is what sharedBy says on the way out.
       */
      const [own, shared, circle] = await Promise.all([
        sb.from("lists").select("*").eq("owner_id", userId).order("position"),
        sb
          .from("list_collaborators")
          .select("lists!inner(*, profiles!lists_owner_id_fkey!inner(id, username, display_name))")
          .eq("user_id", userId)
          .eq("status", "accepted"),
        together(),
      ]);

      check(own);
      check(shared);
      const mine = ((own.data ?? []) as ListRow[]).map(toList).map((l) =>
        circle && l.id === circle.list
          ? { ...l, itemCount: circle.count, sharedWith: circle.people.map(toShallow) }
          : l,
      );
      myCollection = mine.find((l) => l.kind === "collection")?.id;
      const partners = new Set(circle?.people.map((p) => p.id));
      const theirs = ((shared.data ?? []) as any[])
        .map((row) => row.lists)
        // la de quien ya la comparte contigo está dentro de la tuya
        .filter((l: any) => l && !(l.kind === "collection" && partners.has(l.owner_id)))
        .map((l: any) => ({
          ...toList(l as ListRow),
          sharedBy: {
            id: l.profiles.id,
            username: l.profiles.username,
            displayName: l.profiles.display_name,
          },
        }));

      // yours first, always: the shelf you built is not a peer of one you were
      // let into, and the two predefined ones have to stay at the top
      return [...mine, ...theirs];
    },

    async createList({ title, description = "", visibility = "public" }: NewListInput) {
      const userId = await requireUser();
      return toList(await insertList({ owner_id: userId, title, description, visibility, kind: "custom" }));
    },

    async renameList(listId, title) {
      // la dirección no cambia con el nombre: los enlaces ya compartidos siguen
      checkTouched(await sb.from("lists").update({ title }).eq("id", listId).select("id"));
    },

    async deleteList(listId) {
      const { data, error } = await sb.from("lists").delete().eq("id", listId).select("id");
      check({ error });
      if (data?.length) return;
      // cero filas: o ya estaba borrado (bien) o no te deja (no está borrado)
      const still = await sb.from("lists").select("id").eq("id", listId).maybeSingle();
      check(still);
      if (still.data) throw new Error("No se ha borrado nada");
    },

    async setListSort(listId, sortBy) {
      checkTouched(
        await sb
          .from("lists")
          .update({ sort_by: SORT_TO_DB[sortBy] })
          .eq("id", listId)
          .select("id"),
      );
    },

    async setListVisibility(listId, visibility) {
      checkTouched(await sb.from("lists").update({ visibility }).eq("id", listId).select("id"));
    },

    async listItems(listId) {
      const all = await sharedItemsIn([listId]);
      if (all) return all.items.map(([slug]) => slug);
      const { data } = await allRows((from, to) =>
        sb
          .from("list_items")
          .select("position, releases!inner(slug)")
          .eq("list_id", listId)
          .order("position")
          .order("release_id")
          .range(from, to),
      );
      return ((data ?? []) as unknown as { releases: { slug: string } }[]).map(
        (r) => r.releases.slug,
      );
    },

    async itemsOfLists(listIds) {
      if (listIds.length === 0) return {};
      const [{ data, error }, all] = await Promise.all([
        allRows((from, to) =>
          sb
            .from("list_items")
            .select("list_id, position, releases!inner(slug)")
            .in("list_id", listIds)
            .order("position")
            .order("release_id")
            .order("list_id")
            .range(from, to),
        ),
        sharedItemsIn(listIds),
      ]);
      check({ error });
      const out: Record<string, string[]> = {};
      for (const id of listIds) out[id] = [];
      for (const row of (data ?? []) as any[]) {
        (out[row.list_id] ??= []).push(row.releases.slug);
      }
      if (all) out[all.list] = all.items.map(([slug]) => slug);
      return out;
    },

    async addToList(listId, releaseSlug) {
      const id = await releaseIdForWrite(releaseSlug);
      // sin la ficha en el catálogo no hay nada que guardar: eso es un fallo
      if (!id) throw new Error("El disco no está en el catálogo");
      // compartida, entra en la tuya; y si lo acababas de quitar, vuelve donde estaba
      if ((await isMyCollection(listId)) && (await sharing<boolean>("add_to_shared_collection", { release: id })))
        return;
      const { count, error } = await sb
        .from("list_items")
        .select("*", { count: "exact", head: true })
        .eq("list_id", listId);
      if (error) throw new Error(error.message);
      // Ya estar es no hacer nada. Un upsert reescribía la fila (y movía el
      // disco al final), y desde 0020 reescribir es solo cosa de la posición.
      check(
        await sb
          .from("list_items")
          .upsert(
            { list_id: listId, release_id: id, position: count ?? 0 },
            { onConflict: "list_id,release_id", ignoreDuplicates: true },
          ),
      );
    },

    async removeFromList(listId, releaseSlug) {
      const id = await releaseIdForWrite(releaseSlug);
      if (!id) return;
      // compartida, sale de la de todos: si no, seguiría ahí
      if ((await isMyCollection(listId)) && (await sharing<boolean>("remove_from_shared_collection", { release: id })))
        return;
      const { data, error } = await sb
        .from("list_items")
        .delete()
        .eq("list_id", listId)
        .eq("release_id", id)
        .select("release_id");
      check({ error });
      if (data?.length) return;
      // cero filas: o ya no estaba (bien) o no te deja (sigue ahí)
      const still = await sb
        .from("list_items")
        .select("release_id")
        .eq("list_id", listId)
        .eq("release_id", id)
        .maybeSingle();
      check(still);
      if (still.data) throw new Error("No se ha quitado nada");
    },

    async reorderList(listId, fromIndex, toIndex) {
      const all = await sharedItemsIn([listId]);
      if (all) {
        const moved = all.items[fromIndex];
        if (!moved) return;
        // el orden es del grupo: el de la colección de cada uno no cambia
        if (await sharing("move_in_shared_collection", { release: moved[1], to_place: toIndex }))
          return check(await sb.from("lists").update({ sort_by: "custom" }).eq("id", listId));
      }
      const { data, error } = await allRows((from, to) =>
        sb
          .from("list_items")
          .select("release_id, position")
          .eq("list_id", listId)
          .order("position")
          .order("release_id")
          .range(from, to),
      );
      check({ error });
      const before = (data ?? []) as { release_id: string; position: number }[];
      const rows = [...before];
      const [moved] = rows.splice(fromIndex, 1);
      if (!moved) return;
      rows.splice(toIndex, 0, moved);

      const place = (release_id: string, position: number) =>
        sb
          .from("list_items")
          .update({ position })
          .eq("list_id", listId)
          .eq("release_id", release_id)
          .select("release_id");
      const was = new Map(before.map((r) => [r.release_id, r.position]));
      const changed = rows
        .map((r, position) => ({ release_id: r.release_id, position }))
        .filter((r) => was.get(r.release_id) !== r.position);
      const results = await Promise.all(changed.map((r) => place(r.release_id, r.position)));
      try {
        results.forEach(checkTouched);
      } catch (e) {
        /* Medio orden nuevo y medio viejo no es ninguno de los dos, y
           «Reintentar» movería otro disco: se devuelve cada uno a su sitio. */
        await Promise.all(changed.map((r) => place(r.release_id, was.get(r.release_id)!)));
        throw e;
      }
      // sin contar filas: quien colabora mueve discos, pero el rack es del dueño
      check(await sb.from("lists").update({ sort_by: "custom" }).eq("id", listId));
    },

    // ---- community: the bridge, served by SQL functions -------------------
    async listsWithRelease(releaseSlug): Promise<ListWithRecord[]> {
      const id = await releaseIdOf(releaseSlug);
      if (!id) return [];
      const { data } = await sb.rpc("lists_with_release", { target_release: id });
      return ((data ?? []) as any[]).map((r) => ({
        id: r.list_id,
        ownerId: r.owner_id,
        title: r.title,
        // the real address: slugify(title) missed "Mi Colección", whose slug is "coleccion"
        slug: r.slug ?? slugify(r.title),
        description: r.description ?? "",
        kind: "custom",
        visibility: "public",
        sortBy: "custom",
        position: 0,
        itemCount: r.item_count,
        updatedAt: r.updated_at,
        saves: withoutMoves("saves", r.list_id, Number(r.saves ?? 0)),
        likes: withoutMoves("likes", r.list_id, Number(r.likes ?? 0)),
        owner: {
          id: r.owner_id,
          username: r.owner_handle,
          displayName: r.owner_name,
          avatarUrl: null,
        },
      }));
    },

    async friendsWithRelease(releaseSlug): Promise<FriendWithRecord[]> {
      const id = await releaseIdOf(releaseSlug);
      if (!id) return [];
      const { data } = await sb.rpc("friends_with_release", { target_release: id });
      return ((data ?? []) as any[]).filter((r) => !isOfficial(r.user_id)).map((r) => ({
        user: {
          id: r.user_id,
          username: r.username,
          displayName: r.display_name,
          avatarUrl: r.avatar_url,
        },
        viaListId: r.list_id,
        viaListTitle: r.list_title,
      }));
    },

    async threadsOf(record) {
      const key = albumKey(record);
      const title = record.title.trim();
      if (!title) return NO_THREADS;
      // todas las ediciones del álbum: el nombre lo acota aquí, `albumKey` lo confirma
      const { data: found, error } = await sb
        .from("releases")
        .select("id, title, artist")
        .ilike("title", title.replace(/[\\%_]/g, "\\$&"))
        .limit(200);
      if (error) throw new Error(error.message);
      const ids = (found ?? []).filter((r) => albumKey(r) === key).map((r) => r.id as string);
      if (!ids.length) return NO_THREADS;

      const { data: items, error: failed } = await sb
        .from("list_items")
        .select(
          "list_id, lists!inner(*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url))",
        )
        .in("release_id", ids)
        .eq("lists.visibility", "public")
        .order("added_at", { ascending: false })
        .limit(120);
      if (failed) throw new Error(failed.message);
      const me = await userOrNull();
      const lists = new Map<string, ListWithRecord>();
      for (const row of (items ?? []) as any[])
        if (row.lists.owner_id !== me) lists.set(row.list_id, withOwner(row.lists));
      if (!lists.size) return NO_THREADS;

      const owners = [...new Set([...lists.values()].map((l) => l.ownerId))];
      const [mine, inside, chosen] = await Promise.all([
        me
          ? sb.from("follows").select("following_id").eq("follower_id", me).in("following_id", owners)
          : null,
        // lo último de cada rack, sin canciones, que aquí no se leen. De las
        // colecciones solo interesa de quién son: no salen entre los racks.
        sb
          .from("lists")
          .select(
            "id, list_items(added_at, releases!inner(id, slug, discogs_id, title, artist, year, genre, label, country, cover_url, preview_url, palette))",
          )
          .in("id", [...lists.values()].filter((l) => l.kind !== "collection").map((l) => l.id).slice(0, 40))
          .order("added_at", { referencedTable: "list_items", ascending: false })
          .limit(48, { referencedTable: "list_items" }),
        // la portada que eligió su dueño; sin esa tabla, la del catálogo
        sb.from("release_covers").select("user_id, release_id, cover_url").in("user_id", owners),
      ]);
      const covers = new Map(
        ((chosen.data ?? []) as any[]).map((c) => [`${c.user_id}:${c.release_id}`, c.cover_url as string]),
      );
      const records = new Map<string, Vinyl[]>();
      for (const l of (inside.data ?? []) as any[]) {
        const owner = lists.get(l.id)?.ownerId;
        records.set(
          l.id,
          l.list_items.map((i: any) => {
            const v = toVinyl(i.releases);
            return { ...v, cover: covers.get(`${owner}:${i.releases.id}`) ?? v.cover };
          }),
        );
      }
      return weave(
        record,
        [...lists.values()].map((l) => ({ ...l, records: records.get(l.id) ?? [] })),
        new Set(
          ((mine?.data ?? []) as { following_id: string }[]).map((f) => f.following_id).filter((id) => !isOfficial(id)),
        ),
        me,
      );
    },

    async recordBySlug(slug) {
      const { data, error } = await sb.from("releases").select("*").eq("slug", slug).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? toVinyl(data as ReleaseRow) : null;
    },

    async getProfile(handleOrId) {
      // a uuid is an id, anything else is a handle
      const isId = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(handleOrId);
      const { data } = await sb
        .from("profiles")
        .select("id, username, display_name, avatar_url, verified")
        .eq(isId ? "id" : "username", handleOrId)
        .maybeSingle();
      return data
        ? {
            id: data.id,
            username: data.username,
            displayName: data.display_name,
            avatarUrl: data.avatar_url,
            verified: Boolean(data.verified),
          }
        : null;
    },

    async listsOfProfile(profileId): Promise<ListWithRecord[]> {
      const [{ data, error }, circle] = await Promise.all([
        sb
          .from("lists")
          .select("*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url)")
          .eq("owner_id", profileId)
          .eq("visibility", "public")
          .order("position"),
        // solo la tuya: en el perfil de otra persona se ven los suyos y nada más
        sessionUser().then((me) => (me === profileId ? together() : null)),
      ]);
      // un fallo no es «no tiene racks»: dejaría en blanco lo que ya se veía
      check({ error });
      return ((data ?? []) as any[])
        .map(withOwner)
        .map((l) =>
          circle && l.id === circle.list
            ? { ...l, itemCount: circle.count, sharedWith: circle.people.map(toShallow) }
            : l,
        );
    },

    async rackByLink(username, slug) {
      const { data, error } = await sb
        .rpc("rack_by_link", { handle: username, rack_slug: slug })
        .select("*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url)")
        .maybeSingle();
      if (error && !missingFunction(error)) throw new Error(error.message);
      if (!error) {
        if (!data) return null;
        const items = await allRows((from, to) =>
          sb
            .rpc("rack_items_by_link", { handle: username, rack_slug: slug })
            .select("position, releases!inner(*)")
            .order("position")
            .order("release_id")
            .range(from, to),
        );
        check(items);
        const list = withOwner(data);
        const circle = await sharedItemsIn([list.id]);
        if (circle)
          return {
            list: { ...list, itemCount: circle.items.length },
            releases: await api.releasesOfList(list.id),
          };
        const chosen = await api._coversChosenBy(list.ownerId);
        return {
          list,
          releases: (items.data as any[]).map((r) => {
            const v = toVinyl(r.releases);
            return chosen[r.releases.id] ? { ...v, cover: chosen[r.releases.id] } : v;
          }),
        };
      }
      // sin esa función todavía (0026): la dirección basta para leerlo
      const { data: row } = await sb
        .from("lists")
        .select("*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url)")
        .eq("profiles.username", username)
        .eq("slug", slug)
        .maybeSingle();
      return row ? { list: withOwner(row), releases: await api.releasesOfList((row as any).id) } : null;
    },

    /**
     * Las portadas que ha elegido una persona, para superponerlas.
     *
     * La portada de un disco es la del catálogo salvo que su dueño haya dicho
     * que la suya es otra — y esa corrección tiene que verse en todas partes
     * donde se enseña su estantería, no solo cuando la mira él. Si no, cada
     * pantalla enseña un disco distinto y la corrección parece no haber
     * funcionado.
     *
     * Devuelve un mapa vacío si la tabla todavía no existe en este entorno.
     */
    // varios racks de la misma persona leídos a la vez: una sola consulta
    _coversChosenBy(ownerId: string): Promise<Record<string, string>> {
      const going = choosing.get(ownerId);
      if (going) return going;
      const read = (async () => {
        try {
          const { data } = await sb
            .from("release_covers")
            .select("release_id, cover_url")
            .eq("user_id", ownerId);
          return Object.fromEntries(
            ((data ?? []) as { release_id: string; cover_url: string }[]).map((c) => [
              c.release_id,
              c.cover_url,
            ]),
          );
        } catch {
          return {};
        } finally {
          choosing.delete(ownerId);
        }
      })();
      choosing.set(ownerId, read);
      return read;
    },

    async coversOfLists(listIds) {
      if (listIds.length === 0) return {};
      const { data } = await sb
        .from("list_items")
        .select("list_id, added_at, releases!inner(id, cover_url), lists!inner(owner_id)")
        .in("list_id", listIds)
        // newest first: the crate shows what went in last, which is the only
        // ordering that makes a preview worth looking at twice
        .order("added_at", { ascending: false })
        .limit(400);
      const rows = (data ?? []) as any[];
      /* Una consulta por dueño y no una por fila: en Explorar hay doce cajones
         de seis personas distintas. */
      const owners = Array.from(new Set(rows.map((r) => r.lists?.owner_id).filter(Boolean)));
      const chosen: Record<string, Record<string, string>> = {};
      await Promise.all(
        owners.map(async (o) => {
          chosen[o] = await api._coversChosenBy(o);
        }),
      );

      const out: Record<string, string[]> = {};
      for (const row of rows) {
        const owner = row.lists?.owner_id;
        const url = chosen[owner]?.[row.releases?.id] ?? row.releases?.cover_url;
        if (!url) continue;
        const bucket = (out[row.list_id] ??= []);
        // six, not three: the crate shows three and the hover card shows six.
        // One request answers both rather than the screen making two.
        if (bucket.length < 6) bucket.push(url);
      }
      const all = await sharedItemsIn(listIds);
      if (all) {
        const latest = [...all.items].sort((a, b) => b[3].localeCompare(a[3])).slice(0, 12);
        const [found, mine] = await Promise.all([
          sb.from("releases").select("id, cover_url").in("id", latest.map(([, id]) => id)),
          sessionUser().then((me) => (me ? api._coversChosenBy(me) : {}) as Record<string, string>),
        ]);
        check(found);
        const covers = new Map(((found.data ?? []) as any[]).map((r) => [r.id, r.cover_url]));
        out[all.list] = latest.flatMap(([, id]) => mine[id] ?? covers.get(id) ?? []).slice(0, 6);
      }
      return out;
    },

    async releasesOfList(listId) {
      const all = await sharedItemsIn([listId]);
      if (all) {
        const [found, me] = await Promise.all([sharedReleases(false), sessionUser()]);
        check(found);
        const mine = me ? await api._coversChosenBy(me) : {};
        const byId = new Map((found.data as ReleaseRow[]).map((r) => [r.id, r]));
        return all.items.flatMap(([, id]) => {
          const row = byId.get(id);
          return row ? { ...toVinyl(row), cover: mine[id] ?? row.cover_url } : [];
        });
      }
      const { data, error } = await allRows((from, to) =>
        sb
          .from("list_items")
          .select("position, releases!inner(*), lists!inner(owner_id)")
          .eq("list_id", listId)
          .order("position")
          .order("release_id")
          .range(from, to),
      );
      check({ error });
      const rows = (data ?? []) as unknown as {
        releases: ReleaseRow;
        lists: { owner_id: string };
      }[];
      const ownerId = rows[0]?.lists?.owner_id;
      /* La estantería se enseña como la ve su dueño: si él corrigió una
         portada, es la suya la que sale también para quien pasa por delante. */
      const chosen = ownerId ? await api._coversChosenBy(ownerId) : {};
      return rows.map((r) => {
        const v = toVinyl(r.releases);
        return chosen[r.releases.id] ? { ...v, cover: chosen[r.releases.id] } : v;
      });
    },

    // ---- discovery --------------------------------------------------------
    async searchProfiles(query) {
      if (!query.trim()) return [];
      // search_profiles returns setof profiles, so the new column arrives on
      // its own — one of the few places where "select *" earns its keep
      // Un fallo no es «nadie se llama así»: se lanza, y quien busca dice
      // «no hemos podido buscar» en vez de «nada para…» (F8, como popularLists)
      const { data, error } = await sb.rpc("search_profiles", { q: query.trim() });
      if (error) throw error;
      return ((data ?? []) as any[]).map(toProfile);
    },

    async searchLists(query) {
      if (!query.trim()) return [];
      const { data, error } = await sb
        .from("lists")
        .select("*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url)")
        .eq("visibility", "public")
        .ilike("title", `%${query.trim()}%`)
        .order("item_count", { ascending: false })
        .limit(20);
      // lo mismo: vacío y bien es [], mal se lanza
      if (error) throw error;
      return ((data ?? []) as any[]).map(withOwner);
    },

    async activity(): Promise<ActivityEvent[]> {
      // One round trip for four verbs: see supabase/migrations/0011_activity.sql.
      // Grouping happens in lib/activity.ts, on rows, not in SQL — the rule for
      // what counts as "one thing that happened" is a design decision and it
      // belongs where it can be read and changed.
      const { data } = await sb.rpc("activity_for_me", { max_rows: 160 });
      return withoutEchoes(((data ?? []) as any[]).map((r) => ({
        // the tuple that identifies the event; there is no id column because
        // none of the four source tables has one
        id: `${r.kind}:${r.actor_id}:${r.list_id ?? r.target_id ?? ""}:${r.release_slug ?? ""}:${r.at}`,
        kind: r.kind,
        at: r.at,
        actor: {
          id: r.actor_id,
          username: r.actor_handle,
          displayName: r.actor_name,
          avatarUrl: r.actor_avatar,
        },
        list: r.list_id
          ? {
              id: r.list_id,
              title: r.list_title,
              slug: r.list_slug,
              ownerId: r.list_owner_id,
              ownerHandle: r.list_owner_handle,
            }
          : undefined,
        target: r.target_id
          ? {
              id: r.target_id,
              username: r.target_handle,
              displayName: r.target_name,
              avatarUrl: r.target_avatar,
            }
          : undefined,
        release: r.release_slug
          ? {
              slug: r.release_slug,
              title: r.release_title,
              artist: r.release_artist,
              cover: r.release_cover,
            }
          : undefined,
        mine: Boolean(r.mine),
      })));
    },

    async popularLists() {
      /* Un fallo no es una lista vacía: si se devolvía [], Explorar decía
         «todavía no hay racks» con mala cobertura en vez de «no hemos podido
         cargar Explorar · Reintentar». Vacío y bien es []; mal, se lanza. */
      const me = await sessionUser();
      let racks = sb
        .from("lists")
        .select("*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url)")
        .eq("visibility", "public")
        // una colección entera o unos deseos no son un rack
        .eq("kind", "custom")
        .gt("item_count", 0);
      // los tuyos ya los conoces
      if (me) racks = racks.neq("owner_id", me);
      const { data, error } = await racks
        // guardadas primero, me gusta para desempatar, y sólo entonces el
        // tamaño. Ordenar por item_count enseñaba la lista más larga, que es
        // casi siempre la de alguien que volcó su colección entera.
        .order("save_count", { ascending: false })
        .order("like_count", { ascending: false })
        .order("item_count", { ascending: false })
        .limit(24);
      if (error) throw error;
      return ((data ?? []) as any[]).map(withOwner);
    },

    async exploreLists() {
      const me = await sessionUser();
      /* Un viaje para todo: elegir pide saber qué hay dentro de cada rack, y
         preguntarlo rack a rack eran seis idas y vueltas para doce discos. Sin
         canciones, que se leen al abrir el disco. Con la portada que haya
         corregido cada dueño, como en `releasesOfList`. */
      const read = async (kind: "custom" | "collection", lists: number, records: number) => {
        let q = sb
          .from("lists")
          .select(
            "*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url)," +
              " list_items(added_at, releases(slug, discogs_id, title, artist, year, genre, label, country," +
              " cover_url, preview_url, release_covers(user_id, cover_url)))",
          )
          .eq("visibility", "public")
          .eq("kind", kind)
          .gt("item_count", 0);
        if (me) q = q.neq("owner_id", me);
        const { data, error } = await q
          .order("save_count", { ascending: false })
          .order("like_count", { ascending: false })
          .order("updated_at", { ascending: false })
          .limit(lists)
          .order("added_at", { referencedTable: "list_items", ascending: false })
          .limit(records, { referencedTable: "list_items" });
        if (error) throw error;
        return ((data ?? []) as any[]).map((row) => ({
          ...withOwner(row),
          records: ((row.list_items ?? []) as any[])
            .filter((i) => i.releases)
            .map(({ releases: r }) => ({
              ...toVinyl(r),
              cover:
                (r.release_covers ?? []).find((c: any) => c.user_id === row.owner_id)?.cover_url ?? r.cover_url,
            })),
        }));
      };
      const [racks, collections] = await Promise.all([read("custom", 48, 12), read("collection", 16, 40)]);
      return { racks, collections };
    },

    async suggestedProfiles() {
      /**
       * Ranked, not listed. See 0014_people_for_me.sql for the reasoning: what
       * you have in common first, then who the people you trust follow, then
       * popularity as a capped tiebreak. The alternative — the twelve newest
       * accounts — showed everybody the same screen, which is the opposite of
       * a suggestion.
       */
      const { data, error } = await sb.rpc("people_for_me", { max_rows: 24 });
      if (error) throw error;
      // a quien has bloqueado no se te propone
      const blocked = new Set((await api.blockedProfiles().catch(() => [])).map((p) => p.id));
      return ((data ?? []) as any[]).filter((r) => !blocked.has(r.id) && !isOfficial(r.id)).map((r) => ({
        id: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: r.avatar_url,
        shared: r.shared ?? 0,
        mutuals: r.mutuals ?? 0,
        followers: r.followers ?? 0,
        covers: (r.covers ?? []).filter(Boolean),
        chosen: Boolean(r.chosen),
        verified: Boolean(r.verified),
      }));
    },

    async followedLists() {
      const userId = await userOrNull();
      if (!userId) return [];
      const { data } = await sb
        .from("list_follows")
        .select("lists!inner(*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url))")
        .eq("user_id", userId);
      return ((data ?? []) as any[]).map((row) => withOwner(row.lists));
    },

    /* Rackr Club no es alguien a quien seguir: ni sale en estas listas ni suma.
       Con la 0038 no hay filas suyas; estos filtros son para antes de ponerla. */
    async followersOf(profileId) {
      if (isOfficial(profileId)) return [];
      const { data } = await sb
        .from("follows")
        .select("profiles!follows_follower_id_fkey(id, username, display_name, avatar_url)")
        .eq("following_id", profileId);
      return ((data ?? []) as any[]).map((r) => toProfile(r.profiles));
    },

    async followingOf(profileId) {
      const { data } = await sb
        .from("follows")
        .select("profiles!follows_following_id_fkey(id, username, display_name, avatar_url)")
        .eq("follower_id", profileId)
        .neq("following_id", OFFICIAL_ID);
      return ((data ?? []) as any[]).map((r) => toProfile(r.profiles));
    },

    async likeList(listId) {
      const userId = await requireUser();
      const { error } = await sb.from("list_likes").insert({ user_id: userId, list_id: listId });
      // dar dos veces al corazón no es un error que merezca un aviso rojo
      if (error && error.code !== "23505") throw new Error(error.message);
    },

    async unlikeList(listId) {
      const userId = await requireUser();
      const { error } = await sb
        .from("list_likes")
        .delete()
        .eq("user_id", userId)
        .eq("list_id", listId);
      if (error) throw new Error(error.message);
    },

    async likedLists() {
      const { data: auth } = await askUser();
      if (!auth.user) return [];
      const { data } = await sb.from("list_likes").select("list_id").eq("user_id", auth.user.id);
      return ((data ?? []) as any[]).map((r) => r.list_id as string);
    },

    async likedRacks() {
      const userId = await userOrNull();
      if (!userId) return [];
      // `!inner`: uno borrado o que ya no puedes ver se cae solo, sin error
      const { data, error } = await sb
        .from("list_likes")
        .select("created_at, lists!inner(*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url))")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => withOwner(r.lists));
    },

    async likersOf(listId) {
      const [{ data, error }, blocked] = await Promise.all([
        sb
          .from("list_likes")
          .select("created_at, profiles!list_likes_user_id_fkey!inner(id, username, display_name, avatar_url)")
          .eq("list_id", listId)
          .order("created_at", { ascending: false })
          .limit(200),
        api.blockedProfiles().catch(() => []),
      ]);
      if (error) throw error;
      const out = new Set(blocked.map((p) => p.id));
      return ((data ?? []) as any[]).map((r) => toProfile(r.profiles)).filter((p) => !out.has(p.id));
    },

    async follow(kind, id) {
      const userId = await requireUser();
      if (kind === "profile" && isOfficial(id)) return;
      const { error } =
        kind === "profile"
          ? await sb.from("follows").insert({ follower_id: userId, following_id: id })
          : await sb.from("list_follows").insert({ user_id: userId, list_id: id });
      // ya le seguías: es lo que querías
      if (error && error.code !== "23505") throw new Error(error.message);
    },

    async unfollow(kind, id) {
      const userId = await requireUser();
      if (kind === "profile" && isOfficial(id)) return;
      check(
        kind === "profile"
          ? await sb.from("follows").delete().eq("follower_id", userId).eq("following_id", id)
          : await sb.from("list_follows").delete().eq("user_id", userId).eq("list_id", id),
      );
    },

    async following() {
      const userId = await userOrNull();
      if (!userId) return { profiles: [], lists: [] };
      const [{ data: profiles }, { data: lists }] = await Promise.all([
        sb.from("follows").select("following_id").eq("follower_id", userId).neq("following_id", OFFICIAL_ID),
        sb.from("list_follows").select("list_id").eq("user_id", userId),
      ]);
      return {
        profiles: (profiles ?? []).map((r) => r.following_id as string),
        lists: (lists ?? []).map((r) => r.list_id as string),
      };
    },

    // ---- profiles ---------------------------------------------------------
    async relationship(profileId): Promise<Relationship> {
      const userId = await requireUser();
      if (userId === profileId) return { following: false, followsYou: false, isYou: true };
      if (isOfficial(profileId)) return { following: false, followsYou: false, isYou: false };
      // both directions in one round trip: the button and the badge next to it
      // must never disagree, and two requests can land out of order
      const { data } = await sb
        .from("follows")
        .select("follower_id, following_id")
        .or(
          `and(follower_id.eq.${userId},following_id.eq.${profileId}),` +
            `and(follower_id.eq.${profileId},following_id.eq.${userId})`,
        );
      const rows = (data ?? []) as { follower_id: string; following_id: string }[];
      return {
        following: rows.some((r) => r.follower_id === userId),
        followsYou: rows.some((r) => r.follower_id === profileId),
        isYou: false,
      };
    },

    async profileStats(profileId): Promise<ProfileStats> {
      // counts only: head + exact tells Postgres to count without shipping rows
      const [lists, followers, following, collection, me] = await Promise.all([
        sb
          .from("lists")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", profileId)
          .eq("kind", "custom"),
        sb
          .from("follows")
          .select("follower_id", { count: "exact", head: true })
          .eq("following_id", profileId),
        sb
          .from("follows")
          .select("following_id", { count: "exact", head: true })
          .eq("follower_id", profileId)
          .neq("following_id", OFFICIAL_ID),
        sb
          .from("lists")
          .select("item_count")
          .eq("owner_id", profileId)
          .eq("kind", "collection")
          .maybeSingle(),
        sessionUser(),
      ]);
      const circle = me === profileId ? await together() : null;
      return {
        records: circle?.count ?? (collection.data?.item_count as number | undefined) ?? 0,
        lists: lists.count ?? 0,
        followers: isOfficial(profileId) ? 0 : (followers.count ?? 0),
        following: following.count ?? 0,
      };
    },

    async updateProfile(patch: ProfilePatch) {
      const userId = await requireUser();
      const row: Record<string, unknown> = {};
      if (patch.displayName !== undefined) row.display_name = patch.displayName;
      if (patch.username !== undefined) row.username = patch.username;
      if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl;
      const { data, error } = await sb
        .from("profiles")
        .update(row)
        .eq("id", userId)
        .select("id, username, display_name, avatar_url, verified")
        .single();
      // the unique index on username is the real check; surface its refusal
      // instead of pretending the save worked
      if (error) throw new Error(error.message);
      return toProfile(data);
    },

    /* La tabla guarda el uuid del disco y la app lo conoce por su slug: se
       traduce al leer y al escribir. */
    async picksOf(profileId) {
      const { data, error } = await sb
        .from("profile_picks")
        .select("position, release_id, releases!inner(slug)")
        .eq("user_id", profileId)
        .order("position");
      check({ error });
      return ((data ?? []) as unknown as { releases: { slug: string } }[]).map((r) => r.releases.slug);
    },

    async setPicks(releaseSlugs) {
      const userId = await requireUser();
      const slugs = releaseSlugs.slice(0, 3);

      // primero, saber qué se va a guardar: si esto falla no se ha tocado nada
      const ids = new Map<string, string>();
      if (slugs.length) {
        const { data, error } = await sb.from("releases").select("id, slug").in("slug", slugs);
        check({ error });
        for (const r of (data ?? []) as { id: string; slug: string }[]) ids.set(r.slug, r.id);
      }
      const picked = slugs.map((slug) => {
        const id = ids.get(slug);
        if (!id) throw new Error("El disco no está en el catálogo");
        return id;
      });

      // Los tres de una vez, o ninguno (migración 0023).
      const { error } = await sb.rpc("set_my_picks", { picked });
      if (!error) return;
      if (!missingFunction(error)) throw new Error(error.message);

      /* Sin esa función todavía: se quitan y se ponen, y si ponerlos falla se
         devuelven los que había. */
      const rowsOf = (list: string[]) =>
        list.map((release_id, position) => ({ user_id: userId, release_id, position }));
      const before = await sb
        .from("profile_picks")
        .select("release_id, position")
        .eq("user_id", userId)
        .order("position");
      check(before);
      check(await sb.from("profile_picks").delete().eq("user_id", userId));
      if (!picked.length) return;
      const added = await sb.from("profile_picks").insert(rowsOf(picked));
      if (added.error) {
        const old = ((before.data ?? []) as { release_id: string }[]).map((r) => r.release_id);
        if (old.length) await sb.from("profile_picks").insert(rowsOf(old));
        throw new Error(added.error.message);
      }
    },

    // ---- tu copia -------------------------------------------------------
    /* Privada (RLS: solo su dueño). Si la tabla todavía no existe en esta
       base de datos (migración 0022 sin aplicar), la copia se guarda en este
       navegador y se sube sola la primera vez que la tabla responde. */
    async copyOf(releaseSlug) {
      const userId = await userOrNull();
      if (!userId) return null;
      const local = readLocalCopies(userId);
      // no poder preguntar no es «no tienes copia»: eso acababa borrándola
      const releaseId = await releaseIdForWrite(releaseSlug);
      if (!releaseId) return local[releaseSlug] ?? null;
      const { data, error } = await sb
        .from("copies")
        .select("note, media, sleeve, paid")
        .eq("user_id", userId)
        .eq("release_id", releaseId)
        .maybeSingle();
      if (error) {
        if (missingTable(error)) return local[releaseSlug] ?? null;
        throw new Error(error.message);
      }
      if (local[releaseSlug]) {
        // estaba esperando en el navegador: ahora que hay sitio, se sube
        await this.setCopy(releaseSlug, local[releaseSlug]);
        return local[releaseSlug];
      }
      return data ? cleanCopy({ ...data, paid: data.paid === null ? null : Number(data.paid) }) : null;
    },

    async copies() {
      const userId = await requireUser();
      const { data, error } = await allRows((from, to) =>
        sb
          .from("copies")
          .select("note, media, sleeve, paid, releases(slug)")
          .eq("user_id", userId)
          .order("release_id")
          .range(from, to),
      );
      if (error && !missingTable(error)) throw new Error(error.message);
      const out: Record<string, Copy> = {};
      for (const { releases, ...copy } of data as any[])
        if (releases?.slug) out[releases.slug] = cleanCopy(copy);
      // lo que aún espera en este navegador es más nuevo que lo guardado
      return { ...out, ...readLocalCopies(userId) };
    },

    async setCopy(releaseSlug, copy) {
      const userId = await requireUser();
      const releaseId = await releaseIdForWrite(releaseSlug);
      if (!releaseId) throw new Error("Ese disco no está en el catálogo");
      const clean = copy ? cleanCopy(copy) : null;
      const { error } =
        !clean || isEmptyCopy(clean)
          ? await sb.from("copies").delete().eq("user_id", userId).eq("release_id", releaseId)
          : await sb.from("copies").upsert(
              { user_id: userId, release_id: releaseId, ...clean, updated_at: new Date().toISOString() },
              { onConflict: "user_id,release_id" },
            );
      if (error) {
        if (missingTable(error)) {
          if (!writeLocalCopy(userId, releaseSlug, clean)) throw new Error("No cabe en este navegador");
          return;
        }
        throw new Error(error.message);
      }
      writeLocalCopy(userId, releaseSlug, null);
    },

    async isUsernameAvailable(username) {
      const clean = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(clean)) return false;
      const userId = await requireUser();
      const { data } = await sb
        .from("profiles")
        .select("id")
        .eq("username", clean)
        .maybeSingle();
      return !data || data.id === userId;
    },

    // ---- keeping other people's lists -------------------------------------
    async savedLists(): Promise<SavedList[]> {
      const userId = await userOrNull();
      if (!userId) return [];
      const { data } = await sb
        .from("list_follows")
        .select("created_at, lists!inner(*, profiles!lists_owner_id_fkey!inner(username, display_name, avatar_url))")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      return ((data ?? []) as any[]).map((row) => ({
        ...withOwner(row.lists),
        savedAt: row.created_at as string,
      }));
    },

    async saveList(listId) {
      const userId = await requireUser();
      const { error } = await sb.from("list_follows").insert({ user_id: userId, list_id: listId });
      /**
       * Thrown, not swallowed.
       *
       * This used to discard the error, so a save that the database refused —
       * a list you cannot read, a row that is already there, a policy you do
       * not satisfy — looked exactly like a save that worked: the button said
       * "Guardada" and the list was gone again on the next load. The button
       * already knows how to put itself back and say so; it just never got
       * told. Duplicates are the one case that is not a failure, because
       * saving something twice is what the user wanted anyway.
       */
      if (error && error.code !== "23505") throw new Error(error.message);
    },

    async unsaveList(listId) {
      const userId = await requireUser();
      const { error } = await sb
        .from("list_follows")
        .delete()
        .eq("user_id", userId)
        .eq("list_id", listId);
      if (error) throw new Error(error.message);
    },

    async duplicateList(listId, title) {
      const userId = await requireUser();
      const { data: source } = await sb
        .from("lists")
        .select("title, description, item_count")
        .eq("id", listId)
        .maybeSingle();
      const { data: items, error: unread } = await allRows((from, to) =>
        sb
          .from("list_items")
          .select("release_id, position")
          .eq("list_id", listId)
          .order("position")
          .order("release_id")
          .range(from, to),
      );
      check({ error: unread });
      // uno «con enlace» solo se lee entero si lo tienes guardado, y uno al que
      // te invitan, cuando aceptas: mejor decirlo que dejar una copia vacía
      if (!source || (source.item_count > 0 && items.length === 0))
        throw new Error("Guarda este rack antes de copiarlo.");
      const name = title ?? `${source.title} (copia)`;
      const created = await insertList({
        owner_id: userId,
        title: name,
        description: source.description ?? "",
        kind: "custom",
      });
      if (items.length) {
        const { error: uncopied } = await sb.from("list_items").insert(
          (items as { release_id: string; position: number }[]).map((i) => ({
            list_id: created.id,
            release_id: i.release_id,
            position: i.position,
            added_by: userId,
          })),
        );
        if (uncopied) {
          // un rack vacío con el nombre del otro no es una copia
          await sb.from("lists").delete().eq("id", created.id);
          throw new Error(uncopied.message);
        }
      }
      return toList(created);
    },

    // ---- collaboration ----------------------------------------------------
    async collaboratorsOf(listId): Promise<Collaborator[]> {
      const [{ data: list }, { data: rows }, circle] = await Promise.all([
        sb
          .from("lists")
          .select("created_at, profiles!lists_owner_id_fkey!inner(id, username, display_name, avatar_url)")
          .eq("id", listId)
          .single(),
        sb
          .from("list_collaborators")
          .select("role, status, created_at, profiles!list_collaborators_user_id_fkey!inner(id, username, display_name, avatar_url)")
          .eq("list_id", listId),
        isMine(listId).then((mine) => (mine ? readSharing<any[]>("collection_people") : null)),
      ]);
      const owner: Collaborator[] = list
        ? [
            {
              profile: toShallow((list as any).profiles),
              role: "owner",
              since: (list as any).created_at,
            },
          ]
        : [];
      return [
        ...owner,
        ...(circle ?? []).map((p) => ({
          profile: toShallow(p),
          role: "editor" as const,
          since: p.since as string,
          pending: Boolean(p.pending),
        })),
        ...((rows ?? []) as any[])
          .filter((r) => r.status !== "declined" && !circle?.some((p) => p.id === r.profiles.id))
          .map((r) => ({
            profile: toShallow(r.profiles),
            role: "editor" as const,
            since: r.created_at as string,
            pending: r.status === "pending",
          })),
      ];
    },

    async inviteCollaborator(listId, username) {
      const userId = await requireUser();
      const clean = username.trim().replace(/^@/, "").toLowerCase();
      const [{ data: target, error: unread }, list] = await Promise.all([
        sb.from("profiles").select("id").eq("username", clean).maybeSingle(),
        sb.from("lists").select("kind, owner_id").eq("id", listId).maybeSingle(),
      ]);
      check({ error: unread });
      check(list);
      if (list.data?.kind !== "collection" || list.data.owner_id !== userId)
        return { ok: false, error: "Solo se puede compartir la colección." };
      if (!target) return { ok: false, error: `No encontramos a @${clean}.` };
      if (target.id === userId) return { ok: false, error: "Esta colección ya es tuya." };
      const said = await sharing<string>("invite_to_collection", { person: target.id });
      if (said === "ok") return { ok: true };
      const words: Record<string, string> = {
        already: `Ya compartes la colección con @${clean}.`,
        pending: `@${clean} ya tiene la invitación y aún no ha contestado.`,
        waiting: `@${clean} ya te ha invitado a ti. Acéptalo en Actividad.`,
        busy: `@${clean} ya comparte su colección con otra persona.`,
        full: "Una colección la pueden compartir diez personas como mucho.",
        limit: "Hoy ya has mandado muchas invitaciones. Prueba mañana.",
      };
      return { ok: false, error: said ? (words[said] ?? `No se ha podido invitar a @${clean}.`) : NOT_YET };
    },

    async removeCollaborator(listId, profileId) {
      if (await isMine(listId)) await sharing("leave_collection", { person: profileId });
      check(await sb.from("list_collaborators").delete().eq("list_id", listId).eq("user_id", profileId));
    },

    async leaveList(listId) {
      const userId = await requireUser();
      if (await isMine(listId)) return void (await sharing("leave_collection", { person: userId }));
      check(await sb.from("list_collaborators").delete().eq("list_id", listId).eq("user_id", userId));
    },

    async addedBy(listId, releaseSlug) {
      const releaseId = await releaseIdOf(releaseSlug);
      if (!releaseId) return null;
      const all = await sharedItemsIn([listId]);
      if (all) {
        const whose = all.items.find(([, id]) => id === releaseId)?.[2];
        const who = whose ? await api.getProfile(whose) : null;
        return who && { id: who.id, username: who.username, displayName: who.displayName };
      }
      const { data } = await sb
        .from("list_items")
        .select("profiles!list_items_added_by_fkey(id, username, display_name)")
        .eq("list_id", listId)
        .eq("release_id", releaseId)
        .maybeSingle();
      const p = (data as any)?.profiles;
      return p ? { id: p.id, username: p.username, displayName: p.display_name } : null;
    },

    // ---- notifications ----------------------------------------------------
    async notifications(): Promise<Notification[]> {
      const userId = await requireUser();
      // si no se sabe, los avisos de siempre salen igual
      const [recommends, wishes] = await Promise.all([
        hasTable("recommendations", "id").catch(() => false),
        hasTable("wish_links", "code").catch(() => false),
      ]);
      const { data, error } = await sb
        .from("notifications")
        .select(
          "id, kind, actionable, read_at, created_at, list_id, " +
            "profiles!notifications_actor_id_fkey(id, username, display_name, avatar_url), " +
            "lists(title, slug, kind, profiles!lists_owner_id_fkey(username)), " +
            "releases(slug, title, artist, cover_url)" +
            (recommends ? ", recommendations(id, note)" : "") +
            (wishes ? ", wish_code" : ""),
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(60);
      // sin red no es «no hay avisos»: borraría el número del icono
      check({ error });
      return ((data ?? []) as any[]).map((r) => ({
        id: r.id,
        kind: r.kind,
        at: r.created_at,
        read: Boolean(r.read_at),
        actionable: r.actionable,
        actor: toShallow(r.profiles),
        listId: r.list_id ?? undefined,
        listTitle: r.lists?.title,
        listSlug: r.lists?.slug,
        listKind: r.lists?.kind,
        listOwner: r.lists?.profiles?.username,
        recommendationId: r.recommendations?.id,
        note: r.recommendations?.note || undefined,
        wishCode: r.wish_code ?? undefined,
        release: r.releases
          ? {
              slug: r.releases.slug,
              title: r.releases.title,
              artist: r.releases.artist,
              cover: r.releases.cover_url,
            }
          : undefined,
      }));
    },

    async markNotificationsRead(ids) {
      const userId = await requireUser();
      const unread = sb
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", userId)
        .is("read_at", null);
      check(await (ids ? unread.in("id", ids) : unread));
    },

    async mutedNotifications() {
      const userId = await requireUser();
      if (!(await hasTable("notification_settings", "muted"))) return null;
      const { data, error } = await sb
        .from("notification_settings")
        .select("muted")
        .eq("user_id", userId)
        .maybeSingle();
      check({ error });
      return data?.muted ?? [];
    },

    async setMutedNotifications(kinds) {
      const userId = await requireUser();
      check(await sb.from("notification_settings").upsert({ user_id: userId, muted: kinds }));
    },

    async respondToInvite(notificationId, accept) {
      const userId = await requireUser();
      const { data: n, error } = await sb
        .from("notifications")
        .select("list_id, actor_id, lists(kind, owner_id)")
        .eq("id", notificationId)
        .maybeSingle();
      check({ error });
      // al retirarla se va también su aviso
      if (!n) return accept ? "gone" : "ok";
      const list = n.lists as unknown as { kind: string; owner_id: string } | null;
      let gone = false;
      // compartir la colección: el aviso apunta a la tuya, y quien invita es quien lo mandó
      const sharedBy = list?.kind === "collection" && list.owner_id === userId ? n.actor_id : null;
      if (sharedBy && !accept) await call("refuse_collection_invite", { inviter: sharedBy });
      else if (sharedBy) {
        const said = await call<string>("accept_collection_invite", { inviter: sharedBy });
        gone = said === "gone";
        if (said !== "ok" && !gone)
          throw new InviteError(
            said === "busy"
              ? "Ya compartes tu colección. Para aceptar esta, deja antes de compartirla."
              : said === "full"
                ? "Esa colección ya la comparten diez personas, que es el máximo."
                : "Esta invitación ya no se puede aceptar.",
          );
      } else if (n.list_id && accept) {
        const answered = await sb
          .from("list_collaborators")
          .update({ status: "accepted" })
          .eq("list_id", n.list_id)
          .eq("user_id", userId)
          .select("list_id");
        check(answered);
        if (!answered.data?.length) {
          // cero filas: o la han retirado, o no te deja. Lo segundo es un fallo
          const still = await sb
            .from("list_collaborators")
            .select("status")
            .eq("list_id", n.list_id)
            .eq("user_id", userId)
            .maybeSingle();
          check(still);
          if (still.data) throw new Error("No se ha cambiado nada");
          gone = true;
        }
      } else if (n.list_id) {
        /* Decir que no quita la invitación entera: con ella guardada como
           «rechazada» no se te podía volver a invitar nunca. Solo la que está
           sin contestar: un aviso viejo no te saca de un rack que ya editas. */
        check(
          await sb
            .from("list_collaborators")
            .delete()
            .eq("list_id", n.list_id)
            .eq("user_id", userId)
            .eq("status", "pending"),
        );
      }
      // answered means answered: it stops being a fork in the road. Y si le
      // invitaron dos veces al mismo rack, las dos
      const close = { actionable: false, read_at: new Date().toISOString() };
      check(await sb.from("notifications").update(close).eq("id", notificationId));
      if (n.list_id) {
        const same = sb
          .from("notifications")
          .update(close)
          .eq("user_id", userId)
          .eq("list_id", n.list_id)
          .eq("kind", "invite")
          .eq("actionable", true);
        // a tu colección te pueden invitar varias personas: se cierra la de esta
        await (sharedBy ? same.eq("actor_id", sharedBy) : same);
      }
      return gone ? "gone" : "ok";
    },

    // ---- lo que hay en este servidor --------------------------------------
    async features(): Promise<Features> {
      if (!(await userOrNull())) 
        return { safety: false, recommendations: false, imports: false, wishSharing: false };
      const [safety, recommendations, imports, wishSharing] = await Promise.all([
        hasTable("blocks", "blocked_id"),
        hasTable("recommendations", "id"),
        hasTable("imports", "id"),
        hasTable("wish_links", "code"),
      ]);
      return { safety, recommendations, imports, wishSharing, importsByUsername: false };
    },

    // ---- bloquear y denunciar ---------------------------------------------
    async blockProfile(profileId) {
      if (isOfficial(profileId)) throw new Error(SAYS.RK015);
      await call("block_user", { target: profileId });
    },

    async unblockProfile(profileId) {
      const userId = await requireUser();
      check(await sb.from("blocks").delete().eq("blocker_id", userId).eq("blocked_id", profileId));
    },

    async blockedProfiles() {
      if (!(await userOrNull()) || !(await hasTable("blocks", "blocked_id"))) return [];
      const { data, error } = await sb
        .from("blocks")
        .select("profiles!blocks_blocked_id_fkey(id, username, display_name, avatar_url)")
        .order("created_at", { ascending: false });
      check({ error });
      return ((data ?? []) as any[]).map((r) => toShallow(r.profiles));
    },

    async report(target, id, reason, detail = "") {
      return outcome(
        await call<string>("report", {
          kind: target,
          target: id,
          reason,
          detail: detail.trim().slice(0, 500),
        }),
        {
          limit: "Has llegado al máximo de denuncias por hoy. Prueba mañana.",
          not_found: "Esto ya no está.",
        },
      );
    },

    // ---- recomendar -------------------------------------------------------
    async recommendationTargets(subject, query = "") {
      const rows = await call<any[]>("recommendation_targets", { ...subjectArgs(subject), query });
      return (rows ?? []).map((r) => ({ ...toShallow(r), already: Boolean(r.already) }));
    },

    async recommend(profileId, subject, note = "") {
      const text = note.trim();
      // letras y no unidades: un emoji cuenta como en la base de datos
      if ([...text].length > RECOMMENDATION_NOTE_MAX)
        return { ok: false, error: `La nota no puede pasar de ${RECOMMENDATION_NOTE_MAX} caracteres.` };
      return outcome(
        await call<string>("recommend", { recipient: profileId, ...subjectArgs(subject), note: text }),
        {
          already: "Ya se lo habías recomendado.",
          limit: "Has llegado al máximo de recomendaciones por hoy. Prueba mañana.",
          unavailable: "A esta persona no le puedes recomendar nada ahora mismo.",
          not_found:
            "listId" in subject
              ? "Solo se pueden recomendar racks públicos, o uno tuyo con enlace."
              : "Este disco todavía no está en Rackr. Guárdalo y prueba otra vez.",
        },
      );
    },

    async recommendations() {
      if (!(await userOrNull()) || !(await hasTable("recommendations", "id"))) return [];
      const { data, error } = await sb
        .from("recommendations")
        .select(
          "id, note, created_at, " +
            "profiles!recommendations_sender_id_fkey(id, username, display_name, avatar_url), " +
            "releases(slug, title, artist, cover_url), " +
            "lists(id, title, slug, profiles!lists_owner_id_fkey(username))",
        )
        .order("created_at", { ascending: false })
        .limit(60);
      check({ error });
      return ((data ?? []) as any[]).map((r) => ({
        id: r.id,
        at: r.created_at,
        from: toShallow(r.profiles),
        note: r.note,
        release: r.releases
          ? {
              slug: r.releases.slug,
              title: r.releases.title,
              artist: r.releases.artist,
              cover: r.releases.cover_url,
            }
          : undefined,
        list: r.lists
          ? {
              id: r.lists.id,
              title: r.lists.title,
              slug: r.lists.slug,
              ownerHandle: r.lists.profiles?.username,
            }
          : undefined,
      }));
    },

    async dismissRecommendation(id) {
      await call("dismiss_recommendation", { target: id });
    },

    async acceptsRecommendations() {
      const userId = await requireUser();
      if (!(await hasTable("recommendations", "id"))) return false;
      const { data, error } = await sb
        .from("recommendation_settings")
        .select("accepts")
        .eq("user_id", userId)
        .maybeSingle();
      check({ error });
      // sin fila es que no lo has tocado: sí
      return data?.accepts ?? true;
    },

    async setAcceptsRecommendations(value) {
      const userId = await requireUser();
      check(await sb.from("recommendation_settings").upsert({ user_id: userId, accepts: value }));
    },

    // ---- compartir la lista de deseos -------------------------------------
    async wishLink() {
      if (!(await userOrNull()) || !(await hasTable("wish_links", "code"))) return null;
      // la política solo deja ver el tuyo
      const { data, error } = await sb.from("wish_links").select("code").maybeSingle();
      check({ error });
      return data ? wishPath(data.code) : null;
    },

    async shareWishes() {
      return wishPath(await call<string>("share_wishlist"));
    },

    async stopSharingWishes() {
      const userId = await requireUser();
      check(await sb.from("wish_links").delete().eq("owner_id", userId));
    },

    async wishTargets(query = "") {
      const rows = await call<any[]>("wishlist_targets", { query });
      return (rows ?? []).map((r) => ({ ...toShallow(r), already: Boolean(r.already) }));
    },

    async sendWishes(profileId) {
      return outcome(await call<string>("send_wishlist", { recipient: profileId }), {
        already: "Ya se la habías mandado.",
        limit: "Hoy ya la has mandado a mucha gente. Prueba mañana.",
        unavailable: "A esta persona no se la puedes mandar ahora mismo.",
        not_found: "Tu lista de deseos ya no está compartida. Compártela y prueba otra vez.",
      });
    },

    // ---- traer tu colección -----------------------------------------------
    previewImport: (target, discogsIds) => call("preview_import", { target, ids: discogsIds }),
    startImport: (target, discogsIds) => call("start_import", { target, ids: discogsIds }),

    async stepImport(importId) {
      const res = await fetch("/api/import/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importId }),
      });
      const body = await res.json().catch(() => null);
      // con el código: quien repite los pasos sabe si vale la pena insistir
      if (!res.ok)
        throw Object.assign(new Error(body?.message ?? TRY_AGAIN), { status: res.status });
      return body as ImportStatus;
    },

    async lastImport() {
      if (!(await userOrNull()) || !(await hasTable("imports", "id"))) return null;
      return call<ImportStatus | null>("last_import");
    },
    stopImport: (importId) => call("stop_import", { target: importId }),
    undoImport: (importId) => call("undo_import", { target: importId }),
  };

  return api;
}

const TRY_AGAIN = "No se ha podido hacer. Inténtalo otra vez.";
/** los códigos propios de la base de datos (0027–0029), en palabras */
const SAYS: Record<string, string> = {
  RK010: "Ya tienes una importación a medias. Termínala o párala antes de empezar otra.",
  RK011: "Este archivo no se puede traer: no tiene discos, o tiene demasiados.",
  RK012: "Esa importación ya no está.",
  RK015: "A Rackr Club no se le puede bloquear.",
  RK014: "Ese disco ya no está.",
  RK013: "Por hoy ya has empezado muchas importaciones. Mañana puedes seguir.",
};

/** «ok» es que sí, «already» es que ya lo era; lo demás, su frase */
const outcome = (said: string, words: Record<string, string>): Outcome => {
  if (words[said]) return { ok: false, error: words[said] };
  if (said === "ok") return { ok: true };
  if (said === "already") return { ok: true, already: true };
  return { ok: false, error: TRY_AGAIN };
};

const subjectArgs = (s: RecommendationSubject) =>
  "releaseId" in s ? { release_slug: s.releaseId, rack: null } : { release_slug: null, rack: s.listId };

/** The shallow profile shape the community types pass around. */
function toShallow(p: any) {
  return {
    id: p?.id,
    username: p?.username,
    displayName: p?.display_name,
    avatarUrl: p?.avatar_url ?? null,
  };
}
