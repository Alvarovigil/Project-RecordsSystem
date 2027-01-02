import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Los mensajes que la gente nos escribe desde Rackr (`support_tickets`).
 *
 * Tres respuestas posibles y nunca se confunden: los hay (o no), la tabla aún
 * no está en este servidor, o no se han podido leer. Un fallo que parezca
 * «0 mensajes» es gente esperando sin que nadie lo sepa.
 */
export const TICKET_KINDS = { problem: "Problema", question: "Duda", idea: "Idea", other: "Otra cosa" } as const;
export type TicketKind = keyof typeof TICKET_KINDS;
export type TicketStatus = "open" | "done";

const PER_PAGE = 25;

export type TicketFilters = { kind: TicketKind | null; status: TicketStatus | null; page: number };

/** Lo que llega de la dirección o de un formulario: lo que no se entiende, no filtra. */
export function readFilters(get: (name: string) => unknown): TicketFilters {
  const kind = get("tipo");
  const status = get("estado");
  const page = Number(get("pagina"));
  return {
    kind: typeof kind === "string" && Object.hasOwn(TICKET_KINDS, kind) ? (kind as TicketKind) : null,
    status: status === "open" || status === "done" ? status : null,
    page: Number.isInteger(page) && page > 1 && page < 1e6 ? page : 1,
  };
}

export function ticketsHref({ kind, status, page }: TicketFilters, error = false): string {
  const q = new URLSearchParams();
  if (kind) q.set("tipo", kind);
  if (status) q.set("estado", status);
  if (page > 1) q.set("pagina", String(page));
  if (error) q.set("error", "1");
  return `/admin/mensajes${q.size ? `?${q}` : ""}`;
}

export type Ticket = {
  id: string;
  kind: string;
  message: string;
  at: string;
  status: TicketStatus;
  resolvedAt: string | null;
  /** null si ya no tiene cuenta */
  from: { id: string; username: string; displayName: string } | null;
  /** null si la cuenta no tiene; `unread` si no se ha podido mirar */
  email: string | null;
  emailUnread: boolean;
  path: string;
  viewport: string;
  browser: string;
  version: string;
};

type Unavailable = { state: "missing" } | { state: "failed" };
export type TicketCount = { state: "ok"; open: number } | Unavailable;
export type TicketList =
  | { state: "ok"; items: Ticket[]; total: number; page: number; pages: number }
  | Unavailable;

function unavailable(error: { code?: string; message?: string }): Unavailable {
  if (error.code === "PGRST205" || error.code === "42P01") return { state: "missing" };
  console.error("support_tickets:", error.code, error.message);
  return { state: "failed" };
}

/**
 * Pide una fila además del número, y no solo el número (`head`): sin cuerpo en
 * la respuesta, el cliente de Supabase da una tabla que no existe por buena.
 */
async function count(kind: TicketKind | null, status: TicketStatus | null) {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" } as const;
  let q = sb.from("support_tickets").select("id", { count: "exact" });
  if (kind) q = q.eq("kind", kind);
  if (status) q = q.eq("status", status);
  const { count, error } = await q.limit(1);
  if (error) return unavailable(error);
  if (count === null) return unavailable({ message: "sin número" });
  return { state: "ok", n: count } as const;
}

export async function countOpenTickets(): Promise<TicketCount> {
  const c = await count(null, "open");
  return c.state === "ok" ? { state: "ok", open: c.n } : c;
}

export async function listTickets({ kind, status, page }: TicketFilters): Promise<TicketList> {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };
  // primero cuántos hay: al atender el último de una página, esa página ya no existe
  const c = await count(kind, status);
  if (c.state !== "ok") return c;
  const pages = Math.max(1, Math.ceil(c.n / PER_PAGE));
  const at = Math.min(page, pages);

  let q = sb
    .from("support_tickets")
    .select(
      "id, created_at, kind, message, context, status, resolved_at, user_id, " +
        "from:profiles!user_id(id, username, display_name)",
    );
  if (kind) q = q.eq("kind", kind);
  if (status) q = q.eq("status", status);
  const { data, error } = await q
    // «open» va detrás de «done» en el abecedario: al revés, los abiertos primero
    .order("status", { ascending: false })
    // lo último atendido, arriba: es lo que se querría deshacer
    .order("resolved_at", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false })
    .order("id")
    .range((at - 1) * PER_PAGE, at * PER_PAGE - 1);
  if (error) return unavailable(error);

  const rows = data as any[];
  const people = [...new Set(rows.flatMap((r) => (r.from ? [r.from.id as string] : [])))];
  const emails = new Map(
    await Promise.all(
      people.map(async (id) => {
        const { data, error } = await sb.auth.admin.getUserById(id);
        return [id, { email: data?.user?.email || null, unread: Boolean(error) }] as const;
      }),
    ),
  );

  return {
    state: "ok",
    total: c.n,
    page: at,
    pages,
    items: rows.map((r) => {
      const mail = r.from ? emails.get(r.from.id) : undefined;
      return {
        id: r.id,
        kind: r.kind,
        message: r.message,
        at: r.created_at,
        status: r.status === "done" ? "done" : "open",
        resolvedAt: r.resolved_at,
        from: r.from
          ? { id: r.from.id, username: r.from.username, displayName: r.from.display_name }
          : null,
        email: mail?.email ?? null,
        emailUnread: mail?.unread ?? false,
        ...readContext(r.context),
      };
    }),
  };
}

/** `true` solo si la base de datos dice que ha cambiado esa fila. */
export async function setTicketStatus(id: string, status: TicketStatus): Promise<boolean> {
  const sb = getSupabaseAdminClient();
  if (!sb) return false;
  const { data, error } = await sb
    .from("support_tickets")
    .update({ status, resolved_at: status === "done" ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) console.error("support_tickets:", error.code, error.message);
  return !error && data.length === 1;
}

/** Desde dónde escribió. Lo que falte o no sea texto se queda vacío, y se dice lo demás. */
export function readContext(raw: unknown): Pick<Ticket, "path" | "viewport" | "browser" | "version"> {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 300) : "");
  return {
    path: text(c.path),
    viewport: text(c.viewport).replace(/^(\d+)x(\d+)$/, "$1×$2"),
    // «Safari 19 en iOS 19.1»; `agent` es lo que dice el navegador, sin interpretar
    browser: [text(c.browser), text(c.system)].filter(Boolean).join(" en ") || text(c.agent),
    version: text(c.version),
  };
}

export function replyHref(email: string): string {
  // la arroba se queda: hay programas de correo que no entienden %40
  const to = encodeURIComponent(email).replace("%40", "@");
  return `mailto:${to}?subject=${encodeURIComponent("Tu mensaje a Rackr")}`;
}
