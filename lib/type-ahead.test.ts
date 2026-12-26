import assert from "node:assert/strict";
import { test } from "node:test";
import { startsTyping, typed } from "./type-ahead";

const key = (k: string, mods = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, ...mods });

test("abren el buscador las letras, las cifras y las tildes", () => {
  for (const k of ["a", "Ñ", "é", "2", "Dead"]) assert.equal(startsTyping(key(k)), true, k);
});

test("no lo abren el espacio, las flechas, los signos ni los atajos", () => {
  for (const k of [" ", "ArrowLeft", "Enter", "Escape", "Tab", "F5", "/", "+"])
    assert.equal(startsTyping(key(k)), false, k);
  assert.equal(startsTyping(key("r", { metaKey: true })), false);
  assert.equal(startsTyping(key("c", { ctrlKey: true })), false);
});

test("lo escrito mientras llega el campo se conserva, con espacios y borrado", () => {
  let s: string | null = "";
  for (const k of ["t", "a", "x", "Backspace", "Shift", "m", "e", " ", "i"]) s = typed(s ?? "", k);
  assert.equal(s, "tame i");
  assert.equal(typed("tame", "Escape"), null);
});
