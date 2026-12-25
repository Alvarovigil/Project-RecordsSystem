/** npx tsx --test lib/recommend-text.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogueIdOf, failureText, namesShort } from "./recommend-text";

const p = (displayName: string) => ({ displayName });

test("los nombres, como se dirían", () => {
  assert.equal(namesShort([p("A")]), "A");
  assert.equal(namesShort([p("A"), p("B")]), "A y B");
  assert.equal(namesShort([p("A"), p("B"), p("C")]), "A, B y C");
  assert.equal(namesShort([p("A"), p("B"), p("C"), p("D")]), "A, B y 2 más");
});

test("se dice a quién no le ha llegado, y lo repetido una sola vez", () => {
  assert.equal(failureText([p("A")], []), null);
  assert.equal(failureText([p("A")], [{ person: p("B"), error: "A esta persona no." }]), "Enviado a A. A B no.");
  assert.equal(
    failureText([], [
      { person: p("A"), error: "Sin conexión." },
      { person: p("B"), error: "Sin conexión." },
    ]),
    "No se ha enviado. Sin conexión.",
  );
});

test("el número del catálogo sale de la dirección", () => {
  assert.equal(catalogueIdOf("rosalia-lux-35578378"), 35578378);
  assert.equal(catalogueIdOf("un-disco-a-mano"), null);
});
