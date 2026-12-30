/**
 * La colección compartida vista desde la app.
 *
 * Quién puede qué lo decide la base de datos (0037) y se prueba allí; aquí, que
 * se enseña una sola colección sin repetidos, que sin esa migración todo sigue
 * como siempre, y que sin cuenta se comporta igual.
 */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createSupabaseRepository } from "./data/supabase";
import { restoreMembership } from "./swap-edition";
import { DEFAULT_ID, WISHLIST_ID } from "./collections";
import { fakeSupabase, uuid } from "./testing/fake-supabase";

const store = new Map<string, string>();
const storage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
Object.assign(globalThis, { window: globalThis, localStorage: storage });
beforeEach(() => store.clear());

const ME = uuid(1);
const OTHER = uuid(2);
const MINE = uuid(50);
const WISHES = uuid(51);
const release = (n: number) => ({ id: uuid(100 + n), slug: `disco-${n}`, discogs_id: n, cover_url: null });
const item = (list: string, n: number, position: number) => ({ list_id: list, release_id: uuid(100 + n), position });
const list = (id: string, kind: string) => ({ id, owner_id: ME, kind, title: kind, slug: kind, visibility: "private", item_count: 2, position: 0 });

const world = () =>
  fakeSupabase(ME, {
    releases: [1, 2, 3, 4].map(release),
    lists: [list(MINE, "collection"), list(WISHES, "wishlist")],
    list_items: [item(MINE, 1, 0), item(MINE, 2, 1), item(WISHES, 3, 0)],
    list_collaborators: [],
    notifications: [],
    profiles: [{ id: OTHER, username: "marta", display_name: "Marta" }],
  });

/** compartiendo con Marta, que tiene el 2 y el 3 */
const sharing = () => {
  const db = world();
  const at = "2026-12-01T00:00:00Z";
  db.rpcs.shared_collection = () => ({
    list: MINE, count: 3, people: [{ id: OTHER, username: "marta", display_name: "Marta", avatar_url: null }],
  });
  db.rpcs.shared_collection_items = () => ({
    list: MINE, items: [[1, ME], [2, ME], [3, OTHER]].map(([n, who]) => [`disco-${n}`, uuid(100 + Number(n)), who, at]),
  });
  db.rpcs.shared_collection_releases = () => [2, 3].map(release);
  db.rpcs.add_to_shared_collection = () => true;
  db.rpcs.remove_from_shared_collection = () => true;
  return db;
};
const asked = (db: ReturnType<typeof world>, name: string) => db.log.filter((l) => l.table === name).length;

test("sin la migración, la colección es la de siempre y no se pregunta más", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  const mine = (await repo.listLists()).find((l) => l.kind === "collection")!;
  assert.equal(mine.sharedWith, undefined);
  assert.equal(mine.itemCount, 2);
  assert.deepEqual(await repo.itemsOfLists([MINE, WISHES]), { [MINE]: ["disco-1", "disco-2"], [WISHES]: ["disco-3"] });
  await repo.addToList(MINE, "disco-4");
  await repo.removeFromList(MINE, "disco-1");
  assert.deepEqual(await repo.listItems(MINE), ["disco-2", "disco-4"]);
  assert.equal(db.log.filter((l) => l.op === "rpc" && /shared/.test(l.table)).length, 1);
  assert.equal((await repo.inviteCollaborator(MINE, "marta")).ok, false);
});

test("compartida: una sola, sin repetidos, y los deseos aparte", async () => {
  const db = sharing();
  const repo = createSupabaseRepository(db.client);
  const mine = (await repo.listLists()).find((l) => l.kind === "collection")!;
  assert.deepEqual(mine.sharedWith?.map((p) => p.username), ["marta"]);
  assert.equal(mine.itemCount, 3);
  const items = await repo.itemsOfLists([MINE, WISHES]);
  assert.deepEqual(items[MINE], ["disco-1", "disco-2", "disco-3"]);
  assert.deepEqual(items[WISHES], ["disco-3"]);
  assert.deepEqual((await repo.releasesOfList(MINE)).map((v) => v.id), ["disco-2", "disco-3"]);
  assert.equal((await repo.addedBy(MINE, "disco-3"))?.username, "marta");
});

test("compartida: añadir y quitar lo hace la base de datos, para todos", async () => {
  const db = sharing();
  const repo = createSupabaseRepository(db.client);
  await repo.listLists();
  await repo.addToList(MINE, "disco-4");
  await repo.removeFromList(MINE, "disco-2");
  assert.equal(asked(db, "add_to_shared_collection"), 1);
  assert.equal(asked(db, "remove_from_shared_collection"), 1);
  assert.equal(db.rows("list_items").length, 3);
  // en los deseos no se mete nadie
  await repo.removeFromList(WISHES, "disco-3");
  assert.equal(asked(db, "remove_from_shared_collection"), 1);
});

test("si no se puede leer lo compartido, falla: no se enseña media colección", async () => {
  const db = sharing();
  const repo = createSupabaseRepository(db.client);
  db.failOn((t) => t === "shared_collection_items");
  await assert.rejects(repo.itemsOfLists([MINE, WISHES]));
});

test("aceptar compartiendo ya: se dice por qué, y la invitación sigue ahí", async () => {
  const db = sharing();
  db.rows("notifications").push({
    id: uuid(70), user_id: ME, actor_id: OTHER, list_id: MINE, kind: "invite", actionable: true,
    lists: { kind: "collection", owner_id: ME },
  });
  const repo = createSupabaseRepository(db.client);
  db.rpcs.accept_collection_invite = () => "busy";
  await assert.rejects(repo.respondToInvite(uuid(70), true), { name: "InviteError", message: /Ya compartes/ });
  assert.equal(db.rows("notifications")[0].actionable, true);
  // un fallo de red no es un motivo que enseñar
  db.failOn((t) => t === "accept_collection_invite");
  await assert.rejects(repo.respondToInvite(uuid(70), true), (e: Error) => e.name !== "InviteError");
  db.failOn(() => false);
  db.rpcs.accept_collection_invite = () => "gone";
  assert.equal(await repo.respondToInvite(uuid(70), true), "gone");
  // y la que ya no tiene ni aviso
  assert.equal(await repo.respondToInvite(uuid(71), true), "gone");
});

test("deshacer no mueve otro disco si este ya ha vuelto a su sitio", async () => {
  let items = ["a", "c"];
  const moved: number[][] = [];
  const repo = {
    upsertRelease: async (v: unknown) => v,
    deleteRelease: async () => {},
    listLists: async () => [{ id: "col", kind: "collection", sortBy: "custom" }],
    itemsOfLists: async () => ({ col: items }),
    addToList: async () => void (items = ["a", "b", "c"]),
    removeFromList: async () => {},
    reorderList: async (_: string, from: number, to: number) => void moved.push([from, to]),
  };
  await restoreMembership(repo as never, { id: "b" } as never, { inLibrary: true, lists: ["col"], at: { col: 1 } });
  assert.deepEqual(moved, []);
});

// ---- sin cuenta -------------------------------------------------------------

const here = async () => {
  const { createLocalRepository } = await import("./data/local");
  const repo = createLocalRepository();
  const invite = (await repo.notifications()).find((n) => n.kind === "invite")!;
  const collection = async () => (await repo.listLists()).find((l) => l.id === DEFAULT_ID)!;
  return { repo, invite, collection };
};

test("sin cuenta: aceptar junta las dos, y dejarlo las separa sin perder nada", async () => {
  const { repo, invite, collection } = await here();
  const before = await repo.listItems(DEFAULT_ID);
  const wishes = await repo.listItems(WISHLIST_ID);
  assert.equal(invite.listKind, "collection");
  assert.equal(await repo.respondToInvite(invite.id, true), "ok");

  const both = await repo.listItems(DEFAULT_ID);
  assert.equal(new Set(both).size, both.length);
  assert.ok(both.length > before.length && before.every((id) => both.includes(id)));
  assert.deepEqual(await repo.listItems(WISHLIST_ID), wishes);
  assert.equal((await collection()).itemCount, both.length);
  assert.equal((await collection()).sharedWith?.[0].id, invite.actor.id);

  const theirs = both.find((id) => !before.includes(id))!;
  assert.equal((await repo.addedBy(DEFAULT_ID, theirs))?.id, invite.actor.id);
  await repo.removeFromList(DEFAULT_ID, theirs);
  assert.ok(!(await repo.listItems(DEFAULT_ID)).includes(theirs));
  await repo.addToList(DEFAULT_ID, theirs);
  assert.deepEqual(await repo.listItems(DEFAULT_ID), both);
  assert.deepEqual(await repo.listItems(WISHLIST_ID), wishes);

  await repo.leaveList(DEFAULT_ID);
  assert.equal((await collection()).sharedWith, undefined);
  assert.deepEqual(await repo.listItems(DEFAULT_ID), before);
});

test("sin cuenta: una invitación espera, y nadie comparte dos veces", async () => {
  const { repo, invite } = await here();
  const rack = await repo.createList({ title: "Jazz" });
  assert.equal((await repo.inviteCollaborator(rack.id, "teo")).ok, false);
  const [other] = (await repo.followersOf((await repo.getCurrentProfile())!.id)).filter((p) => p.id !== invite.actor.id);
  assert.deepEqual(await repo.inviteCollaborator(DEFAULT_ID, other.username), { ok: true });
  assert.equal((await repo.inviteCollaborator(DEFAULT_ID, other.username)).ok, false);
  const [me, waiting] = await repo.collaboratorsOf(DEFAULT_ID);
  assert.equal(me.role, "owner");
  assert.equal(waiting.pending, true);
  await repo.respondToInvite(invite.id, true);
  await assert.rejects(repo.respondToInvite(invite.id, true), { name: "InviteError", message: /Ya compartes/ });
});
