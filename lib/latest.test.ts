import test from "node:test";
import assert from "node:assert/strict";
import { byArrival } from "./latest";
import type { Vinyl } from "./types";

const disc = (id: string) => ({ id }) as Vinyl;
const ids = (all: Vinyl[]) => all.map((v) => v.id).join("");

test("manda el orden de la colección, no el de los racks", () => {
  assert.equal(ids(byArrival(["d", "a", "c", "b"].map(disc), ["a", "b", "c", "d"])), "abcd");
});

test("lo que no está en la colección no pasa por reciente, y se queda como estaba", () => {
  assert.equal(ids(byArrival(["x", "b", "y", "a"].map(disc), ["a", "b"])), "xyab");
});

test("sin colección a la vista, el orden de los racks", () => {
  assert.equal(ids(byArrival(["b", "a"].map(disc), [])), "ba");
});
