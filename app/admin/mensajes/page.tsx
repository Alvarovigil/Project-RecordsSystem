import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { moment, plural } from "@/lib/admin/format";
import { adminLoginHref } from "@/lib/admin/next";
import {
  TICKET_KINDS, TICKET_STATUS, countOpenTickets, listTickets, readTicketFilters, replyHref, ticketsHref,
  type Ticket, type TicketFilters, type TicketKind,
} from "@/lib/admin/tickets";
import CopyEmail from "../_panel/CopyEmail";
import PanelLink from "../_panel/PanelLink";
import Shell, { type Params } from "../_panel/Shell";
import { Act, Answer, Choice, Empty, Pages, State, Unread } from "../_panel/pieces";
import s from "../_panel/panel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mensajes" };

export default async function AdminMessages(props: { searchParams: Promise<Params> }) {
  const params = await props.searchParams;
  const asked = readTicketFilters((name) => params[name]);
  if (!(await isAdmin())) redirect(adminLoginHref(ticketsHref(asked)));

  const list = await listTickets(asked);
  const filters: TicketFilters = { ...asked, page: list.state === "ok" ? list.page : 1 };
  const open = await countOpenTickets();
  const filtered = Boolean(filters.kind || filters.status);

  return (
    <Shell section="mensajes" title="Mensajes" params={params}>
      {list.state !== "ok" ? (
        <Unread what="los mensajes" state={list.state} />
      ) : (
        <>
          {open.state === "ok" && (
            <Answer>
              {open.n > 0 ? (
                <>
                  Tienes <b>{plural(open.n, "mensaje sin atender", "mensajes sin atender")}</b>.
                </>
              ) : (
                "No hay ningún mensaje esperando."
              )}
            </Answer>
          )}
          <div className={s.filtros}>
            <Choice
              name="Estado"
              all="Todos"
              options={TICKET_STATUS}
              value={filters.status}
              href={(status) => ticketsHref({ ...filters, status, page: 1 })}
            />
            <Choice
              name="Tipo"
              all="Cualquier tipo"
              options={TICKET_KINDS}
              value={filters.kind}
              href={(kind) => ticketsHref({ ...filters, kind, page: 1 })}
            />
          </div>
          {list.total === 0 ? (
            filtered ? (
              <Empty name="Ninguno con estos filtros">Prueba a quitar alguno.</Empty>
            ) : (
              <Empty name="Nadie ha escrito todavía">
                Cuando alguien escriba desde «Ayuda y contacto», su mensaje saldrá aquí.
              </Empty>
            )
          ) : (
            <section className={s.sec}>
              <p className={`${s.nota} ${s.sangria}`}>
                {plural(list.total, "mensaje", "mensajes")}
                {filtered ? " con estos filtros" : " en total"}
              </p>
              <div className={s.tarjetas}>
                {list.items.map((t) => (
                  <Message key={t.id} ticket={t} from={ticketsHref(filters)} />
                ))}
              </div>
            </section>
          )}
          <Pages page={list.page} pages={list.pages} href={(page) => ticketsHref({ ...filters, page })} />
        </>
      )}
    </Shell>
  );
}

function Message({ ticket: t, from }: { ticket: Ticket; from: string }) {
  const done = t.status === "done";
  const origin = [t.path, t.browser, t.viewport, t.version && `versión ${t.version}`].filter(Boolean).join(" · ");
  return (
    <article className={s.tarjeta}>
      <div className={s.tarjetaH}>
        <h2>
          {TICKET_KINDS[t.kind as TicketKind] ?? t.kind} de{" "}
          {t.from ? (
            <PanelLink href={`/admin/u/${t.from.id}`} className={s.enlace}>
              @{t.from.username}
            </PanelLink>
          ) : (
            "alguien que ya no tiene cuenta"
          )}
        </h2>
        <State tone={done ? "ok" : "toca"}>{done ? "Atendido" : "Sin atender"}</State>
      </div>
      <p className={s.texto}>{t.message}</p>
      <div className={s.datos}>
        <p>
          {moment(t.at)}
          {done && t.resolvedAt && ` · atendido el ${moment(t.resolvedAt)}`}
        </p>
        <p>{origin ? `Desde ${origin}` : "No se sabe desde qué pantalla"}</p>
        {t.from && (
          <p>
            {t.email ?? (t.emailUnread ? "No se ha podido leer su correo. Recarga la página." : "Su cuenta no tiene correo")}
          </p>
        )}
      </div>
      <div className={s.botones}>
        {t.email && (
          <>
            <a href={replyHref(t.email)} className={s.btn}>
              Responder
            </a>
            <CopyEmail email={t.email} />
          </>
        )}
        <Act action={done ? "reopen-ticket" : "close-ticket"} id={t.id} from={from}>
          {done ? "Volver a sin atender" : "Marcar como atendido"}
        </Act>
      </div>
    </article>
  );
}
