"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Recommendations from "./Recommendations";
import SafetyMenu from "@/components/safety/SafetyMenu";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { useSaves } from "@/hooks/useListFlags";
import { useSocial } from "@/hooks/useSocial";
import { isWished } from "@/lib/collections";
import { catalogueIdOf } from "@/lib/recommend-text";
import type { Recommendation } from "@/lib/data/types";

/** lo que dura «Deshacer» en pantalla */
const UNDO_MS = 8000;

/** Las recomendaciones de Actividad, con lo que hace cada botón. */
export default function ReceivedRecommendations() {
  const { repo, features } = useSocial();
  const toast = useToast();
  const router = useRouter();
  const saves = useSaves();
  const { lib, collections, save, wish } = useCatalogueSave();
  const [items, setItems] = useState<Recommendation[]>([]);
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<string | null>(null);
  /** descartadas que aún se pueden recuperar */
  const leaving = useRef(new Map<string, () => void>());
  const available = features?.recommendations ?? false;

  useEffect(() => {
    if (!available) return;
    let alive = true;
    repo
      .recommendations()
      .then((all) => {
        if (!alive) return;
        setItems(all);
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
  }, [repo, available]);

  // al irse de la pantalla, lo descartado se descarta ya
  useEffect(() => {
    const pending = leaving.current;
    return () => pending.forEach((now) => now());
  }, []);

  const hide = (id: string) => setItems((prev) => prev.filter((x) => x.id !== id));

  /** contestada: fuera de la lista, y si no se ha podido, vuelve la próxima vez */
  const settle = (r: Recommendation) => {
    hide(r.id);
    repo.dismissRecommendation(r.id).catch(() => {});
  };

  const dismiss = (r: Recommendation) => {
    const at = items.findIndex((x) => x.id === r.id);
    const back = () =>
      setItems((prev) => (prev.some((x) => x.id === r.id) ? prev : [...prev.slice(0, at), r, ...prev.slice(at)]));
    hide(r.id);
    const now = () => {
      clearTimeout(timer);
      leaving.current.delete(r.id);
      repo.dismissRecommendation(r.id).catch(() => {
        back();
        toast.show("No se ha podido quitar. Inténtalo otra vez.", { tone: "error" });
      });
    };
    const timer = setTimeout(now, UNDO_MS);
    leaving.current.set(r.id, now);
    toast.undo("Recomendación descartada", () => {
      if (!leaving.current.has(r.id)) return;
      clearTimeout(timer);
      leaving.current.delete(r.id);
      back();
    });
  };

  const keep = async (r: Recommendation, how: "wish" | "own") => {
    if (!r.release) return;
    const id = catalogueIdOf(r.release.slug);
    // uno metido a mano no está en el catálogo: se guarda desde su página
    if (!id) return router.push(`/disco/${r.release.slug}`);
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

  if (!available) return null;
  return (
    <Recommendations
      items={items}
      coversOf={(id) => covers[id] ?? []}
      owns={(slug) => lib.releases.some((v) => v.id === slug) && !isWished(collections, slug)}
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
