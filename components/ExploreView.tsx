"use client";

import { stepsIn } from "@/lib/steps";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Page, Section } from "@/components/app/AppShell";

import EmptyState from "@/components/ui/EmptyState";
import { Hold, SkeletonFindRail, SkeletonPersonRail, SkeletonRackRail } from "@/components/ui/Skeleton";

import { isCatalogueGenre } from "@/lib/doors";
import { anniversaryYear, todaySound } from "@/lib/catalogue-picks";
import { dayNumber, todayRack } from "@/lib/today-rack";

import CataloguePick from "@/components/explore/CataloguePick";
import MostWanted, { type Saving, type WantedRow } from "@/components/explore/MostWanted";
import TodayRack from "@/components/explore/TodayRack";
import FromOthersRail from "@/components/explore/FromOthersRail";
import PulseRail from "@/components/explore/PulseRail";

import PersonCard from "@/components/community/PersonCard";
import ListCard from "@/components/community/ListCard";
import { useRepository } from "@/hooks/useRepository";
import { blockedPeople } from "@/hooks/useSocial";
import RecordSheet from "@/components/mobile/RecordSheet";
import { usePlaybackContext } from "@/lib/playback-context";
import { useLibrary } from "@/hooks/useLibrary";
import { useRecordActions } from "@/hooks/useRecordActions";
import { useEntryGate, useSession } from "@/hooks/useSession";

import { useCatalogueSearch } from "@/hooks/useCatalogueSearch";
import { useToast } from "@/components/ui/Toast";

import type { ActivityEvent, ListWithRecord, SuggestedProfile } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";

import { OTHERS, RACKS, SearchBar } from "@/components/explore/ExploreFrame";
import { openSearch } from "@/lib/search-door";
import Rail from "@/components/ui/Rail";

import { isColdStartOn } from "@/lib/launch";
/** the sample shelf is nobody's, so for a visitor nothing counts as owned */
const NOTHING: Set<string> = new Set();
const NONE: Vinyl[] = [];

const es = (n: number) => n.toLocaleString("es-ES", { useGrouping: true });

/**
 * Where you go when you don't know what you're looking for.
 *
 * Searching used to live here too, as a second search with its own field and
 * its own results. There is one search in the app now, and it opens over any
 * screen (`lib/search-door`): this page is only for looking around. On the
 * phone the field at the top is still here, as the door to it.
 */

/**
 * Lo que el servidor ya pintó, si lo pintó: el armazón de `ExploreShell`.
 *
 * Solo existe en la primera carga, y solo mientras este componente se monta
 * encima por primera vez. Quien sustituye al armazón tiene que empezar
 * diciendo lo mismo que él — mismo título —, o
 * el relevo mueve la pantalla.
 */
function readShell(): { visitor: boolean } | null {
  if (typeof document === "undefined") return null;
  const el = document.querySelector("[data-explore-shell]");
  return el ? { visitor: el.hasAttribute("data-visitor") } : null;
}

export default function ExploreView() {
  const repo = useRepository();
  const lib = useLibrary();
  const audio = usePlaybackContext();
  const { nowPlaying, playing } = audio;
  const toast = useToast();
  /* No se usa el valor: leer la dirección es lo que deja esta pantalla para el
     navegador y hace que el servidor pinte en su lugar `ExploreShell`, con sus
     esqueletos. Sin esto pintaría este componente a medias. */
  useSearchParams();
  const [shell] = useState(readShell);

  /** the client has mounted: what only it knows (your shelf) can be drawn */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  /** no network, or the last read failed: the skeleton gives way to a retry */
  const [offline, setOffline] = useState(false);
  const [failed, setFailed] = useState(false);
  /** el rack de hoy no tenía portadas que enseñar */
  const [todayGone, setTodayGone] = useState(false);
  /** solo la gente: los racks sí llegaron */
  const [peopleFailed, setPeopleFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  /** tirar para actualizar: se vuelve a pedir sin vaciar lo que ya se ve */
  const [round, setRound] = useState(0);
  /**
   * Desde cuándo se espera una respuesta sin tener ninguna. El plazo de 8 s
   * cuenta desde ahí, no desde la última petición: con la red cortada, la
   * sesión rehace el repositorio una y otra vez, cada vez se volvía a pedir
   * todo y el plazo volvía a empezar — a los 35 s seguía el esqueleto (F8).
   */
  const waitingSince = useRef<number | null>(null);
  /** los racks (y la gente) ya han contestado, con algo o con nada */
  const [listsSettled, setListsSettled] = useState(false);
  /**
   * Leer otra vez. Lo que había contestado deja de contar: mientras vuelve la
   * respuesta, los huecos esperan con su esqueleto en vez de afirmar que no
   * hay nada (F8).
   */
  const reread = useCallback(() => {
    waitingSince.current = null;
    setFailed(false);
    setListsSettled(false);
    setPeopleFailed(false);
    setFindsFailed(false);
    setTodayGone(false);
    setRetry((n) => n + 1);
  }, []);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    // the connection is back: read again, without anybody pressing anything
    const back = () => {
      setOffline(false);
      reread();
    };
    sync();
    window.addEventListener("online", back);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", back);
      window.removeEventListener("offline", sync);
    };
  }, [reread]);

  const [lists, setLists] = useState<ListWithRecord[]>([]);
  const [people, setPeople] = useState<SuggestedProfile[]>([]);
  const [loading, setLoading] = useState(false);
  /** the record whose sheet is open, opened from a result */
  const [openRecord, setOpenRecord] = useState<Vinyl | null>(null);
  const record = useRecordActions(lib, openRecord);
  /** el carril o los resultados desde los que se abrió: es lo que se recorre */
  const [among, setAmong] = useState<Vinyl[]>([]);
  /* recién guardado desde el catálogo: llega con la hoja de racks puesta */
  const [justSaved, setJustSaved] = useState(false);

  /** lo que saca el catálogo hoy (lib/catalogue-picks) */
  const [{ genre: soundToday, fifty }] = useState(() => {
    const now = new Date();
    return { genre: todaySound(dayNumber(now)), fifty: anniversaryYear(now) };
  });
  const today = useMemo(() => todayRack(lists, dayNumber(new Date())), [lists]);
  /** el de hoy ya sale arriba, en grande */
  const otherRacks = useMemo(
    () => (todayGone ? lists : lists.filter((l) => l.id !== today?.id)),
    [lists, today, todayGone],
  );

  // solo para guardar: traer la edición del catálogo y meterla en tu rack
  const catalogue = useCatalogueSearch({ query: "", mode: "vinyls", localVinilos: NONE, allVinilos: lib.releases });
  /**
   * The genre this shelf is mostly made of.
   *
   * It is what makes the second rail personal rather than a second chart: the
   * suggestion comes from what somebody actually owns, counted, instead of
   * from a guess about them. Below four records there is nothing to count and
   * the rail simply does not appear — a recommendation drawn from two albums
   * is a coin toss wearing a heading.
   */
  const topGenre = useMemo(() => {
    if (lib.owned.length < 4) return null;
    const tally = new Map<string, number>();
    for (const v of lib.owned) {
      const g = (v.genre ?? "").trim();
      if (g) tally.set(g, (tally.get(g) ?? 0) + 1);
    }
    const best = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
    return best && best[1] >= 2 ? best[0] : null;
  }, [lib.owned]);

  /** lo que ya está en tu estantería, por id de disco */
  const ownedIds = useMemo(() => new Set(lib.owned.map((v) => v.id)), [lib.owned]);
  /* Sin sesión o con ella. Mientras se lee, lo que dijo el armazón del
     servidor (que lo miró antes del primer pintado); sin armazón, como
     `useIsVisitor`: «con sesión» hasta saberlo. */
  const session = useSession();
  const visitor = session.loading
    ? Boolean(shell?.visitor)
    : session.available && !session.user;
  const gate = useEntryGate();

  // sin sesión la estantería de ejemplo no es de nadie: no se quita nada de
  // las listas del catálogo por estar en ella
  const ownedDiscogsIds = useMemo(
    () =>
      visitor
        ? new Set<number>()
        : new Set(lib.owned.map((v) => v.discogsId).filter(Boolean) as number[]),
    [lib.owned, visitor],
  );

  const [wantedSaving, setWantedSaving] = useState<number | null>(null);
  const [wantedSaved, setWantedSaved] = useState<Set<number>>(new Set());

  /** the same door every catalogue row uses, so a save here behaves like a
   *  save anywhere else — including the undo the library hands back */
  const saveWanted = async (row: WantedRow) => {
    if (gate()) return null;
    setWantedSaving(row.id);
    const v = await catalogue.addFromCatalogue(row, lib.activeListId, (vinyl, listId) =>
      void lib.saveToList(vinyl, listId, {
        onUndo: () => {
          catalogue.forgetSave(`d${row.id}`);
          setWantedSaved((s) => new Set([...s].filter((id) => id !== row.id)));
        },
      }),
    );
    setWantedSaving(null);
    if (!v)
      return toast.show(catalogue.lastError.current ?? "No hemos podido añadir ese disco.", {
        tone: "error",
      });
    setWantedSaved((s) => new Set(s).add(row.id));
    return v;
  };

  const saving: Saving = {
    ownedIds: ownedDiscogsIds,
    targetName: lib.activeList?.title ?? "Mi Colección",
    onSave: saveWanted,
    onSaved: (v) => {
      setJustSaved(true);
      setOpenRecord(v);
    },
    savingId: wantedSaving,
    savedIds: wantedSaved,
  };

  /* el pulso de la comunidad: lo que alguien acaba de colocar en su estantería */
  const [pulse, setPulse] = useState<ActivityEvent[] | null>(null);
  /**
   * Dónde va el pulso: arriba si llega a tiempo, al final si no.
   *
   * Es la única sección que va encima de todo y la que más a menudo sale
   * vacía (quien no sigue a nadie no tiene pulso). Reservarle sitio dejaría
   * un agujero arriba del todo; no reservarlo y meterlo cuando llega empuja
   * la pantalla entera hacia abajo. Así que lo de debajo espera
   * a saberlo, con un plazo muy corto (300 ms, lo que tarda en contestar
   * casi siempre): si contesta antes, va arriba; si no, la pantalla se monta
   * sin él con sus esqueletos y, si luego trae algo, se pone al final, donde
   * no mueve nada de lo que ya se ve. Más plazo era una pantalla en blanco.
   */
  /* En frío no se espera: el servidor ya ha pintado los esqueletos (ver
     `ExploreShell`) y el pulso, si llega, va al final, donde no mueve nada. */
  const [pulseAt, setPulseAt] = useState<"top" | "end" | null>(() =>
    isColdStartOn("/explorar") ? "end" : null,
  );
  const pulseLate = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => {
      pulseLate.current = true;
      setPulseAt((at) => at ?? "end");
    }, 300);
    return () => clearTimeout(t);
  }, []);
  /** cuántos discos de otros han salido; null mientras se buscan */
  const [findsCount, setFindsCount] = useState<number | null>(null);
  /** no se pudo leer ninguno de esos racks: no es que estén vacíos */
  const [findsFailed, setFindsFailed] = useState(false);
  /** discos que ha enseñado «Lo que todo el mundo busca» (del catálogo) */
  const [wantedRows, setWantedRows] = useState(0);

  useEffect(() => {
    let alive = true;
    /* A read that never answers (offline, the session refreshing against no
       network) is a failure too: past this, it says so instead of pulsing.
       Una lectura repetida no borra el error de la anterior: lo borra la
       respuesta buena, o «Reintentar». Si no, el aviso parpadeaba con cada
       repetición y, entre medias, el hueco volvía a decir «Todavía no hay». */
    waitingSince.current ??= Date.now();
    const left = Math.max(0, 8000 - (Date.now() - waitingSince.current));
    const slow = setTimeout(() => alive && setFailed(true), left);
    const done = () => {
      clearTimeout(slow);
      waitingSince.current = null;
    };
    const fail = () => {
      clearTimeout(slow);
      if (!alive) return;
      waitingSince.current = null;
      setLoading(false);
      setFailed(true);
    };

    setLoading(true);
    /* Lo que contestó una lectura anterior no vale para esta: si falló y
       luego se volvió a leer, el hueco se quedaba con «ya ha contestado»
       sin error y decía «Todavía no hay racks» mientras la nueva lectura
       seguía en el aire (F8). Con racks ya en pantalla no cambia nada. */
    setListsSettled(false);
    // lo de quien has bloqueado no sale en tu Explorar
    const blocked = blockedPeople(repo);
    const placePulse = (e: ActivityEvent[]) => {
      setPulse(e);
      setPulseAt((at) => at ?? (pulseLate.current ? "end" : "top"));
    };
    Promise.all([repo.activity(), blocked])
      .then(([e, b]) =>
        placePulse(
          e.filter(
            (x) =>
              !x.mine &&
              !b.some((p) => p.id === x.actor.id || p.id === x.target?.id || p.username === x.list?.ownerHandle),
          ),
        ),
      )
      .catch(() => placePulse([]));
    /* Cada mitad por su lado: si fallan los racks, se dice; si solo
       fallan las personas, los racks se enseñan igual. */
    Promise.all([Promise.allSettled([repo.popularLists(), repo.suggestedProfiles()]), blocked])
      .then(([[l, p], b]) => {
        if (!alive) return;
        if (l.status === "rejected") {
          setListsSettled(true);
          return fail();
        }
        done();
        setFailed(false);
        setLists(l.value.filter((x) => !b.some((who) => who.id === x.ownerId)));
        setPeople(p.status === "fulfilled" ? p.value.filter((x) => !b.some((who) => who.id === x.id)) : []);
        setPeopleFailed(p.status === "rejected");
        setListsSettled(true);
        setLoading(false);
      })
      // without this a failed read leaves the skeleton pulsing for ever,
      // which is the one state that never resolves itself
      .catch(fail);
    return () => {
      alive = false;
      clearTimeout(slow);
    };
  }, [repo, retry, round]);

  /**
   * Covers come from the backend, not from your own shelf.
   *
   * This used to cross-reference each list's record ids against `library` —
   * which is *your* collection, and which on Supabase never carries those ids
   * for somebody else's list anyway. Every crate on this page came out empty.
   */
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const coversOf = useCallback(
    (l: ListWithRecord) => covers[l.id] ?? [],
    [covers],
  );

  useEffect(() => {
    if (lists.length === 0) return;
    let alive = true;
    // one request for every crate on the page, not one per crate
    repo
      .coversOfLists(lists.map((l) => l.id))
      .then((c) => alive && setCovers((prev) => ({ ...prev, ...c })))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, lists]);

  /** sin red o con la lectura caída tampoco va a llegar nada más */
  const listsDone = listsSettled || offline || failed;
  /**
   * La lectura no ha llegado: ni se sabe si hay racks ni si no los hay.
   *
   * «Todavía no hay…» es una afirmación sobre la comunidad, y solo se puede
   * hacer con una respuesta buena y vacía delante. Sin red, o con la lectura
   * caída, lo dice un solo aviso arriba, con un solo «Reintentar»
   * que lo vuelve a pedir todo; las secciones que dependen de esa lectura se
   * cierran enteras, sin título (F8). Tres avisos iguales, uno por sección,
   * hacían dudar de cuál tocar y parecía que lo demás sí había cargado.
   */
  const listsFailed = (offline || failed) && lists.length === 0;
  /** algo de la portada no ha llegado: el aviso único lo dice */
  const homeDown = listsFailed || peopleFailed || findsFailed;
  /** …y algo sí: entonces es «parte de Explorar», no Explorar entero */
  const somethingLoaded =
    lists.length > 0 || people.length > 0 || wantedRows > 0 || (pulse?.length ?? 0) > 0;
  const others = visitor ? OTHERS.visitor : OTHERS.member;
  const othersTitle = others.title;
  const pulseSection = pulse !== null && pulse.length > 0 && (
    <Section
      title="Se está moviendo"
      note="Lo que otros acaban de colocar en sus estanterías."
      href="/actividad"
      linkLabel="Ver todo"
    >
      <PulseRail events={pulse} />
    </Section>
  );

  return (
    <Page
      width="full"
      bar={{ title: "Explorar" }}
      onRefresh={() => {
        // si algo falta, el gesto es también «Reintentar»
        if (homeDown) reread();
        else setRound((n) => n + 1);
        return new Promise((r) => setTimeout(r, 900));
      }}
    >
      {/* Sin título visible (ver abajo), pero quien recorre la página por
          títulos con el lector de pantalla sí necesita uno. */}
      <h1 className="sr-only">Explorar</h1>
      {/* La puerta del buscador, en el teléfono. En pantalla ancha ya está
          «Buscar» en la barra. La pinta igual el servidor (ExploreFrame). */}
      <SearchBar onOpen={() => openSearch()} />

          {homeDown && (
            <div className="mt-6">
              <EmptyState
                compact
                title={
                  offline
                    ? "Sin conexión"
                    : somethingLoaded
                      ? "No hemos podido cargar parte de Explorar"
                      : "No hemos podido cargar Explorar"
                }
                body={
                  offline
                    ? "Cuando vuelva la conexión, esto se carga solo."
                    : "Puede ser la conexión. Prueba otra vez en un momento."
                }
                action={{ label: "Reintentar", onClick: reread }}
              />
            </div>
          )}

          {/**
           * El orden de esta pantalla es el orden de lo que promete la
           * aplicación.
           *
           * Empezaba por una lista de los discos más deseados del año: un dato
           * de mercado, correcto y de nadie, que podría estar en cualquier
           * aplicación de discos. Rackr existe para lo contrario — para que las
           * colecciones dejen de estar aisladas —, así que arriba va la gente:
           * lo que alguien acaba de colocar en su estantería, y lo que hay en
           * las estanterías de otros que no está en la tuya. Las tendencias
           * siguen ahí, abajo, que es donde responden a «¿y qué más hay?».
           */}
          {/* hasta saber dónde va el pulso no se monta nada: ver `pulseAt` */}
          {pulseAt !== null && (
          <>
          <Closing open={!listsFailed && !todayGone && !(listsSettled && !today)} first>
            <TodayRack
              key={`${today?.id}-${retry}`}
              list={today}
              onOpen={(v, all) => {
                setAmong(all);
                setOpenRecord(v);
              }}
              onFail={() => setTodayGone(true)}
            />
          </Closing>

          {pulseAt === "top" && pulseSection}

          {/**
           * Su sitio está guardado desde el primer fotograma.
           *
           * Solo existía cuando llegaban los racks, y entonces aparecía de
           * golpe con su esqueleto debajo: casi cuatrocientos píxeles que
           * empujaban todo lo que ya estaba a la vista (CLS 0,62 en el móvil).
           * Ahora el esqueleto ocupa lo mismo que el carril desde el principio
           * y, si al final no hay nada que enseñar, Hold lo cierra sin mover
           * lo que se está mirando.
           */}
          {/* si su lectura falló, fuera entera: el aviso de arriba ya lo dice */}
          <Closing open={!listsFailed && !findsFailed}>
          <Hold
            empty={listsDone && (lists.length === 0 || findsCount === 0)}
            fallback={
              <EmptySlot
                title={othersTitle}
                note={
                  lists.length === 0
                    ? "Todavía no hay racks de otros que mirar."
                    : visitor
                      ? "Ahora mismo no hay discos que enseñar aquí."
                      : "Ahora mismo no hay nada en esos racks que no tengas ya."
                }
                action={
                  lists.length > 0
                    ? {
                        label: "Ver racks",
                        onClick: () =>
                          document
                            .getElementById("racks")
                            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                      }
                    : undefined
                }
              />
            }
          >
            <Section
              title={othersTitle}
              // sin sesión el título ya dice de dónde salen: la nota no lo repite
              note={others.note}
            >
              {lists.length > 0 ? (
                <FromOthersRail
                  /* si no se pudo leer ninguno, «Reintentar» lo monta de nuevo
                     para que los vuelva a pedir, aunque los racks sean los
                     mismos; si salió bien, no se toca */
                  key={findsFailed ? `fallo-${retry}` : "bien"}
                  lists={lists}
                  ownedIds={visitor ? NOTHING : ownedIds}
                  onOpen={(f, all) => {
                    setAmong(all);
                    setOpenRecord(f.vinyl);
                  }}
                  onSettle={setFindsCount}
                  onFail={() => setFindsFailed(true)}
                />
              ) : (
                <SkeletonFindRail />
              )}
            </Section>
          </Hold>
          </Closing>

          <CataloguePick
            key={`sonido-${retry}`}
            framed
            query={`style=${encodeURIComponent(soundToday.key)}`}
            eyebrow="El sonido de hoy"
            title={soundToday.label}
            note={soundToday.note}
            {...saving}
          />

          {/* Sin red el esqueleto latía para siempre. Ahora, si la lectura
              cae, la sección se va y lo dice el aviso de arriba; al volver
              la conexión se vuelve a pedir sola. */}
          <Closing open={!listsFailed}>
          <Section id="racks" title={RACKS.title} note={RACKS.note}>
            {(loading || !listsSettled) && lists.length === 0 ? (
              <SkeletonRackRail n={5} />
            ) : lists.length === 0 ? (
              /* A heading with nothing under it is the worst of both: it does
                 not say "there is nothing here" and it does not say "something
                 went wrong" — it just looks like the page stopped loading. */
              <EmptyState
                compact
                title="Todavía no hay racks que enseñarte"
                body="O nadie ha publicado un rack público, o no hemos podido leerlos. Prueba a recargar; si sigue vacío, busca algo concreto."
                /* se vuelve a pedir aquí mismo: recargar la página entera
                   tiraba lo que ya estaba escrito en el buscador */
                action={{ label: "Reintentar", onClick: reread }}
              />
            ) : (
              /* one line, sliding sideways: the community is something you
                 skim past, not a wall you have to get through before the rest
                 of the page starts. It bleeds to both edges so the last card
                 is cut off — the only honest way to say "there is more". */
              // Padding on both ends — and scroll-padding to match it.
              //
              // The margin was there and the rail ignored it: snapping aligns
              // an item to the container's snapport, which starts at its edge
              // unless scroll-padding says otherwise. So the browser scrolled
              // twenty pixels on load to put the first crate flush against the
              // screen, and the row looked mis-indented against the heading
              // above it. scroll-pl teaches the snap where the content
              // actually begins.
              <Rail label="Racks" arrowTop="5.5rem" className="flex gap-9 pb-2">
                {otherRacks.slice(0, 12).map((l) => (
                  <li
                    key={l.id}
                    className="w-[44vw] shrink-0 snap-start sm:w-[200px]"
                  >
                    <ListCard list={l} covers={coversOf(l)} />
                  </li>
                ))}
              </Rail>
            )}
          </Section>
          </Closing>

          <CataloguePick
            key={`cincuenta-${retry}`}
            query={`year=${fifty}`}
            title={`Vinilos de ${fifty}`}
            note={`Cumplen 50 años en ${fifty + 50}. Los más buscados de aquel año.`}
            {...saving}
          />

          {/* Si su lectura cayó, fuera entera, sin título. Mientras carga, su
              esqueleto; si se queda vacía de verdad, Hold la cierra sin
              empujar nada. */}
          <Closing open={!listsFailed && !peopleFailed}>
          <Hold
            empty={listsDone && people.length === 0}
            fallback={
              <EmptySlot
                title={visitor ? "Gente con la que empezar" : "Gente que colecciona como tú"}
                note={
                  visitor
                    ? "Todavía no hay colecciones que enseñar."
                    : "Todavía no hay nadie con una colección parecida a la tuya."
                }
              />
            }
          >
          <Section
            /* Sin sesión no hay un «tú» con el que comparar: la estantería
               de la que saldría el parecido es la de ejemplo. */
            title={visitor ? "Gente con la que empezar" : "Gente que colecciona como tú"}
            note={
              visitor
                ? "Colecciones que mirar antes de montar la tuya."
                : "Puede que os solapéis más de lo que crees."
            }
          >
            {/* The same rail as the crates above, for the same reason: this is
                something to skim past, not a directory to work through. And
                the cards are shelves rather than faces — see PersonCard. */}
            {people.length === 0 ? (
              <SkeletonPersonRail />
            ) : (
              <Rail label="Gente" className="flex gap-4 pb-2 sm:gap-5">
                {people.slice(0, 12).map((p) => (
                  <li
                    key={p.id}
                    className="w-[46vw] shrink-0 snap-start sm:w-[196px] lg:w-[212px]"
                  >
                    <PersonCard profile={p} />
                  </li>
                ))}
              </Rail>
            )}
          </Section>
          </Hold>
          </Closing>

          {/**
           * Las dos listas del catálogo, debajo del club y no encima.
           *
           * Explorar es primero la gente que hay aquí: lo que acaban de colocar,
           * lo que tienen y tú no, sus cajones y quiénes son. Una lista de lo
           * más deseado del mundo es correcta y no es de nadie — si abriera la
           * pantalla, la aplicación diría que va de discos cuando va de
           * colecciones. Al final, en cambio, responde a «¿y qué más hay?»,
           * que en una semana tranquila es justo por lo que alguien ha
           * llegado hasta aquí abajo.
           */}
          <CataloguePick
            key={`raros-${retry}`}
            query="rare=1"
            title="Casi imposibles de encontrar"
            note="Los tienen 500 personas o menos en todo el mundo, y los buscan miles."
            caption={(r) => `Lo tienen ${es(r.have)}\nLo buscan ${es(r.want)}`}
            {...saving}
          />

          <MostWanted
            // se vuelve a pedir si vuelve la conexión
            key={retry}
            onRows={setWantedRows}
            // sin sesión el género saldría de la estantería de ejemplo, y en el
            // servidor no hay estantería: se sabe al montar
            yours={mounted && !visitor && topGenre && isCatalogueGenre(topGenre) ? topGenre : null}
            {...saving}
          />

          {/* llegó tarde: al final, donde no empuja nada de lo que se ve */}
          {pulseAt === "end" && pulseSection}
          </>
          )}

      {/* The same sheet as everywhere else: listen, read, put it in a list.
          Editing rows are hidden — a search result is not a place you can
          take something out of. */}
      <RecordSheet
        {...record}
        steps={justSaved ? undefined : stepsIn(among, openRecord?.id, setOpenRecord)}
        onClose={() => {
          setOpenRecord(null);
          setJustSaved(false);
        }}
        pickOnOpen={justSaved}
        playing={playing && nowPlaying?.id === openRecord?.id}
        onTogglePlay={(v) => (nowPlaying?.id === v.id ? audio.toggleCurrent() : audio.play(v))}
      />
    </Page>
  );
}

/**
 * Una sección que se ha quedado vacía estando a la vista.
 *
 * Hold le guarda el alto para no mover nada, y ese alto en negro parecía una
 * pantalla a medio cargar. Aquí lo ocupa la superficie de siempre (la de
 * `Card` y `EmptyState`, sin contorno) con la frase que dice por qué no hay
 * nada y, si la hay, una salida; lo tenue lo pone la frase, no la caja.
 *
 * No es `EmptyState`: ese trae su propio título, que repetiría el de la
 * sección, y una acción obligatoria que el hueco de la gente no tiene.
 */
/**
 * Una sección cuya lectura ha fallado se cierra entera, en 200 ms de alto (y
 * sin transición si se ha pedido menos movimiento): desaparecer de golpe
 * hacía saltar todo lo de debajo en un solo fotograma. Lleva el margen de la
 * sección, para que también se cierre.
 */
function Closing({
  open,
  first = false,
  children,
}: {
  open: boolean;
  /** va pegada al buscador, que ya trae su aire */
  first?: boolean;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="abierta"
          className={first ? "mt-6 md:mt-0" : "mt-12 [overflow-y:clip]"}
          exit={{ overflowY: "clip", height: 0, marginTop: 0, opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0, 0, 1] }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function EmptySlot({
  title,
  note,
  action,
}: {
  title: string;
  note: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <Section title={title} fill>
      {/* A partir de 1024 la losa es muy ancha: la frase va a la izquierda,
          en la línea de los títulos, no flotando en el centro de 1400 px. */}
      <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg bg-fill-subtle px-6 py-8 text-center lg:items-start lg:text-left">
        <p className="max-w-[32ch] text-sub text-content-muted">{note}</p>
        {action && (
          <button
            onClick={action.onClick}
            className="pressable hit text-sub font-medium text-content-secondary transition-colors hover:text-paper"
          >
            {action.label}
          </button>
        )}
      </div>
    </Section>
  );
}
