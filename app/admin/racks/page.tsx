import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { day, plural } from "@/lib/admin/format";
import { adminLoginHref } from "@/lib/admin/next";
import { RACK_VISIBILITY, listRacks, racksHref, readRackFilters, type RackFilters } from "@/lib/admin/racks";
import Icon from "../_panel/icons";
import PanelLink from "../_panel/PanelLink";
import Shell, { type Params } from "../_panel/Shell";
import { Answer, Choice, Empty, Pages, RackActions, RackState, Search, Unread } from "../_panel/pieces";
import s from "../_panel/panel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Racks" };

const SEEN = { publicos: "que ve cualquiera", enlace: "que solo se ven con el enlace", privados: "que solo ve su dueño" };

export default async function AdminRacks(props: { searchParams: Promise<Params> }) {
  const params = await props.searchParams;
  const asked = readRackFilters((name) => params[name]);
  if (!(await isAdmin())) redirect(adminLoginHref(racksHref(asked)));

  const list = await listRacks(asked);
  const filters: RackFilters = { ...asked, page: list.state === "ok" ? list.page : 1 };

  return (
    <Shell section="racks" title="Racks" wide params={params}>
      {list.state === "ok" && list.total > 0 && (
        <Answer>
          {!(filters.search || filters.seen) ? "Hay" : list.total === 1 ? "Sale" : "Salen"} <b>{plural(list.total, "rack", "racks")}</b>
          {!filters.search && !filters.seen && ", con los de Rackr Club"}
          {filters.seen && ` ${SEEN[filters.seen]}`}
          {filters.search && ` buscando «${filters.search}»`}. Las colecciones y los deseos no cuentan aquí.
        </Answer>
      )}
      <div className={s.filtros}>
        <Search action="/admin/racks" label="Buscar por título" value={filters.search} keep={filters.seen} />
        <Choice
          name="Quién los ve"
          all="Todos"
          options={RACK_VISIBILITY}
          value={filters.seen}
          href={(seen) => racksHref({ ...filters, seen, page: 1 })}
        />
      </div>
      {list.state !== "ok" ? (
        <Unread what="los racks" state={list.state} />
      ) : list.total === 0 ? (
        filters.search || filters.seen ? (
          <Empty name="Ninguno con estos filtros">Prueba con otro título o quita el filtro.</Empty>
        ) : (
          <Empty name="Todavía no hay racks">Cuando alguien haga uno, saldrá aquí.</Empty>
        )
      ) : (
        <section className={s.sec}>
          <div className={s.lista}>
            {list.items.map((r) => (
              <details key={r.id}>
                <summary className={s.fila}>
                  <span className={s.filaA}>
                    <span className={s.filaT}>{r.title}</span>
                    <span className={s.filaS}>
                      @{r.owner.username} · {plural(r.records, "disco", "discos")} · {day(r.createdAt)}
                    </span>
                  </span>
                  <span className={s.filaB}>
                    <RackState seen={r.visibility} />
                    <Icon name="right" className={s.chev} />
                  </span>
                </summary>
                <div className={s.dentro}>
                  <p>
                    De{" "}
                    <PanelLink href={`/admin/u/${r.owner.id}`} className={s.enlace}>
                      @{r.owner.username}
                    </PanelLink>
                  </p>
                  <RackActions rack={r} from={racksHref(filters)} />
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
      {list.state === "ok" && (
        <Pages page={list.page} pages={list.pages} href={(page) => racksHref({ ...filters, page })} />
      )}
    </Shell>
  );
}
