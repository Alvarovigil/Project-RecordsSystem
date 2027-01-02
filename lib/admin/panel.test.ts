process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { OFFICIAL_ID } from "@/lib/official";
import { readNotice, withResult } from "./notices";
import { cleanId, contains, quoted, readPage } from "./reads";

const people = () => import("./people");
const reports = () => import("./reports");
const racks = () => import("./racks");
const U1 = "00000000-0000-4000-8000-0000000000a1";
const U2 = "00000000-0000-4000-8000-0000000000a2";

let asked: { method: string; url: URL; body: any }[] = [];
let answer: (method: string, url: URL) => Response;
const json = (body: unknown, status = 200, count?: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...(count !== undefined && { "content-range": `0-0/${count}` }) },
  });
const broken = () => json({ code: "XX000", message: "no" }, 500);

beforeEach(() => {
  asked = [];
  mock.method(console, "error", () => {});
  mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? "GET";
    asked.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
    return answer(method, url);
  });
});
afterEach(() => mock.restoreAll());

test("la cuenta oficial no se suspende ni se borra, escrita como sea", async () => {
  const { setSuspended, deletePerson } = await people();
  answer = () => json({});
  for (const id of [OFFICIAL_ID, OFFICIAL_ID.toUpperCase(), ` ${OFFICIAL_ID} `]) {
    assert.equal(await setSuspended(id, true), "official");
    assert.equal(await deletePerson(id, "rackrclub"), "official");
  }
  // sin guiones también sería ella para la base: no llega a preguntar
  assert.equal(await deletePerson(OFFICIAL_ID.replace(/-/g, ""), "rackrclub"), "failed");
  assert.equal(asked.length, 0);
});

test("suspender solo vale si la cuenta lo dice después", async () => {
  const { setSuspended } = await people();
  const account = (banned_until?: string) => json({ id: U1, banned_until });
  answer = () => account("2126-01-01T00:00:00Z");
  assert.equal(await setSuspended(U1, true), "ok");
  assert.equal(asked[0].body.ban_duration, "876000h");
  assert.equal(await setSuspended(U1, false), "failed");
  answer = () => account();
  assert.equal(await setSuspended(U1, true), "failed");
  assert.equal(await setSuspended(U1, false), "ok");
  answer = broken;
  assert.equal(await setSuspended(U1, true), "failed");
});

test("borrar una cuenta: su nombre, y comprobar que ya no está", async () => {
  const { deletePerson } = await people();
  let there = true;
  let works = true;
  answer = (method) => {
    if (method === "DELETE") {
      if (works) there = false;
      return works ? json({}) : broken();
    }
    return json(there ? [{ username: "vera" }] : []);
  };
  assert.equal(await deletePerson(U1, "luz"), "mismatch");
  assert.equal(await deletePerson(U1, ""), "mismatch");
  assert.ok(asked.every((a) => a.method === "GET"));
  works = false;
  assert.equal(await deletePerson(U1, "vera"), "failed");
  works = true;
  assert.equal(await deletePerson(U1, " @Vera "), "ok");
  assert.equal(await deletePerson(U1, "vera"), "failed");
});

test("verificar, resolver, ocultar y borrar racks: solo si ha cambiado una fila", async () => {
  const { setVerified } = await people();
  const { setReportResolved } = await reports();
  const { hideRack, deleteRack } = await racks();
  const acts: [() => Promise<unknown>, unknown, unknown][] = [
    [() => setVerified(U1, true), "ok", "failed"],
    [() => setReportResolved(U1, true), true, false],
    [() => setReportResolved(U1, false), true, false],
    [() => hideRack(U1), true, false],
    [() => deleteRack(U1), true, false],
  ];
  for (const [act, yes, no] of acts) {
    answer = () => json([{ id: U1 }]);
    assert.equal(await act(), yes);
    answer = () => json([]);
    assert.equal(await act(), no);
    answer = broken;
    assert.equal(await act(), no);
  }
  // la colección de nadie, aunque llegue su id
  for (const a of asked.filter((a) => a.url.pathname.endsWith("/lists")))
    assert.equal(a.url.searchParams.get("kind"), "eq.custom");
});

test("personas: busca lo escrito tal cual, y suspendidas solo si se saben", async () => {
  const { listPeople } = await people();
  const gone = "2126-01-01T00:00:00Z";
  const row = (id: string, username: string) => ({
    id, username, display_name: "", avatar_url: null, created_at: "2027-01-01T10:00:00Z", verified: false,
    lists: [
      { kind: "collection", item_count: 12 },
      { kind: "custom", item_count: 5 },
      { kind: "wishlist", item_count: 9 },
    ],
  });
  let users = () => json({ users: [{ id: U1, banned_until: gone }, { id: U2, banned_until: "2020-01-01T00:00:00Z" }] });
  answer = (_, url) =>
    url.pathname.includes("/admin/users") ? users() : json([row(U1, "vera"), row(U2, "luz")], 200, 2);

  const all = await listPeople({ search: '@a,b)"%', view: null, page: 1 });
  assert.ok(all.state === "ok");
  assert.deepEqual(all.items.map((p) => [p.displayName, p.suspended, p.records, p.racks]), [
    ["vera", true, 12, 1],
    ["luz", false, 12, 1],
  ]);
  // sin decir cuál, la base de verdad contesta que hay varias relaciones y no da nada
  assert.match(asked.at(-1)!.url.searchParams.get("select")!, /lists!owner_id\(/);
  const or = asked.find((a) => a.url.searchParams.has("or"))!.url.searchParams.get("or")!;
  assert.ok(or.includes(String.raw`username.ilike."%a,b)\"\\%%"`), or);

  await listPeople({ search: "", view: "suspendidas", page: 1 });
  assert.equal(asked.at(-1)!.url.searchParams.get("id"), `in.(${U1})`);

  users = broken;
  assert.deepEqual(await listPeople({ search: "", view: "suspendidas", page: 1 }), { state: "failed" });
  const unsure = await listPeople({ search: "", view: null, page: 1 });
  assert.ok(unsure.state === "ok" && unsure.items.every((p) => p.suspended === null));
});

test("denuncias: a dónde lleva cada una, o por qué no lleva", async () => {
  const { listReports } = await reports();
  const row = (target_kind: string, target_id: string) => ({
    id: target_id, target_kind, target_id, reason: "spam", detail: "", seen: "", created_at: "", resolved_at: null,
    owner: { id: U1, username: "vera" }, reporter: null,
  });
  answer = (_, url) =>
    url.pathname.endsWith("/lists")
      ? json([{ id: "a", slug: "jazz", visibility: "public" }, { id: "b", slug: "x", visibility: "private" }])
      : json([row("profile", U1), row("list", "a"), row("list", "b"), row("list", "c"), row("recommendation", "d")], 200, 5);
  const list = await listReports({ kind: null, status: "abiertas", page: 1 });
  assert.ok(list.state === "ok");
  assert.deepEqual(list.items.map((r) => r.target), [
    { href: "/u/vera" },
    { href: "/u/vera/jazz" },
    { gone: "El rack ahora es privado" },
    { gone: "El rack ya no existe" },
    { gone: "Solo la ven quien la mandó y quien la recibió" },
  ]);
  answer = () => json({ code: "PGRST205", message: "no" }, 404);
  assert.deepEqual(await listReports({ kind: null, status: null, page: 1 }), { state: "missing" });
});

test("lo que llega de la dirección, y lo que se dice al volver", () => {
  assert.equal(cleanId(U1.toUpperCase()), U1);
  for (const bad of [null, "", "x", `${U1}0`, 3]) assert.equal(cleanId(bad), null);
  for (const bad of ["0", "-1", "1.5", "x", ["2"], "1e9"]) assert.equal(readPage(bad), 1);
  assert.equal(quoted(contains("a_b")), String.raw`"%a\\_b%"`);

  assert.equal(withResult("/admin/racks?ver=privados&error=confirmar", { done: "rack-borrado" }), "/admin/racks?ver=privados&hecho=rack-borrado");
  const notice = (q: Record<string, unknown>) => readNotice((n) => q[n]);
  assert.equal(notice({ hecho: "atendido" })?.tone, "ok");
  assert.equal(notice({ hecho: "atendido", error: "mensaje" })?.tone, "error");
  for (const bad of [{}, { hecho: "toString" }, { error: "<b>" }, { hecho: ["atendido"] }]) assert.equal(notice(bad), null);
});
