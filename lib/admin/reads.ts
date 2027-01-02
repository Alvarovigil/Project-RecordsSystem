import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Lo que comparten las lecturas del panel.
 *
 * Tres respuestas y nunca se confunden: lo que hay, que la tabla aún no está en
 * este servidor, o que no se ha podido leer. Un fallo que parezca un cero es
 * gente esperando sin que nadie lo sepa.
 *
 * Todo entra con la clave de servicio, que se salta la seguridad de la base a
 * propósito: moderar pide ver también lo privado. Quién llega hasta aquí lo
 * decide lib/admin/auth.ts.
 */
export type Unavailable = { state: "missing" } | { state: "failed" };
export type Count = { state: "ok"; n: number } | Unavailable;
export type Page<T> = { state: "ok"; items: T[]; total: number; page: number; pages: number } | Unavailable;

export type Db = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;
type DbError = { code?: string; message?: string };
type Counted = PromiseLike<{ count: number | null; error: DbError | null }>;
type Rows = PromiseLike<{ data: unknown; error: DbError | null }>;

export const PER_PAGE = 25;

export function unavailable(what: string, error: DbError): Unavailable {
  if (error.code === "PGRST205" || error.code === "42P01") return { state: "missing" };
  console.error(`panel, ${what}:`, error.code, error.message);
  return { state: "failed" };
}

/**
 * Cuántos hay. La consulta pide también una fila (`limit(1)`) y no solo el
 * número (`head`): sin cuerpo en la respuesta, el cliente de Supabase da una
 * tabla que no existe por buena.
 */
export async function countOf(what: string, query: Counted): Promise<Count> {
  const { count, error } = await query;
  if (error) return unavailable(what, error);
  if (count === null) return unavailable(what, { message: "sin número" });
  return { state: "ok", n: count };
}

/**
 * Una página. Primero cuántos hay: al resolver el último de una página, esa
 * página ya no existe, y pedirla sería un error.
 */
export async function pageOf<Row, T>(
  what: string,
  asked: number,
  count: Counted,
  rows: (from: number, to: number) => Rows,
  read: (rows: Row[]) => T[] | Promise<T[]>,
): Promise<Page<T>> {
  const c = await countOf(what, count);
  if (c.state !== "ok") return c;
  const pages = Math.max(1, Math.ceil(c.n / PER_PAGE));
  const page = Math.min(asked, pages);
  const { data, error } = await rows((page - 1) * PER_PAGE, page * PER_PAGE - 1);
  if (error) return unavailable(what, error);
  return { state: "ok", items: await read(data as Row[]), total: c.n, page, pages };
}

// ---- lo que llega de la dirección: lo que no se entiende, no filtra ---------
export type Get = (name: string) => unknown;

export function readPage(v: unknown): number {
  const n = Number(v);
  return typeof v === "string" && Number.isInteger(n) && n > 1 && n < 1e6 ? n : 1;
}

export function oneOf<T extends string>(v: unknown, options: Record<T, unknown>): T | null {
  return typeof v === "string" && Object.hasOwn(options, v) ? (v as T) : null;
}

export const readSearch = (v: unknown): string => (typeof v === "string" ? v.trim().slice(0, 80) : "");

/** La dirección de una vista. Lo que está vacío, o es la primera página, no se escribe. */
export function viewHref(path: string, params: Record<string, string | number | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v && v !== 1) q.set(k, String(v));
  return `${path}${q.size ? `?${q}` : ""}`;
}

/** Lo que se escribe en el buscador, buscado tal cual: «50%» es un 50 y un %. */
export const contains = (text: string): string => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

/** El mismo texto dentro de un `or`, donde comas y paréntesis separan condiciones. */
export const quoted = (pattern: string): string => `"${pattern.replace(/[\\"]/g, "\\$&")}"`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Un id, escrito de la única manera en que se compara. Postgres también lo
 * admite en mayúsculas o sin guiones: sin esto, la cuenta oficial con otra
 * letra dejaría de parecer la oficial y seguiría siendo ella.
 */
export function cleanId(v: unknown): string | null {
  const id = typeof v === "string" ? v.trim().toLowerCase() : "";
  return UUID.test(id) ? id : null;
}
