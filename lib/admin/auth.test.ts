import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { OFFICIAL_ID, isOfficial } from "@/lib/official";
import { sessionOpensPanel } from "./auth";

const ALVARO = "41febf9a-0555-4c6c-b920-3fcf67ef5d8f";
const OTHER = "00000000-0000-4000-8000-000000000001";

const before = process.env.ADMIN_USER_ID;
delete process.env.ADMIN_USER_ID;
afterEach(() => {
  mock.restoreAll();
  if (before === undefined) delete process.env.ADMIN_USER_ID;
  else process.env.ADMIN_USER_ID = before;
});

/** el cliente de verdad, con una sesión guardada; lo que dice el servidor, aparte */
async function opens(answer: () => Response, signedIn = true) {
  mock.method(globalThis, "fetch", async () => answer());
  const session = {
    access_token: "a.b.c", refresh_token: "r", token_type: "bearer",
    expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
    // lo que diga la cookie de sí misma no cuenta
    user: { id: OFFICIAL_ID },
  };
  const sb = createClient("http://db.test", "anon", {
    auth: {
      autoRefreshToken: false,
      storage: { getItem: () => (signedIn ? JSON.stringify(session) : null), setItem() {}, removeItem() {} },
    },
  });
  return sessionOpensPanel(sb);
}
const user = (fields: object) => () =>
  new Response(JSON.stringify(fields), { status: 200, headers: { "content-type": "application/json" } });
const fails = (status: number) => () => new Response(JSON.stringify({ message: "no" }), { status });

test("entran las dos cuentas del panel, y nadie más", async () => {
  assert.equal(await opens(user({ id: OFFICIAL_ID })), true);
  assert.equal(await opens(user({ id: ALVARO })), true);
  assert.equal(await opens(user({ id: OTHER })), false);
  // por id: llamarse igual no abre nada
  assert.equal(await opens(user({ id: OTHER, user_metadata: { username: "alvaro" } })), false);
});

test("sin sesión, o si no se puede consultar, no se entra", async () => {
  assert.equal(await opens(user({ id: OFFICIAL_ID }), false), false);
  assert.equal(await opens(fails(401)), false);
  assert.equal(await opens(fails(500)), false);
  assert.equal(await opens(() => { throw new TypeError("fetch failed"); }), false);
  assert.equal(await opens(user({})), false);
});

test("ADMIN_USER_ID cambia la cuenta dueña: no añade una tercera", async () => {
  process.env.ADMIN_USER_ID = OTHER;
  assert.equal(await opens(user({ id: OTHER })), true);
  assert.equal(await opens(user({ id: ALVARO })), true);
  assert.equal(await opens(user({ id: OFFICIAL_ID })), false);
  process.env.ADMIN_USER_ID = "";
  assert.equal(await opens(user({ id: "" })), false);
  assert.equal(await opens(user({ id: OTHER })), false);
});

test("@alvaro abre el panel, pero no es la cuenta oficial", () => {
  assert.equal(isOfficial(ALVARO), false);
});
