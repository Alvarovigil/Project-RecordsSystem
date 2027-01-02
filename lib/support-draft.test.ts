import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { editSupport, finishSupport, openSupport, readSupport, sendSupport, supportPath } from "./support-draft";
import { SUPPORT_MAX } from "./support";

const real = globalThis.fetch;
const answer = (status: number, body: unknown) => {
  globalThis.fetch = (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
};
const context = { path: "/", viewport: "1x1" };
let n = 0;
const fresh = (text: string) => {
  openSupport(`persona-${n++}`);
  editSupport({ text });
};
afterEach(() => {
  globalThis.fetch = real;
});

test("la dirección va sin parámetros ni la clave de un enlace compartido", () => {
  assert.equal(supportPath("/explorar?q=algo#x"), "/explorar");
  assert.equal(supportPath("/deseos/CLAVE123?x=1"), "/deseos");
  assert.equal(supportPath("/disco/currents"), "/disco/currents");
  assert.equal(supportPath("/ajustes", "/deseos/CLAVE123"), "/deseos");
  assert.equal(supportPath("/ajustes"), "/ajustes");
});

test("si llega, se vacía, y al cerrar se empieza de nuevo", async () => {
  fresh(" hola ");
  answer(201, { ok: true });
  assert.equal(await sendSupport(context), true);
  assert.equal(readSupport().state, "sent");
  finishSupport();
  assert.deepEqual([readSupport().state, readSupport().text], ["writing", ""]);
});

test("si falla, se dice lo que dice el servidor y el texto sigue", async () => {
  fresh("hola");
  answer(429, { error: "Espera un poco." });
  assert.equal(await sendSupport(context), false);
  assert.deepEqual([readSupport().text, readSupport().error], ["hola", "Espera un poco."]);
  globalThis.fetch = (async () => {
    throw new TypeError("sin red");
  }) as typeof fetch;
  await sendSupport(context);
  assert.equal(readSupport().text, "hola");
  assert.match(readSupport().error ?? "", /conexión/);
});

test("otra cuenta no ve lo escrito, ni aunque el envío acabe después", async () => {
  fresh("privado");
  let done = (_: Response) => {};
  globalThis.fetch = (() => new Promise<Response>((r) => (done = r))) as typeof fetch;
  const sending = sendSupport(context);
  assert.equal(await sendSupport(context), false, "no se manda dos veces");
  openSupport("otra");
  done(new Response("{}", { status: 500 }));
  await sending;
  assert.deepEqual([readSupport().who, readSupport().text, readSupport().error], ["otra", "", null]);
});

test("vacío o demasiado largo no sale", async () => {
  globalThis.fetch = (() => assert.fail("no debe pedir nada")) as typeof fetch;
  fresh("   ");
  assert.equal(await sendSupport(context), false);
  fresh("a".repeat(SUPPORT_MAX + 1));
  assert.equal(await sendSupport(context), false);
});
