"use client";

import { useEffect, useState } from "react";
import Recommendations from "./Recommendations";
import SafetyMenu from "@/components/safety/SafetyMenu";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { useSaves } from "@/hooks/useListFlags";
import { useSocial } from "@/hooks/useSocial";
import { useWarm } from "@/hooks/useWarm";
import { known, learn, NOTHING } from "@/lib/data/known";
import { useTileSound } from "@/hooks/useRecordTiles";
import { isWished } from "@/lib/collections";
import { catalogueIdOf } from "@/lib/recommend-text";
import type { Recommendation } from "@/lib/data/types";
import { go } from "@/lib/go";

/**
 * Descartadas que aún se pueden recuperar.
 *
 * Fuera del componente: «Deshacer» sigue en pantalla al cambiar de sección, y
 * al volver no tienen que reaparecer mientras tanto.
 */
const leaving = new Set<string>();
/** la lista que está en pantalla ahora, que puede no ser la que descartó */
const onScreen = new Set<(r: Recommendation, at: number) => void>();

/** Las recomendaciones de Actividad, con lo que hace cada botón. */
export default function ReceivedRecommendations({ round = 0 }: { /** al cambiar, se vuelven a pedir */ round?: number }) {
  const { repo, features } = useSocial();
  const toast = useToast();
  const saves = useSaves();
  const sound = useTileSound();
  const { lib, collections, save, wish } = useCatalogueSave();
  const available = features?.recommendations ?? false;
  const before = useWarm(() => known(repo, "/actividad"), NOTHING).recommended;
  const [items, setItems] = useState<Recommendation[]>(before?.items ?? []);
  const [covers, setCovers] = useState<Record<string, string[]>>(before?.covers ?? {});
  /* tal como se ven: las contestadas no reaparecen al volver */
  useEffect(() => {
    if (available) learn(repo, "/actividad", { recommended: { items, covers } });
    // se apunta cuando cambian ellas, con quien las ha leído
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, covers]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!available) return;
    let alive = true;
    repo
      .recommendations()
      .then((all) => {
        if (!alive) return;
        /* Un rack borrado o que ya no puedes ver llega sin nada: no se enseña.
           Ocupaba una tarjeta entera para decir que no hay nada, y parecía un
           fallo. Si vuelve a ser público, reaparece solo. */
        setItems(all.filter((r) => (r.release || r.list) && !leaving.has(r.id)));
        const racks = all.flatMap((r) => (r.list ? [r.list.id] : []));
        if (racks.length)
          repo
            .coversOfLists(racks)
            .then((c) => alive && setCovers(c))
            .catch(() => {});
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, available, round]);

  useEffect(() => {
    const restore = (r: Recommendation, at: number) =>
      setItems((prev) => (prev.some((x) => x.id === r.id) ? prev : [...prev.slice(0, at), r, ...prev.slice(at)]));
    onScreen.add(restore);
    return () => {
      onScreen.delete(restore);
    };
  }, []);

  const hide = (id: string) => setItems((prev) => prev.filter((x) => x.id !== id));

  /** contestada: fuera de la lista, y si no se ha podido, vuelve la próxima vez */
  const settle = (r: Recommendation) => {
    hide(r.id);
    repo.dismissRecommendation(r.id).catch(() => {});
  };

  const dismiss = (r: Recommendation) => {
    const at = items.findIndex((x) => x.id === r.id);
    const back = () => onScreen.forEach((restore) => restore(r, at));
    hide(r.id);
    leaving.add(r.id);
    toast.undo(
      "Recomendación descartada",
      () => {
        if (leaving.delete(r.id)) back();
      },
      {
        // se descarta de verdad cuando «Deshacer» ya no está
        onGone: () => {
          if (!leaving.delete(r.id)) return;
          repo.dismissRecommendation(r.id).catch(() => {
            back();
            toast.show("No se ha podido quitar. Inténtalo otra vez.", { tone: "error" });
          });
        },
      },
    );
  };

  const keep = async (r: Recommendation, how: "wish" | "own") => {
    if (!r.release) return;
    const id = catalogueIdOf(r.release.slug);
    // uno metido a mano no está en el catálogo: se guarda desde su página
    if (!id) return go(`/disco/${r.release.slug}`);
    const item = { id, title: `${r.release.artist} - ${r.release.title}`, cover_image: r.release.cover ?? undefined };
    setBusy(r.id);
    const ok = how === "wish" ? await wish(item) : Boolean(await save(item));
    setBusy(null);
    if (ok) settle(r);
  };

  const keepRack = async (r: Recommendation) => {
    if (!r.list) return;
    setBusy(r.id);
    try {
      await saves.toggle(r.list.id, true);
      toast.show("Guardado en tu colección", { media: { icon: ToastIcon.list } });
      settle(r);
    } catch {
      toast.show("No se ha podido guardar. Inténtalo otra vez.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  /** escucharlo sin salir de aquí: el tuyo con su fragmento, y si no, el del catálogo */
  const soundOf = (r: Recommendation) => {
    if (!r.release) return null;
    const mine = lib.own.find((v) => v.id === r.release!.slug);
    if (mine) return sound.of(mine);
    const id = catalogueIdOf(r.release.slug);
    if (!id) return null;
    const { artist, title, cover } = r.release;
    return sound.ofItem({ id, title: `${artist} - ${title}`, cover_image: cover ?? undefined }, artist, title);
  };

  if (!available) return null;
  return (
    <Recommendations
      items={items}
      coversOf={(id) => covers[id] ?? []}
      owns={(slug) => lib.owned.some((v) => v.id === slug)}
      soundOf={soundOf}
      busy={busy}
      onSave={(r) => void (r.list ? keepRack(r) : keep(r, "wish"))}
      onOwned={(r) => void keep(r, "own")}
      onDismiss={dismiss}
      menu={(r) => (
        <SafetyMenu
          target="recommendation"
          id={r.id}
          person={r.from}
          // bloquear también retira lo que te había mandado
          onBlocked={(now) => now && setItems((prev) => prev.filter((x) => x.from.id !== r.from.id))}
        />
      )}
    />
  );
}
