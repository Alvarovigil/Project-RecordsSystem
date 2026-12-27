import assert from "node:assert/strict";
import test from "node:test";
import { stepsIn } from "./steps";

const list = [{ id: "a" }, { id: "b" }, { id: "c" }];

test("en medio se va a los dos lados, y en los extremos solo a uno", () => {
  const went: string[] = [];
  const go = (x: { id: string }) => void went.push(x.id);
  stepsIn(list, "b", go)?.prev?.();
  stepsIn(list, "b", go)?.next?.();
  assert.deepEqual(went, ["a", "c"]);
  assert.equal(stepsIn(list, "a", go)?.prev, null);
  assert.equal(stepsIn(list, "c", go)?.next, null);
});

test("sin lista que recorrer no hay flechas", () => {
  const go = () => {};
  assert.equal(stepsIn(list, "z", go), undefined);
  assert.equal(stepsIn([{ id: "a" }], "a", go), undefined);
  assert.equal(stepsIn(null, "a", go), undefined);
  assert.equal(stepsIn(list, null, go), undefined);
});
