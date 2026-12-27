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
import FollowButton from "./FollowButton";
import SafetyMenu from "@/components/safety/SafetyMenu";
import { useBlocked, useSocial } from "@/hooks/useSocial";
import PersonRow from "./PersonRow";
import RackStrip, { SkeletonRackStrips } from "./RackStrip";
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
import { CoverRail, InCommon, Standouts } from "./ProfileShowcase";
import ProfileHero from "./ProfileHero";
import ProfileCharts from "./ProfileCharts";
import Ruled, { RuledRow } from "./Ruled";
import { Tabs } from "@/components/ui/Segmented";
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
  const [tab, setTab] = useState<View>("perfil");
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
    <Page width="full">
      {/* Una ficha de archivo: quién es, sus datos en columnas y, al lado, las
          formas de mirar lo que tiene. El fondo es su propia portada: cada
          pantalla se pinta con aquello de lo que habla. */}
      <header className="mb-10 sm:mb-14">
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
          // en el tuyo no: es una pestaña, no un destino al que se llega
          back={!isYou && <BackButton />}
          primary={
            isYou ? (
              <Button variant="secondary" block onClick={() => setEditing(true)}>
                Editar perfil
              </Button>
            ) : blocked ? (
              <Button variant="secondary" block onClick={() => void unblock()}>
                Desbloquear
              </Button>
            ) : (
              <FollowButton profileId={profileId} displayName={profile?.displayName ?? ""} block />
            )
          }
          corner={
            isYou ? (
              // en el teléfono esta es la única puerta a los ajustes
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
            ) : (
              rel &&
              profile && (
                <SafetyMenu
                  target="profile"
                  id={profileId}
                  person={profile}
                  blocked={blocked}
                  onBlocked={onBlocked}
                  look="glass"
                />
              )
            )
          }
          views={
            /* Tres preguntas distintas: quién es, qué tiene y cómo lo ordena.
               Las mismas tres en tu perfil y en el de otra persona. */
            <Views
              value={tab}
              onChange={setTab}
              views={[
                { value: "perfil", label: "Perfil" },
                { value: "coleccion", label: "Colección", count: stats?.records },
                { value: "racks", label: "Racks", count: stats?.lists },
              ]}
            />
          }
        />
        {blocked && <p className="relative mt-4 text-sub text-content-muted">La tienes bloqueada.</p>}
      </header>

      {tab === "perfil" && (
        <>
          {!isYou && shared.length > 0 && <InCommon records={shared} onOpen={openFrom(shared)} />}

          <Standouts
            records={picked}
            onOpen={openFrom(picked)}
            mine={isYou}
            onEdit={isYou ? () => setPicking(true) : undefined}
          />

          <CoverRail
            title="Últimos discos añadidos"
            records={latest}
            onOpen={openFrom(latest)}
          />

          <ProfileCharts records={owned} />
        </>
      )}

      {tab === "coleccion" && (
        <section className="pb-12">
          {theirs === null ? (
            <SkeletonRecordGrid />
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
            <RecordGrid>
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
          <RackList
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
              <h2 className="mb-4 text-sub text-content-secondary">Guardados de otra gente</h2>
              <RackList lists={saved} mine={false} showOwner coversOf={coversOf} empty={null} />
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
              toast.show("No se han guardado tus discos favoritos. Inténtalo otra vez.", { tone: "error" });
              return false;
            }
            setPicks(ids);
            // sustituye al aviso de un intento anterior que falló
            toast.show("Discos favoritos guardados");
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

type View = "perfil" | "coleccion" | "racks";

/** La marca de lo que se está viendo: un disco que da media vuelta al ponerse. */
function TinyDisc() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="tiny-disc h-3.5 w-3.5 shrink-0">
      <circle cx="8" cy="8" r="8" className="fill-paper" />
      {/* los surcos, a medias: enteros no se vería girar */}
      <path d="M8 2.2 A5.8 5.8 0 0 1 13.8 8 M8 13.8 A5.8 5.8 0 0 1 2.2 8" fill="none" className="stroke-ink/50" strokeWidth="1" />
      <circle cx="8" cy="8" r="2.9" className="fill-accent" />
      <circle cx="8" cy="8" r="0.8" className="fill-ink" />
    </svg>
  );
}

/** Las secciones del perfil: filas como las de «Info». En el teléfono, pestañas. */
function Views({
  views,
  value,
  onChange,
}: {
  views: { value: View; label: string; count?: number }[];
  value: View;
  onChange: (v: View) => void;
}) {
  return (
    <>
      <div className="sm:hidden">
        <Tabs segments={views} value={value} onChange={onChange} />
      </div>
      <Ruled title="Secciones" className="hidden sm:block">
        <div role="tablist" aria-orientation="vertical">
          {views.map((v) => {
            const on = v.value === value;
            return (
              <button
                key={v.value}
                role="tab"
                aria-selected={on}
                onClick={() => onChange(v.value)}
                className={`block w-full text-left transition-opacity ${on ? "" : "hover:opacity-70"}`}
              >
                <RuledRow
                  label={
                    <span className={`flex items-center gap-2 transition-colors ${on ? "text-paper" : ""}`}>
                      {v.label}
                      {on && <TinyDisc />}
                    </span>
                  }
                  value={v.count || ""}
                />
              </button>
            );
          })}
        </div>
      </Ruled>
    </>
  );
}

/** tus discos primero, y los de tus racks detrás, sin repetir */
function mergeById(a: Vinyl[], b: Vinyl[]) {
  const seen = new Set(a.map((v) => v.id));
  return [...a, ...b.filter((v) => !seen.has(v.id))];
}

function RackList({
  lists,
  mine,
  showOwner,
  coversOf,
  empty,
  canLike = true,
}: {
  lists: ListWithRecord[] | null;
  mine: boolean;
  showOwner?: boolean;
  canLike?: boolean;
  coversOf: (l: ListWithRecord) => string[];
  empty: React.ReactNode;
}) {
  if (lists === null) return <SkeletonRackStrips />;
  if (lists.length === 0) return <>{empty}</>;
  return (
    <ul className="appear space-y-8 sm:space-y-10">
      {lists.map((l) => (
        <li key={l.id}>
          <RackStrip list={l} mine={mine} showOwner={showOwner} covers={coversOf(l)} canLike={canLike} />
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
