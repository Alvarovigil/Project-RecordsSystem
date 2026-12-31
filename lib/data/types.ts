/**
 * The single door to data.
 *
 * Every screen talks to this interface and nothing else. Today it is backed by
 * localStorage; when Supabase is connected the implementation swaps and no
 * component changes. That is the whole point of writing it down.
 */
import type { HeldRack, RecordThreads, ThreadSource } from "@/lib/threads";
import type { Copy } from "@/lib/copy";
import type { Vinyl } from "@/lib/types";
import type { SortMode } from "@/lib/collections";

export type ListKind = "collection" | "wishlist" | "custom";
export type ListVisibility = "public" | "unlisted" | "private";

export type List = {
  id: string;
  ownerId: string;
  /**
   * Set when this list is somebody else's and you edit it with them.
   *
   * A shared list lives on both shelves and belongs to one of them. Naming its
   * owner here is what lets every screen say "de Marta y tú" instead of
   * quietly presenting somebody else's work as yours — and it is the flag the
   * collaborative mark on the crate reads.
   */
  sharedBy?: { id: string; username: string; displayName: string };
  /**
   * Con quién compartes tu colección. Solo sale en la tuya, sin ti, y solo con
   * quien ha aceptado; sin compartir, no está.
   *
   * Compartida, lo que se lee de ella (`listItems`, `itemCount`…) ya son los
   * discos de todos, sin repetir. No aparece la colección de otra persona como
   * lista aparte: eso es `sharedBy`, que se queda para los racks de antes.
   */
  sharedWith?: ShallowProfile[];
  title: string;
  slug: string;
  description: string;
  kind: ListKind;
  visibility: ListVisibility;
  sortBy: SortMode;
  position: number;
  itemCount: number;
  updatedAt: string;
  /**
   * Las dos medidas de una lista, siempre juntas.
   *
   * `saves` es cuánta gente la tiene en su estantería y `likes` cuánta pasó
   * por delante y le gustó. Separadas dicen cosas distintas — mucho like y
   * poca guardada es una lista bonita que nadie usa — y juntas son con lo que
   * se ordena lo que se enseña en Explorar.
   */
  saves: number;
  likes: number;
};

export type Profile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  /**
   * Granted by hand from the admin panel, never by its owner.
   *
   * It says "this account is who it says it is", which matters exactly once:
   * when somebody is deciding whether the list signed "Rackr Club" is ours.
   */
  verified?: boolean;
};

/** A list as seen from a record: the bridge into someone else's collection. */
export type ListWithRecord = List & {
  owner: Pick<Profile, "id" | "username" | "displayName" | "avatarUrl">;
};

export type FriendWithRecord = {
  user: Pick<Profile, "id" | "username" | "displayName" | "avatarUrl">;
  viaListId: string;
  viaListTitle: string;
};

/**
 * Somebody worth following, and the reason.
 *
 * The numbers travel with the person because the card shows them: a suggestion
 * that says "5 discos en común" is a reason, and one that says nothing is an
 * advert. The covers come along for the same purpose — a collector is their
 * records, and a row of faces tells you nothing about who to follow.
 */
export type SuggestedProfile = Profile & {
  /** records of yours that are also in their public lists */
  shared: number;
  /** people you follow who follow them */
  mutuals: number;
  followers: number;
  /**
   * The three they present themselves with — or, until they have chosen, the
   * last three they added. `chosen` says which of the two you are looking at,
   * because a card built from someone's own choice and a card built from
   * whatever they bought last are not making the same claim.
   */
  covers: string[];
  chosen: boolean;
};

export type ShallowProfile = Pick<Profile, "id" | "username" | "displayName" | "avatarUrl">;

/**
 * One thing that happened near you.
 *
 * Four verbs, one shape. The alternative — a type per verb — pushes the union
 * into every consumer and makes grouping (lib/activity.ts) a switch statement
 * over four almost-identical branches. What varies between verbs is which of
 * the optional objects is filled in, and that is exactly what the fields say.
 *
 * `mine` means the OBJECT is yours: your list was saved, you were followed.
 * It is not "I did this" — your own actions never appear in your activity.
 */
export type ActivityKind =
  | "added"
  | "list-created"
  | "list-saved"
  | "list-liked"
  | "followed";

export type ActivityEvent = {
  /** stable across refetches: kind + actor + object + timestamp */
  id: string;
  kind: ActivityKind;
  at: string;
  actor: ShallowProfile;
  list?: { id: string; title: string; slug: string; ownerId: string; ownerHandle: string };
  /** the person on the receiving end, when the object is a person */
  target?: ShallowProfile;
  release?: { slug: string; title: string; artist: string; cover: string | null };
  mine: boolean;
};

/**
 * Where you stand with someone.
 *
 * Both directions in one object because the interface needs both at once: the
 * button says "Seguir" or "Siguiendo" from the first field, and the row under
 * their name says "te sigue" from the second. Instagram taught everyone that
 * "follows you" is the single most useful thing you can tell someone about a
 * stranger — it converts a cold profile into a decision.
 */
export type Relationship = {
  following: boolean;
  followsYou: boolean;
  /** you are looking at yourself; the whole follow apparatus disappears */
  isYou: boolean;
};

/** The four numbers under a profile's name. */
export type ProfileStats = {
  records: number;
  lists: number;
  /** 0 en la de Rackr Club, que no se sigue: ahí no se enseña (`isOfficial`) */
  followers: number;
  following: number;
};

/**
 * A list you kept that someone else made.
 *
 * Distinguished from your own lists everywhere it appears, always by naming
 * the owner rather than by a badge reading "guardada" — whose it is, is the
 * useful fact; that you saved it is not.
 */
export type SavedList = ListWithRecord & {
  savedAt: string;
};

/** Someone who can add to a list they do not own. */
export type Collaborator = {
  profile: Pick<Profile, "id" | "username" | "displayName" | "avatarUrl">;
  role: "owner" | "editor";
  since: string;
  /** an invitation that hasn't been accepted yet */
  pending?: boolean;
};

/**
 * Something that happened *to you*, as opposed to the feed, which is what
 * happened around you.
 *
 * The distinction is load-bearing: mixing an invitation you must answer into a
 * river of activity is how invitations get missed. Anything with `actionable`
 * set is a fork in a flow and must not be dismissable without an answer.
 */
export type NotificationKind =
  | "follow"
  | "invite"
  | "added-to-list"
  | "saved-list"
  | "liked-list"
  /** alguien a quien sigues te recomienda un disco (`release`) o un rack (`listId`) */
  | "recommendation"
  /** alguien a quien sigues te manda su lista de deseos (`wishCode`) */
  | "shared-wishlist";

/** lo que se puede apagar: una invitación espera respuesta y llega siempre */
export type MutableKind = Exclude<NotificationKind, "invite">;

export type Notification = {
  id: string;
  kind: NotificationKind;
  at: string;
  read: boolean;
  actor: Pick<Profile, "id" | "username" | "displayName" | "avatarUrl">;
  listId?: string;
  listTitle?: string;
  listSlug?: string;
  /** en `invite`: `collection` es compartir la colección; `custom`, un rack de antes */
  listKind?: ListKind;
  release?: { slug: string; title: string; artist: string; cover: string | null };
  /** requires an answer (accept / decline), not just an acknowledgement */
  actionable?: boolean;
  /** solo en `recommendation`: para quitarla, y lo que te han escrito */
  recommendationId?: string;
  note?: string;
  /** de quién es el rack: con `listSlug` hace la dirección `/u/<listOwner>/<listSlug>` */
  listOwner?: string;
  /** solo en `shared-wishlist`: el código de su enlace */
  wishCode?: string;
};

/* ------------------------------------------------------------------------ */
/*  Bloquear, denunciar, recomendar, traer tu colección                      */
/* ------------------------------------------------------------------------ */

/**
 * Qué puede hacer esta cuenta en este servidor, hoy.
 *
 * Cada cosa llega con su migración. Mientras no esté, o sin sesión, es `false`
 * y la pantalla no la enseña: ni botón, ni hueco, ni «próximamente».
 */
export type Features = {
  /** bloquear y denunciar */
  safety: boolean;
  recommendations: boolean;
  /** traer tu colección desde un archivo */
  imports: boolean;
  /** compartir la lista de deseos con un enlace, y apagar sus avisos */
  wishSharing: boolean;
  /**
   * Traerla dando tu nombre de usuario en otra web. Sin activar: falta
   * confirmar que las condiciones de allí lo permiten.
   */
  importsByUsername?: boolean;
};

/** `error` está escrito para enseñarlo tal cual. */
export type Outcome = { ok: true; /** ya estaba hecho, y lo nuevo no se guarda */ already?: true } | { ok: false; error: string };

export type ReportTarget = "profile" | "list" | "recommendation";
export type ReportReason = "spam" | "abuse" | "sexual" | "impersonation" | "other";

/** Lo que se recomienda: un disco (su id de siempre, el slug) o un rack. */
export type RecommendationSubject = { releaseId: string } | { listId: string };
export const RECOMMENDATION_NOTE_MAX = 200;

/** Alguien a quien puedes recomendar algo: te sigue y lo admite. */
export type RecommendationTarget = ShallowProfile & {
  /** esto mismo ya se lo has recomendado tú */
  already: boolean;
};

export type Recommendation = {
  id: string;
  at: string;
  from: ShallowProfile;
  note: string;
  /** uno de los dos; si el rack ya no se puede ver, ninguno */
  release?: { slug: string; title: string; artist: string; cover: string | null };
  list?: { id: string; title: string; slug: string; ownerHandle: string };
};

export type ImportTarget = "collection" | "wishlist";

/** Lo que va a pasar, antes de que pase. No ha escrito nada. */
export type ImportPreview = {
  /** discos distintos que hay en el archivo */
  total: number;
  /** ya los tienes (o, trayendo deseos, ya los tienes o ya los quieres) */
  already: number;
  /** están en Rackr: entran al momento */
  ready: number;
  /** hay que buscarlos uno a uno en el catálogo: esto es lo que tarda */
  toFetch: number;
  /** minutos que puede tardar, redondeando hacia arriba; 0 si es al momento */
  minutes: number;
  /** trayendo tu colección: estaban en Deseos y pasan a ser tuyos */
  fromWishlist: number;
  /** trayendo deseos: tu rack de Deseos se ve ahora, y pasará a ser privado */
  makesWishlistPrivate: boolean;
};

export type ImportStatus = {
  id: string;
  target: ImportTarget;
  /** `running` se puede seguir; `done` ha acabado o la has parado; `undone` está deshecha */
  state: "running" | "done" | "undone";
  startedAt: string;
  total: number;
  pending: number;
  added: number;
  already: number;
  /** no eran vinilos (CD, casete…) */
  notVinyl: number;
  /** el catálogo no los encuentra, o ha fallado tres veces */
  failed: number;
  /** solo tras un paso: segundos que hay que esperar antes del siguiente */
  retryAfter?: number;
};

/** Al deshacer: cuántos salen y cuántos se quedan porque ya los has usado. */
export type ImportUndo = { removed: number; kept: number };

export type ProfilePatch = {
  displayName?: string;
  username?: string;
  avatarUrl?: string | null;
};

export type NewListInput = {
  title: string;
  description?: string;
  visibility?: ListVisibility;
};

export interface LibraryRepository {
  // ---- identity -----------------------------------------------------------
  /** null while signed out; the local backend returns a fixed local identity */
  getCurrentProfile(): Promise<Profile | null>;

  // ---- catalogue ----------------------------------------------------------
  /** every record the current user can see in their own library */
  listReleases(): Promise<Vinyl[]>;
  /** adds a record to the shared catalogue if it isn't there yet */
  upsertRelease(release: Vinyl): Promise<Vinyl>;
  /** removes it from the user's library entirely */
  deleteRelease(releaseId: string): Promise<void>;

  // ---- lists --------------------------------------------------------------
  listLists(): Promise<List[]>;
  createList(input: NewListInput): Promise<List>;
  renameList(listId: string, title: string): Promise<void>;
  deleteList(listId: string): Promise<void>;
  setListSort(listId: string, sortBy: SortMode): Promise<void>;
  setListVisibility(listId: string, visibility: ListVisibility): Promise<void>;

  // ---- list contents ------------------------------------------------------
  listItems(listId: string): Promise<string[]>;
  /**
   * The contents of several lists at once.
   *
   * The shelf needs every list's records the moment it opens — to know what is
   * in each one, to sort them, to say "5 discos" — and asking list by list is
   * one request per list on every load and after every edit. On a phone that
   * is the difference between a screen that answers and a screen that thinks
   * about it.
   */
  itemsOfLists(listIds: string[]): Promise<Record<string, string[]>>;
  addToList(listId: string, releaseId: string): Promise<void>;
  removeFromList(listId: string, releaseId: string): Promise<void>;
  reorderList(listId: string, fromIndex: number, toIndex: number): Promise<void>;

  // ---- discovery ----------------------------------------------------------
  searchProfiles(query: string): Promise<Profile[]>;
  searchLists(query: string): Promise<ListWithRecord[]>;
  /** what to show someone who hasn't searched for anything yet: racks de otros */
  popularLists(): Promise<ListWithRecord[]>;
  /**
   * De donde elige Explorar: racks y colecciones de otros, con lo
   * último que ha entrado en cada uno y sin las canciones.
   *
   * Aparte unos de otras: una colección dice qué tiene alguien, pero no es un
   * rack y no se enseña como si lo fuera. Los deseos no salen nunca.
   */
  exploreLists(): Promise<{ racks: HeldRack[]; collections: HeldRack[] }>;
  suggestedProfiles(): Promise<SuggestedProfile[]>;
  /** everything moving around you: additions, new lists, saves, follows */
  activity(): Promise<ActivityEvent[]>;

  // ---- community ----------------------------------------------------------
  listsWithRelease(releaseId: string): Promise<ListWithRecord[]>;
  friendsWithRelease(releaseId: string): Promise<FriendWithRecord[]>;
  /** quién lo tiene, en qué racks está y con qué discos vive (lib/threads) */
  threadsOf(record: ThreadSource): Promise<RecordThreads>;
  /** un disco del catálogo entero, con sus canciones; null si no está */
  recordBySlug(slug: string): Promise<Vinyl | null>;
  /**
   * By handle or by id — callers legitimately hold one or the other.
   *
   * It used to take a handle only, and the profile screen passes an id. The
   * query matched nothing, returned null, and that null overwrote the profile
   * the server had already resolved: a page showing the right counts above a
   * blank name and a bare "@".
   */
  getProfile(handleOrId: string): Promise<Profile | null>;
  listsOfProfile(profileId: string): Promise<ListWithRecord[]>;
  /** full records of any list you're allowed to read, owned by you or not */
  releasesOfList(listId: string): Promise<Vinyl[]>;
  /**
   * Up to six cover URLs per list, newest first — the crate takes three, the
   * hover card takes six.
   *
   * One request for every list on a screen rather than one per list: a profile
   * with fourteen lists would otherwise open fourteen connections to draw its
   * thumbnails. Covers only — nothing here needs the rest of the record.
   */
  coversOfLists(listIds: string[]): Promise<Record<string, string[]>>;

  // ---- profiles -----------------------------------------------------------
  /** where you stand with someone: both directions, plus "this is you" */
  relationship(profileId: string): Promise<Relationship>;
  /** the numbers under a profile's name */
  profileStats(profileId: string): Promise<ProfileStats>;
  /** edit your own profile; returns the saved result, not the request */
  updateProfile(patch: ProfilePatch): Promise<Profile>;

  /**
   * Los tres discos con los que alguien se presenta.
   *
   * Elegidos y no calculados. La aplicación puede adivinar cuáles son los que
   * más colocas, y esa adivinanza es interesante, pero no es lo mismo que
   * decidir con qué te presentas: lo primero describe una estantería y lo
   * segundo a una persona. El orden importa — el primero es el que se ve
   * entero en las tarjetas — así que se guarda como lista ordenada.
   */
  /**
   * La portada que has elegido para tu copia de un disco.
   *
   * El catálogo es compartido y su portada también, así que esto no la cambia:
   * se superpone al leer, y solo para quien ha dicho que no. Sin elección,
   * manda el catálogo.
   */
  setReleaseCover(releaseSlug: string, cover: string): Promise<void>;

  /**
   * «Tu copia» de un disco: nota, estado y precio. Privada: solo la lee su
   * dueño. null si no hay nada apuntado.
   */
  copyOf(releaseSlug: string): Promise<Copy | null>;
  /** todas tus copias, por disco: para exportar. Falla antes que darlas a medias. */
  copies(): Promise<Record<string, Copy>>;
  /** Una copia vacía (o null) borra lo apuntado. */
  setCopy(releaseSlug: string, copy: Copy | null): Promise<void>;

  picksOf(profileId: string): Promise<string[]>;
  setPicks(releaseIds: string[]): Promise<void>;
  /** is this handle free? the answer has to arrive while you're still typing */
  isUsernameAvailable(username: string): Promise<boolean>;

  /**
   * Un rack por su dirección, para quien trae el enlace.
   *
   * Un rack «solo con el enlace» no sale en `listsOfProfile`, a propósito.
   */
  rackByLink(
    username: string,
    slug: string,
  ): Promise<{ list: ListWithRecord; releases: Vinyl[] } | null>;

  // ---- keeping other people's lists ---------------------------------------
  /** lists made by other people that you kept, newest first */
  savedLists(): Promise<SavedList[]>;
  saveList(listId: string): Promise<void>;
  unsaveList(listId: string): Promise<void>;
  /**
   * Me gusta: el gesto barato, al lado del caro.
   *
   * Guardar dice "esto me sirve"; un me gusta dice "esto está bien hecho", y
   * es lo único que la mayoría de la gente va a dar. Sin él, una lista buena
   * que nadie necesita en su estantería no tiene forma de destacar.
   */
  likeList(listId: string): Promise<void>;
  unlikeList(listId: string): Promise<void>;
  /** los ids de las listas a las que has dado me gusta */
  likedLists(): Promise<string[]>;
  /** esos mismos racks, el último like primero; los que ya no puedes ver no salen */
  likedRacks(): Promise<ListWithRecord[]>;
  /** quién le ha dado like, lo último primero; sin quien tengas bloqueado */
  likersOf(listId: string): Promise<Profile[]>;
  /**
   * Copy someone's list into one of your own.
   *
   * The escape hatch that makes a saved list safe to be read-only: you never
   * have to choose between keeping a reference and being able to change it.
   * The copy is yours, disconnected, and says where it came from.
   */
  duplicateList(listId: string, title?: string): Promise<List>;

  // ---- collaboration ------------------------------------------------------
  /**
   * Con el id de tu colección: todos los que la comparten, tú el primero como
   * `owner`, y las invitaciones sin contestar (`pending`), las mande quien las
   * mande. Con el de un rack de antes: su dueño y quienes lo editan.
   */
  collaboratorsOf(listId: string): Promise<Collaborator[]>;
  /**
   * Solo con el id de tu colección: a un rack ya no se invita a nadie.
   * returns a plain reason on failure; the UI needs to say why, not just fail
   */
  inviteCollaborator(listId: string, username: string): Promise<{ ok: boolean; error?: string }>;
  /**
   * Compartiendo la colección, todos son iguales: cualquiera invita, retira una
   * invitación o deja fuera a otra persona. Quien sale conserva sus discos.
   */
  removeCollaborator(listId: string, profileId: string): Promise<void>;
  /** dejar de compartir tu colección (con su id), o salir de un rack que no es tuyo */
  leaveList(listId: string): Promise<void>;
  /** who put this record in this list — attribution inside a shared list */
  addedBy(listId: string, releaseId: string): Promise<Pick<Profile, "id" | "username" | "displayName"> | null>;

  // ---- notifications ------------------------------------------------------
  notifications(): Promise<Notification[]>;
  /** sin `ids`, todas */
  markNotificationsRead(ids?: string[]): Promise<void>;
  /** los tipos que has apagado; `null` si aquí no se puede elegir */
  mutedNotifications(): Promise<MutableKind[] | null>;
  setMutedNotifications(kinds: MutableKind[]): Promise<void>;
  /**
   * `gone`: quien invitaba la ha retirado, así que ya no hay a qué entrar.
   * Si no se puede (ya compartes tu colección), lanza un `InviteError`: su
   * `message` es para enseñarlo tal cual, y la invitación sigue esperando.
   */
  respondToInvite(notificationId: string, accept: boolean): Promise<"ok" | "gone">;

  // ---- follow graph -------------------------------------------------------
  follow(kind: "profile" | "list", id: string): Promise<void>;
  unfollow(kind: "profile" | "list", id: string): Promise<void>;
  following(): Promise<{ profiles: string[]; lists: string[] }>;
  /** the lists you follow, ready to show alongside your own */
  followedLists(): Promise<ListWithRecord[]>;
  /** the people around a profile */
  followersOf(profileId: string): Promise<Profile[]>;
  followingOf(profileId: string): Promise<Profile[]>;

  // ---- lo que hay en este servidor ----------------------------------------
  /** falla si no se ha podido preguntar: eso no es un «no» */
  features(): Promise<Features>;

  // ---- bloquear y denunciar -----------------------------------------------
  /** corta el seguimiento y lo compartido en los dos sentidos; desbloquear no lo devuelve */
  blockProfile(profileId: string): Promise<void>;
  unblockProfile(profileId: string): Promise<void>;
  /** a quién has bloqueado tú; nadie más lo sabe */
  blockedProfiles(): Promise<ShallowProfile[]>;
  /** denunciar dos veces lo mismo es un `ok` con `already`: vale la primera */
  report(target: ReportTarget, id: string, reason: ReportReason, detail?: string): Promise<Outcome>;

  // ---- recomendar ---------------------------------------------------------
  /** a quién se lo puedes recomendar; `query` filtra por nombre o usuario */
  recommendationTargets(subject: RecommendationSubject, query?: string): Promise<RecommendationTarget[]>;
  recommend(profileId: string, subject: RecommendationSubject, note?: string): Promise<Outcome>;
  /** lo que te han recomendado, lo último primero */
  recommendations(): Promise<Recommendation[]>;
  /** la quita de tu lista y de tus avisos; quien la mandó no se entera */
  dismissRecommendation(id: string): Promise<void>;
  acceptsRecommendations(): Promise<boolean>;
  setAcceptsRecommendations(value: boolean): Promise<void>;

  // ---- compartir la lista de deseos ---------------------------------------
  /**
   * El enlace que la abre sin cuenta, como ruta (`/deseos/<código>`); `null`
   * si no la compartes. La lista sigue privada: solo se ve con él.
   */
  wishLink(): Promise<string | null>;
  /** empieza a compartirla y da el enlace; si ya lo estaba, el mismo */
  shareWishes(): Promise<string>;
  /** el enlace deja de abrir, y los avisos que lo llevaban se van. Volver a compartirla hace otro */
  stopSharingWishes(): Promise<void>;
  /** a quién se la puedes mandar dentro de Rackr: te sigue y lo admite */
  wishTargets(query?: string): Promise<RecommendationTarget[]>;
  /** le llega un aviso que abre el enlace; tiene que estar ya compartida */
  sendWishes(profileId: string): Promise<Outcome>;

  // ---- traer tu colección -------------------------------------------------
  /**
   * El archivo se lee en el navegador (`readCollectionFile`, lib/import-csv) y
   * de él solo viajan los números de los discos. Orden: `previewImport` →
   * confirmar → `startImport` → `stepImport` hasta que `state` no sea `running`.
   */
  previewImport(target: ImportTarget, discogsIds: number[]): Promise<ImportPreview>;
  /** una a la vez por cuenta: si ya hay otra a medias, lanza y lo dice */
  startImport(target: ImportTarget, discogsIds: number[]): Promise<ImportStatus>;
  /** avanza un trozo y dice por dónde va; repetirlo es seguro. El error lleva `status` (HTTP) */
  stepImport(importId: string): Promise<ImportStatus>;
  /** la última, para retomarla al volver o deshacerla; `null` si no hay */
  lastImport(): Promise<ImportStatus | null>;
  /** se queda lo que ya ha entrado */
  stopImport(importId: string): Promise<ImportStatus>;
  /** Deseos se queda en privado: volver a enseñarlo lo decide la persona */
  undoImport(importId: string): Promise<ImportUndo>;
}

/** No se puede aceptar una invitación, y `message` dice por qué. Se reconoce por `name`. */
export class InviteError extends Error {
  override name = "InviteError";
}
