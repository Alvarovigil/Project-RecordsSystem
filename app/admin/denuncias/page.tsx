import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { moment, plural } from "@/lib/admin/format";
import { adminLoginHref } from "@/lib/admin/next";
import {
  REPORT_KINDS, REPORT_REASONS, REPORT_STATUS, countOpenReports, listReports, readReportFilters, reportsHref,
  type Report, type ReportFilters,
} from "@/lib/admin/reports";
import Icon from "../_panel/icons";
import PanelLink from "../_panel/PanelLink";
import Shell, { type Params } from "../_panel/Shell";
import { Act, Answer, Choice, Empty, Pages, State, Unread } from "../_panel/pieces";
import s from "../_panel/panel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Denuncias" };

const KINDS = { profile: "Perfiles", list: "Racks", recommendation: "Recomendaciones" } as const;

export default async function AdminReports(props: { searchParams: Promise<Params> }) {
  const params = await props.searchParams;
  const asked = readReportFilters((name) => params[name]);
  if (!(await isAdmin())) redirect(adminLoginHref(reportsHref(asked)));

  const list = await listReports(asked);
  const filters: ReportFilters = { ...asked, page: list.state === "ok" ? list.page : 1 };
  const open = await countOpenReports();
  const filtered = Boolean(filters.kind || filters.status);

  return (
    <Shell section="denuncias" title="Denuncias" params={params}>
      {list.state !== "ok" ? (
        <Unread what="las denuncias" state={list.state} />
      ) : (
        <>
          {open.state === "ok" && (
            <Answer>
              {open.n > 0 ? (
                <>
                  Tienes <b>{plural(open.n, "denuncia abierta", "denuncias abiertas")}</b>.
                </>
              ) : (
                "No hay ninguna denuncia abierta."
              )}
            </Answer>
          )}
          <div className={s.filtros}>
            <Choice
              name="Estado"
              all="Todas"
              options={REPORT_STATUS}
              value={filters.status}
              href={(status) => reportsHref({ ...filters, status, page: 1 })}
            />
            <Choice
              name="Qué se denuncia"
              all="Cualquier cosa"
              options={KINDS}
              value={filters.kind}
              href={(kind) => reportsHref({ ...filters, kind, page: 1 })}
            />
          </div>
          {list.total === 0 ? (
            filtered ? (
              <Empty name="Ninguna con estos filtros">Prueba a quitar alguno.</Empty>
            ) : (
              <Empty name="Nadie ha denunciado nada">
                Cuando alguien denuncie un perfil, un rack o una recomendación, saldrá aquí.
              </Empty>
            )
          ) : (
            <section className={s.sec}>
              <p className={`${s.nota} ${s.sangria}`}>
                {plural(list.total, "denuncia", "denuncias")}
                {filtered ? " con estos filtros" : " en total"}
              </p>
              <div className={s.tarjetas}>
                {list.items.map((r) => (
                  <Item key={r.id} report={r} from={reportsHref(filters)} />
                ))}
              </div>
            </section>
          )}
          <Pages page={list.page} pages={list.pages} href={(page) => reportsHref({ ...filters, page })} />
        </>
      )}
    </Shell>
  );
}

function Item({ report: r, from }: { report: Report; from: string }) {
  const done = r.resolvedAt !== null;
  return (
    <article className={s.tarjeta}>
      <div className={s.tarjetaH}>
        <h2>
          {REPORT_REASONS[r.reason] ?? r.reason} · {REPORT_KINDS[r.kind].toLowerCase()} de{" "}
          <PanelLink href={`/admin/u/${r.owner.id}`} className={s.enlace}>
            @{r.owner.username}
          </PanelLink>
        </h2>
        <State tone={done ? "ok" : "toca"}>{done ? "Resuelta" : "Abierta"}</State>
      </div>
      {r.detail && <p className={s.texto}>{r.detail}</p>}
      <div className={s.datos}>
        <p>
          Lo que se veía al denunciarlo: <b>{r.seen || "nada escrito"}</b>
        </p>
        <p>
          {r.reporter ? (
            <>
              La envió{" "}
              <PanelLink href={`/admin/u/${r.reporter.id}`} className={s.enlace}>
                @{r.reporter.username}
              </PanelLink>
            </>
          ) : (
            "Quien la envió ya no tiene cuenta"
          )}{" "}
          · {moment(r.at)}
          {r.resolvedAt && ` · resuelta el ${moment(r.resolvedAt)}`}
        </p>
        {"gone" in r.target && <p>{r.target.gone}</p>}
      </div>
      <div className={s.botones}>
        <Act action={done ? "reopen-report" : "resolve-report"} id={r.id} from={from}>
          {done ? "Volver a abrir" : "Marcar como resuelta"}
        </Act>
        {"href" in r.target && (
          <a href={r.target.href} target="_blank" rel="noreferrer" className={s.btn}>
            {r.kind === "list" ? "Ver el rack" : "Ver el perfil"}
            <Icon name="out" />
          </a>
        )}
        <PanelLink href={`/admin/u/${r.owner.id}`} className={s.btn}>
          Abrir su ficha
        </PanelLink>
      </div>
    </article>
  );
}
