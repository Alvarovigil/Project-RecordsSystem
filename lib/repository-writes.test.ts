/**
 * Lo que la app dice que ha guardado, está guardado; y lo que no, lo dice.
 *
 * El repositorio de verdad contra una base de datos de mentira
 * (lib/testing/fake-supabase): se prueba lo que queda en las tablas y si la
 * promesa falla, que es lo que la pantalla usa para volver atrás.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSupabaseRepository } from "./data/supabase";
import { fakeSupabase, uuid } from "./testing/fake-supabase";

const ME = uuid(1);
const OTHER = uuid(2);
const RACK = uuid(50);
const release = (n: number) => ({ id: uuid(100 + n), slug: `disco-${n}`, discogs_id: n });

const world = () =>
  fakeSupabase(ME, {
    releases: [1, 2, 3, 4].map(release),
    lists: [{ id: RACK, owner_id: ME, title: "Jazz", slug: "jazz", visibility: "public", sort_by: "added" }],
    list_items: [1, 2, 3].map((n) => ({ list_id: RACK, release_id: uuid(100 + n), position: n - 1 })),
    profile_picks: [
      { user_id: ME, release_id: uuid(101), position: 0 },
      { user_id: ME, release_id: uuid(102), position: 1 },
    ],
    follows: [],
    list_follows: [],
    list_collaborators: [{ list_id: RACK, user_id: OTHER, status: "accepted" }],
    notifications: [],
    profiles: [],
    copies: [],
  });

// ---- tus tres ---------------------------------------------------------------

test("tus tres: se guardan y se leen con el id que usa la app", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  await repo.setPicks(["disco-3", "disco-1", "disco-2"]);
  assert.deepEqual(await repo.picksOf(ME), ["disco-3", "disco-1", "disco-2"]);
  assert.deepEqual(
    db.rows("profile_picks").map((r) => r.release_id),
    [uuid(103), uuid(101), uuid(102)],
  );
});

test("tus tres: si lo nuevo falla, lo de antes sigue", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  db.failOn((t, op, nth) => t === "profile_picks" && op === "insert" && nth === 1);
  await assert.rejects(repo.setPicks(["disco-3"]));
  db.failOn(() => false);
  assert.deepEqual(await repo.picksOf(ME), ["disco-1", "disco-2"]);
});

test("tus tres: un disco que no está en el catálogo no toca nada", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  await assert.rejects(repo.setPicks(["disco-3", "no-existe"]));
  assert.ok(!db.log.some((l) => l.table === "profile_picks" && l.op === "delete"));
  assert.deepEqual(await repo.picksOf(ME), ["disco-1", "disco-2"]);
});

test("tus tres: si la lectura del catálogo falla, no se borra lo anterior", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  db.failOn((t) => t === "releases");
  await assert.rejects(repo.setPicks(["disco-3"]));
  db.failOn(() => false);
  assert.deepEqual(await repo.picksOf(ME), ["disco-1", "disco-2"]);
});

test("tus tres: con la función de la base de datos se guardan de una vez", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  let sent: unknown;
  db.rpcs.set_my_picks = (args) => (sent = args);
  await repo.setPicks(["disco-2", "disco-1"]);
  assert.deepEqual(sent, { picked: [uuid(102), uuid(101)] });
  assert.ok(!db.log.some((l) => l.table === "profile_picks"));
});

// ---- escrituras que fallan --------------------------------------------------

const writes: [string, string, (r: ReturnType<typeof createSupabaseRepository>) => Promise<unknown>][] = [
  ["hacer privado un rack", "lists", (r) => r.setListVisibility(RACK, "private")],
  ["renombrar un rack", "lists", (r) => r.renameList(RACK, "Soul")],
  ["borrar un rack", "lists", (r) => r.deleteList(RACK)],
  ["ordenar un rack", "lists", (r) => r.setListSort(RACK, "year")],
  ["mover un disco", "list_items", (r) => r.reorderList(RACK, 0, 2)],
  ["seguir a alguien", "follows", (r) => r.follow("profile", OTHER)],
  ["dejar de seguir a alguien", "follows", (r) => r.unfollow("profile", OTHER)],
  ["guardar un rack", "list_follows", (r) => r.follow("list", RACK)],
  ["dejar de guardar un rack", "list_follows", (r) => r.unfollow("list", RACK)],
  ["quitar a quien colabora", "list_collaborators", (r) => r.removeCollaborator(RACK, OTHER)],
  ["salir de un rack", "list_collaborators", (r) => r.leaveList(RACK)],
  ["marcar avisos como leídos", "notifications", (r) => r.markNotificationsRead()],
  ["responder a una invitación", "notifications", (r) => r.respondToInvite(uuid(70), true)],
];

for (const [what, table, write] of writes) {
  test(`${what}: si falla, se sabe`, async () => {
    const db = world();
    db.failOn((t) => t === table);
    await assert.rejects(write(createSupabaseRepository(db.client)));
  });
}

for (const [what, table, write] of writes.slice(0, 5)) {
  test(`${what}: si la base de datos no te deja, tampoco se da por hecho`, async () => {
    const db = world();
    db.readOnly.add(table);
    await assert.rejects(write(createSupabaseRepository(db.client)));
  });
}

test("hacer privado un rack lo deja privado", async () => {
  const db = world();
  await createSupabaseRepository(db.client).setListVisibility(RACK, "private");
  assert.equal(db.rows("lists")[0].visibility, "private");
});

test("borrar un rack que ya no existe no es un fallo", async () => {
  await createSupabaseRepository(world().client).deleteList(uuid(999));
});

test("seguir dos veces no es un fallo", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  await repo.follow("profile", OTHER);
  await repo.follow("profile", OTHER);
  assert.equal(db.rows("follows").length, 1);
});

test("mover un disco: el orden nuevo queda guardado", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  await repo.reorderList(RACK, 0, 2);
  assert.deepEqual(await repo.listItems(RACK), ["disco-2", "disco-3", "disco-1"]);
  assert.equal(db.rows("lists")[0].sort_by, "custom");
});

test("mover un disco: si se corta a medias, vuelve el orden de antes", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  db.failOn((t, op, nth) => t === "list_items" && op === "update" && nth === 2);
  await assert.rejects(repo.reorderList(RACK, 0, 2));
  db.failOn(() => false);
  assert.deepEqual(await repo.listItems(RACK), ["disco-1", "disco-2", "disco-3"]);
});

test("tu copia: no poder leerla no es no tenerla", async () => {
  const db = world();
  db.failOn((t) => t === "releases");
  await assert.rejects(createSupabaseRepository(db.client).copyOf("disco-1"));
});

test("aceptar una invitación que no se puede cambiar no pasa por aceptada", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  db.rows("list_collaborators")[0].user_id = ME;
  db.rows("notifications").push({ id: uuid(70), user_id: ME, list_id: RACK, actionable: true });
  db.readOnly.add("list_collaborators");
  await assert.rejects(repo.respondToInvite(uuid(70), true));
  assert.equal(db.rows("notifications")[0].actionable, true);
  // decir que no siempre se puede: el aviso no se queda ahí para siempre
  await repo.respondToInvite(uuid(70), false);
  assert.equal(db.rows("notifications")[0].actionable, false);
});

for (const [what, table, read] of [
  ["tus discos", "releases", (r) => r.listReleases()],
  ["tus racks", "lists", (r) => r.listLists()],
  ["los racks que compartes", "list_collaborators", (r) => r.listLists()],
  ["lo que hay en cada rack", "list_items", (r) => r.itemsOfLists([RACK])],
] as [string, string, (r: ReturnType<typeof createSupabaseRepository>) => Promise<unknown>][]) {
  test(`${what}: no poder leerlos no es que estén vacíos`, async () => {
    const db = world();
    db.failOn((t) => t === table);
    await assert.rejects(read(createSupabaseRepository(db.client)));
  });
}

// ---- colecciones grandes ----------------------------------------------------

const big = (n: number) => {
  const all = Array.from({ length: n }, (_, i) => i + 1);
  return fakeSupabase(ME, {
    releases: all.map(release),
    lists: [{ id: RACK, owner_id: ME, title: "Todo", slug: "todo", item_count: n }],
    // todos en la misma posición: el orden entre páginas no puede depender solo de ella
    list_items: all.map((i) => ({ list_id: RACK, release_id: uuid(100 + i), position: 0 })),
    copies: all.map((i) => ({ user_id: ME, release_id: uuid(100 + i), note: "x" })),
  });
};

for (const n of [999, 1000, 2500]) {
  test(`un rack de ${n} se lee entero y sin repetir`, async () => {
    const repo = createSupabaseRepository(big(n).client);
    assert.equal(new Set(await repo.listItems(RACK)).size, n);
    assert.equal((await repo.itemsOfLists([RACK]))[RACK].length, n);
  });
}

test("copiar un rack que no se deja leer no crea uno vacío", async () => {
  const db = big(3);
  db.rows("list_items").length = 0;
  await assert.rejects(createSupabaseRepository(db.client).duplicateList(RACK), /Guarda este rack/);
  assert.equal(db.rows("lists").length, 1);
});

// ---- racks con más gente ----------------------------------------------------

/** a mí me han invitado a un rack de otra persona */
const invited = (status: string | null) => {
  const db = world();
  db.rows("list_collaborators").length = 0;
  if (status) db.rows("list_collaborators").push({ list_id: RACK, user_id: ME, status });
  db.rows("notifications").push({ id: uuid(70), user_id: ME, list_id: RACK, kind: "invite", actionable: true });
  return db;
};

test("aceptar una invitación deja editar, y el aviso se cierra", async () => {
  const db = invited("pending");
  assert.equal(await createSupabaseRepository(db.client).respondToInvite(uuid(70), true), "ok");
  assert.equal(db.rows("list_collaborators")[0].status, "accepted");
  assert.equal(db.rows("notifications")[0].actionable, false);
});

test("aceptar una invitación que han retirado lo dice, y no se queda ahí para siempre", async () => {
  const db = invited(null);
  assert.equal(await createSupabaseRepository(db.client).respondToInvite(uuid(70), true), "gone");
  assert.equal(db.rows("notifications")[0].actionable, false);
});

test("decir que no quita la invitación, pero un aviso viejo no te saca del rack", async () => {
  const no = invited("pending");
  await createSupabaseRepository(no.client).respondToInvite(uuid(70), false);
  assert.equal(no.rows("list_collaborators").length, 0);
  const inside = invited("accepted");
  await createSupabaseRepository(inside.client).respondToInvite(uuid(70), false);
  assert.equal(inside.rows("list_collaborators").length, 1);
});

for (const [status, ok] of [
  [null, true],
  ["declined", true],
  ["pending", false],
  ["accepted", false],
] as const) {
  test(`invitar a quien está ${status ?? "fuera"}: ${ok ? "le llega" : "se explica"}`, async () => {
    const db = world();
    db.rows("profiles").push({ id: OTHER, username: "marta" });
    db.rows("list_collaborators").length = 0;
    if (status) db.rows("list_collaborators").push({ list_id: RACK, user_id: OTHER, status });
    const res = await createSupabaseRepository(db.client).inviteCollaborator(RACK, "@Marta");
    assert.equal(res.ok, ok);
    assert.equal(db.rows("list_collaborators").length, 1);
    if (!ok) assert.match(res.error ?? "", /@marta/);
  });
}

test("quitar de un rack compartido un disco que no puse no pasa por hecho", async () => {
  const db = world();
  db.readOnly.add("list_items");
  await assert.rejects(createSupabaseRepository(db.client).removeFromList(RACK, "disco-1"));
  // y quitar uno que ya no estaba no es un fallo
  await createSupabaseRepository(db.client).removeFromList(RACK, "disco-4");
});

test("dos racks con el mismo nombre: el segundo también se crea", async () => {
  const db = world();
  const repo = createSupabaseRepository(db.client);
  await repo.createList({ title: "Jazz" });
  await repo.createList({ title: "Jazz" });
  assert.deepEqual(db.rows("lists").map((l) => [l.title, l.slug]), [
    ["Jazz", "jazz"],
    ["Jazz", "jazz-2"],
    ["Jazz", "jazz-3"],
  ]);
});

test("cambiar el nombre de un rack no rompe el enlace que ya se compartió", async () => {
  const db = world();
  await createSupabaseRepository(db.client).renameList(RACK, "Soul");
  assert.equal(db.rows("lists")[0].title, "Soul");
  assert.equal(db.rows("lists")[0].slug, "jazz");
});
