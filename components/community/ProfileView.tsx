"use client";

import { stepsIn } from "@/lib/steps";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Page } from "@/components/app/AppShell";
import Link from "next/link";
import { Cover } from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import EmptyState from "@/components/ui/EmptyState";
import RecordGrid, { RecordTile, SkeletonRecordGrid } from "@/components/record/RecordGrid";
import { useTileSave, useTileSound } from "@/hooks/useRecordTiles";
import { SkeletonRackGrid } from "@/components/ui/Skeleton";
import FollowButton from "./FollowButton";
import SafetyMenu from "@/components/safety/SafetyMenu";
import { useBlocked, useSocial } from "@/hooks/useSocial";
import PersonRow from "./PersonRow";
import ListCard from "./ListCard";
import EditProfileSheet from "./EditProfileSheet";
import { useToast } from "@/components/ui/Toast";
import { useLibrary } from "@/hooks/useLibrary";
import { usePlaybackContext } from "@/lib/playback-context";
import { useRepository } from "@/hooks/useRepository";
import { isRealId, repositoryKey, resetRepository } from "@/lib/data";
import { useRelationship } from "@/hooks/useRelationship";
import type { ListWithRecord, Profile, ProfileStats, SavedList } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import { standoutsOf } from "@/lib/collection-portrait";
import { InCommon, Standouts } from "./ProfileShowcase";
import ProfileHero from "./ProfileHero";
import ProfileCharts from "./ProfileCharts";
import PickThreeSheet from "./PickThreeSheet";
import { cleanArtist } from "@/lib/artist";
import RecordSheet from "@/components/mobile/RecordSheet";
import { coverFor } from "@/lib/cover";
import Loading from "@/components/ui/Loading";

import RetryImg from "@/components/ui/RetryImg";
import BackButton from "@/components/ui/BackButton";
import Rail from "@/components/ui/Rail";
/**
 * One profile screen, for you and for everyone else.
 *
 * There used to be two — a server-rendered page for real accounts and a client
 * one for the placeholder community — and they had already drifted: different
 * headers, different empty states, one with a follow button and one without.
 * Two implementations of one screen always drift, and the drift is invisible
 * until someone reports that "the profile looks different from over here".
 *
 * What every consolidated version of this screen does (Instagram, Letterboxd,
 * Are.na all landed in the same place):
 *
 * - **Your profile is the same object as theirs**, with edit affordances swapped
 *   in where the follow button was. Seeing yourself as others see you is the
 *   whole point of having a public profile; a separate "my account" screen
 *   hides the thing you are asking people to publish.
 * - **The counts are the navigation.** Tapping "128 seguidores" is how you get
 *   to the people. Nobody looks for a menu item called "followers".
 * - **Followers and following open as sheets, not pages.** You are inspecting
 *   this profile, not leaving it — and coming back must not cost a page load or
 *   your scroll position.
 */
export default function ProfileView({
  profileId,
  /** rendered before the data arrives, so the name doesn't pop in */
  initialProfile,
}: {
  profileId: string;
  initialProfile?: Profile | null;
}) {
  const repo = useRepository();
  const toast = useToast();
  const router = useRouter();
  const { rel } = useRelationship(profileId);
  const [profile, setProfile] = useState<Profile | null>(initialProfile ?? null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [lists, setLists] = useState<ListWithRecord[] | null>(null);
  const [saved, setSaved] = useState<SavedList[]>([]);
  const [releases, setReleases] = useState<Vinyl[]>([]);
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const [people, setPeople] = useState<"followers" | "following" | null>(null);
  const [editing, setEditing] = useState(false);

  const isYou = rel?.isYou ?? false;
  const sound = useTileSound();
  const audio = usePlaybackContext();
  const lib = useLibrary();
  const corner = useTileSave(lib);

  /** si la tienes bloqueada: nadie más lo sabe, y se deshace desde aquí */
  const social = useSocial();
  const [blocked, setBlocked] = useBlocked(profileId);
  const onBlocked = (now: boolean) => {
    setBlocked(now);
    load();
  };
  const unblock = async () => {
    try {
      await social.repo.unblockProfile(profileId);
      onBlocked(false);
      resetRepository();
      toast.show(`Has desbloqueado a ${profile?.displayName ?? "esta persona"}`);
    } catch {
      toast.show("No se ha podido desbloquear. Inténtalo otra vez.", { tone: "error" });
    }
  };

  const load = useCallback(() => {
    Promise.all([
      repo.getProfile(profileId),
      repo.profileStats(profileId),
      repo.listsOfProfile(profileId),
    ]).then(([p, s, l]) => {
      // never overwrite a profile the server already resolved with a null: a
      // failed lookup should leave the page as it was, not blank the name
      if (p) setProfile(p);
      setStats(s);
      setLists(l);
      // The mosaics used to be built by cross-referencing each list's ids
      // against your own library — which only exists for your own profile, and
      // only on the local backend. Everyone else got fourteen empty squares.
      if (l.length) {
        repo
          .coversOfLists(l.map((x) => x.id))
          .then(setCovers)
          .catch(() => {});
      }
    });
  }, [repo, profileId]);

  useEffect(load, [load]);

  // Only yours: someone else's saved lists and full library are a different
  // question, and answering it here would mean four requests on every visit.
  useEffect(() => {
    if (!isYou) return;
    repo
      .savedLists()
      .then((all) => {
        setSaved(all);
        if (all.length) {
          repo
            .coversOfLists(all.map((x) => x.id))
            .then((c) => setCovers((prev) => ({ ...prev, ...c })))
            .catch(() => {});
        }
      })
      .catch(() => {});
    repo.listReleases().then(setReleases).catch(() => {});
  }, [repo, isYou]);

  const coversOf = useCallback((l: ListWithRecord) => covers[l.id] ?? [], [covers]);

  /**
   * Los discos de esta persona, que es de lo que va todo lo demás.
   *
   * Para ti salen de la biblioteca, que ya está cargada. Para quien visitas
   * hay que leerlos de sus racks públicos — hasta ocho, que es de sobra para
   * hacer un retrato y acotado para no barrer la comunidad entera por una
   * visita. De paso se cuenta en cuántos racks aparece cada disco, que es de
   * donde salen los destacados: lo que alguien ha colocado tres veces le
   * importa tres veces.
   */
  const [theirs, setTheirs] = useState<Vinyl[] | null>(null);
  const [timesFiled, setTimesFiled] = useState<Map<string, number>>(new Map());

  /** los que solo están en deseos: no los tiene, así que no cuentan en sus cifras */
  const [wished, setWished] = useState<Set<string>>(new Set());
  useEffect(() => {
    let alive = true;
    void (async () => {
      // la lista de deseos propia suele ser privada y no sale en el perfil
      const all = isYou ? await repo.listLists() : (lists ?? []);
      const wish = all.find((l) => l.kind === "wishlist");
      const home = all.find((l) => l.kind === "collection");
      if (!wish) return new Set<string>();
      const [w, h] = await Promise.all([repo.releasesOfList(wish.id), home ? repo.releasesOfList(home.id) : []]);
      const has = new Set(h.map((v) => v.id));
      return new Set(w.map((v) => v.id).filter((id) => !has.has(id)));
    })()
      .catch(() => new Set<string>())
      .then((ids) => alive && setWished(ids));
    return () => {
      alive = false;
    };
  }, [repo, isYou, lists]);

  const listKey = (lists ?? []).slice(0, 8).map((l) => l.id).join(",");
  useEffect(() => {
    if (!listKey) {
      if (lists !== null) setTheirs(isYou ? releases : []);
      return;
    }
    let alive = true;
    Promise.all(
      listKey.split(",").map((id) => repo.releasesOfList(id).catch(() => [] as Vinyl[])),
    ).then((buckets) => {
      if (!alive) return;
      const filed = new Map<string, number>();
      const byId = new Map<string, Vinyl>();
      for (const bucket of buckets)
        for (const v of bucket) {
          byId.set(v.id, v);
          filed.set(v.id, (filed.get(v.id) ?? 0) + 1);
        }
      setTimesFiled(filed);
      /* Tu propia biblioteca manda sobre tus racks: un disco tuyo que no está
         en ningún rack sigue siendo tuyo. */
      setTheirs(isYou ? mergeById(releases, [...byId.values()]) : [...byId.values()]);
    });
    return () => {
      alive = false;
    };
  }, [listKey, repo, isYou, releases, lists]);

  /**
   * Los tres elegidos, con red de seguridad.
   *
   * Si alguien no ha elegido ninguno todavía, se enseñan los que más ha
   * colocado — un perfil sin nada arriba es un perfil que no presenta a nadie,
   * y la adivinanza es razonable mientras no haya decisión. En el tuyo no: ahí
   * el hueco es una invitación a elegir, porque es lo único de esta pantalla
   * que merece pedirse.
   */
  const [picks, setPicks] = useState<string[]>([]);
  useEffect(() => {
    repo
      .picksOf(profileId)
      .then(setPicks)
      .catch(() => setPicks([]));
  }, [repo, profileId]);

  const standouts = useMemo(
    () => standoutsOf(theirs ?? [], timesFiled),
    [theirs, timesFiled],
  );
  const picked = useMemo(() => {
    const chosen = picks
      .map((id) => (theirs ?? []).find((v) => v.id === id))
      .filter((v): v is Vinyl => Boolean(v));
    if (chosen.length > 0) return chosen;
    return isYou ? [] : standouts;
  }, [picks, theirs, standouts, isYou]);

  /** lo que tenéis los dos, que es la razón de que esta pantalla exista */
  const [mineIds, setMineIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (isYou) return setMineIds(null);
    // Sin cuenta no hay «tú» que comparar con alguien de verdad: la estantería
    // de prueba no es de nadie, y cruzarla con un perfil real inventa afinidad.
    if (isRealId(profileId) && repositoryKey() !== "supabase") return setMineIds(null);
    repo
      .listReleases()
      .then((rs) => setMineIds(new Set(rs.map((v) => v.id))))
      .catch(() => setMineIds(new Set()));
  }, [repo, isYou, profileId]);

  const shared = useMemo(
    () => (mineIds ? (theirs ?? []).filter((v) => mineIds.has(v.id)) : []),
    [theirs, mineIds],
  );

  const owned = useMemo(() => (theirs ?? []).filter((v) => !wished.has(v.id)), [theirs, wished]);

  /** lo último que ha entrado, que es lo que hace que alguien vuelva */
  const latest = useMemo(() => owned.slice(-12).reverse(), [owned]);

  const [openRecord, setOpenRecord] = useState<Vinyl | null>(null);
  /** la tira o la cuadrícula desde la que se abrió: es la que se recorre */
  const [among, setAmong] = useState<Vinyl[]>([]);
  const openFrom = (list: Vinyl[]) => (v: Vinyl) => {
    setAmong(list);
    setOpenRecord(v);
  };
  const [tab, setTab] = useState<"perfil" | "coleccion" | "racks">("perfil");
  const [picking, setPicking] = useState(false);


  /**
   * El fondo lo pone su propia estantería.
   *
   * La portada del disco que más ha colocado, difuminada: cada pantalla de la
   * aplicación se pinta con aquello de lo que habla, y una colección son sus
   * discos. Si no hay ninguno todavía, no se inventa nada — queda el relleno
   * de la aplicación, que es honesto: esa estantería está vacía.
   */
  const backdrop = standouts[0] ? coverFor(standouts[0]) : null;

  return (
    <Page width="content">
      {/**
       * La misma cabecera que un disco o un artista, con una persona dentro.
       *
       * Fondo hecho con sus propias portadas, difuminado y llevado a negro, y
       * encima el retrato, el nombre y los datos. No es decoración: el fondo de
       * la ficha de un disco es su portada, el de un artista su foto, y el de
       * una colección son los discos que tiene. Cada pantalla se pinta con
       * aquello de lo que habla.
       */}
      <header
        className="bleed-screen relative mb-8 pb-2"
        style={{ marginTop: "calc(-1 * max(1.5rem, var(--safe-top)))" }}
      >
        {/* La vuelta atrás, como en la ficha de un disco y en la de un
            artista: en el perfil de otra persona has entrado desde algún sitio
            y tiene que haber salida. En el tuyo no — es una pestaña, no un
            destino al que se llega. */}
        {!isYou && (
          <BackButton
            className="absolute left-gutter z-10"
            style={{ top: "calc(max(1.5rem, var(--safe-top)) + 0.25rem)" }}
          />
        )}
        {rel && !isYou && profile && (
          <div
            className="absolute right-gutter z-10"
            style={{ top: "calc(max(1.5rem, var(--safe-top)) + 0.25rem)" }}
          >
            <SafetyMenu
              target="profile"
              id={profileId}
              person={profile}
              blocked={blocked}
              onBlocked={onBlocked}
              look="glass"
            />
          </div>
        )}

        {/* Las cifras siguen siendo la navegación hacia la gente: nadie busca
            un menú llamado «seguidores». */}
        <ProfileHero
          profile={{
            displayName: profile?.displayName ?? "",
            username: profile?.username ?? "",
            avatarUrl: profile?.avatarUrl ?? null,
            bio: profile?.bio ?? "",
            verified: profile?.verified,
          }}
          backdrop={backdrop}
          stats={stats}
          onPeople={setPeople}
        >
          {/**
           * Un solo botón en el tuyo.
           *
           * «Editar perfil» y «Ajustes» abrían dos sitios que pedían lo mismo:
           * nombre, usuario y bio, en una hoja y en una página. Dos formularios
           * para un dato es dos sitios donde arreglarlo y uno donde olvidarse.
           * Aquí se edita el perfil; Ajustes se queda con lo que es de la
           * cuenta y no de la persona — la sesión, el correo, la aplicación —
           * y se llega desde allí.
           */}
          <div className="mx-auto mt-5 flex max-w-[420px] gap-2.5">
            {isYou ? (
              <>
                <Button variant="secondary" block onClick={() => setEditing(true)}>
                  Editar perfil
                </Button>
                {/* Los ajustes ya no repiten el perfil, así que dejan de ser un
                    segundo botón con el mismo peso: son la rueda de al lado, y
                    en el teléfono esta es su única puerta. */}
                <Link
                  href="/ajustes"
                  aria-label="Ajustes"
                  className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fill text-content transition-colors hover:bg-fill-strong"
                >
                  <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden>
                    <circle cx="9" cy="9" r="2.6" stroke="currentColor" strokeWidth="1.4" />
                    <path
                      d="M9 1.8v1.6M9 14.6v1.6M16.2 9h-1.6M3.4 9H1.8M14.1 3.9l-1.1 1.1M5 13l-1.1 1.1M14.1 14.1L13 13M5 5 3.9 3.9"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </Link>
              </>
            ) : blocked ? (
              <Button variant="secondary" block onClick={() => void unblock()}>
                Desbloquear
              </Button>
            ) : (
              <FollowButton
                profileId={profileId}
                displayName={profile?.displayName ?? ""}
                block
              />
            )}
          </div>
          {blocked && <p className="mt-3 text-sub text-content-muted">La tienes bloqueada.</p>}
        </ProfileHero>
      </header>

      {/**
       * Tres pestañas, y son tres preguntas distintas.
       *
       * «¿Quién es esta persona?» se responde con lo que ha elegido y con la
       * forma de lo que tiene; «¿qué tiene?» con todos sus discos; «¿cómo lo
       * ordena?» con sus cajones. Antes estaba todo en una columna y había que
       * bajar tres pantallas para llegar a lo tercero, que en un perfil ajeno
       * es justo lo que más se busca.
       *
       * La diferencia entre tu perfil y el de otro no son las pestañas: son
       * las mismas tres. Lo que cambia es lo que hay dentro — a ti se te
       * ofrece cambiar tus tres y a un visitante se le enseña primero lo que
       * tenéis en común, porque es lo que convierte a un desconocido en
       * alguien a quien seguir.
       */}
      <div className="rail bleed-pad -mt-1.5 mb-5 flex gap-2 py-1.5 sm:mx-0 sm:mb-7 sm:mt-0 sm:px-0 sm:py-0">
        {(
          [
            ["perfil", "Perfil"],
            ["coleccion", "Colección", stats?.records],
            ["racks", "Racks", stats?.lists],
          ] as const
        ).map(([value, label, count]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={`pressable hit shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sub transition-colors ${
              tab === value ? "bg-paper text-ink" : "bg-fill text-content-secondary hover:bg-fill-strong"
            }`}
          >
            {label}
            {typeof count === "number" && count > 0 && (
              <span
                className={`ml-1.5 text-caption ${tab === value ? "text-ink/50" : "text-content-faint"}`}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "perfil" && (
        <>
          {!isYou && shared.length > 0 && <InCommon records={shared} onOpen={openFrom(shared)} />}

          <Standouts
            records={picked}
            onOpen={openFrom(picked)}
            mine={isYou}
            onEdit={isYou ? () => setPicking(true) : undefined}
          />

          <ProfileCharts records={owned} mine={isYou} />

          {latest.length > 0 && (
            <section className="pb-10">
              <h2 className="text-heading font-medium leading-tight text-paper">
                {isYou ? "Últimas adquisiciones" : "Lo último que ha entrado"}
              </h2>
              <Rail label="Discos" arrowTop="calc(var(--rail-cover-sm) / 2)" className="mt-4 flex gap-3 pb-2">
                {latest.map((v) => (
                  <li key={v.id} className="w-rail-cover-sm shrink-0 snap-start">
                    <button
                      onClick={() => openFrom(latest)(v)}
                      className="pressable block w-full text-left"
                    >
                      <RetryImg
                        src={coverFor(v)}
                        alt=""
                        loading="lazy"
                        className="aspect-square w-full rounded-[3px] object-cover"
                      />
                      <span className="mt-2 block truncate text-caption text-content-secondary">
                        {v.title}
                      </span>
                    </button>
                  </li>
                ))}
              </Rail>
            </section>
          )}
        </>
      )}

      {tab === "coleccion" && (
        <section className="pb-12">
          {theirs === null ? (
            <SkeletonRecordGrid width="content" />
          ) : theirs.length === 0 ? (
            <EmptyState
              title={isYou ? "Tu colección está vacía" : "Todavía no ha enseñado ningún disco"}
              body={
                isYou
                  ? "Busca un disco por título, artista o código de barras y quedará guardado aquí."
                  : "Cuando publique un rack, sus discos aparecerán en esta pestaña."
              }
              action={
                isYou
                  ? { label: "Buscar discos", href: "/explorar?buscar=1" }
                  : { label: "Explorar colecciones", href: "/explorar" }
              }
            />
          ) : (
            <RecordGrid width="content">
              {theirs.map((v, i) => (
                <RecordTile
                  key={v.id}
                  vinyl={v}
                  title={v.title}
                  subtitle={cleanArtist(v.artist)}
                  eager={i < 5}
                  onOpen={() => openFrom(theirs)(v)}
                  {...sound.of(v)}
                  corner={isYou ? null : corner(v)}
                />
              ))}
            </RecordGrid>
          )}
        </section>
      )}

      {tab === "racks" && (
        <section className="pb-12">
          <ListGrid
            lists={lists}
            mine={isYou}
            canLike={!blocked}
            coversOf={coversOf}
            empty={
              isYou ? (
                <EmptyState
                  title="Todavía no has publicado ningún rack"
                  body="Un rack es la forma de contar por qué estos discos están juntos. «El turno de noche» dice más que «Rock, 40 discos»."
                  action={{ label: "Ir a mi colección", href: "/coleccion" }}
                />
              ) : (
                <EmptyState
                  title={`${profile?.displayName ?? "Esta persona"} no tiene racks públicos`}
                  body={
                    blocked
                      ? "Cuando publique alguno aparecerá aquí."
                      : "Cuando publique alguno aparecerá aquí. Mientras tanto, puedes seguirle para enterarte."
                  }
                  action={{ label: "Explorar otras colecciones", href: "/explorar" }}
                />
              )
            }
          />

          {/* Los racks de otra gente que has guardado son tuyos de otra manera
              — los usas, no los has hecho — así que van al final y con su
              nombre puesto. */}
          {isYou && saved.length > 0 && (
            <div className="mt-12">
              <h2 className="label text-content-muted">
                Guardados de otra gente
              </h2>
              <div className="mt-4">
                <ListGrid lists={saved} mine={false} coversOf={coversOf} empty={null} />
              </div>
            </div>
          )}
        </section>
      )}

      {isYou && (
        <PickThreeSheet
          open={picking}
          onClose={() => setPicking(false)}
          records={theirs ?? []}
          current={picks}
          onSave={async (ids) => {
            try {
              await repo.setPicks(ids);
            } catch {
              // la hoja sigue abierta con lo elegido: basta con volver a darle
              toast.show("No se han guardado tus tres. Inténtalo otra vez.", { tone: "error" });
              return false;
            }
            setPicks(ids);
            // sustituye al aviso de un intento anterior que falló
            toast.show("Tus tres, guardados");
            return true;
          }}
        />
      )}

      <RecordSheet
        vinyl={openRecord}
        steps={stepsIn(among, openRecord?.id, setOpenRecord)}
        onClose={() => setOpenRecord(null)}
        canEdit={false}
        collections={lib.lists.map((l) => ({
          id: l.id,
          name: l.title,
          vinylIds: lib.idsOf(l.id),
          kind: l.kind,
        }))}
        activeListId=""
        playing={audio.playing && audio.nowPlaying?.id === openRecord?.id}
        onTogglePlay={(v) => audio.toggle(v)}
        onAddTo={(listId, v) => lib.saveToList(v, listId)}
        onRemoveFromActive={() => {}}
        onRemoveFromList={(listId, v) => void lib.removeFromList(listId, v.id)}
        onDelete={() => {}}
      />

      <PeopleSheet
        which={people}
        profileId={profileId}
        displayName={profile?.displayName ?? ""}
        onClose={() => setPeople(null)}
      />

      {isYou && profile && (
        <EditProfileSheet
          open={editing}
          onClose={() => setEditing(false)}
          profile={profile}
          onSaved={(p) => {
            setProfile(p);
            load();
          }}
        />
      )}
    </Page>
  );
}

/** tus discos primero, y los de tus racks detrás, sin repetir */
function mergeById(a: Vinyl[], b: Vinyl[]) {
  const seen = new Set(a.map((v) => v.id));
  return [...a, ...b.filter((v) => !seen.has(v.id))];
}

function ListGrid({
  lists,
  mine,
  coversOf,
  empty,
  canLike = true,
}: {
  lists: ListWithRecord[] | null;
  mine: boolean;
  canLike?: boolean;
  coversOf: (l: ListWithRecord) => string[];
  empty: React.ReactNode;
}) {
  if (lists === null) return <SkeletonRackGrid n={6} />;
  if (lists.length === 0) return <>{empty}</>;
  return (
    <ul className="appear grid grid-cols-2 gap-x-9 gap-y-14 sm:grid-cols-3 lg:grid-cols-4">
      {lists.map((l) => (
        <li key={l.id}>
          <ListCard list={l} mine={mine} covers={coversOf(l)} canLike={canLike} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Followers and following, in a sheet.
 *
 * Loaded when it opens rather than with the page: two lists of people nobody
 * asked for is a lot of requests for a screen whose job is the collection.
 */
function PeopleSheet({
  which,
  profileId,
  displayName,
  onClose,
}: {
  which: "followers" | "following" | null;
  profileId: string;
  displayName: string;
  onClose: () => void;
}) {
  const repo = useRepository();
  const [rows, setRows] = useState<Profile[] | null>(null);

  useEffect(() => {
    if (!which) return;
    setRows(null);
    const p = which === "followers" ? repo.followersOf(profileId) : repo.followingOf(profileId);
    p.then(setRows).catch(() => setRows([]));
  }, [which, repo, profileId]);

  return (
    <Sheet
      open={Boolean(which)}
      onClose={onClose}
      title={which === "followers" ? "Seguidores" : "Siguiendo"}
      subtitle={displayName}
      size="tall"
      width={420}
    >
      <div className="px-5 py-1">
        {rows === null && (
          <div className="flex justify-center py-8">
            <Loading size={40} />
          </div>
        )}
        {rows?.length === 0 && (
          <p className="py-6 text-sub text-content-muted">
            {which === "followers"
              ? "Todavía no le sigue nadie."
              : "Todavía no sigue a nadie."}
          </p>
        )}
        <ul>
          {(rows ?? []).map((p) => (
            <li key={p.id}>
              <PersonRow profile={p} />
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
