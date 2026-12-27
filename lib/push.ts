import { canPush, pushPermission, pushSubscription, subscribePush } from "@/lib/platform";

/**
 * Los avisos en este aparato: apuntarlo, borrarlo y que siga apuntado.
 *
 * `ON` recuerda que aquí se activaron. Los teléfonos cambian la dirección por
 * su cuenta, y sin esto no se sabría si falta porque se perdió o porque se
 * apagaron.
 */
const ON = "rackr.avisos.v1";

const remember = (on: boolean) => {
  try {
    if (on) localStorage.setItem(ON, "1");
    else localStorage.removeItem(ON);
  } catch {
    /* en privado no se recuerda */
  }
};
const remembered = () => {
  try {
    return localStorage.getItem(ON) === "1";
  } catch {
    return false;
  }
};

/** la firma con la que se apunta este aparato; null, aquí no se puede */
export async function pushKey(): Promise<string | null> {
  const res = await fetch("/api/avisos");
  if (!res.ok) return null;
  return ((await res.json()) as { key: string | null }).key;
}

const send = (method: "POST" | "DELETE", body: unknown) =>
  fetch("/api/avisos", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  });

export const isPushOn = async () =>
  pushPermission() === "granted" && remembered() && Boolean(await pushSubscription());

export async function turnOnPush(key: string): Promise<void> {
  const sub = await subscribePush(key);
  const res = await send("POST", sub);
  if (!res.ok) {
    await sub.unsubscribe();
    throw new Error("no se ha guardado");
  }
  remember(true);
}

export async function turnOffPush(): Promise<void> {
  remember(false);
  try {
    const sub = await pushSubscription();
    if (!sub) return;
    // soltarlo aquí ya basta para que no llegue nada; borrarlo allí es limpieza
    await sub.unsubscribe();
    await send("DELETE", { endpoint: sub.endpoint });
  } catch {
    /* si no se borra allí, se borra solo al primer envío */
  }
}

/** al abrir la app: si estaban activados, que lo sigan estando */
export async function keepPush(): Promise<void> {
  if (!canPush() || !remembered() || pushPermission() !== "granted") return;
  try {
    const key = await pushKey();
    if (key) await send("POST", await subscribePush(key));
  } catch {
    /* se vuelve a intentar la próxima vez */
  }
}
