import type { SupabaseClient } from "@supabase/supabase-js";
import type { RecogniseReply } from "@/lib/recognise";
import { isClip, MAX_BYTES, readReply, untilTomorrow } from "@/lib/recognise-server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Qué canción suena. GET dice si está disponible para quien pregunta; POST
 * recibe unos segundos de sonido (`lib/recognise.ts`) y contesta.
 *
 * El fragmento se reenvía al servicio que reconoce y se olvida: ni se guarda
 * ni se apunta. Lo único que queda es cuántas van (0031), porque cada consulta
 * se paga. Si no se puede contar, no se pregunta.
 */
export const maxDuration = 30;
const PER_DAY = 30;
/** entre todos, en 31 días: por debajo de las mil que van incluidas */
const PER_MONTH = Number(process.env.AUDD_MONTHLY_MAX) || 900;

const say = (error: string, message: string, status: number) => Response.json({ error, message }, { status });
const FAILED = "No se ha podido escuchar bien. Inténtalo otra vez.";

type Allowance = "ok" | "day" | "month";
async function allowance(admin: SupabaseClient, who: string, spend: boolean): Promise<Allowance | null> {
  const { data, error } = await admin.rpc("recognition_allowance", {
    who,
    per_day: PER_DAY,
    per_month: PER_MONTH,
    spend,
  });
  return error ? null : (data as Allowance);
}

async function whoAsks() {
  const sb = await getSupabaseServerClient();
  const { data } = (await sb?.auth.getUser()) ?? { data: null };
  return data?.user?.id ?? null;
}

export async function GET() {
  const admin = getSupabaseAdminClient();
  let on = false;
  if (process.env.AUDD_API_TOKEN && admin) {
    const who = await whoAsks();
    on = who !== null && (await allowance(admin, who, false)) === "ok";
  }
  return Response.json({ on }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  const token = process.env.AUDD_API_TOKEN;
  const admin = getSupabaseAdminClient();
  if (!token || !admin) return say("sin-clave", "Reconocer canciones todavía no está disponible.", 503);
  const who = await whoAsks();
  if (!who) return say("sin-sesion", "Para esto necesitas una cuenta.", 401);

  if (Number(req.headers.get("content-length")) > MAX_BYTES + 2000) return say("audio", FAILED, 413);
  const file = await req.formData().then(
    (f) => f.get("file"),
    () => null,
  );
  const bytes = file instanceof File && file.size <= MAX_BYTES ? await file.arrayBuffer() : null;
  if (!bytes || !isClip(bytes)) return say("audio", FAILED, 400);

  const left = await allowance(admin, who, true);
  if (left === null) {
    console.error("[reconocer] no se puede llevar la cuenta");
    return say("sin-cuenta", "Reconocer canciones todavía no está disponible.", 503);
  }
  if (left !== "ok") {
    const retryAfter = untilTomorrow();
    const message =
      left === "day"
        ? "Has llegado al tope de canciones de hoy. Mañana puedes seguir."
        : "Este mes ya no podemos reconocer más canciones.";
    return Response.json(
      { error: "tope", message, retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  const body = new FormData();
  body.append("api_token", token);
  body.append("return", "apple_music,spotify");
  body.append("file", new Blob([bytes], { type: "audio/wav" }), "clip.wav");
  try {
    const r = await fetch("https://api.audd.io/", {
      method: "POST",
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const song = readReply(await r.json());
    return Response.json((song ? { kind: "match", song } : { kind: "none" }) satisfies RecogniseReply);
  } catch (e) {
    console.error("[reconocer]", (e as Error).message);
    return say("proveedor", FAILED, 502);
  }
}
