import Link from "next/link";
import { isAdminRequest } from "@/lib/admin/auth";
import { number } from "@/lib/admin/format";
import { readNotice } from "@/lib/admin/notices";
import type { Count } from "@/lib/admin/reads";
import { countOpenReports } from "@/lib/admin/reports";
import { countOpenTickets } from "@/lib/admin/tickets";
import { SITE_NAME } from "@/lib/site";
import Icon, { type IconName } from "./icons";
import Notice from "./Notice";
import PanelLink from "./PanelLink";
import s from "./panel.module.css";

const SECTIONS = [
  { id: "inicio", name: "Inicio", href: "/admin", icon: "home" },
  { id: "mensajes", name: "Mensajes", href: "/admin/mensajes", icon: "inbox" },
  { id: "denuncias", name: "Denuncias", href: "/admin/denuncias", icon: "flag" },
  { id: "personas", name: "Personas", href: "/admin/personas", icon: "people" },
  { id: "racks", name: "Racks", href: "/admin/racks", icon: "racks" },
] as const satisfies { id: string; name: string; href: string; icon: IconName }[];
export type Section = (typeof SECTIONS)[number]["id"];

export type Params = Record<string, string | string[] | undefined>;

/**
 * El armazón de cada página del panel. No comprueba quién entra: eso lo hace
 * cada página antes de leer nada.
 */
export default async function Shell({
  section,
  title,
  back,
  wide = false,
  params,
  children,
}: {
  section: Section;
  title: string;
  back?: { href: string; name: string };
  wide?: boolean;
  /** lo que lleva la dirección, por si se vuelve de una acción */
  params: Params;
  children: React.ReactNode;
}) {
  const [tickets, reports, byPassword] = await Promise.all([countOpenTickets(), countOpenReports(), isAdminRequest()]);
  const pending: Partial<Record<Section, Count>> = { mensajes: tickets, denuncias: reports };
  const notice = readNotice((name) => params[name]);

  const links = SECTIONS.map(({ id, name, href, icon }) => {
    const count = pending[id];
    // que no se sepa cuántos hay también se enseña: un hueco parecería un cero
    const badge = count?.state === "failed" ? "?" : count?.state === "ok" && count.n > 0 ? number(count.n) : null;
    const spoken = badge === "?" ? ", no se sabe cuántos hay pendientes" : badge ? `, ${badge} sin resolver` : "";
    return (
      <PanelLink
        key={id}
        href={href}
        label={`${name}${spoken}`}
        current={id === section ? (back ? "true" : "page") : undefined}
      >
        <Icon name={icon} />
        <span>{name}</span>
        {badge && (
          <span className={s.n}>
            <span className={s.dot} data-e="toca" />
            {badge}
          </span>
        )}
      </PanelLink>
    );
  });

  // quien entra con su cuenta no tiene de dónde salir: seguiría dentro
  const leave = byPassword && (
    <form action="/api/admin/login" method="post">
      <input type="hidden" name="logout" value="1" />
      <button className={s.salir}>Salir</button>
    </form>
  );

  return (
    <div className={s.app}>
      <aside className={s.side}>
        <Brand />
        <nav aria-label="Secciones" className={s.nav}>
          {links}
        </nav>
        <div className={s.pie}>
          <Link href="/coleccion" prefetch={false}>
            <Icon name="left" />
            Volver a Rackr
          </Link>
          {leave}
        </div>
      </aside>

      <main className={`${s.main} ${wide ? s.trabajo : s.lectura}`}>
        <header className={s.head}>
          <div className={s.headIn}>
            {back && (
              <PanelLink href={back.href} className={s.volver}>
                <Icon name="left" />
                {back.name}
              </PanelLink>
            )}
            <h1>{title}</h1>
            {/* en todas las pantallas: la app instalada no tiene botón de atrás */}
            <div className={`${s.acciones} ${s.soloMovil}`}>
              {section === "inicio" && byPassword && (
                <form action="/api/admin/login" method="post">
                  <input type="hidden" name="logout" value="1" />
                  <button className={`${s.btn} ${s.quieto}`}>Salir</button>
                </form>
              )}
              <Link href="/coleccion" prefetch={false} className={s.btn}>
                Volver a Rackr
              </Link>
            </div>
          </div>
        </header>
        <div className={s.cuerpo}>
          {notice && <Notice key={notice.text} {...notice} />}
          {children}
        </div>
      </main>

      <nav aria-label="Secciones" className={s.tabbar}>
        {links}
      </nav>
    </div>
  );
}

export function Brand() {
  return (
    <div className={s.marca}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt={SITE_NAME} />
      Panel
    </div>
  );
}
