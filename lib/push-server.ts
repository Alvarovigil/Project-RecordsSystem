import type { SupabaseClient } from "@supabase/supabase-js";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { SITE_URL } from "@/lib/site";

/** Mandar avisos al móvil. Solo servidor. Las tablas son de 0034. */

export type Device = { endpoint: string; p256dh: string; auth: string };
/** `unread`: el número del icono; 0 lo deja como está */
export type PushMessage = { title: string; body: string; tag: string; url: string; unread: number };

/**
 * Los servicios de avisos de los navegadores. La dirección la manda el
 * navegador de quien se apunta, y a ella escribe luego el servidor: sin esta
 * lista, cualquiera podría hacerle llamar a donde quisiera.
 */
const SERVICES = [
  /^fcm\.googleapis\.com$/,
  /\.push\.apple\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

const KEY = /^[\w-]{16,200}={0,2}$/;

/** lo que manda el navegador al activarlos, o null si no es de fiar */
export function readDevice(input: unknown): Device | null {
  const sub = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const { endpoint, keys } = sub ?? {};
  if (typeof endpoint !== "string" || endpoint.length > 2000) return null;
  if (typeof keys?.p256dh !== "string" || typeof keys.auth !== "string") return null;
  if (!KEY.test(keys.p256dh) || !KEY.test(keys.auth)) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || !SERVICES.some((s) => s.test(url.hostname))) return null;
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

type Keys = { publicKey: string; privateKey: string };

async function savedKeys(admin: SupabaseClient): Promise<Keys | null> {
  const { data, error } = await admin.from("push_keys").select("public_key, private_key").maybeSingle();
  if (error) throw new Error(error.message);
  return data && { publicKey: data.public_key, privateKey: data.private_key };
}

/** la firma de Rackr; la primera vez la crea. Falla si 0034 no está puesta. */
export async function pushKeys(admin: SupabaseClient): Promise<Keys> {
  const saved = await savedKeys(admin);
  if (saved) return saved;
  const fresh = generateVAPIDKeys();
  // dos a la vez: se queda la primera y las dos leen esa
  await admin
    .from("push_keys")
    .upsert({ public_key: fresh.publicKey, private_key: fresh.privateKey }, { onConflict: "only_one", ignoreDuplicates: true });
  const kept = await savedKeys(admin);
  if (!kept) throw new Error("no se ha guardado la firma");
  return kept;
}

/** el mismo aviso a varios aparatos, y olvida los que ya no lo quieren */
export async function sendAll(admin: SupabaseClient, devices: Device[], message: PushMessage): Promise<void> {
  if (!devices.length) return;
  const keys = await pushKeys(admin);
  const gone: string[] = [];
  await Promise.all(
    devices.map(async (d) => {
      if ((await sendTo(d, message, keys)) === "gone") gone.push(d.endpoint);
    }),
  );
  if (gone.length) await admin.from("push_subscriptions").delete().in("endpoint", gone);
}

/** quien lo manda de verdad; aparte para poder probarlo sin salir a la red */
export const wire = { send: sendNotification };

/** «gone»: ese aparato ya no los quiere, y hay que olvidarlo */
export async function sendTo(device: Device, message: PushMessage, keys: Keys, again = true): Promise<"ok" | "gone" | "failed"> {
  try {
    await wire.send(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(message),
      { vapidDetails: { subject: SITE_URL, ...keys }, TTL: 86_400, timeout: 8000 },
    );
    return "ok";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    // a un aparato recién apuntado a veces no le llega el primero
    if (again) {
      await new Promise((r) => setTimeout(r, 1500));
      return sendTo(device, message, keys, false);
    }
    console.error(`[avisos] no ha salido: ${status ?? (e as Error).message}`);
    return "failed";
  }
}
