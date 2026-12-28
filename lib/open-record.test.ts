import assert from "node:assert/strict";
import { test } from "node:test";
import { openRecordAfter } from "./open-record";

const list = (...ids: string[]) => ids.map((id) => ({ id }));

test("sale el último disco con su ficha abierta: se cierra", () => {
  assert.equal(openRecordAfter("a", [], "a"), "close");
});

test("sale el abierto y quedan otros: se cierra, no salta al vecino", () => {
  assert.equal(openRecordAfter("a", list("b", "c"), "a"), "close");
});

test("sale otro: la ficha abierta no se toca", () => {
  assert.equal(openRecordAfter("a", list("a"), "a"), "stay");
});

test("al cambiar de edición, la nueva espera a llegar a la lista", () => {
  assert.equal(openRecordAfter("nueva", list("vieja", "b"), "vieja"), "stay");
});

test("un disco guardado en otro sitio, con esta lista vacía, se abre aparte", () => {
  assert.equal(openRecordAfter("a", [], null), "aside");
});
