import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRecents, withRecent, withoutRecent, type Recent } from "./recent-searches";

const v = (q: string): Recent => ({ q, mode: "vinyls" });
const p = (q: string): Recent => ({ q, mode: "people" });

test("las guardadas antes eran solo la frase, y eran de discos", () => {
  assert.deepEqual(parseRecents('["tusk",{"q":"ana","mode":"people"},3,{"q":" "}]'), [v("tusk"), p("ana")]);
  assert.deepEqual(parseRecents("no es json"), []);
  assert.deepEqual(parseRecents(null), []);
});

test("cada pestaña guarda las suyas, también la de racks", () => {
  assert.deepEqual(parseRecents('[{"q":"jazz","mode":"racks"},{"q":"jazz","mode":"otra"}]'), [{ q: "jazz", mode: "racks" }, v("jazz")]);
});

test("la nueva va primero y no se repite, sin mirar tildes ni mayúsculas", () => {
  assert.deepEqual(withRecent([v("Rosalía"), v("tusk")], v("rosalia")), [v("rosalia"), v("tusk")]);
});

test("seguir escribiendo no deja la frase a medias", () => {
  assert.deepEqual(withRecent([v("radio"), v("tusk")], v("radiohead")), [v("radiohead"), v("tusk")]);
  assert.deepEqual(withRecent([v("radiohead")], v("radio")), [v("radio"), v("radiohead")]);
});

test("la misma frase en la otra pestaña es otra búsqueda", () => {
  assert.deepEqual(withRecent([v("ana")], p("ana")), [p("ana"), v("ana")]);
  assert.deepEqual(withoutRecent([p("ana"), v("ana")], p("ana")), [v("ana")]);
});

test("una letra no es una búsqueda", () => {
  assert.deepEqual(withRecent([v("tusk")], v("a")), [v("tusk")]);
});
