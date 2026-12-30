process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { noticeHref, noticeParts, noticeText } from "./notice-text";
import { readDevice, wire } from "./push-server";

const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) };
const at = (endpoint: string) => readDevice({ endpoint, keys });

test("solo se apuntan direcciones de los servicios de avisos", () => {
  assert.ok(at("https://web.push.apple.com/abc"));
  assert.ok(at("https://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(at("https://updates.push.services.mozilla.com/wpush/v2/abc"));
  for (const bad of [
    "http://web.push.apple.com/abc",
    "https://web.push.apple.com.malo.test/abc",
    "https://malo.test/fcm.googleapis.com",
    "https://fcm.googleapis.com:8080/x",
    "https://169.254.169.254/",
    "nada",
  ])
    assert.equal(at(bad), null, bad);
  assert.equal(readDevice(null), null);
  assert.equal(readDevice({ endpoint: "https://web.push.apple.com/abc" }), null);
});

test("cada aviso dice qué ha pasado y lleva a su sitio", () => {
  const vera = { username: "vera" };
  const rack = { listTitle: "Noche", listSlug: "noche", listOwner: "yo" };
  const release = { slug: "tusk", title: "Tusk", artist: "Fleetwood Mac" };
  const all = [
    [{ kind: "follow", actor: vera }, "ha empezado a seguirte", "/u/vera"],
    [{ kind: "invite", actor: vera, ...rack }, "te invita a editar «Noche»", "/actividad"],
    [{ kind: "invite", actor: vera, ...rack, listKind: "collection" }, "quiere compartir su colección contigo", "/actividad"],
    [{ kind: "added-to-list", actor: vera, ...rack, release }, "ha añadido Tusk, de Fleetwood Mac, a «Noche»", "/u/yo/noche"],
    [{ kind: "recommendation", actor: vera, release }, "te recomienda Tusk, de Fleetwood Mac", "/disco/tusk"],
    [{ kind: "saved-list", actor: vera }, "se ha guardado uno de tus racks", "/actividad"],
  ] as const;
  for (const [n, text, href] of all) {
    assert.equal(noticeText(n), text);
    assert.equal(noticeHref(n), href);
  }
});

test("cada cosa que nombra un aviso lleva a sí misma, y lo que no se puede abrir es texto", () => {
  const rack = { listTitle: "Noche", listSlug: "noche", listOwner: "yo" };
  const release = { slug: "a/b", title: "Tusk", artist: "Fleetwood Mac" };
  const actor = { username: "vera" };
  const links = (n: Parameters<typeof noticeParts>[0]) =>
    noticeParts(n).flatMap((p) => (typeof p === "string" ? [] : [[p.name, p.href]]));
  const R = ["Noche", "/u/yo/noche"];
  const D = [["Tusk", "/disco/a%2Fb"], ["Fleetwood Mac", "/artista/fleetwood-mac"]];
  assert.deepEqual(links({ kind: "follow", actor }), []);
  for (const kind of ["invite", "saved-list", "liked-list", "recommendation"] as const)
    assert.deepEqual(links({ kind, actor, ...rack }), [R], kind);
  assert.deepEqual(links({ kind: "added-to-list", actor, ...rack, release }), [...D, R]);
  assert.deepEqual(links({ kind: "recommendation", actor, release }), D);
  assert.deepEqual(links({ kind: "shared-wishlist", actor, wishCode: "DeseosDeEjemplo1" }), [
    ["su lista de deseos", "/deseos/DeseosDeEjemplo1"],
  ]);
  // sin permiso para verlo no llega ni el nombre; sin dueño, no hay dirección
  assert.deepEqual(links({ kind: "invite", actor }), []);
  assert.deepEqual(links({ kind: "invite", actor, listTitle: "Noche" }), [["Noche", undefined]]);
  // un disco de varios no tiene página de artista
  assert.deepEqual(links({ kind: "recommendation", actor, release: { ...release, artist: "Various" } })[1], ["Varios artistas", undefined]);
});

// ---- el envío, con una base de datos de mentira

const ID = "00000000-0000-4000-8000-000000000001";
let pushed = false;
let forgotten: string[] = [];
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const method = init?.method ?? "GET";
  const table = url.pathname.split("/").pop();
  if (table === "push_keys") return Response.json([{ public_key: "pub", private_key: "priv" }]);
  if (table === "push_subscriptions") {
    if (method === "DELETE") {
      forgotten.push(url.searchParams.get("endpoint")!);
      return new Response(null, { status: 204 });
    }
    return Response.json(["vivo", "muerto"].map((e) => ({ endpoint: `https://web.push.apple.com/${e}`, ...keys })));
  }
  if (method === "PATCH") {
    const first = !pushed;
    pushed = true;
    return Response.json(first ? [{ user_id: "yo" }] : []);
  }
  if (method === "HEAD") return new Response(null, { headers: { "content-range": "0-2/3" } });
  return Response.json([{ kind: "follow", list_id: null, profiles: { username: "vera", display_name: "Vera" }, lists: null, releases: null }]);
}) as typeof fetch;

const sent = mock.method(wire, "send", (async (sub: { endpoint: string }) => {
  if (sub.endpoint.endsWith("muerto")) throw Object.assign(new Error("gone"), { statusCode: 410 });
}) as unknown as typeof wire.send);
const route = import("../app/api/avisos/enviar/route");
const call = async (id: unknown) =>
  (await route).POST(new Request("http://x/", { method: "POST", body: JSON.stringify({ id }) }));

beforeEach(() => {
  pushed = false;
  forgotten = [];
  sent.mock.resetCalls();
});

test("un aviso sale una vez, con cuántos hay sin leer, y olvida los aparatos que ya no están", async () => {
  await Promise.all([call(ID), call(ID)]);
  assert.equal(sent.mock.callCount(), 2); // dos aparatos, una vez cada uno
  const message = JSON.parse((sent.mock.calls[0].arguments as unknown[])[1] as string);
  assert.equal(message.title, "Vera");
  assert.equal(message.unread, 3);
  assert.equal(message.url, `/u/vera?aviso=${ID}`);
  assert.equal(forgotten.length, 1);
  assert.match(forgotten[0], /muerto/);
});

test("un id que no es un id no llega a la base de datos", async () => {
  assert.equal((await call("1 or 1=1")).status, 200);
  assert.equal(pushed, false);
});
