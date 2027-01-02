import RetryImg from "@/components/ui/RetryImg";
import { VISIBILITY } from "@/lib/visibility";
import type { Unavailable } from "@/lib/admin/reads";
import type { Rack } from "@/lib/admin/racks";
import { number } from "@/lib/admin/format";
import Icon from "./icons";
import PanelLink from "./PanelLink";
import s from "./panel.module.css";

export type Tone = "ok" | "toca" | "mal" | "curso" | "nada";

/** El color, en el punto; lo que significa, escrito. */
export function State({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={s.estado}>
      <span className={s.dot} data-e={tone} />
      {children}
    </span>
  );
}

const SEEN: Record<Rack["visibility"], Tone> = { public: "ok", unlisted: "curso", private: "nada" };
export const RackState = ({ seen }: { seen: Rack["visibility"] }) => (
  <State tone={SEEN[seen]}>{VISIBILITY[seen].short}</State>
);

export function Avatar({ name, url, big = false }: { name: string; url: string | null; big?: boolean }) {
  const letters = [...name].slice(0, 2).join("").toUpperCase();
  return (
    <span aria-hidden className={`${s.foto} ${big ? s.grande : ""}`}>
      {url ? <RetryImg src={url} alt="" loading="lazy" fallback={<>{letters}</>} /> : letters}
    </span>
  );
}

/** Lo primero de cada sección: la respuesta a por qué se ha venido, en una frase. */
export const Answer = ({ children }: { children: React.ReactNode }) => <p className={s.frase}>{children}</p>;

/** Un rótulo, y debajo una sola caja. */
export function Block({
  name,
  count,
  end,
  children,
}: {
  name: string;
  count?: number;
  end?: { href: string; name: string };
  children: React.ReactNode;
}) {
  return (
    <section className={s.sec}>
      <div className={s.secH}>
        <h2>{name}</h2>
        {count !== undefined && <span className={s.secN}>{number(count)}</span>}
        {end && (
          <PanelLink href={end.href} className={s.secFin}>
            {end.name}
          </PanelLink>
        )}
      </div>
      {children}
    </section>
  );
}

export function Empty({ name, children }: { name: string; children?: React.ReactNode }) {
  return (
    <div className={s.vacio}>
      <b>{name}</b>
      {children && <p>{children}</p>}
    </div>
  );
}

/** Nunca un vacío: que no se haya podido leer y que no haya nada son cosas distintas. */
export function Unread({ what, state }: { what: string; state: Unavailable["state"] }) {
  return state === "missing" ? (
    <Empty name="Aún no está activado">En este servidor falta crear la tabla de {what} en la base de datos.</Empty>
  ) : (
    <div role="alert">
      <Empty name={`No se han podido leer ${what}`}>La base de datos no ha contestado. Recarga la página en un momento.</Empty>
    </div>
  );
}

/** Filtros de una pregunta. Cada opción es una dirección. */
export function Choice<T extends string>({
  name,
  all,
  options,
  value,
  href,
}: {
  name: string;
  all: string;
  options: Record<T, string>;
  value: T | null;
  href: (value: T | null) => string;
}) {
  const entries: [T | null, string][] = [[null, all], ...(Object.entries(options) as [T, string][])];
  return (
    <nav aria-label={name} className={s.pills}>
      {entries.map(([v, label]) => (
        <PanelLink key={label} href={href(v)} current={v === value ? "true" : undefined}>
          {label}
        </PanelLink>
      ))}
    </nav>
  );
}

export function Search({
  action,
  label,
  value,
  keep,
}: {
  action: string;
  label: string;
  value: string;
  /** el filtro puesto, que buscar no debe quitar */
  keep: string | null;
}) {
  return (
    <form action={action} role="search" className={s.buscar}>
      <Icon name="search" />
      {keep && <input type="hidden" name="ver" value={keep} />}
      <input
        key={value}
        type="search"
        name="q"
        defaultValue={value}
        aria-label={label}
        placeholder={label}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        className={s.campo}
      />
    </form>
  );
}

export function Pages({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages < 2) return null;
  return (
    <nav aria-label="Páginas" className={s.paginas}>
      <span>
        {page > 1 && (
          <PanelLink href={href(page - 1)} className={`${s.btn} ${s.quieto}`}>
            Anterior
          </PanelLink>
        )}
      </span>
      <span>
        {number(page)} de {number(pages)}
      </span>
      <span>
        {page < pages && (
          <PanelLink href={href(page + 1)} className={`${s.btn} ${s.quieto}`}>
            Siguiente
          </PanelLink>
        )}
      </span>
    </nav>
  );
}

/** Un botón que cambia algo. Vuelve a `from`, con el resultado dicho. */
export function Act({
  action,
  id,
  from,
  tone,
  confirmed = false,
  children,
}: {
  action: string;
  id: string;
  from: string;
  tone?: "danger";
  confirmed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <form action="/api/admin/actions" method="post">
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="desde" value={from} />
      {confirmed && <input type="hidden" name="confirmado" value="si" />}
      <button className={`${s.btn} ${tone === "danger" ? s.peligro : ""}`}>{children}</button>
    </form>
  );
}

/** Lo que se confirma: primero se abre y se lee qué va a pasar. */
export function Confirm({ open, children }: { open: string; children: React.ReactNode }) {
  return (
    <details>
      <summary className={`${s.btn} ${s.peligro}`}>{open}</summary>
      <div className={s.confirma}>{children}</div>
    </details>
  );
}

/** Lo que se puede hacer con un rack, en su sección y en la ficha de su dueño. */
export function RackActions({ rack, from }: { rack: Rack; from: string }) {
  const hidden = rack.visibility === "private";
  return (
    <>
      <div className={s.botones}>
        {!hidden && (
          <a
            href={`/u/${rack.owner.username}/${rack.slug}`}
            target="_blank"
            rel="noreferrer"
            className={s.btn}
          >
            Ver en Rackr
            <Icon name="out" />
          </a>
        )}
        {!hidden && (
          <Act action="hide-rack" id={rack.id} from={from}>
            Ocultar
          </Act>
        )}
        <Confirm open="Borrar…">
          <p>
            Vas a borrar el rack <b>{rack.title}</b>, de <b>@{rack.owner.username}</b>. No se puede deshacer. Los discos
            que tuviera en su colección siguen ahí.
          </p>
          <Act action="delete-rack" id={rack.id} from={from} tone="danger" confirmed>
            Borrar este rack
          </Act>
        </Confirm>
      </div>
      <p className={s.nota}>
        {hidden
          ? "Es privado: solo lo ve su dueño, y puede volver a publicarlo."
          : "Ocultarlo lo hace privado. Su dueño puede volver a publicarlo."}
      </p>
    </>
  );
}
