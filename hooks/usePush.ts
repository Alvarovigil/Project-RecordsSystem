"use client";

import { useCallback, useEffect, useState } from "react";
import { useInstall } from "@/hooks/useInstall";
import { useToast } from "@/components/ui/Toast";
import { askPushPermission, canPush, pushPermission } from "@/lib/platform";
import { isPushOn, pushKey, turnOffPush, turnOnPush } from "@/lib/push";

type PushState =
  /** aquí no se puede, o aún no se sabe */
  | "unavailable"
  /** un móvil que los tendrá cuando instale la app */
  | "install"
  | "blocked"
  | "off"
  | "on";

/** Los avisos de este aparato, y cómo encenderlos y apagarlos. */
export function usePush() {
  const { ready, standalone, platform } = useInstall();
  const toast = useToast();
  const [key, setKey] = useState<string | null>(null);
  const [state, setState] = useState<PushState>("unavailable");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    void (async () => {
      const k = await pushKey().catch(() => null);
      if (!k) return;
      const next: PushState = !canPush()
        ? platform === "ios" && !standalone
          ? "install"
          : "unavailable"
        : pushPermission() === "denied"
          ? "blocked"
          : (await isPushOn().catch(() => false))
            ? "on"
            : "off";
      if (!alive) return;
      setKey(k);
      setState(next);
    })();
    return () => {
      alive = false;
    };
  }, [ready, standalone, platform]);

  const turnOn = useCallback(async () => {
    if (!key) return;
    // lo primero y sin esperas delante: el iPhone solo pregunta dentro del toque
    const asked = askPushPermission();
    setBusy(true);
    try {
      const answer = await asked;
      if (answer !== "granted") {
        if (answer === "denied") setState("blocked");
        return;
      }
      await turnOnPush(key);
      setState("on");
      toast.show("Notificaciones activadas");
    } catch {
      toast.show("No se han podido activar las notificaciones. Inténtalo otra vez.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }, [key, toast]);

  const turnOff = useCallback(async () => {
    setBusy(true);
    await turnOffPush();
    setState("off");
    setBusy(false);
  }, []);

  return { state, busy, turnOn, turnOff };
}
