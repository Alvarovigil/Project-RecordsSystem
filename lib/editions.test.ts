import { test } from "node:test";
import assert from "node:assert/strict";
import { pressingsOf } from "./editions";
import { colourIn, discsIn } from "./editions-client";

const edition = (formats: Parameters<typeof pressingsOf>[0]) => ({
  id: 1,
  year: "2015",
  country: null,
  label: null,
  catno: null,
  format: null,
  thumb: null,
  cover: null,
  pressings: pressingsOf(formats),
});

test("solo cuentan los vinilos, con su medida", () => {
  const got = pressingsOf([
    { name: "CD" },
    { name: "Vinyl", descriptions: ['7"'], text: "Red" },
    { name: "Vinyl", descriptions: ["LP", "Picture Disc"] },
  ]);
  assert.deepEqual(got.map((p) => [p.size, p.picture, p.text]), [[7, false, "Red"], [12, true, ""]]);
  assert.deepEqual(pressingsOf(null), []);
});

test("el color se dice en español, y el negro no se dice", () => {
  assert.equal(colourIn(edition([{ name: "Vinyl", text: "Yellow" }, { name: "Vinyl", text: "Purple" }])), "Amarillo y morado");
  assert.equal(colourIn(edition([{ name: "Vinyl", text: "180 Gram" }])), null);
  assert.equal(colourIn(edition([{ name: "Vinyl", descriptions: ["Picture Disc"] }])), "Con dibujo impreso");
});

test("de un disco con dibujo no se inventa cómo es", () => {
  assert.deepEqual(discsIn(edition([{ name: "Vinyl", descriptions: ["Picture Disc"] }])), []);
});
