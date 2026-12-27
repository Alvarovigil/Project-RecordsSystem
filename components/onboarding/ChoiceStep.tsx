"use client";

import { useEffect, useState } from "react";
import SwitchRow from "@/components/ui/SwitchRow";
import { useToast } from "@/components/ui/Toast";
import { usePush } from "@/hooks/usePush";
import { useSocial } from "@/hooks/useSocial";
import type { List } from "@/lib/data/types";

const FAILED = "No se ha guardado. Inténtalo otra vez.";
const BOX = "overflow-hidden rounded-lg bg-fill-subtle";

/**
 * Quién ve qué y de qué se te avisa: lo que se deja sin mirar hasta que un día
 * sorprende. Cada interruptor viene puesto como está y se guarda al tocarlo.
 */
export default function ChoiceStep() {
  const { repo, features } = useSocial();
  const toast = useToast();
  const push = usePush();
  const [lists, setLists] = useState<List[] | null>(null);
  const [accepts, setAccepts] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    repo.listLists().then(
      (l) => alive && setLists(l),
      () => {},
    );
    if (features?.recommendations)
      repo.acceptsRecommendations().then(
        (v) => alive && setAccepts(v),
        () => {},
      );
    return () => {
      alive = false;
    };
  }, [repo, features]);

  const shelf = (kind: List["kind"]) => lists?.find((l) => l.kind === kind && !l.sharedBy);
  const isOpen = (kind: List["kind"]) => {
    const l = shelf(kind);
    return l ? l.visibility === "public" : null;
  };
  const flipShelf = async (kind: List["kind"]) => {
    const l = shelf(kind);
    if (!l || !lists) return;
    const visibility = l.visibility === "public" ? "private" : "public";
    const put = (v: List["visibility"]) =>
      setLists((all) => all && all.map((x) => (x.id === l.id ? { ...x, visibility: v } : x)));
    put(visibility);
    try {
      await repo.setListVisibility(l.id, visibility);
    } catch {
      put(l.visibility);
      toast.show(FAILED, { tone: "error" });
    }
  };
  const flipAccepts = async () => {
    if (accepts === null) return;
    setAccepts(!accepts);
    try {
      await repo.setAcceptsRecommendations(!accepts);
    } catch {
      setAccepts(accepts);
      toast.show(FAILED, { tone: "error" });
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-2.5 px-1 text-sub text-content-muted">Lo que ven los demás</h3>
        <ul className={BOX}>
          <SwitchRow
            label="Tu colección"
            note={isOpen("collection") === false ? "Ahora solo la ves tú" : "Sale en tu perfil"}
            on={isOpen("collection")}
            onFlip={() => void flipShelf("collection")}
          />
          <SwitchRow
            label="Tu lista de deseos"
            note={isOpen("wishlist") ? "Sale en tu perfil: da ideas para regalarte" : "Ahora solo la ves tú"}
            on={isOpen("wishlist")}
            onFlip={() => void flipShelf("wishlist")}
          />
        </ul>
      </section>

      {(features?.recommendations || push.state === "on" || push.state === "off") && (
        <section>
          <h3 className="mb-2.5 px-1 text-sub text-content-muted">Lo que te llega</h3>
          <ul className={BOX}>
            {features?.recommendations && (
              <SwitchRow
                label="Recomendaciones"
                note="Discos y racks, solo de la gente a la que sigues"
                on={accepts}
                onFlip={() => void flipAccepts()}
              />
            )}
            {(push.state === "on" || push.state === "off") && (
              <SwitchRow
                label="Notificaciones"
                note="Cuando te sigan, te inviten a un rack o guarden uno tuyo"
                on={push.state === "on"}
                busy={push.busy}
                onFlip={() => void (push.state === "on" ? push.turnOff() : push.turnOn())}
              />
            )}
          </ul>
        </section>
      )}
    </div>
  );
}
