import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { day, plural } from "@/lib/admin/format";
import { adminLoginHref } from "@/lib/admin/next";
import { PEOPLE_VIEWS, listPeople, peopleHref, readPeopleFilters, type PeopleFilters } from "@/lib/admin/people";
import PanelLink from "../_panel/PanelLink";
import Shell, { type Params } from "../_panel/Shell";
import { Answer, Avatar, Choice, Empty, Pages, Search, State, Unread } from "../_panel/pieces";
import s from "../_panel/panel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Personas" };

export default async function AdminPeople(props: { searchParams: Promise<Params> }) {
  const params = await props.searchParams;
  const asked = readPeopleFilters((name) => params[name]);
  if (!(await isAdmin())) redirect(adminLoginHref(peopleHref(asked)));

  const list = await listPeople(asked);
  const filters: PeopleFilters = { ...asked, page: list.state === "ok" ? list.page : 1 };

  return (
    <Shell section="personas" title="Personas" wide params={params}>
      {list.state === "ok" && list.total > 0 && (
        <Answer>
          {!(filters.search || filters.view) ? "Hay" : list.total === 1 ? "Sale" : "Salen"} <b>{plural(list.total, "cuenta", "cuentas")}</b>
          {filters.view === "verificadas" && `, ${list.total === 1 ? "verificada" : "verificadas"}`}
          {filters.view === "suspendidas" && `, ${list.total === 1 ? "suspendida" : "suspendidas"}`}
          {filters.search && ` buscando «${filters.search}»`}
          {!filters.search && !filters.view && ", con la de Rackr Club"}.
        </Answer>
      )}
      <div className={s.filtros}>
        <Search action="/admin/personas" label="Buscar por nombre o usuario" value={filters.search} keep={filters.view} />
        <Choice
          name="Qué cuentas"
          all="Todas"
          options={PEOPLE_VIEWS}
          value={filters.view}
          href={(view) => peopleHref({ ...filters, view, page: 1 })}
        />
      </div>
      {list.state !== "ok" ? (
        <Unread what="las personas" state={list.state} />
      ) : list.total === 0 ? (
        filters.search ? (
          <Empty name="Nadie con ese nombre">No hay ninguna cuenta que coincida con «{filters.search}».</Empty>
        ) : filters.view ? (
          <Empty name={filters.view === "suspendidas" ? "Ninguna cuenta suspendida" : "Ninguna cuenta verificada"} />
        ) : (
          <Empty name="Todavía no hay nadie">Cuando alguien se registre, saldrá aquí.</Empty>
        )
      ) : (
        <section className={s.sec}>
          {list.items.some((p) => p.suspended === null) && (
            <p role="alert" className={`${s.nota} ${s.sangria} ${s.mal}`}>
              No se ha podido mirar qué cuentas están suspendidas.
            </p>
          )}
          <div className={s.lista}>
            {list.items.map((p) => (
              <PanelLink key={p.id} href={`/admin/u/${p.id}`} className={`${s.fila} ${s.conFoto}`}>
                <Avatar name={p.displayName} url={p.avatarUrl} />
                <span className={s.filaA}>
                  <span className={s.filaT}>{p.displayName}</span>
                  <span className={s.filaS}>
                    @{p.username} · {plural(p.records, "disco", "discos")} · {plural(p.racks, "rack", "racks")}
                  </span>
                </span>
                <span className={s.filaB}>
                  {p.suspended ? (
                    <State tone="mal">Suspendida</State>
                  ) : (
                    p.verified && <State tone="ok">Verificada</State>
                  )}
                  <span className={s.soloAncho}>Desde el {day(p.createdAt)}</span>
                </span>
              </PanelLink>
            ))}
          </div>
        </section>
      )}
      {list.state === "ok" && (
        <Pages page={list.page} pages={list.pages} href={(page) => peopleHref({ ...filters, page })} />
      )}
    </Shell>
  );
}
