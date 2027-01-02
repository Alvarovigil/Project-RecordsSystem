import { cache } from "react";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { countOf, oneOf, pageOf, readPage, viewHref, type Count, type Get, type Page } from "./reads";

/** Los mensajes que la gente nos escribe desde Rackr (`support_tickets`, 0039). */
export const TICKET_KINDS = { problem: "Problema", question: "Duda", idea: "Idea", other: "Otra cosa" } as const;
export const TICKET_STATUS = { open: "Sin atender", done: "Atendidos" } as const;
export type TicketKind = keyof typeof TICKET_KINDS;
export type TicketStatus = keyof typeof TICKET_STATUS;

export type TicketFilters = { kind: TicketKind | null; status: TicketStatus | null; page: number };

export function readTicketFilters(get: Get): TicketFilters {
  return {
    kind: oneOf(get("tipo"), TICKET_KINDS),
    status: oneOf(get("estado"), TICKET_STATUS),
    page: readPage(get("pagina")),
  };
}

export const ticketsHref = ({ kind, status, page }: TicketFilters) =>
  viewHref("/admin/mensajes", { tipo: kind, estado: status, pagina: page });

export type Ticket = {
  id: string;
  kind: string;
  message: string;
  at: string;
  status: TicketStatus;
  resolvedAt: string | null;
  /** null si ya no tiene cuenta */
  from: { id: string; username: string } | null;
  /** null si la cuenta no tiene; `emailUnread` si no se ha podido mirar */
  email: string | null;
  emailUnread: boolean;
  path: string;
  viewport: string;
  browser: string;
  version: string;
};

// una vez por página, la pidan la navegación, el inicio o la bandeja
export const countOpenTickets = cache(async (): Promise<Count> => {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };
  return countOf(
    "mensajes",
    sb.from("support_tickets").select("id", { count: "exact" }).eq("status", "open").limit(1),
  );
});

export async function listTickets({ kind, status, page }: TicketFilters): Promise<Page<Ticket>> {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };

  const which = (columns: string) => {
    let q = sb.from("support_tickets").select(columns, { count: "exact" });
    if (kind) q = q.eq("kind", kind);
    if (status) q = q.eq("status", status);
    return q;
  };

  return pageOf<any, Ticket>(
    "mensajes",
    page,
    which("id").limit(1),
    (from, to) =>
      which("id, created_at, kind, message, context, status, resolved_at, from:profiles!user_id(id, username)")
        // «open» va detrás de «done» en el abecedario: al revés, los abiertos primero
        .order("status", { ascending: false })
        // lo último atendido, arriba: es lo que se querría deshacer
        .order("resolved_at", { ascending: false, nullsFirst: true })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    async (rows) => {
      const people = [...new Set(rows.flatMap((r) => (r.from ? [r.from.id as string] : [])))];
      const emails = new Map(
        await Promise.all(
          people.map(async (id) => {
            const { data, error } = await sb.auth.admin.getUserById(id);
            return [id, { email: data?.user?.email || null, unread: Boolean(error) }] as const;
          }),
        ),
      );
      return rows.map((r) => {
        const mail = r.from ? emails.get(r.from.id) : undefined;
        return {
          id: r.id,
          kind: r.kind,
          message: r.message,
          at: r.created_at,
          status: r.status === "done" ? "done" : "open",
          resolvedAt: r.resolved_at,
          from: r.from ? { id: r.from.id, username: r.from.username } : null,
          email: mail?.email ?? null,
          emailUnread: mail?.unread ?? false,
          ...readContext(r.context),
        };
      });
    },
  );
}

/** `true` solo si la base de datos dice que ha cambiado esa fila. */
export async function setTicketStatus(id: string, status: TicketStatus): Promise<boolean> {
  const sb = getSupabaseAdminClient();
  if (!sb) return false;
  const { data, error } = await sb
    .from("support_tickets")
    // `resolved_at` lo pone y lo quita la base de datos (0039)
    .update({ status })
    .eq("id", id)
    .select("id");
  if (error) console.error("panel, atender un mensaje:", error.code, error.message);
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
