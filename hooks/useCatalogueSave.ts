"use client";

import { useMemo, useState } from "react";
import type { CatalogueItem } from "@/components/CatalogueSheet";
import { useLibrary } from "@/hooks/useLibrary";
import { useEntryGate } from "@/hooks/useSession";
import { useToast } from "@/components/ui/Toast";
import { coverFor } from "@/lib/cover";
import { findCollection, findWishlist, resolveCollections } from "@/lib/collections";
import type { Vinyl } from "@/lib/types";

/**
 * Guardar un disco del catálogo en lo tuyo, o apuntarlo en deseos.
 *
 * Lo usaban igual la pantalla de un artista y ahora la de un disco: traer la
 * edición del catálogo al nuestro, meterla en Mi Colección (o en deseos) y
 * decirlo con un aviso con su portada. Escrito una vez para que las dos
 * pantallas guarden igual y fallen igual.
 *
 * Sin cuenta, `gate()` lleva a entrar antes de tocar nada.
 */
export function useCatalogueSave() {
  const lib = useLibrary();
  const toast = useToast();
  const gate = useEntryGate();
  const [saving, setSaving] = useState<number | null>(null);
  const [saved, setSaved] = useState<Record<number, true>>({});

  const { lists, releases, idsOf } = lib;
  const collections = useMemo(
    () =>
      resolveCollections(
        lists.map((l) => ({ id: l.id, name: l.title, vinylIds: idsOf(l.id), kind: l.kind })),
        releases.map((r) => r.id),
      ),
    [lists, releases, idsOf],
  );
  const mine = findCollection(collections);

  /** la edición entera, desde el catálogo, lista para guardarse */
  const fetchRelease = async (item: CatalogueItem): Promise<Vinyl> => {
    const res = await fetch("/api/discogs/release", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ releaseId: item.id, album: item.album }),
    });
    const payload = await res.json();
    if (!payload.vinyl) throw new Error(payload.message ?? "no vinyl");
    return payload.vinyl as Vinyl;
  };

  const save = async (item: CatalogueItem): Promise<Vinyl | null> => {
    // sin cuenta no hay «lo tuyo» donde meterlo: a entrar, sin importar nada
    if (gate() || !mine) return null;
    let kept: Vinyl | null = null;
    setSaving(item.id);
    try {
      const vinyl = await fetchRelease(item);
      // si no se guardó, useLibrary ya lo ha dicho (con «Reintentar»)
      if (!(await lib.saveToList(vinyl, mine.id))) return null;
      setSaved((s) => ({ ...s, [item.id]: true }));
      kept = vinyl;
      toast.show(`${vinyl.title} → ${mine.name}`, { media: { src: coverFor(vinyl) } });
    } catch (e) {
      const why = e instanceof Error && e.message !== "no vinyl" ? e.message : null;
      toast.show(why ?? "No se pudo añadir ese disco.", { tone: "error" });
    } finally {
      setSaving(null);
    }
    return kept;
  };

  /** `true` si quedó apuntado */
  const wish = async (item: CatalogueItem): Promise<boolean> => {
    if (gate()) return false;
    const list = findWishlist(collections);
    if (!list) return false;
    try {
      const vinyl = await fetchRelease(item);
      if (!(await lib.saveToList(vinyl, list.id))) return false;
      toast.show(`${vinyl.title} → ${list.name}`, { media: { src: coverFor(vinyl) } });
      return true;
    } catch {
      toast.show("No se pudo apuntar ese disco.", { tone: "error" });
      return false;
    }
  };

  const coverOf = (id: string) => {
    const v = releases.find((x) => x.id === id);
    return v ? coverFor(v) : null;
  };

  return { lib, collections, mine, save, wish, saving, saved, coverOf };
}
