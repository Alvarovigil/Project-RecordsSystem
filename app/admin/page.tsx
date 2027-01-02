import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { day, moment, number, plural } from "@/lib/admin/format";
import { adminLoginHref } from "@/lib/admin/next";
import { getFigures } from "@/lib/admin/overview";
import { latestPeople, peopleHref } from "@/lib/admin/people";
import { readSearch, type Count } from "@/lib/admin/reads";
import { REPORT_KINDS, REPORT_REASONS, countOpenReports, listReports } from "@/lib/admin/reports";
import { TICKET_KINDS, countOpenTickets, listTickets, type TicketKind } from "@/lib/admin/tickets";
import Shell, { type Params } from "./_panel/Shell";
import PanelLink from "./_panel/PanelLink";
import { Avatar, Block, Unread } from "./_panel/pieces";
import s from "./_panel/panel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Inicio · Panel" } };

const SHOWN = 3;

export default async function AdminHome(props: { searchParams: Promise<Params> }) {
  const params = await props.searchParams;
  // el buscador de personas vivía aquí
  const old = readSearch(params.q);
  const moved = old && peopleHref({ search: old, view: null, page: 1 });
  if (!(await isAdmin())) redirect(adminLoginHref(moved || "/admin"));
  if (moved) redirect(moved);

  const [openTickets, openReports, tickets, reports, figures, latest] = await Promise.all([
    countOpenTickets(),
    countOpenReports(),
    listTickets({ kind: null, status: "open", page: 1 }),
    listReports({ kind: null, status: "abiertas", page: 1 }),
    getFigures(),
    latestPeople(),
  ]);

  return (
    <Shell section="inicio" title="Inicio" params={params}>
      <Summary tickets={openTickets} reports={openReports} />

      {(tickets.state !== "ok" || tickets.total > 0) && (
        <Block
          name="Mensajes sin atender"
          count={tickets.state === "ok" ? tickets.total : undefined}
          end={{ href: "/admin/mensajes?estado=open", name: "Ver todos" }}
        >
          {tickets.state !== "ok" ? (
            <Unread what="los mensajes" state={tickets.state} />
          ) : (
            <div className={s.lista}>
              {tickets.items.slice(0, SHOWN).map((t) => (
                <PanelLink key={t.id} href="/admin/mensajes?estado=open" className={s.fila}>
                  <span className={s.filaA}>
                    <span className={s.filaT}>{t.message}</span>
                    <span className={s.filaS}>
                      {TICKET_KINDS[t.kind as TicketKind] ?? t.kind} ·{" "}
                      {t.from ? `@${t.from.username}` : "ya no tiene cuenta"} · {moment(t.at)}
                    </span>
                  </span>
                </PanelLink>
              ))}
            </div>
          )}
        </Block>
      )}

      {(reports.state !== "ok" || reports.total > 0) && (
        <Block
          name="Denuncias abiertas"
          count={reports.state === "ok" ? reports.total : undefined}
          end={{ href: "/admin/denuncias?estado=abiertas", name: "Ver todas" }}
        >
          {reports.state !== "ok" ? (
            <Unread what="las denuncias" state={reports.state} />
          ) : (
            <div className={s.lista}>
              {reports.items.slice(0, SHOWN).map((r) => (
                <PanelLink key={r.id} href="/admin/denuncias?estado=abiertas" className={s.fila}>
                  <span className={s.filaA}>
                    <span className={s.filaT}>{REPORT_REASONS[r.reason] ?? r.reason}</span>
                    <span className={s.filaS}>
                      {REPORT_KINDS[r.kind]} de @{r.owner.username} · {moment(r.at)}
                    </span>
                  </span>
                </PanelLink>
              ))}
            </div>
          )}
        </Block>
      )}

      <Block name="Cómo va Rackr">
        <dl className={s.cifras}>
          <Figure name="Personas" count={figures.people} note={thisWeek(figures.newPeople, "nueva", "nuevas")} />
          <Figure
            name="Discos en colecciones"
            count={figures.records}
            note={thisWeek(figures.newRecords, "añadido", "añadidos")}
          />
          <Figure name="Racks" count={figures.racks} note="Públicos y privados" />
          <Figure name="Seguimientos" count={figures.follows} note="De una persona a otra" />
        </dl>
        <p className={`${s.nota} ${s.sangria}`}>
          Sin contar la cuenta de Rackr Club. Un disco cuenta una vez por cada colección en la que está.
        </p>
      </Block>

      <Block name="Últimas personas" end={{ href: "/admin/personas", name: "Ver todas" }}>
        {latest.state !== "ok" ? (
          <Unread what="las personas" state={latest.state} />
        ) : latest.items.length === 0 ? (
          <p className={`${s.nota} ${s.sangria}`}>Cuando alguien se registre, saldrá aquí.</p>
        ) : (
          <div className={s.lista}>
            {latest.items.map((p) => (
              <PanelLink key={p.id} href={`/admin/u/${p.id}`} className={`${s.fila} ${s.conFoto}`}>
                <Avatar name={p.displayName} url={p.avatarUrl} />
                <span className={s.filaA}>
                  <span className={s.filaT}>{p.displayName}</span>
                  <span className={s.filaS}>@{p.username}</span>
                </span>
                <span className={s.filaB}>{day(p.createdAt)}</span>
              </PanelLink>
            ))}
          </div>
        )}
      </Block>
    </Shell>
  );
}

/** Lo primero: si hay algo que hacer. Lo que no se sepa, se dice. */
function Summary({ tickets, reports }: { tickets: Count; reports: Count }) {
  const waiting = [
    tickets.state === "ok" && tickets.n > 0 && plural(tickets.n, "mensaje sin atender", "mensajes sin atender"),
    reports.state === "ok" && reports.n > 0 && plural(reports.n, "denuncia abierta", "denuncias abiertas"),
  ].filter((w) => typeof w === "string");
  const unknown = [
    tickets.state !== "ok" && "los mensajes",
    reports.state !== "ok" && "las denuncias",
  ].filter((w) => typeof w === "string");

  return (
    <p className={s.frase}>
      {waiting.length > 0 ? (
        <>
          Tienes <b>{waiting[0]}</b>
          {waiting[1] && (
            <>
              {" "}
              y <b>{waiting[1]}</b>
            </>
          )}
          .
        </>
      ) : (
        unknown.length === 0 && (
          <>
            <b>Todo al día.</b> No hay mensajes ni denuncias esperando.
          </>
        )
      )}
      {unknown.length > 0 && ` No se sabe si hay algo esperando en ${unknown.join(" ni en ")}.`}
    </p>
  );
}

const thisWeek = (c: Count, one: string, many: string) =>
  c.state === "ok" ? `${plural(c.n, one, many)} en 7 días` : "";

function Figure({ name, count, note }: { name: string; count: Count; note: string }) {
  return (
    <div className={s.cifra}>
      <dt>{name}</dt>
      <dd>{count.state === "ok" ? number(count.n) : "—"}</dd>
      <dd>{count.state === "ok" ? note : "No se ha podido leer"}</dd>
    </div>
  );
}
