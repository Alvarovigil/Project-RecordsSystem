process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

const load = () => import("./tickets");
const ID = "00000000-0000-4000-8000-000000000001";
const ALL = { kind: null, status: null, page: 1 };
const U1 = "00000000-0000-4000-8000-0000000000a1";
const U3 = "00000000-0000-4000-8000-0000000000a3";

let asked: { method: string; url: URL; body: any }[] = [];
let answer: (method: string, url: URL) => Response;
const json = (body: unknown, status = 200, count?: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...(count !== undefined && { "content-range": `0-0/${count}` }) },
  });

beforeEach(() => {
  asked = [];
  mock.method(console, "error", () => {});
  mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? "GET";
    asked.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
    // como la de verdad: a un HEAD se le contesta sin cuerpo, también si falla
    const r = answer(method, url);
    return method === "HEAD" ? new Response(null, { status: r.status, headers: r.headers }) : r;
  });
});
afterEach(() => mock.restoreAll());

test("sin la tabla lo dice, y no cuenta cero", async () => {
  const { countOpenTickets, listTickets } = await load();
  answer = () => json({ code: "PGRST205", message: "Could not find the table" }, 404);
  assert.deepEqual(await countOpenTickets(), { state: "missing" });
  assert.deepEqual(await listTickets(ALL), { state: "missing" });
});

test("si la lectura falla tampoco cuenta cero", async () => {
  const { countOpenTickets, listTickets } = await load();
  answer = () => json({ code: "42501", message: "permission denied" }, 403);
  assert.deepEqual(await countOpenTickets(), { state: "failed" });
  assert.deepEqual(await listTickets(ALL), { state: "failed" });
});

test("cada mensaje con su correo; sin cuenta o sin poder leerlo, también sale", async () => {
  const { listTickets } = await load();
  const row = (n: number, from: object | null) => ({
    id: `t${n}`, kind: "idea", message: "<b>hola</b>", created_at: "2027-01-01T10:00:00Z",
    status: "open", resolved_at: null, context: null, from,
  });
  answer = (_, url) => {
    if (url.pathname.endsWith(`/users/${U1}`)) return json({ id: U1, email: "vera@example.com" });
    if (url.pathname.includes("/users/")) return json({ message: "no" }, 500);
    return json(
      [
        row(1, { id: U1, username: "vera", display_name: "Vera" }),
        row(2, null),
        row(3, { id: U3, username: "luz", display_name: "Luz" }),
      ],
      200,
      3,
    );
  };
  const list = await listTickets(ALL);
  assert.ok(list.state === "ok");
  assert.deepEqual(
    list.items.map((t) => [t.from?.username ?? null, t.email, t.emailUnread]),
    [["vera", "vera@example.com", false], [null, null, false], ["luz", null, true]],
  );
  assert.equal(list.items[0].message, "<b>hola</b>");
});

test("filtra, pone los abiertos primero y no pide una página que ya no existe", async () => {
  const { listTickets } = await load();
  answer = () => json([], 200, 26);
  const list = await listTickets({ kind: "problem", status: "open", page: 9 });
  assert.ok(list.state === "ok" && list.page === 2 && list.pages === 2);
  const q = asked[1].url.searchParams;
  assert.equal(q.get("kind"), "eq.problem");
  assert.equal(q.get("status"), "eq.open");
  assert.match(q.get("order")!, /^status\.desc,/);
  assert.equal(q.get("offset"), "25");
});

test("atendido solo si ha cambiado justo esa fila, y se puede deshacer", async () => {
  const { setTicketStatus } = await load();
  answer = () => json([{ id: ID }]);
  assert.equal(await setTicketStatus(ID, "done"), true);
  assert.equal(asked[0].url.searchParams.get("id"), `eq.${ID}`);
  assert.equal(asked[0].body.status, "done");
  assert.ok(asked[0].body.resolved_at);
  assert.equal(await setTicketStatus(ID, "open"), true);
  assert.deepEqual(asked[1].body, { status: "open", resolved_at: null });
  answer = () => json([]);
  assert.equal(await setTicketStatus(ID, "done"), false);
  answer = () => json({ code: "XX000", message: "no" }, 500);
  assert.equal(await setTicketStatus(ID, "done"), false);
});

test("los filtros raros no filtran, y la vuelta siempre es a los mensajes", async () => {
  const { readFilters, ticketsHref } = await load();
  const from = (o: Record<string, unknown>) => readFilters((n) => o[n]);
  for (const bad of [{}, { tipo: "toString", estado: "x", pagina: "-2" }, { tipo: ["idea"], pagina: "1.5" }])
    assert.deepEqual(from(bad), ALL);
  const f = from({ tipo: "idea", estado: "done", pagina: "3" });
  assert.equal(ticketsHref(f), "/admin/mensajes?tipo=idea&estado=done&pagina=3");
  assert.equal(ticketsHref(ALL, true), "/admin/mensajes?error=1");
});

test("de dónde viene, y aguanta cualquier cosa", async () => {
  const { readContext, replyHref } = await load();
  const none = { path: "", viewport: "", browser: "", version: "" };
  for (const bad of [null, "x", 3, [], { path: {}, viewport: null, browser: 1 }]) assert.deepEqual(readContext(bad), none);
  assert.deepEqual(
    readContext({ path: "/disco/tusk", viewport: "390x844", browser: "Safari 19", system: "iOS 19.1", version: "abc1234" }),
    { path: "/disco/tusk", viewport: "390×844", browser: "Safari 19 en iOS 19.1", version: "abc1234" },
  );
  assert.equal(readContext({ agent: "curl/8" }).browser, "curl/8");
  assert.equal(replyHref("a+b&cc=x@example.com"), "mailto:a%2Bb%26cc%3Dx@example.com?subject=Tu%20mensaje%20a%20Rackr");
});
