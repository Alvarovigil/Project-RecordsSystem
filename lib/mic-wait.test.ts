import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { ANSWER, awaitMicrophone } from "./mic-wait";

function permission(state: PermissionState) {
  const target = new EventTarget() as EventTarget & { state: PermissionState };
  target.state = state;
  return { status: target as unknown as PermissionStatus, turn: (to: PermissionState) => ((target.state = to), target.dispatchEvent(new Event("change"))) };
}
async function waiting(t: TestContext, answer: Promise<PermissionStatus | null>) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const said: string[] = [];
  const stop = awaitMicrophone(answer, { granted: () => said.push("dado"), stuck: () => said.push("atascado") });
  await Promise.resolve();
  await Promise.resolve();
  return { said, stop, pass: (ms: number) => t.mock.timers.tick(ms) };
}

test("con el permiso dado y sin respuesta, se dice a los ocho segundos, una vez", async (t) => {
  const { said, pass } = await waiting(t, Promise.resolve(permission("granted").status));
  assert.deepEqual(said, ["dado"]);
  pass(ANSWER - 1);
  assert.deepEqual(said, ["dado"]);
  pass(1);
  pass(60_000);
  assert.deepEqual(said, ["dado", "atascado"]);
});

test("si el micro contesta antes, o se sale, no se dice nada", async (t) => {
  const { said, stop, pass } = await waiting(t, Promise.resolve(permission("granted").status));
  pass(ANSWER - 1);
  stop();
  pass(60_000);
  assert.deepEqual(said, ["dado"]);
});

test("con el permiso por pedir no hay límite; la cuenta empieza al darlo", async (t) => {
  const { status, turn } = permission("prompt");
  const { said, pass } = await waiting(t, Promise.resolve(status));
  pass(600_000);
  assert.deepEqual(said, []);
  turn("granted");
  pass(ANSWER - 1);
  assert.deepEqual(said, ["dado"]);
  pass(1);
  assert.deepEqual(said, ["dado", "atascado"]);
});

test("si el navegador no dice cómo está el permiso, como siempre", async (t) => {
  for (const answer of [Promise.resolve(null), Promise.reject(new TypeError())]) {
    const { said, pass } = await waiting(t, answer);
    pass(600_000);
    assert.deepEqual(said, []);
    t.mock.timers.reset();
  }
});
