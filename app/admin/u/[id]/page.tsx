import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import RetryImg from "@/components/ui/RetryImg";
import { isAdmin } from "@/lib/admin/auth";
import { day, moment, number, plural } from "@/lib/admin/format";
import { adminLoginHref } from "@/lib/admin/next";
import { SOME, getPerson, type PersonFile } from "@/lib/admin/people";
import type { Count } from "@/lib/admin/reads";
import Icon from "../../_panel/icons";
import PanelLink from "../../_panel/PanelLink";
import Shell, { type Params } from "../../_panel/Shell";
import { Act, Avatar, Block, Confirm, RackActions, RackState, State, Unread } from "../../_panel/pieces";
import s from "../../_panel/panel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ficha" };

const PEOPLE = { href: "/admin/personas", name: "Personas" };

export default async function AdminPerson(
  props: {
    params: Promise<{ id: string }>;
    searchParams: Promise<Params>;
  }
) {
  const params = await props.searchParams;
  const { id } = await props.params;
  const from = `/admin/u/${encodeURIComponent(id)}`;
  if (!(await isAdmin())) redirect(adminLoginHref(from));

  const found = await getPerson(id);
  if (!found) notFound();
  if (found.state !== "ok")
    return (
      <Shell section="personas" title="Ficha" back={PEOPLE} params={params}>
        <Unread what="los datos de esta cuenta" state={found.state} />
      </Shell>
    );

  const p = found.person;
  return (
    <Shell section="personas" title="Ficha" back={PEOPLE} params={params}>
      <div className={s.quien}>
        <Avatar name={p.displayName} url={p.avatarUrl} big />
        <div>
          <h2>{p.displayName}</h2>
          <p className={s.linea}>
            <span>@{p.username}</span>
            {p.official && <State tone="curso">Cuenta oficial</State>}
            {p.verified && <State tone="ok">Verificada</State>}
            {p.account?.suspended && <State tone="mal">Suspendida</State>}
          </p>
        </div>
      </div>

      {p.openReports.state === "ok" && p.openReports.n > 0 && (
        <p className={s.sangria}>
          <State tone="toca">
            <PanelLink href="/admin/denuncias?estado=abiertas" className={s.enlace}>
              Tiene {plural(p.openReports.n, "denuncia abierta", "denuncias abiertas")}
            </PanelLink>
          </State>
        </p>
      )}

      <dl className={s.cifras}>
        <Figure name="En su colección" value={p.records === null ? null : plural(p.records, "disco", "discos")} />
        <Figure name="Racks" value={p.racks && number(p.racks.length)} />
        <Figure name="Seguidores" value={said(p.followers.count)} />
        <Figure name="Sigue a" value={said(p.following.count)} />
      </dl>

      <Block name="Cuenta">
        {!p.account && (
          <p role="alert" className={`${s.nota} ${s.sangria} ${s.mal}`}>
            No se han podido leer el correo ni el estado de la cuenta. Recarga la página.
          </p>
        )}
        <dl className={s.lista}>
          {p.account && (
            <>
              <Pair name="Correo">{p.account.email ?? "No tiene"}</Pair>
              <Pair name="Entra con">{p.account.provider ? (PROVIDER[p.account.provider] ?? p.account.provider) : "No se sabe"}</Pair>
              <Pair name="Última entrada">{p.account.lastSignInAt ? moment(p.account.lastSignInAt) : "Nunca ha entrado"}</Pair>
              <Pair name="Estado">
                {p.account.suspended ? "Suspendida" : p.account.confirmed ? "Activa" : "Sin confirmar el correo"}
              </Pair>
            </>
          )}
          <Pair name="Desde">{day(p.createdAt)}</Pair>
          {p.bio && <Pair name="Su texto">{p.bio}</Pair>}
        </dl>
        <div className={`${s.botones} ${s.sangria}`}>
          <a href={`/u/${p.username}`} target="_blank" rel="noreferrer" className={s.btn}>
            Ver su perfil
            <Icon name="out" />
          </a>
          <Act action={p.verified ? "unverify-user" : "verify-user"} id={p.id} from={from}>
            {p.verified ? "Quitar la verificación" : "Verificar"}
          </Act>
        </div>
      </Block>

      <Block name="Racks" count={p.racks?.length}>
        {!p.racks ? (
          <Unread what="sus racks" state="failed" />
        ) : p.racks.length === 0 ? (
          <p className={`${s.nota} ${s.sangria}`}>No ha hecho ninguno.</p>
        ) : (
          <div className={s.lista}>
            {p.racks.map((r) => (
              <details key={r.id}>
                <summary className={s.fila}>
                  <span className={s.filaA}>
                    <span className={s.filaT}>{r.title}</span>
                    <span className={s.filaS}>
                      {plural(r.records, "disco", "discos")} · {day(r.createdAt)}
                    </span>
                  </span>
                  <span className={s.filaB}>
                    <RackState seen={r.visibility} />
                    <Icon name="right" className={s.chev} />
                  </span>
                </summary>
                <div className={s.dentro}>
                  {r.covers.length > 0 && (
                    <ul aria-hidden className={s.portadas}>
                      {r.covers.map((c) => (
                        <li key={c.slug}>{c.url && <RetryImg src={c.url} alt="" loading="lazy" />}</li>
                      ))}
                    </ul>
                  )}
                  <RackActions rack={r} from={from} />
                </div>
              </details>
            ))}
          </div>
        )}
      </Block>

      <Block name="A quién conoce">
        <div className={s.lista}>
          <Names name="Le siguen" who={p.followers} />
          <Names name="Sigue a" who={p.following} />
        </div>
      </Block>

      <Danger person={p} from={from} />
    </Shell>
  );
}

const PROVIDER: Record<string, string> = { email: "Correo", google: "Google", apple: "Apple" };

const said = (c: Count) => (c.state === "ok" ? number(c.n) : null);

function Figure({ name, value }: { name: string; value: string | null }) {
  return (
    <div className={s.cifra}>
      <dt>{name}</dt>
      <dd>{value ?? "—"}</dd>
      {value === null && <dd>No se ha podido leer</dd>}
    </div>
  );
}

function Pair({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className={s.par}>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Names({ name, who }: { name: string; who: PersonFile["followers"] }) {
  return (
    <details>
      <summary className={s.fila}>
        <span className={s.filaT}>{name}</span>
        <span className={s.filaB}>
          {said(who.count) ?? "No se ha podido leer"}
          <Icon name="right" className={s.chev} />
        </span>
      </summary>
      <div className={s.dentro}>
        {who.some.length > 0 ? (
          <p className={s.nombres}>
            {who.some.map((f) => (
              <PanelLink key={f.id} href={`/admin/u/${f.id}`} className={s.enlace}>
                @{f.username}
              </PanelLink>
            ))}
          </p>
        ) : (
          <p className={s.nota}>{who.count.state === "ok" ? "Nadie todavía." : "Recarga la página."}</p>
        )}
        {who.count.state === "ok" && who.count.n > SOME && (
          <p className={s.nota}>Solo salen los {SOME} últimos.</p>
        )}
      </div>
    </details>
  );
}

/** Aparte y al final: lo que deja a alguien fuera, o lo borra. */
function Danger({ person: p, from }: { person: PersonFile; from: string }) {
  if (p.official)
    return (
      <Block name="Suspender o borrar">
        <p className={`${s.nota} ${s.sangria}`}>Es la cuenta de Rackr Club: no se puede suspender ni borrar.</p>
      </Block>
    );
  const lost = [
    p.records !== null && `su colección de ${plural(p.records, "disco", "discos")}`,
    p.racks && plural(p.racks.length, "rack", "racks"),
  ].filter(Boolean);
  return (
    <Block name="Suspender o borrar">
      <div className={`${s.botones} ${s.sangria}`}>
        {p.account?.suspended ? (
          <Act action="unsuspend-user" id={p.id} from={from}>
            Reactivar la cuenta
          </Act>
        ) : (
          <Confirm open="Suspender…">
            <p>
              Vas a suspender a <b>{p.displayName}</b> (<b>@{p.username}</b>). No podrá volver a entrar hasta que la
              reactives. No se borra nada, y su perfil y sus racks públicos se seguirán viendo.
            </p>
            <Act action="suspend-user" id={p.id} from={from} tone="danger" confirmed>
              Suspender esta cuenta
            </Act>
          </Confirm>
        )}
        <Confirm open="Borrar la cuenta…">
          <p>
            Vas a borrar a <b>{p.displayName}</b> (<b>@{p.username}</b>): su perfil, {lost.length > 0 && `${lost.join(", ")}, `}
            sus mensajes y a quién sigue. No se puede deshacer.
          </p>
          <form action="/api/admin/actions" method="post" className={s.sec}>
            <input type="hidden" name="action" value="delete-user" />
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="desde" value={from} />
            <div>
              <label htmlFor="confirm" className={s.etiqueta}>
                Escribe <b>{p.username}</b> para confirmarlo
              </label>
              <input
                id="confirm"
                name="confirm"
                required
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className={s.campo}
              />
            </div>
            <button className={`${s.btn} ${s.peligro}`}>Borrar para siempre</button>
          </form>
        </Confirm>
      </div>
    </Block>
  );
}
