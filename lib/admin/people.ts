import { isOfficial } from "@/lib/official";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { Rack } from "./racks";
import {
  cleanId, contains, countOf, oneOf, pageOf, quoted, readPage, readSearch, unavailable, viewHref,
  type Count, type Db, type Get, type Page, type Unavailable,
} from "./reads";

export const PEOPLE_VIEWS = { verificadas: "Verificadas", suspendidas: "Suspendidas" } as const;

export type PeopleFilters = { search: string; view: keyof typeof PEOPLE_VIEWS | null; page: number };

export function readPeopleFilters(get: Get): PeopleFilters {
  return { search: readSearch(get("q")), view: oneOf(get("ver"), PEOPLE_VIEWS), page: readPage(get("pagina")) };
}

export const peopleHref = ({ search, view, page }: PeopleFilters) =>
  viewHref("/admin/personas", { q: search, ver: view, pagina: page });

export type Person = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: string;
  verified: boolean;
  /** null: no se ha podido mirar */
  suspended: boolean | null;
  /** los discos de su colección; lo que tenga en racks ya está ahí */
  records: number;
  racks: number;
};

const inForce = (until: unknown): string | null =>
  // Supabase pone una fecha lejana; una pasada es una suspensión que ya acabó
  typeof until === "string" && new Date(until) > new Date() ? until : null;

/**
 * Quién está suspendido. Lo sabe el servicio de cuentas, no la base de datos, y
 * no deja preguntar solo por ellos: se repasan todas. `null` si no se ha podido,
 * o si son tantas que habría que hacerlo de otra manera.
 */
async function suspendedIds(sb: Db): Promise<Set<string> | null> {
  const ids = new Set<string>();
  const perPage = 1000;
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage });
    if (error) {
      console.error("panel, cuentas suspendidas:", error.code, error.message);
      return null;
    }
    for (const u of data.users) if (inForce(u.banned_until)) ids.add(u.id);
    if (data.users.length < perPage) return ids;
  }
  return null;
}

export async function listPeople({ search, view, page }: PeopleFilters): Promise<Page<Person>> {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };
  const suspended = await suspendedIds(sb);
  if (view === "suspendidas" && !suspended) return { state: "failed" };

  const which = (columns: string) => {
    let q = sb.from("profiles").select(columns, { count: "exact" });
    if (search) {
      // «@vera» es como se escribe un usuario, y el usuario se guarda sin arroba
      const like = quoted(contains(search.replace(/^@/, "")));
      q = q.or(`username.ilike.${like},display_name.ilike.${like}`);
    }
    if (view === "verificadas") q = q.eq("verified", true);
    if (view === "suspendidas") q = q.in("id", [...suspended!]);
    return q;
  };
  return pageOf<any, Person>(
    "personas",
    page,
    which("id").limit(1),
    (from, to) =>
      // `!owner_id`: las suyas; entre personas y listas hay más relaciones (seguirlas, compartirlas)
      which("id, username, display_name, avatar_url, created_at, verified, lists!owner_id(kind, item_count)")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    (rows) =>
      rows.map((p) => ({
        id: p.id,
        username: p.username,
        displayName: p.display_name || p.username,
        avatarUrl: p.avatar_url,
        createdAt: p.created_at,
        verified: p.verified,
        suspended: suspended ? suspended.has(p.id) : null,
        records: p.lists.filter((l: any) => l.kind === "collection").reduce((n: number, l: any) => n + l.item_count, 0),
        racks: p.lists.filter((l: any) => l.kind === "custom").length,
      })),
  );
}

/** Las últimas en llegar, para el inicio. */
export async function latestPeople(): Promise<
  { state: "ok"; items: Pick<Person, "id" | "username" | "displayName" | "avatarUrl" | "createdAt">[] } | Unavailable
> {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };
  const { data, error } = await sb
    .from("profiles")
    .select("id, username, display_name, avatar_url, created_at")
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) return unavailable("últimas personas", error);
  return {
    state: "ok",
    items: data.map((p) => ({
      id: p.id,
      username: p.username,
      displayName: p.display_name || p.username,
      avatarUrl: p.avatar_url,
      createdAt: p.created_at,
    })),
  };
}

// ---- la ficha -------------------------------------------------------------
/**
 * La cuenta que hay detrás del perfil: el correo con el que se abrió, cuándo
 * volvió por última vez y si está suspendida. Lo que hace falta para contestar.
 */
export type Account = {
  email: string | null;
  provider: string | null;
  confirmed: boolean;
  lastSignInAt: string | null;
  suspended: boolean;
};

async function readAccount(sb: Db, id: string): Promise<Account | null> {
  const { data, error } = await sb.auth.admin.getUserById(id);
  if (error || !data.user) {
    console.error("panel, leer una cuenta:", error?.code, error?.message);
    return null;
  }
  const u = data.user;
  return {
    email: u.email || null,
    provider: (u.app_metadata?.provider as string) ?? null,
    confirmed: Boolean(u.email_confirmed_at ?? u.confirmed_at),
    lastSignInAt: u.last_sign_in_at ?? null,
    suspended: inForce(u.banned_until) !== null,
  };
}

export type PersonRack = Rack & { covers: { slug: string; url: string | null }[] };
type Follower = { id: string; username: string };

export type PersonFile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  createdAt: string;
  verified: boolean;
  official: boolean;
  /** null: no se ha podido leer */
  account: Account | null;
  records: number | null;
  racks: PersonRack[] | null;
  followers: { count: Count; some: Follower[] };
  following: { count: Count; some: Follower[] };
  openReports: Count;
};

const COVERS = 8;
export const SOME = 50;

/** `null`: no hay nadie con ese id. */
export async function getPerson(raw: string): Promise<{ state: "ok"; person: PersonFile } | Unavailable | null> {
  const id = cleanId(raw);
  if (!id) return null;
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };

  const { data: p, error } = await sb
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio, created_at, verified")
    .eq("id", id)
    .maybeSingle();
  if (error) return unavailable("una ficha", error);
  if (!p) return null;

  const follows = async (mine: "follower_id" | "following_id", theirs: "follower_id" | "following_id") => {
    const { data, count, error } = await sb
      .from("follows")
      .select(`who:profiles!follows_${theirs}_fkey(id, username)`, { count: "exact" })
      .eq(mine, id)
      .order("created_at", { ascending: false })
      .limit(SOME);
    return {
      count: await countOf("seguidores", Promise.resolve({ count, error })),
      some: ((data ?? []) as any[]).flatMap((f) => (f.who ? [f.who as Follower] : [])),
    };
  };

  const [account, lists, followers, following, openReports] = await Promise.all([
    readAccount(sb, id),
    sb
      .from("lists")
      .select("id, title, slug, kind, visibility, item_count, created_at, list_items(added_at, releases(slug, cover_url))")
      .eq("owner_id", id)
      .order("position")
      // unas pocas de cada uno, y no las primeras de todos: con un tope común,
      // un rack lleno podía parecer vacío
      .order("added_at", { referencedTable: "list_items", ascending: false })
      .limit(COVERS, { referencedTable: "list_items" }),
    follows("following_id", "follower_id"),
    follows("follower_id", "following_id"),
    countOf(
      "denuncias de una cuenta",
      sb.from("reports").select("id", { count: "exact" }).eq("owner_id", id).is("resolved_at", null).limit(1),
    ),
  ]);
  if (lists.error) unavailable("racks de una ficha", lists.error);
  const all = lists.error ? null : (lists.data as any[]);

  return {
    state: "ok",
    person: {
      id: p.id,
      username: p.username,
      displayName: p.display_name || p.username,
      avatarUrl: p.avatar_url,
      bio: p.bio,
      createdAt: p.created_at,
      verified: p.verified,
      official: isOfficial(p.id),
      account,
      records: all && all.filter((l) => l.kind === "collection").reduce((n, l) => n + l.item_count, 0),
      racks:
        all &&
        all
          .filter((l) => l.kind === "custom")
          .map((l) => ({
            id: l.id,
            title: l.title,
            slug: l.slug,
            visibility: l.visibility,
            records: l.item_count,
            createdAt: l.created_at,
            owner: { id: p.id, username: p.username },
            covers: l.list_items.flatMap((i: any) =>
              i.releases ? [{ slug: i.releases.slug, url: i.releases.cover_url }] : [],
            ),
          })),
      followers,
      following,
      openReports,
    },
  };
}

// ---- lo que se le puede hacer a una cuenta ----------------------------------
/** `official`: la de Rackr Club, que no se suspende ni se borra. */
export type Outcome = "ok" | "failed" | "official";

/**
 * Se da y se quita a mano, y solo desde aquí: la columna no la puede escribir
 * nadie más, así que una cuenta no se verifica sola.
 */
export async function setVerified(id: string, verified: boolean): Promise<Outcome> {
  const sb = getSupabaseAdminClient();
  if (!sb) return "failed";
  const { data, error } = await sb.from("profiles").update({ verified }).eq("id", id).select("id");
  if (error) console.error("panel, verificar:", error.code, error.message);
  return !error && data.length === 1 ? "ok" : "failed";
}

/** Suspender no borra nada y se deshace. Se vuelve a leer la cuenta: solo vale lo que diga ella. */
export async function setSuspended(raw: string, suspended: boolean): Promise<Outcome> {
  const id = cleanId(raw);
  if (!id) return "failed";
  if (suspended && isOfficial(id)) return "official";
  const sb = getSupabaseAdminClient();
  if (!sb) return "failed";
  const { error } = await sb.auth.admin.updateUserById(id, {
    // cien años: la manera de Supabase de decir «hasta que alguien la levante»
    ban_duration: suspended ? "876000h" : "none",
  });
  if (error) {
    console.error("panel, suspender o reactivar:", error.code, error.message);
    return "failed";
  }
  const now = await readAccount(sb, id);
  return now?.suspended === suspended ? "ok" : "failed";
}

/**
 * Borra la cuenta y, con ella, su perfil, sus racks, su colección y a quién
 * sigue. No tiene vuelta atrás: el nombre escrito tiene que ser el suyo, y se
 * comprueba aquí porque en el navegador se podría saltar.
 */
export async function deletePerson(raw: string, typed: string): Promise<Outcome | "mismatch"> {
  const id = cleanId(raw);
  if (!id) return "failed";
  if (isOfficial(id)) return "official";
  const sb = getSupabaseAdminClient();
  if (!sb) return "failed";
  const who = () => sb.from("profiles").select("username").eq("id", id).maybeSingle();

  const before = await who();
  if (before.error || !before.data) return "failed";
  const name = typed.trim().replace(/^@/, "").toLowerCase();
  if (name !== String(before.data.username).toLowerCase()) return "mismatch";

  const { error } = await sb.auth.admin.deleteUser(id);
  if (error) {
    console.error("panel, borrar una cuenta:", error.code, error.message);
    return "failed";
  }
  const after = await who();
  return !after.error && !after.data ? "ok" : "failed";
}
