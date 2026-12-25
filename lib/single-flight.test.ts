import test from "node:test";
import assert from "node:assert/strict";
import { singleFlight } from "./single-flight";

test("dos seguidos con la misma clave: el segundo no empieza", async () => {
  const once = singleFlight<number>();
  let runs = 0;
  let end = () => {};
  const work = () =>
    new Promise<string>((ok) => {
      runs++;
      end = () => ok("hecho");
    });
  const first = once(1, work);
  assert.equal(await once(1, work), null);
  assert.equal(runs, 1);
  end();
  assert.equal(await first, "hecho");
});

test("al terminar, o al fallar, la clave queda libre; otra clave no espera", async () => {
  const once = singleFlight<number>();
  await assert.rejects(once(1, async () => Promise.reject(new Error("no"))));
  assert.equal(await once(1, async () => "a"), "a");
  const slow = once(1, () => new Promise<string>((ok) => setTimeout(() => ok("b"), 5)));
  assert.equal(await once(2, async () => "c"), "c");
  assert.equal(await slow, "b");
});
