"use client";

import { stepsIn } from "@/lib/steps";
import { genreLabel } from "@/lib/doors";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Page } from "@/components/app/AppShell";
import EmptyState from "@/components/ui/EmptyState";
import { useImagesReady } from "@/hooks/useImagesReady";
import FadeImage from "@/components/ui/FadeImage";
import RetryImg from "@/components/ui/RetryImg";
import Skeleton, { Reveal, SkeletonLine, useDeadline } from "@/components/ui/Skeleton";
import CatalogueSheet, { type CatalogueItem } from "@/components/CatalogueSheet";
import RecordSheet from "@/components/mobile/RecordSheet";
import { useLibrary } from "@/hooks/useLibrary";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import { useToast } from "@/components/ui/Toast";
import { coverFor } from "@/lib/cover";
import { artistSlug, cleanArtist, findArtist } from "@/lib/artist";
import { ARTIST_ROWS, getArtist, type ArtistRelease } from "@/lib/artist-cache";
import { KIND_LABEL, KIND_ORDER } from "@/lib/artist-kind";
import type { ArtistFacts } from "@/lib/artist-facts";
import type { Vinyl } from "@/lib/types";
import { endsSentence, Fact, FACTS, many } from "./Facts";
import { FRAME, FRAME_TEXT, FRAME_TITLE } from "./frame";
import BackButton from "@/components/ui/BackButton";
import RecordGrid, { RecordTile, SkeletonRecordGrid } from "@/components/record/RecordGrid";
import { useTileSound } from "@/hooks/useRecordTiles";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { publicUrl, share as shareNative } from "@/lib/platform";

/**
 * Everything of one artist: what you have, and what you are missing.
 *
 * The second half is the reason this page exists. A list of the four Rosalía
 * records you already own is a filter, and you could get that from the search
 * box; the interesting screen is the one that also shows the six you do not
 * have, because that is the question a collector actually asks about an
 * artist they like.
 *
 * Your own records come from the library, so they are on screen in the frame
 * this mounts. The rest is one narrow Discogs query — see the `artist`
 * parameter in the search route — and it arrives when it arrives, under a
 * skeleton, without holding up the half that was already known.
 */
export default function ArtistView({
  slug,
  knownName = null,
}: {
  slug: string;
  /** el nombre como se escribe; la dirección ha perdido las tildes */
  knownName?: string | null;
}) {
  const lib = useLibrary();
  const toast = useToast();
  const router = useRouter();
  // without an account the library is the sample shelf, which is nobody's:
  // nothing here may say "tuyo" or "te falta" about it
  const visitor = useIsVisitor();
  const gate = useEntryGate();

  const [portrait, setPortrait] = useState<{ image: string | null; name: string; facts: ArtistFacts | null } | null>(null);
  const [looking, setLooking] = useState<CatalogueItem | null>(null);
  const [open, setOpen] = useState<Vinyl | null>(null);
  /* recién guardado: la pantalla del disco llega con la hoja de racks puesta */
  const [justSaved, setJustSaved] = useState(false);

  const group = useMemo(() => findArtist(lib.releases, slug), [lib.releases, slug]);
  const name = group?.name ?? knownName ?? slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  // guardar y apuntar, igual que en la pantalla de un disco (hooks/useCatalogueSave)
  const sound = useTileSound();
  const { collections, mine, save, wish: wishItem, saving, saved, coverOf } = useCatalogueSave();

  /**
   * The artist, identified rather than matched.
   *
   * This used to ask the catalogue for the *name* and print everything that
   * came back — which is how a page for Rosalía filled up with a 1970s Spanish
   * singer's singles. Different people who share a word, and Discogs knows it:
   * every release names its artist by id.
   *
   * So when the shelf already holds one of their records, its id is what gets
   * sent, and the answer cannot be about somebody else. Only for an artist
   * whose records you do not have yet does it fall back to the name.
   */
  const anchor = group?.records.find((r) => r.discogsId)?.discogsId ?? null;

  /**
   * Una petición por artista, y no una por cada cambio de la biblioteca.
   *
   * Esto dependía de `group` y de `lib.releases` — dos objetos cuya identidad
   * cambia cada vez que la biblioteca se refresca, que al arrancar es dos
   * veces: primero la copia guardada y después el servidor. Cada cambio
   * volvía a poner la pantalla en carga y a pedir el artista otra vez, y eso
   * es exactamente lo que se veía: la página montándose, deshaciéndose y
   * volviéndose a montar.
   *
   * La petición depende solo de a quién se está mirando. Lo que hay que quitar
   * de la lista — lo que ya tienes — se calcula después, aquí abajo, que es
   * donde correspondía desde el principio.
   */
  const [catalogue, setCatalogue] = useState<ArtistRelease[] | null>(null);

  useEffect(() => {
    if (!name) return;
    let alive = true;
    setCatalogue(null);
    setPortrait(null);

    getArtist(name, anchor).then((d) => {
      if (!alive) return;
      if (d.artist) setPortrait({ image: d.artist.image ?? null, name: d.artist.name, facts: d.artist.facts ?? null });
      setCatalogue(d.releases);
    });
    return () => {
      alive = false;
    };
  }, [name, anchor]);

  /**
   * Lo que te falta, que son los álbumes y no las ediciones.
   *
   * Cruzar solo por id de edición no basta: tener el reprensado de 2019 de
   * Motomami tiene que esconder Motomami, y son dos ids distintos. Así que un
   * título que ya está en la estantería quita la fila, sea la prensada que
   * sea.
   */
  const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const more = useMemo(() => {
    if (catalogue === null) return null;
    if (visitor) return catalogue;
    const ownedIds = new Set(lib.releases.map((v) => v.discogsId));
    const ownedTitles = new Set((group?.records ?? []).map((v) => key(v.title)));
    return catalogue.filter((r) => !ownedIds.has(r.id) && !ownedTitles.has(key(r.title)));
  }, [catalogue, lib.releases, group, visitor]);

  /**
   * La discografía por tipos: álbumes, EP, sencillos, directos,
   * recopilatorios — una sección cada uno, con su cuenta.
   *
   * Un solo montón de sesenta portadas mezclaba el disco que define a un
   * artista con el sencillo promocional de su tercer corte. El tipo sale del
   * formato que da el catálogo (lib/artist-kind); lo que no dice nada va a
   * «Otros», y si no se ha podido clasificar ninguno queda una única sección
   * «Discografía», que es lo que había. Un tipo vacío no se enseña.
   */
  const shelves = useMemo(() => {
    if (!more || more.length === 0) return [];
    if (!more.some((r) => r.kind)) return [{ id: "all", label: "Discografía", items: more }];
    const out = KIND_ORDER.map((k) => ({
      id: k as string,
      label: KIND_LABEL[k],
      items: more.filter((r) => r.kind === k),
    }));
    out.push({ id: "other", label: "Otros", items: more.filter((r) => !r.kind) });
    return out.filter((g) => g.items.length > 0);
  }, [more]);

  /**
   * De dónde sale el color del fondo.
   *
   * Del retrato si lo hay, y si no de la portada de uno de sus discos: lo que
   * no puede pasar es que la cabecera se quede en negro plano mientras la
   * ficha de cualquiera de esos discos sí tiene fondo. Una funda vacía es el
   * último recurso, el mismo que usa el resto de la aplicación.
   */
  const heroImage =
    portrait?.image ??
    (group?.records[0] ? coverFor(group.records[0]) : null) ??
    "/sleeve-vacio.jpg";

  /** Compartir es la única acción que tiene sentido aquí, y es la del disco. */
  const share = async () => {
    const title = portrait?.name || name;
    // cancelar el diálogo del sistema no es un error: no se dice nada
    const result = await shareNative({ title, url: publicUrl(`/artista/${slug}`) });
    if (result === "copied") toast.show("Enlace copiado");
  };

  const wish = async (item: CatalogueItem) => {
    if (await wishItem(item)) setLooking(null);
  };

  const owned = useMemo(() => (visitor ? [] : group?.records ?? []), [visitor, group]);

  /**
   * El género, del disco que sea: primero de los tuyos, y si no, del catálogo.
   *
   * El que más se repite y no el primero que aparece — una ficha suelta mal
   * etiquetada no puede decidir de qué va un artista entero.
   */
  const genre = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of [...owned.map((v) => v.genre), ...(catalogue ?? []).map((r) => r.genre)]) {
      const clean = (g ?? "").split(",")[0]?.trim();
      if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
    return genreLabel([...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]);
  }, [owned, catalogue]);

  /** cuántos suyos se conocen en total: los tuyos más los que te faltan */
  const total = owned.length + (more?.length ?? 0);
  /** la discografía viene cortada: ni el total ni lo que falta se saben */
  const cut = (catalogue?.length ?? 0) >= ARTIST_ROWS;

  /**
   * Una sola puerta de carga para toda la pantalla.
   *
   * Esta página se montaba a trozos delante de quien la abría: primero el
   * nombre sacado del slug, luego la foto — que cambia de sitio todo lo que
   * hay debajo —, luego un chip más, luego la rejilla. Cada pieza que entra
   * empuja a la anterior, y eso se lee como lentitud aunque el tiempo total
   * sea el mismo.
   *
   * Las dos cosas que faltan llegan en la misma petición, así que hay un solo
   * momento en el que la pantalla está completa: cuando esa petición contesta
   * y la foto está descodificada. Hasta entonces se enseña el hueco con su
   * forma exacta; después entra todo junto.
   *
   * Con un plazo, claro: si el catálogo no contesta en dos segundos y medio se
   * enseña lo que haya — el nombre y un fondo — porque una pantalla en blanco
   * esperando a estar perfecta es una pantalla rota.
   */
  const answered = more !== null;
  const heroDecoded = useImagesReady(answered ? [heroImage] : []);
  const impatient = useDeadline(4000);
  const ready = (answered && heroDecoded) || impatient;

  const who = portrait?.name || name;
  const titleOf = (r: ArtistRelease) => r.title.replace(new RegExp(`^${escapeRe(name)}\\s+-\\s+`, "i"), "");
  /** con su artista: la ficha lo enseña y lleva a él */
  const named = (r: ArtistRelease) => ({ ...r, title: `${who} - ${titleOf(r)}` });

  const facts = portrait?.facts ?? null;
  const about = facts?.styles.length ? facts.styles.join(" y ") : genre?.toLowerCase();
  /** un disco de la frase: se abre si está en la página, y si no se busca */
  const openTitle = (title: string) => () => {
    const have = owned.find((v) => key(v.title) === key(title));
    if (have) return setOpen(have);
    const row = (more ?? []).find((r) => key(titleOf(r)) === key(title));
    if (row) return setLooking(named(row));
    router.push(`/explorar?q=${encodeURIComponent(`${who} ${title}`)}`);
  };

  return (
    <Page width="full">
      {/* La misma caja que un perfil y un rack: su foto y su nombre en la celda
          de la izquierda, y al lado, en una frase, por dónde vas con sus discos.
          Las fotos del catálogo son pequeñas: aquí van a un tamaño que
          aguantan, y a sangre solo su color (globals.css, `person-ground`). */}
      <header className="relative mb-8">
        {ready && (
          <div aria-hidden className="person-ground left-1/2 w-screen -translate-x-1/2">
            <RetryImg src={heroImage} alt="" className="h-full w-full scale-125 object-cover blur-3xl" />
          </div>
        )}
        <div className={`${FRAME} relative sm:max-xl:pt-16`}>
          <BackButton className="absolute left-3 top-3 z-10 sm:left-4 sm:top-4" />
          <button
            onClick={share}
            aria-label={`Compartir a ${who}`}
            className="pressable hit absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-ink/38 text-paper backdrop-blur-xl transition-colors hover:bg-ink/60 sm:right-4 sm:top-4"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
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
            </svg>
          </button>

          <div className={FRAME_TEXT}>
            <div className="aspect-square w-[62%] max-w-[13rem] overflow-hidden rounded-[3px] sm:w-full">
              {ready ? (
                <FadeImage
                  src={heroImage}
                  alt={portrait?.image ? `Foto de ${who}` : ""}
                  eager
                  className="h-full w-full"
                  imgClassName="object-cover object-[50%_25%]"
                />
              ) : (
                <Skeleton className="h-full w-full" />
              )}
            </div>
            <h1 className={`${FRAME_TITLE} mt-4 max-w-full`}>{who}</h1>
          </div>

          <div className="min-w-0 text-center sm:col-span-3 sm:pr-10 sm:text-left">
            {!ready ? (
              <div aria-hidden className="space-y-3">
                <Skeleton className="mx-auto h-7 w-4/5 sm:mx-0 lg:h-9" />
                <Skeleton className="mx-auto h-7 w-3/5 sm:mx-0 lg:h-9" />
              </div>
            ) : (
              <>
                <p className={`${FACTS} lg:text-display`}>
                  {about && (
                    <>
                      <Fact>{about.charAt(0).toUpperCase() + about.slice(1)}</Fact>
                      {". "}
                    </>
                  )}
                  {facts?.mostHad && (
                    <>
                      {"Su disco más coleccionado es "}
                      <Fact wrap onClick={openTitle(facts.mostHad.title)}>
                        {facts.mostHad.title}
                      </Fact>
                      {facts.mostWanted && (
                        <>
                          {" y el más buscado, "}
                          <Fact wrap onClick={openTitle(facts.mostWanted.title)}>
                            {facts.mostWanted.title}
                          </Fact>
                        </>
                      )}
                      {endsSentence((facts.mostWanted ?? facts.mostHad).title) ? " " : ". "}
                    </>
                  )}
                  {owned.length > 0 ? (
                    <>
                      Tienes <Fact>{many(owned.length, "disco suyo", "discos suyos")}</Fact>
                      {!cut && total > owned.length && (
                        <>
                          {total - owned.length === 1 ? " y te falta " : " y te faltan "}
                          <Fact>{total - owned.length}</Fact>
                        </>
                      )}
                      .
                    </>
                  ) : (
                    total > 0 && (
                      <>
                        {cut && "Más de "}
                        <Fact>{many(total, "disco", "discos")}</Fact> en el catálogo
                        {visitor ? "." : ", y todavía no tienes ninguno."}
                      </>
                    )
                  )}
                </p>
                {facts && facts.members.length > 1 && <People label="Formación" list={facts.members} />}
                {facts && facts.groups.length > 0 && <People label="También en" list={facts.groups} />}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Las rejillas entran con la cabecera y no antes: la de tu colección es
          local y estaría lista al instante, pero enseñarla mientras arriba
          todavía hay un hueco gris es exactamente la sensación de página que se
          va montando sola. */}
      <Reveal ready={ready} skeleton={<SkeletonShelves />}>
        {owned.length > 0 && (
          /**
           * Lo tuyo primero, y con la misma forma que el resto.
           * Debajo, lo que te falta, partido por tipos.
           */
          <Shelf title="En tu colección" count={owned.length}>
            {owned.map((v, i) => (
              <RecordTile
                key={v.id}
                vinyl={v}
                title={v.title}
                subtitle={v.year ? String(v.year) : ""}
                label={v.title}
                eager={i < 5}
                onOpen={() => setOpen(v)}
                {...sound.of(v)}
                corner={{ kind: "owned" }}
              />
            ))}
          </Shelf>
        )}

        {more === null ? (
          <SkeletonShelves />
        ) : shelves.length === 0 ? (
          <section className="border-t border-line pb-16 pt-8">
            <EmptyState
              compact
              title="No hemos encontrado más"
              body="O lo tienes todo suyo, o el catálogo no ha querido contestar esta vez."
              action={{ label: "Buscar a mano", href: "/explorar?buscar=1" }}
            />
          </section>
        ) : (
          <div className={owned.length > 0 ? "border-t border-line pt-8" : ""}>
            {owned.length > 0 && (
              <p className="-mt-1 mb-6 text-sub text-content-muted">
                Lo que te falta, del catálogo y sin lo que ya tienes.
              </p>
            )}
            {shelves.map((g) => (
              <Shelf key={g.id} title={g.label} count={g.items.length}>
                {g.items.map((r) => {
                  const title = titleOf(r);
                  return (
                    <RecordTile
                      key={r.id}
                      src={sleeveOf(r)}
                      title={title}
                      subtitle={[r.year, r.country].filter(Boolean).join(" · ")}
                      label={title}
                      onOpen={() => setLooking(named(r))}
                      {...sound.ofItem(r, who, title)}
                      corner={
                        saved[r.id]
                          ? { kind: "owned" }
                          : {
                              kind: "save",
                              label: `Guardar ${title} en ${mine?.name ?? "Mi Colección"}`,
                              busy: saving === r.id,
                              onClick: () => void save(r),
                            }
                      }
                    />
                  );
                })}
              </Shelf>
            ))}
          </div>
        )}
        <div className="pb-6" />
      </Reveal>

      <CatalogueSheet
        item={looking}
        steps={stepsIn(
          shelves.find((g) => g.items.some((r) => r.id === looking?.id))?.items,
          looking?.id,
          (r) => setLooking(named(r)),
        )}
        onClose={() => setLooking(null)}
        targetName={mine?.name ?? "Mi Colección"}
        saved={Boolean(looking && saved[looking.id])}
        busy={saving === looking?.id}
        onSave={() => (looking ? save(looking) : null)}
        onSaved={(v) => {
          setLooking(null);
          setJustSaved(true);
          setOpen(v);
        }}
        onWish={() => looking && void wish(looking)}
        collections={collections}
        coverOf={(id) => {
          const v = lib.releases.find((x) => x.id === id);
          return v ? coverFor(v) : null;
        }}
        onAddToList={(listId, v) => void lib.saveToList(v, listId)}
        onRemoveFromList={(listId, v) => void lib.removeFromList(listId, v.id)}
      />

      <RecordSheet
        vinyl={open}
        steps={justSaved ? undefined : stepsIn(owned, open?.id, setOpen)}
        onClose={() => {
          setOpen(null);
          setJustSaved(false);
        }}
        pickOnOpen={justSaved}
        collections={collections}
        activeListId={mine?.id ?? ""}
        playing={false}
        onTogglePlay={() => {}}
        onAddTo={(listId, v) => lib.saveToList(v, listId)}
        onRemoveFromActive={(v) => void lib.removeFromList(mine?.id ?? "", v.id)}
        onRemoveFromList={(listId, v) => void lib.removeFromList(listId, v.id)}
        coverOf={(id) => {
          const v = lib.releases.find((x) => x.id === id);
          return v ? coverFor(v) : null;
        }}
        onDelete={(v) => void lib.deleteRelease(v.id)}
      />
    </Page>
  );
}

/** Con quién toca. Cada nombre lleva a su página, si es seguro cuál es. */
function People({ label, list }: { label: string; list: ArtistFacts["members"] }) {
  return (
    <p className="mt-4 max-w-[70ch] text-pretty text-sub leading-relaxed text-content-muted sm:mt-5">
      {label}:{" "}
      {list.map((m, i) => (
        <span key={m.name}>
          {i > 0 && ", "}
          {m.page ? (
            <Link
              href={`/artista/${artistSlug(m.name)}`}
              className="text-content-secondary transition-colors hover:text-paper"
            >
              {m.name}
            </Link>
          ) : (
            <span className="text-content-secondary">{m.name}</span>
          )}
        </span>
      ))}
    </p>
  );
}

/**
 * Una sección de la página: su título con la cuenta, y la cuadrícula debajo.
 *
 * Todos miden igual — tu colección y cada tipo de la discografía —, así que el
 * ritmo de la página lo fija este componente y no cada sección a mano.
 */
function Shelf({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="pb-10">
      <h2 className="text-heading font-medium leading-tight text-paper">
        {title}{" "}
        <span className="text-content-muted" style={{ fontVariantNumeric: "tabular-nums" }}>
          ({count})
        </span>
      </h2>
      <RecordGrid className="mt-4">{children}</RecordGrid>
    </section>
  );
}

/**
 * La portada de una fila del catálogo, o la funda vacía.
 *
 * El catálogo a veces no tiene imagen — una cadena vacía, o su `spacer.gif`
 * de un píxel —, y eso no puede llegar a la pantalla como un cuadro roto ni
 * como un esqueleto latiendo para siempre: va la misma funda vacía que usa el
 * resto de la aplicación.
 */
function sleeveOf(r: CatalogueItem) {
  const url = r.cover_image || r.thumb;
  return url && !/spacer\.gif/i.test(url) ? url : "/sleeve-vacio.jpg";
}

/** el hueco de una sección, con su título, a la medida de las de verdad */
function SkeletonShelves() {
  return (
    <section aria-hidden className="pb-10">
      <SkeletonLine className="text-heading" w="8rem" />
      <div className="mt-4">
        <SkeletonRecordGrid n={14} />
      </div>
    </section>
  );
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export { artistSlug, cleanArtist };
