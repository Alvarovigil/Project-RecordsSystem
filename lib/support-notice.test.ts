import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { wire } from "./push-server";
import { TOLD, tellOwners } from "./support-notice";

let asked = "";
let forgotten = "";
let waiting = 1;
let devices: string[] = [];
let broken = false;
const db = createClient("http://db.test", "service", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const table = url.pathname.split("/").pop();
      if (table === "push_keys") return Response.json([{ public_key: "pub", private_key: "priv" }]);
      if (table === "support_tickets")
        return new Response(null, { headers: { "content-range": `*/${waiting}` } });
      if (init?.method === "DELETE") {
        forgotten = url.searchParams.get("endpoint")!;
        return new Response(null, { status: 204 });
      }
      if (broken) return Response.json({ code: "42P01", message: "no está" }, { status: 400 });
      asked = url.searchParams.get("user_id")!;
      return Response.json(devices.map((e) => ({ endpoint: `https://web.push.apple.com/${e}`, p256dh: "p", auth: "a" })));
    }) as typeof fetch,
  },
});

const sent = mock.method(wire, "send", (async (sub: { endpoint: string }) => {
  if (sub.endpoint.endsWith("muerto")) throw Object.assign(new Error("gone"), { statusCode: 410 });
}) as unknown as typeof wire.send);
const last = () => JSON.parse((sent.mock.calls.at(-1)!.arguments as unknown[])[1] as string);

beforeEach(() => {
  asked = forgotten = "";
  waiting = 1;
  devices = ["a", "b"];
  broken = false;
  sent.mock.resetCalls();
});

test("avisa a quien lleva Rackr, sin decir quién escribe ni qué, y abre la bandeja", async () => {
  await tellOwners(db, "question");
  assert.equal(asked, `in.(${TOLD.join(",")})`);
  assert.equal(sent.mock.callCount(), 2);
  assert.deepEqual(last(), {
    title: "Ayuda y contacto",
    body: "Nuevo mensaje: una duda",
    tag: "support",
    url: "/admin/mensajes",
    unread: 0,
  });
});

test("varios seguidos ocupan el mismo sitio y dicen cuántos esperan", async () => {
  waiting = 3;
  await tellOwners(db, "problem");
  assert.equal(last().body, "Nuevo mensaje: un problema. Hay 3 sin atender");
  assert.equal(last().tag, "support");
});

test("sin aparatos no sale nada, y los que ya no están se olvidan", async () => {
  devices = [];
  await tellOwners(db, "idea");
  assert.equal(sent.mock.callCount(), 0);
  devices = ["muerto", "vivo"];
  await tellOwners(db, "other");
  assert.match(forgotten, /muerto/);
  assert.doesNotMatch(forgotten, /vivo/);
});

test("si falla, el error no lleva datos de nadie", async () => {
  broken = true;
  await assert.rejects(tellOwners(db, "idea"), { message: "aviso de mensaje sin enviar: 42P01" });
});
