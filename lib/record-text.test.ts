import assert from "node:assert/strict";
import { test } from "node:test";
import { artistText, labelText, recordSentence } from "./record-text";

test("el sello sale sin las marcas del catálogo", () => {
  assert.equal(labelText("Bad Boy Records (5)"), "Bad Boy Records");
  assert.equal(labelText("Not On Label (Bob Marley & The Wailers)"), null);
  assert.equal(labelText("Columbia"), "Columbia");
  assert.equal(labelText(null), null);
});

test("«Various» se dice en castellano y un nombre con paréntesis se respeta", () => {
  assert.equal(artistText("Various"), "Varios artistas");
  assert.equal(artistText("Air (3)"), "Air");
  assert.equal(artistText("Sunn O)))"), "Sunn O)))");
});

test("la frase no deja paréntesis vacíos ni un año cero", () => {
  assert.equal(
    recordSentence({ title: "Motomami", artist: "Rosalía", year: 2022, label: "Columbia" }),
    "Motomami, de Rosalía, en vinilo (2022, Columbia). Mira la ficha en Rackr Club.",
  );
  assert.equal(
    recordSentence({ title: "Pulp Fiction", artist: "Various", year: 0, label: "Not On Label" }),
    "Pulp Fiction, de varios artistas, en vinilo. Mira la ficha en Rackr Club.",
  );
});
