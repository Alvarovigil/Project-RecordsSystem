import assert from "node:assert/strict";
import { test } from "node:test";
import { dropWant, keepWant, takeWant } from "./wish-want";

const box = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

test("al volver, el disco se apunta una vez y no dos", () => {
  const b = box();
  keepWant("lista-a", "currents-1", b, 0);
  assert.equal(takeWant("lista-a", b, 60_000), "currents-1");
  assert.equal(takeWant("lista-a", b, 60_000), null);
});

test("el de otra lista no se apunta aquí, y sigue esperando en la suya", () => {
  const b = box();
  keepWant("lista-a", "currents-1", b, 0);
  assert.equal(takeWant("lista-b", b, 1), null);
  assert.equal(takeWant("lista-a", b, 1), "currents-1");
});

test("si pasa mucho rato, o se arrepiente, no se apunta nada", () => {
  const b = box();
  keepWant("lista-a", "currents-1", b, 0);
  assert.equal(takeWant("lista-a", b, 31 * 60_000), null);
  keepWant("lista-a", "currents-1", b, 0);
  dropWant(b);
  assert.equal(takeWant("lista-a", b, 1), null);
  b.setItem("rackr.quiero", "{roto");
  assert.equal(takeWant("lista-a", b, 1), null);
});
