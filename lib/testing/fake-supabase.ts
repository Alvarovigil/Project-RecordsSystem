import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Una base de datos de mentira para probar `lib/data/supabase.ts`.
 *
 * Solo lo que ese fichero usa, y con las cuatro cosas de la de verdad que nos
 * han costado un disgusto:
 *
 *  - una columna uuid no acepta un slug (22P02);
 *  - las claves únicas se quejan (23505);
 *  - una escritura que la seguridad no permite NO da error: no toca ninguna
 *    fila, y hay que preguntar cuántas ha tocado;
 *  - leer devuelve mil filas como mucho, sin avisar de que hay más;
 *  - cualquier consulta puede fallar a medias (`failOn`).
 *
 * No la usa la app: es de las pruebas.
 */
type Row = Record<string, any>;
export type Op = "select" | "insert" | "update" | "delete" | "upsert" | "rpc";
type Err = { message: string; code?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const UNIQUE: Record<string, string[][]> = {
  profile_picks: [["user_id", "position"], ["user_id", "release_id"]],
  list_items: [["list_id", "release_id"]],
  follows: [["follower_id", "following_id"]],
  list_follows: [["user_id", "list_id"]],
  copies: [["user_id", "release_id"]],
  releases: [["slug"], ["discogs_id"]],
  lists: [["owner_id", "slug"]],
  list_collaborators: [["list_id", "user_id"]],
};

export function fakeSupabase(userId: string, tables: Record<string, Row[]>) {
  const log: { table: string; op: Op }[] = [];
  let failing: (table: string, op: Op, nth: number) => Err | null = () => null;
  /** tablas donde la seguridad no deja escribir: cero filas, ningún error */
  const readOnly = new Set<string>();
  const rpcs: Record<string, (args: Row) => unknown> = {};

  const failure = (table: string, op: Op) => {
    log.push({ table, op });
    return failing(table, op, log.filter((l) => l.table === table && l.op === op).length);
  };

  function from(table: string) {
    const rows = () => (tables[table] ??= []);
    let op: Op = "select";
    let payload: Row[] = [];
    let columns = "*";
    let wantsRows = true;
    let onConflict: string[] | null = null;
    let ignoreDuplicates = false;
    let one: "no" | "single" | "maybe" = "no";
    const order: string[] = [];
    let span: [number, number] = [0, Infinity];
    const filters: ((r: Row) => boolean)[] = [];
    let bad: Err | null = null;

    const typed = (col: string, value: unknown) => {
      if ((col === "id" || col.endsWith("_id")) && col !== "discogs_id" && typeof value === "string" && !UUID.test(value))
        bad = { code: "22P02", message: `invalid input syntax for type uuid: "${value}"` };
    };
    const clash = (row: Row, among: Row[]) =>
      (UNIQUE[table] ?? []).some((cols) =>
        among.some((r) => r !== row && cols.every((c) => r[c] != null && r[c] === row[c])),
      );

    const run = (): { data: any; error: Err | null; count: number | null } => {
      const error = failure(table, op) ?? bad;
      if (error) return { data: null, error, count: null };
      const hit = rows().filter((r) => filters.every((f) => f(r)));
      let out: Row[] = [];
      if (op === "select") out = hit;
      else if (readOnly.has(table)) {
        if (op === "insert" || op === "upsert")
          return { data: null, count: null, error: { code: "42501", message: "row-level security" } };
      } else if (op === "update") {
        hit.forEach((r) => Object.assign(r, payload[0]));
        out = hit;
      } else if (op === "delete") {
        tables[table] = rows().filter((r) => !hit.includes(r));
        out = hit;
      } else {
        // una sentencia entra entera o no entra
        const draft = rows().map((r) => ({ ...r }));
        for (const p of payload) {
          const same = onConflict && draft.find((r) => onConflict!.every((c) => r[c] === p[c]));
          if (same && ignoreDuplicates) continue;
          const row = same ? Object.assign(same, p) : { ...p };
          if (!same) draft.push(row);
          if (clash(row, draft))
            return { data: null, count: null, error: { code: "23505", message: "duplicate key value" } };
          out.push(row);
        }
        tables[table] = draft;
      }
      const count = out.length;
      if (order.length)
        out = [...out].sort((a, b) => {
          const by = order.find((c) => a[c] !== b[c]);
          return by ? (a[by] > b[by] ? 1 : -1) : 0;
        });
      // la de verdad nunca devuelve más de mil filas de una vez, y no lo dice
      if (op === "select") out = out.slice(span[0], Math.min(span[1] + 1, span[0] + 1000));
      if (op !== "select" && !wantsRows) return { data: null, error: null, count };
      if (columns.includes("releases!inner"))
        out = out.map((r) => ({ ...r, releases: tables.releases?.find((x) => x.id === r.release_id) }));
      if (one === "no") return { data: out.map((r) => ({ ...r })), error: null, count };
      if (!out.length && one === "single")
        return { data: null, count, error: { code: "PGRST116", message: "0 rows" } };
      return { data: out[0] ? { ...out[0] } : null, error: null, count };
    };

    const write = (kind: Op, value?: Row | Row[]) => {
      op = kind;
      wantsRows = false;
      payload = value === undefined ? [] : Array.isArray(value) ? value : [value];
      payload.forEach((p) => Object.entries(p).forEach(([k, v]) => typed(k, v)));
      return q;
    };
    const q: any = {
      select: (cols = "*") => ((columns = cols), (wantsRows = true), q),
      insert: (v: Row | Row[]) => write("insert", v),
      update: (v: Row) => write("update", v),
      delete: () => write("delete"),
      upsert: (v: Row | Row[], o: { onConflict?: string; ignoreDuplicates?: boolean } = {}) => {
        onConflict = o.onConflict?.split(",") ?? null;
        ignoreDuplicates = Boolean(o.ignoreDuplicates);
        return write("upsert", v);
      },
      eq: (c: string, v: unknown) => (typed(c, v), filters.push((r) => r[c] === v), q),
      neq: (c: string, v: unknown) => (typed(c, v), filters.push((r) => r[c] !== v), q),
      is: (c: string, v: unknown) => (filters.push((r) => (r[c] ?? null) === v), q),
      in: (c: string, vs: unknown[]) => (vs.forEach((v) => typed(c, v)), filters.push((r) => vs.includes(r[c])), q),
      order: (c: string) => (order.push(c), q),
      range: (a: number, b: number) => ((span = [a, b]), q),
      limit: () => q,
      single: () => ((one = "single"), q),
      maybeSingle: () => ((one = "maybe"), q),
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
        Promise.resolve().then(run).then(ok, ko),
    };
    return q;
  }

  const client = {
    from,
    auth: {
      getUser: async () => ({ data: { user: { id: userId } }, error: null }),
      getSession: async () => ({ data: { session: { user: { id: userId } } }, error: null }),
    },
    rpc: (name: string, args: Row) => {
      let span: [number, number] = [0, Infinity];
      // una función que devuelve filas también se ordena y se lee por páginas
      const q: any = {
        select: () => q,
        order: () => q,
        range: (a: number, b: number) => ((span = [a, b]), q),
        then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
          Promise.resolve()
            .then(() => call(name, args))
            .then((r) => (Array.isArray(r.data) ? { ...r, data: r.data.slice(span[0], span[1] + 1) } : r))
            .then(ok, ko),
      };
      return q;
    },
  } as unknown as SupabaseClient;

  function call(name: string, args: Row): { data: unknown; error: Err | null } {
    const error = failure(name, "rpc");
    if (error) return { data: null, error };
    if (!rpcs[name])
      return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
    return { data: rpcs[name](args), error: null };
  }

  return {
    client,
    log,
    readOnly,
    rpcs,
    rows: (table: string) => tables[table] ?? [],
    /** `nth` cuenta desde 1 las veces que se ha hecho eso en esa tabla */
    failOn: (f: (table: string, op: Op, nth: number) => boolean) => {
      failing = (t, o, n) => (f(t, o, n) ? { message: "TypeError: Failed to fetch" } : null);
    },
  };
}
