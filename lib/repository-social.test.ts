/**
 * Lo nuevo entre personas, visto desde la app: sin su migración se esconde y no
 * estropea lo de siempre, y lo que conteste la base de datos llega en palabras.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseRepository } from "./data/supabase";

type Answer = { data: unknown; error: { code: string; message: string } | null };
const ME = "00000000-0000-4000-8000-000000000001";

function db(tables: Record<string, Answer>, rpcs: Record<string, Answer> = {}) {
  const asked: string[] = [];
  const sb = {
    auth: {
      getUser: async () => ({ data: { user: { id: ME } }, error: null }),
      getSession: async () => ({ data: { session: { user: { id: ME } } }, error: null }),
    },
    rpc: async (name: string) => rpcs[name] ?? { data: null, error: { code: "PGRST202", message: "no está" } },
    from: (table: string) => {
      const answer = tables[table] ?? { data: null, error: { code: "PGRST205", message: "no está" } };
      const q: any = new Proxy(
        {},
        {
          get: (_, k) => {
            if (k === "then") return (ok: (a: Answer) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, ko);
            return (arg: unknown) => {
              if (k === "select") asked.push(`${table}: ${arg}`);
              return q;
            };
          },
        },
      );
      return q;
    },
  } as unknown as SupabaseClient;
  return { repo: createSupabaseRepository(sb), asked };
}
const rows = (data: unknown): Answer => ({ data, error: null });
const said = (data: unknown): Answer => ({ data, error: null });

test("sin sus tablas no se enseña nada, y los avisos de siempre siguen", async () => {
  const notice = { id: "n", kind: "follow", created_at: "2026-01-01", profiles: { id: "p", username: "ana" } };
  const { repo, asked } = db({ notifications: rows([notice]) });
  const f = await repo.features();
  assert.ok(Object.values(f).every((on) => on === false));
  const [n] = await repo.notifications();
  assert.equal(n.actor.username, "ana");
  assert.ok(!asked.find((a) => a.startsWith("notifications"))!.includes("recommendations"));
  assert.deepEqual(await repo.blockedProfiles(), []);
  assert.deepEqual(await repo.recommendations(), []);
  assert.equal(await repo.lastImport(), null);
  await assert.rejects(repo.blockProfile("x"), /todavía no está disponible/);
});

test("un corte de red no esconde la función para siempre", async () => {
  const blocks: Answer = { data: null, error: { code: "", message: "fetch failed" } };
  const tables = { blocks };
  const { repo } = db(tables);
  await assert.rejects(repo.features());
  tables.blocks = rows([]);
  assert.equal((await repo.features()).safety, true);
});

test("lo que contesta la base de datos llega dicho", async () => {
  const say = async (answer: string) =>
    db({}, { recommend: said(answer), report: said(answer) }).repo;
  assert.deepEqual(await (await say("ok")).recommend("p", { releaseId: "x" }), { ok: true });
  for (const no of ["already", "limit", "unavailable", "not_found", "otra cosa"]) {
    const r = await (await say(no)).recommend("p", { listId: "x" });
    assert.ok(!r.ok && r.error.endsWith("."), no);
  }
  // denunciar dos veces lo mismo no es un error
  assert.deepEqual(await (await say("already")).report("profile", "p", "spam"), { ok: true, already: true });
  assert.deepEqual(await (await say("ok")).report("profile", "p", "spam"), { ok: true });
  assert.equal((await (await say("limit")).report("profile", "p", "spam")).ok, false);
});

test("una nota demasiado larga ni sale", async () => {
  const { repo } = db({}, { recommend: said("ok") });
  assert.equal((await repo.recommend("p", { releaseId: "x" }, "a".repeat(201))).ok, false);
});

test("una importación a medias se explica; un fallo desconocido no enseña sus tripas", async () => {
  const failing = (code: string) =>
    db({}, { start_import: { data: null, error: { code, message: "duplicate key value" } } }).repo;
  await assert.rejects(failing("RK010").startImport("collection", [1]), /a medias/);
  await assert.rejects(failing("23505").startImport("collection", [1]), (e: Error) => !/duplicate/.test(e.message));
});

test("compartir los deseos: sin 0035 no se ofrece; con ella, el enlace y el aviso", async () => {
  const before = db({ notifications: rows([]) });
  assert.equal(await before.repo.wishLink(), null);
  await before.repo.notifications();
  assert.ok(!before.asked.find((a) => a.startsWith("notifications"))!.includes("wish_code"));
  await assert.rejects(before.repo.shareWishes(), /todavía no está disponible/);

  const code = "aB3dE5fG7hI9jK1l";
  const notice = { id: "n", kind: "shared-wishlist", wish_code: code, profiles: { id: "p", username: "ana" } };
  const { repo } = db(
    { wish_links: rows({ code }), notifications: rows([notice]) },
    { share_wishlist: said(code), send_wishlist: said("not_found") },
  );
  assert.equal(await repo.wishLink(), `/deseos/${code}`);
  assert.equal(await repo.shareWishes(), `/deseos/${code}`);
  assert.equal((await repo.notifications())[0].wishCode, code);
  const no = await repo.sendWishes("p");
  assert.ok(!no.ok && /ya no está compartida/.test(no.error));
});
