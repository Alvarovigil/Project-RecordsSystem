import { cache } from "react";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { countOf, oneOf, pageOf, readPage, viewHref, type Count, type Get, type Page } from "./reads";

/** Lo que la gente denuncia (`reports`, 0027 y 0028). */
export const REPORT_KINDS = { profile: "Perfil", list: "Rack", recommendation: "Recomendación" } as const;
export const REPORT_STATUS = { abiertas: "Abiertas", resueltas: "Resueltas" } as const;
export const REPORT_REASONS: Record<string, string> = {
  spam: "Spam",
  abuse: "Acoso o insultos",
  sexual: "Contenido sexual",
  impersonation: "Se hace pasar por otra persona",
  other: "Otro motivo",
};
export type ReportKind = keyof typeof REPORT_KINDS;

export type ReportFilters = { kind: ReportKind | null; status: keyof typeof REPORT_STATUS | null; page: number };

export function readReportFilters(get: Get): ReportFilters {
  return {
    kind: oneOf(get("tipo"), REPORT_KINDS),
    status: oneOf(get("estado"), REPORT_STATUS),
    page: readPage(get("pagina")),
  };
}

export const reportsHref = ({ kind, status, page }: ReportFilters) =>
  viewHref("/admin/denuncias", { tipo: kind, estado: status, pagina: page });

export type Report = {
  id: string;
  kind: ReportKind;
  reason: string;
  detail: string;
  /** lo que se veía cuando se denunció, aunque luego se haya cambiado */
  seen: string;
  at: string;
  resolvedAt: string | null;
  owner: { id: string; username: string };
  /** null si quien denunció ya no tiene cuenta */
  reporter: { id: string; username: string } | null;
  /** dónde verlo ahora en Rackr, o por qué no se puede */
  target: { href: string } | { gone: string };
};

export const countOpenReports = cache(async (): Promise<Count> => {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };
  return countOf("denuncias", sb.from("reports").select("id", { count: "exact" }).is("resolved_at", null).limit(1));
});

export async function listReports({ kind, status, page }: ReportFilters): Promise<Page<Report>> {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };

  const which = (columns: string) => {
    let q = sb.from("reports").select(columns, { count: "exact" });
    if (kind) q = q.eq("target_kind", kind);
    if (status === "abiertas") q = q.is("resolved_at", null);
    if (status === "resueltas") q = q.not("resolved_at", "is", null);
    return q;
  };

  return pageOf<any, Report>(
    "denuncias",
    page,
    which("id").limit(1),
    (from, to) =>
      which(
        "id, target_kind, target_id, reason, detail, seen, created_at, resolved_at, " +
          "owner:profiles!reports_owner_id_fkey(id, username), " +
          "reporter:profiles!reports_reporter_id_fkey(id, username)",
      )
        // sin fecha, sin resolver: esas primero
        .order("resolved_at", { ascending: false, nullsFirst: true })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    async (rows) => {
      // un rack denunciado se busca por su id: puede haber cambiado de nombre, o no estar
      const ids = rows.filter((r) => r.target_kind === "list").map((r) => r.target_id as string);
      const { data: racks, error } = ids.length
        ? await sb.from("lists").select("id, slug, visibility").in("id", ids)
        : { data: [], error: null };
      const target = (r: any): Report["target"] => {
        if (r.target_kind === "profile") return { href: `/u/${r.owner.username}` };
        if (r.target_kind === "recommendation") return { gone: "Solo la ven quien la mandó y quien la recibió" };
        if (error) return { gone: "No se ha podido mirar si el rack sigue ahí" };
        const rack = racks?.find((l) => l.id === r.target_id);
        if (!rack) return { gone: "El rack ya no existe" };
        if (rack.visibility === "private") return { gone: "El rack ahora es privado" };
        return { href: `/u/${r.owner.username}/${rack.slug}` };
      };
      return rows.map((r) => ({
        id: r.id,
        kind: r.target_kind,
        reason: r.reason,
        detail: r.detail,
        seen: r.seen,
        at: r.created_at,
        resolvedAt: r.resolved_at,
        owner: r.owner,
        reporter: r.reporter,
        target: target(r),
      }));
    },
  );
}

/** No se borra: queda quién denunció qué y cuándo se miró. */
export async function setReportResolved(id: string, resolved: boolean): Promise<boolean> {
  const sb = getSupabaseAdminClient();
  if (!sb) return false;
  const { data, error } = await sb
    .from("reports")
    .update({ resolved_at: resolved ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) console.error("panel, resolver una denuncia:", error.code, error.message);
  return !error && data.length === 1;
}
