import assert from "node:assert/strict";
import { test } from "node:test";
import { dropHeld, withHeld } from "./held-list";

const v = (id: string) => ({ id });
const ids = (l: { id: string }[]) => l.map((x) => x.id).join("");

test("el que se va se queda en su sitio hasta acabar", () => {
  assert.equal(ids(withHeld([v("a"), v("c")], [{ item: v("b"), at: 1 }])), "abc");
});

test("dos seguidos, cada uno en el suyo, y al irse uno el otro no salta", () => {
  const held = [{ item: v("b"), at: 1 }, { item: v("c"), at: 2 }];
  assert.equal(ids(withHeld([v("a"), v("d")], held)), "abcd");
  const left = dropHeld(held, "b");
  assert.equal(ids(withHeld([v("a"), v("d")], left)), "acd");
});

test("el último: la lista se vacía, pero él aún se ve", () => {
  assert.equal(ids(withHeld([], [{ item: v("a"), at: 0 }])), "a");
});

test("si vuelve (deshacer, o no se guardó) no sale dos veces", () => {
  assert.equal(ids(withHeld([v("a"), v("b")], [{ item: v("b"), at: 1 }])), "ab");
});
