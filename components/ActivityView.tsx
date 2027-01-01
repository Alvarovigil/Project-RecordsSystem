"use client";

import { openSearch } from "@/lib/search-door";
import { createContext, Fragment, useContext, useEffect, useState } from "react";
import NextLink from "@/components/ui/LayerLink";
import { useSearchParams } from "next/navigation";
import { Page } from "@/components/app/AppShell";
import Avatar, { Cover } from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Segmented from "@/components/ui/Segmented";
import Select from "@/components/ui/Select";
import Skeleton, { SkeletonActivity } from "@/components/ui/Skeleton";
import { useSocial } from "@/hooks/useSocial";
import { useRepository } from "@/hooks/useRepository";
import { useWarm } from "@/hooks/useWarm";
import { known, learn, NOTHING } from "@/lib/data/known";
import { briefRecord } from "@/lib/public-record";
import { useNotifications } from "@/hooks/useNotifications";
import { useEntryOnArrival } from "@/hooks/useEntryOnArrival";
import { useIsVisitor } from "@/hooks/useSession";
import { createLocalRepository } from "@/lib/data/local";
import { openEntry } from "@/lib/entry-door";
import { groupActivity, type ActivityGroup } from "@/lib/activity";
import PushOffer from "@/components/activity/PushOffer";
import NotificationBell from "@/components/notifications/NotificationBell";
import { useDevice } from "@/hooks/useDevice";
import LikedRacks from "@/components/activity/LikedRacks";
import Invites from "@/components/activity/Invites";
import ReceivedRecommendations from "@/components/recommend/ReceivedRecommendations";
import { ago } from "@/lib/ago";
import type { ActivityEvent, Notification } from "@/lib/data/types";

import RetryImg from "@/components/ui/RetryImg";

/** los filtros de la actividad; en la dirección, `?ver=`, como «Likes» */
type Lens = "todo" | "mine" | "records" | "racks";
const LENSES: [Lens, string][] = [
  ["todo", "Todo"],
  ["mine", "Sobre ti"],
  ["records", "Discos"],
  ["racks", "Racks y gente"],
];

/**
 * Actividad: what is moving around your collection.
 *
 * This used to be "Feed", and it showed one thing — records other people
 * added. Which meant that the two moments that actually pull someone back into
 * a social product never appeared anywhere: somebody kept *your* list, and
 * somebody you follow started following someone new. A feed with one verb is a
 * log with a nicer font.
 *
 * Four verbs now, in one river, grouped by lib/activity.ts. The ordering rule
 * is recency first and yours-floats-within-the-hour second, so what implicates
 * you is near the top without the screen ever showing you last week first.
 *
 * Pending invitations do NOT flow here. An invitation is a question, and a
 * question in a river gets carried past — they sit pinned above everything,
 * and they leave when they are answered.
 */
export default function ActivityView() {
  const base = useRepository();
  const { repo } = useSocial();
  const notif = useNotifications();
  const visitor = useIsVisitor();
  const { isPhone } = useDevice();
  const before = useWarm(() => known(base, "/actividad"), NOTHING);
  const [events, setEvents] = useState<ActivityEvent[] | null>(before.events ?? null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  /**
   * Un filtro, porque cuarenta cosas no se leen seguidas.
   *
   * Con seis entradas el río funciona solo. Con cuarenta, quien entra viene a
   * por una de tres cosas — qué discos han entrado, qué está pasando con mis
   * racks, o quién se ha movido — y hacerle recorrer las otras dos es lo que
   * convierte una pantalla social en una que se deja de abrir. «Sobre ti» es
   * el cuarto, y es el que la mayoría abre primero: lo que implica a alguien
   * es lo que le trae.
   *
   * «Likes» no filtra el río: son los racks que te han gustado a ti. Por eso
   * va aparte, lo primero de la pantalla, y está siempre. Todo va en la
   * dirección, para que abrir uno y volver te deje donde estabas.
   */
  const asked = useSearchParams().get("ver");
  const likes = asked === "likes";
  const setLens = (to: Lens | "likes") =>
    window.history.replaceState(null, "", to === "todo" ? "/actividad" : `/actividad?ver=${to}`);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    repo
      .activity()
      .then((all) => {
        if (!alive) return;
        learn(base, "/actividad", { events: all });
        setEvents(all);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      // la respuesta de un backend que ya no es este no pisa la buena
      alive = false;
    };
  }, [repo, base, tries]);

  /** sin vaciar lo que se está viendo: lo nuevo entra cuando llega */
  const [round, setRound] = useState(0);
  const refresh = async () => {
    notif.reload();
    setRound((n) => n + 1);
    const all = await repo.activity();
    learn(base, "/actividad", { events: all });
    setEvents(all);
    setFailed(false);
  };

  const all = groupActivity([...(events ?? []), ...addedToYours(notif.items ?? [])]);
  const counts: Record<Lens, number> = {
    todo: all.length,
    mine: all.filter((g) => g.mine).length,
    records: all.filter((g) => g.kind === "added").length,
    racks: all.filter((g) => g.kind !== "added").length,
  };
  /** filtrar menos de ocho cosas es más trabajo que leerlas, y un filtro vacío no lleva a nada */
  const shown = LENSES.filter(([value]) => value === "todo" || (all.length >= 8 && counts[value] > 0));
  const lens = shown.find(([value]) => value === asked)?.[0] ?? "todo";
  const groups = all.filter((g) =>
    lens === "todo"
      ? true
      : lens === "mine"
        ? g.mine
        : lens === "records"
          ? g.kind === "added"
          : g.kind !== "added",
  );
  const invites = (notif.items ?? []).filter((n) => n.actionable && n.kind === "invite");

  if (visitor) return <Example />;

  return (
    <Page width="narrow" bar={{ title: "Actividad" }} onRefresh={refresh}>
      {/* sin título visible (ver abajo), pero sí para quien navega por títulos */}
      <h1 className="sr-only">Actividad</h1>
      {/* No heading. The bar already says Actividad and marks it as where you
          are; repeating it here would cost the top of the screen to tell you
          something you pressed a button to do. The first day label does the
          orienting instead, and it is information rather than a title. */}
      {/* en el teléfono no hay barra de arriba donde ponerla */}
      {isPhone && (
        <div className="-mt-1 mb-4 flex items-center justify-between">
          <span aria-hidden className="text-title font-medium text-paper">
            Actividad
          </span>
          <NotificationBell />
        </div>
      )}
      {/* la altura es la de la pastilla: el filtro llega con los datos y no mueve nada */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <Segmented
          segments={[
            { value: "actividad", label: "Actividad" },
            { value: "likes", label: "Likes" },
          ]}
          value={likes ? "likes" : "actividad"}
          onChange={(to) => setLens(to === "likes" ? "likes" : "todo")}
          size="xs"
        />
        {/* «Todo» solo no filtra nada, y los likes no se filtran */}
        {!likes && shown.length > 1 && (
          <Select
            look="pill"
            tall
            label="Filtrar la actividad"
            value={lens}
            onChange={setLens}
            options={shown.map(([value, label]) => ({ value, label, hint: String(counts[value]) }))}
          />
        )}
      </div>
      {likes && <LikedRacks round={round} />}
      {/* se esconde, no se quita: al volver, lo que ya había no se pide otra vez */}
      <div hidden={likes}>
      <ReceivedRecommendations round={round} />
      <Invites invites={invites} onRespond={(id, ok) => void notif.respond(id, ok)} />
      <PushOffer />

      {failed && events === null ? (
        <EmptyState
          title="No hemos podido cargar la actividad"
          body="Comprueba la conexión e inténtalo otra vez."
          action={{ label: "Reintentar", onClick: () => setTries((n) => n + 1) }}
        />
      ) : events === null ? (
        /* A skeleton, not a spinner in the middle of an empty screen.
           Switching tabs used to blank the view and centre a mark on it, which
           is what a page load looks like; the shape of the list arriving is
           what an app looks like. */
        <div className="pt-2">
          <SkeletonActivity n={4} />
        </div>
      ) : groups.length === 0 ? (
        <EmptyState
          art="people"
          title="Todavía no hay actividad"
          body="Sigue a alguien para ver los discos que añade y los racks que publica."
          action={{ label: "Buscar gente", onClick: () => openSearch({ mode: "people" }) }}
          secondary={{ label: "Ver mi colección", href: "/coleccion" }}
        />
      ) : (
        <River groups={groups} />
      )}
      </div>
    </Page>
  );
}

function River({ groups }: { groups: ActivityGroup[] }) {
  return (
    <div className="appear -mx-3">
      {byDay(groups).map(([day, rows]) => (
        <section key={day}>
          {/* A day is the unit people actually think in, and a river with
              no landmarks is one nobody can place themselves in: without
              this, "hace 2 h" and "hace 3 d" sit in the same undifferen-
              tiated column and the screen has no shape. */}
          <h2 className="sticky top-0 z-10 bg-surface/90 px-3 py-2 label text-content-faint backdrop-blur-sm">
            {day}
          </h2>
          <ul className="[&>li]:border-b [&>li]:border-line">
            {rows.map((g) => (
              <li key={g.id}>
                <Row group={g} today={day === "Hoy"} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const ENTER = {
  title: "Entra para ver tu actividad",
  body: "Los discos que añade la gente que sigues y lo que pasa con tus racks.",
  next: "/actividad",
  see: true,
};

/** siempre la misma: se monta una vez por visita */
let sample: ActivityGroup[] = [];

/** Lo que pinta el servidor mientras llega el código: la misma pantalla, esperando. */
export function ActivityShell() {
  return (
    <Page width="narrow">
      <h1 className="sr-only">Actividad</h1>
      <div aria-hidden className="-mt-1 mb-4 flex h-11 items-center text-title font-medium text-paper md:hidden">
        Actividad
      </div>
      <Skeleton className="mb-6 h-[34px] w-44" radius={999} />
      <div className="pt-2">
        <SkeletonActivity n={4} />
      </div>
    </Page>
  );
}

/**
 * Sin cuenta: la pantalla llena, pero desenfocada.
 *
 * Detrás va la actividad de ejemplo, para que se vea qué hay aquí. Es
 * inventada, así que ni se lee ni se pulsa: lo que se puede hacer está delante.
 */
function Example() {
  const [groups, setGroups] = useState<ActivityGroup[]>(sample);
  useEffect(() => {
    let alive = true;
    void createLocalRepository()
      .activity()
      .then((all) => {
        sample = groupActivity(all);
        if (alive) setGroups(sample);
      });
    return () => {
      alive = false;
    };
  }, []);
  const closed = useEntryOnArrival(ENTER, groups.length > 0);

  return (
    <Page width="narrow">
      <h1 className="sr-only">Actividad</h1>
      <div className="relative h-[calc(100svh-var(--tabbar-h)-7rem)] md:h-[calc(100svh-7rem)]">
        <div
          inert
          aria-hidden
          className="h-full select-none overflow-y-clip px-3 blur-[6px] [mask-image:linear-gradient(#000_70%,transparent)]"
        >
          <Still.Provider value>
            {groups.length > 0 ? <River groups={groups} /> : <SkeletonActivity n={4} />}
          </Still.Provider>
        </div>
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-base ${closed ? "" : "invisible opacity-0"}`}
          style={{ background: "radial-gradient(closest-side, rgb(var(--ink-rgb) / 0.85), rgb(var(--ink-rgb) / 0))" }}
        >
          <p className="text-title font-medium leading-tight text-paper [text-wrap:balance]">{ENTER.title}</p>
          <p className="mt-2 max-w-[34ch] text-sub leading-relaxed text-content-secondary [text-wrap:balance]">{ENTER.body}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Button variant="primary" onClick={() => openEntry(ENTER)}>
              Entrar
            </Button>
            <Button variant="ghost" href="/explorar">
              Ir a Explorar
            </Button>
          </div>
        </div>
      </div>
    </Page>
  );
}

/** lo de ejemplo se pinta igual, pero no lleva a ningún sitio: esa gente no existe */
const Still = createContext(false);
function Link(props: React.ComponentProps<typeof NextLink>) {
  return useContext(Still) ? <span className={props.className}>{props.children}</span> : <NextLink {...props} />;
}

/**
 * Los discos que alguien ha metido en un rack que compartís.
 *
 * Llegan como avisos, y encendían el punto de Actividad sin que aquí dentro
 * saliera nada. Son una línea más del río, y es de las que van sobre ti.
 */
function addedToYours(items: Notification[]): ActivityEvent[] {
  return items.flatMap((n) =>
    n.kind === "added-to-list" && n.release && n.listId && n.listSlug && n.listOwner
      ? [
          {
            id: `aviso:${n.id}`,
            kind: "added" as const,
            at: n.at,
            actor: n.actor,
            list: { id: n.listId, title: n.listTitle ?? "", slug: n.listSlug, ownerId: "", ownerHandle: n.listOwner },
            release: n.release,
            mine: true,
          },
        ]
      : [],
  );
}

/**
 * One line of activity: who, what, what it looks like, when.
 *
 * It reads left to right in one line because that is what a feed is for —
 * scanning. The covers used to sit in a grid underneath, which turned every
 * entry into a block two hundred pixels tall and meant three of them filled a
 * screen; on a wide display it also left a river of text down the left and
 * nothing at all on the right. Now the artwork rides at the end of the same
 * line, right-aligned, so the rows line up as a column of thumbnails you can
 * run your eye down.
 *
 * The covers are not decoration. A river of sentences about records nobody can
 * see is exactly the screen people scroll past — but they are also not the
 * point, so they are small, capped, and counted rather than continued.
 */
function Row({ group: g, today }: { group: ActivityGroup; today: boolean }) {
  const lead = g.actors[0];
  const listHref = g.list ? `/u/${g.list.ownerHandle}/${g.list.slug}` : undefined;
  const SHOWN = 5;

  return (
    <div
      className={`group/row flex items-center gap-3 rounded-md px-3 py-3.5 sm:gap-4 ${
        g.mine ? "bg-fill-subtle/60" : ""
      }`}
    >
      {/**
       * Una portada delante, también en el teléfono.
       *
       * La columna de carátulas se escondía por debajo de `sm`, así que en el
       * móvil — donde vive esta aplicación — el río era una columna de frases
       * grises. Una portada se reconoce sin leer: es lo que hace que esto
       * parezca una estantería y no un registro de auditoría.
       */}
      {g.releases[0]?.cover && (
        <Link
          href={`/disco/${encodeURIComponent(g.releases[0].slug)}`}
          known={{ record: briefRecord(g.releases[0]) }}
          aria-label={g.releases[0].title}
          className="pressable shrink-0 sm:hidden"
        >
          <RetryImg src={g.releases[0].cover} alt="" loading="lazy" className="h-11 w-11 rounded-sm object-cover" />
        </Link>
      )}

      {/* the faces: one, or a small stack when several people did the same
          thing to the same object */}
      <div className={`hidden shrink-0 -space-x-2 sm:flex ${g.releases[0]?.cover ? "" : "!flex"}`}>
        {g.actors.slice(0, 3).map((a) => (
          // el nombre está en la frase: al tabular y al leer, un enlace por persona
          <Link key={a.id} href={`/u/${a.username}`} known={{ profile: a }} aria-hidden tabIndex={-1} className={`pressable ${g.actors.length > 1 ? "hit-y" : "hit"}`}>
            <span className="block rounded-full ring-2 ring-surface">
              <Avatar
                name={a.displayName}
                handle={a.username}
                src={a.avatarUrl}
                size="sm"
                interactive
              />
            </span>
          </Link>
        ))}
      </div>

      {/* The page runs edge to edge; the sentence does not. A line 1800px long
          is unreadable however much room there is for it — so the text keeps a
          measure and the space left over goes to the artwork. */}
      <p className="min-w-0 max-w-[62ch] flex-1 text-sub leading-snug text-content-secondary [text-wrap:pretty]">
        <Sentence group={g} lead={lead} listHref={listHref} />
      </p>

      {/**
       * Las portadas, pegadas a la derecha.
       *
       * Alineadas por el borde, que es por donde baja la vista. Antes tenían
       * siempre reservado el sitio de cinco, también en las filas sin ninguna,
       * y la frase se partía en tres líneas junto a un hueco vacío. Solapadas,
       * como un montón de discos; cuántos son ya lo dice la frase.
       */}
      {g.releases.length > 0 && (
        <ul className="ml-auto hidden shrink-0 items-center justify-end -space-x-4 sm:flex">
          {g.releases.slice(0, SHOWN).map((r) => (
            <li key={r.slug} className="w-11 rounded-sleeve shadow-[-6px_0_12px_rgb(0_0_0/0.45)]">
              {/* no titles under them: the sentence already said what this is,
                  and five captions would be a second, competing sentence */}
              <Link href={`/disco/${encodeURIComponent(r.slug)}`} known={{ record: briefRecord(r) }} aria-label={r.title} className="pressable block">
                <Cover src={r.cover} alt="" className="rounded-[3px]" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* solo hoy: el resto de los días ya lo dice el título de encima */}
      {today && (
        <time className="w-[68px] shrink-0 text-right text-caption tabular-nums text-content-faint">
          {ago(g.at)}
        </time>
      )}
    </div>
  );
}

/**
 * The day a group belongs to, in the words people use for it.
 *
 * Only three of them are worth a name; past that the date itself is more
 * useful than "hace mucho".
 */
function byDay(groups: ActivityGroup[]): [string, ActivityGroup[]][] {
  const out = new Map<string, ActivityGroup[]>();
  const today = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  for (const g of groups) {
    const d = new Date(g.at);
    const key = same(d, today)
      ? "Hoy"
      : same(d, yesterday)
        ? "Ayer"
        : today.getTime() - d.getTime() < 7 * 864e5
          ? d.toLocaleDateString("es-ES", { weekday: "long" })
          : d.toLocaleDateString("es-ES", { day: "numeric", month: "long" });
    (out.get(key) ?? out.set(key, []).get(key)!).push(g);
  }
  return [...out.entries()];
}

/**
 * «Marta», «Marta y Luis», «Marta, Luis y 3 más», cada una con su enlace. A
 * partir de dos ya no se leen nombres: se lee cuánta gente es.
 */
function Names({ people }: { people: ActivityGroup["actors"] }) {
  const rest = people.length - 2;
  return people.slice(0, 2).map((p, i) => (
    <Fragment key={p.id}>
      {i > 0 && (rest > 0 ? ", " : " y ")}
      <Link href={`/u/${p.username}`} known={{ profile: p }} className="font-medium text-paper hover:underline">
        {p.displayName}
      </Link>
      {i > 0 && rest > 0 && ` y ${rest} más`}
    </Fragment>
  ));
}

/**
 * The sentence, per verb.
 *
 * Written as sentences people say — "guardaron tu lista", not "list_follow
 * created" — and always naming the object, because the object is where you go
 * next. Every proper noun in here is a link: the whole point of this screen is
 * that it leads somewhere.
 */
function Sentence({
  group: g,
  lead,
  listHref,
}: {
  group: ActivityGroup;
  lead: ActivityGroup["actors"][number];
  listHref?: string;
}) {
  const who = (
    <Link href={`/u/${lead.username}`} known={{ profile: lead }} className="font-medium text-paper hover:underline">
      {lead.displayName}
    </Link>
  );
  const list =
    g.list && listHref ? (
      <Link href={listHref} className="font-medium text-paper hover:underline">
        {g.list.title}
      </Link>
    ) : null;

  switch (g.kind) {
    case "added":
      return (
        <>
          {who} añadió {g.releases.length} {g.releases.length === 1 ? "disco" : "discos"} a{g.mine ? " tu rack" : ""} {list}
        </>
      );

    case "list-created":
      return (
        <>
          {who} ha publicado{" "}
          {g.count === 1 ? (
            "un rack nuevo"
          ) : (
            <Link href={`/u/${lead.username}`} known={{ profile: lead }} className="font-medium text-paper hover:underline">
              {g.count} racks nuevos
            </Link>
          )}
          {g.count === 1 && list ? <>: {list}</> : null}
        </>
      );

    case "list-saved":
      // yours: the actors are the news, so they are what gets counted
      return g.mine ? (
        <>
          <Names people={g.actors} />{" "}
          {g.actors.length === 1 ? "ha guardado" : "han guardado"} tu rack {list}
        </>
      ) : (
        <>
          {who} ha guardado {list}
        </>
      );

    case "list-liked":
      // sólo llegan de listas tuyas, así que la noticia son las personas: se
      // cuentan ellas, no la lista, que ya sabes cuál es
      return (
        <>
          <Names people={g.actors} />{" "}
          {g.actors.length === 1 ? "le ha gustado" : "les ha gustado"} tu rack {list}
        </>
      );

    case "followed":
      return g.mine ? (
        <>
          <Names people={g.actors} />{" "}
          {g.actors.length === 1 ? "te ha empezado a seguir" : "te han empezado a seguir"}
        </>
      ) : (
        <>
          {who} ha empezado a seguir a{" "}
          {g.targets.slice(0, 2).map((t, i) => (
            <span key={t.id}>
              {i > 0 && " y "}
              <Link href={`/u/${t.username}`} known={{ profile: t }} className="font-medium text-paper hover:underline">
                {t.displayName}
              </Link>
            </span>
          ))}
          {g.targets.length > 2 && ` y ${g.targets.length - 2} más`}
        </>
      );
  }
}
