import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { adminLoginHref } from "@/lib/admin/next";
import { getOverview, listUsers, openReports, type AdminReport } from "@/lib/admin/queries";
import { countOpenTickets, type TicketCount } from "@/lib/admin/tickets";

import RetryImg from "@/components/ui/RetryImg";
export const dynamic = "force-dynamic";

export default async function AdminHome(
  props: {
    searchParams: Promise<{ q?: string; error?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  if (!(await isAdmin()))
    redirect(adminLoginHref(searchParams.q ? `/admin?${new URLSearchParams({ q: searchParams.q })}` : "/admin"));

  const [overview, users, reports, tickets] = await Promise.all([
    getOverview(),
    listUsers(searchParams.q ?? ""),
    openReports(),
    countOpenTickets(),
  ]);

  if (!overview) return <NoService />;

  const LABELS: Record<string, string> = {
    profiles: "Usuarios",
    releases: "Discos en catálogo",
    lists: "Listas",
    list_items: "Discos en listas",
    follows: "Seguimientos",
    list_follows: "Listas seguidas",
  };

  return (
    <main className="min-h-screen bg-ink text-paper">
      <div className="mx-auto w-full max-w-[1100px] px-6 py-12">
        <header className="flex items-baseline justify-between border-b border-paper/[0.08] pb-5">
          <h1 className="text-[22px]">Panel</h1>
          <div className="flex items-center gap-5">
            <Link
              href="/coleccion"
              className="label text-paper/50 transition hover:text-paper"
            >
              Ir a la app
            </Link>
            <form action="/api/admin/login" method="post">
              <input type="hidden" name="logout" value="1" />
              <button
                type="submit"
                className="label text-paper/50 transition hover:text-paper"
              >
                Salir
              </button>
            </form>
          </div>
        </header>

        {/* A total tells you how big the thing is. It says nothing about which
            way it is going, which is the only question you actually have when
            you open a panel — so the last seven days ride under the number. */}
        <section className="mt-8 grid grid-cols-2 gap-px bg-paper/[0.07] sm:grid-cols-3 lg:grid-cols-6">
          {Object.entries(LABELS).map(([key, label]) => {
            const delta =
              key === "profiles"
                ? overview.growth.signups7
                : key === "list_items"
                  ? overview.growth.added7
                  : null;
            return (
              <div key={key} className="bg-ink px-4 py-5">
                <div className="label text-paper/50">
                  {label}
                </div>
                <div className="mt-2 text-[26px] leading-none">{overview.counts[key] ?? 0}</div>
                {delta !== null && (
                  <div className="mt-2 label text-paper/30">
                    {delta > 0 ? `+${delta} en 7 días` : "sin novedad en 7 días"}
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Two windows beside each other: whether this week looks like the
            month it sits in. A ratio a person can read at a glance beats a
            chart nobody scrolls to. */}
        <section className="mt-px grid grid-cols-2 gap-px bg-paper/[0.07]">
          <Window
            label="Altas"
            week={overview.growth.signups7}
            month={overview.growth.signups30}
          />
          <Window
            label="Discos guardados"
            week={overview.growth.added7}
            month={overview.growth.added30}
          />
        </section>

        {/* Antes que la lista de cuentas: los mensajes y las denuncias son lo
            único de esta página que espera una respuesta. */}
        <Messages tickets={tickets} />
        {reports && (
          <section id="denuncias" className="mt-12">
            <h2 className="border-b border-paper/[0.07] pb-3 label text-paper/50">
              Denuncias sin resolver · {reports.total}
            </h2>
            {searchParams.error === "denuncia" && (
              <p role="alert" className="mt-3 text-[13px] text-red-400">
                No se ha podido marcar como resuelta. Prueba otra vez.
              </p>
            )}
            {reports.items.length === 0 ? (
              <p className="py-6 text-[13px] text-paper/50">Ninguna.</p>
            ) : (
              <ul className="divide-y divide-paper/[0.06]">
                {reports.items.map((r) => (
                  <Report key={r.id} report={r} />
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="mt-12">
          <div className="flex items-baseline justify-between border-b border-paper/[0.07] pb-3">
            <h2 className="label text-paper/50">Usuarios</h2>
            <form className="flex items-center gap-2">
              <input
                name="q"
                defaultValue={searchParams.q ?? ""}
                placeholder="Buscar por nombre o usuario"
                className="w-[240px] border-b border-paper/15 bg-transparent py-1 text-[13px] text-paper outline-none placeholder:text-paper/25 focus:border-paper/50"
              />
            </form>
          </div>

          <table className="mt-2 w-full text-left">
            <thead>
              <tr className="label text-paper/30">
                <th className="py-3 font-normal">Usuario</th>
                <th className="py-3 text-right font-normal">Listas</th>
                <th className="py-3 text-right font-normal">Discos</th>
                <th className="py-3 text-right font-normal">Seguidores</th>
                <th className="py-3 text-right font-normal">Siguiendo</th>
                <th className="py-3 text-right font-normal">Alta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper/[0.06]">
              {users.map((u) => (
                <tr key={u.id} className="transition hover:bg-paper/[0.03]">
                  <td className="py-3">
                    <Link href={`/admin/u/${u.id}`} className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-paper/10 mono text-[12px] text-paper/60">
                        {u.avatarUrl ? (
                          <RetryImg src={u.avatarUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          u.displayName.slice(0, 2).toUpperCase()
                        )}
                      </span>
                      <span>
                        <span className="block text-[14px]">{u.displayName}</span>
                        <span className="mono block text-[12px] text-paper/50">@{u.username}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="py-3 text-right text-[13px] text-paper/70">{u.lists}</td>
                  <td className="py-3 text-right text-[13px] text-paper/70">{u.records}</td>
                  <td className="py-3 text-right text-[13px] text-paper/70">{u.followers}</td>
                  <td className="py-3 text-right text-[13px] text-paper/70">{u.following}</td>
                  <td className="mono py-3 text-right text-[12px] text-paper/30">
                    {new Date(u.createdAt).toLocaleDateString("es-ES")}
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-[13px] text-paper/50">
                    Todavía no hay usuarios registrados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}

/** Cuántos mensajes esperan. Si no se sabe, lo dice: nunca un cero de mentira. */
function Messages({ tickets }: { tickets: TicketCount }) {
  return (
    <section className="mt-12">
      <div className="flex items-baseline justify-between gap-4 border-b border-paper/[0.07] pb-3">
        <h2 className="label text-paper/50">
          Mensajes{tickets.state === "ok" && ` sin atender · ${tickets.open}`}
        </h2>
        {tickets.state === "ok" && (
          <Link href="/admin/mensajes" className="text-[13px] text-paper/70 transition hover:text-paper">
            Ver mensajes →
          </Link>
        )}
      </div>
      {tickets.state === "missing" && (
        <p className="py-6 text-[13px] text-paper/50">
          Todavía no están activados en este servidor: falta crear su tabla en la base de datos.
        </p>
      )}
      {tickets.state === "failed" && (
        <p role="alert" className="py-6 text-[13px] text-red-400">
          No se han podido leer. Puede haber alguno esperando: recarga la página.
        </p>
      )}
    </section>
  );
}

const KIND: Record<AdminReport["kind"], string> = {
  profile: "Perfil",
  list: "Rack",
  recommendation: "Recomendación",
};
const REASON: Record<string, string> = {
  spam: "Spam",
  abuse: "Acoso o insultos",
  sexual: "Contenido sexual",
  impersonation: "Se hace pasar por otra persona",
  other: "Otro motivo",
};

function Report({ report: r }: { report: AdminReport }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-4 py-4">
      <div className="min-w-0 max-w-[70ch]">
        <p className="text-[14px]">
          {KIND[r.kind]} de{" "}
          <Link href={`/admin/u/${r.owner.id}`} className="underline underline-offset-4">
            @{r.owner.username}
          </Link>{" "}
          · {REASON[r.reason] ?? r.reason}
        </p>
        <p className="mt-1 break-words text-[13px] text-paper/70">Se veía: {r.seen || "(vacío)"}</p>
        {r.detail && <p className="mt-1 break-words text-[13px] text-paper/50">Dice: {r.detail}</p>}
        <p className="mono mt-2 text-[12px] text-paper/30">
          {new Date(r.at).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
          {r.reporter ? `denunciado por @${r.reporter.username}` : "quien denunció ya no tiene cuenta"}
        </p>
      </div>
      <form action="/api/admin/actions" method="post">
        <input type="hidden" name="action" value="resolve-report" />
        <input type="hidden" name="reportId" value={r.id} />
        <button className="border border-paper/20 px-4 py-2 text-[12px] text-paper/70 transition hover:border-paper/50 hover:text-paper">
          Marcar como resuelta
        </button>
      </form>
    </li>
  );
}

function NoService() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ink px-6 text-paper/50">
      <p className="max-w-[40ch] text-center text-[13px]">
        El panel necesita <code className="text-paper/70">SUPABASE_SERVICE_ROLE_KEY</code> en el
        entorno para poder leer todos los datos.
      </p>
    </main>
  );
}

/**
 * One measure, two windows.
 *
 * Seven days against thirty, with the week's share of the month spelled out.
 * If the last week holds a quarter of the month it is steady; much more and
 * something is happening; much less and something stopped.
 */
function Window({ label, week, month }: { label: string; week: number; month: number }) {
  const share = month > 0 ? Math.round((week / month) * 100) : 0;
  return (
    <div className="bg-ink px-4 py-5">
      <div className="label text-paper/50">{label}</div>
      <div className="mt-2 flex items-baseline gap-3">
        <span className="text-[26px] leading-none">{week}</span>
        <span className="text-[13px] text-paper/50">esta semana</span>
      </div>
      <div className="mt-2 label text-paper/30">
        {month} en 30 días{month > 0 ? ` · la semana es el ${share}%` : ""}
      </div>
    </div>
  );
}
