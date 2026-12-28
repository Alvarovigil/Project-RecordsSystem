"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { leaveLayers } from "@/hooks/useBackToClose";
import { useHydrated } from "@/hooks/useHydrated";
import { useLibrary } from "@/hooks/useLibrary";
import { useRecordActions } from "@/hooks/useRecordActions";
import { useRepository } from "@/hooks/useRepository";
import { useIsVisitor } from "@/hooks/useSession";
import { findWishlist, isWished } from "@/lib/collections";
import { artistText } from "@/lib/record-text";
import type { Vinyl } from "@/lib/types";
import { type SharedRecord, type SharedWishes, wishPath } from "@/lib/wish-link";
import { dropWant, keepWant, takeWant } from "@/lib/wish-want";
import { sleeveOf } from "./sleeve";

/** a crear la cuenta, y de vuelta a esta misma lista */
export const joinHref = (code: string) => `/entrar?next=${encodeURIComponent(wishPath(code))}`;

/** el de la lista, con la forma que entienden la estantería, la ficha y el reproductor */
const asVinyl = (r: SharedRecord, i: number): Vinyl => ({
  id: r.slug ?? `deseo-${i}`,
  title: r.title,
  artist: r.slug ? r.artist : artistText(r.artist),
  cover: sleeveOf(r),
  palette: ["#888", "#666", "#444", "#222", "#000"],
  year: r.year ?? 0,
  genre: r.genre ?? "",
  label: r.label ?? "",
  country: r.country ?? "",
  discogsId: r.discogsId,
  previewUrl: r.previewUrl,
  tracklist: [],
});

/**
 * Lo que cada uno puede hacer con la lista de otra persona.
 *
 * Sin cuenta: mirar, escuchar y entrar. Con ella, lo mismo que con el rack de
 * cualquiera (useRecordActions). Quien la comparte la ve como la verán los
 * demás, sin guardarse lo que ya es suyo.
 */
export function useWishDeeds(code: string, wishes: SharedWishes, member: boolean) {
  const router = useRouter();
  const repo = useRepository();
  const lib = useLibrary();
  const visitor = useIsVisitor();
  // tu biblioteca sale de este dispositivo; el servidor pinta sin ella
  const hydrated = useHydrated();
  /** sin sesión, o con una que ya ha caducado */
  const guest = !member || visitor;
  const { mine } = wishes;

  const vinyls = useMemo(() => wishes.records.map(asVinyl), [wishes.records]);
  const [openId, setOpenId] = useState<string | null>(null);
  /** los que ya han traído sus canciones */
  const [full, setFull] = useState<Record<string, Vinyl>>({});
  const at = vinyls.findIndex((v) => v.id === openId);
  const known = at < 0 ? null : wishes.records[at];
  const plain = at < 0 ? null : vinyls[at];
  const whole = plain ? full[plain.id] : undefined;
  const open = useMemo(
    // la portada, la de la lista: es la que eligió quien la comparte
    () => plain && (whole ? { ...plain, tracklist: whole.tracklist, previewUrl: plain.previewUrl ?? whole.previewUrl } : plain),
    [plain, whole],
  );

  const slug = known?.slug;
  const asked = Boolean(slug && full[slug]);
  useEffect(() => {
    if (!slug || asked) return;
    let alive = true;
    repo
      .recordBySlug(slug)
      .then((v) => alive && v && setFull((f) => ({ ...f, [slug]: v })))
      // sin canciones se mira igual
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, slug, asked]);

  const record = useRecordActions(lib, open);
  const { collections } = record;
  const wishlist = findWishlist(collections)?.id;

  const placeOf = (v: Vinyl): "owned" | "wished" | null => {
    if (guest || mine || !hydrated) return null;
    if (isWished(collections, v.id)) return "wished";
    return collections.some((c) => !c.sharedBy && c.vinylIds.includes(v.id)) ? "owned" : null;
  };

  /** «Yo también lo quiero»: a tus deseos o, sin cuenta, a crearla y volver aquí */
  const want = (v: Vinyl) => {
    if (guest) {
      keepWant(code, v.id);
      // sin el disco abierto por medio: «atrás» vuelve a la lista
      leaveLayers(() => router.push(joinHref(code)));
    } else if (wishlist) void record.onAddTo(wishlist, v);
  };

  /* De vuelta con la cuenta puesta: el que se quería pasa a sus deseos, con el
     aviso y el «Deshacer» de siempre. Si ya lo tiene o ya lo quería, no se toca. */
  const settle = (id: string) => {
    const v = vinyls.find((x) => x.id === id);
    if (v && !placeOf(v)) want(v);
  };
  const ready = !guest && !mine && hydrated && lib.ready && Boolean(wishlist);
  useEffect(() => {
    if (!ready) return;
    const id = takeWant(code);
    if (!id) return;
    void lib.readLibrary().then((now) => {
      if (now && !Object.values(now.items).some((ids) => ids.includes(id))) settle(id);
    });
    // una vez, al llegar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, code]);

  return {
    code,
    lib,
    guest,
    mine,
    vinyls,
    open,
    /** lo que se sabe de él por el enlace */
    known,
    setOpen: (v: Vinyl | null) => setOpenId(v?.id ?? null),
    /** se puede escuchar, abrir y guardar: el enlace dice qué disco es */
    real: (v: Vinyl) => Boolean(wishes.records[vinyls.indexOf(v)]?.slug),
    record,
    placeOf,
    want,
    /** la puerta de «Crea la tuya»: a crear la cuenta, sin apuntar ningún disco */
    join: { href: joinHref(code), onClick: () => dropWant() },
  };
}

export type WishDeeds = ReturnType<typeof useWishDeeds>;
