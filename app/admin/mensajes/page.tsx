import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { adminLoginHref } from "@/lib/admin/next";
import {
  TICKET_KINDS,
  listTickets,
  readFilters,
  replyHref,
  ticketsHref,
  type Ticket,
  type TicketFilters,
  type TicketKind,
} from "@/lib/admin/tickets";
import CopyEmail from "./CopyEmail";

export const dynamic = "force-dynamic";

const BUTTON =
  "border border-paper/20 px-4 py-2 text-[12px] text-paper/70 transition hover:border-paper/50 hover:text-paper";

export default async function AdminMessages(
  props: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  }
) {
  const searchParams = await props.searchParams;
  const asked = readFilters((name) => searchParams[name]);
  if (!(await isAdmin())) redirect(adminLoginHref(ticketsHref(asked)));

  const list = await listTickets(asked);
  const filters = { ...asked, page: list.state === "ok" ? list.page : 1 };
  const filtered = Boolean(filters.kind || filters.status);

  return (
    <main className="min-h-screen bg-ink text-paper">
      <div className="mx-auto w-full max-w-[1100px] px-6 py-12">
        <Link href="/admin" className="label text-paper/50 transition hover:text-paper">
          ← Panel
        </Link>
        <header className="mt-6 border-b border-paper/[0.08] pb-5">
          <h1 className="text-[22px]">Mensajes</h1>
        </header>

        {searchParams.error && (
          <p role="alert" className="mt-4 border border-red-500/30 bg-red-500/5 px-4 py-3 text-[13px] text-red-400">
            No se ha podido cambiar el mensaje. Sigue como estaba; prueba otra vez.
          </p>
        )}

        {list.state === "missing" ? (
          <p className="py-8 text-[13px] text-paper/50">
            Los mensajes todavía no están activados en este servidor: falta crear su tabla en la base de datos.
          </p>
        ) : list.state === "failed" ? (
          <p role="alert" className="py-8 text-[13px] text-red-400">
            No se han podido leer los mensajes. Puede haber alguno esperando: recarga la página.
          </p>
        ) : (
          <>
            <nav aria-label="Filtros" className="mt-6 flex flex-wrap gap-x-10 gap-y-2">
              <div className="flex flex-wrap gap-x-5">
                {([[null, "Todos"], ["open", "Sin atender"], ["done", "Atendidos"]] as const).map(([status, name]) => (
                  <Filter key={name} to={{ ...filters, status, page: 1 }} on={filters.status === status}>
                    {name}
                  </Filter>
                ))}
              </div>
              <div className="flex flex-wrap gap-x-5">
                <Filter to={{ ...filters, kind: null, page: 1 }} on={!filters.kind}>
                  Cualquier tipo
                </Filter>
                {(Object.keys(TICKET_KINDS) as TicketKind[]).map((kind) => (
                  <Filter key={kind} to={{ ...filters, kind, page: 1 }} on={filters.kind === kind}>
                    {TICKET_KINDS[kind]}
                  </Filter>
                ))}
              </div>
            </nav>

            <p className="mt-4 border-b border-paper/[0.07] pb-3 label text-paper/50">
              {list.total} {list.total === 1 ? "mensaje" : "mensajes"}
            </p>

            {list.items.length === 0 ? (
              <p className="py-6 text-[13px] text-paper/50">
                {filtered ? "Ninguno con estos filtros." : "Nadie ha escrito todavía."}
              </p>
            ) : (
              <ul className="divide-y divide-paper/[0.06]">
                {list.items.map((t) => (
                  <Message key={t.id} ticket={t} filters={filters} />
                ))}
              </ul>
            )}

            {list.pages > 1 && (
              <nav aria-label="Páginas" className="flex items-center justify-between border-t border-paper/[0.07] pt-4">
                <span className="w-24">
                  {list.page > 1 && <PageLink to={{ ...filters, page: list.page - 1 }}>← Anterior</PageLink>}
                </span>
                <span className="label text-paper/50">
                  {list.page} de {list.pages}
                </span>
                <span className="w-24 text-right">
                  {list.page < list.pages && <PageLink to={{ ...filters, page: list.page + 1 }}>Siguiente →</PageLink>}
                </span>
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function Filter({ to, on, children }: { to: TicketFilters; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={ticketsHref(to)}
      prefetch={false}
      aria-current={on ? "true" : undefined}
      className={`border-b py-1.5 text-[13px] transition ${
        on ? "border-paper text-paper" : "border-transparent text-paper/50 hover:text-paper"
      }`}
    >
      {children}
    </Link>
  );
}

function PageLink({ to, children }: { to: TicketFilters; children: React.ReactNode }) {
  return (
    <Link href={ticketsHref(to)} prefetch={false} className="py-2 text-[13px] text-paper/70 transition hover:text-paper">
      {children}
    </Link>
  );
}

// la hora de aquí, no la del servidor
const when = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });

function Message({ ticket: t, filters }: { ticket: Ticket; filters: TicketFilters }) {
  const done = t.status === "done";
  const origin = [t.path, t.browser, t.viewport, t.version && `versión ${t.version}`].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-start justify-between gap-4 py-5">
      <div className="min-w-0 max-w-[70ch] flex-[1_1_320px]">
        <p className={`text-[14px] [overflow-wrap:anywhere] ${done ? "text-paper/60" : ""}`}>
          {TICKET_KINDS[t.kind as TicketKind] ?? t.kind} de{" "}
          {t.from ? (
            <Link href={`/admin/u/${t.from.id}`} prefetch={false} className="underline underline-offset-4">
              @{t.from.username}
            </Link>
          ) : (
            "alguien que ya no tiene cuenta"
          )}
        </p>
        <p
          className={`mt-2 whitespace-pre-wrap text-[14px] leading-relaxed [overflow-wrap:anywhere] ${
            done ? "text-paper/50" : "text-paper/85"
          }`}
        >
          {t.message}
        </p>
        <p className="mono mt-3 text-[12px] text-paper/50 [overflow-wrap:anywhere]">
          {when(t.at)}
          {done && t.resolvedAt && ` · atendido el ${when(t.resolvedAt)}`}
        </p>
        <p className="mono mt-1 text-[12px] text-paper/50 [overflow-wrap:anywhere]">
          {origin ? `Desde ${origin}` : "No se sabe desde qué pantalla"}
        </p>
        {t.from && (
          <p className="mono mt-1 text-[12px] text-paper/50 [overflow-wrap:anywhere]">
            {t.email ?? (t.emailUnread ? "No se ha podido leer su correo. Recarga la página." : "Su cuenta no tiene correo")}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {t.email && (
          <>
            <a href={replyHref(t.email)} className={BUTTON}>
              Responder
            </a>
            <CopyEmail email={t.email} />
          </>
        )}
        <form action="/api/admin/actions" method="post">
          <input type="hidden" name="action" value={done ? "reopen-ticket" : "close-ticket"} />
          <input type="hidden" name="ticketId" value={t.id} />
          <input type="hidden" name="tipo" value={filters.kind ?? ""} />
          <input type="hidden" name="estado" value={filters.status ?? ""} />
          <input type="hidden" name="pagina" value={filters.page} />
          <button className={BUTTON}>{done ? "Volver a sin atender" : "Marcar como atendido"}</button>
        </form>
      </div>
    </li>
  );
}
